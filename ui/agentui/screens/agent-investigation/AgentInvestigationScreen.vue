<script lang="ts">
import type { ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle' },
  { label: 'Workload', icon: 'i-hugeicons-chart-line-data-01' },
  { label: 'Guardrails', icon: 'i-hugeicons-shield-01' },
]
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import AgentBranches from '../../agents/agent-branches/AgentBranches.vue'
import AgentMark from '../../agents/agent-branches/AgentMark.vue'
import { LEAD_TONE, PALETTE, type BranchAgent, type BranchTask } from '../../agents/agent-branches/branches'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import {
  SAMPLE_AGENTS, SAMPLE_RESULT, SAMPLE_STEPS, SAMPLE_USAGE, k,
  type AivAgent, type AivResult, type AivStep, type AivUsage,
} from './investigation'

const props = withDefaults(defineProps<{
  /** What the run looked into – the page's title */
  title?: string
  runId?: string
  /** When it started, in words */
  startedAt?: string
  agents?: AivAgent[]
  steps?: AivStep[]
  result?: AivResult
  usage?: AivUsage
  loading?: boolean
  /** The run hasn't started */
  empty?: boolean
}>(), { title: 'Latency spike', runId: '4291', startedAt: 'Today, 14:02' })

const emit = defineEmits<{
  approve: [result: AivResult]
  deny: [result: AivResult]
  share: []
  navigate: [label: string]
}>()

const agentList = computed(() => props.agents ?? SAMPLE_AGENTS)
const order = (id: string) => (props.agents ?? SAMPLE_AGENTS).findIndex(a => a.id === id)
const stepList = computed(() => [...(props.steps ?? SAMPLE_STEPS)].sort((a, b) => a.start - b.start || order(a.agent) - order(b.agent)))
const res = computed(() => props.result ?? (props.steps ? undefined : SAMPLE_RESULT))
const use = computed(() => props.usage ?? (props.steps ? undefined : SAMPLE_USAGE))
const duration = computed(() => Math.max(0, ...stepList.value.map(s => s.end)))
const lead = computed(() => agentList.value.find(a => !a.parent) ?? agentList.value[0])
const toneOf = computed(() => {
  const map = new Map<string, string>()
  let i = 0
  for (const a of agentList.value) map.set(a.id, a.tone ?? (a === lead.value ? LEAD_TONE : PALETTE[i++ % PALETTE.length]!))
  return map
})
const agentOf = (id: string) => agentList.value.find(a => a.id === id)
const tokensOf = (id: string) => stepList.value.filter(s => s.agent === id).reduce((n, s) => n + (s.tokens ?? 0), 0)
const totalTokens = computed(() => stepList.value.reduce((n, s) => n + (s.tokens ?? 0), 0))
const totalCost = computed(() => use.value?.cost ?? stepList.value.reduce((n, s) => n + (s.cost ?? 0), 0))
const failedCount = computed(() => stepList.value.filter(s => s.failed).length)

/* ---------- The run, played by the branches ---------- */

const branchAgents = computed<BranchAgent[]>(() => agentList.value.map(a => ({ ...a, base: a.parent ? 2000 : 3000, summary: a.parent ? 1000 : undefined })))
const branchTasks = computed<BranchTask[]>(() => stepList.value.map(s => ({ id: s.id, agent: s.agent, label: s.label, start: s.start, end: s.end, failed: s.failed, tokens: s.tokens })))
const t = ref(Infinity)
const runKey = ref(0)
const replayed = ref(false)
function replay() {
  replayed.value = true
  t.value = 0
  runKey.value++
}
// The branches emit in 0.1 s steps, so the clamped end can fall just short of the last step's end
function onTime(s: number) {
  t.value = s > duration.value - 0.1 ? duration.value : s
}
const stateOf = (s: AivStep) => (t.value >= s.end ? 'done' : t.value >= s.start ? 'running' : 'ahead')

/* ---------- Steps and the work area ---------- */

const openId = ref<string | null>(null)
const active = ref(0)
const current = computed(() => stepList.value.find(s => s.id === openId.value))
const stepTab = { id: 'step', title: 'Step', icon: 'i-hugeicons-git-branch' }
const wa = useWorkArea({ tabs: [stepTab], newTab: false }, false)
watch(() => current.value?.label, (label) => {
  stepTab.title = label ?? 'Step'
  wa.tabs.value = wa.tabs.value.map(x => (x.id === 'step' ? { ...x, title: stepTab.title } : x))
})
function toggle(s: AivStep) {
  active.value = stepList.value.indexOf(s)
  if (openId.value === s.id && wa.panelOpen.value) {
    wa.panelOpen.value = false
    return
  }
  openId.value = s.id
  wa.show('step')
}
const list = useTemplateRef<HTMLElement>('list')
function onListKey(e: KeyboardEvent) {
  const n = stepList.value.length
  const to = e.key === 'ArrowDown' ? active.value + 1 : e.key === 'ArrowUp' ? active.value - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
  if (to != null) {
    e.preventDefault()
    active.value = Math.max(0, Math.min(n - 1, to))
    list.value?.querySelector(`[data-i="${active.value}"]`)?.scrollIntoView({ block: 'nearest' })
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    const s = stepList.value[active.value]
    if (s) toggle(s)
  }
}
function stepLabel(s: AivStep) {
  const state = s.failed ? `failed: ${s.error ?? 'no reason given'}` : stateOf(s) === 'running' ? 'running' : stateOf(s) === 'ahead' ? 'not started' : 'done'
  return `${s.label}, ${agentOf(s.agent)?.name}, ${(s.end - s.start).toFixed(1)} seconds, ${state}${openId.value === s.id && wa.panelOpen.value ? ', open' : ''}`
}

/* ---------- Decision ---------- */

const decision = ref<'approved' | 'denied' | null>(null)
function decide(ok: boolean) {
  if (!res.value) return
  decision.value = ok ? 'approved' : 'denied'
  if (ok) emit('approve', res.value)
  else emit('deny', res.value)
}

const fromCache = computed(() => (use.value ? Math.floor((use.value.cached / Math.max(1, use.value.input + use.value.cached)) * 100) : 0))
const usageTotal = computed(() => (use.value ? use.value.input + use.value.cached + use.value.output : totalTokens.value))
const maxAgentTokens = computed(() => Math.max(1, ...agentList.value.map(a => tokensOf(a.id))))
const money = (n: number) => `$${n < 0.1 ? n.toFixed(n < 0.01 ? 3 : 2) : n.toFixed(2)}`
</script>

<template>
  <AppShell
    active="Runs"
    :nav="NAV"
    :side-cards="false"
    :work-area="wa"
    panel-title="Step"
    @navigate="emit('navigate', $event)"
  >
    <div class="aiv @container flex h-full min-h-0 flex-col">
      <header class="flex h-12 shrink-0 items-center gap-3 pr-12 pl-5">
        <h1 class="m-0 min-w-0 flex-1 truncate text-[13px]/5 font-medium text-(--as-ink)">
          {{ title }}
        </h1>
        <button type="button" class="aiv-btn flex h-7 items-center gap-1.5 rounded-lg pr-2.5 pl-2 text-(--as-ink)" :disabled="loading || empty" @click="replay">
          <UIcon name="i-hugeicons-repeat" class="size-4 text-(--as-muted)" /><span class="@max-[560px]:hidden">Replay</span>
        </button>
        <button type="button" class="aiv-btn -ml-2 flex h-7 items-center gap-1.5 rounded-lg pr-2.5 pl-2 text-(--as-ink)" @click="emit('share')">
          <UIcon name="i-hugeicons-share-08" class="size-4 text-(--as-muted)" /><span class="@max-[560px]:hidden">Share</span>
        </button>
      </header>

      <div class="min-h-0 flex-1 overflow-auto">
        <div v-if="empty && !loading" class="grid h-full place-items-center px-6 pb-12">
          <EmptyState title="The run hasn't started" text="Once the agents start looking into it, their branches, every step and what they found show up here." icon="i-hugeicons-git-branch" class="max-w-[420px]" />
        </div>

        <div v-else class="mx-auto grid max-w-[1040px] gap-7 px-6 pt-2 pb-12 @[1100px]:px-[59px]">
          <!-- Meta line -->
          <p class="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-(--as-muted)">
            <template v-if="loading">
              <Skeleton :width="220" :height="10" />
            </template>
            <template v-else>
              <span v-if="res?.fix" class="aiv-badge rounded-[5px] px-1.5 text-xs/5 font-medium" :data-tone="decision ?? 'review'">{{ decision === 'approved' ? 'Fix approved' : decision === 'denied' ? 'Fix denied' : 'Needs review' }}</span>
              <span>· {{ startedAt }}</span>
              <span>· {{ agentList.length }} agents</span>
              <span class="tabular-nums">· {{ duration.toFixed(1) }}s</span>
              <span v-if="failedCount">· {{ failedCount }} failed step{{ failedCount === 1 ? '' : 's' }}</span>
            </template>
          </p>

          <!-- The run -->
          <div v-if="loading" class="aiv-card grid gap-4 rounded-xl p-4" aria-busy="true">
            <Skeleton :width="160" :height="12" />
            <div v-for="i in 4" :key="i" class="flex gap-2" :style="{ paddingLeft: `${(i - 1) * 40}px` }">
              <Skeleton :width="`${30 + i * 6}%`" :height="22" :radius="6" />
            </div>
          </div>
          <AgentBranches
            v-else
            :key="runKey"
            :title="`Run ${runId}`"
            :agents="branchAgents"
            :tasks="branchTasks"
            :duration="duration"
            :start-at="replayed ? 0 : undefined"
            @time="onTime"
          />

          <div class="grid gap-3 @[880px]:grid-cols-2">
            <!-- Steps -->
            <section class="grid min-w-0 content-start gap-2.5" aria-labelledby="aiv-steps">
              <h2 id="aiv-steps" class="m-0 flex gap-1.5 text-xs/4 font-medium text-(--as-muted)">
                Steps <span class="font-normal text-(--as-faint) tabular-nums">{{ loading ? '' : stepList.length }}</span>
              </h2>
              <div class="aiv-card h-[450px] overflow-auto rounded-xl p-1.5">
                <div v-if="loading" class="grid gap-5 p-3">
                  <div v-for="i in 7" :key="i" class="flex items-center gap-3">
                    <Skeleton :width="12" :height="12" :radius="3" /><Skeleton :width="`${25 + (i * 11) % 30}%`" :height="10" /><Skeleton class="ml-auto" :width="60" :height="9" />
                  </div>
                </div>
                <ul
                  v-else
                  ref="list"
                  class="m-0 grid list-none p-0 outline-none"
                  role="listbox"
                  tabindex="0"
                  aria-label="Steps"
                  :aria-activedescendant="`aiv-step-${active}`"
                  @keydown="onListKey"
                >
                  <li
                    v-for="(s, i) in stepList"
                    :id="`aiv-step-${i}`"
                    :key="s.id"
                    class="aiv-step flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3"
                    role="option"
                    :data-i="i"
                    :data-state="stateOf(s)"
                    :data-active="active === i || undefined"
                    :aria-selected="openId === s.id && wa.panelOpen.value"
                    :aria-label="stepLabel(s)"
                    @click="toggle(s)"
                  >
                    <AgentMark :id="s.agent" :mark="agentOf(s.agent)?.mark" :size="12" :color="toneOf.get(s.agent)" :working="stateOf(s) === 'running'" />
                    <span class="flex min-w-0 flex-1 items-baseline gap-2">
                      <span class="truncate text-(--as-ink)">{{ s.label }}</span>
                      <span class="truncate text-[12.5px] text-(--as-muted) @max-[480px]:hidden">{{ agentOf(s.agent)?.name }}</span>
                    </span>
                    <span v-if="s.failed && stateOf(s) === 'done'" class="aiv-badge rounded-[5px] px-1.5 text-xs/5 font-medium" data-tone="failed">Failed</span>
                    <span v-else-if="stateOf(s) === 'running'" class="aiv-badge rounded-[5px] px-1.5 text-xs/5 font-medium" data-tone="running">Running</span>
                    <span v-else class="shrink-0 text-[12.5px] text-(--as-muted) tabular-nums">{{ (s.end - s.start).toFixed(1) }}s{{ s.detail ? ` · ${s.detail}` : '' }}</span>
                  </li>
                </ul>
              </div>
            </section>

            <!-- Usage -->
            <section v-if="use || loading" class="grid min-w-0 content-start gap-2.5" aria-labelledby="aiv-usage">
              <h2 id="aiv-usage" class="m-0 text-xs/4 font-medium text-(--as-muted)">
                Usage
              </h2>
              <div class="aiv-card flex h-[450px] flex-col gap-4 rounded-xl p-4">
                <template v-if="loading">
                  <Skeleton :width="140" :height="12" />
                  <Skeleton :width="100" :height="20" />
                  <Skeleton width="100%" :height="6" />
                  <Skeleton v-for="i in 5" :key="i" width="100%" :height="8" />
                </template>
                <template v-else-if="use">
                  <div class="flex items-center gap-2.5">
                    <span class="aiv-logo grid size-[30px] place-items-center rounded-lg"><UIcon :name="use.logo ?? 'i-hugeicons-ai-brain-01'" class="size-4" /></span>
                    <span class="grid">
                      <span class="font-medium text-(--as-ink)">{{ use.model }}</span>
                      <span v-if="use.provider" class="text-xs text-(--as-muted)">{{ use.provider }}</span>
                    </span>
                  </div>
                  <div class="grid gap-2.5">
                    <p class="m-0 flex items-baseline gap-2">
                      <span class="text-[19px] font-medium text-(--as-strong) tabular-nums">{{ k(usageTotal) }}</span>
                      <span class="text-[12.5px] text-(--as-muted)">tokens · {{ money(totalCost) }}</span>
                    </p>
                    <div class="flex h-[5px] gap-0.5 overflow-hidden rounded-full" role="img" :aria-label="`Input ${k(use.input)}, cached ${k(use.cached)}, output ${k(use.output)} tokens`">
                      <span class="rounded-full bg-[#0190fe]" :style="{ flex: use.input }" />
                      <span class="rounded-full bg-[#a651f0]" :style="{ flex: use.cached }" />
                      <span class="rounded-full bg-[#ee3e9e]" :style="{ flex: use.output }" />
                    </div>
                    <p class="m-0 flex flex-wrap gap-x-3.5 text-xs text-(--as-muted)" aria-hidden="true">
                      <span class="flex items-center gap-1.5"><i class="size-2 rounded-[2px] bg-[#0190fe]" />Input <b class="font-normal text-(--as-ink) tabular-nums">{{ k(use.input) }}</b></span>
                      <span class="flex items-center gap-1.5"><i class="size-2 rounded-[2px] bg-[#a651f0]" />Cached <b class="font-normal text-(--as-ink) tabular-nums">{{ k(use.cached) }}</b></span>
                      <span class="flex items-center gap-1.5"><i class="size-2 rounded-[2px] bg-[#ee3e9e]" />Output <b class="font-normal text-(--as-ink) tabular-nums">{{ k(use.output) }}</b></span>
                    </p>
                  </div>
                  <div class="grid gap-2">
                    <h3 class="m-0 text-xs font-normal text-(--as-muted)">
                      By agent
                    </h3>
                    <ul class="m-0 grid list-none gap-0 p-0">
                      <li v-for="a in agentList" :key="a.id" class="grid h-[30px] grid-cols-[16px_104px_1fr_44px] items-center gap-2.5" :aria-label="`${a.name}: ${k(tokensOf(a.id))} tokens`">
                        <AgentMark :id="a.id" :mark="a.mark" :size="12" :color="toneOf.get(a.id)" />
                        <span class="truncate text-[12.5px] text-(--as-ink)">{{ a.name }}</span>
                        <span class="aiv-track h-[5px] overflow-hidden rounded-full"><span class="block h-full rounded-full" :style="{ width: `${(tokensOf(a.id) / maxAgentTokens) * 100}%`, background: toneOf.get(a.id) }" /></span>
                        <span class="text-right text-xs text-(--as-ink) tabular-nums">{{ k(tokensOf(a.id)) }}</span>
                      </li>
                    </ul>
                  </div>
                  <dl class="aiv-tray mt-auto mb-0 grid grid-cols-3 gap-3 rounded-[10px] px-3.5 py-3">
                    <div><dt class="text-xs text-(--as-muted)">First token</dt><dd class="m-0 text-[15px] font-medium text-(--as-ink) tabular-nums">{{ use.firstToken ?? '–' }} ms</dd></div>
                    <div><dt class="text-xs text-(--as-muted)">Speed</dt><dd class="m-0 text-[15px] font-medium text-(--as-ink) tabular-nums">{{ use.speed ?? '–' }} tok/s</dd></div>
                    <div><dt class="text-xs text-(--as-muted)">From cache</dt><dd class="m-0 text-[15px] font-medium text-(--as-ink) tabular-nums">{{ fromCache }} %</dd></div>
                  </dl>
                </template>
              </div>
            </section>
          </div>

          <!-- Result -->
          <section v-if="res || loading" class="grid gap-2.5" aria-labelledby="aiv-result">
            <h2 id="aiv-result" class="m-0 text-xs/4 font-medium text-(--as-muted)">
              Result
            </h2>
            <div class="aiv-card grid gap-3 rounded-xl p-4">
              <template v-if="loading">
                <Skeleton :width="180" :height="12" /><Skeleton width="95%" :height="9" /><Skeleton width="70%" :height="9" />
              </template>
              <template v-else-if="res">
                <div class="flex items-center gap-2.5">
                  <span class="aiv-bulb grid size-7 place-items-center rounded-lg"><UIcon name="i-hugeicons-bulb" class="size-4" /></span>
                  <span class="font-medium text-(--as-ink)">Root cause</span>
                  <span class="text-[12.5px] text-(--as-muted)">from {{ agentList.length }} agents</span>
                </div>
                <p class="m-0 text-[13px]/5 text-(--as-ink)">
                  {{ res.finding }}
                </p>
                <div v-if="res.fix" class="aiv-fix grid gap-0.5 rounded-[10px] px-3 py-2.5">
                  <span class="text-xs text-(--as-muted)">Proposed fix</span>
                  <span class="text-(--as-ink)">{{ res.fix }}</span>
                </div>
                <div v-if="res.fix" class="flex items-center justify-end gap-1.5">
                  <template v-if="!decision">
                    <button type="button" class="aiv-ghost h-7 rounded-lg px-2.5 text-(--as-ink)" @click="decide(false)">
                      Deny
                    </button>
                    <button type="button" class="aiv-primary flex h-7 items-center gap-1.5 rounded-lg pr-2.5 pl-2 font-medium" @click="decide(true)">
                      <UIcon name="i-hugeicons-tick-02" class="size-4" />Approve
                    </button>
                  </template>
                  <span v-else class="text-[12.5px] text-(--as-muted)" role="status">{{ decision === 'approved' ? 'Approved – the fix is on its way' : 'Denied – nothing changes' }}</span>
                </div>
              </template>
            </div>
          </section>
        </div>
      </div>
    </div>

    <template #tab-step>
      <div v-if="current" class="grid gap-5 px-1 pt-1 pb-4 text-[13px]">
        <div class="flex items-start gap-2.5">
          <span class="mt-1"><AgentMark :id="current.agent" :mark="agentOf(current.agent)?.mark" :size="14" :color="toneOf.get(current.agent)" /></span>
          <span class="grid min-w-0">
            <h2 class="m-0 text-[15px]/[22px] font-medium text-(--as-ink)">{{ current.label }}</h2>
            <span class="text-xs text-(--as-muted)">{{ agentOf(current.agent)?.name }} · {{ current.start.toFixed(1) }}s – {{ current.end.toFixed(1) }}s</span>
          </span>
          <span v-if="current.failed" class="aiv-badge ml-auto rounded-[5px] px-1.5 text-xs/5 font-medium" data-tone="failed">Failed</span>
        </div>

        <div class="grid gap-2" aria-label="Where it sat in the run">
          <h3 class="m-0 text-xs font-medium text-(--as-muted)">
            In the run
          </h3>
          <div class="aiv-track relative h-2 rounded-full">
            <span class="absolute inset-y-0 rounded-full" :style="{ left: `${(current.start / duration) * 100}%`, width: `${Math.max(1, ((current.end - current.start) / duration) * 100)}%`, background: toneOf.get(current.agent) }" />
          </div>
          <div class="flex justify-between text-[11px] text-(--as-faint) tabular-nums">
            <span>0s</span><span>{{ duration.toFixed(1) }}s</span>
          </div>
        </div>

        <dl class="aiv-tray m-0 grid grid-cols-3 gap-3 rounded-[10px] px-3.5 py-3">
          <div><dt class="text-xs text-(--as-muted)">Time</dt><dd class="m-0 font-medium text-(--as-ink) tabular-nums">{{ (current.end - current.start).toFixed(1) }}s <span class="font-normal text-(--as-faint)">{{ Math.round(((current.end - current.start) / duration) * 100) }} %</span></dd></div>
          <div><dt class="text-xs text-(--as-muted)">Tokens</dt><dd class="m-0 font-medium text-(--as-ink) tabular-nums">{{ k(current.tokens ?? 0) }} <span class="font-normal text-(--as-faint)">{{ Math.round(((current.tokens ?? 0) / Math.max(1, totalTokens)) * 100) }} %</span></dd></div>
          <div><dt class="text-xs text-(--as-muted)">Cost</dt><dd class="m-0 font-medium text-(--as-ink) tabular-nums">{{ money(current.cost ?? 0) }}</dd></div>
        </dl>

        <p v-if="current.error" class="aiv-error m-0 rounded-[10px] px-3 py-2.5">
          <span class="block text-xs font-medium">Why it failed</span>{{ current.error }}
        </p>
        <div v-if="current.input" class="grid gap-1">
          <h3 class="m-0 text-xs font-medium text-(--as-muted)">
            In
          </h3>
          <p class="m-0 text-(--as-text)">
            {{ current.input }}
          </p>
        </div>
        <pre v-if="current.code" class="aiv-code m-0 overflow-x-auto rounded-[10px] px-3 py-2.5 font-mono text-xs/5 text-(--as-ink)">{{ current.code }}</pre>
        <div v-if="current.output" class="grid gap-1">
          <h3 class="m-0 text-xs font-medium text-(--as-muted)">
            Out
          </h3>
          <p class="m-0 text-(--as-text)">
            {{ current.output }}
          </p>
        </div>
      </div>
      <p v-else class="m-0 py-6 text-center text-(--as-muted)">
        Open a step to see what went in and out
      </p>
    </template>
  </AppShell>
</template>

<style>
.aiv-card { background: var(--as-card); box-shadow: var(--as-shadow-card); }
.aiv-btn { background: var(--as-card); box-shadow: var(--as-shadow-card); }
.aiv-btn:hover { background: var(--as-chip-hover); }
.aiv-btn:disabled { opacity: 0.5; }
.aiv-ghost:hover { background: var(--as-chip); }
.aiv-primary { background: var(--as-ink); color: var(--as-card); }
.aiv-primary:hover { background: var(--as-strong); }
.aiv-badge[data-tone="review"] { background: color-mix(in srgb, #e6a93a 16%, transparent); color: #d89520; }
.aiv-badge[data-tone="approved"] { background: color-mix(in srgb, #5fc88a 16%, transparent); color: #3aa46a; }
.aiv-badge[data-tone="denied"] { background: var(--as-chip); color: var(--as-muted); }
.aiv-badge[data-tone="failed"] { background: color-mix(in srgb, #f04c5c 16%, transparent); color: #f0605c; }
.aiv-badge[data-tone="running"] { background: var(--as-accent-soft); color: var(--as-accent); }
.aiv-step { transition: background-color 120ms; }
.aiv-step > * { transition: opacity 240ms ease; }
.aiv-step:hover, .aiv-step[aria-selected="true"] { background: rgba(0, 0, 0, 0.03); }
.dark .aiv-step:hover, .dark .aiv-step[aria-selected="true"] { background: rgba(255, 255, 255, 0.03); }
/* Dim the contents, not the row, so the hover fill keeps its strength. */
.aiv-step[data-state="ahead"] > * { opacity: 0.4; }
ul:focus-visible > .aiv-step[data-active] { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.aiv-logo { background: var(--as-tray); box-shadow: 0 0 0 0.5px var(--as-line); }
.aiv-bulb { background: var(--as-accent-soft); color: var(--as-accent); }
.aiv-track { background: var(--as-chip); }
.aiv-tray, .aiv-fix, .aiv-code { background: var(--as-tray); }
.aiv-error { background: color-mix(in srgb, #f04c5c 10%, transparent); color: #e0505c; }
@media (prefers-reduced-motion: reduce) {
  .aiv-step, .aiv-step > * { transition: none; }
}
</style>
