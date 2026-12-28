import { man32, man75, woman26, woman44, woman6, woman71 } from '../../../agentui/portraits'

export interface Person {
  id: string
  /** First name, as friends see it */
  name: string
  full: string
  photo: string
}

export interface PaymentRequest {
  person: Person
  amount: number
  note: string
}

export interface Entry {
  id: string
  day: string
  title: string
  detail: string
  /** Negative is money out */
  amount: number
  person?: Person
  icon?: string
  /** Asked for, but not in yet */
  waiting?: boolean
}

export interface Goal {
  name: string
  detail: string
  target: number
  parts: { name: string, amount: number, photo: string }[]
}

export interface Alert {
  id: number
  title: string
  body: string
  when: string
}

/** A payment or request while it is being put together */
export interface Draft {
  kind: 'send' | 'request'
  person: Person
  amount: number
  note: string
}

export const PEOPLE = {
  noor: { id: 'noor', name: 'Noor', full: 'Noor El Amrani', photo: woman71 },
  jonas: { id: 'jonas', name: 'Jonas', full: 'Jonas Lindqvist', photo: man32 },
  ade: { id: 'ade', name: 'Ade', full: 'Ade Balogun', photo: woman6 },
  robin: { id: 'robin', name: 'Robin', full: 'Robin Tanaka', photo: woman44 },
  theo: { id: 'theo', name: 'Theo', full: 'Theo Marchetti', photo: man75 },
} satisfies Record<string, Person>

export const CONTACTS: Person[] = Object.values(PEOPLE)

export const REQUEST: PaymentRequest = { person: PEOPLE.noor, amount: 24.5, note: 'Ramen on Tuesday' }

export const BALANCE = 2846.2

export const GOAL: Goal = {
  name: 'Lofoten cabin',
  detail: '3 to 10 April, with Noor and Jonas',
  target: 1800,
  parts: [
    { name: 'You', amount: 640, photo: woman26 },
    { name: 'Noor', amount: 600, photo: woman71 },
    { name: 'Jonas', amount: 520, photo: man32 },
  ],
}

export const ENTRIES: Entry[] = [
  { id: 'e1', day: 'Today', title: 'Veldmarkt', detail: 'Groceries', amount: -31.85, icon: 'i-lucide-shopping-basket' },
  { id: 'e2', day: 'Today', title: 'Jonas', detail: 'Climbing hall', amount: 14, person: PEOPLE.jonas },
  { id: 'e3', day: 'Yesterday', title: 'Lijn 9', detail: 'Tram', amount: -2.4, icon: 'i-lucide-tram-front' },
  { id: 'e4', day: 'Yesterday', title: 'Robin', detail: 'Birthday present for Ade', amount: -18, person: PEOPLE.robin },
  { id: 'e5', day: 'Monday', title: 'Studio Halm', detail: 'Salary', amount: 2310, icon: 'i-lucide-briefcase' },
  { id: 'e6', day: 'Monday', title: 'Woonhaven', detail: 'Rent, March', amount: -985, icon: 'i-lucide-key-round' },
  { id: 'e7', day: 'Monday', title: 'Boekhandel Pauw', detail: 'Books', amount: -23.95, icon: 'i-lucide-book-open' },
]

const EURO = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' })
const ROUND = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

/** €24.50 */
export const euro = (n: number) => EURO.format(n)
/** €40, but €24.50 when there are cents */
export const euroShort = (n: number) => (Number.isInteger(n) ? ROUND : EURO).format(n)
/** +€14.00, −€31.85 */
export const euroSigned = (n: number) => `${n < 0 ? '−' : '+'}${EURO.format(Math.abs(n))}`
