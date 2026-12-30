// Keeps the tracker on this device, and in the database once signed in.
const KEY = 'barilife-vitamin-tracker'

const empty = () => ({ owner: null, start: null, vitamins: [], marks: new Set() })

const check = ({ data, error }) => {
  if (error) throw error
  return data
}

export function createStore({ storage, db = null }) {
  let state = read()

  function read() {
    try {
      const saved = JSON.parse(storage.getItem(KEY))
      return saved?.start ? { ...empty(), ...saved, marks: new Set(saved.marks) } : empty()
    } catch {
      return empty()
    }
  }

  function commit(next) {
    state = next
    try {
      storage.setItem(KEY, JSON.stringify({ ...next, marks: [...next.marks] }))
    } catch {
      // Storage can be blocked (private browsing). The tracker still works for this visit.
    }
  }

  const markRows = (userId, keys) => keys.map((day) => ({ user_id: userId, day }))

  return {
    get state() {
      return state
    },

    async saveSettings({ start, vitamins }) {
      if (state.owner) {
        check(
          await db
            .from('trackers')
            .upsert({ user_id: state.owner, start_date: start, vitamins }),
        )
      }
      commit({ ...state, start, vitamins })
    },

    async setMark(day, marked) {
      if (state.owner) {
        const table = db.from('marks')
        check(
          marked
            ? await table.upsert(markRows(state.owner, [day]), { ignoreDuplicates: true })
            : await table.delete().eq('user_id', state.owner).eq('day', day),
        )
      }
      // Read state after the await, so quick taps on other days are kept.
      const marks = new Set(state.marks)
      marked ? marks.add(day) : marks.delete(day)
      commit({ ...state, marks })
    },

    async reset() {
      if (state.owner) {
        // Marks are removed with the tracker (on delete cascade).
        check(await db.from('trackers').delete().eq('user_id', state.owner))
      }
      commit({ ...empty(), owner: state.owner })
    },

    // Loads the account's tracker. Anything started before signing in is moved
    // into the account; another account's leftovers on a shared device are not.
    async signIn(userId) {
      const guest = state.owner === null && state.start ? state : null
      const [remote, rows] = await Promise.all([
        db.from('trackers').select('start_date, vitamins').eq('user_id', userId).maybeSingle().then(check),
        db.from('marks').select('day').eq('user_id', userId).then(check),
      ])
      let tracker = remote && { start: remote.start_date, vitamins: remote.vitamins }
      if (!tracker && guest) {
        tracker = { start: guest.start, vitamins: guest.vitamins }
        check(
          await db
            .from('trackers')
            .upsert({ user_id: userId, start_date: tracker.start, vitamins: tracker.vitamins }),
        )
      }
      const marks = new Set(rows.map((r) => r.day))
      const added = guest ? [...guest.marks].filter((d) => !marks.has(d)) : []
      if (added.length) {
        check(await db.from('marks').upsert(markRows(userId, added), { ignoreDuplicates: true }))
        added.forEach((d) => marks.add(d))
      }
      commit({ ...empty(), ...tracker, owner: userId, marks })
    },

    signOut() {
      commit(empty())
    },
  }
}
