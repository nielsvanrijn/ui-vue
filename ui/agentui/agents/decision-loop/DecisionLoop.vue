<script lang="ts">
export interface LoopField { label: string, value: string }
export interface LoopEvent {
  id: string
  title: string
  text?: string
  /** Where it came from; the logo slot gets its name */
  source?: { name: string, logo?: string }
  fields?: LoopField[]
  decision: { choice: string, scores: Record<string, number> }
  /** Set once known – the model's hit rate counts these */
  outcome?: 'right' | 'wrong'
}
export interface LoopAction {
  id: string
  label: string
  via?: string
  /** Iconify name – or use the logo slot */
  logo?: string
  count?: number
}
export interface LoopRule {
  id: string
  /** How the rule reads, e.g. "amount <= 50" */
  code: string
  why?: string
  test: (event: LoopEvent) => boolean
}
export interface LoopModel {
  id: string
  name: string
  subtitle?: string
  details?: { label: string, value: string, icon?: string }[]
}
export interface LoopReview { label: string, via?: string, count?: number }

type RuleState = 'idle' | 'holds' | 'fails' | 'skipped'
type Stage = 'input' | 'model' | 'rules' | 'route' | 'done'
type Mark = 'idle' | 'think' | 'dim'

const OPS: Record<string, string> = { '<=': '≤', '>=': '≥', '!=': '≠', '==': '=', '<': '<', '>': '>' }

export function formatCount(n: number) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`
  if (n >= 1e4) return `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '')}K`
  return n.toLocaleString('en-US')
}

function parseCode(code: string) {
  const m = code.match(/^\s*([\w.$]+)\s*(<=|>=|==|!=|<|>)\s*(.+?)\s*$/)
  return m ? { name: m[1]!, op: OPS[m[2]!]!, value: m[3]! } : null
}

const fix = (n: number) => n.toFixed(2)
// Light length in px and travel time in ms per connector
const SEG = 40
const SPEED: Record<string, number> = { in: 320, mr: 250, learn: 1000 }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  events: LoopEvent[]
  actions: LoopAction[]
  rules?: LoopRule[]
  model: LoopModel
  review?: LoopReview
  /** How sure the model must be to act alone, 0.5–0.95 – for v-model:threshold */
  threshold?: number
  defaultThreshold?: number
  /** Takes the next event by itself; reduced motion keeps it still */
  autoPlay?: boolean
}>(), {
  rules: () => [],
  review: () => ({ label: 'Human review' }),
  threshold: undefined,
  defaultThreshold: 0.85,
  autoPlay: true,
})

const emit = defineEmits<{
  'update:threshold': [t: number]
  'route': [event: LoopEvent, to: string]
}>()
defineSlots<{ logo?: (p: { id: string, kind: 'action' | 'source' | 'review' }) => unknown }>()

const thresholdState = ref(props.defaultThreshold)
const t = computed(() => props.threshold ?? thresholdState.value)
function setThreshold(next: number) {
  const v = Math.round(Math.min(0.95, Math.max(0.5, next)) * 100) / 100
  if (props.threshold === undefined) thresholdState.value = v
  emit('update:threshold', v)
}

// Run state
const idx = ref(0)
// The input card swaps a moment after the model takes the next event
const inIdx = ref(0)
const stage = ref<Stage>('done')
const ruleStates = ref<RuleState[]>([])
const routed = ref<string | null>(null)
const counts = ref<Record<string, number>>({})
const bumped = ref<string | null>(null)
const seen = ref<number[]>([])
const playing = ref(false)
const announce = ref('')
const markState = ref<Mark>('idle')
const glow = ref<Record<string, number>>({})
const lights = ref<Record<string, number>>({})
const hot = ref<Record<string, boolean>>({})

const event = computed(() => props.events[idx.value] ?? null)
const shown = computed(() => props.events[inIdx.value] ?? null)
const decided = computed(() => stage.value !== 'input')
const choiceAction = computed(() => props.actions.find(a => a.id === event.value?.decision.choice))
const choiceScore = computed(() => event.value?.decision.scores[event.value.decision.choice] ?? 0)
const bars = computed(() => {
  const s = event.value?.decision.scores ?? {}
  return Object.entries(s).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ id, v, action: props.actions.find(a => a.id === id) }))
})
const hitRate = computed(() => {
  const known = seen.value.map(i => props.events[i]).filter(e => e?.outcome)
  if (!known.length) return null
  return Math.round(known.filter(e => e!.outcome === 'right').length / known.length * 100)
})
const countOf = (id: string) => counts.value[id] ?? (id === 'review' ? props.review.count : props.actions.find(a => a.id === id)?.count) ?? 0

// The checks in order: the threshold, then every rule
function evaluate(e: LoopEvent) {
  const checks = [() => (e.decision.scores[e.decision.choice] ?? 0) >= t.value, ...props.rules.map(r => () => r.test(e))]
  const states: RuleState[] = []
  let failed = false
  for (const c of checks) {
    if (failed) states.push('skipped')
    else if (c()) states.push('holds')
    else {
      states.push('fails')
      failed = true
    }
  }
  return { states, to: failed ? 'review' : e.decision.choice }
}

let timers: ReturnType<typeof setTimeout>[] = []
const clear = () => {
  timers.forEach(clearTimeout)
  timers = []
}
const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
const bump = (map: typeof glow, k: string) => (map.value = { ...map.value, [k]: (map.value[k] ?? 0) + 1 })
const heat = (keys: string[], on: boolean) => (hot.value = { ...hot.value, ...Object.fromEntries(keys.map(k => [k, on])) })
// A light runs along the path; the path and its ports stay lit for `hold` ms
function light(k: string, hold: number) {
  bump(lights, k)
  heat([k, `${k}:0`], true)
  at(SPEED[k] ?? 300, () => heat([`${k}:1`], true))
  at(hold, () => heat([k, `${k}:0`, `${k}:1`], false))
}

function run(first = false) {
  clear()
  const e = event.value
  if (!e) return
  const { states, to } = evaluate(e)
  stage.value = 'input'
  routed.value = null
  bumped.value = null
  markState.value = 'idle'
  ruleStates.value = states.map(() => 'idle')
  const warm = Object.keys(hot.value).filter(k => hot.value[k] && !k.startsWith('in'))
  at(200, () => heat(warm, false))
  light('in', 900)
  at(first ? 0 : 300, () => (inIdx.value = idx.value))
  at(350, () => bump(glow, 'input'))
  at(900, () => {
    stage.value = 'model'
    markState.value = 'think'
  })
  at(1200, () => bump(glow, 'model'))
  at(1400, () => (markState.value = 'dim'))
  at(2000, () => {
    markState.value = 'idle'
    light('mr', 600)
  })
  at(2600, () => {
    stage.value = 'rules'
    bump(glow, 'rules')
  })
  // Checks run one by one; a failing check sends the rest and the event on at once
  const fail = states.indexOf('fails')
  const checked = fail === -1 ? states.length : fail + 1
  for (let i = 0; i < checked; i++) at(2900 + i * 400, () => (ruleStates.value = ruleStates.value.map((x, j) => (j === i ? states[i]! : x))))
  const routeAt = 2900 + (checked - 1) * 400 + (fail === -1 ? 200 : 300)
  at(routeAt, () => {
    ruleStates.value = states
    stage.value = 'route'
    routed.value = to
    light(`r-${to}`, 1200)
  })
  at(routeAt + 100, () => {
    bump(glow, `a-${to}`)
    bumped.value = to
  })
  at(routeAt + 1200, () => {
    finish(e, to)
    light('learn', 1100)
  })
  at(routeAt + 2100, () => {
    stage.value = 'done'
    if (!seen.value.includes(idx.value)) seen.value = [...seen.value, idx.value]
  })
  at(routeAt + 2300, () => {
    if (playing.value) next()
  })
}

function finish(e: LoopEvent, to: string) {
  counts.value = { ...counts.value, [to]: countOf(to) + 1 }
  const target = to === 'review' ? props.review.label : (props.actions.find(a => a.id === to)?.label ?? to)
  announce.value = `${e.title}: ${choiceAction.value?.label ?? e.decision.choice} at ${fix(choiceScore.value)} → ${target}`
  emit('route', e, to)
}

function showDecided(i: number) {
  clear()
  idx.value = (i + props.events.length) % props.events.length
  inIdx.value = idx.value
  const e = event.value
  if (!e) return
  const { states, to } = evaluate(e)
  ruleStates.value = states
  routed.value = to
  bumped.value = null
  markState.value = 'idle'
  stage.value = 'done'
}
function next() {
  idx.value = (idx.value + 1) % props.events.length
  run()
}

const reduced = ref(false)
function togglePlay() {
  playing.value = !playing.value
  if (playing.value) next()
  else clear()
}
// A new threshold re-checks the event on screen
watch(t, () => {
  if (!playing.value && event.value) showDecided(idx.value)
})

// Info cards
const info = ref<string | null>(null)
const root = ref<HTMLElement>()
function toggleInfo(k: string) {
  info.value = info.value === k ? null : k
}
function onDocDown(e: PointerEvent) {
  if (info.value && !(e.target as HTMLElement).closest?.('[data-dl-info]')) info.value = null
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && info.value) {
    const k = info.value
    info.value = null
    nextTick(() => root.value?.querySelector<HTMLElement>(`[data-dl-open="${k}"]`)?.focus())
  }
}

// Connectors, measured from the cards
const box = ref<HTMLElement>()
const paths = ref<Record<string, { d: string, len: number, ends: { x: number, y: number }[] }>>({})
const size = ref({ w: 0, h: 0 })
const stacked = ref(false)
const learnAt = ref({ x: 0, y: 0 })
let ro: ResizeObserver | undefined

function q(sx: number, sy: number, ex: number, ey: number) {
  // Right, then vertical, then right – rounded corners
  const mx = (sx + ex) / 2
  const dy = ey - sy
  if (Math.abs(dy) < 6) return { d: `M${sx} ${sy}H${mx}V${ey}H${ex}`, len: ex - sx + Math.abs(dy) }
  const r = Math.min(8, Math.abs(dy) / 2, (ex - sx) / 2)
  const s = Math.sign(dy)
  return {
    d: `M${sx} ${sy}H${mx - r}Q${mx} ${sy} ${mx} ${sy + s * r}V${ey - s * r}Q${mx} ${ey} ${mx + r} ${ey}H${ex}`,
    len: ex - sx + Math.abs(dy) - r * 0.86,
  }
}
function measure() {
  const b = box.value
  if (!b) return
  const o = b.getBoundingClientRect()
  stacked.value = o.width < 700
  size.value = { w: o.width, h: o.height }
  const r = (k: string) => {
    const el = b.querySelector<HTMLElement>(`[data-dl="${k}"]`)
    if (!el) return null
    const x = el.getBoundingClientRect()
    return { l: x.left - o.left, r: x.right - o.left, t: x.top - o.top, b: x.bottom - o.top, cx: x.left - o.left + x.width / 2, cy: x.top - o.top + x.height / 2 }
  }
  const inp = r('input')
  const mdl = r('model')
  const rls = r('rules')
  const rev = r('a-review')
  if (!inp || !mdl || !rls || stacked.value) {
    paths.value = {}
    return
  }
  const p: typeof paths.value = {}
  p.in = { ...q(inp.r, inp.cy, mdl.l, mdl.cy), ends: [{ x: inp.r, y: inp.cy }, { x: mdl.l, y: mdl.cy }] }
  p.mr = { d: `M${mdl.cx} ${mdl.b}V${rls.t}`, len: rls.t - mdl.b, ends: [{ x: mdl.cx, y: mdl.b }, { x: rls.cx, y: rls.t }] }
  for (const a of [...props.actions.map(x => x.id), 'review']) {
    const ar = r(`a-${a}`)
    if (ar) p[`r-${a}`] = { ...q(rls.r, rls.cy, ar.l, ar.cy), ends: [{ x: rls.r, y: rls.cy }, { x: ar.l, y: ar.cy }] }
  }
  if (rev) {
    const y = Math.max(rls.b, rev.b, inp.b) + 26
    const rad = 10
    p.learn = {
      d: `M${rev.cx} ${rev.b}V${y - rad}Q${rev.cx} ${y} ${rev.cx - rad} ${y}H${inp.cx + rad}Q${inp.cx} ${y} ${inp.cx} ${y - rad}V${inp.b}`,
      len: (y - rev.b) + (rev.cx - inp.cx) + (y - inp.b) - rad * 1.7,
      ends: [{ x: rev.cx, y: rev.b }, { x: inp.cx, y: inp.b }],
    }
    learnAt.value = { x: (rev.cx + inp.cx) / 2, y }
  }
  paths.value = p
}

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('pointerdown', onDocDown)
  ro = new ResizeObserver(() => measure())
  if (box.value) ro.observe(box.value)
  nextTick(measure)
  if (props.autoPlay && !reduced.value) {
    playing.value = true
    run(true)
  }
  else showDecided(0)
})
onBeforeUnmount(() => {
  clear()
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocDown)
})

const ruleRows = computed(() => props.rules.map(r => ({ ...r, parsed: parseCode(r.code) })))
const stateLabel: Record<RuleState, string> = { idle: 'waiting', holds: 'holds', fails: 'fails', skipped: 'not checked' }
const actionCards = computed(() => [...props.actions.map(a => ({ ...a, kind: 'action' as const })), { id: 'review', label: props.review.label, via: props.review.via, logo: undefined, count: props.review.count, kind: 'review' as const }])
const low = computed(() => decided.value && choiceScore.value < t.value)
const toPerson = computed(() => routed.value === 'review')
const acted = computed(() => !!routed.value && routed.value !== 'review')
</script>

<template>
  <div ref="root" class="dl @container w-full min-w-0 text-[13px] text-(--dl-t1)" @keydown="onKey">
    <span class="sr-only" aria-live="polite">{{ announce }}</span>
    <div ref="box" class="relative grid grid-cols-[minmax(0,253fr)_minmax(0,253fr)_minmax(0,194fr)] items-center gap-x-9 pb-11 @max-[699px]:grid-cols-1 @max-[699px]:gap-y-4 @max-[699px]:pb-0">
      <!-- Connectors -->
      <svg v-if="!stacked && size.w" class="pointer-events-none absolute inset-0 z-10 overflow-visible" :width="size.w" :height="size.h" aria-hidden="true">
        <g fill="none" stroke-width="1">
          <path v-for="(p, k) in paths" :key="k" :d="p.d" class="dl-path" :class="hot[k] && 'is-hot'" :stroke-dasharray="k === 'learn' || k === 'r-review' ? '4 4' : undefined" />
        </g>
        <g fill="none" stroke-width="1.5" stroke-linecap="round" stroke="var(--dl-blue)">
          <template v-for="(p, k) in paths" :key="`${k}-${lights[k] ?? 0}`">
            <path
              v-if="lights[k]"
              :d="p.d"
              class="dl-light"
              :style="{ '--len': `${p.len}px`, '--seg': `${SEG}px`, 'strokeDasharray': `${SEG} ${p.len + SEG * 2}`, 'animationDuration': `${SPEED[k] ?? 300}ms` }"
            />
          </template>
        </g>
        <template v-for="(p, k) in paths" :key="`e-${k}`">
          <circle v-for="(e, i) in p.ends" :key="i" :cx="e.x" :cy="e.y" r="3.5" class="dl-port" :class="hot[`${k}:${i}`] && 'is-hot'" />
        </template>
      </svg>
      <span v-if="!stacked && paths.learn" class="dl-learn absolute z-[11] -translate-x-1/2 -translate-y-1/2" :style="{ left: `${learnAt.x}px`, top: `${learnAt.y}px` }">Learn</span>

      <!-- Input -->
      <section data-dl="input" class="dl-card" aria-label="Input">
        <span class="dl-glow" aria-hidden="true"><span v-if="glow.input" :key="glow.input" class="dl-glow-up dl-glow-long" /></span>
        <div class="dl-head is-top">
          <Transition name="dl-blur" mode="out-in">
            <div :key="shown?.id" class="flex min-w-0 flex-1 items-center gap-2.5">
              <span class="dl-tile">
                <slot name="logo" :id="shown?.source?.name ?? 'source'" kind="source">
                  <UIcon v-if="shown?.source?.logo" :name="shown.source.logo" class="size-4" />
                  <UIcon v-else name="i-lucide-inbox" class="size-4 text-(--dl-t3)" />
                </slot>
              </span>
              <div class="min-w-0 flex-1">
                <p class="dl-name">{{ shown?.source?.name ?? 'Event' }}</p>
                <p class="dl-sub">Input</p>
              </div>
            </div>
          </Transition>
          <button type="button" class="dl-icon" :aria-label="playing ? 'Pause' : 'Play'" @click="togglePlay">
            <svg v-if="playing" viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="2" height="7" rx=".5" /><rect x="7" y="2.5" width="2" height="7" rx=".5" /></svg>
            <svg v-else viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true"><path d="M3.5 2.2v7.6L10 6Z" /></svg>
          </button>
        </div>
        <div class="dl-inner mt-2 overflow-hidden">
          <Transition name="dl-blur" mode="out-in">
            <div v-if="shown" :key="shown.id" class="px-3 pt-2.5 pb-4">
              <p class="m-0 truncate text-[12px] leading-[18px] font-medium text-(--dl-t1)" :title="shown.title">{{ shown.title }}</p>
              <p v-if="shown.text" class="m-0 mt-2 line-clamp-3 text-[12px] leading-[18px] text-(--dl-t2)">{{ shown.text }}</p>
              <ul v-if="shown.fields?.length" class="m-0 mt-2 flex list-none flex-wrap gap-1 p-0">
                <li v-for="(f, i) in shown.fields" :key="f.label" class="dl-chip" :class="`dl-tone-${i % 4}`" :title="`${f.label}: ${f.value}`">{{ f.label }}&nbsp;<b class="font-medium">{{ f.value }}</b></li>
              </ul>
            </div>
          </Transition>
        </div>
        <div v-if="!playing" class="flex h-[38px] items-center justify-center gap-2 pt-1">
          <button type="button" class="dl-icon" aria-label="Previous event" @click="showDecided(idx - 1)">
            <UIcon name="i-lucide-chevron-left" class="size-3.5" />
          </button>
          <span class="text-[12px] leading-5 text-(--dl-t3) tabular-nums">{{ idx + 1 }} / {{ events.length }}</span>
          <button type="button" class="dl-icon" aria-label="Next event" @click="showDecided(idx + 1)">
            <UIcon name="i-lucide-chevron-right" class="size-3.5" />
          </button>
        </div>
      </section>

      <!-- Model and rules -->
      <div class="grid gap-7 @max-[699px]:gap-4">
        <section data-dl="model" class="dl-card" aria-label="Model">
          <span class="dl-glow" aria-hidden="true"><span v-if="glow.model" :key="glow.model" class="dl-glow-right" /></span>
          <div class="relative" data-dl-info>
            <div
              role="button"
              tabindex="0"
              data-dl-open="model"
              class="dl-head is-top dl-open"
              :aria-expanded="info === 'model'"
              aria-haspopup="dialog"
              :aria-label="`${model.name} – details`"
              @click="toggleInfo('model')"
              @keydown.enter.prevent="toggleInfo('model')"
              @keydown.space.prevent="toggleInfo('model')"
            >
              <span class="dl-tile">
                <span class="dl-mark" :data-m="markState">
                  <i v-for="i in 9" :key="i" />
                </span>
              </span>
              <div class="min-w-0 flex-1">
                <p class="dl-name" :title="model.name">{{ model.name }}</p>
                <p v-if="model.subtitle" class="dl-sub">{{ model.subtitle }}</p>
              </div>
              <span class="dl-badge px-1.5" title="Right of the decisions whose outcome is known">{{ hitRate == null ? 'Typed output' : `${hitRate}% right` }}</span>
            </div>
            <div v-if="info === 'model'" role="dialog" :aria-label="model.name" class="dl-pop left-0 top-full">
              <p class="m-0 font-medium text-highlighted">{{ model.name }}</p>
              <p v-if="model.subtitle" class="m-0 text-[12px] text-(--dl-t3)">{{ model.subtitle }}</p>
              <dl class="m-0 mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12px]">
                <template v-for="d in model.details ?? []" :key="d.label">
                  <dt class="flex items-center gap-1.5 text-(--dl-t3)"><UIcon v-if="d.icon" :name="d.icon" class="size-3.5" />{{ d.label }}</dt>
                  <dd class="m-0 truncate text-highlighted">{{ d.value }}</dd>
                </template>
                <dt class="text-(--dl-t3)">Threshold</dt>
                <dd class="m-0 text-highlighted tabular-nums">{{ fix(t) }}</dd>
                <template v-if="hitRate != null">
                  <dt class="text-(--dl-t3)">Hit rate</dt>
                  <dd class="m-0 text-highlighted tabular-nums">{{ hitRate }}%</dd>
                </template>
              </dl>
            </div>
          </div>
          <div class="dl-inner mt-2 flex h-9 items-center gap-2 px-3">
            <span class="text-[11px] leading-5 text-(--dl-t3)">Choice</span>
            <span v-if="decided" class="min-w-0 flex-1 truncate text-[12px] leading-[18px] font-medium text-highlighted">{{ choiceAction?.label ?? event?.decision.choice }}</span>
            <span v-else class="min-w-0 flex-1 truncate text-[12px] leading-[18px] text-(--dl-t2)">Deciding…</span>
            <span class="dl-badge" :class="low ? 'is-low' : 'is-blue'">{{ decided ? fix(choiceScore) : '–' }}</span>
          </div>
          <ul class="m-0 mt-2 grid list-none gap-1 px-1.5 pt-0.5 pb-1" aria-label="Scores">
            <li v-for="(b, i) in bars" :key="b.id" class="grid h-[18px] grid-cols-[minmax(0,1fr)_85px_32px] items-center gap-2 text-[12px] leading-5">
              <span class="flex min-w-0 items-center gap-1.5">
                <span class="dl-mini" :class="i > 0 && 'opacity-50'">
                  <slot name="logo" :id="b.id" kind="action">
                    <UIcon v-if="b.action?.logo" :name="b.action.logo" class="size-3.5" />
                  </slot>
                </span>
                <span class="min-w-0 truncate" :class="i === 0 ? 'text-(--dl-t1)' : 'text-(--dl-t3)'">{{ b.action?.label ?? b.id }}</span>
              </span>
              <span class="relative h-1 overflow-hidden rounded-[2px] bg-(--dl-chip)">
                <i class="dl-bar absolute inset-y-0 left-0 rounded-[2px]" :class="i === 0 ? 'bg-(--dl-blue)' : 'bg-(--dl-bar)'" :style="{ width: decided ? `${Math.max(2, b.v * 100)}%` : '0%' }" />
              </span>
              <span class="text-right text-(--dl-t3) tabular-nums">{{ decided ? fix(b.v) : '' }}</span>
            </li>
          </ul>
        </section>

        <section data-dl="rules" class="dl-card" aria-label="Rules">
          <span class="dl-glow" aria-hidden="true"><span v-if="glow.rules" :key="glow.rules" class="dl-glow-down" /></span>
          <div class="dl-head is-top">
            <span class="dl-tile">
              <svg viewBox="0 0 16 16" class="size-4 text-(--dl-t1)" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 4.5 2.5 8l3 3.5M10.5 4.5l3 3.5-3 3.5" /></svg>
            </span>
            <div class="min-w-0 flex-1">
              <p class="dl-name">Rules</p>
              <p class="dl-sub">Code, before anything happens</p>
            </div>
          </div>
          <ol class="dl-inner m-0 mt-2 list-none p-0">
            <li class="dl-row" :data-s="ruleStates[0] ?? 'idle'" title="Sure enough to act alone">
              <span class="dl-kw dl-if">If</span>
              <code class="dl-tok">score</code>
              <span class="dl-op">≥</span>
              <span class="flex h-5 items-center rounded-[5px] bg-(--dl-blue-bg) text-(--dl-blue-text)" aria-label="Acts alone above">
                <button type="button" class="dl-step" aria-label="Lower the threshold" :aria-disabled="t <= 0.5 || undefined" @click="setThreshold(t - 0.05)">
                  <UIcon name="i-lucide-chevron-left" class="size-[11px]" />
                </button>
                <code class="px-px font-mono text-[11px] leading-5 tabular-nums" aria-live="polite">{{ fix(t) }}</code>
                <button type="button" class="dl-step" aria-label="Raise the threshold" :aria-disabled="t >= 0.95 || undefined" @click="setThreshold(t + 0.05)">
                  <UIcon name="i-lucide-chevron-right" class="size-[11px]" />
                </button>
              </span>
              <span class="dl-state" :data-s="ruleStates[0] ?? 'idle'" :aria-label="stateLabel[ruleStates[0] ?? 'idle']" />
            </li>
            <li v-for="(r, i) in ruleRows" :key="r.id" class="dl-row" :data-s="ruleStates[i + 1] ?? 'idle'" :title="r.why">
              <span class="dl-kw dl-and">And</span>
              <template v-if="r.parsed">
                <code class="dl-tok min-w-0 truncate">{{ r.parsed.name }}</code>
                <span class="dl-op">{{ r.parsed.op }}</span>
                <code class="dl-tok shrink-0">{{ r.parsed.value }}</code>
              </template>
              <code v-else class="dl-tok min-w-0 truncate">{{ r.code }}</code>
              <span class="dl-state" :data-s="ruleStates[i + 1] ?? 'idle'" :aria-label="stateLabel[ruleStates[i + 1] ?? 'idle']" />
            </li>
            <li class="flex h-[34px] items-center gap-[5px] px-2 text-[11px] leading-5">
              <span class="dl-kw" :class="toPerson ? 'dl-else' : 'dl-then'">Then</span>
              <span class="truncate" :class="toPerson ? 'text-(--dl-t3)' : acted ? 'text-(--dl-t1)' : 'text-(--dl-t2)'">Act alone</span>
              <span class="dl-kw ml-1.5" :class="toPerson ? 'dl-and' : 'dl-else'">Else</span>
              <span class="truncate" :class="toPerson ? 'text-(--dl-t1)' : 'text-(--dl-t3)'">Ask a person</span>
            </li>
          </ol>
        </section>
      </div>

      <!-- Actions -->
      <ul class="m-0 grid list-none gap-2.5 p-0 @max-[699px]:gap-2">
        <li v-for="a in actionCards" :key="a.id" :class="a.kind === 'review' && 'pt-1.5 @max-[699px]:pt-0'">
          <section :data-dl="`a-${a.id}`" data-dl-info class="dl-card relative">
            <span class="dl-glow" aria-hidden="true"><span v-if="glow[`a-${a.id}`]" :key="glow[`a-${a.id}`]" class="dl-glow-right" /></span>
            <div
              role="button"
              tabindex="0"
              :data-dl-open="a.id"
              class="dl-head dl-open"
              :title="a.via ? `${a.label} · ${a.via}` : a.label"
              :aria-label="`${a.label} – last decision`"
              :aria-expanded="info === a.id"
              aria-haspopup="dialog"
              @click="toggleInfo(a.id)"
              @keydown.enter.prevent="toggleInfo(a.id)"
              @keydown.space.prevent="toggleInfo(a.id)"
            >
              <span class="dl-tile">
                <slot name="logo" :id="a.id" :kind="a.kind">
                  <UIcon v-if="a.logo" :name="a.logo" class="size-4" />
                  <UIcon v-else-if="a.kind === 'review'" name="i-lucide-grip" class="size-4 text-highlighted" />
                </slot>
              </span>
              <div class="min-w-0 flex-1">
                <p class="dl-name">{{ a.label }}</p>
                <p v-if="a.via" class="dl-sub">{{ a.via }}</p>
              </div>
              <span :key="`c-${a.id}-${countOf(a.id)}`" class="dl-badge dl-count" :class="bumped === a.id && (a.kind === 'review' ? 'is-low is-bump' : 'is-blue is-bump')">{{ formatCount(countOf(a.id)) }}</span>
            </div>
            <div v-if="info === a.id" role="dialog" :aria-label="a.label" class="dl-pop right-0 top-full">
              <p class="m-0 font-medium text-highlighted">{{ a.label }}</p>
              <p v-if="a.via" class="m-0 text-[12px] text-(--dl-t3)">{{ a.kind === 'review' ? a.via : `Runs in ${a.via}` }}</p>
              <p class="m-0 mt-2 text-[12px] text-(--dl-t3)">
                <span class="text-highlighted tabular-nums">{{ countOf(a.id).toLocaleString('en-US') }}</span> {{ a.kind === 'review' ? 'sent to a person' : 'decisions routed here' }}
              </p>
            </div>
          </section>
        </li>
      </ul>
    </div>
  </div>
</template>

<style>
.dl {
  --dl-card: #fff;
  --dl-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dl-fill: rgb(0 0 0 / 0.03);
  --dl-ring: rgb(0 0 0 / 0.08);
  --dl-chip: rgb(0 0 0 / 0.05);
  --dl-bar: rgb(0 0 0 / 0.25);
  --dl-t1: rgb(0 0 0 / 0.88);
  --dl-t2: rgb(0 0 0 / 0.61);
  --dl-t3: rgb(0 0 0 / 0.45);
  --dl-blue: #0190fe;
  --dl-blue-text: #0070d6;
  --dl-blue-bg: rgb(1 144 254 / 0.1);
  --dl-green: #1e8a4f;
  --dl-green-bg: rgb(95 200 138 / 0.14);
  --dl-orange: #b25e00;
  --dl-orange-bg: rgb(242 138 46 / 0.12);
  --dl-red: #e5484d;
  --dl-line: rgb(1 144 254 / 0.27);
  --dl-line-hot: rgb(1 144 254 / 0.5);
  --dl-glow: rgb(1 144 254 / 0.55);
  --dl-learn-bg: #e6f4ff;
  --dl-chip-mix: #fff;
  --dl-chip-pct: 11%;
}
.dark .dl {
  --dl-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --dl-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --dl-fill: rgb(255 255 255 / 0.04);
  --dl-ring: rgb(255 255 255 / 0.14);
  --dl-chip: rgb(255 255 255 / 0.07);
  --dl-bar: rgb(255 255 255 / 0.3);
  --dl-t1: rgb(255 255 255 / 0.9);
  --dl-t2: rgb(255 255 255 / 0.62);
  --dl-t3: rgb(255 255 255 / 0.46);
  --dl-blue: #4fb0fe;
  --dl-blue-text: #4fb0fe;
  --dl-blue-bg: rgb(79 176 254 / 0.14);
  --dl-green: #7dcf9f;
  --dl-green-bg: rgb(125 207 159 / 0.14);
  --dl-orange: #ffb35c;
  --dl-orange-bg: rgb(242 161 92 / 0.14);
  --dl-red: #f4786b;
  --dl-line: rgb(79 176 254 / 0.3);
  --dl-line-hot: rgb(79 176 254 / 0.5);
  --dl-glow: #4fb0fe;
  --dl-learn-bg: color-mix(in srgb, #4fb0fe 10%, #1c1c1e);
  --dl-chip-mix: #080808;
  --dl-chip-pct: 23%;
}
.dl-card {
  position: relative;
  padding: 0.375rem;
  border-radius: 0.75rem;
  background: var(--dl-card);
  box-shadow: var(--dl-shadow);
  isolation: isolate;
}
.dl-inner {
  border-radius: 0.5rem;
  background: var(--dl-fill);
  box-shadow: inset 0 0 0 0.5px var(--dl-ring);
}
.dl-head {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  height: 2.5rem;
  padding: 0 0.375rem;
  border-radius: 0.5rem;
}
/* The tall cards sit their header 2px low */
.dl-head.is-top { padding-top: 4px; }
.dl-name { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; line-height: 16px; font-weight: 500; color: var(--ui-text-highlighted); }
.dl-sub { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 16px; color: var(--dl-t3); }
.dl-tile {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.5rem;
  background: var(--dl-card);
  box-shadow: var(--dl-shadow);
}
.dl-badge {
  flex-shrink: 0;
  min-width: 1rem;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--dl-chip);
  color: var(--dl-t2);
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.dl-badge.is-blue { background: var(--dl-blue-bg); color: var(--dl-blue-text); }
.dl-badge.is-low { background: var(--dl-orange-bg); color: var(--dl-orange); }
.dl-chip {
  --c: var(--dl-blue-text);
  height: 18px;
  padding: 0 0.375rem;
  border-radius: 5px;
  background: color-mix(in srgb, var(--c) var(--dl-chip-pct), var(--dl-chip-mix));
  color: var(--c);
  font-size: 11px;
  line-height: 18px;
}
.dl-tone-1 { --c: #7d3db4; }
.dl-tone-2 { --c: #0e8678; }
.dl-tone-3 { --c: var(--dl-orange); }
.dark .dl-tone-0 { --c: #4db1fe; }
.dark .dl-tone-1 { --c: #c185f5; }
.dark .dl-tone-2 { --c: #5acabc; }
.dl-icon {
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 0.375rem;
  color: var(--dl-t3);
  transition: background-color 120ms, color 120ms;
}
.dl-icon:hover { background: var(--dl-chip); color: var(--ui-text-highlighted); }
.dl-open { cursor: pointer; outline: none; }
.dl-icon:focus-visible,
.dl-step:focus-visible,
.dl-open:focus-visible { outline: 2px solid var(--dl-blue); outline-offset: -2px; }
.dl-mini { display: grid; flex-shrink: 0; place-items: center; width: 14px; height: 14px; }
.dl-mini > * { flex-shrink: 0; scale: 0.8125; }
.dl-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; }
.dl-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: color-mix(in srgb, var(--dl-blue-text) 85%, transparent); transition: opacity 200ms; }
.dark .dl-mark i { background: rgb(77 141 255 / 0.85); }
.dl-mark[data-m='idle'] i:nth-child(3n + 2) { opacity: 0; }
.dl-mark[data-m='dim'] i { opacity: 0.4; transition-duration: 500ms; }
.dl-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  transition: background-color 200ms;
}
.dl-row > * { transition: opacity 200ms; }
.dl-row[data-s='fails'] { background: color-mix(in srgb, var(--dl-red) 10%, transparent); }
.dl-row[data-s='skipped'] > :not(.dl-state) { opacity: 0.4; }
.dl-kw {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: 18px;
  padding: 0 5px;
  border-radius: 5px;
  font-size: 10px;
  line-height: 18px;
  font-weight: 500;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  transition: background-color 200ms, color 200ms;
}
.dl-if { background: rgb(238 62 158 / 0.12); color: rgb(190 50 126); }
.dl-and { background: var(--dl-orange-bg); color: var(--dl-orange); }
.dl-then { background: var(--dl-green-bg); color: var(--dl-green); }
.dl-else { background: var(--dl-chip); color: var(--dl-t2); }
.dl-tok {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 0.375rem;
  border-radius: 5px;
  background: var(--dl-fill);
  box-shadow: inset 0 0 0 0.5px var(--dl-ring);
  font-family: ui-monospace, 'SF Mono', SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  line-height: 20px;
  color: var(--dl-t1);
  white-space: nowrap;
}
.dl-op { flex-shrink: 0; font-size: 11px; line-height: 20px; font-weight: 500; color: var(--dl-green); }
.dl-step {
  display: grid;
  place-items: center;
  width: 1rem;
  height: 1.25rem;
  border-radius: 5px;
  cursor: pointer;
}
.dl-step:hover { background: var(--dl-blue-bg); }
.dl-step[aria-disabled='true'] { opacity: 0.35; cursor: default; }
.dl-state {
  position: relative;
  width: 12px;
  height: 12px;
  margin-left: auto;
  flex-shrink: 0;
}
.dl-state[data-s='idle'] { border-radius: 9999px; border: 1px solid color-mix(in srgb, var(--dl-glow) 22%, transparent); border-top-color: var(--dl-blue); animation: dl-spin 0.9s linear infinite; }
.dl-state[data-s='holds']::after,
.dl-state[data-s='fails']::after {
  content: '';
  position: absolute;
  inset: 0;
  background: currentColor;
  -webkit-mask: var(--dl-glyph) center / contain no-repeat;
  mask: var(--dl-glyph) center / contain no-repeat;
  animation: dl-pop 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dl-state[data-s='holds'] { color: var(--dl-green); --dl-glyph: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='black' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2.5 6.3 4.9 8.6 9.5 3.6'/%3E%3C/svg%3E"); }
.dl-state[data-s='fails'] { color: var(--dl-red); --dl-glyph: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='black' stroke-width='1.5' stroke-linecap='round'%3E%3Cpath d='M3.5 3.5l5 5M8.5 3.5l-5 5'/%3E%3C/svg%3E"); }
.dl-state[data-s='skipped']::after { content: ''; position: absolute; inset: 4.5px; border-radius: 9999px; background: var(--dl-t3); opacity: 0.6; }
.dl-learn {
  padding: 0 0.375rem;
  border-radius: 5px;
  background: var(--dl-learn-bg);
  color: var(--dl-blue-text);
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
}
.dl-path { stroke: var(--dl-line); transition: stroke 200ms; }
.dl-path.is-hot { stroke: var(--dl-line-hot); }
.dl-port { fill: var(--dl-card); stroke: var(--dl-line); stroke-width: 1; transition: stroke 200ms; }
.dl-port.is-hot { stroke: var(--dl-blue); }
.dl-glow {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
}
.dl-glow > span {
  position: absolute;
  inset: -20%;
  opacity: 0;
  background:
    radial-gradient(40% 40% at 30% 30%, color-mix(in srgb, var(--dl-glow) 22%, transparent), transparent),
    radial-gradient(45% 40% at 70% 45%, color-mix(in srgb, var(--dl-blue) 16%, transparent), transparent),
    radial-gradient(70% 70% at 50% 55%, color-mix(in srgb, var(--dl-glow) 10%, transparent), transparent);
  filter: blur(8px);
  animation: dl-glow 520ms ease-out both;
}
.dl-glow-right { --dl-from: translateX(-45%); }
.dl-glow-down { --dl-from: translateY(-45%); }
.dl-glow-up { --dl-from: translateY(45%); }
.dl .dl-glow-long { animation-duration: 650ms; }
.dl-light { stroke-dashoffset: var(--seg); animation: dl-light linear forwards; }
.dl-bar { transition: width 600ms cubic-bezier(0.22, 1, 0.36, 1); }
.dl-count.is-bump { animation: dl-bump 420ms cubic-bezier(0.22, 1, 0.36, 1); }
.dl-pop {
  position: absolute;
  z-index: 20;
  width: 15rem;
  margin-top: 0.375rem;
  padding: 0.75rem;
  border-radius: 0.75rem;
  background: var(--dl-card);
  box-shadow: var(--dl-shadow), 0 8px 24px -8px rgb(0 0 0 / 0.18);
  animation: dl-pop-in 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dl-blur-leave-active { transition: opacity 180ms, filter 180ms; }
.dl-blur-enter-active { transition: opacity 200ms, filter 250ms ease-out; }
.dl-blur-leave-to { opacity: 0; filter: blur(6px); }
.dl-blur-enter-from { opacity: 0.3; filter: blur(6px); }
@keyframes dl-glow {
  0% { opacity: 0; transform: var(--dl-from); }
  55% { opacity: 1; transform: none; }
  85% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes dl-light {
  from { stroke-dashoffset: var(--seg); }
  to { stroke-dashoffset: calc(-1 * var(--len)); }
}
@keyframes dl-bump { 40% { transform: scale(1.18); } }
@keyframes dl-pop { from { transform: scale(0.4); opacity: 0; } }
@keyframes dl-pop-in { from { opacity: 0; transform: translateY(-4px); } }
@keyframes dl-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .dl *, .dl *::after { animation: none !important; transition: none !important; }
}
</style>
