import { onBeforeUnmount, ref, type Ref } from 'vue'
import type { ThinkingStep } from '../../chat/thinking-state/ThinkingState.vue'
import type { ShellArtifact, ShellChat, ShellNavItem, WorkspaceSource } from '../app-shell/shell'

export interface ScreenUser {
  name: string
  avatar?: string
  email?: string
}

/** A piece of an answer: a paragraph, a bold line, a bullet list or a named slot of the thread */
export type ChatBlock =
  | { p: string }
  | { h: string }
  | { ul: string[] }
  | { slot: string }

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  /** The user's words */
  text?: string
  /** Live thinking steps; the message streams its blocks once they are done */
  thinking?: ThinkingStep[]
  /** A finished "Worked for …" line */
  worked?: string
  blocks?: ChatBlock[]
  /** Words of the blocks shown so far, while it streams */
  shown?: number
}

export const CHAT_NAV: ShellNavItem[] = [
  { label: 'New chat', icon: 'i-hugeicons-pencil-edit-02' },
  { label: 'Folders', icon: 'i-hugeicons-folder-01' },
  { label: 'Integrations', icon: 'i-hugeicons-dashboard-square-02' },
]

export const CHAT_PROJECTS = ['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']

export const CHAT_CHATS: ShellChat[] = [
  { id: 'c-q3-messaging', title: 'Q3 launch messaging', pinned: true },
  { id: 'c-ad-hooks', title: 'Ad hooks for the linen overshirt', project: 'Q3 Campaign', unread: true },
  { id: 'c-budget', title: 'Q3 budget split by channel', project: 'Q3 Campaign' },
  { id: 'c-onboarding', title: 'Onboarding email draft' },
  { id: 'c-calendar', title: 'August content calendar' },
]

export const START_SOURCES: WorkspaceSource[] = [
  { id: 'geo', title: 'GEO: Generative Engine Optimization', source: 'arxiv.org', mark: 'A' },
  { id: 'tokens', title: 'Design tokens – naming guide', source: 'notion.so', mark: 'N', artifact: 'naming-guide.md' },
  { id: 'checklist', title: 'Q3 launch checklist', source: 'linear.app', mark: 'L', artifact: 'launch-checklist.md' },
  { id: 'budget', title: 'Q3 launch budget', source: 'sheets.google.com', mark: 'S', artifact: 'q3-budget.xlsx' },
]

export const START_ARTIFACTS: Record<string, ShellArtifact> = {
  'naming-guide.md': { doc: { title: 'Design tokens – naming guide', paragraphs: ['Name a token after its role, not its value: text-muted, not grey-500.', 'Keep one scale per property and reuse it across components.'] } },
  'launch-checklist.md': { doc: { title: 'Q3 launch checklist', bullets: ['[x] Freeze the feature list', '[x] Brief the support team', '[ ] Record the demo video', '[ ] Send the launch email'] } },
  'q3-budget.xlsx': { table: [['Item', 'Owner', 'Budget'], ['Paid social', 'Mara', '12000'], ['Events', 'Jonas', '8500'], ['Content', 'Lea', '4200'], ['Total', '', '=SUM(C2:C4)']] },
}

export const QUICK_PROMPTS = [
  { label: 'Company knowledge', icon: 'i-hugeicons-database-01' },
  { label: 'Create document', icon: 'i-hugeicons-sticky-note-02' },
  { label: 'Create presentation', icon: 'i-hugeicons-presentation-bar-chart-02' },
  { label: 'Create table', icon: 'i-hugeicons-table-01' },
  { label: 'Generate image', icon: 'i-hugeicons-image-01' },
  { label: 'Deep research', icon: 'i-hugeicons-telescope-01' },
  { label: 'Visualize data', icon: 'i-hugeicons-chart-column' },
]

export function greeting(hour: number) {
  if (hour < 5 || hour >= 18) return 'Good evening'
  if (hour < 12) return 'Good morning'
  return 'Good afternoon'
}

export function words(blocks: ChatBlock[] = []) {
  return blocks.reduce((n, b) => n + ('p' in b ? count(b.p) : 'h' in b ? count(b.h) : 'ul' in b ? b.ul.reduce((m, li) => m + count(li), 0) : 1), 0)
}
function count(s: string) {
  return s.split(/\s+/).filter(Boolean).length
}

/** A sample answer to whatever was asked, the start page's default reply */
export function sampleAnswer(prompt: string): ChatBlock[] {
  return [
    { p: `Here are a few directions for “${prompt}”:` },
    { p: '1. Start with the problem customers name most often in reviews and support chats – it gives every idea a real reason to exist.' },
    { p: '2. Turn your strongest proof into the story: 412 orders of the Linen Overshirt last month make a good headline.' },
    { p: '3. Test two angles side by side for a week before you commit budget – desire-driven and problem–solution usually split clearly.' },
    { p: 'Want me to turn one of these into a brief or a first draft?' },
  ]
}

export const SAMPLE_STEPS: ThinkingStep[] = [
  { label: 'Reading your message', activeLabel: 'Reading your message' },
  { label: 'Looking through Q3 Campaign and Brand assets' },
  { label: 'Sorting ideas by effort and impact' },
]

/**
 * A thread that answers: send() adds your message and an answer that thinks (optional) and then
 * types its blocks in, word by word. Timers stop on unmount.
 */
export function useChatThread(initial: ChatMessage[] = []) {
  const messages: Ref<ChatMessage[]> = ref(initial.map(m => ({ ...m })))
  const busy = ref(false)
  let timer: ReturnType<typeof setInterval> | undefined
  let typing = false
  let n = 0

  function stream(id: string) {
    clearInterval(timer)
    typing = true
    timer = setInterval(() => {
      const m = messages.value.find(x => x.id === id)
      if (!m) return clearInterval(timer)
      const total = words(m.blocks)
      m.shown = Math.min(total, (m.shown ?? 0) + 2)
      if (m.shown >= total) {
        clearInterval(timer)
        typing = false
        m.shown = undefined
        busy.value = false
      }
    }, 60)
  }

  function send(text: string, answer: ChatBlock[], steps?: ThinkingStep[]) {
    if (busy.value) return
    busy.value = true
    const id = `a${++n}-${Date.now()}`
    messages.value = [
      ...messages.value,
      { id: `u${n}-${Date.now()}`, role: 'user', text },
      { id, role: 'assistant', thinking: steps, blocks: answer, shown: 0 },
    ]
    if (!steps?.length) stream(id)
  }

  /** Call when a message's thinking is done */
  function thought(id: string) {
    stream(id)
  }

  function stop() {
    clearInterval(timer)
    const m = messages.value.at(-1)
    if (m?.role === 'assistant' && m.shown !== undefined) {
      // Stopped while still thinking: the steps give way to a plain line
      if (!typing && m.thinking?.length) {
        m.thinking = undefined
        m.worked = 'Stopped'
      }
      m.blocks = cut(m.blocks ?? [], m.shown)
      m.shown = undefined
    }
    typing = false
    busy.value = false
  }

  onBeforeUnmount(() => clearInterval(timer))
  return { messages, busy, send, thought, stop }
}

function cut(blocks: ChatBlock[], n: number): ChatBlock[] {
  const out: ChatBlock[] = []
  let left = n
  for (const b of blocks) {
    if (left <= 0) break
    if ('p' in b || 'h' in b) {
      const text = 'p' in b ? b.p : b.h
      const w = text.split(/\s+/).filter(Boolean)
      const part = w.slice(0, left).join(' ')
      out.push('p' in b ? { p: part } : { h: part })
      left -= w.length
    }
    else if ('ul' in b) {
      const items: string[] = []
      for (const li of b.ul) {
        if (left <= 0) break
        const w = li.split(/\s+/).filter(Boolean)
        items.push(w.slice(0, left).join(' '))
        left -= w.length
      }
      out.push({ ul: items })
    }
    else {
      out.push(b)
      left--
    }
  }
  return out
}

/** The blocks as far as they have streamed, with how many words of each are visible */
export function visibleBlocks(m: ChatMessage): { block: ChatBlock, shown?: number }[] {
  if (m.shown === undefined) return (m.blocks ?? []).map(block => ({ block }))
  const out: { block: ChatBlock, shown?: number }[] = []
  let left = m.shown
  for (const block of m.blocks ?? []) {
    if (left <= 0) break
    const size = 'p' in block ? count(block.p) : 'h' in block ? count(block.h) : 'ul' in block ? block.ul.reduce((s, li) => s + count(li), 0) : 1
    out.push({ block, shown: left >= size ? undefined : left })
    left -= size
  }
  return out
}
