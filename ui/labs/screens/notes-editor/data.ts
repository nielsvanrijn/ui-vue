export interface NoteInk {
  name: string
  /** Any CSS colour dark enough for white text */
  color: string
}

export interface NoteSection {
  id: string
  heading: string
  html: string
  /** Left out of the published page and covered with ink in the editor */
  private?: boolean
}

export interface NoteComment {
  id: string
  who: string
  when: string
  text: string
}

export interface NoteDoc {
  id: string
  folder: string
  title: string
  /** Name of the cover ink */
  ink: string
  updated: string
  sections: NoteSection[]
  /** When it went online; undefined for a draft */
  published?: string
  /** Edited since it went online */
  changed?: boolean
  /** Only the owner can open it */
  onlyMe?: boolean
  /** The dried cover as an image */
  print?: string
  people?: string[]
  comments?: NoteComment[]
}

export type NoteTone = 'Shorter' | 'Plainer'

export const TONES: NoteTone[] = ['Shorter', 'Plainer']

export const INKS: NoteInk[] = [
  { name: 'Verdigris', color: '#0b7364' },
  { name: 'Prussian', color: '#1f4e9e' },
  { name: 'Madder', color: '#b4234a' },
  { name: 'Walnut', color: '#84501f' },
  { name: 'Iron gall', color: '#43486e' },
]

export const FOLDERS = ['Journal', 'Handbook', 'Workshop']

const COSTS = [
  'We turn away about €1,900 in walk-in repairs every month. Against that, comebacks, the jobs we have to do twice, went from nine a week to three, and each one used to eat €74 in time and parts.',
  'That puts roughly €1,920 a month back in the till, so on paper the closed door pays for itself. In September we raised wages by four percent.',
]

const FRIDAY = [
  'In March we stopped taking repairs on Fridays. The first week, eleven people rattled the door. By June they had stopped, and a few had started leaving biscuits.',
  'Fridays are for the jobs that need a quiet room. Wheels get built from scratch. Hubs that came in gritty on Tuesday get the hour they deserve. Nobody answers the phone, which turns out to be most of the trick.',
  'Pick one day and tell everyone twice. Put the date on the door a month ahead, then put it on the invoices. Keep a number for real emergencies; ours has rung four times.',
]

/** Stands in for a model: new versions of the sample paragraphs, by their text */
export const REWRITES: Record<string, Record<NoteTone, string>> = {
  [FRIDAY[0]!]: {
    Shorter: 'In March we stopped taking repairs on Fridays. Eleven people rattled the door that first week. By June, some were leaving biscuits.',
    Plainer: 'Since March we have been closed for repairs on Fridays. Eleven people came by in the first week. By June nobody did, except to drop off biscuits.',
  },
  [COSTS[0]!]: {
    Shorter: 'We turn away about €1,900 in repairs a month. But jobs we have to do twice fell from nine a week to three, at €74 each.',
    Plainer: 'Closing costs us about €1,900 a month in missed repairs. We also make fewer mistakes: three jobs a week come back now, not nine. Each of those cost us €74.',
  },
  [COSTS[1]!]: {
    Shorter: 'That saves about €1,920 a month, so the closed door pays for itself. Wages went up four percent in September.',
    Plainer: 'Fewer mistakes save us about €1,920 a month, a little more than we lose. In September everyone got a four percent raise.',
  },
  [FRIDAY[1]!]: {
    Shorter: 'Fridays are for jobs that need a quiet room: building wheels, cleaning gritty hubs properly. Nobody answers the phone, which is most of the trick.',
    Plainer: 'On Fridays we do the work that needs concentration. We build wheels and take our time over worn hubs. The phone stays off, and that helps more than anything.',
  },
  [FRIDAY[2]!]: {
    Shorter: 'Pick a day and tell everyone twice: on the door a month ahead, and on the invoices. Keep an emergency number. Ours has rung four times.',
    Plainer: 'Choose one day. Announce it a month before, on the door and on every invoice. Give people a number for emergencies. We have had four calls so far.',
  },
}

export const DOCS: NoteDoc[] = [
  {
    id: 'fridays',
    folder: 'Journal',
    title: 'Why we close on Fridays',
    ink: 'Verdigris',
    updated: 'Edited 12 minutes ago',
    people: ['Ravi Menon', 'Marta Kowal'],
    comments: [
      { id: 'c1', who: 'Ravi Menon', when: '10:42', text: 'Do we want the money part online? I would keep that between us.' },
      { id: 'c2', who: 'Marta Kowal', when: '09:15', text: 'It was twelve people. I counted from behind the bench.' },
    ],
    sections: [
      { id: 'fridays-1', heading: '', html: `<p>${FRIDAY[0]}</p>` },
      { id: 'fridays-2', heading: 'What it costs us', html: COSTS.map(t => `<p>${t}</p>`).join('') },
      { id: 'fridays-3', heading: 'Behind the door', html: `<p>${FRIDAY[1]}</p><ul><li>Mornings: wheel building, and anything with bearings in it</li><li>Lunch: at the long bench, no tools on the table</li><li>Afternoons: one of us teaches, the other two learn</li></ul>` },
      { id: 'fridays-4', heading: 'If you want to try it', html: `<p>${FRIDAY[2]}</p><blockquote>I fixed more on my first quiet Friday than in the whole week before it.</blockquote><p>And buy a better radio.</p>` },
    ],
  },
  {
    id: 'tandem',
    folder: 'Journal',
    title: 'The tandem nobody collected',
    ink: 'Madder',
    updated: 'Edited 3 December',
    published: '3 December',
    people: ['Marta Kowal'],
    sections: [
      { id: 'tandem-1', heading: '', html: '<p>It came in on a wet Thursday in 2019, with two flat tyres and a note that said “soon”. The phone number on the ticket belonged to a dentist, who was very nice about it.</p><p>We kept it on the high hooks for six years. This autumn we took it down, trued both wheels and rode it to the coast.</p>' },
      { id: 'tandem-2', heading: 'What we found in the frame bag', html: '<ul><li>Half a map of Zeeland</li><li>A spoon</li><li>Two ferry tickets, one of them unused</li></ul>' },
      { id: 'tandem-3', heading: 'If it is yours', html: '<p>Come and tell us the colour of the bell. It is not the colour of the frame.</p>' },
    ],
  },
  {
    id: 'winter',
    folder: 'Journal',
    title: 'A winter bike is a dirty bike',
    ink: 'Prussian',
    updated: 'Edited 21 November',
    published: '21 November',
    sections: [
      { id: 'winter-1', heading: '', html: '<p>Salt does more harm in one week of January than rain does all summer. You do not need to wash the whole bike. You need a bucket, an old brush and four minutes.</p>' },
      { id: 'winter-2', heading: 'The four minutes', html: '<ul><li>Rinse the chain and the brakes with lukewarm water</li><li>Wipe the rims until the cloth stays grey, not black</li><li>Dry the chain, then oil it. In that order</li></ul>' },
    ],
  },
  {
    id: 'spring',
    folder: 'Journal',
    title: 'Ideas for spring',
    ink: 'Walnut',
    updated: 'Edited yesterday',
    sections: [
      { id: 'spring-1', heading: '', html: '<ul><li>A repair evening for the school across the road</li><li>Why second-hand wheels are often the better ones</li><li>An interview with the man who sharpens our tools</li></ul>' },
    ],
  },
  {
    id: 'first-week',
    folder: 'Handbook',
    title: 'Your first week',
    ink: 'Prussian',
    updated: 'Edited 14 October',
    people: ['Ravi Menon', 'Marta Kowal'],
    sections: [
      { id: 'first-1', heading: '', html: '<p>You will not fix a bicycle on your first day. You will open the door, make the coffee and listen to how people describe a noise.</p>' },
      { id: 'first-2', heading: 'By Friday you can', html: '<ul><li>Write a ticket that someone else understands</li><li>Find any tool without asking twice</li><li>Say “I do not know yet, I will call you”</li></ul>' },
    ],
  },
  {
    id: 'quotes',
    folder: 'Handbook',
    title: 'How we write a quote',
    ink: 'Verdigris',
    updated: 'Edited 2 September',
    people: ['Ravi Menon'],
    sections: [
      { id: 'quotes-1', heading: '', html: '<p>A quote is a promise with a number in it. Name the parts, name the hours, and say what happens if we find something worse.</p>' },
      { id: 'quotes-2', heading: 'Our margins', private: true, html: '<p>Parts go out at cost plus 28 percent, hours at €62. For regulars we may drop the hours to €54, never the parts.</p>' },
      { id: 'quotes-3', heading: 'Never on a quote', html: '<p>“Approximately”, “should be fine” and anything in capitals.</p>' },
    ],
  },
  {
    id: 'raises',
    folder: 'Handbook',
    title: 'Pay review 2027',
    ink: 'Iron gall',
    updated: 'Edited 19 December',
    onlyMe: true,
    sections: [
      { id: 'raises-1', heading: '', html: '<p>Marta runs the wheel bench on her own now, and her pay should say so. Ravi wants a four-day week in summer and has earned the asking.</p>' },
      { id: 'raises-2', heading: 'What we can carry', html: '<p>Two raises of six percent from March, if the lease stays where it is. Ask the landlord in January, before the talks.</p>' },
    ],
  },
  {
    id: 'stand',
    folder: 'Workshop',
    title: 'Truing stand, third repair',
    ink: 'Walnut',
    updated: 'Edited 8 December',
    people: ['Marta Kowal'],
    sections: [
      { id: 'stand-1', heading: '', html: '<p>The left arm drifts again after about twenty wheels. New bushing fitted, 0.2 mm shim behind it. If this fails, we buy one that is younger than we are.</p>' },
    ],
  },
  {
    id: 'torque',
    folder: 'Workshop',
    title: 'Torque values we trust',
    ink: 'Iron gall',
    updated: 'Edited 30 June',
    published: '30 June',
    sections: [
      { id: 'torque-1', heading: '', html: '<p>The number on the part wins. When there is none, start here.</p><ul><li>Stem to steerer: 5 Nm, both bolts in turn</li><li>Crank arm, square taper: 38 Nm</li><li>Cassette lockring: 40 Nm</li></ul>' },
    ],
  },
]
