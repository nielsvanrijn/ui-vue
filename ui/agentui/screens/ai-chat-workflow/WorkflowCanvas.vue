<script lang="ts">
import { CARD_H, CARD_W, COL_X, EDGES, GROUPS, STACK_H, STACK_W, STEPS, WORLD_H, WORLD_W, edgePath, stackPath, stackPos, stepPos, type FlowStep, type StepState } from './workflow'

const STATUS: Partial<Record<StepState, { icon?: string, label: string }>> = {
  running: { label: 'Running' },
  done: { icon: 'i-hugeicons-tick-02', label: 'Done' },
  warn: { icon: 'i-hugeicons-alert-02', label: 'Needs a look' },
}

const PAD = 24
/** Stacked layout: room for the bar above the first card and the toolbar below the last */
const STACK_TOP = 56
const STACK_BOTTOM = 64
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Spinner from '../../feedback/spinner/Spinner.vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'

// The workflow on a dot grid: steps in coloured groups, joined by lines that light up as items flow.
// The view follows the run; zoom, fit and dragging take over.
const props = defineProps<{
  /** Steps that have dropped in so far */
  shown: string[]
  states: Record<string, StepState>
  /** Meta line of each step: "2 items · 2.1s", "Running…" */
  meta: Record<string, { items?: string, ms?: string, text?: string }>
  selected?: string
  /** Steps that glow once, e.g. just changed by the assistant */
  glow: string[]
  title: string
  /** No workflow yet: faint placeholder cards */
  ghost?: boolean
  loading?: boolean
  running?: boolean
  needsYou?: boolean
  published?: boolean
  /** Publish and Test workflow work */
  ready?: boolean
}>()

const emit = defineEmits<{
  select: [id: string]
  test: []
  publish: []
}>()

const steps = computed(() => STEPS.filter(s => props.loading || props.shown.includes(s.id)))
const byId = (id: string) => STEPS.find(s => s.id === id)!
// A canvas under 560px stacks the steps top to bottom (set from its width once mounted)
const stacked = ref(false)
const pos = (s: FlowStep) => (stacked.value ? stackPos(s) : stepPos(s))
const worldW = computed(() => (stacked.value ? STACK_W : WORLD_W))
const worldH = computed(() => (stacked.value ? STACK_H : WORLD_H))
const groups = computed(() => GROUPS.map((g) => {
  const first = steps.value.find(s => s.group === g.id)
  return first ? { ...g, ...pos(first) } : undefined
}).filter(g => !!g))

const edges = computed(() => EDGES.filter(e => steps.value.some(s => s.id === e.to) && steps.value.some(s => s.id === e.from)).map((e) => {
  const from = byId(e.from)
  const to = byId(e.to)
  const src = props.states[e.from] ?? 'idle'
  const dst = props.states[e.to] ?? 'idle'
  const state = props.loading || dst === 'idle' ? 'idle' : dst === 'skipped' ? 'skipped' : 'done'
  const ran = (src === 'done' || src === 'warn') && state === 'done'
  const path = stacked.value ? stackPath(from, to) : edgePath(from, to)
  const text = props.loading || !path.label ? '' : ran ? e.count : e.branch ?? ''
  return { ...e, ...path, label: path.label ?? { x: 0, y: 0 }, state, light: dst === 'running', text, branchLabel: !ran }
}))

function label(s: FlowStep) {
  const st = props.states[s.id] ?? 'idle'
  const m = props.meta[s.id]
  if (st === 'done') return `${s.name}, done in ${m?.ms ?? ''}`
  if (st === 'warn') return `${s.name}, posts failed the check`
  if (st === 'running') return `${s.name}, running`
  if (st === 'skipped') return `${s.name}, skipped`
  return `${s.name}, not run yet`
}

/* ---------- View: fit, zoom, pan, follow ---------- */
const stage = useTemplateRef<HTMLElement>('stage')
const view = reactive({ s: 1, x: PAD, y: 0 })
const follow = ref(true)
const zoomed = ref(false)
const dragging = ref(false)

function size() {
  const el = stage.value
  return { w: el?.clientWidth ?? 1000, h: el?.clientHeight ?? 580 }
}
/** Readable cards: never above 1, about three columns in view, the whole flow when it fits */
function baseScale() {
  const { w, h } = size()
  const three = COL_X[2]! + CARD_W + 2 * PAD
  return Math.max(0.5, Math.min(1, w / three, (h - 96) / WORLD_H))
}
function centerY(s: number) {
  return (size().h - WORLD_H * s) / 2 - 4
}
function fit() {
  const { w, h } = size()
  if (stacked.value) {
    view.s = Math.min(1, (w - 2 * PAD) / STACK_W, (h - 120) / STACK_H)
    view.x = (w - STACK_W * view.s) / 2
    view.y = (h - STACK_H * view.s) / 2
    zoomed.value = false
    return
  }
  const s = Math.min(1, (w - 2 * PAD) / WORLD_W, (h - 120) / WORLD_H)
  view.s = s
  view.x = (w - WORLD_W * s) / 2
  view.y = centerY(s)
  zoomed.value = false
}
function home() {
  if (stacked.value) {
    const s = zoomed.value ? view.s : 1
    view.s = s
    view.x = (size().w - STACK_W * s) / 2
    view.y = STACK_TOP
    return
  }
  const s = zoomed.value ? view.s : baseScale()
  view.s = s
  view.y = centerY(s)
  const { w } = size()
  view.x = WORLD_W * s + 2 * PAD <= w ? (w - WORLD_W * s) / 2 : PAD
}
/** Glides so a step sits in the middle, without scrolling past either end of the flow */
function reveal(id: string) {
  const { w, h } = size()
  if (stacked.value) {
    const y = h / 2 - 4 - (stackPos(byId(id)).y + CARD_H / 2) * view.s
    view.y = Math.min(STACK_TOP, Math.max(h - STACK_BOTTOM - STACK_H * view.s, y))
    return
  }
  const p = stepPos(byId(id))
  const x = w / 2 - (p.x + CARD_W / 2) * view.s
  const min = w - PAD - WORLD_W * view.s
  view.x = min >= PAD ? (w - WORLD_W * view.s) / 2 : Math.min(PAD, Math.max(min, x))
}
function zoom(f: number) {
  const { w, h } = size()
  const s = Math.min(1.6, Math.max(0.4, view.s * f))
  view.x = w / 2 - ((w / 2 - view.x) * s) / view.s
  view.y = h / 2 - ((h / 2 - view.y) * s) / view.s
  view.s = s
  zoomed.value = true
}

let drag: { x: number, y: number, vx: number, vy: number } | null = null
function down(e: PointerEvent) {
  if ((e.target as HTMLElement).closest('.caw-node, .caw-tb, .caw-bar, .caw-test')) return
  drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!drag || !stage.value) return
  const scale = stage.value.getBoundingClientRect().width / (stage.value.offsetWidth || 1)
  const dx = (e.clientX - drag.x) / scale
  const dy = (e.clientY - drag.y) / scale
  if (!dragging.value && Math.hypot(dx, dy) < 3) return
  dragging.value = true
  follow.value = false
  view.x = drag.vx + dx
  view.y = drag.vy + dy
}
function up() {
  drag = null
  dragging.value = false
}

// The running step to follow: the last one, or the topmost one when the steps are stacked
const runningStep = computed(() => {
  const run = STEPS.filter(s => props.states[s.id] === 'running')
  return (stacked.value ? run[0] : run[run.length - 1])?.id
})
// The step to follow: the one running, else the last to drop in
const active = computed(() => {
  const run = runningStep.value
  if (run) return run
  return props.shown[props.shown.length - 1]
})
// Glide to a step when it starts running or drops in; a run ending leaves the view where it is.
// A resize (or a hidden tab coming back) returns to the step followed last.
let followed: string | undefined
watch([runningStep, () => props.shown.length], ([run], [ranBefore, shownBefore]) => {
  const id = run && run !== ranBefore ? run : props.shown.length !== shownBefore ? props.shown[props.shown.length - 1] : undefined
  if (id) followed = id
  else if (!props.shown.length) followed = undefined
  if (id && follow.value) nextTick(() => reveal(id))
})
watch(() => props.ghost || props.loading, () => nextTick(home))

// Light trail on a running edge: stacked dashes that thin towards the tail
const TRAIL = 8
const lit = new WeakSet<Element>()
function runLight(el: unknown) {
  if (!(el instanceof SVGGElement) || lit.has(el)) return
  lit.add(el)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.querySelectorAll('path').forEach((p, i) => {
    const L = p.getTotalLength()
    const shift = i * 2.75
    const end = -L - shift
    p.style.strokeDasharray = `${44 - i * 5.5} ${L + 88}`
    p.animate([
      { strokeDashoffset: 44 - shift, opacity: 1 },
      { offset: 0.72, strokeDashoffset: end, opacity: 0 },
      { strokeDashoffset: end, opacity: 0 },
    ], { duration: (L > 150 ? 1400 : 700) / 0.72, iterations: Infinity, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'both' })
  })
}

let ro: ResizeObserver | undefined
function measure() {
  const was = stacked.value
  stacked.value = size().w < 560
  if (was !== stacked.value) zoomed.value = false
}
onMounted(() => {
  measure()
  home()
  ro = new ResizeObserver(() => {
    measure()
    home()
    const id = runningStep.value ?? followed ?? active.value
    if (id && follow.value) reveal(id)
  })
  if (stage.value) ro.observe(stage.value)
})
onBeforeUnmount(() => ro?.disconnect())

function toggleFollow() {
  follow.value = !follow.value
  if (follow.value && active.value) reveal(active.value)
}

/* ---------- Keyboard: one tab stop, arrows go to the nearest step that way ---------- */
const focusId = ref<string>()
const tabId = computed(() => (focusId.value && steps.value.some(s => s.id === focusId.value) ? focusId.value : steps.value[0]?.id))
const cards = new Map<string, HTMLElement>()
function setCard(id: string, el: unknown) {
  if (el) cards.set(id, el as HTMLElement)
  else cards.delete(id)
}
function go(id: string) {
  focusId.value = id
  reveal(id)
  nextTick(() => cards.get(id)?.focus({ preventScroll: true }))
}
function nearest(from: FlowStep, dx: number, dy: number) {
  const a = pos(from)
  let best: FlowStep | undefined
  let score = Infinity
  for (const s of steps.value) {
    if (s.id === from.id) continue
    const b = pos(s)
    const along = (b.x - a.x) * dx + (b.y - a.y) * dy
    if (along <= 0) continue
    const across = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx)
    const d = along + across * 2
    if (d < score) {
      score = d
      best = s
    }
  }
  return best
}
function key(e: KeyboardEvent, s: FlowStep) {
  const dir: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }
  if (dir[e.key]) {
    e.preventDefault()
    const next = nearest(s, ...dir[e.key]!)
    if (next) go(next.id)
  }
  else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    const list = steps.value
    go((e.key === 'Home' ? list[0] : list[list.length - 1])!.id)
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    emit('select', s.id)
  }
}

const dots = computed(() => ({
  backgroundSize: `${16 * view.s}px ${16 * view.s}px`,
  backgroundPosition: `${view.x}px ${view.y}px`,
}))

defineExpose({ fit })
</script>

<template>
  <div
    ref="stage"
    class="caw-stage"
    :data-dragging="dragging || undefined"
    :style="dots"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <header v-if="!loading" class="caw-bar">
      <span class="caw-path">
        <UIcon name="i-hugeicons-workflow-square-10" class="size-3.5 shrink-0" />
        <span class="caw-path__root">Personal</span>
        <i class="caw-path__root" aria-hidden="true">/</i>
        <b dir="auto" :title="title">{{ title }}</b>
      </span>
      <span class="flex-1" />
      <span v-if="needsYou && !published" class="caw-chip caw-chip--bar" data-status="warn" role="status">
        <UIcon name="i-hugeicons-alert-02" class="size-3" />Needs you
      </span>
      <span v-if="published" class="caw-published" role="status">
        <UIcon name="i-hugeicons-tick-02" class="size-3.5" />Published
      </span>
      <button v-else type="button" class="caw-publish" :disabled="!ready" @click="emit('publish')">
        Publish
      </button>
    </header>

    <!-- No workflow yet -->
    <div v-if="ghost && !loading" class="caw-ghost" aria-hidden="true">
      <template v-for="i in 3" :key="i">
        <span v-if="i > 1" class="caw-ghost__line"><i /><i /></span>
        <span class="caw-ghost__card">
          <span class="flex items-center gap-2"><Skeleton :width="22" :height="22" :radius="6" /><Skeleton :width="72" :height="8" :radius="4" /></span>
          <Skeleton :width="140" :height="7" :radius="4" />
          <Skeleton :width="64" :height="7" :radius="4" class="mt-1.5" />
        </span>
      </template>
    </div>

    <div v-else class="caw-world" :data-stacked="stacked || undefined" :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, width: `${worldW}px`, height: `${worldH}px` }">
      <span v-for="g in groups" :key="g.id" class="caw-group" :style="{ left: `${g.x}px`, top: `${g.y - 26}px` }">
        <Skeleton v-if="loading" :width="56" :height="8" :radius="4" />
        <span v-else class="caw-tag" :data-tone="g.tone" dir="auto" :title="g.label">{{ g.label }}</span>
      </span>

      <svg class="caw-lines" :width="worldW" :height="worldH" aria-hidden="true">
        <g v-for="e in edges" :key="`${e.from}-${e.to}`" :data-state="e.state">
          <path class="caw-line" :d="e.d" :pathLength="e.state === 'skipped' ? undefined : 1" />
          <g v-if="e.light && !loading" :ref="runLight" class="caw-light">
            <path v-for="i in TRAIL" :key="i" :d="e.d" />
          </g>
        </g>
      </svg>
      <span
        v-for="e in edges.filter(x => x.text)"
        :key="`c-${e.from}-${e.to}`"
        class="caw-count"
        :data-branch="e.branchLabel && e.branch ? '' : undefined"
        :style="{ left: `${e.label.x}px`, top: `${e.label.y}px` }"
      >{{ e.text }}</span>

      <div role="list" aria-label="Steps of the workflow">
        <div
          v-for="s in steps"
          :key="s.id"
          :ref="el => setCard(s.id, el)"
          class="caw-node"
          role="listitem"
          :tabindex="loading ? -1 : s.id === tabId ? 0 : -1"
          :data-state="loading ? 'idle' : states[s.id] ?? 'idle'"
          :data-selected="!loading && selected === s.id ? '' : undefined"
          :data-glow="glow.includes(s.id) ? '' : undefined"
          :data-loading="loading || undefined"
          :aria-label="loading ? undefined : label(s)"
          aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
          :style="{ left: `${pos(s).x}px`, top: `${pos(s).y}px` }"
          @click="!loading && emit('select', s.id)"
          @focus="focusId = s.id"
          @keydown="key($event, s)"
        >
          <template v-if="loading">
            <span class="caw-node__top">
              <Skeleton :width="22" :height="22" :radius="6" />
              <Skeleton :width="96" :height="8" :radius="4" />
            </span>
            <Skeleton :width="150" :height="7" :radius="4" />
            <Skeleton :width="70" :height="7" :radius="4" class="mt-2" />
          </template>
          <template v-else>
            <span class="caw-node__top">
              <span class="caw-tile">
                <PixelMark v-if="s.mark" :cells="s.mark" color="rgba(77, 141, 255, 0.85)" />
                <UIcon v-else :name="s.icon!" class="size-[13px]" />
              </span>
              <span class="caw-node__who">
                <b dir="auto" :title="s.name">{{ s.name }}</b>
                <small dir="auto" :title="s.app">{{ s.app }}</small>
              </span>
              <span v-if="STATUS[states[s.id] ?? 'idle']" class="caw-status" :data-status="states[s.id]" :title="STATUS[states[s.id]!]!.label" aria-hidden="true">
                <Spinner v-if="states[s.id] === 'running'" :size="12" />
                <UIcon v-else :name="STATUS[states[s.id]!]!.icon!" class="size-[11px]" />
              </span>
            </span>
            <p class="caw-node__task" dir="auto" :title="s.task">
              {{ s.task }}
            </p>
            <p class="caw-node__meta">
              <template v-if="meta[s.id]?.items">
                {{ meta[s.id]!.items }}<span>&nbsp;· {{ meta[s.id]!.ms }}</span>
              </template>
              <span v-else>{{ meta[s.id]?.text ?? 'Not run yet' }}</span>
            </p>
          </template>
        </div>
      </div>

      <svg class="caw-lines caw-ports" :width="worldW" :height="worldH" aria-hidden="true">
        <template v-for="e in edges" :key="`p-${e.from}-${e.to}`">
          <circle v-for="(pt, i) in e.ports" :key="i" class="caw-port" :cx="pt[0]" :cy="pt[1]" r="3.5" :data-state="e.state === 'done' ? 'done' : 'idle'" />
        </template>
      </svg>
    </div>

    <div class="caw-tb" role="toolbar" aria-label="Canvas">
      <UTooltip text="Zoom out">
        <button type="button" aria-label="Zoom out" @click="zoom(1 / 1.2)">
          <UIcon name="i-hugeicons-minus-sign" class="size-3.5" />
        </button>
      </UTooltip>
      <UTooltip text="Zoom in">
        <button type="button" aria-label="Zoom in" @click="zoom(1.2)">
          <UIcon name="i-hugeicons-plus-sign" class="size-3.5" />
        </button>
      </UTooltip>
      <span class="caw-tb__sep" aria-hidden="true" />
      <UTooltip text="Fit to view">
        <button type="button" aria-label="Fit to view" @click="fit">
          <UIcon name="i-hugeicons-arrow-horizontal" class="size-3.5" />
        </button>
      </UTooltip>
      <span class="caw-tb__sep" aria-hidden="true" />
      <UTooltip :text="follow ? 'Following the run – click to move freely' : 'Follow the run'">
        <button type="button" class="caw-follow" aria-label="Follow the run" :aria-pressed="follow" @click="toggleFollow">
          <UIcon name="i-hugeicons-navigation-03" class="size-3.5" />
        </button>
      </UTooltip>
    </div>

    <button type="button" class="caw-test" :disabled="!ready || running || loading" @click="emit('test')">
      <Spinner v-if="running" :size="13" />
      <UIcon v-else name="i-hugeicons-play" class="size-[13px]" />
      {{ running ? 'Running…' : 'Test workflow' }}
    </button>
  </div>
</template>

<style>
.caw-stage {
  --caw-bg: #fbfbfb;
  --caw-dot: rgba(0, 0, 0, 0.1);
  --caw-line: rgba(0, 0, 0, 0.12);
  --caw-run: #83c7fe;
  position: relative;
  height: 100%;
  overflow: hidden;
  background-color: var(--caw-bg);
  background-image: radial-gradient(circle, var(--caw-dot) 0.8px, transparent 1.1px);
  touch-action: none;
  cursor: grab;
}
:where(.dark, [data-theme="dark"]) .caw-stage {
  --caw-bg: #151517;
  --caw-dot: rgba(255, 255, 255, 0.1);
  --caw-line: rgba(255, 255, 255, 0.14);
  --caw-run: #4fb0fe;
}
.caw-stage[data-dragging] {
  cursor: grabbing;
}
.caw-bar {
  position: absolute;
  top: 10px;
  right: 10px;
  left: 10px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  cursor: default;
}
.caw-path {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-muted);
}
.caw-path i {
  font-style: normal;
}
.caw-path b {
  overflow: hidden;
  color: var(--as-ink);
  font-weight: 500;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.caw-publish {
  display: flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-ink);
  color: var(--as-main);
  font-weight: 500;
}
.caw-publish:disabled {
  opacity: 0.35;
}
.caw-publish:hover:not(:disabled) {
  opacity: 0.88;
}
.caw-published {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
  color: var(--as-text);
  font-weight: 500;
}
.caw-published .iconify {
  color: var(--caw-good);
}
.caw-world {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  transition: transform 600ms var(--as-ease);
}
.caw-stage[data-dragging] .caw-world {
  transition: none;
}
.caw-group {
  position: absolute;
  display: flex;
  align-items: center;
  width: 224px;
  height: 20px;
  animation: caw-pop 360ms var(--as-ease) backwards;
}
.caw-lines {
  position: absolute;
  top: 0;
  left: 0;
  overflow: visible;
  pointer-events: none;
}
.caw-ports {
  z-index: 1;
}
.caw-line {
  fill: none;
  stroke: var(--caw-line);
  stroke-width: 1.5;
  stroke-dasharray: 1 1;
  animation: caw-draw 420ms var(--as-ease) backwards;
  transition: stroke 240ms;
}
g[data-state="done"] > .caw-line {
  stroke: var(--caw-run);
}
g[data-state="skipped"] > .caw-line {
  stroke-dasharray: 3 4;
  animation: none;
}
.caw-light path {
  fill: none;
  stroke: var(--caw-run);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-dasharray: 0 1e4;
}
.caw-port {
  fill: var(--as-card);
  stroke: var(--caw-line);
  stroke-width: 1.5;
}
.caw-port[data-state="done"] {
  stroke: var(--caw-run);
}
.caw-count {
  position: absolute;
  transform: translate(-50%, calc(-100% - 4px));
  color: var(--as-muted);
  font-size: 11px;
  line-height: 14px;
  white-space: nowrap;
  pointer-events: none;
  animation: caw-land 300ms var(--as-ease) backwards;
}
.caw-count[data-branch] {
  font-style: italic;
  opacity: 0.8;
}
.caw-node {
  position: absolute;
  z-index: 2;
  display: grid;
  gap: 6px;
  width: 224px;
  height: 88px;
  padding: 10px 10px 8px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
  cursor: pointer;
  transition: opacity 240ms, box-shadow 200ms;
  animation: caw-pop 360ms var(--as-ease) backwards;
}
.caw-node[data-state="idle"]:not([data-loading]),
.caw-node[data-state="skipped"] {
  opacity: 0.6;
}
.caw-node[data-loading] {
  gap: 4px;
  cursor: default;
}
.caw-node[data-selected] {
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -2px rgba(0, 0, 0, 0.12);
}
:where(.dark, [data-theme="dark"]) .caw-node[data-selected] {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px -2px rgba(0, 0, 0, 0.5);
}
.caw-node[data-glow] {
  animation: caw-pop 360ms var(--as-ease) backwards, caw-glow 1.6s var(--as-ease);
}
.caw-node:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 2px;
}
.caw-node__top {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 22px;
}
.caw-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-muted);
}
.caw-node__who {
  display: grid;
  flex: 1;
  min-width: 0;
}
.caw-node__who b,
.caw-node__who small {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.caw-node__who b {
  color: var(--as-strong);
  font-size: 13px;
  font-weight: 500;
  line-height: 16px;
}
.caw-node__who small {
  color: var(--as-muted);
  font-size: 11px;
  line-height: 14px;
}
.caw-status {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
}
.caw-node__task {
  overflow: hidden;
  margin: 0;
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.caw-node[data-state="warn"] .caw-node__task {
  color: var(--caw-warn);
}
.caw-node[data-state="running"] .caw-node__task {
  background: linear-gradient(90deg, var(--as-muted) 0, var(--as-muted) 35%, var(--as-strong) 50%, var(--as-muted) 65%, var(--as-muted) 100%) 0 0 / 260% 100%;
  background-clip: text;
  color: transparent;
  animation: caw-shine 2s linear infinite;
}
.caw-node__meta {
  display: flex;
  align-items: center;
  overflow: hidden;
  margin: 0;
  color: var(--as-ink);
  font-size: 11px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
}
.caw-node__meta span {
  color: var(--as-muted);
  font-weight: 400;
}

/* Status colours, shared with the logs */
.caw-root {
  --caw-good: rgba(0, 125, 46, 0.88);
  --caw-good-bg: rgba(0, 164, 51, 0.098);
  --caw-warn: #b25e00;
  --caw-warn-bg: rgba(255, 156, 0, 0.16);
  --caw-blue: rgba(0, 109, 203, 0.95);
  --caw-blue-bg: rgba(0, 143, 245, 0.098);
}
:where(.dark, [data-theme="dark"]) .caw-root {
  --caw-good: #5fc88a;
  --caw-good-bg: rgba(0, 240, 74, 0.12);
  --caw-warn: #ffb35c;
  --caw-warn-bg: rgba(251, 106, 0, 0.145);
  --caw-blue: #4fb0fe;
  --caw-blue-bg: rgba(0, 119, 255, 0.227);
}
.caw-status[data-status="done"],
.caw-chip[data-status="done"] {
  background: var(--caw-good-bg);
  color: var(--caw-good);
}
.caw-status[data-status="warn"],
.caw-chip[data-status="warn"] {
  background: var(--caw-warn-bg);
  color: var(--caw-warn);
}
.caw-status[data-status="running"],
.caw-chip[data-status="live"] {
  background: var(--caw-blue-bg);
  color: var(--caw-blue);
}
.caw-chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
}
.caw-chip--bar {
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
}
.caw-tag {
  display: inline-flex;
  align-items: center;
  overflow: hidden;
  max-width: 100%;
  height: 20px;
  padding: 0 7px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.caw-tag[data-tone="blue"] { background: rgba(0, 143, 245, 0.098); color: rgba(0, 109, 203, 0.95); }
.caw-tag[data-tone="pink"] { background: rgba(232, 69, 139, 0.1); color: rgba(192, 38, 107, 0.9); }
.caw-tag[data-tone="violet"] { background: rgba(124, 58, 237, 0.09); color: rgba(109, 40, 217, 0.9); }
.caw-tag[data-tone="green"] { background: rgba(0, 164, 51, 0.098); color: rgba(0, 125, 46, 0.88); }
.caw-tag[data-tone="amber"] { background: rgba(255, 156, 0, 0.16); color: #b25e00; }
:where(.dark, [data-theme="dark"]) .caw-tag[data-tone="blue"] { background: rgba(0, 119, 255, 0.227); color: #4fb0fe; }
:where(.dark, [data-theme="dark"]) .caw-tag[data-tone="pink"] { background: rgba(255, 79, 154, 0.17); color: #ff8fbf; }
:where(.dark, [data-theme="dark"]) .caw-tag[data-tone="violet"] { background: rgba(139, 92, 246, 0.2); color: #b79cff; }
:where(.dark, [data-theme="dark"]) .caw-tag[data-tone="green"] { background: rgba(0, 240, 74, 0.12); color: #5fc88a; }
:where(.dark, [data-theme="dark"]) .caw-tag[data-tone="amber"] { background: rgba(251, 106, 0, 0.145); color: #ffb35c; }

.caw-ghost {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 8px;
}
.caw-ghost__card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 200px;
  height: 88px;
  padding: 10px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  opacity: 0.7;
}
.caw-ghost__line {
  position: relative;
  width: 48px;
  height: 1.5px;
  background: var(--caw-line);
}
.caw-ghost__line i {
  position: absolute;
  top: -3px;
  left: -3.5px;
  width: 7px;
  height: 7px;
  border: 1.5px solid var(--caw-line);
  border-radius: 50%;
  background: var(--caw-bg);
}
.caw-ghost__line i + i {
  right: -3.5px;
  left: auto;
}
.caw-tb {
  position: absolute;
  bottom: 12px;
  left: 12px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 0;
  height: 28px;
  padding: 2px;
  border-radius: 7px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  cursor: default;
}
.caw-tb button {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  color: var(--as-muted);
}
.caw-tb button:hover {
  background: var(--as-hover);
  color: var(--as-ink);
}
.caw-tb button.caw-follow[aria-pressed="true"] {
  background: var(--caw-blue-bg);
  color: var(--caw-blue);
}
.caw-tb button:focus-visible,
.caw-test:focus-visible,
.caw-publish:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 1px;
}
.caw-tb__sep {
  width: 0.5px;
  height: 12px;
  margin: 0 2px;
  background: var(--as-line-strong);
}
.caw-test {
  position: absolute;
  bottom: 12px;
  left: 50%;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-weight: 500;
  transform: translateX(-50%);
  cursor: pointer;
}
.caw-test:disabled {
  cursor: default;
}
.caw-test:disabled:not(:has(.spn)) {
  opacity: 0.5;
}
.caw-test:hover:not(:disabled) {
  background: color-mix(in srgb, var(--as-card), var(--as-ink) 4%);
}
@keyframes caw-pop {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.97);
  }
}
@keyframes caw-draw {
  from {
    stroke-dashoffset: 1;
  }
}
@keyframes caw-land {
  from {
    opacity: 0;
    transform: translate(-50%, calc(-100% - 4px)) scale(0.85);
  }
}
@keyframes caw-shine {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -160% 0;
  }
}
@keyframes caw-glow {
  0% {
    box-shadow: var(--as-shadow-card), 0 0 0 0 rgba(79, 176, 254, 0);
  }
  30% {
    box-shadow: var(--as-shadow-card), 0 0 0 3px rgba(79, 176, 254, 0.45), 0 0 18px rgba(79, 176, 254, 0.35);
  }
  100% {
    box-shadow: var(--as-shadow-card), 0 0 0 0 rgba(79, 176, 254, 0);
  }
}
/* Chat and workflow as tabs: Test workflow moves to the right, clear of the toolbar */
@container aqs (max-width: 749px) {
  .caw-test {
    right: 12px;
    left: auto;
    transform: none;
  }
}
@container caw-work (max-width: 620px) {
  .caw-path__root {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .caw-world,
  .caw-node,
  .caw-group,
  .caw-line,
  .caw-count {
    transition: none;
    animation: none;
  }
  .caw-node[data-glow],
  .caw-node[data-state="running"] .caw-node__task {
    animation: none;
  }
  .caw-light {
    display: none;
  }
}
</style>
