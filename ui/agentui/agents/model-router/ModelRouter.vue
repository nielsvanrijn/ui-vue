<script lang="ts">
import type { RouterModel, RouterPolicy, RouterStrategy } from './router'

export type { RouterModel, RouterPolicy, RouterStrategy } from './router'

const LANE = 30
const TOP = 26
const BOTTOM = 38
const NAMES = 176

/** Whole percents that add up to 100 */
function percents(raw: number[]) {
  const sum = raw.reduce((n, v) => n + v, 0)
  if (!sum) return raw.map(() => 0)
  const exact = raw.map(v => (v / sum) * 100)
  const out = exact.map(Math.floor)
  let left = 100 - out.reduce((n, v) => n + v, 0)
  const order = exact.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left-- <= 0) break
    out[i]!++
  }
  return out
}

function sharesOf(models: RouterModel[], s: RouterStrategy | undefined) {
  const raw = models.map(m => Math.max(0, Number(s?.shares?.[m.id]) || 0))
  const sum = raw.reduce((n, v) => n + v, 0)
  return sum ? raw.map(v => (v / sum) * 100) : models.map(() => (models.length ? 100 / models.length : 0))
}

function clonePolicy(p: RouterPolicy): RouterPolicy {
  return { strategy: p.strategy, fallback: { ...p.fallback } }
}

function samePolicy(a: RouterPolicy, b: RouterPolicy) {
  return a.strategy === b.strategy && a.fallback.enabled === b.fallback.enabled && a.fallback.from === b.fallback.from && a.fallback.to === b.fallback.to
}

/** Length of a lane: two straight runs and a cubic between them */
function laneLength(x0: number, x1: number, c1: number, c2: number, x2: number, xe: number, y0: number, y1: number) {
  let len = x1 - x0 + (xe - x2)
  let px = x1
  let py = y0
  for (let k = 1; k <= 48; k++) {
    const t = k / 48
    const u = 1 - t
    const x = u ** 3 * x1 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t ** 3 * x2
    const y = (u ** 3 + 3 * u * u * t) * y0 + (3 * u * t * t + t ** 3) * y1
    len += Math.hypot(x - px, y - py)
    px = x
    py = y
  }
  return len
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import ModelRouterPicker from './ModelRouterPicker.vue'
import RouterStreak from './RouterStreak.vue'
import { useLater } from '../_shared/later'
import { ROUTER_PALETTE } from './router'

export interface ModelRouterProps {
  /** Top to bottom – each a line in the flow and a row in the table */
  models: RouterModel[]
  strategies: RouterStrategy[]
  /** The policy that's live now */
  live: RouterPolicy
  /** The live policy's version – "Policy v14" */
  version?: number
  /** Where it runs – "chat-prod" */
  environment?: string
  /** Deploys the policy – while a returned promise runs the button says Deploying */
  onDeploy?: (policy: RouterPolicy) => void | Promise<void>
  title?: string
}

const props = withDefaults(defineProps<ModelRouterProps>(), { title: 'Model router' })
const emit = defineEmits<{ change: [policy: RouterPolicy] }>()
defineSlots<{
  /** A model's logo, in the flow, the table and the pickers */
  logo?: (props: { model: RouterModel }) => unknown
}>()

const uid = useId()
const colorOf = (m: RouterModel, i: number) => m.color ?? ROUTER_PALETTE[i % ROUTER_PALETTE.length]!

// A fallback naming a model that isn't there falls back to the first ones, never the same twice
function fixFallback(p: RouterPolicy): RouterPolicy {
  const ids = props.models.map(m => m.id)
  let from = ids.includes(p.fallback.from) ? p.fallback.from : ids[0] ?? ''
  let to = ids.includes(p.fallback.to) && p.fallback.to !== from ? p.fallback.to : ids.find(id => id !== from) ?? ''
  if (from === to) [from, to] = [ids[0] ?? '', ids[1] ?? '']
  const strategy = props.strategies.some(s => s.id === p.strategy) ? p.strategy : props.strategies[0]?.id ?? ''
  return { strategy, fallback: { enabled: p.fallback.enabled, from, to } }
}

// What's live – takes the deployed policy until the parent passes a new one in
const liveState = ref(fixFallback(props.live))
const versionState = ref(props.version)
watch(() => [props.live, props.version, props.models] as const, () => {
  liveState.value = fixFallback(props.live)
  versionState.value = props.version
  draft.value = clonePolicy(liveState.value)
}, { deep: true })

const draft = ref<RouterPolicy>(clonePolicy(liveState.value))
const dirty = computed(() => !samePolicy(draft.value, liveState.value))
const deploying = ref(false)
// Shows Deployed until the next change
const deployed = ref(false)

function update(p: RouterPolicy) {
  draft.value = p
  deployed.value = false
  emit('change', clonePolicy(p))
}
const setStrategy = (id: string) => update({ ...draft.value, strategy: id })
function setFallback(patch: Partial<RouterPolicy['fallback']>) {
  const f = { ...draft.value.fallback, ...patch }
  // Picking the other side's model swaps them
  if (patch.from && patch.from === f.to) f.to = draft.value.fallback.from
  if (patch.to && patch.to === f.from) f.from = draft.value.fallback.to
  update({ ...draft.value, fallback: f })
}

const deployBtn = ref<HTMLButtonElement>()
function revert() {
  update(clonePolicy(liveState.value))
  nextTick(() => deployBtn.value?.focus())
}
async function deploy() {
  if (!dirty.value || deploying.value) return
  const policy = clonePolicy(draft.value)
  const before = props.version
  const result = props.onDeploy?.(policy)
  if (result && typeof (result as Promise<void>).then === 'function') {
    deploying.value = true
    try {
      await result
    }
    catch {
      deploying.value = false
      return
    }
    deploying.value = false
  }
  await nextTick()
  if (props.version === before) {
    liveState.value = policy
    versionState.value = (versionState.value ?? 0) + 1
  }
  deployed.value = true
}

// Shares and cost ease to their new values
const strategy = computed(() => props.strategies.find(s => s.id === draft.value.strategy))
const target = computed(() => sharesOf(props.models, strategy.value))
const liveShares = computed(() => sharesOf(props.models, props.strategies.find(s => s.id === liveState.value.strategy)))
const blend = (sh: number[]) => sh.reduce((n, s, i) => n + (s / 100) * (props.models[i]?.cost ?? 0), 0)
const liveCost = computed(() => blend(liveShares.value))
const changed = computed(() => draft.value.strategy !== liveState.value.strategy)

const shown = ref<number[]>(target.value.slice())
const reduced = ref(false)
let raf = 0
watch(target, (to) => {
  cancelAnimationFrame(raf)
  const from = shown.value.length === to.length ? shown.value.slice() : to.map(() => 0)
  if (reduced.value) {
    shown.value = to.slice()
    return
  }
  const t0 = performance.now()
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / 520)
    const e = 1 - (1 - k) ** 3
    shown.value = to.map((v, i) => from[i]! + (v - from[i]!) * e)
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
})
const shownPct = computed(() => percents(shown.value))
const cost = computed(() => blend(shown.value))
const delta = computed(() => {
  if (!liveCost.value) return 0
  return Math.round(((blend(target.value) - liveCost.value) / liveCost.value) * 100)
})
const costNote = computed(() => {
  if (changed.value && delta.value !== 0) return null
  return dirty.value ? 'Same as live' : 'Live policy'
})

// Hover brings one model forward everywhere
const hovered = ref<string | null>(null)
const dim = (id: string) => hovered.value !== null && hovered.value !== id

// Flow geometry follows the container's width
const flowEl = ref<HTMLElement>()
const width = ref(444)
let ro: ResizeObserver | undefined
const H = computed(() => TOP + Math.max(0, props.models.length - 1) * LANE + BOTTOM)
const laneY = (i: number) => TOP + i * LANE
const cy = computed(() => TOP + (Math.max(1, props.models.length) - 1) * LANE / 2)
const xe = computed(() => Math.max(60, width.value - NAMES - 10))
const lanes = computed(() => {
  const x0 = 4
  const x1 = x0 + (xe.value - x0) * 0.26
  const x2 = x0 + (xe.value - x0) * 0.512
  const c1 = x1 + (x2 - x1) * 0.55
  const c2 = x2 - (x2 - x1) * 0.55
  const r = (n: number) => Math.round(n * 10) / 10
  return props.models.map((m, i) => {
    const y = laneY(i)
    return {
      id: m.id,
      color: colorOf(m, i),
      y,
      len: laneLength(x0, x1, c1, c2, x2, xe.value, cy.value, y),
      d: `M${x0} ${cy.value}H${r(x1)}C${r(c1)} ${cy.value} ${r(c2)} ${y} ${r(x2)} ${y}H${r(xe.value)}`,
    }
  })
})

const masks = computed(() => lanes.value.map((l) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width.value}" height="${H.value}"><path d="${l.d}" fill="none" stroke="#000" stroke-width="2.75"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}))

// Streaks of light: spawned at random, more often on lanes with a bigger share
interface Streak { id: number, lane: number, dur: number, from: number }
const streaks = ref<Streak[]>([])
let streakId = 0
const { later, on: inView } = useLater(flowEl)
function pickLane() {
  const sh = target.value
  let r = Math.random() * sh.reduce((n, v) => n + v, 0)
  for (let i = 0; i < sh.length; i++) {
    r -= sh[i]!
    if (r <= 0) return i
  }
  return sh.length - 1
}
function addStreak(from = 0) {
  const lane = pickLane()
  const len = lanes.value[lane]?.len
  if (len == null || streaks.value.length >= 18) return
  const dur = len / (112 + Math.random() * 32)
  streaks.value.push({ id: ++streakId, lane, dur, from })
}
function spawnLoop() {
  addStreak()
  later(120 + Math.random() * 300, spawnLoop)
}
const dropStreak = (id: number) => (streaks.value = streaks.value.filter(s => s.id !== id))

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (flowEl.value) {
    width.value = flowEl.value.clientWidth || width.value
    ro = new ResizeObserver(([e]) => (width.value = Math.max(120, e!.contentRect.width)))
    ro.observe(flowEl.value)
  }
  if (!reduced.value && props.models.length) {
    for (let k = 0; k < 9; k++) addStreak(Math.random())
    spawnLoop()
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
})

const status = computed(() => (deploying.value ? 'deploying' : dirty.value ? 'dirty' : 'live'))
const statusText = computed(() => {
  const v = versionState.value != null ? `Policy v${versionState.value}` : 'Policy'
  if (status.value === 'deploying') return `${v} · Deploying…`
  if (status.value === 'dirty') return `${v} · Unsaved changes`
  if (deployed.value) return props.environment ? `${v} · Deployed to ${props.environment}` : `${v} · Deployed`
  return props.environment ? `${v} · Live on ${props.environment}` : `${v} · Live`
})

// The strategy switch is a radio group with one tab stop
const radios = ref<HTMLButtonElement[]>([])
function onRadioKey(e: KeyboardEvent) {
  const n = props.strategies.length
  const i = props.strategies.findIndex(s => s.id === draft.value.strategy)
  let next = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % n
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + n) % n
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  if (next < 0) return
  e.preventDefault()
  setStrategy(props.strategies[next]!.id)
  radios.value[next]?.focus()
}
</script>

<template>
  <section class="mrt @container" :aria-labelledby="`${uid}-t`">
    <header class="mrt-head">
      <h3 :id="`${uid}-t`" class="mrt-title">
        {{ title }}
      </h3>
      <span v-if="environment" class="mrt-env" :title="environment">
        <span class="mrt-env-dot" aria-hidden="true" />
        <span class="truncate">{{ environment }}</span>
      </span>
    </header>

    <div class="mrt-top">
      <div class="mrt-cost">
        <p class="mrt-label">
          <span>Blended cost</span>
          <span v-if="costNote" class="mrt-quiet">{{ costNote }}</span>
          <span v-else class="mrt-delta" :data-up="delta > 0 || undefined">{{ delta > 0 ? '+' : '−' }}{{ Math.abs(delta) }}% vs live</span>
        </p>
        <p class="mrt-price">
          <b>${{ cost.toFixed(4) }}</b>
          <span>/ 1K tokens</span>
        </p>
      </div>
      <div v-if="strategies.length" role="radiogroup" aria-label="Strategy" class="mrt-strategies" @keydown="onRadioKey">
        <button
          v-for="(s, i) in strategies"
          :key="s.id"
          :ref="(el) => { if (el) radios[i] = el as HTMLButtonElement }"
          type="button"
          role="radio"
          class="mrt-strategy"
          :title="s.label"
          :aria-checked="draft.strategy === s.id"
          :tabindex="draft.strategy === s.id ? 0 : -1"
          @click="setStrategy(s.id)"
        >
          <span class="truncate">{{ s.label }}</span>
        </button>
      </div>
    </div>

    <p v-if="!models.length" class="m-0 py-10 text-center">
      No models to route to
    </p>

    <template v-else>
      <!-- The flow is decoration; the table carries the numbers -->
      <div ref="flowEl" class="mrt-flow" aria-hidden="true" @mouseleave="hovered = null">
        <svg :width="width" :height="H" :viewBox="`0 0 ${width} ${H}`" class="block overflow-visible">
          <g v-for="(l, i) in lanes" :key="l.id" class="mrt-lane" :data-dim="dim(l.id) || undefined" @mouseenter="hovered = l.id">
            <path :d="l.d" class="mrt-halo" :stroke="l.color" :stroke-width="2 + (shown[i] ?? 0) * 0.16 + (hovered === l.id ? 4 : 0)" />
            <path :d="l.d" class="mrt-line" :stroke="l.color" />
            <path :d="l.d" class="mrt-hit" />
            <circle :cx="xe" :cy="l.y" r="3.5" :fill="l.color" class="mrt-end" />
          </g>
        </svg>
        <!-- One still mask per lane; only the bands of light under it move -->
        <span v-for="(l, i) in lanes" :key="`s-${l.id}`" class="mrt-light" :data-dim="dim(l.id) || undefined" :style="{ '--mrt-c': l.color, 'height': `${H}px` }">
          <span :style="{ maskImage: masks[i], WebkitMaskImage: masks[i] }">
            <RouterStreak v-for="s in streaks.filter(x => x.lane === i)" :key="s.id" :d="l.d" :dur="s.dur" :from="s.from" :playing="inView" @done="dropStreak(s.id)" />
          </span>
        </span>
        <svg :width="width" :height="H" :viewBox="`0 0 ${width} ${H}`" class="pointer-events-none absolute inset-0 overflow-visible">
          <circle cx="4" :cy="cy" r="3.5" class="mrt-gate" />
        </svg>
        <ul class="mrt-names" :style="{ left: `${xe + 10}px` }">
          <li
            v-for="(m, i) in models"
            :key="m.id"
            class="mrt-name"
            :style="{ top: `${laneY(i) - 11}px` }"
            :data-dim="dim(m.id) || undefined"
            :title="m.provider ? `${m.name} · ${m.provider}` : m.name"
            @mouseenter="hovered = m.id"
          >
            <span class="mrt-logo"><slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-3.5" :style="{ color: m.logoColor }" /><span v-else class="size-2 rounded-full" :style="{ background: colorOf(m, i) }" /></slot></span>
            <span class="truncate">{{ m.name }}</span>
          </li>
        </ul>
      </div>

      <table class="mrt-table" @mouseleave="hovered = null">
        <caption class="sr-only">Routes</caption>
        <thead>
          <tr>
            <th scope="col" class="mrt-routes"><span aria-hidden="true">Routes</span><span class="sr-only">Model</span></th>
            <th scope="col" class="w-[78px]">Share</th>
            <th scope="col" class="mrt-p95 w-[48px]">p95</th>
            <th scope="col" class="w-[62px]">$ / 1K</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(m, i) in models" :key="m.id" class="mrt-row" :data-dim="dim(m.id) || undefined" @mouseenter="hovered = m.id">
            <th scope="row">
              <span class="mrt-model" :title="m.provider ? `${m.name} · ${m.provider}` : m.name">
                <span class="mrt-logo"><slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-3.5" :style="{ color: m.logoColor }" /><span v-else class="size-2 rounded-full" :style="{ background: colorOf(m, i) }" /></slot></span>
                <span class="truncate">{{ m.name }}</span>
              </span>
            </th>
            <td>
              <span class="mrt-share">
                <span class="mrt-bar" aria-hidden="true"><span :style="{ width: `${shown[i] ?? 0}%`, background: colorOf(m, i) }" /></span>
                <span class="w-[30px]">{{ shownPct[i] }}%</span>
              </span>
            </td>
            <td class="mrt-p95 whitespace-nowrap">{{ m.p95.toFixed(2) }} s</td>
            <td>${{ m.cost.toFixed(4) }}</td>
          </tr>
        </tbody>
      </table>

      <div v-if="models.length > 1" class="mrt-fallback">
        <button
          type="button"
          role="switch"
          class="mrt-switch"
          :aria-checked="draft.fallback.enabled"
          :aria-labelledby="`${uid}-fb`"
          @click="setFallback({ enabled: !draft.fallback.enabled })"
        >
          <span />
        </button>
        <span :id="`${uid}-fb`" class="mrt-fb-label">Fallback</span>
        <div class="mrt-fb-rule" :data-off="!draft.fallback.enabled || undefined">
          <ModelRouterPicker
            :model-value="draft.fallback.from"
            :options="models"
            label="If this model fails"
            heading="If this model fails"
            :disabled="!draft.fallback.enabled"
            @update:model-value="setFallback({ from: $event })"
          >
            <template #logo="{ model: m }">
              <slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-3.5" :style="{ color: m.logoColor }" /></slot>
            </template>
          </ModelRouterPicker>
          <span class="mrt-arrow" aria-hidden="true"><UIcon name="i-lucide-arrow-right" class="size-3.5" /></span>
          <ModelRouterPicker
            :model-value="draft.fallback.to"
            :options="models"
            label="Fall back to"
            heading="Fall back to"
            :disabled="!draft.fallback.enabled"
            @update:model-value="setFallback({ to: $event })"
          >
            <template #logo="{ model: m }">
              <slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-3.5" :style="{ color: m.logoColor }" /></slot>
            </template>
          </ModelRouterPicker>
        </div>
      </div>
    </template>

    <footer class="mrt-foot">
      <p class="mrt-status" role="status" aria-live="polite">
        <span class="mrt-status-dot" :data-status="status" aria-hidden="true" />
        <span class="truncate">{{ statusText }}</span>
      </p>
      <button v-if="dirty && !deploying" type="button" class="mrt-revert" @click="revert">
        Revert
      </button>
      <button
        ref="deployBtn"
        type="button"
        class="mrt-deploy"
        :aria-disabled="!dirty || deploying || undefined"
        @click="deploy"
      >
        <span v-if="deploying" class="mrt-spin" aria-hidden="true" />
        <UIcon v-else-if="deployed && !dirty" name="i-lucide-check" class="size-3.5" aria-hidden="true" />
        {{ deploying ? 'Deploying' : deployed && !dirty ? 'Deployed' : 'Deploy policy' }}
      </button>
    </footer>
  </section>
</template>

<style>
.mrt {
  --mrt-card: var(--ui-bg);
  --mrt-text: rgb(0 0 0 / 0.61);
  --mrt-strong: var(--ui-text-highlighted);
  --mrt-name: rgb(0 0 0 / 0.88);
  --mrt-dim: rgb(0 0 0 / 0.45);
  --mrt-soft: rgb(0 0 0 / 0.03);
  --mrt-ring: rgb(0 0 0 / 0.06);
  --mrt-sel: rgb(0 0 0 / 0.06);
  --mrt-track: rgb(0 0 0 / 0.07);
  --mrt-on: #0060e2;
  --mrt-focus: rgb(0 96 226 / 0.7);
  --mrt-raise: 0 0 0 0.5px var(--mrt-ring), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --mrt-ok: #2fb36a;
  --mrt-up: #c0262d;
  --mrt-down: #1f8a4c;

  width: 100%;
  min-width: 0;
  padding: 16px 18px 14px;
  border-radius: 14px;
  background: var(--mrt-card);
  box-shadow: var(--mrt-raise);
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--mrt-text);
}
.dark .mrt,
[data-theme='dark'] .mrt {
  --mrt-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --mrt-text: rgb(255 255 255 / 0.62);
  --mrt-name: rgb(255 255 255 / 0.9);
  --mrt-dim: rgb(255 255 255 / 0.46);
  --mrt-soft: rgb(255 255 255 / 0.04);
  --mrt-ring: rgb(255 255 255 / 0.08);
  --mrt-sel: rgb(255 255 255 / 0.08);
  --mrt-track: rgb(255 255 255 / 0.1);
  --mrt-on: #4d8dff;
  --mrt-focus: rgb(77 141 255 / 0.8);
  --mrt-raise: 0 0 0 0.5px var(--mrt-ring), 0 1px 2px rgb(0 0 0 / 0.4);
  --mrt-up: #f87171;
  --mrt-down: #6fd49a;
}

.mrt-head { display: flex; height: 24px; align-items: center; gap: 12px; }
.mrt-title { flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 500; color: var(--mrt-strong); }
.mrt-env {
  display: inline-flex;
  min-width: 0;
  max-width: 50%;
  height: 24px;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--mrt-soft);
  box-shadow: inset 0 0 0 0.5px var(--mrt-ring);
  font-size: 12px;
  color: var(--mrt-name);
}
.mrt-env-dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mrt-ok);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--mrt-ok) 18%, transparent);
}

.mrt-top { display: flex; align-items: flex-start; gap: 12px; margin-top: 14px; }
.mrt-cost { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 2px; }
.mrt-label { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 0; font-size: 12px; color: var(--mrt-dim); }
.mrt-quiet::before { content: '·'; margin-right: 8px; }
.mrt-delta {
  padding: 0 6px;
  border-radius: 5px;
  background: rgb(31 168 85 / 0.1);
  font-weight: 500;
  color: #1a7f45;
}
.dark .mrt-delta { background: rgb(95 200 138 / 0.14); color: var(--mrt-down); }
.mrt-delta[data-up] { background: color-mix(in srgb, var(--mrt-up) 14%, transparent); color: var(--mrt-up); }
.mrt-price { display: flex; align-items: baseline; gap: 6px; margin: 0; }
.mrt-price b { font-size: 22px; line-height: 30px; font-weight: 500; letter-spacing: -0.44px; color: var(--mrt-strong); }
.mrt-price span { font-size: 12px; color: var(--mrt-dim); }

.mrt-strategies { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px; }
.mrt-strategy {
  display: inline-flex;
  max-width: 9rem;
  height: 26px;
  align-items: center;
  padding: 0 10px;
  border-radius: 6px;
  color: var(--mrt-text);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.mrt-strategy:hover, .mrt-strategy[aria-checked='true'] { color: var(--mrt-strong); }
.mrt-strategy[aria-checked='true'] { background: var(--mrt-sel); }

.mrt-flow { position: relative; margin-top: 14px; }
.mrt-halo, .mrt-line, .mrt-hit { fill: none; stroke-linecap: round; }
.mrt-halo { stroke-opacity: 0.11; transition: stroke-width 250ms ease; }
.mrt-line { stroke-width: 1.25; stroke-opacity: 0.38; }
.mrt-hit { stroke: transparent; stroke-width: 14; pointer-events: stroke; }
.mrt-end { stroke: var(--mrt-card); stroke-width: 1.5; }
.mrt-gate { fill: var(--mrt-card); stroke: var(--mrt-dim); stroke-width: 1.5; }
.mrt-lane, .mrt-light { transition: opacity 200ms ease; }
.mrt-lane[data-dim], .mrt-light[data-dim] { opacity: 0.35; }
.mrt-light {
  position: absolute;
  inset: 0 0 auto;
  pointer-events: none;
  filter: drop-shadow(0 0 2.5px color-mix(in srgb, var(--mrt-c) 70%, transparent));
}
.mrt-light > span { position: absolute; inset: 0; overflow: hidden; mask-repeat: no-repeat; -webkit-mask-repeat: no-repeat; }
.mrt-streak {
  position: absolute;
  top: -30px;
  left: 0;
  width: 36px;
  height: 60px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--mrt-c) 14%, transparent) 0.75px, color-mix(in srgb, var(--mrt-c) 26%, transparent) 2.25px, color-mix(in srgb, var(--mrt-c) 36%, transparent) 3.75px, color-mix(in srgb, var(--mrt-c) 45%, transparent) 5.25px, color-mix(in srgb, var(--mrt-c) 53%, transparent) 6.75px, color-mix(in srgb, var(--mrt-c) 60%, transparent) 8.25px, color-mix(in srgb, var(--mrt-c) 65%, transparent) 9.75px, color-mix(in srgb, var(--mrt-c) 70%, transparent) 11.25px, color-mix(in srgb, var(--mrt-c) 74%, transparent) 12.75px, color-mix(in srgb, var(--mrt-c) 78%, transparent) 14.25px, color-mix(in srgb, var(--mrt-c) 81%, transparent) 15.75px, color-mix(in srgb, var(--mrt-c) 84%, transparent) 17.25px, color-mix(in srgb, var(--mrt-c) 84%, transparent) 18.75px, color-mix(in srgb, var(--mrt-c) 81%, transparent) 20.25px, color-mix(in srgb, var(--mrt-c) 78%, transparent) 21.75px, color-mix(in srgb, var(--mrt-c) 74%, transparent) 23.25px, color-mix(in srgb, var(--mrt-c) 70%, transparent) 24.75px, color-mix(in srgb, var(--mrt-c) 65%, transparent) 26.25px, color-mix(in srgb, var(--mrt-c) 60%, transparent) 27.75px, color-mix(in srgb, var(--mrt-c) 53%, transparent) 29.25px, color-mix(in srgb, var(--mrt-c) 45%, transparent) 30.75px, color-mix(in srgb, var(--mrt-c) 36%, transparent) 32.25px, color-mix(in srgb, var(--mrt-c) 26%, transparent) 33.75px, color-mix(in srgb, var(--mrt-c) 14%, transparent) 35.25px, transparent);
  transform-origin: 0 50%;
}

.mrt-names { position: absolute; top: 0; right: 0; margin: 0; padding: 0; list-style: none; }
.mrt-name {
  position: absolute;
  right: 0;
  left: 0;
  display: flex;
  height: 22px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--mrt-name);
  transition: opacity 200ms ease;
}
.mrt-name[data-dim], .mrt-row[data-dim] { opacity: 0.4; }
.mrt-logo { display: inline-grid; flex-shrink: 0; width: 16px; height: 16px; place-items: center; }

.mrt-table { width: 100%; margin-top: 14px; table-layout: fixed; border-collapse: collapse; }
.mrt-table caption { caption-side: top; }
.mrt-table thead th { height: 28px; padding: 0 0 0 12px; text-align: end; font-size: 11px; font-weight: 400; color: var(--mrt-dim); }
.mrt-table thead th.mrt-routes { padding: 0; text-align: start; font-size: 13px; font-weight: 500; color: var(--mrt-strong); }
.mrt-table tbody th { height: 32px; padding: 0; text-align: start; font-weight: 400; }
.mrt-table tbody td { padding: 0 0 0 12px; text-align: end; font-size: 12px; color: var(--mrt-name); }
.mrt-model { display: flex; min-width: 0; align-items: center; gap: 8px; font-size: 13px; color: var(--mrt-name); }
.mrt-share { display: inline-flex; align-items: center; gap: 8px; }
.mrt-row { transition: opacity 200ms ease; }
.mrt-bar { position: relative; display: inline-block; width: 28px; height: 4px; overflow: hidden; border-radius: 2px; background: var(--mrt-track); }
.mrt-bar > span { position: absolute; inset: 0 auto 0 0; border-radius: inherit; }

.mrt-fallback {
  display: flex;
  min-height: 42px;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--mrt-soft);
  box-shadow: inset 0 0 0 0.5px var(--mrt-ring);
}
.mrt-fb-label { flex-shrink: 0; font-weight: 500; color: var(--mrt-strong); }
.mrt-fb-rule { display: flex; min-width: 0; flex: 1; align-items: center; justify-content: flex-end; gap: 6px; font-size: 12px; color: var(--mrt-dim); transition: opacity 200ms ease; }
.mrt-fb-rule[data-off] { opacity: 0.5; }
.mrt-arrow { display: inline-grid; flex-shrink: 0; width: 14px; height: 14px; place-items: center; }
.mrt-switch {
  position: relative;
  flex-shrink: 0;
  width: 28px;
  height: 16px;
  border-radius: 999px;
  background: var(--mrt-track);
  cursor: pointer;
  transition: background-color 180ms ease;
}
.mrt-switch > span {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mrt-switch[aria-checked='true'] { background: var(--mrt-on); }
.mrt-switch[aria-checked='true'] > span { transform: translateX(12px); }

.mrt-pick {
  display: inline-flex;
  max-width: 100%;
  height: 26px;
  align-items: center;
  gap: 6px;
  padding: 0 6px 0 7px;
  border-radius: 7px;
  background: var(--mrt-card);
  box-shadow: var(--mrt-raise);
  font-size: 12px;
  color: var(--mrt-name);
  cursor: pointer;
}
.mrt-pick:disabled { cursor: default; }
.mrt-pick-chev { flex-shrink: 0; width: 12px; height: 12px; color: var(--mrt-dim); }
.mrt-menu {
  position: absolute;
  z-index: 30;
  bottom: calc(100% + 6px);
  left: 0;
  width: max-content;
  min-width: 100%;
  max-width: 18rem;
  padding: 4px;
  border-radius: 10px;
  background: var(--mrt-card);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 2px 6px -1px rgb(0 0 0 / 0.06), 0 14px 32px -8px rgb(0 0 0 / 0.18);
  outline: none;
  transform-origin: bottom left;
}
.dark .mrt-menu { background: #232326; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 16px 40px -8px rgb(0 0 0 / 0.7); }
.mrt-menu-head { margin: 0; padding: 4px 8px; font-size: 11px; color: var(--mrt-dim); }
.mrt-opt {
  display: flex;
  height: 30px;
  align-items: center;
  gap: 8px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--mrt-name);
  cursor: pointer;
}
.mrt-opt-cost { flex-shrink: 0; color: var(--mrt-dim); }
.mrt-opt[data-cursor] { background: var(--mrt-sel); }
.mrt-opt[data-ring] { outline: 2px solid var(--mrt-focus); outline-offset: -2px; }
.mrt-opt-check { flex-shrink: 0; width: 14px; height: 13px; visibility: hidden; color: var(--mrt-on); }
.mrt-opt[aria-selected='true'] .mrt-opt-check { visibility: visible; }
.mrt-menu-enter-active, .mrt-menu-leave-active { transition: opacity 140ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1); }
.mrt-menu-enter-from, .mrt-menu-leave-to { opacity: 0; transform: scale(0.97) translateY(2px); }

.mrt-foot { display: flex; height: 30px; align-items: center; gap: 8px; margin-top: 14px; }
.mrt-status { display: flex; flex: 1; min-width: 0; align-items: center; gap: 8px; margin: 0; font-size: 12px; color: var(--mrt-dim); }
.mrt-status-dot { flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; background: var(--mrt-ok); }
.mrt-status-dot[data-status='dirty'] { background: #e8b000; }
.mrt-status-dot[data-status='deploying'] { background: var(--mrt-on); animation: mrt-blink 1s ease-in-out infinite; }
.mrt-revert {
  height: 30px;
  padding: 0 12px;
  border-radius: 8px;
  color: var(--mrt-text);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.mrt-revert:hover { background: var(--mrt-sel); color: var(--mrt-strong); }
.mrt-deploy {
  display: inline-flex;
  flex-shrink: 0;
  height: 30px;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--mrt-strong);
  color: var(--mrt-card);
  cursor: pointer;
  transition: opacity 160ms ease;
}
.dark .mrt-deploy { color: #000; }
.mrt-deploy[aria-disabled='true'] { opacity: 0.35; cursor: default; }
.mrt-spin {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  border-top-color: transparent;
  animation: mrt-rot 700ms linear infinite;
}
@keyframes mrt-rot { to { transform: rotate(360deg); } }
@keyframes mrt-blink { 50% { opacity: 0.3; } }

.mrt button:focus { outline: none; }
.mrt button:focus-visible { outline: 2px solid var(--mrt-focus); outline-offset: 2px; }
.mrt [role='radio']:focus-visible { outline-offset: -2px; }

@container (max-width: 440px) {
  .mrt-top { flex-direction: column; }
  .mrt-strategies { justify-content: flex-start; }
  .mrt-p95 { display: none; }
}
@container (max-width: 380px) {
  .mrt-pick-name { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .mrt * { transition: none !important; animation: none !important; }
}
</style>
