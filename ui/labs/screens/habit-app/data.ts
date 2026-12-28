export type HabitMoment = 'new' | 'halfway' | 'almost'

export interface HabitItem {
  id: string
  name: string
  /** One word, for tight places */
  short: string
  icon: string
  /** Days in a row up to and including yesterday */
  streak: number
  best: number
  /** Days before the streak that were missed, counted back from today */
  missed: number[]
  done: boolean
}

export interface WeekDay {
  letter: string
  name: string
  date: number
  /** Part of the habits done; undefined for today and later */
  part?: number
}

/** Today is Thursday 12 March; the calendar shows five weeks from Monday 9 February */
export const TODAY = { name: 'Thursday', date: '12 March', index: 31 }
export const WATER_GOAL = 2000

export const WEEK: WeekDay[] = [
  { letter: 'M', name: 'Monday', date: 9, part: 1 },
  { letter: 'T', name: 'Tuesday', date: 10, part: 0.6 },
  { letter: 'W', name: 'Wednesday', date: 11, part: 1 },
  { letter: 'T', name: 'Thursday', date: 12 },
  { letter: 'F', name: 'Friday', date: 13 },
  { letter: 'S', name: 'Saturday', date: 14 },
  { letter: 'S', name: 'Sunday', date: 15 },
]

/** Day of the month for each of the 35 calendar cells */
export const CALENDAR = Array.from({ length: 35 }, (_, i) => (i < 20 ? i + 9 : i - 19))

const HABITS: HabitItem[] = [
  { id: 'run', name: 'Morning run', short: 'Run', icon: 'i-lucide-footprints', streak: 23, best: 31, missed: [24, 27, 28], done: false },
  { id: 'read', name: 'Read 10 pages', short: 'Read', icon: 'i-lucide-book-open', streak: 41, best: 41, missed: [], done: false },
  { id: 'piano', name: 'Practise piano', short: 'Piano', icon: 'i-lucide-music', streak: 11, best: 19, missed: [12, 16, 17, 25], done: false },
  { id: 'stretch', name: 'Stretch', short: 'Stretch', icon: 'i-lucide-person-standing', streak: 5, best: 14, missed: [6, 8, 9, 15, 22, 23, 30], done: false },
]

export const SUGGESTIONS: Pick<HabitItem, 'id' | 'name' | 'short' | 'icon'>[] = [
  { id: 'walk', name: 'Walk after lunch', short: 'Walk', icon: 'i-lucide-trees' },
  { id: 'journal', name: 'Write one page', short: 'Write', icon: 'i-lucide-notebook-pen' },
  { id: 'lights', name: 'Lights out by 23:00', short: 'Sleep', icon: 'i-lucide-moon' },
]

const DONE: Record<HabitMoment, string[]> = {
  new: [],
  halfway: ['read', 'stretch'],
  almost: ['run', 'read', 'piano', 'stretch'],
}

export const habitsAt = (moment: HabitMoment) => HABITS.map(h => ({ ...h, missed: [...h.missed], done: DONE[moment].includes(h.id) }))

export const drinksAt = (moment: HabitMoment) => ({ new: [], halfway: [250, 500, 250, 500], almost: [250, 500, 500, 500] })[moment] as number[]
