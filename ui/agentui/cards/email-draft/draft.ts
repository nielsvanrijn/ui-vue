export interface DraftContact { name: string, email: string }

export interface DraftTone { id: string, label: string, body: (contact: DraftContact) => string }

export type DraftPhase = 'draft' | 'sending' | 'sent' | 'discarded'

export const first = (c: DraftContact) => c.name.trim().split(/\s+/)[0] ?? ''

// Two capitals from whole letters – emoji and stray spaces are skipped
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map(w => w.match(/[\p{L}\p{N}]/u)?.[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()

export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Without contacts there is no one to send to – the recipient button and Send step back
export const NO_ONE: DraftContact = { name: '', email: '' }

export const defaultContacts: DraftContact[] = [
  { name: 'Jonas Weber', email: 'jonas@northwind.io' },
  { name: 'Lena Hart', email: 'lena@northwind.io' },
  { name: 'Finance team', email: 'billing@northwind.io' },
]

export const defaultTones: DraftTone[] = [
  {
    id: 'friendly',
    label: 'Friendly',
    body: c =>
      `Hi ${first(c)}, a heads-up that your Growth plan renews on October 9 for $8,900 a year. If you'd like to add seats or switch to monthly billing, you can review the quote here:`,
  },
  {
    id: 'short',
    label: 'Short',
    body: c => `Hi ${first(c)}, your Growth plan renews on October 9 ($8,900/year). Quote for changes:`,
  },
  {
    id: 'formal',
    label: 'Formal',
    body: c =>
      `Dear ${c.name}, this is a reminder that your Growth subscription is scheduled to renew on October 9 at $8,900 per year. Should you wish to adjust seats or billing, please review the attached quote:`,
  },
]
