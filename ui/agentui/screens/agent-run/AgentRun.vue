<script lang="ts">
import type { ScreenUser } from '../assistant-home/chat'

type StepState = 'pending' | 'active' | 'waiting' | 'done' | 'failed'
type Phase = 'idle' | 'running' | 'waiting' | 'done' | 'stopped'

interface StepRun {
  state: StepState
  /** Status of each tool call that has started */
  calls: ('running' | 'success')[]
  /** ms the step took, once finished */
  took?: number
  error?: string
}

const PILL: Record<Phase, { label: string, tone: string }> = {
  idle: { label: 'Queued', tone: 'muted' },
  running: { label: 'Running', tone: 'info' },
  waiting: { label: 'Needs input', tone: 'warn' },
  done: { label: 'Done', tone: 'good' },
  stopped: { label: 'Stopped', tone: 'bad' },
}

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

</script>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ArtifactChips from '../app-shell/ArtifactChips.vue'
import { useWorkArea, type ShellArtifact } from '../app-shell/shell'
import { useLater } from '../../agents/_shared/later'
import AgentPlan, { type PlanStep } from '../../agents/agent-plan/AgentPlan.vue'
import ApprovalCard from '../../agents/approval-card/ApprovalCard.vue'
import InlineDiff from '../../agents/inline-diff/InlineDiff.vue'
import ThinkingLoader from '../../agents/thinking-loader/ThinkingLoader.vue'
import ToolCallCard from '../../agents/tool-call-card/ToolCallCard.vue'
import ToolCallGroup from '../../agents/tool-call-card/ToolCallGroup.vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { RUN_APPS, RUN_GROUPS, RUN_NAV, defaultRunDraft, defaultRunFiles, defaultRunSteps, type RunDraft, type RunStep } from './run'

const props = withDefaults(defineProps<{
  /** Goal of the run, in the bar and above the plan */
  title?: string
  steps?: RunStep[]
  /** Text the agent wrote, shown as an inline diff */
  draft?: RunDraft
  /** What the run wrote and pulled, by file name; each opens in its own tab */
  files?: Record<string, ShellArtifact>
  /** Name of the agent */
  agent?: string
  /** Plays the built-in simulation on mount */
  autoRun?: boolean
  workspace?: string
  user?: ScreenUser
  /** Placeholders in the shape of the run; the simulation waits */
  loading?: boolean
  /** No run yet */
  empty?: boolean
}>(), {
  title: 'Prepare the Q3 board update',
  steps: () => defaultRunSteps,
  draft: () => defaultRunDraft,
  files: () => defaultRunFiles,
  agent: 'Board prep',
  autoRun: true,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  loading: false,
  empty: false,
})

const emit = defineEmits<{
  /** An approval was given; the run carries on */
  approve: [stepId: string]
  /** An approval was denied; the run stops at that step */
  deny: [stepId: string]
  /** Stop run pressed */
  stop: []
  /** Every step is done */
  done: []
  /** A sidebar item, or New run in the empty state */
  navigate: [label: string]
}>()

const active = ref('Runs')
const fileNames = computed(() => Object.keys(props.files))
const wa = useWorkArea({
  tabs: [{ id: 'input', title: 'Needs your input', icon: 'i-hugeicons-ai-brain-01' }],
  defaultTabs: ['input'],
  artifacts: props.files,
  newTab: { sources: Object.keys(props.files).map(f => ({ id: f, title: f, source: 'This run', mark: f[0]!.toUpperCase(), artifact: f })) },
})

/* ---------- Simulation ---------- */
const runs = reactive<Record<string, StepRun>>({})
const phase = ref<Phase>('idle')
const elapsed = ref(0)
const startedAt = ref('')
const groupOpen = reactive<Record<string, boolean>>({})
const decided = ref<{ stepId: string, approved: boolean }>()
const page = useTemplateRef<HTMLElement>('page')
const story = useLater(page)
let stopTimer = () => {}
let stopTick = () => {}
let stepStart = 0
// Time out of view does not count for a step
let leftAt = 0
watch(story.on, (on) => {
  if (on) stepStart += Date.now() - leftAt
  else leftAt = Date.now()
}, { flush: 'sync' })

function reset() {
  stopTimer()
  for (const s of props.steps) runs[s.id] = { state: 'pending', calls: [] }
  for (const k of Object.keys(groupOpen)) delete groupOpen[k]
  phase.value = 'idle'
  elapsed.value = 0
  decided.value = undefined
}
reset()

const later = (ms: number, fn: () => void) => {
  stopTimer = story.later(ms, fn)
}
const current = computed(() => props.steps.findIndex(s => ['active', 'waiting'].includes(runs[s.id]!.state)))
const waitingStep = computed(() => props.steps.find(s => runs[s.id]!.state === 'waiting'))
// The approval stays in the work area once decided, with a note in place of its buttons
const askStep = computed(() => (phase.value === 'waiting' ? waitingStep.value : undefined) ?? props.steps.find(s => s.id === decided.value?.stepId))
const askStatus = computed(() => (decided.value && decided.value.stepId === askStep.value?.id ? (decided.value.approved ? 'approved' : 'denied') : 'pending'))

function second() {
  stopTick = story.later(1000, () => {
    if (phase.value === 'running' || phase.value === 'waiting') elapsed.value++
    second()
  })
}

function start() {
  reset()
  phase.value = 'running'
  startedAt.value = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date())
  stopTick()
  second()
  later(100, () => runStep(0))
}

function runStep(i: number) {
  const step = props.steps[i]
  if (!step) return finish()
  const r = runs[step.id]!
  stepStart = Date.now()
  groupOpen[step.id] = true
  if (step.approval && !(decided.value?.stepId === step.id && decided.value.approved)) {
    r.state = 'waiting'
    later(450, () => (phase.value = 'waiting'))
    return
  }
  r.state = 'active'
  phase.value = 'running'
  callNext(i, 0)
}

function callNext(i: number, c: number) {
  const step = props.steps[i]!
  const r = runs[step.id]!
  const call = step.calls[c]
  if (!call) {
    later(250, () => {
      r.state = 'done'
      r.took = Date.now() - stepStart
      groupOpen[step.id] = false
      later(300, () => runStep(i + 1))
    })
    return
  }
  later(210, () => {
    r.calls.push('running')
    later(call.duration, () => {
      r.calls[c] = 'success'
      callNext(i, c + 1)
    })
  })
}

function finish() {
  phase.value = 'done'
  emit('done')
}

function approve() {
  const step = waitingStep.value
  if (!step) return
  decided.value = { stepId: step.id, approved: true }
  emit('approve', step.id)
  const r = runs[step.id]!
  r.state = 'active'
  phase.value = 'running'
  callNext(props.steps.indexOf(step), 0)
}

function deny() {
  const step = waitingStep.value
  if (!step) return
  decided.value = { stepId: step.id, approved: false }
  emit('deny', step.id)
  halt(step, 'Denied – nothing was sent')
}

function stop() {
  const step = props.steps[current.value]
  if (!step) return
  emit('stop')
  halt(step, 'Stopped by you')
}

function halt(step: RunStep, error: string) {
  stopTimer()
  const r = runs[step.id]!
  r.state = 'failed'
  r.error = error
  r.took = Date.now() - stepStart
  r.calls = r.calls.map(() => 'success')
  groupOpen[step.id] = false
  phase.value = 'stopped'
}

const paused = computed(() => props.loading || props.empty)
onMounted(() => {
  if (props.autoRun && !paused.value) start()
})
watch(paused, (p) => {
  if (!p && props.autoRun && phase.value === 'idle') start()
})

/* ---------- What it shows ---------- */
const doneCount = computed(() => props.steps.filter(s => runs[s.id]!.state === 'done').length)
const totalCalls = computed(() => props.steps.reduce((n, s) => n + s.calls.length, 0))
const planStatus = computed(() => (phase.value === 'done' ? 'done' : phase.value === 'idle' ? 'draft' : 'running'))
const planSteps = computed<PlanStep[]>(() => props.steps.map((s) => {
  const r = runs[s.id]!
  const status = r.state === 'waiting' ? 'active' : r.state
  return { id: s.id, title: s.title, detail: s.detail, tool: s.tool, status, duration: r.took, error: r.error }
}))
const started = computed(() => props.steps.filter(s => runs[s.id]!.state !== 'pending'))
const pill = computed(() => PILL[phase.value])
const progressTone = computed(() => (phase.value === 'waiting' ? 'warn' : phase.value === 'done' ? 'good' : phase.value === 'stopped' ? 'bad' : 'info'))
// Keeps the last label between steps, so the loader stays and swaps its text
let lastLabel = ''
const loaderLabel = computed(() => {
  const s = props.steps[current.value]
  if (s) lastLabel = phase.value === 'waiting' ? 'Waiting for your approval' : s.title
  return lastLabel
})

watch(() => waitingStep.value, (s) => {
  const tab = wa.tabs.value.find(t => t.id === 'input')
  if (tab) tab.count = s ? 1 : undefined
  if (!s) return
  // As a drawer it would cover the page unasked, so it only brings the tab forward
  if (wa.drawer.value) wa.active.value = tab?.key ?? wa.active.value
  else wa.show('input')
})

const runMenu = computed(() => [[
  { label: 'Run again', icon: 'i-hugeicons-repeat', onSelect: start },
  { label: 'Copy link', icon: 'i-hugeicons-link-01' },
], [
  { label: 'Delete run', icon: 'i-hugeicons-delete-02', color: 'error' as const },
]])

function go(label: string) {
  active.value = label
  emit('navigate', label)
}
</script>

<template>
  <AppShell
    class="arn"
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="RUN_NAV"
    :groups="RUN_GROUPS"
    :work-area="wa"
    panel-title="Run details"
    :panel-width="{ default: 360, min: 300, max: 480 }"
    @navigate="go"
  >
    <div ref="page" class="arn-root flex h-full min-h-0 flex-col">
      <!-- Bar -->
      <header class="arn-bar flex h-12 shrink-0 items-center justify-between gap-3 pr-3 pl-5 text-(--as-muted)">
        <span class="flex min-w-0 items-center gap-2">
          <button type="button" class="arn-crumb flex items-center gap-2 hover:text-(--as-ink)" @click="go('Runs')">
            <UIcon name="i-hugeicons-play-circle" class="size-[15px]" />Runs
          </button>
          <template v-if="!empty">
            <i class="arn-crumb text-(--as-faint) not-italic" aria-hidden="true">/</i>
            <Skeleton v-if="loading" :width="180" :height="8" :radius="4" />
            <template v-else>
              <b class="arn-title truncate font-medium text-(--as-ink)" :title="title">{{ title }}</b>
              <span class="arn-pill ml-1" :data-tone="pill.tone" role="status">
                <i aria-hidden="true" :data-live="phase === 'running' || phase === 'waiting' || undefined" /><span class="arn-pill-label">{{ pill.label }}</span>
              </span>
            </template>
          </template>
        </span>
        <span v-if="!empty" class="flex shrink-0 items-center gap-1.5">
          <Button v-if="phase === 'done' || phase === 'stopped'" size="sm" icon="i-hugeicons-repeat" @click="start">
            Run again
          </Button>
          <Button v-else variant="secondary" size="sm" icon="i-hugeicons-stop-circle" :disabled="loading || (phase !== 'running' && phase !== 'waiting')" @click="stop">
            Stop run
          </Button>
          <UDropdownMenu :items="runMenu" :content="{ align: 'end' }" :ui="{ content: 'as-vars min-w-[160px]' }">
            <button type="button" class="as-icon-btn" aria-label="Run options" :disabled="loading">
              <UIcon name="i-hugeicons-more-horizontal" class="size-[15px]" />
            </button>
          </UDropdownMenu>
        </span>
      </header>

      <div class="arn-scroll min-h-0 flex-1 overflow-y-auto px-8 pt-5 pb-10">
        <!-- Empty -->
        <div v-if="empty && !loading" class="arn-block mx-auto mt-4 max-w-[720px] px-6! py-12!">
          <EmptyState bare title="No runs yet" text="Ask an agent for something in Chat – its plan, tool calls and approvals show up here as it runs." icon="i-hugeicons-play-circle" class="mx-auto max-w-[320px]">
            <template #action>
              <Button variant="secondary" size="sm" icon="i-hugeicons-bubble-chat" @click="go('Chat')">
                New run
              </Button>
            </template>
          </EmptyState>
        </div>

        <div v-else class="mx-auto flex max-w-[720px] flex-col gap-3" :aria-busy="loading || undefined">
          <!-- Run -->
          <section class="flex flex-col px-1 pt-1 pb-[18px]" aria-label="Run">
            <span class="text-[12.5px]/[22px] text-(--as-muted)" :class="loading ? 'flex items-center' : 'block'">
              <Skeleton v-if="loading" :width="22" :height="22" :radius="7" class="mr-2" />
              <span v-else class="arn-avatar mr-2 align-top" aria-hidden="true"><UIcon name="i-hugeicons-ai-brain-01" class="size-3.5" /></span>
              <Skeleton v-if="loading" :width="236" :height="8" :radius="4" />
              <template v-else>
                {{ agent }}<i class="mx-1.5 text-(--as-faint) not-italic" aria-hidden="true">·</i>started by {{ user.name }}{{ startedAt ? ` at ${startedAt}` : '' }}
              </template>
            </span>
            <Skeleton v-if="loading" :width="300" :height="16" :radius="5" class="mt-[17px] mb-[7px]" />
            <h1 v-else class="mt-2.5 mb-0 text-[22px]/[30px] font-medium tracking-[-0.44px] text-(--as-strong)">
              {{ title }}
            </h1>
            <span class="arn-progress mt-4" aria-hidden="true">
              <i v-if="!loading" :data-tone="progressTone" :style="{ transform: `translateX(${(doneCount / Math.max(1, steps.length)) * 100 - 100}%)` }" />
            </span>
            <span class="mt-3 flex items-center gap-1.5 text-xs/5 text-(--as-muted)">
              Uses
              <span class="ml-1 flex gap-1.5">
                <template v-for="app in RUN_APPS" :key="app.name">
                  <Skeleton v-if="loading" :width="20" :height="20" :radius="6" />
                  <span v-else class="arn-logo" :title="app.name"><UIcon :name="app.icon" class="size-3" /><span class="sr-only">{{ app.name }}</span></span>
                </template>
              </span>
            </span>
            <dl class="arn-stats mt-3.5 mb-0 grid grid-cols-4 gap-3">
              <div v-for="f in [{ k: 'Steps', v: `${doneCount} / ${steps.length}` }, { k: 'Tool calls', v: String(totalCalls) }, { k: 'Time', v: clock(elapsed) }, { k: 'Cost', v: '$0.14' }]" :key="f.k" class="grid gap-0.5">
                <dt class="text-xs/[19px] text-(--as-muted)">
                  {{ f.k }}
                </dt>
                <dd class="m-0 h-[19px] truncate text-[15px]/[19px] font-medium text-(--as-ink) tabular-nums">
                  <Skeleton v-if="loading" :width="10" :height="10" :radius="5" class="mt-1" />
                  <template v-else>
                    {{ f.v }}
                  </template>
                </dd>
              </div>
            </dl>
          </section>

          <!-- Plan -->
          <section class="arn-block" aria-label="Plan">
            <span class="arn-head">
              <UIcon name="i-hugeicons-left-to-right-list-bullet" class="size-[15px] text-(--as-muted)" />Plan
              <span v-if="!loading" class="ml-auto text-xs font-normal text-(--as-muted)">{{ steps.length }} steps</span>
            </span>
            <div v-if="loading" class="flex flex-col" aria-hidden="true">
              <div v-for="(w, i) in [[176, 160, 84], [212, 196, 48], [156, 184, 72], [164, 132, 76], [172, 204, 100]]" :key="i" class="flex gap-2.5 py-[7px]">
                <Skeleton :width="16" :height="16" :radius="8" class="mt-0.5" />
                <span class="flex flex-1 flex-col gap-2 pt-1">
                  <Skeleton :width="w[0]" :height="10" :radius="5" />
                  <span class="flex gap-2"><Skeleton :width="w[1]" :height="9" :radius="5" /><Skeleton :width="w[2]" :height="16" :radius="5" class="-mt-1" /></span>
                </span>
                <Skeleton :width="24" :height="8" :radius="4" class="mt-1.5" />
              </div>
              <span class="mt-2 flex gap-2.5 border-t border-(--as-line) pt-3"><Skeleton :width="16" :height="16" :radius="8" /><Skeleton :width="132" :height="10" :radius="5" class="mt-[3px]" /></span>
            </div>
            <AgentPlan v-else class="arn-plan" :steps="planSteps" :status="planStatus" :title="title" />
          </section>

          <!-- Activity -->
          <section class="arn-block" aria-label="Activity">
            <span class="arn-head">
              <UIcon name="i-hugeicons-activity-01" class="size-[15px] text-(--as-muted)" />Activity
              <span v-if="!loading" class="ml-auto text-xs font-normal text-(--as-muted)">{{ Math.max(doneCount, current + 1) }} of {{ steps.length }}</span>
            </span>
            <div v-if="loading" class="flex flex-col gap-4" aria-hidden="true">
              <div v-for="i in 2" :key="i" class="flex flex-col gap-3">
                <span class="flex gap-2"><Skeleton :width="17" :height="17" :radius="9" /><Skeleton :width="28" :height="8" :radius="4" class="mt-[5px]" /></span>
                <span class="ml-7 flex gap-2"><Skeleton :width="20" :height="20" :radius="6" /><Skeleton :width="104" :height="9" :radius="5" class="mt-[6px]" /></span>
              </div>
            </div>
            <p v-else-if="!started.length" class="m-0 text-[13px] text-(--as-muted)">
              Nothing has run yet.
            </p>
            <div v-for="(s, i) in started" v-else :key="s.id" class="arn-entry" :data-last="i === started.length - 1 || undefined">
              <span class="arn-entry-head">
                <span class="arn-num" :data-state="runs[s.id]!.state" aria-hidden="true">
                  <UIcon v-if="runs[s.id]!.state === 'done'" name="i-hugeicons-tick-02" class="size-2.5" />
                  <UIcon v-else-if="runs[s.id]!.state === 'failed'" name="i-hugeicons-cancel-01" class="size-2.5" />
                  <template v-else>{{ steps.indexOf(s) + 1 }}</template>
                </span>
                {{ s.title }}
                <span class="sr-only">, {{ runs[s.id]!.state === 'waiting' ? 'waiting for your approval' : runs[s.id]!.state === 'active' ? 'running' : runs[s.id]!.state }}</span>
              </span>
              <ToolCallGroup v-if="runs[s.id]!.calls.length" v-model:open="groupOpen[s.id]" running-label="Using tools…">
                <ToolCallCard
                  v-for="(c, j) in s.calls.slice(0, runs[s.id]!.calls.length)"
                  :key="j"
                  :name="c.name"
                  :summary="c.summary"
                  :icon="c.icon"
                  :args="c.args"
                  :result="c.result"
                  :status="runs[s.id]!.calls[j]!"
                  :duration="runs[s.id]!.calls[j] === 'success' ? c.duration : undefined"
                />
              </ToolCallGroup>
              <span v-if="runs[s.id]!.error" class="text-xs text-(--arn-bad)">{{ runs[s.id]!.error }}</span>
            </div>
            <ThinkingLoader
              v-if="!loading && loaderLabel && (phase === 'running' || phase === 'waiting')"
              class="ml-7 self-start"
              :phases="[loaderLabel]"
              size="sm"
            />
          </section>
        </div>
      </div>
    </div>

    <template #tab-input>
      <div class="flex flex-col gap-[22px] px-0.5 pt-0.5 pb-4">
        <!-- Approval -->
        <section class="flex flex-col" aria-label="Needs your input">
          <div v-if="loading" class="arn-card flex flex-col gap-4 p-3.5" aria-hidden="true">
            <span class="flex justify-between"><Skeleton :width="76" :height="14" :radius="5" /><Skeleton :width="80" :height="20" :radius="6" /></span>
            <span class="flex gap-3"><Skeleton :width="28" :height="28" :radius="8" /><span class="flex flex-col gap-2 pt-1"><Skeleton :width="152" :height="9" :radius="5" /><Skeleton :width="224" :height="8" :radius="4" /></span></span>
            <Skeleton :height="86" :radius="10" />
            <span class="flex justify-end gap-1.5"><Skeleton :width="62" :height="26" :radius="7" /><Skeleton :width="92" :height="26" :radius="7" /></span>
          </div>
          <div v-else-if="askStep" class="arn-ask" :data-open="askStatus === 'pending' || undefined">
            <ApprovalCard
              :key="askStep.id"
              :title="askStep.approval!.title"
              :description="askStep.approval!.description"
              :risk="askStep.approval!.risk"
              :icon="askStep.approval!.icon"
              :details="askStep.approval!.details"
              :label="`Step ${steps.indexOf(askStep) + 1} · ${askStep.tool}`"
              compact
              resolved="note"
              denied-note="You denied this step – the run stopped"
              :status="askStatus"
              :allow-always="false"
              :on-approve="approve"
              @deny="deny"
            >
              <template #label>
                Step {{ steps.indexOf(askStep) + 1 }}
                <code class="arn-tool">{{ askStep.tool }}</code>
              </template>
            </ApprovalCard>
          </div>
          <div v-else class="px-3 py-7">
            <EmptyState bare title="Nothing needs you yet" text="The agent asks here before it sends or books anything." icon="i-hugeicons-notification-01" />
          </div>
        </section>

        <template v-if="!empty || loading">
          <section class="flex flex-col" aria-label="Draft">
            <span class="arn-label">Draft</span>
            <div v-if="loading" class="arn-card flex flex-col gap-3 p-3.5" aria-hidden="true">
              <span class="flex gap-2"><Skeleton :width="16" :height="16" :radius="4" /><Skeleton :width="150" :height="8" :radius="4" class="mt-1" /></span>
              <Skeleton v-for="w in ['92%', '86%', '96%', '84%', '90%', '62%']" :key="w" :width="w" :height="8" :radius="4" />
            </div>
            <InlineDiff v-else class="arn-diff" :original="draft.original" :suggested="draft.suggested" :label="draft.label" />
          </section>

          <section class="flex flex-col" aria-label="Files">
            <span class="arn-label">Files</span>
            <div v-if="loading" class="flex flex-wrap gap-1.5" aria-hidden="true">
              <Skeleton :width="132" :height="26" :radius="6" /><Skeleton :width="112" :height="26" :radius="6" /><Skeleton :width="120" :height="26" :radius="6" />
            </div>
            <ArtifactChips v-else :names="fileNames" @open="wa.open($event, 'This run')" />
          </section>
        </template>
      </div>
    </template>
  </AppShell>
</template>

<style>
/* The run panel sets its draft a half step smaller than the stand-alone component */
.arn-diff {
  --idf-text-size: 12.5px;
  --idf-text-leading: 21px;
  --idf-action-size: 12.5px;
  --idf-button-height: 26px;
}
/* The original's side panel draws focus rings inside */
.arn-diff .idf-change:focus-visible { outline-offset: -2px; }
.arn {
  --arn-block: rgba(0, 0, 0, 0.022);
  --arn-info: #0070d6;
  --arn-warn: #d97706;
  --arn-good: #1e8a4f;
  --arn-bad: #e5484d;
}
:where(.dark, [data-theme="dark"]) .arn {
  --arn-block: rgba(255, 255, 255, 0.03);
  --arn-info: #4fb0fe;
  --arn-warn: #f5a524;
  --arn-good: #7dcf9f;
  --arn-bad: #ff6b5f;
}
.arn-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  padding: 0 9px 0 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--arn-tone);
  background: color-mix(in srgb, var(--arn-tone) 16%, transparent);
}
.arn-pill i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.arn-pill i[data-live] {
  animation: arn-blink 1.4s ease-in-out infinite;
}
.arn [data-tone="info"] { --arn-tone: var(--arn-info); }
.arn [data-tone="warn"] { --arn-tone: var(--arn-warn); }
.arn [data-tone="good"] { --arn-tone: var(--arn-good); }
.arn [data-tone="bad"] { --arn-tone: var(--arn-bad); }
.arn [data-tone="muted"] { --arn-tone: var(--as-muted); }
@keyframes arn-blink {
  50% { opacity: 0.35; }
}
.arn-avatar {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: var(--as-chip);
  color: var(--as-ink);
}
.arn-progress {
  display: block;
  height: 4px;
  border-radius: 2px;
  background: var(--as-chip);
  overflow: hidden;
}
.arn-progress i {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--arn-tone);
  transition: transform 600ms var(--as-ease), background-color 300ms;
}
.arn-logo {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: #fff;
  box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 1px 1.5px rgba(0, 0, 0, 0.08);
}
.arn-block {
  display: flex;
  flex-direction: column;
  padding: 14px 16px 16px;
  border-radius: 14px;
  background: var(--arn-block);
  color: var(--as-text);
  font-size: 13px;
}
.arn-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  color: var(--as-ink);
  font-weight: 500;
  line-height: 18px;
}
/* The plan sits in the block: no card, no heading of its own */
.arn-plan.apl {
  max-width: none;
  background: transparent;
  box-shadow: none;
}
.arn-plan > header,
.arn-plan .apl-add {
  display: none;
}
.arn-plan .apl-list {
  padding: 0;
}
.arn-plan .apl-step {
  grid-template-columns: 16px minmax(0, 1fr) auto;
  padding: 7px 0 !important;
}
.arn-plan .apl-marker {
  width: 16px;
  height: 16px;
  margin-top: 2px;
}
.arn-plan .apl-rail {
  top: 27px;
  left: 7.5px;
}
.arn-plan .apl-foot {
  height: auto;
  margin-top: 8px;
  padding: 12px 0 0;
}
.arn-entry {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 0 12px 28px;
  animation: arn-ask-in 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.arn-entry:not([data-last])::before {
  content: "";
  position: absolute;
  top: 22px;
  bottom: 2px;
  left: 8px;
  width: 1px;
  background: var(--as-line);
}
.arn-entry-head {
  display: flex;
  align-items: center;
  color: var(--as-ink);
  font-weight: 500;
}
.arn-num {
  position: absolute;
  left: 0;
  display: grid;
  place-items: center;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: var(--as-card);
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
  color: var(--as-muted);
  font-size: 10px;
  font-weight: 500;
}
.arn-card > .arn-num,
.arn [role="status"] > .arn-num {
  position: static;
}
.arn-num[data-state="done"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.arn-num[data-state="failed"] {
  background: color-mix(in srgb, var(--arn-bad) 14%, transparent);
  color: var(--arn-bad);
  box-shadow: none;
}
.arn-num[data-state="active"],
.arn-num[data-state="waiting"] {
  color: var(--as-ink);
}
/* Brand logos keep their own colours inside the tool cards */
.arn .tcc__icon > svg[class*="logos"],
.arn .tcc__icon > svg[class*="selfhst"] {
  stroke: none;
}
.arn-card {
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.arn-ask {
  border-radius: 19px;
  animation: arn-ask-in 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.arn-ask[data-open] {
  box-shadow: 0 0 0 3px rgb(242 138 46 / 0.12);
}
@keyframes arn-ask-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
.arn-tool {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 5px;
  border-radius: 5px;
  background: rgb(0 0 0 / 0.05);
  color: rgb(0 0 0 / 0.6);
  font: 11px var(--font-mono, ui-monospace, monospace);
}
.dark .arn-tool { background: rgb(255 255 255 / 0.06); color: rgb(255 255 255 / 0.62); }
.arn-label {
  padding-bottom: 10px;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}
.arn-root { container-type: inline-size; }
.as-root[data-narrow] .arn-bar { padding-left: calc(20px + var(--as-lead, 0px)); padding-right: calc(16px + var(--as-trail, 0px)); }
@container (max-width: 590px) {
  .as-root[data-narrow] .arn-bar { padding-right: calc(12px + var(--as-trail, 0px)); }
  .as-root[data-narrow] .arn-crumb { display: none; }
  .as-root[data-narrow] .arn-title { margin-left: 8px; }
  .as-root[data-narrow] .arn-pill { width: 22px; padding: 0; justify-content: center; }
  .as-root[data-narrow] .arn-pill-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .as-root[data-narrow] .arn-scroll { padding: 12px 12px 24px; }
  .as-root[data-narrow] .arn-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 10px; }
  .as-root[data-narrow] .arn-block { padding: 12px; }
  .as-root[data-narrow] .arn-plan .apl-step { column-gap: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .arn-pill i[data-live],
  .arn-ask,
  .arn-entry {
    animation: none;
  }
  .arn-progress i {
    transition: none;
  }
}
</style>
