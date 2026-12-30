import '@fontsource/prompt/latin-500.css'
import '@fontsource/prompt/latin-700.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import './style.css'
import { TRACKER_DAYS, VITAMINS, REWARDS } from './config.js'
import {
  toKey, fromKey, addDays, lastDay, canMark, countMarked, buildCalendar, rewardFor, nextReward,
} from './tracker.js'
import { createStore } from './store.js'
import { connect, isConnected, providers } from './auth.js'

const app = document.querySelector('#app')
const dialog = document.querySelector('#reward')
const notice = document.querySelector('#notice')

const LOGO = 'https://cdn.shopify.com/s/files/1/0916/5330/8705/files/Logo.png?v=1756100816'
const PRIVACY = 'https://barilife.com/policies/privacy-policy'
const PROVIDER_NAMES = { google: 'Google', apple: 'Apple' }

let storage = { getItem: () => null, setItem: () => {} }
try {
  storage = window.localStorage
} catch {
  // Blocked by the browser: fall back to this visit only.
}

const db = await connect()
const store = createStore({ storage, db })
let editing = false
let loading = isConnected
let syncFailed = false
let session = null
const pending = new Set()

const today = () => toKey(new Date())
const format = (key, options) => fromKey(key).toLocaleDateString('en-US', options)
const longDate = (key) => format(key, { weekday: 'long', month: 'long', day: 'numeric' })
const shortDate = (key) => format(key, { month: 'long', day: 'numeric' })

let noticeTimer
function say(message) {
  notice.textContent = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.textContent = ''), 6000)
}

const signInButtons = () =>
  providers
    .map((p) => `<button class="button outline" data-signin="${p}">Continue with ${PROVIDER_NAMES[p]}</button>`)
    .join('')

function setupView() {
  const { start, vitamins } = store.state
  const now = today()
  const min = start && start < addDays(now, 1 - TRACKER_DAYS) ? start : addDays(now, 1 - TRACKER_DAYS)
  return `
    <h1>${editing ? 'Edit your tracker' : `Your ${TRACKER_DAYS}-day vitamin tracker`}</h1>
    ${editing ? '' : '<p class="lead">Mark an X each day you take your vitamins. Your first one takes a few seconds.</p>'}
    <form id="setup" class="card">
      <label class="field" for="start">When do you want to start?</label>
      <input id="start" name="start" type="date" required value="${start ?? now}" min="${min}" max="${addDays(now, 60)}" />
      <fieldset>
        <legend class="field">Which vitamins do you need to take?</legend>
        <p class="hint">Optional. Follow the plan from your care team.</p>
        <div class="choices">
          ${VITAMINS.map(
            (v) => `<label class="choice"><input type="checkbox" name="vitamins" value="${v}" ${vitamins.includes(v) ? 'checked' : ''} /><span>${v}</span></label>`,
          ).join('')}
        </div>
      </fieldset>
      <button class="button" type="submit">${editing ? 'Save changes' : 'Create my tracker'}</button>
      ${editing ? '<button class="link" type="button" data-action="cancel">Cancel</button>' : ''}
    </form>
    ${
      !editing && isConnected && !session
        ? `<section class="save"><p>Already have a tracker?</p><div class="row">${signInButtons()}</div></section>`
        : ''
    }`
}

function trackerView() {
  const { start, vitamins, marks } = store.state
  const now = today()
  const count = countMarked(start, marks)
  const next = nextReward(count)
  const { leadingBlanks, days } = buildCalendar(start, marks, now)
  const takesToday = canMark(start, now, now)
  const markedToday = marks.has(now)
  const chosen = VITAMINS.filter((v) => vitamins.includes(v))

  const todayPanel = takesToday
    ? `<button id="today" class="button big ${markedToday ? 'done' : ''}" data-day="${now}" aria-pressed="${markedToday}">
         ${markedToday ? 'Marked for today' : 'I took my vitamins today'}
       </button>`
    : now < start
      ? `<p class="callout">Your tracker starts on ${longDate(start)}. See you then!</p>`
      : `<p class="callout">Your ${TRACKER_DAYS} days have finished. You marked ${count} of ${TRACKER_DAYS}.</p>
         <button class="button" data-action="reset">Start a new ${TRACKER_DAYS} days</button>`

  const cells = days
    .map((d, i) => {
      const showMonth = i === 0 || d.key.endsWith('-01')
      const label = `${longDate(d.key)}, ${d.marked ? 'marked' : d.canMark ? 'not marked' : 'not available yet'}`
      return `<button id="d-${d.key}" class="day ${d.marked ? 'marked' : ''} ${d.isToday ? 'today' : ''}" data-day="${d.key}"
        aria-pressed="${d.marked}" aria-label="${label}" ${d.isToday ? 'aria-current="date"' : ''} ${d.canMark ? '' : 'disabled'}>
        <span class="num">${showMonth ? `<b>${format(d.key, { month: 'short' })}</b> ` : ''}${fromKey(d.key).getDate()}</span>
        ${d.marked ? '<svg class="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4 20 20M20 4 4 20" /></svg>' : ''}
      </button>`
    })
    .join('')

  return `
    <h1>${count} of ${TRACKER_DAYS} days marked</h1>
    <p class="lead">${next ? `${next.day - count} more ${next.day - count === 1 ? 'day' : 'days'} until your next reward.` : 'You’ve earned every reward.'}</p>
    ${todayPanel}
    ${chosen.length ? `<p class="vitamins"><strong>Your vitamins:</strong> ${chosen.join(', ')}</p>` : ''}
    <section class="card calendar" aria-label="${shortDate(start)} to ${shortDate(lastDay(start))}">
      <div class="grid heads" aria-hidden="true">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="grid">${'<span></span>'.repeat(leadingBlanks)}${cells}</div>
      <p class="hint">Missed marking a day? Tap it to add your X. Tap again to remove it.</p>
    </section>
    <section aria-labelledby="rewards-title">
      <h2 id="rewards-title">Your rewards</h2>
      <ol class="rewards">
        ${REWARDS.map((r) => `<li class="${count >= r.day ? 'earned' : ''}"><span>${r.day}</span><small>${count >= r.day ? 'Earned' : r.day === 1 ? 'day' : 'days'}</small></li>`).join('')}
      </ol>
    </section>
    ${accountView()}`
}

function accountView() {
  const manage = `<p class="row links">
    <button class="link" data-action="edit">Edit tracker</button>
    <button class="link" data-action="reset">Delete tracker</button>
    ${session ? '<button class="link" data-action="signout">Sign out</button>' : ''}
  </p>`
  if (!isConnected) return `<p class="hint">Preview version: your progress is saved on this device only.</p>${manage}`
  if (session) return `<p class="hint">Your progress is saved to your account.</p>${manage}`
  return `
    <section class="save">
      <h2>Save your progress</h2>
      <p>Sign in so you can open your tracker on any device. We’ll save your start date, vitamins and marked days.
        <a href="${PRIVACY}">Privacy policy</a></p>
      <div class="row">${signInButtons()}</div>
    </section>${manage}`
}

function render() {
  const focused = document.activeElement?.id
  const view = loading
    ? '<p class="lead">Loading your tracker…</p>'
    : syncFailed
      ? `<h1>We couldn’t load your tracker</h1><p class="lead">Check your connection, then try again.</p>
         <button class="button" data-action="retry">Try again</button>`
      : store.state.start && !editing
        ? trackerView()
        : setupView()
  app.innerHTML = `<header><img src="${LOGO}" alt="Bari Life" width="197" height="60" /></header><main>${view}</main>`
  if (focused) document.getElementById(focused)?.focus()
}

function celebrate({ day, title, message }) {
  dialog.innerHTML = `
    <div class="medal" aria-hidden="true">${day}</div>
    <h2 id="reward-title">${title}</h2>
    <p>${message}</p>
    <form method="dialog"><button class="button">Keep going</button></form>`
  dialog.showModal()
}

async function toggle(day) {
  const { start, marks } = store.state
  if (pending.has(day) || !canMark(start, day, today())) return render()
  const marking = !marks.has(day)
  pending.add(day)
  try {
    await store.setMark(day, marking)
    render()
    const reward = marking && rewardFor(countMarked(start, store.state.marks))
    if (reward) celebrate(reward)
  } catch {
    say('That didn’t save. Check your connection and try again.')
  } finally {
    pending.delete(day)
  }
}

async function sync() {
  loading = true
  syncFailed = false
  render()
  try {
    await store.signIn(session.user.id)
  } catch {
    syncFailed = true
  }
  loading = false
  render()
}

const actions = {
  edit() {
    editing = true
    render()
  },
  cancel() {
    editing = false
    render()
  },
  retry: sync,
  async reset() {
    if (!confirm('This deletes your current tracker and all your marked days. Continue?')) return
    await store.reset()
    render()
  },
  async signout() {
    const { error } = await db.auth.signOut({ scope: 'local' })
    if (error) throw error
  },
}

app.addEventListener('click', async (event) => {
  const { day, action, signin } = event.target.closest('button')?.dataset ?? {}
  try {
    if (day) await toggle(day)
    else if (action) await actions[action]()
    else if (signin) {
      const { error } = await db.auth.signInWithOAuth({
        provider: signin,
        options: { redirectTo: window.location.origin },
      })
      if (error) throw error
    }
  } catch {
    say('Something went wrong. Check your connection and try again.')
  }
})

app.addEventListener('submit', async (event) => {
  event.preventDefault()
  const form = new FormData(event.target)
  try {
    await store.saveSettings({ start: form.get('start'), vitamins: form.getAll('vitamins') })
    editing = false
    render()
    window.scrollTo(0, 0)
  } catch {
    say('That didn’t save. Check your connection and try again.')
  }
})

// A tab left open overnight should show the new day.
let shownDay = today()
document.addEventListener('visibilitychange', () => {
  if (document.hidden || shownDay === today()) return
  shownDay = today()
  if (!editing && store.state.start) render()
})

if (db) {
  db.auth.onAuthStateChange((event, next) => {
    const changed = next?.user.id !== session?.user.id
    session = next
    // Supabase calls must not run inside this callback, so defer them.
    if (next && changed) setTimeout(sync)
    else if (event === 'SIGNED_OUT') {
      store.signOut()
      loading = false
      syncFailed = false
      editing = false
      render()
    } else if (event === 'INITIAL_SESSION') {
      // An expired session leaves an account's data behind: don't show it.
      if (store.state.owner) store.signOut()
      loading = false
      render()
    }
  })
}
render()
