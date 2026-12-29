<script lang="ts">
export type { AgentSignal, SignalAgent, SignalColor, SignalView } from './signals'

type Slot = -2 | -1 | 0 | 1 | 2
const LOOK = {
  lanes: { icon: 'i-lucide-arrow-right-left', color: 'blue' },
  trend: { icon: 'i-lucide-triangle-exclamation-point', color: 'red' },
  crew: { icon: 'i-lucide-network', color: 'purple' },
  blocks: { icon: 'i-lucide-layout-grid', color: 'pink' },
  limits: { icon: 'i-lucide-gauge', color: 'orange' },
  health: { icon: 'i-lucide-activity', color: 'teal' },
  columns: { icon: 'i-lucide-chart-no-axes-column', color: 'blue' },
  custom: { icon: 'i-lucide-radio', color: 'blue' },
} as const
const FACT = {
  time: 'i-lucide-clock',
  handoff: 'i-lucide-arrow-right-left',
  alert: 'i-lucide-circle-exclamation-point',
  agents: 'i-lucide-users',
  tokens: 'i-lucide-database',
  runs: 'i-lucide-play',
}
const OPEN_H = 184
const STRIP = 52
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Component } from 'vue'
import SignalMark from './SignalMark.vue'
import type { AgentSignal, SignalView } from './signals'
import ViewBlocks from './ViewBlocks.vue'
import ViewColumns from './ViewColumns.vue'
import ViewCrew from './ViewCrew.vue'
import ViewHealth from './ViewHealth.vue'
import ViewLanes from './ViewLanes.vue'
import ViewLimits from './ViewLimits.vue'
import ViewTrend from './ViewTrend.vue'

export interface AgentObservabilityStackProps {
  /** One card each, in this order */
  signals: AgentSignal[]
  /** Go on by itself; the pointer, focus, a hidden tab and reduced motion pause it */
  autoPlay?: boolean
  /** How long each signal stays open in ms, 2000 at least */
  interval?: number
  /** What the stack is called for screen readers */
  label?: string
}

const props = withDefaults(defineProps<AgentObservabilityStackProps>(), {
  autoPlay: true,
  interval: 4800,
  label: 'Agent signals',
})
const emit = defineEmits<{ change: [signal: AgentSignal, index: number] }>()
defineSlots<{
  /** Draws a signal whose view is "custom", in a box of 76px high */
  view?: (props: { signal: AgentSignal }) => unknown
}>()

const VIEWS: Record<Exclude<SignalView['type'], 'custom'>, Component> = {
  lanes: ViewLanes,
  trend: ViewTrend,
  crew: ViewCrew,
  blocks: ViewBlocks,
  limits: ViewLimits,
  health: ViewHealth,
  columns: ViewColumns,
}

const index = ref(0)
const n = computed(() => props.signals.length)
const announced = ref('')
// The chart of the card that folds stays until it has faded
const leaving = ref<string>()
let leaveTimer: ReturnType<typeof setTimeout> | undefined

function go(to: number, aloud = false) {
  if (n.value < 2) return
  const next = ((to % n.value) + n.value) % n.value
  if (next === index.value) return
  clearTimeout(leaveTimer)
  leaving.value = props.signals[index.value]?.id
  leaveTimer = setTimeout(() => (leaving.value = undefined), 320)
  index.value = next
  const signal = props.signals[next]!
  if (aloud) announced.value = [signal.title, signal.value].filter(Boolean).join(', ')
  emit('change', signal, next)
}
watch(n, len => index.value >= len && (index.value = Math.max(0, len - 1)))

// ── Going on by itself ──
const hovered = ref(false)
const focused = ref(false)
const hidden = ref(false)
const reduced = ref(true)
const playing = computed(() => props.autoPlay && !hovered.value && !focused.value && !hidden.value && !reduced.value && n.value > 1)
let timer: ReturnType<typeof setTimeout> | undefined
let motion: MediaQueryList | undefined
const onMotion = () => (reduced.value = !!motion?.matches)
const onVisibility = () => (hidden.value = document.hidden)
onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', onMotion)
  document.addEventListener('visibilitychange', onVisibility)
  onMotion()
  onVisibility()
  watch([playing, index, () => props.interval], () => {
    clearTimeout(timer)
    if (playing.value) timer = setTimeout(() => go(index.value + 1), Math.max(2000, props.interval || 4800))
  }, { immediate: true })
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(leaveTimer)
  motion?.removeEventListener('change', onMotion)
  document.removeEventListener('visibilitychange', onVisibility)
})

const keyboard = ref(false)
function onKey(e: KeyboardEvent) {
  keyboard.value = true
  const to: Record<string, number> = {
    ArrowDown: index.value + 1,
    ArrowRight: index.value + 1,
    ArrowUp: index.value - 1,
    ArrowLeft: index.value - 1,
    Home: 0,
    End: n.value - 1,
  }
  if (!(e.key in to)) return
  e.preventDefault()
  go(to[e.key]!, true)
}

// A sideways swipe goes on or back
let startX: number | null = null
function onDown(e: PointerEvent) {
  startX = e.pointerType === 'mouse' ? null : e.clientX
}
function onUp(e: PointerEvent) {
  if (startX == null) return
  const dx = e.clientX - startX
  startX = null
  if (Math.abs(dx) > 40) go(index.value + (dx < 0 ? 1 : -1))
}

// ── Places: the next one is the strip above, the last one the strip below ──
const below = computed(() => n.value > 3)
const top = computed(() => (n.value > 1 ? STRIP : 0))
const height = computed(() => top.value + OPEN_H + (below.value ? STRIP : 0))
const cards = computed(() => props.signals.flatMap((signal, i) => {
  const ahead = (i - index.value + n.value) % n.value
  const back = n.value - ahead
  const slot: Slot | undefined = ahead === 0 ? 0 : ahead === 1 ? 1 : back === 1 ? -1 : ahead === 2 ? 2 : back === 2 ? -2 : undefined
  if (slot === undefined) return []
  const look = LOOK[signal.view.type]
  return [{ signal, i, slot, shown: slot >= 0 ? slot < 2 : slot === -1 && below.value, icon: signal.icon ?? look.icon, color: `var(--aobc-${signal.color ?? look.color})` }]
}))
function place(slot: Slot, shown: boolean) {
  if (slot === 0) return { top: `${top.value}px`, left: '0px', right: '0px', height: `${OPEN_H}px` }
  const inset = shown ? '14px' : '24px'
  const y = { '1': 0, '2': -22, '-1': top.value + OPEN_H + (below.value ? 8 : -44), '-2': top.value + OPEN_H + 30 }[slot]
  return { top: `${y}px`, left: inset, right: inset, height: '44px' }
}
</script>

<template>
  <div class="aobc" @mouseenter="hovered = true" @mouseleave="hovered = false">
    <div
      class="aobc-stack"
      role="region"
      aria-roledescription="carousel"
      :aria-label="label"
      :tabindex="n > 1 ? 0 : undefined"
      :data-keyboard="keyboard || undefined"
      :style="{ height: `${n ? height : 0}px` }"
      @keydown="onKey"
      @pointerdown="keyboard = false; onDown($event)"
      @pointerup="onUp"
      @pointercancel="startX = null"
      @focus="focused = true"
      @blur="focused = false; keyboard = true"
    >
      <article
        v-for="{ signal, i, slot, shown, icon, color } in cards"
        :key="signal.id"
        class="aobc-card"
        role="group"
        aria-roledescription="slide"
        :aria-label="`${i + 1} of ${n}: ${[signal.title, signal.value].filter(Boolean).join(', ')}`"
        :aria-hidden="slot !== 0 || undefined"
        :data-open="slot === 0 || undefined"
        :data-shown="shown || undefined"
        :style="{ ...place(slot, shown), '--aobc-tone': color }"
        @click="slot !== 0 && shown && go(i)"
      >
        <div class="aobc-head">
          <span class="aobc-tile" aria-hidden="true"><UIcon :name="icon" class="size-[15px]" /></span>
          <span class="min-w-0 flex-1 truncate font-medium" :title="signal.title" dir="auto">{{ signal.title }}</span>
          <span v-if="signal.value" class="aobc-value"><bdi>{{ signal.value }}</bdi></span>
        </div>
        <div class="aobc-body">
          <template v-if="slot === 0 || leaving === signal.id">
            <div class="aobc-view" :dir="signal.view.type === 'custom' ? undefined : 'ltr'" :aria-hidden="signal.view.type !== 'custom' || undefined">
              <slot v-if="signal.view.type === 'custom'" name="view" :signal="signal" />
              <component :is="VIEWS[signal.view.type]" v-else :view="signal.view" />
            </div>
            <div class="aobc-foot">
              <span v-for="(fact, k) in signal.facts?.slice(0, 3)" :key="k" class="aobc-fact">
                <UIcon v-if="fact.icon" :name="FACT[fact.icon]" class="size-[13px] shrink-0" />
                <span class="truncate" dir="auto">{{ fact.label }}</span>
              </span>
              <span v-if="signal.agent" class="aobc-by"><span class="truncate" dir="auto">{{ signal.agent.name }}</span><SignalMark :agent="signal.agent" /></span>
              <span v-else-if="signal.time" class="aobc-by"><span class="truncate" dir="auto">{{ signal.time }}</span></span>
            </div>
          </template>
        </div>
      </article>
    </div>
    <span class="sr-only" aria-live="polite">{{ announced }}</span>
  </div>
</template>

<style>
.aobc {
  --aobc-bg: #fff;
  --aobc-pole: #000;
  --aobc-fg: rgb(0 0 0 / 0.88);
  --aobc-text: rgb(0 0 0 / 0.61);
  --aobc-dim: rgb(0 0 0 / 0.45);
  --aobc-idle: #e9e9eb;
  --aobc-lane: #f4f4f5;
  --aobc-chip: #f4f4f5;
  --aobc-grid: #f1f1f2;
  --aobc-tile: #f8f8f9;
  --aobc-calm: #a9a9ac;
  --aobc-pop: #fff;
  --aobc-pop-sh: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.05), 0 12px 28px -8px rgb(0 0 0 / 0.18);
  --aobc-open-sh: 0 0 0 0.5px rgb(0 0 0 / 0.07), 0 10px 28px -12px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  --aobc-strip-sh: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --aobc-blue: #0190fe;
  --aobc-purple: #a651f0;
  --aobc-teal: #13b3a0;
  --aobc-pink: #ee3e9e;
  --aobc-amber: #e8b000;
  --aobc-orange: #f28a2e;
  --aobc-red: #f04438;
  --aobc-green: #22a55b;
  width: 360px;
  max-width: 100%;
  margin-inline: auto;
  color: var(--aobc-fg);
  font-size: 13px;
  line-height: 20px;
  letter-spacing: -0.15px;
}
.dark .aobc, [data-theme="dark"] .aobc {
  --aobc-bg: #1c1c1e;
  --aobc-pole: #fff;
  --aobc-fg: rgb(255 255 255 / 0.9);
  --aobc-text: rgb(255 255 255 / 0.62);
  --aobc-dim: rgb(255 255 255 / 0.45);
  --aobc-idle: #313134;
  --aobc-lane: #28282b;
  --aobc-chip: #2b2b2e;
  --aobc-grid: #28282b;
  --aobc-tile: #262629;
  --aobc-calm: #858588;
  --aobc-pop: #1f1f22;
  --aobc-pop-sh: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 32px -8px rgb(0 0 0 / 0.6);
  --aobc-open-sh: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 10px 28px -12px rgb(0 0 0 / 0.7);
  --aobc-strip-sh: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --aobc-blue: #4fb0fe;
  --aobc-purple: #b98af0;
  --aobc-teal: #4fc3b4;
  --aobc-pink: #f06db5;
  --aobc-amber: #e6c24d;
  --aobc-orange: #f2a15c;
  --aobc-red: #ff6b5f;
  --aobc-green: #7dcf9f;
}
.aobc-stack { position: relative; border-radius: 14px; outline: none; }
.aobc-stack[data-keyboard]:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 4px; }

.aobc-card {
  position: absolute;
  z-index: 1;
  overflow: hidden;
  border-radius: 11px;
  background: var(--aobc-bg);
  box-shadow: var(--aobc-strip-sh);
  opacity: 0;
  pointer-events: none;
  touch-action: pan-y;
  transition:
    top 0.64s cubic-bezier(0.32, 0.72, 0, 1),
    left 0.64s cubic-bezier(0.32, 0.72, 0, 1),
    right 0.64s cubic-bezier(0.32, 0.72, 0, 1),
    height 0.64s cubic-bezier(0.32, 0.72, 0, 1),
    border-radius 0.64s cubic-bezier(0.32, 0.72, 0, 1),
    box-shadow 0.64s ease,
    opacity 0.36s ease;
}
.aobc-card[data-shown] { z-index: 2; opacity: 1; pointer-events: auto; cursor: pointer; }
.aobc-card[data-open] { z-index: 3; border-radius: 14px; box-shadow: var(--aobc-open-sh); cursor: auto; }
.aobc-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding-inline: 9px 12px;
  transition: height 0.64s cubic-bezier(0.32, 0.72, 0, 1), padding 0.64s cubic-bezier(0.32, 0.72, 0, 1);
}
.aobc-card[data-open] .aobc-head { height: 54px; padding-inline: 16px; }
.aobc-tile {
  --icon-stroke: 1.8;
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--aobc-tile);
  color: var(--aobc-text);
  transition: background-color 0.64s ease, color 0.64s ease;
}
.aobc-card[data-open] .aobc-tile { background: color-mix(in srgb, var(--aobc-tone) 14%, var(--aobc-bg)); color: var(--aobc-tone); }
.aobc-value { flex-shrink: 0; color: var(--aobc-dim); font-variant-numeric: tabular-nums; transition: color 0.36s ease; }
.aobc-card[data-open] .aobc-value { color: var(--aobc-text); }
.aobc-body { position: absolute; inset: 60px 0 auto; height: 110px; opacity: 0; filter: blur(4px); transition: opacity 0.16s ease, filter 0.16s ease; }
.aobc-card[data-open] .aobc-body { opacity: 1; filter: none; transition: opacity 0.24s ease 0.1s, filter 0.24s ease 0.1s; }
.aobc-view { position: relative; height: 76px; margin-inline: 16px; }
/* Names read in their own direction, but line up with the card */
.aobc [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.aobc-foot { display: flex; align-items: center; gap: 12px; height: 16px; margin: 18px 16px 0; font-size: 12px; line-height: 16px; white-space: nowrap; }
.aobc-fact { display: flex; flex-shrink: 1; align-items: center; gap: 5px; min-width: 0; color: var(--aobc-text); font-variant-numeric: tabular-nums; }
/* When it gets tight, only the last fact gives way */
.aobc-fact:has(+ .aobc-fact) { flex-shrink: 0; max-width: 40%; }
.aobc-by { display: flex; flex: 1 1 0; align-items: center; justify-content: flex-end; gap: 6px; min-width: 16px; color: var(--aobc-dim); }

@keyframes aobc-fade { from { opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .aobc, .aobc * { animation: none !important; transition: none !important; }
}
</style>
