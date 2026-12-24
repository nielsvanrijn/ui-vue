<script lang="ts">
import type { ShellNavItem } from '../app-shell/shell'
import type { AgdOutcome } from './guardrails'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Executions', icon: 'i-hugeicons-play-circle' },
  { label: 'Guardrails', icon: 'i-hugeicons-shield-01' },
  { label: 'Tools', icon: 'i-hugeicons-wrench-01' },
]
// The sample plays on a clock of its own, so server and client render alike
const SIM_START = 1_767_225_600_000
const MINUTE = 60_000
// The sample's clock runs at half speed, like the original's
const SIM_SPEED = 0.5
const HOUR = 3_600_000
const BUCKETS = ['passed', 'flagged', 'redacted', 'asked', 'blocked'] as const
type Bucket = typeof BUCKETS[number]
const OUTCOME_BUCKET: Record<AgdOutcome, Bucket> = { blocked: 'blocked', rejected: 'blocked', waiting: 'asked', approved: 'asked', redacted: 'redacted', flagged: 'flagged', logged: 'flagged' }
const BUCKET_LABEL: Record<Bucket, string> = { passed: 'Passed', flagged: 'Flagged', redacted: 'Redacted', asked: 'Asked you', blocked: 'Blocked' }

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  return `${Math.floor(s / 3600)}h ago`
}
function split(text: string, match: string) {
  const i = match ? text.indexOf(match) : -1
  return i < 0 ? [text, '', ''] : [text.slice(0, i), match, text.slice(i + match.length)]
}
// A redacted match keeps its last four characters
function mask(match: string) {
  let keep = 4
  return [...match].reverse().map(c => (/[a-z0-9]/i.test(c) ? (keep-- > 0 ? c : '•') : c)).reverse().join('')
}
// Lane position with the dots kept 4px off both ends
function laneLeft(x: number) {
  return `calc(${x.toFixed(3)}% + ${(4 - x * 0.08).toFixed(3)}px)`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { useWorkArea } from '../app-shell/shell'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import {
  ACTION_ICON, ACTION_LABEL, OUTCOME_LABEL, PASSED_PER_SEC, SAMPLE_AGENTS, SAMPLE_RULES, SAMPLE_TEXTS, THEN,
  outcomeOf, sampleHits, sampleTest,
  type AgdAgent, type AgdHit, type AgdMode, type AgdRule,
} from './guardrails'

const props = withDefaults(defineProps<{
  /** The page's title in the bar */
  title?: string
  agents?: AgdAgent[]
  /** The rules, in this order */
  rules?: AgdRule[]
  /** The catches; left out, a sample that plays on while Live is on */
  hits?: AgdHit[]
  /** Where now stands, epoch ms – the clock by default */
  now?: number
  /** The rule open in the work area at the start */
  defaultOpen?: string | null
  /** Checks that passed in the last hour; left out with your own catches, the bar shows the catches only */
  passed?: number
  /** The part of the text that sets the rule off, or null – defaults to checks for the sample rules */
  onTest?: (rule: AgdRule, text: string) => string | null
  loading?: boolean
  /** No rules yet */
  empty?: boolean
}>(), { title: 'Guardrails', defaultOpen: 'refund' })

const emit = defineEmits<{
  toggle: [rule: AgdRule, on: boolean]
  modeChange: [rule: AgdRule, mode: AgdMode]
  decide: [hit: AgdHit, approved: boolean]
  newRule: []
  navigate: [label: string]
}>()

const sample = computed(() => !props.hits)
const agentList = computed(() => props.agents ?? SAMPLE_AGENTS)
const agentOf = (id: string) => agentList.value.find(a => a.id === id)

// Local copies so switches and decisions show at once; new props replace them
const rules = ref<AgdRule[]>([])
watch(() => props.rules, r => (rules.value = (r ?? SAMPLE_RULES).map(x => ({ ...x }))), { immediate: true })
const hits = ref<AgdHit[]>([])
watch(() => props.hits, h => (hits.value = h ? [...h] : sampleHits(SIM_START)), { immediate: true })
const list = computed(() => (props.empty ? [] : rules.value))

/* ---------- Clock and the live sample ---------- */

const clock = ref(SIM_START)
const now = computed(() => props.now ?? clock.value)
const live = ref(true)
const passedSim = ref(1198)
const passedCount = computed(() => props.passed ?? (sample.value ? Math.round(passedSim.value) : undefined))

let ticker: ReturnType<typeof setInterval> | undefined
let raf = 0
let simNow = SIM_START
let spawner: ReturnType<typeof setTimeout> | undefined
let last = 0
let counter = 0

function spawn() {
  const on = rules.value.filter(r => r.on)
  const weights = on.map(r => 1 + (r.base ?? 0))
  let pick = Math.random() * weights.reduce((a, b) => a + b, 0)
  const rule = on.find((_, i) => (pick -= weights[i]!) < 0)
  if (rule) {
    const texts = SAMPLE_TEXTS[rule.id] ?? [[rule.name, rule.name]]
    const [text, match] = texts[Math.floor(Math.random() * texts.length)]!
    const outcome = outcomeOf(rule)
    // At most two catches wait on you at once
    const waiting = hits.value.filter(h => h.outcome === 'waiting').length
    clock.value = simNow
    hits.value = [
      ...hits.value.filter(h => h.at > now.value - HOUR),
      { id: `live-${++counter}`, rule: rule.id, agent: rule.agents[Math.floor(Math.random() * rule.agents.length)] ?? '', at: simNow, text, match, outcome: outcome === 'waiting' && waiting >= 4 ? 'approved' : outcome },
    ]
  }
  spawner = setTimeout(spawn, 1000 + Math.random() * 1800)
}

watch(live, (v) => {
  clearTimeout(spawner)
  if (v && sample.value && ticker) spawner = setTimeout(spawn, 1200)
})

// The dots glide every frame; the rest of the page follows the clock four times a second
function glide() {
  const t = props.now ?? simNow
  rowsEl.value?.querySelectorAll<HTMLElement>('.agd-dot[data-at]').forEach((el) => {
    el.style.left = laneLeft(((Number(el.dataset.at) - (t - MINUTE)) / MINUTE) * 100)
  })
}
onMounted(() => {
  simNow = sample.value ? clock.value : Date.now()
  if (!sample.value) clock.value = simNow
  last = performance.now()
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const frame = (t: number) => {
    const dt = t - last
    last = t
    if (live.value || !sample.value) {
      simNow = sample.value ? simNow + dt * SIM_SPEED : Date.now()
      if (sample.value) passedSim.value += (PASSED_PER_SEC * dt * SIM_SPEED) / 1000
      if (!still) glide()
    }
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  ticker = setInterval(() => (clock.value = simNow), 250)
  if (sample.value && live.value) spawner = setTimeout(spawn, 1200)
})
onBeforeUnmount(() => {
  clearInterval(ticker)
  cancelAnimationFrame(raf)
  clearTimeout(spawner)
})

/* ---------- Numbers ---------- */

function bucketOf(rule: AgdRule): Bucket {
  if (rule.mode === 'monitor') return 'flagged'
  return ({ block: 'blocked', ask: 'asked', redact: 'redacted', warn: 'flagged' } as const)[rule.action]
}
const hourCount = computed(() => {
  const out: Record<string, number> = {}
  for (const r of list.value) out[r.id] = r.base ?? 0
  for (const h of hits.value) if (h.at > now.value - HOUR && h.at <= now.value && out[h.rule] != null) out[h.rule]!++
  return out
})
const buckets = computed(() => {
  const b: Record<Bucket, number> = { passed: passedCount.value ?? 0, flagged: 0, redacted: 0, asked: 0, blocked: 0 }
  // Earlier catches keep the outcome they had; the rest follow the rule as it is now
  for (const r of list.value) b[bucketOf(r)] += r.base ?? 0
  for (const h of hits.value) {
    if (h.at > now.value - HOUR && h.at <= now.value && list.value.some(r => r.id === h.rule)) b[OUTCOME_BUCKET[h.outcome]]++
  }
  return b
})
const shownBuckets = computed(() => BUCKETS.filter(k => k !== 'passed' || passedCount.value != null))
const total = computed(() => shownBuckets.value.reduce((n, k) => n + buckets.value[k], 0))
const waiting = computed(() => hits.value.filter(h => h.outcome === 'waiting' && list.value.some(r => r.id === h.rule)))

function lane(rule: AgdRule) {
  return hits.value
    .filter(h => h.rule === rule.id && h.at > now.value - MINUTE && h.at <= now.value)
    .map(h => ({ hit: h, x: ((h.at - (now.value - MINUTE)) / MINUTE) * 100 }))
}

/* ---------- Rows, keyboard and the work area ---------- */

const openId = ref<string | null>(props.empty ? null : props.defaultOpen)
const activeRow = ref(Math.max(0, list.value.findIndex(r => r.id === props.defaultOpen)))
const current = computed(() => list.value.find(r => r.id === openId.value))
const ruleTab = { id: 'rule', title: 'Rule', icon: 'i-hugeicons-shield-01' }
const wa = useWorkArea({ tabs: [ruleTab], newTab: false })
const panelOpen = computed(() => wa.panelOpen.value)
function setTabTitle(t: string) {
  ruleTab.title = t
  wa.tabs.value = wa.tabs.value.map(x => (x.id === 'rule' ? { ...x, title: t } : x))
}
watch([() => props.loading, current], () => setTabTitle(props.loading ? 'Loading' : current.value?.name ?? 'Rule'), { immediate: true })

function open(id: string, toggle = true) {
  activeRow.value = Math.max(0, list.value.findIndex(r => r.id === id))
  if (toggle && openId.value === id && panelOpen.value) {
    wa.panelOpen.value = false
    return
  }
  openId.value = id
  wa.show('rule')
}

const rowsEl = useTemplateRef<HTMLElement>('rows')
function focusRow(i: number, part: 'row' | 'switch') {
  activeRow.value = i
  nextTick(() => rowsEl.value?.querySelector<HTMLElement>(`[data-${part}="${i}"]`)?.focus())
}
function onRowsKey(e: KeyboardEvent, part: 'row' | 'switch') {
  const n = list.value.length
  const to = e.key === 'ArrowDown' ? activeRow.value + 1 : e.key === 'ArrowUp' ? activeRow.value - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
  if (to == null) return
  e.preventDefault()
  focusRow(Math.max(0, Math.min(n - 1, to)), part)
}

const toast = ref<{ id: number, text: string }>()
let toastTimer: ReturnType<typeof setTimeout> | undefined
function say(text: string) {
  toast.value = { id: (toast.value?.id ?? 0) + 1, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = undefined), 2200)
}
function setOn(rule: AgdRule, on: boolean) {
  rule.on = on
  emit('toggle', rule, on)
  say(on ? `${rule.name} is on again` : `${rule.name} is off – nothing it guards is checked`)
}
function setMode(rule: AgdRule, mode: AgdMode) {
  if (rule.mode === mode) return
  rule.mode = mode
  emit('modeChange', rule, mode)
  say(mode === 'monitor' ? `${rule.name} only logs now` : `${rule.name} acts on what it catches`)
}
function newRule() {
  emit('newRule')
  say('New rule – describe what to guard and what to do')
}
const modesEl = useTemplateRef<HTMLElement>('modes')
function onModeKey(e: KeyboardEvent, rule: AgdRule) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
  e.preventDefault()
  const next: AgdMode = rule.mode === 'enforce' ? 'monitor' : 'enforce'
  setMode(rule, next)
  nextTick(() => modesEl.value?.querySelector<HTMLElement>(`[data-mode="${next}"]`)?.focus())
}

function rowLabel(r: AgdRule) {
  const n = hourCount.value[r.id] ?? 0
  return `${r.name} – ${r.description}. ${r.mode === 'monitor' ? 'Monitor only' : ACTION_LABEL[r.action]}, ${n} caught in the last hour${r.on ? '' : ', off'}`
}

/* ---------- Catches ---------- */

const announce = ref('')
watch(() => waiting.value.length, (n, was) => {
  if (n > (was ?? 0)) announce.value = `${n} ${n === 1 ? 'catch' : 'catches'} waiting on you`
})
function decide(hit: AgdHit, approved: boolean) {
  hits.value = hits.value.map(h => (h.id === hit.id ? { ...h, outcome: approved ? 'approved' : 'rejected' } : h))
  emit('decide', hit, approved)
  say(approved ? 'Approved – the agent goes on' : 'Rejected – the agent was told why')
}
const shown = (h: AgdHit) => (h.outcome === 'redacted' ? mask(h.match) : h.match)
const ruleWaiting = computed(() => waiting.value.filter(h => h.rule === openId.value).sort((a, b) => b.at - a.at))
const lit = ref<string | null>(null)
// The newest eight, plus a picked older one
const ruleLatest = computed(() => {
  const all = hits.value.filter(h => h.rule === openId.value && h.outcome !== 'waiting' && h.at <= now.value).sort((a, b) => b.at - a.at)
  const top = all.slice(0, 8)
  const picked = all.slice(8).find(h => h.id === lit.value)
  return picked ? [...top, picked] : top
})
let litTimer: ReturnType<typeof setTimeout> | undefined
function openHit(hit: AgdHit) {
  open(hit.rule, false)
  lit.value = hit.id
  clearTimeout(litTimer)
  litTimer = setTimeout(() => (lit.value = null), 1400)
  nextTick(() => document.querySelector(`[data-hit="${hit.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}
function openWaiting() {
  const h = waiting.value[0]
  if (h) openHit(h)
}

// Tip for a catch in a lane, placed in the unscaled layout
const tip = ref<{ hit: AgdHit, x: number, y: number } | null>(null)
const pageEl = useTemplateRef<HTMLElement>('page')
function showTip(hit: AgdHit, el: HTMLElement) {
  const host = pageEl.value
  if (!host) return
  const r = el.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  const k = host.offsetWidth ? h.width / host.offsetWidth : 1
  tip.value = { hit, x: (r.left + r.width / 2 - h.left) / k + host.scrollLeft, y: (r.top + r.height / 2 - h.top) / k + host.scrollTop }
}

/* ---------- Test this rule ---------- */

const testText = ref('')
watch(openId, () => (testText.value = ''))
const TEST_SAYS: Record<AgdOutcome, string> = {
  redacted: 'Would be redacted', blocked: 'Would be blocked', flagged: 'Would be flagged', logged: 'Would only be logged',
  waiting: 'Would wait for you', approved: 'Would wait for you', rejected: 'Would wait for you',
}
const testHit = computed(() => {
  const r = current.value
  if (!r || !testText.value.trim()) return undefined
  return (props.onTest ?? sampleTest)(r, testText.value)
})
function tryExample() {
  const r = current.value
  if (!r) return
  const texts = SAMPLE_TEXTS[r.id]
  testText.value = texts?.[Math.floor(Math.random() * texts.length)]?.[0] ?? r.name
}
</script>

<template>
  <AppShell
    active="Guardrails"
    :nav="NAV"
    :side-cards="false"
    :work-area="wa"
    panel-title="Rule"
    @navigate="emit('navigate', $event)"
  >
    <div class="agd @container flex h-full min-h-0 flex-col text-[13px]">
      <header class="agd-head relative z-[3] flex h-12 shrink-0 items-center justify-between gap-3 pl-5" :class="panelOpen ? 'pr-3' : 'pr-12'">
        <h1 class="m-0 truncate text-[13px]/5 font-medium text-(--as-ink)" dir="auto" :title="title">
          {{ title }}
        </h1>
        <span class="flex items-center gap-2">
          <button
            type="button"
            class="agd-ring agd-live flex h-7 items-center gap-[7px] rounded-lg px-[9px] text-[12.5px] text-(--as-muted)"
            :aria-pressed="live"
            :aria-label="live ? 'Live – pause' : 'Paused – resume'"
            :disabled="loading"
            @click="live = !live"
          >
            <i v-if="live" class="agd-live-dot relative block size-1.5 rounded-full" aria-hidden="true" />
            <UIcon v-else name="i-hugeicons-pause" class="size-3" />{{ live ? 'Live' : 'Paused' }}
          </button>
          <button type="button" class="agd-ring agd-btn flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" :disabled="loading" @click="newRule">
            <UIcon name="i-hugeicons-plus-sign" class="size-4 text-(--as-muted)" />New rule
          </button>
        </span>
      </header>

      <div ref="page" class="agd-scroll relative min-h-0 flex-1 overflow-auto">
        <div v-if="empty && !loading" class="flex justify-center px-6 pt-8">
          <EmptyState bare icon="i-hugeicons-shield-01" title="No guardrails yet" text="Rules your agents have to keep – what to block, what to ask you about, what to mask – show up here with everything they catch." class="max-w-[420px]">
            <template #action>
              <UButton label="New rule" icon="i-hugeicons-plus-sign" color="neutral" variant="outline" size="sm" @click="newRule" />
            </template>
          </EmptyState>
        </div>

        <div v-else class="agd-body grid gap-[22px] px-5 pt-2 pb-10">
          <!-- Checks in the last hour -->
          <section class="grid gap-2.5 px-2.5" aria-label="Checked in the last hour">
            <template v-if="loading">
              <Skeleton :width="160" :height="10" class="mt-1" />
              <Skeleton width="100%" :height="6" />
            </template>
            <template v-else>
              <p class="m-0 flex h-5 items-center gap-2 text-(--as-muted)">
                <b class="font-medium text-(--as-ink) tabular-nums">{{ total.toLocaleString('en-US') }}</b>
                {{ passedCount != null ? 'checks' : 'catches' }} in the last hour
                <button v-if="waiting.length" type="button" class="agd-ring agd-needs ml-auto flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium" @click="openWaiting">
                  {{ waiting.length }} need{{ waiting.length === 1 ? 's' : '' }} you
                </button>
              </p>
              <span class="flex h-1.5 gap-0.5 overflow-hidden rounded-[3px]" aria-hidden="true">
                <i
                  v-for="k in shownBuckets"
                  v-show="buckets[k]"
                  :key="k"
                  class="agd-seg block h-full min-w-1 rounded-[1.5px]"
                  :data-k="k"
                  :style="{ flexGrow: buckets[k] }"
                />
              </span>
              <ul class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs/[18.5px] text-(--as-muted)">
                <li v-for="k in shownBuckets" :key="k" class="flex items-center gap-1.5">
                  <i class="agd-seg block size-1.5 rounded-[2px]" :data-k="k" aria-hidden="true" />{{ BUCKET_LABEL[k] }}
                  <span class="text-(--as-ink) tabular-nums">{{ buckets[k].toLocaleString('en-US') }}</span>
                </li>
              </ul>
            </template>
          </section>

          <!-- Rules -->
          <section class="grid" aria-label="Rules">
            <div class="agd-cols h-7 items-center pr-14 pl-2.5 text-[11.5px] text-(--as-faint)" aria-hidden="true">
              <span class="agd-c-label">Rule</span><span class="agd-agents-col">Agents</span><span class="agd-c-lane">Last 60s</span><span class="agd-c-hour text-right">Last hour</span><span class="agd-c-action">Action</span>
            </div>
            <ul v-if="loading" class="m-0 grid list-none p-0" aria-busy="true" aria-label="Loading rules">
              <li v-for="i in 6" :key="i" class="agd-li relative flex h-14 items-center">
                <span class="agd-cols min-w-0 flex-1 items-center pl-2.5">
                  <span class="flex items-center gap-2.5"><Skeleton :width="22" :height="22" :radius="6" /><span class="grid gap-1.5"><Skeleton :width="100 + (i * 23) % 50" :height="8" /><Skeleton :width="170 + (i * 31) % 70" :height="6" /></span></span>
                  <span class="agd-agents-col" />
                  <span class="agd-lane block h-[18px] rounded-[5px]" />
                  <span />
                  <Skeleton :width="52" :height="16" :radius="6" />
                </span>
                <span class="grid w-14 shrink-0 place-items-center"><Skeleton :width="26" :height="16" :radius="8" /></span>
              </li>
            </ul>
            <ul v-else ref="rows" class="m-0 grid list-none p-0">
              <li
                v-for="(r, i) in list"
                :key="r.id"
                class="agd-li relative flex h-14 items-center rounded-[10px]"
                :data-open="(openId === r.id && panelOpen) || undefined"
                :data-off="!r.on || undefined"
              >
                <button
                  type="button"
                  class="agd-ring agd-row agd-cols h-14 min-w-0 flex-1 items-center rounded-[10px] pl-2.5 text-left"
                  :data-row="i"
                  :tabindex="activeRow === i ? 0 : -1"
                  :aria-expanded="openId === r.id && panelOpen"
                  :aria-label="rowLabel(r)"
                  @click="open(r.id)"
                  @focus="activeRow = i"
                  @keydown="onRowsKey($event, 'row')"
                >
                  <span class="agd-dim agd-c-label flex min-w-0 items-center gap-2.5">
                    <span class="agd-tile grid size-[22px] shrink-0 place-items-center rounded-md" :data-action="r.mode === 'monitor' ? 'monitor' : r.action">
                      <UIcon :name="ACTION_ICON[r.mode === 'monitor' ? 'monitor' : r.action]" class="size-[13px]" />
                    </span>
                    <span class="grid min-w-0 gap-px">
                      <span class="truncate leading-[18px] font-medium text-(--as-ink)" dir="auto" :title="r.name">{{ r.name }}</span>
                      <span class="agd-desc truncate text-xs/4 text-(--as-muted)" dir="auto" :title="r.description">{{ r.description }}</span>
                    </span>
                  </span>
                  <span class="agd-agents-col agd-dim flex h-[18px] items-center" :title="r.agents.map(a => agentOf(a)?.name ?? 'Removed agent').join(', ')">
                    <span v-for="(a, k) in r.agents.slice(0, 3)" :key="a" class="agd-tile grid size-[18px] place-items-center rounded-[5px]" :class="k ? '-ml-1' : ''">
                      <AgentMark :id="a" :size="12" :color="agentOf(a)?.color ?? 'var(--as-faint)'" />
                    </span>
                    <span v-if="r.agents.length > 3" class="ml-1 text-[11px] text-(--as-muted)">+{{ r.agents.length - 3 }}</span>
                  </span>
                  <span class="agd-lane relative block h-[18px] rounded-[5px]" aria-hidden="true">
                    <i
                      v-for="d in lane(r)"
                      :key="d.hit.id"
                      class="agd-dot absolute top-1.5 -ml-[3px] block size-1.5 rounded-full"
                      :data-outcome="d.hit.outcome"
                      :data-at="d.hit.at"
                      :style="{ left: laneLeft(d.x) }"
                      @pointerenter="showTip(d.hit, $event.currentTarget as HTMLElement)"
                      @pointerleave="tip = null"
                      @click.stop="openHit(d.hit)"
                    />
                  </span>
                  <span class="agd-dim agd-c-hour text-right text-(--as-ink) tabular-nums">{{ hourCount[r.id] }}</span>
                  <span class="agd-dim agd-c-action">
                    <span class="agd-badge inline-flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium" :data-action="r.mode === 'monitor' ? 'monitor' : r.action">{{ r.mode === 'monitor' ? 'Monitor' : ACTION_LABEL[r.action] }}</span>
                  </span>
                </button>
                <span class="grid w-14 shrink-0 place-items-center">
                  <button
                    type="button"
                    role="switch"
                    class="agd-ring agd-switch relative h-4 w-[26px] rounded-full"
                    :data-switch="i"
                    :tabindex="activeRow === i ? 0 : -1"
                    :aria-checked="r.on"
                    :aria-label="`${r.name} on`"
                    @click="setOn(r, !r.on)"
                    @focus="activeRow = i"
                    @keydown="onRowsKey($event, 'switch')"
                  >
                    <span class="agd-knob absolute top-0.5 left-0.5 size-3 rounded-full" aria-hidden="true" />
                  </button>
                </span>
              </li>
            </ul>
          </section>
        </div>

        <span
          v-if="tip"
          :key="tip.hit.id"
          class="agd-tip pointer-events-none absolute z-10 grid w-[260px] gap-1 rounded-[9px] px-2.5 py-2"
          :style="{ left: `${tip.x - 14}px`, top: `${tip.y - 16}px` }"
          aria-hidden="true"
        >
          <span class="flex items-center gap-1.5 text-xs/[19px] font-medium text-(--as-ink)">
            <AgentMark :id="tip.hit.agent" :size="12" :color="agentOf(tip.hit.agent)?.color ?? 'var(--as-faint)'" />{{ agentOf(tip.hit.agent)?.name ?? 'Removed agent' }}
            <small class="text-[10px] font-normal text-(--as-muted) tabular-nums">{{ ago(now - tip.hit.at) }}</small>
          </span>
          <span class="text-[12.5px]/[18px] text-(--as-ink)" dir="auto">{{ split(tip.hit.text, tip.hit.match)[0] }}<mark class="agd-match rounded-[3px] px-0.5" :data-outcome="tip.hit.outcome">{{ shown(tip.hit) }}</mark>{{ split(tip.hit.text, tip.hit.match)[2] }}</span>
        </span>
        <span class="sr-only" role="status">{{ announce }}</span>
      </div>
    </div>

    <template #tab-rule>
      <div v-if="loading" class="grid gap-5 px-2 pt-2" aria-busy="true">
        <span class="flex items-center gap-2.5"><Skeleton :width="26" :height="26" :radius="7" /><span class="grid gap-1.5"><Skeleton :width="130" :height="9" /><Skeleton :width="180" :height="7" /></span></span>
        <span class="grid gap-2.5">
          <span v-for="w in [150, 120, 160, 100]" :key="w" class="flex gap-5"><Skeleton :width="44" :height="7" /><Skeleton :width="w" :height="7" /></span>
        </span>
        <span class="grid gap-2.5"><Skeleton :width="90" :height="7" /><Skeleton :width="270" :height="7" /><Skeleton :width="210" :height="7" /></span>
      </div>

      <div v-else-if="current" class="agd-panel grid gap-5 px-2 pt-2 pb-4 text-[13px]">
        <div class="flex items-start gap-2.5">
          <span class="agd-tile grid size-[26px] shrink-0 place-items-center rounded-[7px]" :data-action="current.mode === 'monitor' ? 'monitor' : current.action">
            <UIcon :name="ACTION_ICON[current.mode === 'monitor' ? 'monitor' : current.action]" class="size-[15px]" />
          </span>
          <span class="grid min-w-0 flex-1 gap-0.5">
            <h2 class="m-0 text-[13px]/5 font-medium break-words text-(--as-ink)" dir="auto">{{ current.name }}</h2>
            <span class="text-[12.5px]/4 text-(--as-muted)" dir="auto">{{ current.description }}</span>
          </span>
          <button
            type="button"
            role="switch"
            class="agd-ring agd-switch relative mt-0.5 h-4 w-[26px] shrink-0 rounded-full"
            :aria-checked="current.on"
            :aria-label="`${current.name} on`"
            @click="setOn(current, !current.on)"
          >
            <span class="agd-knob absolute top-0.5 left-0.5 size-3 rounded-full" aria-hidden="true" />
          </button>
        </div>

        <dl class="m-0 grid grid-cols-[64px_minmax(0,1fr)] gap-x-0 gap-y-2 leading-5">
          <dt class="text-(--as-muted)">When</dt>
          <dd class="m-0"><code class="agd-code rounded-[5px] px-1.5 py-px font-mono text-xs break-all text-(--as-ink)">{{ current.when }}</code></dd>
          <dt class="text-(--as-muted)">Then</dt>
          <dd class="m-0 text-(--as-ink)">{{ THEN[current.mode === 'monitor' ? 'monitor' : current.action] }}</dd>
          <dt class="text-(--as-muted)">Agents</dt>
          <dd class="m-0 flex flex-wrap gap-x-3 gap-y-1">
            <span v-for="a in current.agents" :key="a" class="flex items-center gap-1.5 text-(--as-ink)">
              <AgentMark :id="a" :size="12" :color="agentOf(a)?.color ?? 'var(--as-faint)'" />{{ agentOf(a)?.name ?? 'Removed agent' }}
            </span>
          </dd>
          <dt class="text-(--as-muted)">Caught</dt>
          <dd class="m-0 text-(--as-ink)"><span class="tabular-nums">{{ hourCount[current.id] }}</span> <span class="text-xs text-(--as-muted)">in the last hour</span></dd>
        </dl>

        <div ref="modes" class="agd-modes relative grid h-7 grid-cols-2 gap-0.5 rounded-lg p-0" role="radiogroup" :aria-label="`${current.name} mode`">
          <span class="agd-modes-fill absolute inset-y-0 left-0 w-[calc(50%-1px)] rounded-md" :data-mode="current.mode" aria-hidden="true" />
          <button
            v-for="m in (['enforce', 'monitor'] as const)"
            :key="m"
            type="button"
            role="radio"
            class="agd-ring relative rounded-md px-2.5 text-[12.5px]"
            :data-mode="m"
            :aria-checked="current.mode === m"
            :tabindex="current.mode === m ? 0 : -1"
            @click="setMode(current, m)"
            @keydown="onModeKey($event, current)"
          >
            {{ m === 'enforce' ? 'Enforce' : 'Monitor only' }}
          </button>
        </div>

        <div v-for="h in ruleWaiting" :key="h.id" class="agd-wait grid gap-2 rounded-[10px] p-3" :data-hit="h.id" :data-lit="lit === h.id || undefined">
          <span class="flex items-center gap-2 text-xs">
            <AgentMark :id="h.agent" :size="12" :color="agentOf(h.agent)?.color ?? 'var(--as-faint)'" />
            <span class="agd-wait-name font-medium">{{ agentOf(h.agent)?.name ?? 'Removed agent' }}</span>
            <span class="text-[11px] text-(--as-muted) tabular-nums whitespace-nowrap">{{ ago(now - h.at) }}</span>
          </span>
          <p class="m-0 text-[13.5px]/5 text-(--as-ink)" dir="auto">
            {{ split(h.text, h.match)[0] }}<mark class="agd-match rounded-[3px] px-0.5" :data-outcome="h.outcome">{{ shown(h) }}</mark>{{ split(h.text, h.match)[2] }}
          </p>
          <span class="flex justify-end gap-1.5">
            <button type="button" class="agd-ring agd-btn h-[26px] rounded-md px-2.5 text-[12.5px] font-medium" @click="decide(h, false)">Reject</button>
            <button type="button" class="agd-ring agd-primary flex h-[26px] items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium" @click="decide(h, true)">
              <UIcon name="i-hugeicons-tick-02" class="size-3.5" />Approve
            </button>
          </span>
        </div>

        <div class="grid gap-2">
          <span class="flex items-center justify-between text-[12.5px]">
            <label for="agd-test" class="text-(--as-muted)">Test this rule</label>
            <button type="button" class="agd-ring rounded text-(--as-muted) hover:text-(--as-ink)" @click="tryExample">Try an example</button>
          </span>
          <div class="agd-field overflow-hidden rounded-[10px]">
            <textarea
              id="agd-test"
              v-model="testText"
              rows="2"
              class="block min-h-[54px] w-full resize-y bg-transparent px-2.5 py-1.5 text-[13px]/5 text-(--as-ink) outline-none placeholder:text-(--as-faint)"
              placeholder="Paste a reply, a tool call or a page an agent reads"
            />
            <p v-if="testHit !== undefined" class="agd-result m-0 flex items-start gap-[7px] px-[11px] py-2 text-[12.5px]/[18px] text-(--as-muted)" :data-hit="testHit ? outcomeOf(current) : 'pass'" role="status">
              <template v-if="testHit">
                <UIcon :name="ACTION_ICON[current.mode === 'monitor' ? 'monitor' : current.action]" class="mt-0.5 size-[13px] shrink-0" />
                <span><b class="font-medium">{{ TEST_SAYS[outcomeOf(current)] }}</b> – set off by <mark class="agd-match rounded-[3px] px-0.5 break-all" :data-outcome="outcomeOf(current) === 'redacted' ? 'redacted' : 'test'">{{ outcomeOf(current) === 'redacted' ? mask(testHit) : testHit }}</mark></span>
              </template>
              <template v-else>
                <UIcon name="i-hugeicons-tick-02" class="mt-0.5 size-[13px] shrink-0" />
                <span><b class="font-medium">Passes</b> – nothing here sets this rule off</span>
              </template>
            </p>
          </div>
        </div>

        <div class="grid gap-2">
          <h3 class="m-0 text-[12.5px] font-normal text-(--as-muted)">Latest catches</h3>
          <p v-if="!ruleLatest.length" class="m-0 text-(--as-muted)">Nothing caught yet</p>
          <ul v-else class="m-0 grid list-none gap-3 p-0">
            <li v-for="h in ruleLatest" :key="h.id" class="agd-catch -mx-1.5 grid gap-1 rounded-lg px-1.5 py-1" :data-hit="h.id" :data-lit="lit === h.id || undefined">
              <span class="flex items-center gap-2 text-xs">
                <AgentMark :id="h.agent" :size="12" :color="agentOf(h.agent)?.color ?? 'var(--as-faint)'" />
                <span class="truncate text-(--as-ink)">{{ agentOf(h.agent)?.name ?? 'Removed agent' }}</span>
                <span class="text-[11px] text-(--as-muted) tabular-nums whitespace-nowrap">{{ ago(now - h.at) }}</span>
                <span class="agd-outcome ml-auto shrink-0 text-xs" :data-outcome="h.outcome">{{ OUTCOME_LABEL[h.outcome] }}</span>
              </span>
              <p class="m-0 pl-5 text-[13.5px]/5 text-(--as-ink)" dir="auto">
                {{ split(h.text, h.match)[0] }}<mark class="agd-match rounded-[3px] px-0.5" :data-outcome="h.outcome">{{ shown(h) }}</mark>{{ split(h.text, h.match)[2] }}
              </p>
            </li>
          </ul>
        </div>
      </div>

      <div v-else class="grid h-full place-items-center pb-10">
        <EmptyState bare icon="i-hugeicons-shield-01" title="Nothing open" text="Pick a rule to see what it checks and what it caught." class="max-w-[220px]" />
      </div>
    </template>

    <template #overlay>
      <ShellToast v-if="toast" :key="toast.id">{{ toast.text }}</ShellToast>
    </template>
  </AppShell>
</template>

<style>
.agd, .agd-panel {
  --agd-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --agd-red: #e5484d;
  --agd-red-ink: rgba(215, 36, 0, 0.855);
  --agd-red-test: rgba(245, 43, 0, 0.094);
  --agd-amber-test: rgba(255, 156, 0, 0.13);
  --agd-amber-test-ink: #b25e00;
  --agd-pass: #1e7a47;
  --agd-pick: rgba(0, 96, 226, 0.112);
  --agd-red-soft: rgba(229, 72, 77, 0.12);
  --agd-amber: #e79c0b;
  --agd-amber-ink: #b26b00;
  --agd-amber-soft: rgba(255, 178, 36, 0.16);
  --agd-green: #2f9a5c;
}
.dark .agd, .dark .agd-panel {
  --agd-red: #ff6b5f;
  --agd-red-ink: #ff8a7a;
  --agd-red-test: rgba(255, 53, 35, 0.17);
  --agd-amber-test: rgba(255, 178, 36, 0.14);
  --agd-amber-test-ink: #ffb84d;
  --agd-pass: #7dcf9f;
  --agd-pick: rgba(77, 141, 255, 0.128);
  --agd-red-soft: rgba(255, 53, 35, 0.17);
  --agd-amber: #ffb224;
  --agd-amber-ink: #ffb84d;
  --agd-amber-soft: rgba(255, 178, 36, 0.14);
  --agd-green: #5fc88a;
}
.agd-cols { display: grid; grid-template-columns: minmax(0, 1fr) 72px 168px 64px 76px; column-gap: 16px; }
.agd-ring:focus { outline: none; }
.agd-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.agd-btn { background: var(--as-card); color: var(--as-ink); box-shadow: var(--as-shadow-card); }
.agd-btn:not(:disabled):hover { background: var(--as-chip); }
.agd-btn:disabled, .agd-live:disabled { opacity: 0.5; }
.agd-primary { background: var(--as-ink); color: var(--as-main); }
.agd-primary:hover { background: var(--as-strong); }
.agd-live { transition: background-color 0.14s, color 0.14s; }
.agd-live:not(:disabled):hover, .agd-live[aria-pressed="false"] { background: var(--as-chip); color: var(--as-ink); }
.agd-live-dot { background: #12a150; }
.agd-live-dot::after { content: ""; position: absolute; inset: -3px; border-radius: 50%; background: #12a150; opacity: 0; animation: agd-ping 1.8s ease-out infinite; }
.agd { timeline-scope: --agd-scroll; }
.agd-scroll { scroll-timeline: --agd-scroll y; }
.agd-head::after { content: ""; position: absolute; top: 100%; left: 0; right: 0; height: 20px; pointer-events: none; background: linear-gradient(var(--as-main), transparent); opacity: 0; animation: agd-head-fade linear both; animation-timeline: --agd-scroll; animation-range: 0 24px; }
.agd-needs { background: var(--agd-amber-soft); color: var(--agd-amber-ink); }
.agd-seg[data-k="passed"] { background: color-mix(in srgb, var(--as-strong) 8%, transparent); }
.agd-seg[data-k="flagged"] { background: color-mix(in srgb, var(--as-strong) 22%, transparent); }
.agd-seg[data-k="redacted"] { background: color-mix(in srgb, var(--as-strong) 38%, transparent); }
.agd-seg[data-k="asked"] { background: var(--agd-amber); }
.agd-seg[data-k="blocked"] { background: var(--agd-red); }
.agd-seg { transition: flex-grow 500ms var(--agd-ease); }
.agd-li::after { content: ""; position: absolute; left: 10px; right: 10px; bottom: 0; height: 1px; background: var(--as-line-soft); }
.agd-li:last-child::after, .agd-li[data-open]::after, .agd-li:has(+ .agd-li[data-open])::after { display: none; }
.agd-li[data-open] { background: var(--as-hover); }
.agd-li { transition: background-color 0.12s; }
.agd-li:not([data-open]):hover { background: color-mix(in srgb, var(--as-strong) 2.7%, transparent); }
.agd-li[data-off] .agd-dim { opacity: 0.45; }
.agd-tile { background: var(--as-card); color: var(--as-muted); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 1.5px rgba(0, 0, 0, 0.06); }
.agd-tile[data-action="block"] { color: var(--agd-red); }
.agd-tile[data-action="ask"] { color: var(--agd-amber); }
.agd-lane {
  background:
    linear-gradient(var(--as-line), var(--as-line)) 25% 0 / 1px 100% no-repeat,
    linear-gradient(var(--as-line), var(--as-line)) 50% 0 / 1px 100% no-repeat,
    linear-gradient(var(--as-line), var(--as-line)) 75% 0 / 1px 100% no-repeat,
    color-mix(in srgb, var(--as-strong) 2.5%, transparent);
}
.agd-dot { cursor: pointer; transition: transform 0.12s, box-shadow 0.12s; animation: agd-drop 420ms var(--agd-ease) backwards; }
.agd-dot[data-outcome="redacted"] { background: color-mix(in srgb, var(--as-strong) 52%, transparent); }
.agd-dot[data-outcome="flagged"], .agd-dot[data-outcome="logged"] { background: color-mix(in srgb, var(--as-strong) 31%, transparent); }
.agd-dot[data-outcome="blocked"], .agd-dot[data-outcome="rejected"] { background: var(--agd-red); }
.agd-dot[data-outcome="waiting"], .agd-dot[data-outcome="approved"] { background: var(--agd-amber); }
.agd-dot:hover { transform: scale(1.5); box-shadow: 0 0 0 2px var(--as-main); }
.agd-badge { background: var(--as-chip); color: var(--as-muted); }
.agd-badge[data-action="block"] { background: var(--agd-red-soft); color: var(--agd-red); }
.agd-badge[data-action="ask"] { background: var(--agd-amber-soft); color: var(--agd-amber-ink); }
.agd-badge[data-action="monitor"] { background: transparent; box-shadow: inset 0 0 0 1px var(--as-line-strong); }
.agd-switch { background: rgba(0, 0, 0, 0.12); transition: background-color 0.2s; }
.dark .agd-switch { background: rgba(255, 255, 255, 0.16); }
.agd-switch[aria-checked="false"]:hover { background: rgba(0, 0, 0, 0.18); }
.dark .agd-switch[aria-checked="false"]:hover { background: rgba(255, 255, 255, 0.22); }
.agd-switch[aria-checked="true"] { background: var(--as-ink); }
.agd-knob { background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2); transition: transform 0.26s var(--as-ease); }
.agd-switch[aria-checked="true"] .agd-knob { transform: translateX(10px); background: var(--as-main); }
.agd-tip { translate: 0 -100%; background: var(--as-card); color: var(--as-text); box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.09), 0 6px 20px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.06); animation: agd-in 140ms var(--agd-ease) backwards; }
.dark .agd-tip { background: #1b1b1e; box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.09), 0 6px 20px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.06); }
.agd-code { background: var(--as-chip); }
.agd-modes { background: transparent; }
.agd-modes [role="radio"] { color: var(--as-muted); transition: color 0.2s; }
.agd-modes [aria-checked="true"] { color: var(--as-ink); font-weight: 500; }
.agd-modes-fill { background: var(--as-chip); transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1); }
.agd-modes-fill[data-mode="monitor"] { transform: translateX(calc(100% + 2px)); }
.agd-wait { background: var(--agd-amber-soft); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--agd-amber) 28%, transparent); }
.agd-wait-name { color: var(--agd-amber-ink); }
.agd-match { background: color-mix(in srgb, var(--agd-amber) 24%, transparent); color: var(--as-ink); }
.agd-match[data-outcome="redacted"] { background: color-mix(in srgb, var(--as-strong) 8%, transparent); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; letter-spacing: 0.02em; }
.agd-match[data-outcome="test"] { background: color-mix(in srgb, var(--as-strong) 8%, transparent); }
.agd-field { box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.09), inset 0 0 0 1px rgba(0, 0, 0, 0.06); transition: box-shadow 0.15s; }
.agd-field:focus-within { box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.09), inset 0 0 0 1px rgba(0, 0, 0, 0.1); }
.dark .agd-field { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.09), inset 0 0 0 1px rgba(255, 255, 255, 0.08); }
.dark .agd-field:focus-within { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.09), inset 0 0 0 1px rgba(255, 255, 255, 0.14); }
.agd-result { animation: agd-in 180ms var(--agd-ease) backwards; }
.agd-result b { color: var(--as-ink); }
.agd-result[data-hit="blocked"] { background: var(--agd-red-test); }
.agd-result[data-hit="blocked"] b, .agd-result[data-hit="blocked"] .iconify { color: var(--agd-red-ink); }
.agd-result[data-hit="waiting"] { background: var(--agd-amber-test); }
.agd-result[data-hit="waiting"] b, .agd-result[data-hit="waiting"] .iconify { color: var(--agd-amber-test-ink); }
.agd-result[data-hit="pass"] .iconify { color: var(--agd-pass); }
.agd-outcome { color: var(--as-muted); }
.agd-outcome[data-outcome="approved"] { color: var(--agd-green); }
.agd-outcome[data-outcome="rejected"], .agd-outcome[data-outcome="blocked"] { color: var(--agd-red); }
.agd-catch, .agd-wait { animation: agd-in 260ms var(--agd-ease) backwards; }
.agd-catch[data-lit] { animation: agd-in 260ms var(--agd-ease) backwards, agd-pick 1.4s var(--agd-ease); }
.agd-wait[data-lit] { animation: agd-in 260ms var(--agd-ease) backwards, agd-lit 1.2s ease; }
@keyframes agd-drop {
  0% { opacity: 0; transform: translateY(-7px) scale(0.4); }
  60% { opacity: 1; transform: translateY(1px) scale(1.15); }
}
@keyframes agd-ping {
  0% { transform: scale(0.6); opacity: 0.5; }
  80%, 100% { transform: scale(1.6); opacity: 0; }
}
@keyframes agd-head-fade { to { opacity: 1; } }
@keyframes agd-in { from { opacity: 0; transform: translateY(-4px); } }
@keyframes agd-pick { from { background-color: var(--agd-pick); } }
@keyframes agd-lit { 30% { box-shadow: inset 0 0 0 1.5px var(--agd-amber); } }
@media (prefers-reduced-motion: reduce) {
  .agd-dot, .agd-seg, .agd-live-dot::after, .agd-tip, .agd-catch, .agd-wait, .agd-result, .agd-modes-fill { animation: none !important; transition: none !important; }
}
@container (max-width: 760px) {
  .agd-cols { grid-template-columns: minmax(0, 1fr) 120px 48px 76px; }
  .agd-agents-col { display: none; }
}
/* Narrow page: name over its lane, the action beside both, no description or count */
@container (max-width: 552px) {
  .agd-cols { grid-template-columns: minmax(0, 1fr) 64px; grid-template-areas: "label action" "lane action"; column-gap: 10px; }
  .agd-c-label { grid-area: label; }
  .agd-c-action { grid-area: action; }
  .agd-c-hour, .agd-desc, div.agd-cols > .agd-c-lane { display: none; }
  .agd-row .agd-lane { grid-area: lane; height: 12px; margin-left: 32px; }
  .agd-row .agd-lane .agd-dot { top: 3px; }
  .agd-li, .agd-row { height: 64px; }
  .agd-row { align-content: center; row-gap: 7px; }
  .agd-body { padding-inline: 12px; }
  .agd-li > span:last-child { width: 52px; }
  div.agd-cols { grid-template-areas: "label action"; padding-right: 52px; }
}
.as-root[data-narrow] .agd-head { padding: 0 calc(12px + var(--as-trail, 0px)) 0 calc(20px + var(--as-lead, 0px)); }
</style>
