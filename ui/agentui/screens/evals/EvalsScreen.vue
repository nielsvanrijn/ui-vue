<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser } from '../app-shell/shell'
import { EVAL_CASES, EVAL_VERSIONS, PROMPT_CHANGES } from './data'
import type { EvalCase, EvalVersion } from './data'
import type { DiffSegment } from '../../agents/inline-diff/diff-words'

export const EVALS_NAV: ShellNavItem[] = [
  { label: 'Home', icon: 'i-hugeicons-home-01' },
  { label: 'Chat', icon: 'i-hugeicons-message-circle-more' },
  { label: 'Evals', icon: 'i-hugeicons-test-tube-01', count: 3 },
  { label: 'Datasets', icon: 'i-hugeicons-database-01' },
  { label: 'Analytics', icon: 'i-hugeicons-analytics-01' },
]

export const EVALS_GROUPS: ShellGroup[] = [{
  label: 'Prompts',
  items: [
    { label: 'Support reply', icon: 'i-hugeicons-mail-01' },
    { label: 'Ticket triage', icon: 'i-hugeicons-ticket-01' },
    { label: 'Refund check', icon: 'i-hugeicons-money-receive-01' },
    { label: 'Onboarding', icon: 'i-hugeicons-user-add-01' },
  ],
}]

export interface EvalsScreenProps {
  workspace?: string
  user?: ShellUser
  /** Name of the prompt in the header */
  prompt?: string
  model?: string
  /** Oldest first; the last one is current */
  versions?: EvalVersion[]
  cases?: EvalCase[]
  /** The current version's prompt change, word by word */
  changes?: DiffSegment[]
  /** Who changed what, above the diff */
  changeLabel?: string
  /** Gray placeholders while data loads */
  loading?: boolean
  /** A new prompt without test cases */
  empty?: boolean
}

const defaults = { versions: () => EVAL_VERSIONS, cases: () => EVAL_CASES, changes: () => PROMPT_CHANGES }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import KpiChart from '../../data-display/kpi-chart/KpiChart.vue'
import InlineDiff from '../../agents/inline-diff/InlineDiff.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { verdict } from './data'
import type { EvalVerdict } from './data'

const props = withDefaults(defineProps<EvalsScreenProps>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  prompt: 'Support reply prompt',
  model: 'claude-sonnet-5-5',
  versions: defaults.versions,
  cases: defaults.cases,
  changes: defaults.changes,
  changeLabel: undefined,
})

const emit = defineEmits<{
  navigate: [label: string]
  addCase: []
  run: []
}>()

const active = ref('Evals')
const current = computed(() => props.versions[props.versions.length - 1])
const picked = ref<string>()
const version = computed(() => props.empty ? 'v1' : picked.value ?? current.value?.name ?? 'v1')
const previous = computed(() => props.versions[props.versions.length - 2])

const menuItems = computed(() => [
  [{ type: 'label' as const, label: 'Versions' }],
  [...props.versions].reverse().slice(0, 6).map(v => ({
    label: v.name,
    description: `${v === current.value ? 'Current' : v.date} · ${v.pass}% pass`,
    icon: 'i-hugeicons-git-commit',
    type: 'checkbox' as const,
    checked: v.name === version.value,
    onSelect: () => { picked.value = v.name },
  })),
])

// Run state: index of the case running now, and the ones that were re-scored this run
const running = ref(-1)
const doneUpTo = ref(-1)
const lastRun = ref('2 hours ago')
const toast = ref('')
const toastN = ref(0)
// Case times vary a little, as real runs do
const STEPS = [175, 175, 285, 285, 155, 195, 195, 285, 155, 200, 200, 155, 220, 155, 155, 220, 175, 175, 175, 220, 265, 200, 265, 200]
function showToast(text: string) {
  toast.value = text
  toastN.value++
  clearTimeout(toastTimer)
  // Matches the length of the evs-toast animation
  toastTimer = setTimeout(() => { toast.value = '' }, 2200)
}
let timer: ReturnType<typeof setTimeout> | undefined
let toastTimer: ReturnType<typeof setTimeout> | undefined

const shown = computed(() => (props.empty ? [] : props.cases))
const scored = computed(() => running.value >= 0 ? shown.value.slice(0, doneUpTo.value + 1) : shown.value)

function stats(list: EvalCase[]) {
  if (!list.length) return { pass: 0, avg: 0, p50: 0 }
  const pass = list.reduce((n, c) => n + ({ pass: 1, partial: 0.5, fail: 0 }[verdict(c.score)]), 0) / list.length
  const avg = list.reduce((n, c) => n + c.score, 0) / list.length
  const lat = list.map(c => c.latency).sort((a, b) => a - b)
  return { pass: Math.round(pass * 100), avg, p50: lat[Math.floor((lat.length - 1) / 2)]! }
}
const now = computed(() => stats(scored.value))
const cards = computed(() => {
  const s = now.value
  const none = !scored.value.length
  const prev = previous.value?.name ?? 'v11'
  return [
    { cap: 'Pass rate', value: none ? '–' : `${s.pass}%`, unit: '', delta: '+4', good: true, prev },
    { cap: 'Avg score', value: none ? '–' : s.avg.toFixed(1), unit: '/5', delta: '+0.3', good: true, prev },
    { cap: 'Latency p50', value: stats(shown.value).p50.toFixed(1), unit: 's', delta: '−0.2s', good: true, prev },
    { cap: 'Cost per 1k runs', value: '$1.84', unit: '', delta: '+$0.06', good: false, prev },
  ]
})

const counts = computed(() => {
  const c = { pass: 0, partial: 0, fail: 0 }
  for (const x of shown.value) c[verdict(x.score)]++
  return c
})
const filter = ref<'all' | EvalVerdict>('all')
const filterOptions = computed(() => [
  { value: 'all', label: 'All' },
  { value: 'pass', label: 'Pass', count: props.loading ? undefined : counts.value.pass },
  { value: 'partial', label: 'Partial', count: props.loading ? undefined : counts.value.partial },
  { value: 'fail', label: 'Fail', count: props.loading ? undefined : counts.value.fail },
])
const rows = computed(() => shown.value.filter(c => filter.value === 'all' || verdict(c.score) === filter.value))
const selected = ref<string>()

function rowState(i: number) {
  const at = shown.value.indexOf(rows.value[i]!)
  if (running.value < 0) return 'done'
  if (at === running.value) return 'running'
  return at <= doneUpTo.value ? 'fresh' : 'queued'
}

function run() {
  if (running.value >= 0 || props.loading || props.empty || !shown.value.length) return
  emit('run')
  toast.value = ''
  running.value = 0
  doneUpTo.value = -1
  const step = () => {
    doneUpTo.value = running.value
    if (running.value >= shown.value.length - 1) {
      running.value = -1
      lastRun.value = 'just now'
      showToast(`Eval finished · ${now.value.pass}% of ${shown.value.length} cases passed`)
      return
    }
    running.value++
    timer = setTimeout(step, STEPS[(running.value - 1) % STEPS.length])
  }
  timer = setTimeout(step, 240)
}
const progress = computed(() => running.value < 0 ? 0 : (doneUpTo.value + 1) / shown.value.length)

// The selection follows the run, and the table keeps the running case in view
const scrollEl = useTemplateRef<HTMLElement>('scrollEl')
watch(running, async (i) => {
  const c = shown.value[i]
  if (i < 0 || !c) return
  selected.value = c.id
  await nextTick()
  const box = scrollEl.value
  const row = box?.querySelector<HTMLElement>('tr[data-state="running"]')
  if (!box || !row) return
  const head = box.querySelector('thead')?.getBoundingClientRect().height ?? 0
  const b = box.getBoundingClientRect()
  const r = row.getBoundingClientRect()
  const by = r.bottom > b.bottom ? r.bottom - b.bottom : Math.min(0, r.top - b.top - head)
  if (by) box.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
})

watch(() => [props.loading, props.empty], () => {
  clearTimeout(timer)
  running.value = -1
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(toastTimer)
})

const chartLabels = computed(() => props.versions.map(v => v.name))
const chartTips = computed(() => props.versions.map(v => `${v.name} · ${v.date}`))
const chartDelta = computed(() => (current.value && previous.value ? current.value.pass - previous.value.pass : undefined))
const label = computed(() => props.changeLabel ?? `Changes in ${current.value?.name ?? 'v1'} · system prompt, edited by Mara Klein`)

function onRowKey(e: KeyboardEvent, id: string) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    selected.value = id
  }
}

const VERDICT_LABEL: Record<EvalVerdict, string> = { pass: 'Pass', partial: 'Partial', fail: 'Fail' }
const BARS = [38, 45, 53, 50, 58, 66, 62, 72, 76, 70, 82, 90]
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="EVALS_NAV"
    :groups="EVALS_GROUPS"
    @navigate="active = $event; emit('navigate', $event)"
  >
    <div class="evs" :data-empty="empty || undefined">
      <header class="evs-head">
        <div class="evs-title">
          <h1 class="evs-path" :title="prompt">
            <span>Evals</span><i aria-hidden="true">/</i><b>{{ prompt }}</b>
          </h1>
          <UDropdownMenu v-if="!loading" :items="menuItems" :content="{ align: 'start' }" :ui="{ content: 'as-vars min-w-[186px]' }">
            <button type="button" class="evs-chip evs-chip--btn" :aria-label="`Version ${version}`">
              {{ version }}<span class="evs-muted">{{ version === (empty ? 'v1' : current?.name) ? 'current' : 'older' }}</span>
              <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
            </button>
          </UDropdownMenu>
          <span v-else class="evs-chip evs-chip--btn" aria-hidden="true">
            <Skeleton :width="56" :height="6" radius="3px" />
            <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
          </span>
          <span class="evs-chip evs-mono" :title="model">
            <UIcon name="i-hugeicons-cpu" class="size-3.5 shrink-0" />
            <span class="truncate">{{ model }}</span>
          </span>
        </div>
        <div class="evs-actions">
          <span class="evs-meta" aria-live="polite">
            <template v-if="loading" />
            <template v-else-if="running >= 0">Running {{ Math.min(running + 1, shown.length) }} of {{ shown.length }}…</template>
            <template v-else-if="empty">Not run yet</template>
            <template v-else>Last run {{ lastRun }}</template>
          </span>
          <Button size="sm" :icon="running >= 0 ? undefined : 'i-hugeicons-play'" :loading="running >= 0" :disabled="empty || loading" @click="run">
            {{ running >= 0 ? 'Running' : 'Run eval' }}
          </Button>
        </div>
        <span class="evs-progress" :data-on="running >= 0 || undefined" aria-hidden="true"><i :style="{ width: `${progress * 100}%` }" /></span>
      </header>

      <div class="evs-content">
        <template v-if="!empty">
          <div class="evs-stats">
            <div v-for="c in cards" :key="c.cap" class="evs-card evs-stat">
              <span class="evs-cap">{{ c.cap }}</span>
              <template v-if="!loading">
                <strong>{{ c.value }}<small v-if="c.unit">{{ c.unit }}</small></strong>
                <span class="evs-delta" :data-good="c.good || undefined">{{ c.delta }} <span>vs {{ c.prev }}</span></span>
              </template>
            </div>
          </div>

          <KpiChart
            v-if="!loading"
            class="evs-chart"
            title="Pass rate by version"
            :value="`${current?.pass ?? 0}%`"
            :delta="chartDelta"
            :labels="chartLabels"
            :tooltip-labels="chartTips"
            :series="[{ label: 'Pass rate', color: 'var(--as-accent)', values: versions.map(v => v.pass) }]"
            :format="(n: number) => `${Math.round(n)}%`"
            :footer="`Last ${versions.length} versions · ${cases.length} test cases · ${model}`"
          />
          <div v-else class="evs-card evs-chart evs-chart--sk" aria-hidden="true">
            <p class="evs-cap">Pass rate by version</p>
            <Skeleton :width="52" :height="14" radius="4px" class="mt-[18px]" />
            <div class="evs-bars">
              <div class="evs-yticks"><Skeleton v-for="i in 3" :key="i" :width="22" :height="5" radius="3px" /></div>
              <Skeleton v-for="(h, i) in BARS" :key="i" width="100%" :height="`${h}%`" radius="4px" />
            </div>
            <div class="evs-xticks"><Skeleton v-for="i in 3" :key="i" :width="18" :height="5" radius="3px" /></div>
            <div class="evs-chart-foot"><Skeleton :width="220" :height="7" radius="4px" /></div>
          </div>

          <div v-if="!loading" class="evs-diff">
            <InlineDiff :changes="changes" :label="label" @done="showToast('Prompt changes reviewed')" />
          </div>
          <div v-else class="evs-card evs-diff evs-diff--sk" aria-hidden="true">
            <div class="flex flex-col gap-3 px-4 pt-4">
              <Skeleton :width="236" :height="7" radius="4px" />
              <Skeleton width="94%" :height="9" radius="5px" class="mt-2" />
              <Skeleton width="86%" :height="9" radius="5px" />
              <Skeleton width="100%" :height="9" radius="5px" />
              <Skeleton width="55%" :height="9" radius="5px" />
            </div>
            <div class="evs-diff-foot">
              <Skeleton :width="84" :height="7" radius="4px" />
              <span class="ml-auto flex gap-2"><Skeleton :width="72" :height="28" radius="6px" /><Skeleton :width="80" :height="28" radius="6px" /></span>
            </div>
          </div>
        </template>

        <section class="evs-cases" aria-labelledby="evs-cases-title">
          <div class="evs-cases-head">
            <h2 id="evs-cases-title">Test cases <span v-if="!loading && !empty">{{ shown.length }}</span></h2>
            <SegmentedControl v-model="filter" :options="filterOptions" size="sm" aria-label="Filter test cases" />
          </div>
          <div v-if="empty" class="evs-card evs-empty">
            <EmptyState
              bare
              tall
              icon="i-hugeicons-test-tube-01"
              title="No test cases yet"
              text="Add an input and the answer you expect – each run scores this prompt against them."
            >
              <template #action>
                <Button size="sm" variant="secondary" icon="i-hugeicons-plus-sign" @click="emit('addCase')">Add test case</Button>
              </template>
            </EmptyState>
          </div>
          <div v-else ref="scrollEl" class="evs-card evs-scroll">
            <table class="evs-table">
              <colgroup>
                <col style="width: 30%">
                <col style="width: 22%">
                <col style="width: 31%">
                <col style="width: 10%">
                <col style="width: 7%">
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Input</th>
                  <th scope="col">Expected</th>
                  <th scope="col">{{ loading ? 'Output' : `${version} output` }}</th>
                  <th scope="col">Score</th>
                  <th scope="col" class="evs-num">Latency</th>
                </tr>
              </thead>
              <tbody v-if="loading">
                <tr v-for="i in 6" :key="i" aria-hidden="true">
                  <td><span class="flex items-center gap-2"><Skeleton :width="36" :height="6" radius="3px" /><Skeleton :width="150 + (i * 37) % 90" :height="7" radius="4px" /></span></td>
                  <td><Skeleton :width="110 + (i * 53) % 60" :height="7" radius="4px" /></td>
                  <td><Skeleton :width="190 + (i * 41) % 80" :height="7" radius="4px" /></td>
                  <td><Skeleton :width="68" :height="20" radius="6px" /></td>
                  <td class="evs-num"><Skeleton :width="28" :height="6" radius="3px" class="ml-auto" /></td>
                </tr>
              </tbody>
              <tbody v-else>
                <tr
                  v-for="(c, i) in rows"
                  :key="c.id"
                  tabindex="0"
                  :aria-selected="selected === c.id"
                  :data-state="rowState(i)"
                  @click="selected = c.id"
                  @keydown="onRowKey($event, c.id)"
                >
                  <td>
                    <span class="evs-in"><span class="evs-id">{{ c.id }}</span><span class="evs-trunc" :title="c.input" dir="auto">{{ c.input }}</span></span>
                  </td>
                  <td><span class="evs-trunc evs-soft" :title="c.expected" dir="auto">{{ c.expected }}</span></td>
                  <td>
                    <span v-if="rowState(i) === 'running' || rowState(i) === 'queued'" class="evs-soft">…</span>
                    <span v-else class="evs-trunc evs-soft" :title="c.output" dir="auto">{{ c.output }}</span>
                  </td>
                  <td>
                    <span v-if="rowState(i) === 'running'" class="evs-pill" data-v="running"><i class="evs-spin" aria-hidden="true" />Running</span>
                    <span v-else-if="rowState(i) === 'queued'" class="evs-pill" data-v="queued">Queued</span>
                    <span v-else class="evs-pill" :data-v="verdict(c.score)"><i aria-hidden="true" />{{ VERDICT_LABEL[verdict(c.score)] }} <span>{{ c.score }}/5</span></span>
                  </td>
                  <td class="evs-num">{{ rowState(i) === 'running' || rowState(i) === 'queued' ? '–' : `${c.latency.toFixed(1)}s` }}</td>
                </tr>
                <tr v-if="!rows.length" class="evs-none">
                  <td colspan="5">No {{ filter }} cases in this run</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div v-if="toast" :key="toastN" class="evs-toast" role="status">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 14 8.5 17.5 19 6.5" /></svg>
        {{ toast }}
      </div>
    </div>
  </AppShell>
</template>

<style>
.evs {
  --evs-good: #1e8a4f;
  --evs-good-bg: color-mix(in srgb, #5fc88a 10%, transparent);
  --evs-warn: #b25e00;
  --evs-warn-bg: color-mix(in srgb, #e8b000 13%, transparent);
  --evs-bad: #f04438;
  --evs-bad-bg: color-mix(in srgb, #f04438 9%, transparent);

  /* No position: the toast anchors to the shell's scroll area, so it sits at the bottom of the view */
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
:where(.dark, [data-theme="dark"]) .evs {
  --evs-good: #5fc88a;
  --evs-good-bg: color-mix(in srgb, #7dcf9f 12%, transparent);
  --evs-warn: #e6c24d;
  --evs-warn-bg: color-mix(in srgb, #e6c24d 13%, transparent);
  --evs-bad: #ff6b5f;
  --evs-bad-bg: color-mix(in srgb, #ff6b5f 13%, transparent);
}

.evs-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 12px 0 20px;
  background: var(--as-main);
}
.evs-title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}
.evs-path {
  display: flex;
  min-width: 0;
  gap: 8px;
  color: var(--as-muted);
  font-weight: 400;
  white-space: nowrap;
}
.evs-path i {
  font-style: normal;
  color: var(--as-faint);
}
.evs-path b {
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--as-ink);
  font-weight: 500;
}
.evs-chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  height: 26px;
  max-width: 200px;
  padding: 0 8px;
  border-radius: 7px;
  background: var(--as-chip);
  font-size: 12px;
}
.evs-chip--btn {
  color: var(--as-ink);
  font-weight: 500;
  cursor: pointer;
}
.evs-chip--btn:hover,
.evs-chip--btn[data-state="open"] {
  background: var(--as-chip-hover);
}
.evs-muted {
  color: var(--as-muted);
  font-weight: 400;
}
.evs-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.evs-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 12px;
}
.evs-meta {
  color: var(--as-muted);
  font-size: 12.5px;
}
.evs-progress {
  position: absolute;
  right: 16px;
  bottom: 0;
  left: 16px;
  height: 2px;
  overflow: hidden;
  border-radius: 1px;
  background: var(--as-line);
  opacity: 0;
  transition: opacity 300ms ease;
}
.evs-progress[data-on] {
  opacity: 1;
}
.evs-progress i {
  display: block;
  height: 100%;
  border-radius: 1px;
  background: var(--as-accent);
  transition: width 200ms var(--as-ease);
}

.evs-content {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) 400px;
  grid-template-rows: auto auto minmax(380px, 1fr);
  gap: 12px;
  padding: 12px 16px 16px;
}
.evs[data-empty] .evs-content {
  grid-template-rows: minmax(0, 1fr);
  padding-top: 18px;
}
.evs-card {
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.evs-stats {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.evs-stat {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: baseline;
  gap: 10px;
  min-height: 86px;
  padding: 14px 16px;
  animation: evs-rise 420ms var(--as-ease) backwards;
}
.evs-stat:nth-child(2) { animation-delay: 35ms; }
.evs-stat:nth-child(3) { animation-delay: 70ms; }
.evs-stat:nth-child(4) { animation-delay: 105ms; }
.evs-cap {
  grid-column: 1 / -1;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.evs-stat strong {
  color: var(--as-ink);
  font-size: 20px;
  font-weight: 500;
  line-height: 28px;
  letter-spacing: -0.4px;
  font-variant-numeric: tabular-nums;
}
.evs-stat small {
  margin-left: 1px;
  color: var(--as-faint);
  font-size: 13px;
  letter-spacing: 0;
}
.evs-delta {
  color: var(--evs-bad);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.evs-delta[data-good] {
  color: var(--evs-good);
}
.evs-delta span {
  color: var(--as-faint);
  font-weight: 400;
}

.evs-chart.kpic {
  min-height: 307px;
  max-width: none;
  min-width: 0;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.evs-chart.kpic h3 {
  color: var(--as-muted);
  font-size: 12.5px;
  font-weight: 400;
  line-height: 18px;
}
.evs-chart.kpic h3 + div {
  margin-top: 10px;
}
.evs-chart.kpic h3 + div > span:first-child {
  font-size: 20px;
  line-height: 28px;
  letter-spacing: -0.4px;
}
.evs-chart .kpic-plot,
.evs-chart .kpic-dim.h-\[124px\] {
  height: 140px;
}
.evs-chart--sk {
  min-height: 307px;
  display: flex;
  flex-direction: column;
  padding: 14px 16px 0;
}
.evs-bars {
  display: grid;
  flex: 1;
  grid-template-columns: 22px repeat(12, minmax(0, 1fr));
  align-items: end;
  gap: 0 9px;
  margin-top: 20px;
  min-height: 140px;
}
.evs-yticks {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
}
.evs-xticks {
  display: flex;
  justify-content: space-between;
  margin: 10px 0 12px 31px;
}
.evs-chart-foot {
  display: flex;
  align-items: center;
  height: 37px;
  margin: 0 -16px;
  padding: 0 16px;
  border-top: 1px solid var(--as-line);
}
.evs-diff {
  display: flex;
  min-width: 0;
  flex-direction: column;
}
.evs-diff .idf {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.evs-diff .idf > div:first-child {
  padding-top: 20px;
}
.evs-diff .idf > div:first-child > div {
  height: 18px;
  font-size: 12.5px;
  color: var(--as-muted);
}
.evs-diff .idf p {
  line-height: 20.8px;
}
.evs-diff .idf-tools > span:first-child > .truncate {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.evs-diff--sk {
  justify-content: space-between;
}
.evs-diff-foot {
  display: flex;
  align-items: center;
  padding: 8px 8px 8px 16px;
}

.evs-cases {
  display: flex;
  grid-column: 1 / -1;
  min-height: 0;
  /* The table scrolls inside its card instead of growing the page */
  contain: size;
  flex-direction: column;
  gap: 10px;
  margin-top: 26px;
}
.evs[data-empty] .evs-cases {
  margin-top: 0;
}
.evs-cases-head {
  display: flex;
  min-height: 32px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-left: 2px;
}
.evs-cases-head h2 {
  color: var(--as-ink);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.evs-cases-head h2 span {
  margin-left: 2px;
  color: var(--as-muted);
  font-weight: 400;
}
.evs-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.evs-empty {
  display: grid;
  flex: 1;
  place-items: center;
}
.evs-table {
  width: 100%;
  min-width: 860px;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}
.evs-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  height: 40px;
  padding: 0 12px;
  background: var(--as-card);
  box-shadow: inset 0 -0.5px 0 var(--as-line);
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 400;
  text-align: left;
}
.evs-table td {
  height: 48px;
  padding: 0 12px;
  color: var(--as-ink);
  white-space: nowrap;
}
.evs-table th:first-child,
.evs-table td:first-child {
  padding-left: 18px;
}
.evs-table th:last-child,
.evs-table td:last-child {
  padding-right: 18px;
}
.evs-table tbody tr + tr td {
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.evs-table tbody tr {
  outline: none;
  cursor: default;
  transition: background-color 120ms ease;
}
.evs-table tbody tr:hover {
  background: var(--as-hover);
}
.evs-table tbody tr[aria-selected="true"] {
  background: var(--as-select);
}
.evs-table tbody tr[data-state="running"] {
  background: var(--as-accent-soft);
}
.evs-table tbody tr:focus-visible td {
  box-shadow: inset 0 1px 0 var(--as-focus), inset 0 -1px 0 var(--as-focus);
}
.evs-table tbody tr:focus-visible td:first-child {
  box-shadow: inset 1px 1px 0 var(--as-focus), inset 0 -1px 0 var(--as-focus);
}
.evs-table tbody tr:focus-visible td:last-child {
  box-shadow: inset -1px 1px 0 var(--as-focus), inset 0 -1px 0 var(--as-focus);
}
.evs-num {
  color: var(--as-muted) !important;
  text-align: right !important;
  font-variant-numeric: tabular-nums;
}
.evs-in {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 8px;
}
.evs-id {
  flex-shrink: 0;
  color: var(--as-faint);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
}
.evs-trunc {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.evs-soft {
  color: var(--as-muted);
}
.evs-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 500;
  animation: evs-pop 320ms var(--as-ease) both;
}
.evs-spin {
  width: 10px;
  height: 10px;
  border: 1px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: evs-spin 700ms linear infinite;
}
.evs-pill i:not(.evs-spin) {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.evs-pill span {
  opacity: 0.75;
}
.evs-pill[data-v="pass"] { color: var(--evs-good); background: var(--evs-good-bg); }
.evs-pill[data-v="partial"] { color: var(--evs-warn); background: var(--evs-warn-bg); }
.evs-pill[data-v="fail"] { color: var(--evs-bad); background: var(--evs-bad-bg); }
.evs-pill[data-v="running"] { color: var(--as-accent); background: var(--as-accent-soft); }
.evs-pill[data-v="queued"] { color: var(--as-faint); background: var(--as-chip); }
.evs-table tbody tr[data-state="queued"] td:first-child { color: var(--as-faint); }
.evs-none td {
  color: var(--as-muted);
  text-align: center;
}

.evs-toast {
  position: absolute;
  bottom: 20px;
  left: 50%;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px 0 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.88);
  color: #fff;
  font-size: 13px;
  white-space: nowrap;
  translate: -50%;
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.35);
  pointer-events: none;
  animation: evs-toast 2.2s var(--as-ease) both;
}
:where(.dark, [data-theme="dark"]) .evs-toast {
  background: rgba(255, 255, 255, 0.9);
  color: rgb(17 17 19);
}
@keyframes evs-toast {
  from { opacity: 0; transform: translateY(12px) scale(0.96); }
  12%, 85% { opacity: 1; transform: none; }
  to { opacity: 0; transform: translateY(6px); }
}

@keyframes evs-rise {
  from { opacity: 0; transform: translateY(8px); }
}
@keyframes evs-pop {
  from { opacity: 0; transform: scale(0.85); }
}
@keyframes evs-spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .evs-stat,
  .evs-pill,
  .evs-toast { animation: none; }
}
@media (max-width: 1000px) {
  .evs-content { grid-template-columns: minmax(0, 1fr); }
}
</style>
