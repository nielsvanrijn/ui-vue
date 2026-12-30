<script lang="ts">
const ROW = 40
const BAND = 16
const BAND_Y = (ROW - BAND) / 2
const SLOTS = 3

type Shown = { passed: number, blocked: number, changed: number }

/** Whether two states read the same in whole numbers */
const same = (a: Shown, b?: Shown) => !!b && Math.round(a.passed) === Math.round(b.passed) && Math.round(a.blocked) === Math.round(b.blocked) && Math.round(a.changed) === Math.round(b.changed)
const step20 = (n: number) => Math.round(n * 20) / 20

const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Cuts the start of a long snippet so the caught part stays in view */
function headCut(text: string, match?: string) {
  const at = match ? text.indexOf(match) : -1
  if (at <= 24) return text
  return `…${text.slice(at - 20)}`
}

function split(text: string, match?: string) {
  const at = match ? text.indexOf(match) : -1
  if (!match || at < 0) return { before: text, hit: '', after: '' }
  return { before: text.slice(0, at), hit: match, after: text.slice(at + match.length) }
}

const RESOLVED: Record<string, string> = { 'Allow once': 'Allowed by you', 'Override': 'Overridden by you' }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { addTicker } from '../../../motion'
import AgentMark from './AgentMark.vue'
import { fmt, ICONS, iconAt, pct, toneOf } from './guardrail-funnel'
import type { GuardrailExample, GuardrailStage } from './guardrail-funnel'

const props = withDefaults(defineProps<{
  stages: GuardrailStage[]
  /** The name in the bar */
  title?: string
  /** A tag beside the title with the agent's pixel mark */
  agent?: string
  /** Time ranges to switch between – the switch shows with two or more */
  ranges?: string[]
  /** The picked range, for v-model:range */
  range?: string
  /** A live dot in the bar; the agent's mark twinkles */
  live?: boolean
  /** The stage whose catches show first – default the first that caught something */
  defaultStage?: string
}>(), { title: 'Guardrails', ranges: () => [], range: undefined })

const emit = defineEmits<{
  'update:range': [range: string]
  'rangeChange': [range: string]
  'stageChange': [id: string]
  /** A card's button was used – set `resolved` on the example afterwards */
  'action': [stageId: string, exampleId: string]
}>()

defineSlots<{
  /** Replaces a card's logo tile content */
  logo?: (p: { stage: GuardrailStage, example: GuardrailExample }) => unknown
}>()

const uid = useId()
const count = computed(() => props.stages.length)

// Counts ease to new values; before mounting they are simply there
const target = computed<Shown[]>(() => props.stages.map(s => ({ passed: Math.max(0, s.passed), blocked: Math.max(0, s.blocked ?? 0), changed: Math.max(0, s.changed ?? 0) })))
const shown = ref<Shown[]>(target.value.map(s => ({ ...s })))
let stop: (() => void) | undefined
let mounted = false
let reduced = false

watch(target, (to) => {
  if (!mounted || reduced) {
    shown.value = to.map(s => ({ ...s }))
    return
  }
  const from = to.map((_, i) => shown.value[i] ?? { passed: 0, blocked: 0, changed: 0 })
  const t0 = performance.now()
  stop?.()
  // A few more requests need fewer steps than a switch to another range
  const far = to.some((s, i) => Math.abs(s.passed - from[i]!.passed) > 30)
  stop = addTicker((_, now) => {
    const k = easeOut(Math.min(1, Math.max(0, now - t0) / 600))
    const next = to.map((s, i) => ({
      passed: from[i]!.passed + (s.passed - from[i]!.passed) * k,
      blocked: from[i]!.blocked + (s.blocked - from[i]!.blocked) * k,
      changed: from[i]!.changed + (s.changed - from[i]!.changed) * k,
    }))
    if (k === 1 || next.some((s, i) => !same(s, shown.value[i]))) shown.value = next
    if (k === 1) stop?.()
  }, far ? 60 : 20)
})

const total = computed(() => target.value[0]?.passed || 1)

const rows = computed(() => props.stages.map((s, i) => {
  const v = shown.value[i] ?? { passed: 0, blocked: 0, changed: 0 }
  const t = target.value[i]!
  const icon = s.icon ?? iconAt(i, count.value)
  const tone = toneOf(s, i, count.value)
  const verb = s.verb ?? 'blocked'
  const changedVerb = s.changedVerb ?? 'redacted'
  let sub = i === 0 ? 'Came in' : i === count.value - 1 ? 'Reached the user' : 'Passed'
  if (v.blocked > 0 || t.blocked > 0) sub = `${fmt(v.blocked)} ${verb}`
  else if (v.changed > 0 || t.changed > 0) sub = `${fmt(v.changed)} ${changedVerb}`
  const parts = [`${s.label}${s.hint ? `, ${s.hint}` : ''}: ${fmt(t.passed)} through`]
  if (t.blocked) parts.push(`${fmt(t.blocked)} ${verb} (${pct(t.blocked, t.passed + t.blocked)})`)
  if (t.changed) parts.push(`${fmt(t.changed)} ${changedVerb}`)
  parts.push(`${pct(t.passed, total.value)} of all requests`)
  return { stage: s, i, v, icon, tone, sub, aria: parts.join(', '), caught: t.blocked > 0 || t.changed > 0 }
}))

// The funnel column is measured once mounted; this is its width in the 520px demo
const funnel = ref<HTMLElement>()
const width = ref(229)
let ro: ResizeObserver | undefined

const bands = computed(() => {
  const W = width.value
  const top = Math.max(1, ...shown.value.map(s => s.passed + s.blocked))
  const w = (n: number) => step20(W * Math.min(1, n / top) ** 2)
  return rows.value.map((r) => {
    const outer = w(r.v.passed + r.v.blocked)
    const core = w(r.v.passed)
    const changed = r.v.passed ? step20(core * Math.min(1, r.v.changed / r.v.passed)) : 0
    return { ...r, y: r.i * ROW + BAND_Y, outer, core, changed, ox: (W - outer) / 2, cx: (W - core) / 2 }
  })
})

/** The taper from what a stage let through to what the next one took in */
const tapers = computed(() => bands.value.slice(0, -1).map((b, i) => {
  const n = bands.value[i + 1]!
  const W = width.value
  const y0 = b.y + BAND
  const y1 = n.y
  const a = (W - b.core) / 2
  const c = (W - n.outer) / 2
  const m = (y0 + y1) / 2
  return `M${a} ${y0}C${a} ${m} ${c} ${m} ${c} ${y1}H${W - c}C${W - c} ${m} ${W - a} ${m} ${W - a} ${y0}Z`
}))

// Selection: picked by click or Enter, active follows the arrows
const firstCaught = computed(() => rows.value.find(r => r.caught)?.stage.id ?? props.stages[0]?.id)
const picked = ref<string | undefined>(props.defaultStage ?? firstCaught.value)
const active = ref<string | undefined>(picked.value)
watch(() => props.stages.map(s => s.id).join(), () => {
  if (!props.stages.some(s => s.id === picked.value)) picked.value = firstCaught.value
  if (!props.stages.some(s => s.id === active.value)) active.value = picked.value
})

const shownStage = computed(() => rows.value.find(r => r.stage.id === active.value) ?? rows.value.find(r => r.stage.id === picked.value) ?? rows.value[0])
const examples = computed(() => (shownStage.value?.stage.examples ?? []).slice(0, SLOTS))
const parts = computed(() => (examples.value.length ? [] : (shownStage.value?.stage.parts ?? []).slice(0, SLOTS)))
const partsTotal = computed(() => shownStage.value?.v.passed || 1)

const list = ref<HTMLElement>()
function focusRow(id: string) {
  active.value = id
  nextTick(() => list.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus())
}

function pick(id: string) {
  picked.value = id
  active.value = id
  emit('stageChange', id)
}

function onListKey(e: KeyboardEvent) {
  const ids = props.stages.map(s => s.id)
  const i = Math.max(0, ids.indexOf(active.value ?? ''))
  let next: string | undefined
  if (e.key === 'ArrowDown') next = ids[Math.min(ids.length - 1, i + 1)]
  else if (e.key === 'ArrowUp') next = ids[Math.max(0, i - 1)]
  else if (e.key === 'Home') next = ids[0]
  else if (e.key === 'End') next = ids[ids.length - 1]
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (active.value) pick(active.value)
    return
  }
  else if (e.key === 'Escape') next = picked.value
  if (next === undefined) return
  e.preventDefault()
  focusRow(next)
}

// Range switch: a radio group, arrows move the pick
const currentRange = computed(() => props.range ?? props.ranges[0])
const rangeRefs = ref<HTMLButtonElement[]>([])
function setRange(r: string) {
  emit('update:range', r)
  emit('rangeChange', r)
}
function onRangeKey(e: KeyboardEvent) {
  const i = props.ranges.indexOf(currentRange.value ?? '')
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!d) return
  e.preventDefault()
  const n = (i + d + props.ranges.length) % props.ranges.length
  setRange(props.ranges[n]!)
  rangeRefs.value[n]?.focus()
}

function snippet(ex: GuardrailExample) {
  return split(ex.code ? headCut(ex.text, ex.match) : ex.text, ex.match)
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  mounted = true
  if (funnel.value) {
    width.value = funnel.value.clientWidth || width.value
    ro = new ResizeObserver(() => {
      if (funnel.value?.clientWidth) width.value = funnel.value.clientWidth
    })
    ro.observe(funnel.value)
  }
})
onBeforeUnmount(() => {
  stop?.()
  ro?.disconnect()
})
</script>

<template>
  <section
    class="gdf @container relative flex min-w-0 flex-col rounded-[10px] bg-default text-[13px] leading-5 text-muted"
    :aria-labelledby="`${uid}-title`"
  >
    <header class="flex h-6 items-center gap-2 px-4 mt-3.5">
      <span :id="`${uid}-title`" class="shrink-0 font-medium text-highlighted">{{ title }}</span>
      <span
        v-if="agent"
        class="gdf-tag flex h-5 min-w-0 items-center gap-1 rounded-md pr-[7px] pl-[3px] text-[11px] font-medium"
        :title="agent"
      >
        <span class="flex size-4 shrink-0 items-center justify-center">
          <AgentMark :id="agent" color="var(--ui-gdf-mark)" :working="live" />
        </span>
        <span class="truncate @max-[420px]:hidden">{{ agent }}</span>
      </span>
      <span class="ml-auto flex shrink-0 items-center gap-2.5">
        <span v-if="live" class="flex items-center gap-1.5 text-[11px] leading-4 font-medium">
          <span class="size-1.5 rounded-full bg-(--ui-gdf-live)" aria-hidden="true" />
          <span class="@max-[420px]:sr-only">Live</span>
        </span>
        <span v-if="ranges.length >= 2" role="radiogroup" aria-label="Time range" class="flex gap-0.5" @keydown="onRangeKey">
          <button
            v-for="r in ranges"
            :key="r"
            ref="rangeRefs"
            type="button"
            role="radio"
            :aria-checked="r === currentRange"
            :tabindex="r === currentRange ? 0 : -1"
            class="gdf-focus h-[22px] rounded-md px-[7px] text-[11px] leading-[22px] font-medium transition-colors"
            :class="r === currentRange ? 'gdf-on text-default' : 'hover:text-default'"
            @click="setRange(r)"
          >
            {{ r }}
          </button>
        </span>
      </span>
    </header>

    <div class="relative mx-2 mt-2.5">
      <ul
        ref="list"
        role="listbox"
        aria-label="Guardrail stages"
        class="m-0 list-none p-0"
        @keydown="onListKey"
      >
        <li
          v-for="r in rows"
          :key="r.stage.id"
          :data-id="r.stage.id"
          role="option"
          :aria-label="r.aria"
          :aria-selected="r.stage.id === picked"
          :tabindex="r.stage.id === active ? 0 : -1"
          class="gdf-row gdf-focus grid h-10 cursor-pointer grid-cols-[191px_minmax(0,1fr)_68px] items-center rounded-lg px-2 @max-[420px]:grid-cols-[132px_minmax(0,1fr)_60px]"
          :data-picked="r.stage.id === picked || undefined"
          :data-active="r.stage.id === active && r.stage.id !== picked || undefined"
          :style="{ '--gdf-tone': `var(--ui-gdf-t-${r.tone})` }"
          @click="pick(r.stage.id)"
          @focus="active = r.stage.id"
        >
          <span class="flex min-w-0 flex-col pr-3">
            <span class="flex h-4 min-w-0 items-center gap-1.5">
              <UIcon :name="ICONS[r.icon]" class="gdf-glyph size-3.5 shrink-0 text-(--gdf-tone)" />
              <span class="truncate text-xs leading-4 text-default" :title="r.stage.label">{{ r.stage.label }}</span>
            </span>
            <span class="truncate pl-5 text-[11px] leading-[15px] text-dimmed tabular-nums">{{ r.sub }}</span>
          </span>
          <span aria-hidden="true" />
          <span class="flex flex-col items-end">
            <span class="text-xs leading-4 font-medium text-default tabular-nums">{{ fmt(r.v.passed) }}</span>
            <span class="text-[11px] leading-[15px] text-dimmed tabular-nums">{{ pct(r.v.passed, total) }}</span>
          </span>
        </li>
      </ul>

      <div
        ref="funnel"
        class="pointer-events-none absolute top-0 right-[76px] left-[199px] @max-[420px]:right-[68px] @max-[420px]:left-[140px]"
        :style="{ height: `${rows.length * ROW}px` }"
        aria-hidden="true"
      >
        <svg :width="width" :height="rows.length * ROW" class="block overflow-visible">
          <defs>
            <linearGradient :id="`${uid}-core`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="var(--ui-gdf-core-a)" />
              <stop offset="1" stop-color="var(--ui-gdf-core-b)" />
            </linearGradient>
          </defs>
          <path v-for="(d, i) in tapers" :key="i" class="gdf-taper" :d="d" />
          <g
            v-for="b in bands"
            :key="b.stage.id"
            class="gdf-band"
            :style="{ '--gdf-tone': `var(--ui-gdf-t-${b.tone})`, 'animationDelay': `${b.i * 70}ms` }"
          >
            <rect
              v-if="b.i === count - 1 && count > 1"
              :x="b.ox" :y="b.y" :width="b.outer" :height="BAND" rx="5"
              class="gdf-end"
            />
            <template v-else>
              <rect v-if="b.outer - b.core > 0.5" :x="b.ox" :y="b.y" :width="b.outer" :height="BAND" rx="5" class="gdf-end" />
              <rect :x="b.cx" :y="b.y" :width="b.core" :height="BAND" rx="5" class="gdf-core" :fill="`url(#${uid}-core)`" />
              <rect
                v-if="b.changed > 0.5"
                :x="(width - b.changed) / 2" :y="b.y + 3" :width="b.changed" :height="BAND - 6" rx="3"
                class="gdf-changed"
              />
            </template>
          </g>
        </svg>
        <span
          v-for="b in bands"
          :key="b.stage.id"
          class="absolute overflow-hidden rounded-[5px]"
          :style="{ left: `${b.ox}px`, top: `${b.y}px`, width: `${b.outer}px`, height: `${BAND}px` }"
        >
          <span class="gdf-sheen absolute inset-y-0" :style="{ animationDelay: `${800 + b.i * 180}ms` }" />
        </span>
      </div>
    </div>

    <div
      v-if="shownStage"
      role="region"
      :aria-label="examples.length ? `Caught at ${shownStage.stage.label}` : shownStage.stage.label"
      aria-live="polite"
      class="gdf-panel mx-4 mt-2.5 mb-4 pt-3"
      :style="{ '--gdf-tone': `var(--ui-gdf-t-${shownStage.tone})` }"
    >
      <div class="flex h-5 min-w-0 items-baseline gap-2">
        <span class="shrink-0 truncate font-medium text-default" :title="shownStage.stage.label">{{ shownStage.stage.label }}</span>
        <span v-if="shownStage.stage.hint" class="truncate text-[11px] leading-4 text-dimmed @max-[420px]:hidden">{{ shownStage.stage.hint }}</span>
      </div>
      <ul class="m-0 mt-2.5 flex list-none flex-col gap-1.5 p-0">
        <template v-if="examples.length">
          <li
            v-for="ex in examples"
            :key="ex.id"
            class="gdf-card gdf-in flex h-12 min-w-0 items-center gap-2.5 rounded-[9px] px-3"
          >
            <span v-if="ex.logo || $slots.logo" class="gdf-logo flex size-[22px] shrink-0 items-center justify-center rounded-md" aria-hidden="true">
              <slot name="logo" :stage="shownStage.stage" :example="ex">
                <UIcon v-if="ex.logo" :name="ex.logo" class="size-[13px]" :style="{ color: ex.logoColor }" />
              </slot>
            </span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span
                class="truncate text-default"
                :class="ex.code ? 'font-mono text-[11px] leading-[18px]' : 'text-xs leading-[18px]'"
                :title="ex.text.replace(ex.match ?? '\u0000', ex.replace ?? ex.match ?? '')"
              ><template v-for="(s, k) in [snippet(ex)]" :key="k">{{ s.before }}<mark
                v-if="s.hit"
                class="gdf-hit rounded px-[3px] py-px"
                :class="ex.replace && 'font-mono'"
              >{{ ex.replace ?? s.hit }}</mark>{{ s.after }}</template></span>
              <span class="flex min-w-0 gap-2 text-[11px] leading-[15px] text-dimmed">
                <span v-if="ex.rule" class="truncate" :title="ex.rule">{{ ex.rule }}</span>
                <span v-if="ex.at" class="gdf-faint shrink-0 @max-[420px]:hidden">{{ ex.at }}</span>
              </span>
            </span>
            <span v-if="ex.action && ex.resolved" class="flex shrink-0 items-center gap-1 text-[11px] text-dimmed">
              <UIcon name="i-hugeicons-tick-02" class="size-3" />{{ RESOLVED[ex.action] ?? 'Done' }}
            </span>
            <button
              v-else-if="ex.action"
              type="button"
              class="gdf-btn gdf-focus h-6 max-w-[40%] shrink-0 truncate rounded-md px-[9px] text-xs/5 font-medium text-highlighted"
              :title="ex.action"
              @click="emit('action', shownStage.stage.id, ex.id)"
            >
              {{ ex.action }}
            </button>
          </li>
        </template>
        <template v-else-if="parts.length">
          <li
            v-for="p in parts"
            :key="p.id"
            class="gdf-card gdf-in flex h-12 min-w-0 flex-col justify-center gap-1.5 rounded-[9px] px-3"
          >
            <span class="flex min-w-0 items-baseline gap-2 text-xs leading-4">
              <span class="shrink-0 text-default">{{ p.label }}</span>
              <span v-if="p.note" class="min-w-0 flex-1 truncate text-[11px] text-dimmed @max-[420px]:hidden">{{ p.note }}</span>
              <span v-else class="flex-1" />
              <span class="font-medium text-default tabular-nums">{{ fmt(p.value) }}</span>
              <span class="w-[42px] text-right text-[11px] text-dimmed tabular-nums">{{ pct(p.value, partsTotal) }}</span>
            </span>
            <span class="gdf-track relative block h-[3px] overflow-hidden rounded-full" aria-hidden="true">
              <span class="gdf-fill absolute inset-y-0 left-0 rounded-full" :style="{ width: `${Math.min(100, (p.value / partsTotal) * 100)}%` }" />
            </span>
          </li>
        </template>
        <li v-else class="flex h-12 items-center px-3 text-xs text-dimmed">Nothing caught here</li>
        <li
          v-for="n in Math.max(0, SLOTS - Math.max(examples.length, parts.length, 1))"
          :key="`slot-${n}`"
          class="h-12"
          aria-hidden="true"
        />
      </ul>
    </div>
  </section>
</template>

<style>
.gdf {
  --gdf-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --ui-gdf-t-blue: #0190fe;
  --ui-gdf-t-pink: #ee3e9e;
  --ui-gdf-t-purple: #a651f0;
  --ui-gdf-t-orange: #f28a2e;
  --ui-gdf-t-yellow: #e8b000;
  --ui-gdf-t-green: #5fc88a;
  --ui-gdf-t-gray: #8e8e93;
  --ui-gdf-mark: rgb(0 96 226 / 0.78);
  --ui-gdf-live: #2fae64;
  --ui-gdf-core-a: #d4ecff;
  --ui-gdf-core-b: #ebf6ff;
  --ui-gdf-sheen: rgb(255 255 255 / 0.85);
  --ui-gdf-taper: #0190fe;
  --ui-text-highlighted: #000;
  --ui-text: rgb(0 0 0 / 0.88);
  --ui-text-muted: rgb(0 0 0 / 0.61);
  --ui-text-dimmed: rgb(0 0 0 / 0.45);
  --ui-bg: #fff;
  --gdf-lift: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  box-shadow: var(--gdf-lift);
}
.dark .gdf {
  --ui-gdf-t-blue: #4fb0fe;
  --ui-gdf-t-pink: #f06db5;
  --ui-gdf-t-purple: #b98af0;
  --ui-gdf-t-orange: #f2a15c;
  --ui-gdf-t-yellow: #e6c24d;
  --ui-gdf-t-green: #7dcf9f;
  --ui-gdf-mark: rgb(77 141 255 / 0.85);
  --ui-gdf-live: #5fd08f;
  --ui-gdf-core-a: #253544;
  --ui-gdf-core-b: #202830;
  --ui-gdf-sheen: rgb(255 255 255 / 0.16);
  --ui-gdf-taper: #4fb0fe;
  --ui-text-highlighted: #fff;
  --ui-text: rgb(255 255 255 / 0.9);
  --ui-text-muted: rgb(255 255 255 / 0.62);
  --ui-text-dimmed: rgb(255 255 255 / 0.46);
  --ui-bg: #1c1c1e;
  --gdf-lift: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  -webkit-font-smoothing: antialiased;
}
.gdf-tag { background: rgb(0 0 0 / 0.04); }
.gdf-on { background: rgb(0 0 0 / 0.06); }
.dark .gdf-on { background: rgb(255 255 255 / 0.1); }
.gdf-row[data-picked] { background: rgb(0 0 0 / 0.043); }
.gdf-row[data-active], .gdf-row:hover:not([data-picked]) { background: rgb(0 0 0 / 0.025); }
.dark .gdf-row[data-picked] { background: rgb(255 255 255 / 0.07); }
.dark .gdf-row[data-active], .dark .gdf-row:hover:not([data-picked]) { background: rgb(255 255 255 / 0.035); }
.gdf-focus:focus { outline: none; }
.gdf-focus:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }

.gdf-taper { fill: var(--ui-gdf-taper); fill-opacity: 0.035; }
.gdf-core { stroke: color-mix(in srgb, var(--ui-gdf-t-blue) 32%, transparent); stroke-width: 0.5; }
.gdf-end {
  fill: color-mix(in srgb, var(--gdf-tone) 16%, var(--ui-bg));
  stroke: color-mix(in srgb, var(--gdf-tone) 45%, transparent);
  stroke-width: 0.5;
}
.gdf-changed {
  fill: color-mix(in srgb, var(--gdf-tone) 22%, transparent);
  stroke: color-mix(in srgb, var(--gdf-tone) 50%, transparent);
  stroke-width: 0.5;
}
.gdf-band {
  transform-box: fill-box;
  transform-origin: center;
  animation: gdf-grow 800ms var(--gdf-ease) backwards;
}
.gdf-sheen {
  right: 100%;
  width: 35%;
  background: linear-gradient(to right, transparent, var(--ui-gdf-sheen), transparent);
  animation: gdf-sheen 5.4s ease-in-out infinite;
}
@keyframes gdf-grow { from { transform: scaleX(0); opacity: 0; } }
.gdf-in { animation: gdf-in 240ms var(--gdf-ease) backwards; }
@keyframes gdf-in { from { transform: translateY(3px); opacity: 0; } }
@keyframes gdf-sheen {
  0% { transform: translateX(0); }
  40%, 100% { transform: translateX(calc(135% / 0.35)); }
}

.gdf-panel { border-top: 1px solid rgb(0 0 0 / 0.06); }
.dark .gdf-panel { border-top-color: rgb(255 255 255 / 0.08); }
.gdf-card { background: var(--ui-bg); box-shadow: var(--gdf-lift); }
.dark .gdf-card { background: rgb(255 255 255 / 0.03); }
.gdf-logo { background: #fff; box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.1); --icon-stroke: 1.8; }
.gdf-glyph { --icon-stroke: 1.6; }
.dark .gdf-logo { box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.2); }
.gdf-btn { background: var(--ui-bg); box-shadow: var(--gdf-lift); }
.gdf-btn:hover { background: color-mix(in srgb, var(--ui-text) 4%, var(--ui-bg)); }
.gdf-hit {
  background: color-mix(in srgb, var(--gdf-tone) 14%, transparent);
  color: color-mix(in srgb, var(--gdf-tone) 55%, #000);
}
.dark .gdf-hit { color: color-mix(in srgb, var(--gdf-tone) 55%, #fff); }
.gdf-faint { color: rgb(0 0 0 / 0.27); }
.dark .gdf-faint { color: rgb(255 255 255 / 0.3); }
.gdf-track { background: rgb(0 0 0 / 0.05); }
.dark .gdf-track { background: rgb(255 255 255 / 0.07); }
.gdf-fill { background: color-mix(in srgb, var(--gdf-tone) 55%, var(--ui-bg)); transition: width 600ms cubic-bezier(0.22, 1, 0.36, 1); }

@media (prefers-reduced-motion: reduce) {
  .gdf-band, .gdf-sheen, .gdf-in { animation: none; }
  .gdf-fill { transition: none; }
}
</style>
