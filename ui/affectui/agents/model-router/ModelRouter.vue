<script lang="ts">
import type { RouterModel, RouterPolicy, RouterStrategy } from './router'

export type { RouterModel, RouterPolicy, RouterStrategy } from './router'

const LANE = 30
const PAD = 22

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
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import ModelRouterPicker from './ModelRouterPicker.vue'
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

function update(p: RouterPolicy) {
  draft.value = p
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
  // The parent already passed the saved policy back in
  if (props.version !== before) return
  liveState.value = policy
  versionState.value = (versionState.value ?? 0) + 1
}

// Shares and cost ease to their new values
const strategy = computed(() => props.strategies.find(s => s.id === draft.value.strategy))
const target = computed(() => sharesOf(props.models, strategy.value))
const liveShares = computed(() => sharesOf(props.models, props.strategies.find(s => s.id === liveState.value.strategy)))
const blend = (sh: number[]) => sh.reduce((n, s, i) => n + (s / 100) * (props.models[i]?.cost ?? 0), 0)
const liveCost = computed(() => blend(liveShares.value))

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
  if (draft.value.strategy !== liveState.value.strategy && delta.value !== 0) return null
  return dirty.value ? 'Same as live' : 'Live policy'
})

// Hover brings one model forward everywhere
const hovered = ref<string | null>(null)
const dim = (id: string) => hovered.value !== null && hovered.value !== id

// Flow geometry follows the container's width
const flowEl = ref<HTMLElement>()
const width = ref(280)
let ro: ResizeObserver | undefined
const H = computed(() => Math.max(1, props.models.length) * LANE + PAD * 2)
const laneY = (i: number) => PAD + LANE / 2 + i * LANE
const cy = computed(() => H.value / 2)
const lanes = computed(() => {
  const w = width.value
  const gx = 6
  const x1 = Math.max(40, w * 0.27)
  const x2 = Math.max(x1 + 30, w * 0.47)
  const xe = w - 6
  return props.models.map((m, i) => {
    const y = laneY(i)
    const mx = (x1 + x2) / 2
    return {
      id: m.id,
      color: colorOf(m, i),
      y,
      xe,
      d: `M${gx},${cy.value} H${x1} C${mx},${cy.value} ${mx},${y} ${x2},${y} H${xe}`,
    }
  })
})
// More streaks for a bigger share
const streaks = (share: number) => Math.max(1, Math.min(5, Math.round(share / 14)))
const STREAK_S = 2.6

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (flowEl.value) {
    width.value = flowEl.value.clientWidth || width.value
    ro = new ResizeObserver(([e]) => (width.value = Math.max(80, e!.contentRect.width)))
    ro.observe(flowEl.value)
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
})

const status = computed(() => (deploying.value ? 'deploying' : dirty.value ? 'dirty' : 'live'))
const statusText = computed(() => {
  const v = versionState.value != null ? `Policy v${versionState.value}` : 'Policy'
  if (status.value === 'deploying') return `Deploying v${(versionState.value ?? 0) + 1}…`
  if (status.value === 'dirty') return `${v} · Unsaved changes`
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
  <section class="mrt @container w-full min-w-0 rounded-xl bg-default p-[22px] text-[13px] leading-5 text-default ring ring-default" :aria-labelledby="`${uid}-t`">
    <header class="flex items-center gap-3">
      <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <span v-if="environment" class="mrt-env" :title="environment">
        <span class="mrt-env-dot" aria-hidden="true" />
        <span class="truncate">{{ environment }}</span>
      </span>
    </header>

    <div class="mrt-top mt-6 flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <p class="m-0 flex h-[18px] items-center gap-2 text-xs/5 text-dimmed">
          <span>Blended cost</span>
          <template v-if="costNote">
            <span aria-hidden="true">·</span><span>{{ costNote }}</span>
          </template>
          <span v-else class="mrt-delta" :data-up="delta > 0 || undefined">{{ delta > 0 ? '+' : '−' }}{{ Math.abs(delta) }}% vs live</span>
        </p>
        <p class="m-0 mt-1.5 flex items-baseline gap-1.5">
          <span class="text-[22px] leading-[30px] font-medium tracking-[-0.02em] text-highlighted tabular-nums">${{ cost.toFixed(4) }}</span>
          <span class="text-xs/5 text-dimmed">/ 1K tokens</span>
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

    <p v-if="!models.length" class="m-0 py-10 text-center text-muted">
      No models to route to
    </p>

    <template v-else>
      <!-- The flow is decoration; the table carries the numbers -->
      <div class="mt-3 flex items-stretch" aria-hidden="true" @mouseleave="hovered = null">
        <div ref="flowEl" class="min-w-0 flex-1">
          <svg :width="width" :height="H" :viewBox="`0 0 ${width} ${H}`" class="block overflow-visible">
            <defs>
              <filter :id="`${uid}-blur`" x="-20%" y="-200%" width="140%" height="500%">
                <feGaussianBlur stdDeviation="1.6" />
              </filter>
            </defs>
            <g v-for="(l, i) in lanes" :key="l.id" class="mrt-lane" :data-dim="dim(l.id) || undefined" :data-hover="hovered === l.id || undefined" @mouseenter="hovered = l.id">
              <path :d="l.d" class="mrt-halo" :stroke="l.color" :stroke-width="2 + (shown[i] ?? 0) * 0.28 + (hovered === l.id ? 8 : 0)" />
              <path :d="l.d" class="mrt-line" :stroke="l.color" />
              <g v-if="!reduced" :filter="`url(#${uid}-blur)`">
                <path
                  v-for="k in streaks(target[i] ?? 0)"
                  :key="k"
                  :d="l.d"
                  pathLength="100"
                  class="mrt-streak"
                  :stroke="l.color"
                  :style="{ animationDelay: `${-((k - 1) / streaks(target[i] ?? 0)) * STREAK_S - i * 0.37}s`, animationDuration: `${STREAK_S}s` }"
                />
              </g>
              <path :d="l.d" class="mrt-hit" @mouseenter="hovered = l.id" />
              <circle :cx="l.xe" :cy="l.y" r="3.5" :fill="l.color" />
            </g>
            <circle cx="6" :cy="cy" r="4.5" class="mrt-gate" />
          </svg>
        </div>
        <ul class="mrt-names m-0 list-none p-0" :style="{ paddingTop: `${PAD}px` }">
          <li
            v-for="(m, i) in models"
            :key="m.id"
            class="mrt-name"
            :data-dim="dim(m.id) || undefined"
            :title="m.provider ? `${m.name} · ${m.provider}` : m.name"
            @mouseenter="hovered = m.id"
          >
            <span class="mrt-logo"><slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-4" :style="{ color: m.logoColor }" /><span v-else class="size-2 rounded-full" :style="{ background: colorOf(m, i) }" /></slot></span>
            <span class="truncate">{{ m.name }}</span>
          </li>
        </ul>
      </div>

      <table class="mrt-table mt-4 w-full table-fixed border-collapse" @mouseleave="hovered = null">
        <caption class="sr-only">Routes</caption>
        <thead>
          <tr class="text-[11px] leading-5 text-dimmed">
            <th scope="col" class="h-8 text-start align-middle text-[13px] font-medium text-highlighted"><span aria-hidden="true">Routes</span><span class="sr-only">Model</span></th>
            <th scope="col" class="h-8 w-[5.5rem] pe-2 text-end font-normal">Share</th>
            <th scope="col" class="mrt-p95 h-8 w-16 px-2 text-end font-normal">p95</th>
            <th scope="col" class="h-8 w-[4.5rem] ps-2 text-end font-normal">$ / 1K</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(m, i) in models" :key="m.id" class="mrt-row" :data-dim="dim(m.id) || undefined" @mouseenter="hovered = m.id">
            <th scope="row" class="h-8 text-start font-normal text-highlighted">
              <span class="flex min-w-0 items-center gap-2.5" :title="m.provider ? `${m.name} · ${m.provider}` : m.name">
                <span class="mrt-logo"><slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-4" :style="{ color: m.logoColor }" /><span v-else class="size-2 rounded-full" :style="{ background: colorOf(m, i) }" /></slot></span>
                <span class="truncate text-[13px]">{{ m.name }}</span>
              </span>
            </th>
            <td class="pe-2 text-end">
              <span class="inline-flex items-center gap-2.5">
                <span class="mrt-bar" aria-hidden="true"><span :style="{ width: `${shown[i] ?? 0}%`, background: colorOf(m, i) }" /></span>
                <span class="w-9 text-xs/5 text-highlighted tabular-nums">{{ shownPct[i] }}%</span>
              </span>
            </td>
            <td class="mrt-p95 px-2 text-end text-xs/5 whitespace-nowrap text-highlighted tabular-nums">{{ m.p95.toFixed(2) }} s</td>
            <td class="ps-2 text-end text-xs/5 text-highlighted tabular-nums">${{ m.cost.toFixed(4) }}</td>
          </tr>
        </tbody>
      </table>

      <div v-if="models.length > 1" class="mrt-fallback mt-3">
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
              <slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-4" :style="{ color: m.logoColor }" /></slot>
            </template>
          </ModelRouterPicker>
          <UIcon name="i-lucide-arrow-right" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
          <ModelRouterPicker
            :model-value="draft.fallback.to"
            :options="models"
            label="Fall back to"
            heading="Fall back to"
            :disabled="!draft.fallback.enabled"
            @update:model-value="setFallback({ to: $event })"
          >
            <template #logo="{ model: m }">
              <slot name="logo" :model="m"><UIcon v-if="m.logo" :name="m.logo" class="size-4" :style="{ color: m.logoColor }" /></slot>
            </template>
          </ModelRouterPicker>
        </div>
      </div>
    </template>

    <footer class="mt-4 flex min-h-9 items-center gap-3">
      <p class="m-0 flex min-w-0 flex-1 items-center gap-2 text-xs/5 text-muted" role="status" aria-live="polite">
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
        {{ deploying ? 'Deploying' : 'Deploy policy' }}
      </button>
    </footer>
  </section>
</template>

<style>
.mrt {
  --mrt-on: #0a66e8;
  --mrt-halo: 0.13;
  --mrt-track: #efefef;
}
.dark .mrt,
[data-theme='dark'] .mrt {
  --mrt-on: #4a8df8;
  --mrt-halo: 0.16;
  --mrt-track: #333336;
}
.mrt-env {
  display: inline-flex;
  min-width: 0;
  max-width: 50%;
  align-items: center;
  gap: 0.375rem;
  height: 1.5rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  font-size: 12px;
  color: var(--ui-text-highlighted);
}
.dark .mrt-env { background: var(--ui-bg-muted); box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.mrt-env-dot {
  flex-shrink: 0;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
  background: #22c55e;
  box-shadow: 0 0 0 3px color-mix(in oklab, #22c55e 20%, transparent);
}
.mrt-delta {
  padding: 0 0.375rem;
  border-radius: 0.3125rem;
  background: color-mix(in oklab, #22c55e 14%, transparent);
  font-size: 12px;
  line-height: 1.25rem;
  font-weight: 500;
  color: #15803d;
}
.mrt-delta[data-up] { background: color-mix(in oklab, #ef4444 12%, transparent); color: #c0262d; }
.dark .mrt-delta { color: #6fd398; }
.dark .mrt-delta[data-up] { color: #f87171; }

.mrt-strategies { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.25rem; }
.mrt-strategy {
  display: inline-flex;
  max-width: 9rem;
  align-items: center;
  height: 1.625rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  font-size: 13px;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.mrt-strategy:hover { color: var(--ui-text-highlighted); }
.mrt-strategy[aria-checked='true'] { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.dark .mrt-strategy[aria-checked='true'] { background: var(--ui-bg-accented); }

.mrt-halo, .mrt-line, .mrt-streak, .mrt-hit { fill: none; stroke-linecap: round; }
.mrt-halo { stroke-opacity: var(--mrt-halo); transition: stroke-opacity 200ms ease, stroke-width 250ms ease; }
.mrt-line { stroke-width: 1.25; stroke-opacity: 0.45; }
.mrt-hit { stroke: transparent; stroke-width: 14; pointer-events: stroke; }
.mrt-streak {
  stroke-width: 3.5;
  stroke-dasharray: 13 87;
  stroke-dashoffset: 13;
  opacity: 0;
  animation-name: mrt-streak;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}
.mrt-gate { fill: var(--ui-bg); stroke: var(--ui-text-dimmed); stroke-width: 1.5; }
.mrt-lane { transition: opacity 200ms ease; }
.mrt-lane[data-dim] { opacity: 0.35; }
.mrt-lane[data-hover] .mrt-halo { stroke-opacity: calc(var(--mrt-halo) * 1.4); }
@keyframes mrt-streak {
  0% { stroke-dashoffset: 13; opacity: 0; }
  20% { opacity: 1; }
  75% { opacity: 1; }
  100% { stroke-dashoffset: -87; opacity: 0; }
}

.mrt-names { flex: 0 0 40%; min-width: 0; padding-inline-start: 0.625rem; }
.mrt-name {
  display: flex;
  height: 30px;
  align-items: center;
  gap: 0.625rem;
  font-size: 12px;
  color: var(--ui-text-highlighted);
  transition: opacity 200ms ease;
}
.mrt-name[data-dim], .mrt-row[data-dim] { opacity: 0.4; }
.mrt-logo { display: inline-grid; place-items: center; flex-shrink: 0; width: 1rem; height: 1rem; }

.mrt-table caption { caption-side: top; }
.mrt-row { transition: opacity 200ms ease; }
.mrt-bar {
  position: relative;
  display: inline-block;
  width: 1.75rem;
  height: 4px;
  border-radius: 999px;
  background: var(--mrt-track);
  overflow: hidden;
}
.mrt-bar > span { position: absolute; inset: 0 auto 0 0; border-radius: inherit; }

.mrt-fallback {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  min-height: 2.625rem;
  padding: 0.375rem 0.5rem 0.375rem 0.625rem;
  border-radius: 0.625rem;
  background: var(--ui-bg-muted);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}
.dark .mrt-fallback { background: color-mix(in oklab, var(--ui-bg-muted) 60%, var(--ui-bg)); box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.mrt-fb-label { flex-shrink: 0; font-size: 13px; font-weight: 500; color: var(--ui-text-highlighted); }
.mrt-fb-rule { display: flex; min-width: 0; flex: 1; align-items: center; justify-content: flex-end; gap: 0.5rem; transition: opacity 200ms ease; }
.mrt-fb-rule[data-off] { opacity: 0.5; }
.mrt-switch {
  position: relative;
  flex-shrink: 0;
  width: 1.75rem;
  height: 1rem;
  border-radius: 999px;
  background: var(--ui-bg-accented);
  cursor: pointer;
  transition: background-color 180ms ease;
}
.mrt-switch > span {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mrt-switch[aria-checked='true'] { background: var(--mrt-on); }
.mrt-switch[aria-checked='true'] > span { transform: translateX(0.75rem); }

.mrt-pick {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 0.375rem;
  height: 1.625rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  font-size: 12px;
  color: var(--ui-text-highlighted);
  cursor: pointer;
}
.mrt-pick:hover:not(:disabled) { box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.mrt-pick:disabled { cursor: default; }
.dark .mrt-pick { background: var(--ui-bg); box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.mrt-menu {
  position: absolute;
  z-index: 30;
  bottom: calc(100% + 0.375rem);
  left: 0;
  width: max-content;
  min-width: 100%;
  max-width: 18rem;
  padding: 0.25rem 0 0.375rem;
  border-radius: 0.75rem;
  background: var(--ui-bg);
  box-shadow: 0 10px 30px -8px rgb(0 0 0 / 0.16), 0 0 0 1px var(--ui-border);
  outline: none;
  transform-origin: bottom left;
}
.dark .mrt-menu { background: var(--ui-bg-muted); box-shadow: 0 10px 30px -8px rgb(0 0 0 / 0.6), 0 0 0 1px var(--ui-border-accented); }
.mrt-opt {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 1.875rem;
  margin: 0 0.25rem;
  padding: 0 0.5rem;
  border-radius: 0.375rem;
  font-size: 12px;
  color: var(--ui-text-highlighted);
  cursor: pointer;
}
.mrt-opt[data-cursor] { background: var(--ui-bg-elevated); }
.mrt-opt-check { visibility: hidden; color: var(--mrt-on); }
.mrt-opt[aria-selected='true'] .mrt-opt-check { visibility: visible; }
.mrt-menu-enter-active, .mrt-menu-leave-active { transition: opacity 140ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1); }
.mrt-menu-enter-from, .mrt-menu-leave-to { opacity: 0; transform: scale(0.97) translateY(2px); }

.mrt-status-dot { flex-shrink: 0; width: 0.4375rem; height: 0.4375rem; border-radius: 999px; background: #22c55e; }
.mrt-status-dot[data-status='dirty'] { background: #e6b000; }
.mrt-status-dot[data-status='deploying'] { background: var(--mrt-on); animation: mrt-blink 1s ease-in-out infinite; }
.mrt-revert {
  height: 2rem;
  padding: 0 0.625rem;
  border-radius: 0.5rem;
  font-size: 13px;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.mrt-revert:hover { color: var(--ui-text-highlighted); background: var(--ui-bg-elevated); }
.mrt-deploy {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
  height: 2.25rem;
  padding: 0 0.75rem;
  border-radius: 0.5rem;
  background: var(--ui-bg-inverted);
  font-size: 13px;
  color: var(--ui-text-inverted);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.mrt-deploy[aria-disabled='true'] { background: var(--ui-bg-accented); color: var(--ui-text-muted); cursor: default; }
.dark .mrt-deploy[aria-disabled='true'] { background: #48484b; color: #8a8a8e; }
:root:not(.dark) .mrt-deploy[aria-disabled='true'] { background: #a8a8a8; color: #f1f1f1; }
.mrt-spin {
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 999px;
  border: 1.5px solid currentColor;
  border-top-color: transparent;
  animation: mrt-rot 700ms linear infinite;
}
@keyframes mrt-rot { to { transform: rotate(360deg); } }
@keyframes mrt-blink { 50% { opacity: 0.4; } }

.mrt button:focus { outline: none; }
.mrt button:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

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
