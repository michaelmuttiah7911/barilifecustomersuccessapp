import { describe, expect, it } from 'vitest'
import { addDays, buildCalendar, canMark, countMarked, lastDay, nextReward, rewardFor } from '../src/tracker.js'

describe('tracker', () => {
  it('spans exactly 30 days, across a year end and a clock change', () => {
    expect(lastDay('2026-12-30')).toBe('2027-01-28')
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15')
    const { days, leadingBlanks } = buildCalendar('2026-12-30', new Set(['2026-12-31']), '2026-12-31')
    expect(new Set(days.map((d) => d.key)).size).toBe(30)
    expect(leadingBlanks).toBe(3) // a Wednesday
    expect(days.map((d) => d.marked).indexOf(true)).toBe(1)
  })

  it('allows today and past days, but not future days or days before the start', () => {
    expect(canMark('2026-12-10', '2026-12-10', '2026-12-30')).toBe(true)
    expect(canMark('2026-12-10', '2026-12-30', '2026-12-30')).toBe(true)
    expect(canMark('2026-12-10', '2026-12-31', '2026-12-30')).toBe(false)
    expect(canMark('2026-12-10', '2026-12-09', '2026-12-30')).toBe(false)
  })

  it('ignores marks outside the 30 days', () => {
    expect(countMarked('2026-12-10', new Set(['2026-12-01', '2026-12-10', '2027-01-09']))).toBe(1)
  })

  it('rewards days 1, 3, 7, 14, 21, 28 and 30', () => {
    const rewarded = Array.from({ length: 31 }, (_, i) => i).filter(rewardFor)
    expect(rewarded).toEqual([1, 3, 7, 14, 21, 28, 30])
    expect(nextReward(7).day).toBe(14)
    expect(nextReward(30)).toBeNull()
  })
})
