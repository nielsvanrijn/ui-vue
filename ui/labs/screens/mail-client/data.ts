export type FolderId = 'inbox' | 'starred' | 'drafts' | 'sent' | 'archive' | 'trash'
export type LabelId = 'clients' | 'studio' | 'invoices' | 'travel'
export type Day = 'Today' | 'Yesterday' | 'Earlier'
/** What the list shows: a folder, or the inbox mail with one label */
export type Place = FolderId | `label:${LabelId}`

export interface MailFile { name: string, size: string, icon: string }

export interface MailEvent {
  title: string
  month: string
  date: string
  when: string
  where: string
  reply?: 'yes' | 'maybe' | 'no'
}

export interface MailNote { from: string, time: string, body: string[] }

export interface Mail {
  id: string
  /** Where it lives; starred is a flag and no place of its own */
  folder: Exclude<FolderId, 'starred'>
  from: string
  email: string
  /** For sent mail and drafts */
  to?: string
  subject: string
  body: string[]
  day: Day
  time: string
  /** Hue of the avatar */
  hue: string
  label?: LabelId
  unread?: boolean
  starred?: boolean
  /** Shows the three poster proofs */
  posters?: boolean
  event?: MailEvent
  files?: MailFile[]
  /** Earlier messages in the thread, oldest first */
  earlier?: MailNote[]
  replies?: MailNote[]
}

export interface MailUser { name: string, email: string }

export const USER: MailUser = { name: 'Ines Okafor', email: 'ines@halden.example' }

export const FOLDERS: { id: FolderId, label: string, icon: string }[] = [
  { id: 'inbox', label: 'Inbox', icon: 'i-lucide-inbox' },
  { id: 'starred', label: 'Starred', icon: 'i-lucide-star' },
  { id: 'drafts', label: 'Drafts', icon: 'i-lucide-file-pen-line' },
  { id: 'sent', label: 'Sent', icon: 'i-lucide-send' },
  { id: 'archive', label: 'Archive', icon: 'i-lucide-archive' },
  { id: 'trash', label: 'Trash', icon: 'i-lucide-trash-2' },
]

export const LABELS: { id: LabelId, label: string, hue: string }[] = [
  { id: 'clients', label: 'Clients', hue: '#3b82f6' },
  { id: 'studio', label: 'Studio', hue: '#a855f7' },
  { id: 'invoices', label: 'Invoices', hue: '#f59e0b' },
  { id: 'travel', label: 'Travel', hue: '#ef5da8' },
]

export const DAYS: Day[] = ['Today', 'Yesterday', 'Earlier']

export const initials = (name: string) => name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()
export const firstName = (name: string) => name.split(' ')[0]!

/** Newest first; the list keeps this order */
export const MAIL: Mail[] = [
  {
    id: 'posters', folder: 'inbox', from: 'Tomas Lindqvist', email: 'tomas@halden.example', hue: '#ea6a3c', day: 'Today', time: '10:42', label: 'studio', unread: true, starred: true,
    subject: 'Low Tide posters, round three', posters: true,
    body: [
      'Morning Ines,',
      'Here are the three we ended up with last night. A keeps the big sun, B is all water, and C is the quiet one with the dunes. I printed them at A2 and pinned them across the hallway: B reads best from a distance, C is the one people walk back to.',
      'The printer needs a file by Thursday noon. Tell me which one you like and I will build the rest of the set around it.',
    ],
    earlier: [
      { from: 'Ines Okafor', time: 'Yesterday, 16:10', body: ['The type is there now, thank you. Can we try one with less in it? I keep wanting to take the sun out and see if it still holds.'] },
    ],
  },
  {
    id: 'walkthrough', folder: 'inbox', from: 'Rosa Benedetti', email: 'rosa@lowtide.example', hue: '#3b82f6', day: 'Today', time: '09:58', label: 'clients', unread: true,
    subject: 'Site walk at the harbour',
    body: [
      'Hi Ines,',
      'The harbour master can let us onto the east pier on Tuesday. It is the only day this month without a ferry in the way, so I put a hold in everyone’s calendar.',
      'Wear something windproof. Coffee is on me afterwards.',
    ],
    event: { title: 'Site walk, east pier', month: 'Jan', date: '12', when: 'Tuesday, 14:00 to 15:30', where: 'Harbour office, gate 3' },
  },
  {
    id: 'invoice', folder: 'inbox', from: 'Corvid Print Works', email: 'accounts@corvid.example', hue: '#64748b', day: 'Today', time: '09:15', label: 'invoices', unread: true,
    subject: 'Invoice 2207 for the test prints',
    body: [
      'Hello,',
      'Attached is the invoice for the nine A2 test prints you picked up on Friday, together with the signed colour report. Payment is due in 30 days.',
      'Thank you for printing with us.',
    ],
    files: [
      { name: 'Invoice 2207.pdf', size: '84 KB', icon: 'i-lucide-file-text' },
      { name: 'Colour report.pdf', size: '1.2 MB', icon: 'i-lucide-palette' },
    ],
  },
  {
    id: 'paper', folder: 'inbox', from: 'Yuki Arai', email: 'yuki@halden.example', hue: '#a855f7', day: 'Today', time: '08:31', label: 'studio',
    subject: 'Paper samples are on your desk',
    body: [
      'Hey,',
      'The uncoated stock came in. The 170 gram has that slightly sandy tooth you were after, and it takes the dark blue without going muddy. I left both on your desk with the swatches clipped on.',
      'If you want the heavier one we have to order today, there is a week of lead time on it.',
    ],
  },
  {
    id: 'train', folder: 'inbox', from: 'Nordlijn Rail', email: 'tickets@nordlijn.example', hue: '#ef5da8', day: 'Yesterday', time: '18:20', label: 'travel',
    subject: 'Your tickets to Aarhus',
    body: [
      'Dear Ines Okafor,',
      'Your booking is confirmed. You have two seats together in the quiet coach, facing forward, on the 08:04 of 19 January. There is one change in Hamburg with 34 minutes to spare.',
      'Your tickets are attached. A copy on your phone is enough.',
    ],
    files: [{ name: 'Tickets Aarhus.pdf', size: '212 KB', icon: 'i-lucide-ticket' }],
  },
  {
    id: 'copy', folder: 'inbox', from: 'Leo Marchetti', email: 'leo@lowtide.example', hue: '#14b8a6', day: 'Yesterday', time: '15:47', label: 'clients',
    subject: 'Final names for the programme',
    body: [
      'Hi Ines,',
      'The line-up is final, I promise this time. Two spellings changed since the last list: it is Maren Holt with one L, and the quartet dropped the “The”.',
      'Everything else can go to print as it is.',
    ],
    earlier: [
      { from: 'Leo Marchetti', time: 'Monday, 11:02', body: ['Attached is the line-up. Two acts still have to confirm, so please keep some room at the bottom.'] },
      { from: 'Ines Okafor', time: 'Monday, 11:30', body: ['Room kept. I need the last names by Wednesday to make the print slot.'] },
    ],
  },
  {
    id: 'lunch', folder: 'inbox', from: 'Amara Osei', email: 'amara@halden.example', hue: '#eab308', day: 'Yesterday', time: '12:05', label: 'studio',
    subject: 'Lunch on Friday, my turn to cook',
    body: [
      'Hello all,',
      'I am making the peanut stew again, a big pot of it. Tell me by Thursday if you are in, and whether you want yours without chilli.',
      'Bring a bowl. We are down to four.',
    ],
  },
  {
    id: 'lease', folder: 'inbox', from: 'Pier Nine Studios', email: 'desk@piernine.example', hue: '#0ea5e9', day: 'Earlier', time: 'Fri',
    subject: 'Window cleaning next week',
    body: [
      'Dear tenants,',
      'The window cleaners are on the north side of the building on Wednesday morning. Please keep the sills clear and the windows shut until noon.',
      'Thank you, and sorry in advance for the ladder.',
    ],
  },
  {
    id: 'archive-talk', folder: 'inbox', from: 'Hanne Vestergaard', email: 'hanne@formskolen.example', hue: '#84cc16', day: 'Earlier', time: 'Thu', label: 'travel', starred: true,
    subject: 'Your talk in Aarhus',
    body: [
      'Dear Ines,',
      'We are so glad you are coming. You have the last slot of the day, 40 minutes with time for questions, in the old print hall. There is a projector, and a wall if you would rather pin things up.',
      'Could you send me a title and two sentences about the talk before the weekend?',
    ],
  },

  { id: 'd1', folder: 'drafts', from: USER.name, email: USER.email, to: 'Hanne Vestergaard', hue: '#64748b', day: 'Today', time: '08:12', subject: 'Re: Your talk in Aarhus', body: ['Dear Hanne,', 'A title, finally: “Leaving things out”. It is about posters that got better every time we removed something, and about how to'] },
  { id: 'd2', folder: 'drafts', from: USER.name, email: USER.email, to: 'Corvid Print Works', hue: '#64748b', day: 'Yesterday', time: '17:40', subject: 'Slot for Thursday', body: ['Hello,', 'Do you still have room on the A2 press on Thursday afternoon? It would be 300 sheets, two colours.'] },

  { id: 's1', folder: 'sent', from: USER.name, email: USER.email, to: 'Tomas Lindqvist', hue: '#64748b', day: 'Yesterday', time: '16:10', subject: 'Re: Low Tide posters, round two', body: ['The type is there now, thank you.', 'Can we try one with less in it? I keep wanting to take the sun out and see if it still holds.'] },
  { id: 's2', folder: 'sent', from: USER.name, email: USER.email, to: 'Rosa Benedetti', hue: '#64748b', day: 'Earlier', time: 'Thu', subject: 'Budget for the pier signs', body: ['Hi Rosa,', 'The painted version comes in a little under the vinyl one, and it will survive the salt. I would go for paint.', 'Ines'] },

  { id: 'a1', folder: 'archive', from: 'Rosa Benedetti', email: 'rosa@lowtide.example', hue: '#3b82f6', day: 'Earlier', time: '18 Dec', label: 'clients', subject: 'We got the permit', body: ['Ines!', 'The city said yes. The whole quay, both weekends, until eleven at night. I may have shouted in the tram.', 'More tomorrow, tonight we celebrate.'] },
  { id: 'a2', folder: 'archive', from: 'Yuki Arai', email: 'yuki@halden.example', hue: '#a855f7', day: 'Earlier', time: '15 Dec', label: 'studio', subject: 'Scans of the old tide tables', body: ['I scanned the 1962 tide tables from the flea market at 1200 dpi. The numerals are lovely, especially the 4.', 'They are on the shared drive under Reference.'] },
  { id: 'a3', folder: 'archive', from: 'Corvid Print Works', email: 'accounts@corvid.example', hue: '#64748b', day: 'Earlier', time: '9 Dec', label: 'invoices', subject: 'Invoice 2188, paid', body: ['Hello,', 'We received your payment for invoice 2188. Nothing left to do.'] },

  { id: 't1', folder: 'trash', from: 'Brightdesk', email: 'hello@brightdesk.example', hue: '#ef4444', day: 'Today', time: '07:02', subject: 'Last chance: 60% off standing desks', body: ['Only today, and probably tomorrow as well.', 'Stand up for your back with 60% off every desk in the shop.'] },
  { id: 't2', folder: 'trash', from: 'Pixel Weekly', email: 'news@pixelweekly.example', hue: '#8b5cf6', day: 'Yesterday', time: '06:00', subject: '37 gradients you need right now', body: ['This week: 37 gradients, 12 mockups and one long opinion about buttons.'] },
  { id: 't3', folder: 'trash', from: 'Conference Bot', email: 'noreply@confbot.example', hue: '#0ea5e9', day: 'Yesterday', time: '03:14', subject: 'You have 1 new connection suggestion', body: ['Someone you met in 2019 may also be at an event near you.'] },
  { id: 't4', folder: 'trash', from: 'Parcelo', email: 'updates@parcelo.example', hue: '#f59e0b', day: 'Earlier', time: 'Fri', subject: 'How did we do? Rate your delivery', body: ['Your parcel arrived on Friday. Tell us how the doorbell part went, it takes four minutes.'] },
  { id: 't5', folder: 'trash', from: 'Brightdesk', email: 'hello@brightdesk.example', hue: '#ef4444', day: 'Earlier', time: 'Thu', subject: 'Your cart misses you', body: ['You left one footrest behind. It is still thinking about you.'] },
]
