import todo from '../../TODO.md?raw'
import librariesdevTodo from '../../ui/librariesdev/TODO.md?raw'
import untitleduiTodo from '../../ui/untitledui/TODO.md?raw'

export type ItemStatus = 'done' | 'partial' | 'open' | 'not-planned'
export type Size = 'S' | 'M' | 'L' | 'XL'

export interface TodoItem {
  name: string
  status: ItemStatus
  size: Size
}

export interface SectionProgress {
  name: string
  priority: string
  items: TodoItem[]
  /** Items that count: everything but not planned */
  planned: number
  done: number
  partial: number
  open: number
  notPlanned: number
  /** (done + partial) / planned, 0–1 */
  share: number
  /** First open item in work order (S to XL) */
  next?: TodoItem
}

const STATUS: Record<string, ItemStatus> = { '✅': 'done', '🟡': 'partial', '⬜': 'open', '❌': 'not-planned' }
const SIZE_ORDER: Size[] = ['S', 'M', 'L', 'XL']
const PRIORITY_ORDER = ['high', 'medium', 'low']

function summarize(name: string, priority: string, items: TodoItem[]): SectionProgress {
  const count = (s: ItemStatus) => items.filter(i => i.status === s).length
  const notPlanned = count('not-planned')
  const planned = items.length - notPlanned
  const done = count('done')
  const partial = count('partial')
  const next = items
    .filter(i => i.status === 'open')
    .sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size))[0]
  return { name, priority, items, planned, done, partial, open: count('open'), notPlanned, share: planned ? (done + partial) / planned : 1, next }
}

/** Reads the section tables of TODO.md: `| status | priority | name | tier | group | difficulty | notes |` */
export function parseTodo(md: string) {
  const sections: SectionProgress[] = []
  let name = ''
  let priority = ''
  let items: TodoItem[] = []
  const flush = () => {
    if (name && items.length) sections.push(summarize(name, priority, items))
    items = []
  }
  for (const line of md.split('\n')) {
    const heading = line.match(/^## (.+)/)
    if (heading) {
      flush()
      name = heading[1]!.trim()
      continue
    }
    const cells = line.split('|').slice(1, -1).map(c => c.trim())
    const status = STATUS[cells[0] ?? '']
    if (!status || cells.length < 7) continue
    priority = cells[1]!
    items.push({ name: cells[2]!, status, size: (cells[5]!.match(/^(XL|S|M|L)\b/)?.[1] ?? 'M') as Size })
  }
  flush()
  sections.sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority))
  const all = summarize('All', '', sections.flatMap(s => s.items))
  // Work order: by priority, then small first
  const next = sections.find(s => s.next)
  return { sections, all: { ...all, next: next?.next, nextSection: next?.name } }
}

export type CatalogProgress = ReturnType<typeof parseTodo>

/** Progress per collection: agentui in the root TODO.md, others in their own folder */
const progressByCollection: Record<string, CatalogProgress> = {
  agentui: parseTodo(todo),
  librariesdev: parseTodo(librariesdevTodo),
  untitledui: parseTodo(untitleduiTodo),
}

export function progressOf(collection: string): CatalogProgress | undefined {
  return progressByCollection[collection]
}
