<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentCursors from './AgentCursors.vue'
import { acceptSuggestion, type AgentCursor, type CursorAgent, type DocBlock, type DocComment, type DocSuggestion } from './cursors'

const AGENTS: CursorAgent[] = [
  { id: 'research', name: 'Researcher', avatar: 'i-logos-claude-icon', cost: 0.18 },
  { id: 'designer', name: 'Designer', avatar: 'i-logos-google-gemini-icon', cost: 0.17 },
  { id: 'coder', name: 'Coder', avatar: 'i-logos-mistral-ai-icon', cost: 0.14 },
  { id: 'writer', name: 'Writer', avatar: 'i-simple-icons-openai', cost: 0.09 },
]

const DOC: DocBlock[] = [
  { id: 'title', kind: 'title', text: 'Pulse 2.0 – launch brief' },
  { id: 'why', text: 'Teams lose about 40% of their week to status updates. Pulse turns that work into a short daily brief, so nobody has to write one.' },
  { id: 'hero', kind: 'image', width: 0.34, ratio: 2.5, float: 'left', loading: true, alt: 'The Monday brief on a laptop' },
  { id: 'hero-copy', text: 'The hero is the brief itself: one calm screen a team lead reads on Monday morning. Short, current and written from the work, so the week starts without a status meeting.' },
  { id: 'rollout', kind: 'heading', text: 'Rollout' },
  { id: 'code', kind: 'code', text: 'const rollout = {\n  waitlist: "Nov 3",\n  everyone: "second week of November",\n};' },
  { id: 'week', text: 'Launch week: one short post, a demo video and an email to the waitlist.' },
  { id: 'ships', kind: 'heading', text: 'What ships' },
  { id: 'i1', kind: 'item', text: 'Daily briefs for every project, written from the work itself' },
  { id: 'i2', kind: 'item', text: 'Nudges when a task has been quiet for too long' },
  { id: 'i3', kind: 'item', text: 'A weekly digest for leads, every Monday at nine' },
]

const TABLE: DocBlock[] = [
  { id: 't-title', kind: 'title', text: 'Launch checklist' },
  {
    id: 'tasks',
    kind: 'table',
    rows: [
      [{ id: 'h1', text: 'Task' }, { id: 'h2', text: 'Owner' }, { id: 'h3', text: 'Status' }],
      [{ id: 'r1a', text: 'Landing page copy' }, { id: 'r1b', text: 'Writer' }, { id: 'r1c', text: 'Done', tone: 'success' }],
      [{ id: 'r2a', text: 'Hero screenshot' }, { id: 'r2b', text: 'Designer' }, { id: 'r2c', text: 'In review', tone: 'info' }],
      [{ id: 'r3a', text: 'Rollout flags' }, { id: 'r3b', text: 'Coder' }, { id: 'r3c', text: 'Blocked', tone: 'warning' }],
    ],
  },
]
const NEW_ROW: DocBlock[] = [{ id: 'r4a', text: 'Waitlist email' }, { id: 'r4b', text: 'Researcher' }, { id: 'r4c', text: 'Drafting', tone: 'neutral' }]

const agents = ref<CursorAgent[]>(AGENTS.map(a => ({ ...a })))
const blocks = ref<DocBlock[]>([])
const suggestions = ref<DocSuggestion[]>([])
const cursors = ref<Record<string, AgentCursor | null>>({})
const comments = ref<DocComment[]>([])
const tab = ref('doc')
const table = ref<DocBlock[]>(TABLE.map(b => ({ ...b })))
const tableCursors = ref<Record<string, AgentCursor | null>>({})

const timers = new Set<ReturnType<typeof setTimeout>>()
function later(ms: number, fn: () => void) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}
function stop() {
  timers.forEach(clearTimeout)
  timers.clear()
}

const textOf = (id: string) => blocks.value.find(b => b.id === id)?.text ?? ''
function move(agent: string, c: AgentCursor | null) {
  cursors.value = { ...cursors.value, [agent]: c }
}
function spend(agent: string, amount: number) {
  agents.value = agents.value.map(a => (a.id === agent ? { ...a, cost: (a.cost ?? 0) + amount } : a))
}
function patchBlock(id: string, patch: Partial<DocBlock>) {
  blocks.value = blocks.value.map(b => (b.id === id ? { ...b, ...patch } : b))
}

/** Selects a phrase, then replaces it letter by letter */
function rewrite(at: number, agent: string, block: string, phrase: string, insert: string, note: string, doing: string) {
  later(at, () => {
    const i = textOf(block).indexOf(phrase)
    if (i >= 0) move(agent, { block, at: i, select: phrase.length, doing: cursors.value[agent]?.doing })
  })
  later(at + 900, () => {
    const i = textOf(block).indexOf(phrase)
    if (i < 0) return
    const id = `${agent}-${block}`
    suggestions.value = [...suggestions.value.filter(s => s.id !== id), { id, agent, block, at: i, remove: phrase, insert: '', note }]
    move(agent, { block, in: id, at: 0, doing, typing: true })
    ;[...insert].forEach((_, n) => later(90 * (n + 1), () => {
      if (!suggestions.value.some(s => s.id === id)) return
      const text = insert.slice(0, n + 1)
      suggestions.value = suggestions.value.map(s => (s.id === id ? { ...s, insert: text } : s))
      move(agent, { block, in: id, at: text.length, doing, typing: n < insert.length - 1 })
      spend(agent, 0.004)
    }))
  })
}

function typeComment(at: number, id: string, agent: string, block: string, text: string, place: Partial<DocComment>) {
  later(at, () => {
    comments.value = [...comments.value.filter(c => c.id !== id), { id, agent, block, text: '', open: true, ...place }]
    move(agent, { block: id, doing: 'Leaving a note' })
  })
  ;[...text].forEach((_, n) => later(at + 500 + n * 45, () => {
    comments.value = comments.value.map(c => (c.id === id ? { ...c, text: text.slice(0, n + 1) } : c))
  }))
  later(at + 900 + text.length * 45, () => {
    comments.value = comments.value.map(c => (c.id === id ? { ...c, open: false } : c))
  })
}

function play() {
  stop()
  blocks.value = DOC.map(b => ({ ...b }))
  suggestions.value = []
  comments.value = []
  agents.value = AGENTS.map(a => ({ ...a }))
  cursors.value = {
    research: { block: 'why', at: 0, doing: 'Reading the brief' },
    designer: { block: 'hero', doing: 'Placing the hero shot' },
    coder: { block: 'code', at: 0, doing: 'Reading the plan' },
    writer: null,
  }

  later(600, () => move('research', { block: 'why', at: 10, doing: 'Checking the numbers' }))
  rewrite(1200, 'research', 'why', 'about 40%', '38%', 'The 2026 survey of 1,200 teams says 38%', 'Fixing the number')

  later(1400, () => move('designer', { block: 'hero', point: 'corner', doing: 'Resizing' }))
  ;[0.36, 0.38, 0.4, 0.42].forEach((w, n) => later(1900 + n * 260, () => patchBlock('hero', { width: w })))
  later(3400, () => patchBlock('hero', { loading: false }))
  later(3700, () => move('designer', { block: 'hero', doing: 'Looks right' }))

  later(1800, () => move('coder', { block: 'code', at: textOf('code').indexOf('second'), doing: 'Reading the plan' }))
  rewrite(2600, 'coder', 'code', 'second week of November', 'Nov 10', 'Matches the release calendar', 'Fixing the date')

  later(3600, () => move('writer', { block: 'title', at: 0, doing: 'Reading the title' }))
  rewrite(4300, 'writer', 'title', 'brief', 'plan', 'It is a plan by now, not a brief', 'Sharpening the title')

  typeComment(6200, 'c-rollout', 'coder', 'rollout', 'Nov 10 is a Monday – the support team is fully staffed that week.', { x: 0 })
  later(7000, () => move('designer', null))
  typeComment(10400, 'c-week', 'research', 'week', 'Worth adding the changelog here?', { at: 37 })

  later(12600, () => move('research', { block: 'i2', at: textOf('i2').length, doing: 'Adding detail' }))
  later(13200, () => {
    const at = textOf('i2').length
    suggestions.value = [...suggestions.value, { id: 'research-i2', agent: 'research', block: 'i2', at, insert: '', note: 'Three days is what pilot teams asked for' }]
    const text = ' – three days by default'
    ;[...text].forEach((_, n) => later(70 * (n + 1), () => {
      if (!suggestions.value.some(s => s.id === 'research-i2')) return
      suggestions.value = suggestions.value.map(s => (s.id === 'research-i2' ? { ...s, insert: text.slice(0, n + 1) } : s))
      move('research', { block: 'i2', in: 'research-i2', at: n + 1, doing: 'Adding detail', typing: n < text.length - 1 })
      spend('research', 0.003)
    }))
  })
  later(9000, () => move('writer', null))
  later(11000, () => move('coder', { block: 'week', at: 0, doing: 'Waiting for review' }))
  later(28000, play)
}

function onAccept(s: DocSuggestion) {
  const next = acceptSuggestion(blocks.value, suggestions.value, s.id)
  blocks.value = next.blocks
  suggestions.value = next.suggestions
  // Whoever was typing in it stays where the text ends up
  for (const [id, c] of Object.entries(cursors.value)) {
    if (c?.in === s.id) move(id, { block: s.block, at: s.at + (c.at ?? 0), doing: c.doing })
  }
}
function onReject(s: DocSuggestion) {
  suggestions.value = suggestions.value.filter(x => x.id !== s.id)
  for (const [id, c] of Object.entries(cursors.value)) {
    if (c?.in === s.id) move(id, { block: s.block, at: s.at, doing: c.doing })
  }
}
function onAcceptAll() {
  for (const s of [...suggestions.value]) onAccept(s)
}

function playTable() {
  table.value = TABLE.map(b => ({ ...b, rows: b.rows?.map(r => [...r]) }))
  tableCursors.value = { coder: { block: 'r3c', at: 0, select: 7, doing: 'Unblocking the flags' }, research: { block: 'r2a', at: 4, doing: 'Reading the list' } }
  later(1600, () => {
    table.value = table.value.map(b => (b.rows ? { ...b, rows: [...b.rows, NEW_ROW] } : b))
    tableCursors.value = { ...tableCursors.value, research: { block: 'r4a', at: 14, doing: 'Adding a task' } }
  })
}
function onTab(id: string) {
  tab.value = id
  if (id === 'table') playTable()
}

const view = computed(() => (tab.value === 'table'
  ? { blocks: table.value, cursors: tableCursors.value, suggestions: [], comments: [] }
  : { blocks: blocks.value, cursors: cursors.value, suggestions: suggestions.value, comments: comments.value }))

blocks.value = DOC.map(b => ({ ...b }))
onMounted(play)
onBeforeUnmount(stop)
</script>

<template>
  <div class="mx-auto w-full max-w-[720px]">
    <AgentCursors
      :tab="tab"
      title="Product / Launches"
      :tabs="[{ id: 'doc', label: 'Doc' }, { id: 'table', label: 'Table' }]"
      :agents="agents"
      :blocks="view.blocks"
      :cursors="view.cursors"
      :suggestions="view.suggestions"
      :comments="view.comments"
      :height="580"
      :on-accept-all="onAcceptAll"
      :on-resolve-comment="(c) => (comments = comments.filter(x => x.id !== c.id))"
      :on-reply="(c) => (comments = comments.map(x => (x.id === c.id ? { ...x, open: false } : x)))"
      @accept="onAccept"
      @reject="onReject"
      @update:tab="onTab"
    >
      <template #avatar="{ agent }">
        <UIcon v-if="agent.avatar" :name="agent.avatar" class="size-3.5" />
      </template>
    </AgentCursors>
  </div>
</template>
