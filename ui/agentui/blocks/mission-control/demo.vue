<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import MissionControl from './MissionControl.vue'
import type { MissionAgent, MissionEvent, MissionStatus } from './mission'

const CLAUDE = 'i-logos-claude-icon'
const OPENAI = 'i-simple-icons-openai'
const GEMINI = 'i-simple-icons-googlegemini'
const SLACK = 'i-logos-slack-icon'
const NOTION = 'i-simple-icons-notion'
const GITHUB = 'i-simple-icons-github'
const HUBSPOT = 'i-simple-icons-hubspot'
const FIGMA = 'i-logos-figma'
const STRIPE = 'i-selfhst-stripe'

// Fixed start so the server render and the first client render match
const T0 = Date.UTC(2026, 11, 15, 17, 14, 0)
const M = 60_000
const ago = (m: number) => T0 - m * M
// Five seconds past the minute, as the original's clocks read on load
const S = 5 / 60

const now = ref(T0)
let timer: ReturnType<typeof setInterval> | undefined
// Laid out at 1100px and zoomed to the preview, like the original; narrow previews keep the stacked layout at full size
const W = 1100
const frame = ref<HTMLElement>()
// Start at the desktop preview's zoom so the server render matches the first frame
const zoom = ref(846 / W)
const fixed = ref(true)
let ro: ResizeObserver | undefined
function fit() {
  const w = frame.value?.clientWidth ?? W
  fixed.value = w >= 640
  zoom.value = fixed.value ? Math.min(1, w / W) : 1
}

onMounted(() => {
  timer = setInterval(() => (now.value += 1000), 1000)
  ro = new ResizeObserver(fit)
  if (frame.value) ro.observe(frame.value)
  fit()
})
onBeforeUnmount(() => {
  clearInterval(timer)
  ro?.disconnect()
})

// Spend per second of the running agents
const RATE: Record<string, number> = { launch: 0.004, writer: 0.0015, support: 0.003 }
// Answers you gave in the demo
const answered = ref<Record<string, MissionStatus>>({})

const agents = computed<MissionAgent[]>(() => {
  const s = (now.value - T0) / 1000
  const cost = (id: string, base: number) => base + (RATE[id] ?? 0) * s
  const status = (id: string, base: MissionStatus) => answered.value[id] ?? base
  return [
    {
      id: 'launch', name: 'Launch lead', model: 'Opus 5.5', avatar: CLAUDE, tools: [SLACK, NOTION],
      task: 'Launch the new pricing page by Friday', status: 'running', cost: cost('launch', 1.42), started: ago(26 + S),
      children: [
        { id: 'research', name: 'Researcher', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [NOTION], task: 'Compare the pricing of five competitors', status: 'done', cost: 0.18, started: ago(25.5), ended: ago(10.5) },
        { id: 'writer', name: 'Writer', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [FIGMA], task: 'Write the copy for the three plans', status: 'running', cost: cost('writer', 0.21), started: ago(18 + S) },
        { id: 'release', name: 'Release', model: 'GPT-6 Sol', avatar: OPENAI, tools: [GITHUB], task: 'Merge the checkout fix', status: status('release', 'waiting'), cost: 0.34, started: ago(14 + S), asked: ago(14), ask: 'All 212 tests are green – merge to main?' },
      ],
    },
    {
      id: 'support', name: 'Support lead', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [HUBSPOT, SLACK],
      task: 'Answer the open tickets in the queue', status: 'running', cost: cost('support', 0.96), started: ago(29 + S),
      children: [
        { id: 'billing', name: 'Billing', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [STRIPE], task: 'Refund $240 to Acme Corp', status: status('billing', 'failed'), cost: 0.06, started: ago(22), ended: ago(18), error: 'Stripe declined the refund – the card on file expired' },
      ],
    },
    {
      id: 'ops', name: 'Ops', model: 'Gemini 3.8 Flash', avatar: GEMINI, tools: [STRIPE],
      task: 'Rotate the API keys', status: status('ops', 'waiting'), cost: 0.05, started: ago(11 + S), asked: ago(11), ask: 'Rotate the Stripe keys in production now?',
    },
  ]
})

const events: MissionEvent[] = [
  { id: 'e1', agent: 'support', at: ago(41), kind: 'done', title: 'Answered support tickets', count: 4 },
  { id: 'e2', agent: 'writer', at: ago(37), kind: 'done', title: 'Drafted the plan names' },
  { id: 'e3', agent: 'ops', at: ago(24), kind: 'done', title: 'Synced the CRM', count: 12 },
  { id: 'e4', agent: 'billing', at: ago(18), kind: 'failed', title: 'Refund to Acme Corp' },
  { id: 'e5', agent: 'release', at: ago(15), kind: 'needs', title: 'Merge the checkout fix' },
  { id: 'e6', agent: 'ops', at: ago(12), kind: 'needs', title: 'Rotate the API keys' },
  { id: 'e7', agent: 'research', at: ago(10), kind: 'done', title: 'Compared competitor pricing' },
]

// The demo plays your answers back after a while, so it can be tried again
let resets: ReturnType<typeof setTimeout>[] = []
function set(agent: MissionAgent, status: MissionStatus) {
  answered.value = { ...answered.value, [agent.id]: status }
  resets.push(setTimeout(() => {
    const { [agent.id]: _, ...rest } = answered.value
    answered.value = rest
  }, 12_000))
}
onBeforeUnmount(() => resets.forEach(clearTimeout))
</script>

<template>
  <div class="px-6 py-10">
    <div ref="frame" class="w-full">
      <div :style="fixed ? { width: `${W}px`, zoom } : undefined" class="pb-1.5">
        <MissionControl
          :agents="agents"
          :events="events"
          :since="ago(45)"
          :now="now"
          :on-approve="a => set(a, 'running')"
          :on-reject="a => set(a, 'stopped')"
          :on-retry="a => set(a, 'running')"
          :on-dismiss="a => set(a, 'done')"
        >
          <template #avatar="{ agent }">
            <UIcon :name="agent.avatar ?? 'i-lucide-bot'" class="size-[13px]" :class="agent.avatar === GEMINI && 'mcd-gemini'" />
          </template>
        </MissionControl>
      </div>
    </div>
  </div>
</template>

<style>
.mcd-gemini { background: linear-gradient(to top right, #1c7dff, #1c69ff 52%, #b04dff); }
</style>
