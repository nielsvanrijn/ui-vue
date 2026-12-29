<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useTicker } from '../../../motion'
import AgentLoop, { type LoopArtifact, type LoopBack, type LoopStep, type LoopStepStatus } from './AgentLoop.vue'

const CLAUDE = 'i-logos-claude-icon'
const GITHUB = { name: 'GitHub', logo: 'i-simple-icons-github' }
const VERCEL = { name: 'Vercel', logo: 'i-simple-icons-vercel' }

function initialSteps(): LoopStep[] {
  return [
    { id: 'plan', label: 'Plan', status: 'queued', agent: { id: 'planner-15' }, model: 'Opus 5.5', logo: CLAUDE, tools: [{ name: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' }, { name: 'Notion', logo: 'i-simple-icons-notion' }] },
    { id: 'build', label: 'Build', status: 'queued', agent: { id: 'builder-35' }, model: 'GPT-5.1 Codex', logo: 'i-simple-icons-openai', tools: [GITHUB, VERCEL] },
    { id: 'qa', label: 'QA', status: 'queued', agent: { id: 'tester-104' }, model: 'Gemini 3 Pro', logo: 'i-simple-icons-googlegemini', logoColor: '#1c6aff', tools: [{ name: 'Chrome', logo: 'i-logos-chrome' }, VERCEL] },
    { id: 'review', label: 'Review', status: 'queued', agent: { id: 'reviewer-6' }, model: 'Sonnet 5.5', logo: CLAUDE, tools: [GITHUB] },
    { id: 'security', label: 'Security', status: 'queued', agent: { id: 'guard-163' }, model: 'Haiku 5.5', logo: CLAUDE, tools: [{ name: 'Sentry', logo: 'i-simple-icons-sentry' }, GITHUB] },
  ]
}
function initialLoops(): LoopBack[] {
  return [
    { from: 'qa', to: 'build', label: 'checks failed', count: 0, reasons: [] },
    { from: 'review', to: 'build', label: 'changes requested', count: 0, reasons: [] },
    { from: 'security', to: 'build', label: 'vulnerability', count: 0 },
  ]
}
function initialArtifacts(): LoopArtifact[] {
  const chrome = 'i-logos-chrome'
  return [
    { id: 's1', kind: 'screenshot', step: 'qa', title: 'Checkout · 375px', status: 'pending', preview: 'mobile', logo: chrome },
    { id: 's2', kind: 'screenshot', step: 'qa', title: 'Checkout · 1440px', status: 'pending', preview: 'desktop', logo: chrome },
    { id: 's3', kind: 'screenshot', step: 'qa', title: 'Coupon applied', status: 'pending', preview: 'form', logo: chrome },
    { id: 'l1', kind: 'log', step: 'build', title: 'Build log', status: 'pending', logo: VERCEL.logo, lines: ['vite v7.2 building for production…', '✓ 412 modules transformed', 'dist/checkout.js  84.1 kB', '✓ built in 3.8s'] },
    { id: 'l2', kind: 'log', step: 'security', title: 'Security scan', status: 'pending', logo: GITHUB.logo, lines: ['$ npm audit --omit=dev', 'found 0 vulnerabilities', '$ semgrep --config auto src/api', '✓ 0 findings in 18 files'] },
  ]
}

// One phase is one step at work: how long it runs (in run time), the tokens it spends and how it ends
interface Phase {
  step: string
  secs: number
  tokens: number
  doing: string
  did: string
  ends?: LoopStepStatus
  after?: () => void
}
const phases: Phase[] = [
  { step: 'plan', secs: 66, tokens: 15_400, doing: 'Reading the issue and the checkout code', did: 'Split the coupon feature into 4 changes' },
  { step: 'build', secs: 78, tokens: 41_600, doing: 'Writing the coupon field and its API route', did: 'Changed 6 files, +214 −38', after: () => artifact('l1', 'pass') },
  { step: 'qa', secs: 66, tokens: 19_900, doing: 'Running 6 browser checks', did: '2 of 6 checks failed', ends: 'queued', after: () => {
    artifact('s1', 'fail')
    artifact('s2', 'pass')
    artifact('s3', 'fail')
    goBack('qa', 'Pay is hidden behind the sticky footer on mobile')
  } },
  { step: 'build', secs: 60, tokens: 32_000, doing: 'Moving Pay out of the sticky footer', did: 'Pay no longer overlaps on mobile' },
  { step: 'qa', secs: 57, tokens: 16_800, doing: 'Running 6 browser checks', did: '1 of 6 checks failed', ends: 'queued', after: () => {
    artifact('s1', 'pass')
    goBack('qa', 'The discounted total is a cent off')
  } },
  { step: 'build', secs: 54, tokens: 28_000, doing: 'Rounding the discount before tax', did: 'Totals match to the cent' },
  { step: 'qa', secs: 54, tokens: 16_000, doing: 'Running 6 browser checks', did: '6 of 6 checks passed', after: () => artifact('s3', 'pass') },
  { step: 'review', secs: 66, tokens: 13_200, doing: 'Reading the diff', did: 'Asked for an error state', ends: 'queued', after: () => goBack('review', 'No message when a code is invalid') },
  { step: 'build', secs: 51, tokens: 28_000, doing: 'Adding an error state for bad codes', did: 'Added the error state and a test' },
  { step: 'qa', secs: 48, tokens: 15_000, doing: 'Running 6 browser checks', did: '6 of 6 checks passed' },
  { step: 'review', secs: 54, tokens: 11_000, doing: 'Reading the diff', did: 'Approved – 2 small nits' },
  { step: 'security', secs: 66, tokens: 11_000, doing: 'Scanning the new route and the deps', did: 'No issues found – PR #482 is ready', after: () => artifact('l2', 'pass') },
]
// One second of the demo is half a minute of the run; the numbers move on a slow tick
const SPEED = 30
const TICK = 120

const steps = ref(initialSteps())
const loops = ref(initialLoops())
const artifacts = ref(initialArtifacts())
const shown = ref(true)

function patch(id: string, p: Partial<LoopStep>) {
  steps.value = steps.value.map(s => (s.id === id ? { ...s, ...p } : s))
}
function artifact(id: string, status: LoopArtifact['status']) {
  artifacts.value = artifacts.value.map(a => (a.id === id ? { ...a, status } : a))
}
// Going back: the later steps wait again and the build step runs once more
function goBack(from: string, reason: string) {
  loops.value = loops.value.map(l => (l.from === from ? { ...l, count: l.count + 1, reasons: [...(l.reasons ?? []), reason] } : l))
  const at = steps.value.findIndex(s => s.id === 'build')
  steps.value = steps.value.map((s, i) => (i > at && s.status === 'done' ? { ...s, status: 'queued' } : s))
}

let timers: ReturnType<typeof setTimeout>[] = []
const host = ref<HTMLElement>()
const phase = shallowRef<{ ms: number, step: (p: number) => void, end: () => void }>()
let elapsed = 0
useTicker(host, (dt) => {
  const ph = phase.value!
  elapsed += dt
  if (elapsed < ph.ms) return ph.step(elapsed / ph.ms)
  phase.value = undefined
  ph.end()
}, { active: () => !!phase.value, fps: 1000 / TICK })
function later(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms))
}

function runPhase(i: number) {
  const ph = phases[i]
  if (!ph) {
    // Hold the finished run, then fade out, start over and fade back in
    later(() => (shown.value = false), 4250)
    later(() => {
      timers = []
      steps.value = initialSteps()
      loops.value = initialLoops()
      artifacts.value = initialArtifacts()
      shown.value = true
      runPhase(0)
    }, 4650)
    return
  }
  const s = steps.value.find(x => x.id === ph.step)!
  const baseTime = s.time ?? 0
  const baseTokens = s.tokens ?? 0
  const ms = ph.secs * 1000 / SPEED
  patch(ph.step, { status: 'running', summary: ph.doing, progress: 0 })
  elapsed = 0
  phase.value = {
    ms,
    step: p => patch(ph.step, { progress: p, time: baseTime + ph.secs * 1000 * p, tokens: baseTokens + ph.tokens * p }),
    end: () => {
      patch(ph.step, { status: ph.ends ?? 'done', summary: ph.did, progress: undefined, time: baseTime + ph.secs * 1000, tokens: baseTokens + ph.tokens })
      ph.after?.()
      runPhase(i + 1)
    },
  }
}

onMounted(() => runPhase(0))
onBeforeUnmount(() => timers.forEach(clearTimeout))

const style = computed(() => ({ opacity: shown.value ? 1 : 0 }))
</script>

<template>
  <div ref="host" class="w-full transition-opacity duration-400" :style="style">
    <AgentLoop
      title="Dev loop"
      subtitle="shop · feat/coupons"
      logo="i-simple-icons-github"
      :steps="steps"
      :loops="loops"
      :artifacts="artifacts"
    />
  </div>
</template>
