export const TRACKER_DAYS = 30

export const VITAMINS = ['Multivitamin', 'Calcium', 'Iron', 'Vitamin B12', 'Vitamin D', 'Probiotic']

// Rewards unlock on the total number of days marked, not on an unbroken streak.
// Edit the wording here; a discount code must not go in this file, because
// anyone can read it in the browser.
export const REWARDS = [
  { day: 1, title: 'You’ve started!', message: 'Your first day is marked. That’s the hardest one done.' },
  { day: 3, title: '3 days marked', message: 'You’re settling into a routine. Keep it going.' },
  { day: 7, title: '7 days marked', message: 'That’s a full week of vitamins. Great work.' },
  { day: 14, title: '14 days marked', message: 'Two weeks in, and it’s becoming part of your day.' },
  { day: 21, title: '21 days marked', message: 'Three weeks of looking after yourself.' },
  { day: 28, title: '28 days marked', message: 'Four full weeks. You’re nearly there.' },
  { day: 30, title: 'All 30 days!', message: 'You marked every single day. We’re so proud of you.' },
]
