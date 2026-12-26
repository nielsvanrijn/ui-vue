/** Shared data of the AI Chat / Workflow Builder screen: the steps, their layout and the sample rows */

export type FlowTone = 'blue' | 'violet' | 'pink' | 'green' | 'amber'
export type StepState = 'idle' | 'running' | 'done' | 'warn' | 'skipped'
export type RunMode = 'sample' | 'live'
/** The first build reads the wrong columns; the fixed one passes */
export type FlowVersion = 'first' | 'fixed'

export interface FlowGroup {
  id: string
  label: string
  tone: FlowTone
}

export interface FlowStep {
  id: string
  name: string
  /** App or model, under the name */
  app: string
  task: string
  group: string
  /** Iconify name; `mark` draws the assistant's dot mark instead */
  icon?: string
  mark?: number[]
  /** Reads or writes the sheet: its name links to it */
  sheet?: boolean
  col: number
  row: number
}

export interface FlowEdge {
  from: string
  to: string
  /** Name of the branch, shown in italics until items take it */
  branch?: string
  /** What took the line once it ran */
  count: string
}

export interface FlowTable {
  cols: string[]
  rows: string[][]
}

export interface StepRun {
  /** "1 item", "2 failed" */
  items: string
  ms: string
  /** Shown as `items · ms`; warn keeps the items in the meta line */
  state: 'done' | 'warn'
  input: FlowTable | string
  output: FlowTable
}

export const FLOW_PROMPT = 'Every Monday, turn the ideas in my Content calendar sheet into Instagram posts and schedule them across the week'
export const FLOW_TITLE = 'Weekly content posts'
export const FLOW_SHEET = 'Content calendar'
export const FLOW_SUGGESTIONS = [
  FLOW_PROMPT,
  'When a deal closes in HubSpot, post it to #wins in Slack',
]
export const FLOW_NEXT = ['Add LinkedIn as a second platform', 'Send me a Slack note after each run']

/** The assistant's mark and the model step's mark, row by row */
export const ASSISTANT_MARK = [0, 1, 0, 1, 1, 1, 1, 0, 1]
export const MODEL_MARK = [1, 1, 1, 1, 1, 1, 1, 0, 1]

export const SHEETS_ICON = 'i-selfhst-google-sheets'

export const GROUPS: FlowGroup[] = [
  { id: 'ingest', label: 'Ingest', tone: 'blue' },
  { id: 'follow', label: 'Follow-up', tone: 'pink' },
  { id: 'generate', label: 'Generate', tone: 'violet' },
  { id: 'schedule', label: 'Schedule', tone: 'green' },
  { id: 'review', label: 'Review', tone: 'amber' },
]

/** In the order they drop in */
export const STEPS: FlowStep[] = [
  { id: 'trigger', name: 'Every Monday 9:00', app: 'Schedule', task: 'Starts the run each week', group: 'ingest', icon: 'i-hugeicons-clock-01', col: 0, row: 0 },
  { id: 'read', name: 'Read content ideas', app: 'Google Sheets', task: 'Reads the rows marked Idea', group: 'ingest', icon: SHEETS_ICON, sheet: true, col: 1, row: 0 },
  { id: 'write', name: 'Write post', app: 'Sonnet 5.5', task: 'An Instagram post per idea', group: 'generate', mark: MODEL_MARK, col: 2, row: 0 },
  { id: 'check', name: 'Check post', app: 'Code', task: 'Length, hashtags, no placeholder', group: 'generate', icon: 'i-hugeicons-source-code', col: 3, row: 0 },
  { id: 'save', name: 'Write back + schedule', app: 'Google Sheets', task: 'Sets the post, date and status', group: 'schedule', icon: SHEETS_ICON, sheet: true, col: 4, row: 0 },
  { id: 'review', name: 'Flag for review', app: 'Slack', task: 'Sends failed posts to #content', group: 'review', icon: 'i-logos-slack-icon', col: 4, row: 1 },
  { id: 'ask', name: 'Ask for a brief', app: 'Gmail', task: 'Emails the idea\'s owner', group: 'follow', icon: 'i-logos-google-gmail', col: 2, row: 1 },
]

export const EDGES: FlowEdge[] = [
  { from: 'trigger', to: 'read', count: '1 item' },
  { from: 'read', to: 'write', branch: 'with brief', count: '2 with brief' },
  { from: 'read', to: 'ask', branch: 'no brief', count: '1 without' },
  { from: 'write', to: 'check', count: '2 items' },
  { from: 'check', to: 'save', branch: 'passed', count: '2 passed' },
  { from: 'check', to: 'review', branch: 'failed', count: '2 failed' },
]

/* ---------- Layout (world px) ---------- */
export const CARD_W = 224
export const CARD_H = 88
export const TAG_H = 26
export const ROW_H = 154
/** Columns sit closer after a straight line than after a branch, which needs room for its label */
export const COL_X = [0, 296, 616, 912, 1232]
export const WORLD_W = COL_X[COL_X.length - 1]! + CARD_W
export const WORLD_H = TAG_H + ROW_H + CARD_H
const R = 8

export function stepPos(s: FlowStep) {
  return { x: COL_X[s.col]!, y: TAG_H + s.row * ROW_H }
}

/** The line between two steps and where its label sits */
export function edgePath(from: FlowStep, to: FlowStep) {
  const a = stepPos(from)
  const b = stepPos(to)
  const x0 = a.x + CARD_W
  const y0 = a.y + CARD_H / 2
  const x1 = b.x
  const y1 = b.y + CARD_H / 2
  if (y0 === y1) return { d: `M${x0} ${y0}H${x1}`, label: { x: (x0 + x1) / 2, y: y0 }, ports: [[x0, y0], [x1, y1]] }
  const bx = x0 + 22
  return {
    d: `M${x0} ${y0}H${bx - R}Q${bx} ${y0} ${bx} ${y0 + R}V${y1 - R}Q${bx} ${y1} ${bx + R} ${y1}H${x1}`,
    label: { x: (bx + R + x1) / 2, y: y1 },
    ports: [[x0, y0], [x1, y1]],
  }
}

/* ---------- Stacked layout (a canvas under 560px): one column, branches on rails to the left ---------- */
export const STACK_X = 30
/** Top of each card, in the stacked order; a new group leaves room for its tag */
const STACK_Y: Record<string, number> = { trigger: 26, read: 170, write: 356, check: 500, save: 686, review: 872, ask: 1058 }
/** x of the rail a branch runs down; the longer branch sits further out */
const RAIL_X: Record<string, number> = { ask: 9, review: 18 }
export const STACK_W = STACK_X + CARD_W
export const STACK_H = STACK_Y.ask! + CARD_H

export function stackPos(s: FlowStep) {
  return { x: STACK_X, y: STACK_Y[s.id]! }
}

/** Straight down the spine, or out of the card's left side along a rail; rails carry no label */
export function stackPath(from: FlowStep, to: FlowStep) {
  const a = stackPos(from)
  const b = stackPos(to)
  const rail = RAIL_X[to.id]
  if (rail === undefined) {
    const x = a.x + CARD_W / 2
    const y0 = a.y + CARD_H
    return { d: `M${x} ${y0}V${b.y}`, label: { x, y: (y0 + b.y) / 2 } as { x: number, y: number } | undefined, ports: [[x, y0], [x, b.y]] }
  }
  const y0 = a.y + CARD_H / 2
  const y1 = b.y + CARD_H / 2
  return {
    d: `M${a.x} ${y0}H${rail + R}Q${rail} ${y0} ${rail} ${y0 + R}V${y1 - R}Q${rail} ${y1} ${rail + R} ${y1}H${b.x}`,
    label: undefined,
    ports: [[a.x, y0], [b.x, y1]],
  }
}

/* ---------- Sample rows ---------- */
const TICK: FlowTable = { cols: ['timestamp', 'day', 'timezone'], rows: [['2026-12-07T09:00:00', 'Monday', 'Europe/Vienna']] }
const IDEAS: FlowTable = {
  cols: ['row_number', 'topic', 'platform', 'content', 'status'],
  rows: [
    ['2', 'Brewing at home: 3 mistakes', 'Instagram', '3 mistakes people make with a French press – friendly, end with a question', 'Idea'],
    ['3', 'Meet the roaster', 'Instagram', 'Introduce Mara, our head roaster – 12 years, her favourite bean, one tip', 'Idea'],
    ['6', 'Holiday gift guide', 'Instagram', '', 'Idea'],
  ],
}
const POST_1 = 'Your French press deserves better. 3 mistakes we see every week: water too hot, grind too fine, pressing too soon. Which one are you guilty of? #HomeBrewing #CoffeeTips'
const POST_2 = 'Meet Mara – 12 years at the roaster and still excited about every batch. Her favourite right now: Ethiopia Guji. Her tip: rest your beans 5 days. #MeetTheRoaster #SpecialtyCoffee'
export const PLACEHOLDER = 'Please provide the idea, platform and notes you\'d like this post to cover, and I\'ll write it for you.'
const BRIEFED: FlowTable = { cols: IDEAS.cols, rows: IDEAS.rows.slice(0, 2) }
const POSTS = (a: string, b: string): FlowTable => ({
  cols: ['row_number', 'topic', 'post'],
  rows: [['2', 'Brewing at home: 3 mistakes', a], ['3', 'Meet the roaster', b]],
})
const CHECKED = (ok: boolean): FlowTable => ({
  cols: ['row_number', 'chars', 'hashtags', 'result'],
  rows: ok ? [['2', '168', '2', 'Ready'], ['3', '178', '2', 'Ready']] : [['2', '101', '0', 'Placeholder'], ['3', '101', '0', 'Placeholder']],
})

export function stepRun(id: string, version: FlowVersion): StepRun | undefined {
  const fixed = version === 'fixed'
  switch (id) {
    case 'trigger': return { items: '1 item', ms: '8ms', state: 'done', input: 'The trigger has no input – it starts the run.', output: TICK }
    case 'read': return { items: '3 items', ms: '412ms', state: 'done', input: TICK, output: IDEAS }
    case 'ask': return {
      items: '1 item', ms: '190ms', state: 'done',
      input: { cols: IDEAS.cols, rows: [IDEAS.rows[2]!] },
      output: { cols: ['row_number', 'topic', 'sent_to', 'subject'], rows: [['6', 'Holiday gift guide', 'Mara (owner)', 'Brief needed: Holiday gift guide']] },
    }
    case 'write': return { items: '2 items', ms: '2.1s', state: 'done', input: BRIEFED, output: fixed ? POSTS(POST_1, POST_2) : POSTS(PLACEHOLDER, PLACEHOLDER) }
    case 'check': return fixed
      ? { items: '2 items', ms: '6ms', state: 'done', input: POSTS(POST_1, POST_2), output: CHECKED(true) }
      : { items: '2 failed', ms: '6ms', state: 'warn', input: POSTS(PLACEHOLDER, PLACEHOLDER), output: CHECKED(false) }
    case 'save': return {
      items: '2 items', ms: '384ms', state: 'done', input: CHECKED(true),
      output: { cols: ['row_number', 'content', 'status', 'scheduled_date'], rows: [['2', POST_1, 'Scheduled', '2026-12-07 09:00'], ['3', POST_2, 'Scheduled', '2026-12-09 09:00']] },
    }
    case 'review': return {
      items: '2 items', ms: '236ms', state: 'done', input: CHECKED(false),
      output: { cols: ['row_number', 'topic', 'reason', 'sent_to'], rows: [['2', 'Brewing at home: 3 mistakes', 'Placeholder post', '#content'], ['3', 'Meet the roaster', 'Placeholder post', '#content']] },
    }
  }
  return undefined
}

/* ---------- The sheet ---------- */
export interface SheetRow {
  n: string
  date: string
  platform: string
  topic: string
  content: string
  status: 'Scheduled' | 'Posted' | 'Draft' | 'Idea'
  changed?: boolean
}

export function sheetRows(written: boolean): SheetRow[] {
  return [
    written
      ? { n: '2', date: '2026-12-07 09:00', platform: 'Instagram', topic: 'Brewing at home: 3 mistakes', content: POST_1, status: 'Scheduled', changed: true }
      : { n: '2', date: '–', platform: 'Instagram', topic: 'Brewing at home: 3 mistakes', content: IDEAS.rows[0]![3]!, status: 'Idea' },
    written
      ? { n: '3', date: '2026-12-09 09:00', platform: 'Instagram', topic: 'Meet the roaster', content: POST_2, status: 'Scheduled', changed: true }
      : { n: '3', date: '–', platform: 'Instagram', topic: 'Meet the roaster', content: IDEAS.rows[1]![3]!, status: 'Idea' },
    { n: '4', date: '2026-11-30 09:00', platform: 'Instagram', topic: 'Cold brew in December?', content: 'Cold brew in December? Hear us out: it\'s smoother, sweeter and pairs with every cookie on the table. #ColdBrew #WinterCoffee', status: 'Posted' },
    { n: '5', date: '–', platform: 'LinkedIn', topic: 'We\'re hiring a barista', content: 'Warm, 3 lines – mornings, latte art, a team that cares', status: 'Draft' },
    { n: '6', date: '–', platform: 'Instagram', topic: 'Holiday gift guide', content: '–', status: 'Idea' },
  ]
}

/* ---------- The assistant's words ---------- */
export const SAY = {
  intro: 'Tell me what should happen on its own – I\'ll build the workflow on the right, test it with sample data and only touch your real data when you say so.',
  plan: 'On it – **Ingest** reads the ideas from your sheet every Monday; an idea without a brief goes to **Follow-up**, which asks its owner for one. **Generate** writes a post for each of the others and checks it. Posts that pass go to **Schedule** and back into the sheet with a date; any that fail go to **Review** in Slack.',
  built: 'Built – 7 steps. I\'ll test it with **sample rows** first, so nothing in your sheet changes.',
  found: 'Check post sent both posts to Slack for review. Found the problem:',
  fixes: [
    '**Write post got empty input.** The prompt was reading `Idea` / `Platform` / `Notes` – columns that aren\'t in your sheet – so it wrote placeholders. It now reads the brief from your **Content** column.',
    '**Write back** now sets **Scheduled date** (spread Mon–Fri) and **Status = Scheduled**, matching rows on `row_number`.',
  ],
  again: 'Testing again.',
  passed: 'Test passed – both posts took the **passed** branch: they fit Instagram and carry two hashtags. This used **sample data**: nothing was read or written.',
  done: 'Done – 2 posts are scheduled: **Mon 7 Dec** and **Wed 9 Dec** at 09:00. From now on it runs every Monday at 9.',
  later: 'Okay – nothing in your sheet changed. Say the word when you want the live test, or Publish and it starts next Monday.',
}

export const LIVE_ASK = {
  title: 'Run a live test on Content calendar?',
  text: 'Overwrites Content on 2 rows and sets their date and status',
}
