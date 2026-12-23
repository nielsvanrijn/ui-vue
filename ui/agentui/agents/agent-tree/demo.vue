<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentTree, { type TreeAgent, type TreeBrandIcon } from './AgentTree.vue'

// A scripted run on a fast clock: SPEED run-seconds pass per real second, then it starts over
const SPEED = 8
const LOOP = 18.5
const FOLD_AT = 72
// The original opens the folded branch again before the run ends
const UNFOLD_AT = 127
const HUBSPOT: TreeBrandIcon = { icon: 'i-simple-icons-hubspot', color: '#FF7A59' }

interface Step {
  id: string
  parent?: string
  agent: Omit<TreeAgent, 'id' | 'status' | 'children'>
  /** Run-seconds: start, end, and $ per second while working */
  from: number
  to: number
  rate: number
  end: 'done' | 'failed'
  /** Seconds spent waiting on you – the clock runs, the cost does not */
  waits?: [number, number]
}

const CLAUDE = 'i-logos-claude-icon'
const OPENAI = 'i-simple-icons-openai'
const GEMINI: TreeBrandIcon = { icon: 'i-simple-icons-googlegemini', color: '#2468ff' }
const STEPS: Step[] = [
  { id: 'lead', from: 0, to: 101, rate: 0.011, end: 'done', agent: { name: 'Orchestrator', model: 'Opus 5.5', avatar: CLAUDE, tools: ['i-logos-slack-icon', 'i-simple-icons-notion', 'i-simple-icons-github'], task: 'Launch the new pricing page by Friday' } },
  { id: 'research', parent: 'lead', from: 7, to: 52, rate: 0.004, end: 'done', agent: { name: 'Researcher', model: 'Sonnet 5.5', avatar: CLAUDE, tools: ['i-simple-icons-notion', 'i-logos-slack-icon'], task: 'Compare the pricing of five competitors' } },
  { id: 'scrape', parent: 'research', from: 14, to: 36, rate: 0.03 / 22, end: 'done', agent: { name: 'Scraper', model: 'Gemini 3.8 Flash', avatar: GEMINI, tools: ['i-simple-icons-notion'], task: 'Read the pricing pages of Linear, Notion and three more' } },
  { id: 'analyst', parent: 'research', from: 21, to: 48, rate: 0.08 / 27, end: 'done', agent: { name: 'Analyst', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [HUBSPOT, 'i-simple-icons-notion'], task: 'Summarize 120 G2 reviews that mention price' } },
  { id: 'writer', parent: 'lead', from: 11, to: 80, rate: 0.0035, end: 'done', waits: [46, 60], agent: { name: 'Writer', model: 'Sonnet 5.5', avatar: CLAUDE, tools: ['i-simple-icons-notion', 'i-logos-figma'], task: 'Write the copy for the three plans', ask: 'Publish “Pro – $34 / month” as the headline price? It is $5 more than today.' } },
  { id: 'coder', parent: 'lead', from: 16, to: 96, rate: 0.006, end: 'done', agent: { name: 'Coder', model: 'GPT-6 Sol', avatar: OPENAI, tools: ['i-simple-icons-github', 'i-selfhst-stripe', 'i-logos-figma'], task: 'Build the page and wire up checkout' } },
  { id: 'tester', parent: 'coder', from: 29, to: 56, rate: 0.04 / 27, end: 'failed', agent: { name: 'Tester', model: 'GPT-6 Mini', avatar: OPENAI, tools: ['i-simple-icons-github'], task: 'Write and run the checkout tests', error: 'npm test exited with code 1 – 3 of 41 checkout tests failed on the new tax rules.' } },
  { id: 'tester-2', parent: 'coder', from: 61, to: 87, rate: 0.04 / 26, end: 'done', agent: { name: 'Tester', model: 'GPT-6 Mini', avatar: OPENAI, tools: ['i-simple-icons-github', 'i-selfhst-stripe'], task: 'Fix the coupon test and run all again' } },
]

const t = ref(0)

function snapshot(at: number): TreeAgent {
  const nodes = new Map<string, TreeAgent>()
  for (const s of STEPS) {
    if (at < s.from) continue
    const waiting = !!s.waits && at >= s.waits[0] && at < s.waits[1]
    const paused = s.waits ? Math.max(0, Math.min(at, s.waits[1]) - s.waits[0]) : 0
    const worked = Math.min(at, s.to) - s.from - paused
    nodes.set(s.id, {
      ...s.agent,
      id: s.id,
      status: at >= s.to ? s.end : waiting ? 'waiting' : 'running',
      cost: worked * s.rate,
      started: s.from * 1000,
      ended: at >= s.to ? s.to * 1000 : undefined,
      children: [],
    })
  }
  for (const s of STEPS) if (s.parent && nodes.has(s.id)) nodes.get(s.parent)!.children!.push(nodes.get(s.id)!)
  return nodes.get('lead')!
}

const run = computed(() => snapshot(t.value))
const collapsed = ref<string[]>([])

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  let start = Date.now()
  timer = setInterval(() => {
    let real = (Date.now() - start) / 1000
    if (real >= LOOP) {
      start += LOOP * 1000
      real -= LOOP
      collapsed.value = []
    }
    t.value = real * SPEED
    if (t.value >= FOLD_AT && !collapsed.value.includes('research') && t.value < FOLD_AT + 1) collapsed.value = ['research']
    if (t.value >= UNFOLD_AT && collapsed.value.includes('research') && t.value < UNFOLD_AT + 1) collapsed.value = []
  }, 50)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="mx-auto min-h-[590px] w-full max-w-190">
    <AgentTree v-model:collapsed="collapsed" :root="run" :now="t * 1000" />
  </div>
</template>
