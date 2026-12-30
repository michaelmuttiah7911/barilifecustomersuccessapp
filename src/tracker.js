// Pure tracker logic. Dates are 'YYYY-MM-DD' strings in the customer's own
// time zone, so a mark never shifts to another day.
import { TRACKER_DAYS, REWARDS } from './config.js'

const pad = (n) => String(n).padStart(2, '0')

export const toKey = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const fromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (key, n) => {
  const date = fromKey(key)
  date.setDate(date.getDate() + n)
  return toKey(date)
}

export const lastDay = (start) => addDays(start, TRACKER_DAYS - 1)

export const inWindow = (start, key) => key >= start && key <= lastDay(start)

export const canMark = (start, key, today) => inWindow(start, key) && key <= today

export const countMarked = (start, marks) => [...marks].filter((k) => inWindow(start, k)).length

export const buildCalendar = (start, marks, today) => ({
  leadingBlanks: fromKey(start).getDay(),
  days: Array.from({ length: TRACKER_DAYS }, (_, i) => {
    const key = addDays(start, i)
    return {
      key,
      marked: marks.has(key),
      isToday: key === today,
      canMark: canMark(start, key, today),
    }
  }),
})

export const rewardFor = (count) => REWARDS.find((r) => r.day === count) ?? null

export const nextReward = (count) => REWARDS.find((r) => r.day > count) ?? null
