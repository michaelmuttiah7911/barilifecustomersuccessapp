// Runs the real migration in Postgres, then drives the real store against it.
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createStore } from '../src/store.js'

const sql = readFileSync('supabase/migrations/20261230000000_vitamin_tracker.sql', 'utf8')
const ANN = '00000000-0000-0000-0000-00000000000a'
const BOB = '00000000-0000-0000-0000-00000000000b'
let pg

const as = (user, query, params) =>
  pg.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [user ?? ''])
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`)
    return (await tx.query(query, params)).rows
  })

// The few supabase-js calls the store makes, run as the given customer.
const client = (user) => ({
  from: (table) => {
    const run = (query, params) =>
      as(user, query, params).then((data) => ({ data, error: null }), (error) => ({ data: null, error }))
    const filtered = (head) => {
      const where = []
      const params = []
      const exec = () => run(`${head} where ${where.join(' and ')}`, params)
      return {
        eq(column, value) {
          where.push(`${column} = $${params.push(value)}`)
          return this
        },
        maybeSingle: () => exec().then((r) => ({ ...r, data: r.data?.[0] ?? null })),
        then: (ok, fail) => exec().then(ok, fail),
      }
    }
    return {
      select: () =>
        filtered(table === 'marks'
          ? 'select day::text from marks'
          : 'select start_date::text, vitamins from trackers'),
      delete: () => filtered(`delete from ${table}`),
      async upsert(rows) {
        for (const row of [rows].flat()) {
          const keys = Object.keys(row)
          const conflict = table === 'marks'
            ? '(user_id, day) do nothing'
            : '(user_id) do update set start_date = excluded.start_date, vitamins = excluded.vitamins'
          const result = await run(
            `insert into ${table} (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) on conflict ${conflict}`,
            Object.values(row),
          )
          if (result.error) return result
        }
        return { data: null, error: null }
      },
    }
  },
})

const device = () => {
  const data = {}
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v) }
}

beforeEach(async () => {
  pg = new PGlite()
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${ANN}'), ('${BOB}');`)
  await pg.exec(sql)
}, 30000)

const guestWith = async (storage, user, days) => {
  const store = createStore({ storage, db: client(user) })
  await store.saveSettings({ start: '2026-12-28', vitamins: ['Iron'] })
  for (const day of days) await store.setMark(day, true)
  return store
}

describe('saving', () => {
  it('moves a tracker started before sign-in into the account, and onto a second device', async () => {
    const phone = await guestWith(device(), ANN, ['2026-12-28', '2026-12-29'])
    await phone.signIn(ANN)
    await phone.setMark('2026-12-28', false)
    await phone.setMark('2026-12-30', true)

    const laptop = await guestWith(device(), ANN, ['2026-12-31'])
    await laptop.signIn(ANN)
    expect(laptop.state).toMatchObject({ start: '2026-12-28', vitamins: ['Iron'], owner: ANN })
    expect([...laptop.state.marks].sort()).toEqual(['2026-12-29', '2026-12-30', '2026-12-31'])
  })

  it('never copies one account’s data into another on a shared device', async () => {
    const storage = device()
    const ann = await guestWith(storage, ANN, ['2026-12-28'])
    await ann.signIn(ANN)
    const bob = createStore({ storage, db: client(BOB) })
    await bob.signIn(BOB)
    expect(bob.state).toMatchObject({ start: null, owner: BOB })
    expect(bob.state.marks.size).toBe(0)
  })

  it('keeps guest progress on the device if sign-in cannot save it', async () => {
    const store = await guestWith(device(), null, ['2026-12-28'])
    await expect(store.signIn(ANN)).rejects.toThrow()
    expect(store.state.owner).toBeNull()
    expect(store.state.marks.size).toBe(1)
  })

  it('does not show a mark the database refused', async () => {
    const store = await guestWith(device(), ANN, [])
    await store.signIn(ANN)
    await pg.exec('revoke insert on marks from authenticated')
    await expect(store.setMark('2026-12-28', true)).rejects.toThrow()
    expect(store.state.marks.size).toBe(0)
  })

  it('deletes the tracker and every mark on reset', async () => {
    const store = await guestWith(device(), ANN, ['2026-12-28'])
    await store.signIn(ANN)
    await store.reset()
    expect((await pg.query('select * from trackers')).rows).toEqual([])
    expect((await pg.query('select * from marks')).rows).toEqual([])
  })
})

describe('privacy', () => {
  it('blocks other customers and signed-out visitors', async () => {
    const ann = await guestWith(device(), ANN, ['2026-12-28'])
    await ann.signIn(ANN)
    expect(await as(BOB, 'select * from trackers')).toEqual([])
    expect(await as(BOB, 'delete from marks returning *')).toEqual([])
    await expect(as(BOB, `insert into marks values ('${ANN}', '2026-12-29')`)).rejects.toThrow(/row-level security/)
    await expect(as(null, 'select * from marks')).rejects.toThrow(/permission denied/)
  })
})
