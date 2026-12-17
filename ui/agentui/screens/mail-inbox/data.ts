export type MailGroup = 'needs' | 'drafted' | 'updates'
export type MailLabel = 'customer' | 'billing' | 'product' | 'partner' | 'team' | 'security'
export type MailTint = 'blue' | 'teal' | 'purple' | 'orange'

export interface MailAttachment {
  name: string
  /** Line under the name, e.g. "2 pages, 184 KB" */
  meta?: string
}

/** An earlier message in the conversation */
export interface MailMessage {
  /** "You" for your own replies */
  from: string
  email?: string
  to: string
  minutes: number
  body: string
}

export interface Mail {
  id: string
  from: string
  email: string
  subject: string
  body: string
  group: MailGroup
  label?: MailLabel
  /** Minutes since it came */
  minutes: number
  unread?: boolean
  starred?: boolean
  attachment?: MailAttachment
  /** Earlier messages, oldest first */
  thread?: MailMessage[]
  /** The agent's reply, put in the reply box */
  draft?: string
  /** The agent is still writing the draft */
  drafting?: boolean
  /** Why it needs you (group needs) */
  why?: string
  /** What the agent made of an update */
  summary?: string
  /** Avatar colour; picked from the name without it */
  tint?: MailTint
}

export const GROUPS: { id: MailGroup, label: string, tone: 'red' | 'blue' | 'gray' }[] = [
  { id: 'needs', label: 'Needs you', tone: 'red' },
  { id: 'drafted', label: 'Reply drafted', tone: 'blue' },
  { id: 'updates', label: 'Updates', tone: 'gray' },
]

export const LABELS: Record<MailLabel, { label: string, tone: string }> = {
  customer: { label: 'Customer', tone: 'blue' },
  billing: { label: 'Billing', tone: 'orange' },
  product: { label: 'Product', tone: 'purple' },
  partner: { label: 'Partner', tone: 'green' },
  team: { label: 'Team', tone: 'cyan' },
  security: { label: 'Security', tone: 'pink' },
}

/** 12m, 3h, Yesterday, 4d */
export function ago(minutes: number) {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`
  if (minutes < 2880) return 'Yesterday'
  return `${Math.floor(minutes / 1440)}d`
}

const TINTS: MailTint[] = ['blue', 'teal', 'purple', 'orange']
export function tintOf(mail: Pick<Mail, 'from' | 'tint'>): MailTint {
  if (mail.tint) return mail.tint
  let h = 0
  for (const c of mail.from) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]!
}

const ME = 'hello@acme.com'

export const MAILBOXES = [ME, 'support@acme.com', 'billing@acme.com']

export const DEFAULT_MAIL: Mail[] = [
  {
    id: 'm1',
    from: 'Priya Raman',
    email: 'priya@lumenhealth.co.uk',
    subject: 'Contract renewal – can we lock in the annual price?',
    body: 'Hi there, our renewal is coming up at the end of the month. Before we sign for another year we\'d like to know if the annual price can stay where it is – our budget for next year is already set. Happy to jump on a call this week.',
    group: 'needs',
    label: 'customer',
    minutes: 12,
    unread: true,
    tint: 'blue',
    why: 'Only you can approve a discount on $48k.',
    thread: [
      { from: 'Priya Raman', email: 'priya@lumenhealth.co.uk', to: ME, minutes: 6 * 1440, body: 'Hi, we\'re planning next year\'s budget. Could you send us a quote for renewing our Team plan for 25 seats?' },
      { from: 'You', to: 'Priya Raman', minutes: 5 * 1440, body: 'Hi Priya, happy to – the quote for 25 seats is attached: $48,000 a year, the same as this year. Anything else you need for the budget?' },
      { from: 'Priya Raman', email: 'priya@lumenhealth.co.uk', to: ME, minutes: 3 * 1440, body: 'Thanks, that\'s perfect. One more question: does the price include the new reporting add-on?' },
      { from: 'You', to: 'Priya Raman', minutes: 2 * 1440, body: 'It does – reporting is part of the Team plan from January, at no extra cost.' },
    ],
  },
  {
    id: 'm2',
    from: 'Marco Bellini',
    email: 'marco@fernway.de',
    subject: 'Partnership proposal for Q1',
    body: 'We loved working with your team on the launch. We\'d like to propose a co-marketing campaign for Q1 – a joint webinar and a shared case study. I\'ve attached a first outline.',
    group: 'needs',
    label: 'partner',
    minutes: 48,
    unread: true,
    tint: 'teal',
    attachment: { name: 'Q1 outline.pdf', meta: '2 pages, 184 KB' },
    why: 'Needs two of your people for six weeks.',
  },
  {
    id: 'm3',
    from: 'Security team',
    email: 'security@acme.com',
    subject: 'New sign-in from an unknown device',
    body: 'We noticed a sign-in to the admin account from a new device in Lisbon, Portugal. If this was you, there\'s nothing to do. If not, reset the password and sign out every session.',
    group: 'needs',
    label: 'security',
    minutes: 75,
    tint: 'teal',
    why: 'Only you can confirm this sign-in was you.',
  },
  {
    id: 'm4',
    from: 'Jonas Weber',
    email: 'jonas@bluepeak.io',
    subject: 'Invoice #2041 shows the wrong VAT number',
    body: 'Hello, the invoice we got this morning has our old VAT number on it. Could you send a corrected one? Our accounting needs it before Friday.',
    group: 'drafted',
    label: 'billing',
    minutes: 6,
    unread: true,
    tint: 'purple',
    drafting: true,
    draft: 'Hi Jonas, thanks for catching that. I\'ve updated the VAT number on your account and attached the corrected invoice #2041 – nothing else changes. Let me know if accounting needs anything else before Friday.',
  },
  {
    id: 'm5',
    from: 'Aiko Tanaka',
    email: 'aiko@ardentrobotics.jp',
    subject: 'Question about the API rate limits',
    body: 'We\'re planning a bigger import next week – around 2 million records. Will we hit the rate limit, and if so, can it be raised for a day?',
    group: 'drafted',
    label: 'product',
    minutes: 34,
    unread: true,
    starred: true,
    tint: 'orange',
    draft: 'Hi Aiko, at your plan\'s limit 2 million records take about 9 hours. I can raise it for 24 hours so the import finishes in under two – just tell me the day and I\'ll set it up.',
  },
  {
    id: 'm6',
    from: 'Lena Fischer',
    email: 'lena@halcyon.ai',
    subject: 'Can we move Thursday\'s demo?',
    body: 'Something came up on our side – could we move the demo from Thursday 2pm to Friday morning? Any time before 11 works for us.',
    group: 'drafted',
    label: 'customer',
    minutes: 65,
    tint: 'purple',
    draft: 'Hi Lena, no problem at all. Friday at 10:00 works on our side – I\'ve sent a new invite and kept the same link.',
  },
  {
    id: 'm7',
    from: 'Tom Okafor',
    email: 'tom@acme.com',
    subject: 'Notes from the design review',
    body: 'Here are my notes from today\'s review. Short version: the new onboarding is good to go, the settings pages need one more pass on spacing.',
    group: 'drafted',
    label: 'team',
    minutes: 180,
    tint: 'orange',
    draft: 'Thanks Tom – I\'ll ship onboarding tomorrow and pick up the settings spacing next. Could you share the frames you looked at?',
  },
  {
    id: 'm8',
    from: 'Ledgerly',
    email: 'billing@ledgerly.com',
    subject: 'Your December statement is ready',
    body: 'Your statement for December is ready to download. Total charged: $1,284.00 across 3 cards.',
    group: 'updates',
    label: 'billing',
    minutes: 240,
    tint: 'purple',
    attachment: { name: 'Statement-Dec.pdf', meta: '1 page, 96 KB' },
    summary: 'Three charges, all expected.',
  },
  {
    id: 'm9',
    from: 'Orbit Freight',
    email: 'news@orbitfreight.nl',
    subject: 'We\'re now shipping to 4 new countries',
    body: 'Good news – starting today we ship to Poland, Czechia, Austria and Hungary, with the same rates as Germany.',
    group: 'updates',
    minutes: 420,
    tint: 'teal',
    summary: 'Newsletter – four new countries.',
  },
  {
    id: 'm10',
    from: 'GitHub',
    email: 'noreply@github.com',
    subject: '[acme] 3 pull requests merged',
    body: 'Three pull requests were merged into main today: table head seam, activity line and tag alignment.',
    group: 'updates',
    label: 'product',
    minutes: 600,
    tint: 'teal',
    summary: 'Three merges, all checks green.',
  },
  {
    id: 'm11',
    from: 'Calendar',
    email: 'calendar@acme.com',
    subject: 'Accepted: Weekly planning',
    body: 'Sara Lind accepted your invitation to Weekly planning on Monday at 9:30.',
    group: 'updates',
    label: 'team',
    minutes: 1500,
    tint: 'purple',
    summary: 'Sara is in for Monday\'s planning.',
  },
]
