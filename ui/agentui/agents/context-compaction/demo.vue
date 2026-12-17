<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ContextCompaction, { type ContextApp, type ContextEntry } from './ContextCompaction.vue'

const APPS: ContextApp[] = [
  { name: 'GitHub', icon: 'i-simple-icons-github' },
  { name: 'Linear', icon: 'i-simple-icons-linear', color: '#5e6ad2' },
  { name: 'Vercel', icon: 'i-simple-icons-vercel', color: '#000', tile: '#fff' },
  { name: 'Terminal', icon: 'i-lucide-square-terminal' },
  { name: 'File system', icon: 'i-lucide-folder' },
  { name: 'Code search', icon: 'i-lucide-code-xml' },
  { name: 'Test runner', icon: 'i-lucide-flask-conical' },
  { name: 'Browser', icon: 'i-lucide-globe' },
  { name: 'Postgres', icon: 'i-logos-postgresql' },
  { name: 'Stripe', icon: 'i-simple-icons-stripe', color: '#635bff' },
  { name: 'Slack', icon: 'i-logos-slack-icon' },
  { name: 'Notion', icon: 'i-simple-icons-notion' },
  { name: 'Figma', icon: 'i-logos-figma' },
  { name: 'Docs search', icon: 'i-lucide-book-open' },
]

const BASE: ContextEntry[] = [
  { id: 'sys', kind: 'system', label: 'System prompt', tokens: 3200 },
  { id: 'tools', kind: 'tools', label: '14 tools', tokens: 9800, apps: APPS, total: 14 },
]
const RUN: ContextEntry[] = [
  { id: 'u1', kind: 'user', label: 'The cart total is off by a cent – can you fix it?', tokens: 400 },
  { id: 'a1', kind: 'assistant', label: 'Looking at how the cart adds up', tokens: 600 },
  { id: 't1', kind: 'tool', label: 'search_code · cart total', tokens: 6200, icon: 'i-hugeicons-search-01' },
  { id: 'f1', kind: 'file', label: 'src/cart/cart.ts', tokens: 18400 },
  { id: 't2', kind: 'tool', label: 'read_file · pricing.ts', tokens: 14100, icon: 'i-hugeicons-computer-terminal-01' },
  { id: 'a2', kind: 'assistant', label: 'Rounding happens per line, not on the total', tokens: 1200 },
  { id: 'f2', kind: 'file', label: 'src/cart/cart.test.ts', tokens: 22600 },
  { id: 't3', kind: 'tool', label: 'run_tests · 48 tests, 2 failed', tokens: 26300, icon: 'i-hugeicons-test-tube-01' },
  { id: 'a3', kind: 'assistant', label: 'Both failures are on the discount path', tokens: 900 },
  { id: 'f3', kind: 'file', label: 'src/cart/discounts.ts', tokens: 19800 },
  { id: 't4', kind: 'tool', label: 'edit_file · cart.ts', tokens: 8700, icon: 'i-hugeicons-pencil-edit-02' },
  { id: 't5', kind: 'tool', label: 'run_tests · 48 tests passed', tokens: 27400, icon: 'i-hugeicons-test-tube-01' },
  { id: 'a4', kind: 'assistant', label: 'All 48 pass – rounding moved to the total', tokens: 1100 },
]
const AFTER: ContextEntry[] = [
  { id: 'u2', kind: 'user', label: 'Nice. Round the tax line the same way?', tokens: 300 },
  { id: 'a5', kind: 'assistant', label: 'On it – the tax sits in its own file', tokens: 700 },
  { id: 'f4', kind: 'file', label: 'src/cart/tax.ts', tokens: 12200 },
]

const entries = ref<ContextEntry[]>([...BASE])
const compacting = ref<string[]>([])
let timers: ReturnType<typeof setTimeout>[] = []
const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
const stop = () => {
  timers.forEach(clearTimeout)
  timers = []
}

// Folds everything but the system prompt, tools and the newest two entries
function compact(then?: () => void) {
  const keep = new Set(['sys', 'tools', ...entries.value.filter(e => e.kind !== 'summary').slice(-2).map(e => e.id)])
  const fold = entries.value.filter(e => !keep.has(e.id) && e.kind !== 'summary')
  if (!fold.length) return
  compacting.value = fold.map(e => e.id)
  at(1700, () => {
    const before = fold.reduce((n, e) => n + e.tokens, 0)
    const summary: ContextEntry = {
      id: `sum-${Date.now()}`,
      kind: 'summary',
      label: 'Summary – bug found and fixed, all tests pass',
      tokens: Math.round(before * 0.03 / 100) * 100 || 600,
      replaces: fold.map(e => e.id),
      before,
      count: fold.length,
    }
    const first = entries.value.findIndex(e => e.id === fold[0]!.id)
    const rest = entries.value.filter(e => !summary.replaces!.includes(e.id))
    rest.splice(first, 0, summary)
    compacting.value = []
    entries.value = rest
    then?.()
  })
}

function play() {
  stop()
  entries.value = [...BASE]
  compacting.value = []
  let t = 900
  for (const e of RUN) {
    at(t, () => (entries.value = [...entries.value, e]))
    t += 625
  }
  at(t - 25, () => compact(() => {
    let u = 640
    for (const e of AFTER) {
      at(u, () => (entries.value = [...entries.value, e]))
      u += 625
    }
    at(u + 3600, play)
  }))
}
const onCompact = () => {
  stop()
  compact()
}

onMounted(play)
onBeforeUnmount(stop)
</script>

<template>
  <div class="mx-auto w-full max-w-[460px] py-10">
    <ContextCompaction title="Fix the cart total" model="Claude Sonnet" :entries="entries" :limit="200_000" :compacting="compacting" :on-compact="onCompact" />
  </div>
</template>
