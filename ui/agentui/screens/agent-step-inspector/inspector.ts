/** One thing the agent did for an item, drawn as a bar on the step's time axis */
export interface TraceRow {
  label: string
  /** Line under the label */
  detail?: string
  /** Duration in ms */
  ms: number
  /** tool: a call (cyan) · think: thinking or writing (violet) */
  kind?: 'tool' | 'think'
  /** Iconify name; without one a small dot */
  icon?: string
  /** The agent's pixel mark instead of an icon */
  mark?: boolean
  /** Its reasoning, behind a Why button */
  why?: string
  /** The row that needs a fix (amber) */
  fix?: boolean
}

export interface InspectorField {
  key: string
  icon?: string
  value: string
}

export interface InspectorSuggestion {
  /** Button text, e.g. "Re-run with the 5 best and a link in bio" */
  label: string
  /** What the agent should do differently – passed to rerun */
  note: string
  /** What changes once the item ran again: items by step id and item id; an unknown item id is added */
  patch: Record<string, Record<string, Partial<InspectorItem>>>
  /** Read out when it lands */
  result?: string
}

export interface InspectorItem {
  id: string
  /** Row number in the source, shown in the list */
  row?: number
  title: string
  /** Line under the title in the list */
  sub: string
  input?: InspectorField[]
  /** Shown instead of input fields, e.g. for a trigger */
  inputNote?: string
  trace: TraceRow[]
  output: InspectorField[]
  /** Output values of the last run by key, for Compare */
  previous?: Record<string, string>
  /** Why it needs a fix */
  fix?: string
  /** A prepared answer to Ask why, with the fix it suggests */
  ask?: {
    question: string
    /** **bold** marks words */
    answer: string
    suggestion?: InspectorSuggestion
  }
}

export interface InspectorStep {
  id: string
  label: string
  icon?: string
  /** The agent's pixel mark as the icon */
  mark?: boolean
  /** Heading of the list, e.g. "Posts written" */
  listTitle: string
  /** "What the agent did" for an agent step, "What it did" otherwise */
  traceTitle?: string
  /** Model name next to the trace heading */
  model?: string
  items: InspectorItem[]
}

export interface InspectorRun {
  title: string
  /** Run number */
  number: number
  /** e.g. "Mon, Dec 7, 09:00" */
  when: string
  /** Number of the run Compare looks at */
  previous?: number
  steps: InspectorStep[]
}

const SHEET = 'i-selfhst-google-sheets'
const DOC = 'i-selfhst-google-docs'
const INSTA = 'i-selfhst-instagram'
const BRIEF = 'i-hugeicons-note-01'
const POST = 'i-hugeicons-text-align-left'
const CHARS = 'i-hugeicons-text-font'
const RESULT = 'i-hugeicons-checkmark-circle-02'
const CLOCK = 'i-hugeicons-clock-01'
const ZONE = 'i-hugeicons-globe'
const DATE = 'i-hugeicons-calendar-03'

const EMPTY_POST = 'Please provide the idea, platform and notes you\'d like this post to cover, and I\'ll write it for you.'
const TOO_LONG = 'Too long – Instagram cuts captions at 2,200 characters'

const posts = [
  {
    row: 2,
    title: 'Brewing at home: 3 mistakes',
    brief: '3 mistakes people make with a French press – friendly, end with a question',
    post: 'Your French press deserves better. 3 mistakes we see every week: water too hot, grind too fine, pressing too soon. Which one are you guilty of? #HomeBrewing #CoffeeTips',
    chars: '168',
    wrote: 1200,
    why: 'Three mistakes, one short line each, and end with a question so people answer in the comments.',
    date: '2026-12-07 09:00',
  },
  {
    row: 3,
    title: 'Meet the roaster',
    brief: 'Introduce Mara, our head roaster – 12 years, her favourite bean, one tip',
    post: 'Meet Mara – 12 years at the roaster and still excited about every batch. Her favourite right now: Ethiopia Guji. Her tip: rest your beans 5 days. #MeetTheRoaster #SpecialtyCoffee',
    chars: '178',
    wrote: 1200,
    why: 'Lead with her name and the 12 years, then the bean and the tip – one line each.',
    date: '2026-12-09 09:00',
  },
  {
    row: 4,
    title: 'Holiday gift guide',
    brief: 'Gift ideas for coffee lovers under $30 – list them all with prices',
    post: 'Still looking for a gift? Here are 14 ideas under $30 for the coffee lover in your life: 1. Hand grinder – $28. 2. Pour-over kit – $24. 3. Ethiopia Guji, 250 g – $16. 4. Travel mug – $22. 5. Cupping spoon – $12. 6. Milk frother – $19. 7. Coffee scale – $26. 8. …',
    chars: '2,412',
    wrote: 3900,
    why: 'The brief says to list them all with prices, so I\'ll write every one of the 14 ideas as a numbered list, each with its price, and close with the two usual hashtags.',
    gifts: true,
  },
]

const FIXED_POST = 'Still looking for a gift? Our 5 favourites under $30 for the coffee lover in your life: a hand grinder, a pour-over kit, a bag of Ethiopia Guji, a travel mug and a cupping spoon. Prices and 9 more ideas in our bio. #GiftGuide #CoffeeLovers'

function writeTrace(p: typeof posts[number], fixed = false): TraceRow[] {
  return [
    { label: 'Looked at 6 past posts', detail: 'Last 30 days – friendly, short lines, 2 hashtags', ms: 820, kind: 'tool', icon: INSTA },
    { label: 'Read Brand voice', detail: '“At most 2 hashtags. No emoji in the first line.”', ms: 310, kind: 'tool', icon: DOC },
    ...(p.gifts ? [{ label: 'Read 14 gift ideas', detail: 'Content calendar › Gift ideas · all under $30', ms: 286, kind: 'tool' as const, icon: SHEET }] : []),
    { label: 'Planned the post', ms: 1600, kind: 'think', mark: true, why: fixed ? 'Keep the 5 best ideas without prices, point to the bio for the rest and close with the two usual hashtags.' : p.why },
    { label: 'Wrote the post', ms: fixed ? 1200 : p.wrote, kind: 'think', fix: p.gifts && !fixed },
  ]
}

function checkTrace(chars: string, ok: boolean): TraceRow[] {
  return [
    { label: 'Under 2,200 characters', detail: `${chars} characters`, ms: 2, kind: 'tool', fix: !ok },
    { label: 'At most 2 hashtags', detail: '2 hashtags', ms: 1, kind: 'tool' },
    { label: 'No placeholder text', detail: 'The post is written out', ms: 3, kind: 'tool' },
  ]
}

const TIME_FIELDS: InspectorField[] = [{ key: 'timestamp', icon: CLOCK, value: '2026-12-07T09:00:00' }, { key: 'timezone', icon: ZONE, value: 'Europe/Vienna' }]

function saveItem(p: { row: number, title: string, chars: string }, date: string): InspectorItem {
  return {
    id: `r${p.row}`,
    row: p.row,
    title: p.title,
    sub: `Scheduled · ${date}`,
    input: [{ key: 'chars', icon: CHARS, value: p.chars }, { key: 'result', icon: RESULT, value: 'Ready' }],
    trace: [{ label: `Updated row ${p.row}`, detail: 'content, status = Scheduled, scheduled_date', ms: 384, kind: 'tool', icon: SHEET }],
    output: [{ key: 'status', icon: RESULT, value: 'Scheduled' }, { key: 'date', icon: DATE, value: date }],
  }
}

/** The weekly content run the screen shows when it gets no run of its own */
export function sampleRun(): InspectorRun {
  const gift = posts[2]!
  return {
    title: 'Weekly content posts',
    number: 1284,
    when: 'Mon, Dec 7, 09:00',
    previous: 1283,
    steps: [
      {
        id: 'trigger',
        label: 'Every Monday',
        icon: CLOCK,
        listTitle: 'Run started',
        traceTitle: 'What it did',
        items: [{
          id: 'run',
          title: 'Monday, Dec 7',
          sub: 'Mon 09:00 · Europe/Vienna',
          inputNote: 'A trigger starts the run – nothing comes in.',
          trace: [{ label: 'Schedule fired', detail: 'Every Monday at 9:00 · Europe/Vienna', ms: 8, kind: 'tool' }],
          output: TIME_FIELDS,
        }],
      },
      {
        id: 'read',
        label: 'Read ideas',
        icon: SHEET,
        listTitle: 'Ideas from the sheet',
        traceTitle: 'What it did',
        items: posts.map(p => ({
          id: `r${p.row}`,
          row: p.row,
          title: p.title,
          sub: p.brief,
          input: TIME_FIELDS,
          trace: [
            { label: 'Read 11 rows', detail: 'Content calendar › Ideas · A2:F12', ms: 398, kind: 'tool', icon: SHEET },
            { label: 'Kept rows with status Idea', detail: '3 of 11 rows', ms: 14, kind: 'tool' },
          ],
          output: [{ key: 'brief', icon: BRIEF, value: p.brief }],
        })),
      },
      {
        id: 'write',
        label: 'Write post',
        mark: true,
        listTitle: 'Posts written',
        traceTitle: 'What the agent did',
        model: 'Sonnet 5.5',
        items: posts.map(p => ({
          id: `r${p.row}`,
          row: p.row,
          title: p.title,
          sub: `${p.chars} characters`,
          input: [{ key: 'brief', icon: BRIEF, value: p.brief }],
          trace: writeTrace(p),
          output: [{ key: 'post', icon: POST, value: p.post }, { key: 'chars', icon: CHARS, value: p.chars }],
          previous: { post: EMPTY_POST, chars: '101' },
          ...(p.gifts && {
            fix: TOO_LONG,
            ask: {
              question: 'Why is it so long?',
              answer: 'The brief says **list them all with prices**, so I wrote all 14 ideas from the Gift ideas tab. That\'s **2,412 characters** – Instagram cuts captions at 2,200, so Check post stopped it. I\'d keep the 5 best and point to the bio for the rest.',
              suggestion: {
                label: 'Re-run with the 5 best and a link in bio',
                note: 'Keep the 5 best ideas and point to the bio for the rest',
                result: 'Row 4 ran again – 239 characters, it passes the check',
                patch: {
                  write: { r4: { sub: '239 characters', fix: undefined, trace: writeTrace(gift, true), output: [{ key: 'post', icon: POST, value: FIXED_POST }, { key: 'chars', icon: CHARS, value: '239' }] } },
                  check: { r4: { sub: 'Ready', fix: undefined, input: [{ key: 'post', icon: POST, value: FIXED_POST }, { key: 'chars', icon: CHARS, value: '239' }], trace: checkTrace('239', true), output: [{ key: 'chars', icon: CHARS, value: '239' }, { key: 'result', icon: RESULT, value: 'Ready' }] } },
                  save: { r4: saveItem({ row: 4, title: gift.title, chars: '239' }, '2026-12-11 09:00') },
                },
              },
            },
          }),
        })),
      },
      {
        id: 'check',
        label: 'Check post',
        icon: 'i-hugeicons-source-code',
        listTitle: 'Posts checked',
        traceTitle: 'What it did',
        items: posts.map((p) => {
          const ok = !p.gifts
          return {
            id: `r${p.row}`,
            row: p.row,
            title: p.title,
            sub: ok ? 'Ready' : 'Too long',
            input: [{ key: 'post', icon: POST, value: p.post }, { key: 'chars', icon: CHARS, value: p.chars }],
            trace: checkTrace(p.chars, ok),
            output: [{ key: 'chars', icon: CHARS, value: p.chars }, { key: 'result', icon: RESULT, value: ok ? 'Ready' : 'Too long' }],
            ...(!ok && { fix: 'Over 2,200 characters – it stops here until Write post fixes it' }),
          }
        }),
      },
      {
        id: 'save',
        label: 'Save to sheet',
        icon: SHEET,
        listTitle: 'Posts scheduled',
        traceTitle: 'What it did',
        items: posts.filter(p => p.date).map(p => saveItem(p, p.date!)),
      },
    ],
  }
}

/** "820ms", "1.6s" */
export function formatMs(ms: number) {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1).replace(/\.0$/, '')}s`
}
