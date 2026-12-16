<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ContextMap, { type ContextAgent, type ContextBlock, type ContextCompaction } from './ContextMap.vue'

const agents: ContextAgent[] = [
  { id: 'checkout', name: 'Checkout fixer', limit: 200_000, icon: 'i-logos-claude-icon' },
  { id: 'docs', name: 'Docs writer', limit: 128_000, icon: 'i-logos-claude-icon' },
]

const B = {
  system: { id: 'system', label: 'System prompt', kind: 'system', tokens: 6200, detail: 'Fixed for the session' },
  tools: { id: 'tools', label: 'Tool definitions', kind: 'tools', tokens: 14800, items: [{ label: 'read_file', icon: 'i-lucide-file' }, { label: 'edit_file', icon: 'i-lucide-square-pen' }, { label: 'run_tests', icon: 'i-lucide-flask-conical' }, { label: 'search_code', icon: 'i-lucide-search' }] },
  memory: { id: 'memory', label: 'Project memory', kind: 'memory', tokens: 9400, detail: 'CLAUDE.md' },
  spec: { id: 'spec', label: 'checkout.spec.ts', kind: 'file', tokens: 8200, detail: 'Read at 0:09' },
  payment: { id: 'payment', label: 'payment.ts', kind: 'file', tokens: 17600, detail: 'Read at 0:14' },
  run1: { id: 'run1', label: 'Test run · 20×', kind: 'result', tokens: 22400, detail: '20 runs of checkout.spec.ts' },
  stripe: { id: 'stripe', label: 'stripe.ts (mock)', kind: 'file', tokens: 11800, icon: 'i-selfhst-stripe', detail: 'Read at 1:02' },
  search: { id: 'search', label: 'Search results', kind: 'result', tokens: 15600, detail: 'grep "charge"' },
  receipt: { id: 'receipt', label: 'receipt.tsx', kind: 'file', tokens: 23800, detail: 'Read at 2:20' },
  run2: { id: 'run2', label: 'Test run · 20×', kind: 'result', tokens: 21200, detail: 'After the fix' },
  summary: { id: 'summary', label: 'Summary', kind: 'summary', tokens: 8600, detail: 'Chat and both test runs' },
} satisfies Record<string, ContextBlock>

const blocks = ref<ContextBlock[]>([B.system, B.tools, B.memory])
const compaction = ref<ContextCompaction | null>(null)
const view = ref<'before' | 'after'>('after')
const status = ref<string>()

const chat = (tokens: number, id = 'chat'): ContextBlock => ({ id, label: 'Chat', kind: 'chat', tokens: Math.round(tokens), detail: `${Math.max(1, Math.round(tokens / 900))} turns` })
// Parts in the order they arrive, with the second of the loop they come in at
const ARRIVALS: [number, ContextBlock][] = [[0.2, B.spec], [1.7, B.payment], [3.7, B.run1], [5.2, B.stripe], [6.7, B.search], [8.2, B.receipt], [10, B.run2]]
const LOOP = 25
const CHAT_FROM = 0.4
const CHAT_RATE = 3230
const SQUEEZE = 13.75
const CHAT2_FROM = 15.6
const CHAT2_RATE = 1410

let start = 0
let timer: ReturnType<typeof setInterval> | undefined
let phase = ''
let before: ContextBlock[] = []
function step() {
  const t = (performance.now() - start) / 1000
  if (t >= LOOP) {
    start += LOOP * 1000
    phase = ''
    return step()
  }
  if (t < SQUEEZE) {
    if (phase !== 'grow') {
      phase = 'grow'
      compaction.value = null
      view.value = 'after'
      status.value = undefined
    }
    const list: ContextBlock[] = [B.system, B.tools, B.memory]
    for (const [at, b] of ARRIVALS) {
      if (t < at) continue
      list.push(b)
      if (b === B.spec && t >= CHAT_FROM) list.push(chat(Math.min(42900, (t - CHAT_FROM) * CHAT_RATE)))
    }
    // Chat sits right after the spec file and before payment
    const ci = list.findIndex(b => b.id === 'chat')
    if (ci >= 0) {
      const [c] = list.splice(ci, 1)
      list.splice(list.findIndex(b => b.id === 'payment') + 1 || ci, 0, c!)
    }
    blocks.value = list
    if (t >= 13.3) status.value = 'Compacting'
    before = list
    return
  }
  if (t < 15.4) {
    if (phase !== 'squeeze') {
      phase = 'squeeze'
      blocks.value = [...before.map(b => (['chat', 'run1', 'search', 'run2'].includes(b.id) ? { ...b, tokens: 0 } : b)), B.summary]
    }
    return
  }
  if (t >= 24.1) {
    if (phase !== 'reset') {
      phase = 'reset'
      compaction.value = null
      view.value = 'after'
      blocks.value = [B.system, B.tools, B.memory]
    }
    return
  }
  if (phase === 'squeeze') {
    phase = 'compacted'
    status.value = undefined
    compaction.value = { before, summarized: ['chat', 'run1', 'run2'], dropped: ['search'], summary: 'summary' }
  }
  const kept = [B.system, B.tools, B.memory, B.spec, B.payment, B.stripe, B.receipt, B.summary]
  blocks.value = t >= CHAT2_FROM ? [...kept, chat((t - CHAT2_FROM) * CHAT2_RATE, 'chat2')] : kept
  if (t >= 16.65 && t < 20.25 && phase !== 'before') {
    phase = 'before'
    view.value = 'before'
  }
  else if (t >= 20.25 && phase === 'before') {
    phase = 'after2'
    view.value = 'after'
  }
}
onMounted(() => {
  start = performance.now()
  step()
  timer = setInterval(step, 100)
})
onBeforeUnmount(() => clearInterval(timer))
const stop = () => clearInterval(timer)
</script>

<template>
  <div class="mx-auto w-full max-w-[680px] py-[34px]" @pointerdown="stop">
    <ContextMap v-model:view="view" :blocks="blocks" :agents="agents" :compaction="compaction" :status="status" />
  </div>
</template>
