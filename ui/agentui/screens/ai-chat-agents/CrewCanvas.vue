<script lang="ts">
import type { CrewAgent, CrewState, CrewStepState } from './crew'

const CARD_W = 248
const CARD_H = 152
const GAP_X = 27
const ROW_Y = 240
const BLOCK_GAP = 9
const BLOCK_H = 96
const R = 8
// Under 640px of stage the team stacks below the orchestrator, indented, on one spine
const STACK_BELOW = 640
const INDENT = 28
const SPINE_X = 18
const STACK_Y = 192
const STACK_GAP = 24
const STACK_TOP = 58

const CHIP: Record<CrewState, { label: string, icon?: string }> = {
  idle: { label: 'Idle' },
  queued: { label: 'Queued' },
  running: { label: 'Working' },
  waiting: { label: 'Needs you', icon: 'i-hugeicons-alert-02' },
  failed: { label: 'Failed', icon: 'i-hugeicons-alert-02' },
  done: { label: 'Done', icon: 'i-hugeicons-tick-02' },
}

const STEP_ICON: Partial<Record<CrewStepState, string>> = {
  done: 'i-hugeicons-tick-02',
  skipped: 'i-hugeicons-minus-sign',
  waiting: 'i-hugeicons-alert-02',
  failed: 'i-hugeicons-alert-02',
}

function elbow(x0: number, y0: number, x1: number, y1: number) {
  const mid = (y0 + y1) / 2
  if (Math.abs(x1 - x0) < 1) return `M${x0} ${y0}V${y1}`
  const d = x1 > x0 ? 1 : -1
  return `M${x0} ${y0}V${mid - R}Q${x0} ${mid} ${x0 + d * R} ${mid}H${x1 - d * R}Q${x1} ${mid} ${x1} ${mid + R}V${y1}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Spinner from '../../feedback/spinner/Spinner.vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { ORCHESTRATOR_ID } from './crew'

// The agents of a run on a dot grid: the orchestrator on top, its sub-agents below with lines to
// each; a block drops in under a card that is stuck. Click or Enter opens an agent's steps on the right.
const props = defineProps<{
  agents: CrewAgent[]
  loading?: boolean
  /** No run yet: everyone idle and faint */
  empty?: boolean
}>()

const emit = defineEmits<{
  resolve: [agent: string, block: string, action: string]
  again: []
}>()

const orch = computed(() => props.agents.find(a => a.id === ORCHESTRATOR_ID)!)
const team = computed(() => props.agents.filter(a => a.id !== ORCHESTRATOR_ID))
const blocked = computed(() => team.value.filter(a => a.block && !a.block.resolved))
const stacked = ref(false)
// Top of each team card when stacked: a block under a card pushes the next ones down
const stackY = computed(() => {
  let y = STACK_Y
  return team.value.map((a) => {
    const top = y
    y += CARD_H + STACK_GAP + (blocked.value.includes(a) ? BLOCK_GAP + BLOCK_H : 0)
    return top
  })
})
const worldW = computed(() => (stacked.value ? INDENT + CARD_W : team.value.length * CARD_W + (team.value.length - 1) * GAP_X))
const worldH = computed(() => {
  if (!stacked.value) return ROW_Y + CARD_H + BLOCK_GAP + BLOCK_H
  const last = team.value.at(-1)
  return (stackY.value.at(-1) ?? 0) + CARD_H + (last && blocked.value.includes(last) ? BLOCK_GAP + BLOCK_H : 0)
})

function pos(a: CrewAgent) {
  if (a.id === ORCHESTRATOR_ID) return { x: stacked.value ? 0 : (worldW.value - CARD_W) / 2, y: 0 }
  const i = team.value.indexOf(a)
  return stacked.value ? { x: INDENT, y: stackY.value[i]! } : { x: i * (CARD_W + GAP_X), y: ROW_Y }
}
function spine(y: number) {
  return `M${SPINE_X} ${CARD_H}V${y - R}Q${SPINE_X} ${y} ${SPINE_X + R} ${y}H${INDENT}`
}
const lines = computed(() => {
  const o = pos(orch.value)
  return team.value.map((a) => {
    const p = pos(a)
    if (stacked.value) {
      const y = p.y + 24
      return { a, d: spine(y), from: [SPINE_X, CARD_H], to: [INDENT, y] }
    }
    return { a, d: elbow(o.x + CARD_W / 2, CARD_H, p.x + CARD_W / 2, ROW_Y), from: [o.x + CARD_W / 2, CARD_H], to: [p.x + CARD_W / 2, ROW_Y] }
  })
})

function tone(a: CrewAgent) {
  return a.block && !a.block.resolved ? a.block.tone : undefined
}
function count(a: CrewAgent) {
  const done = a.steps.filter(s => s.state === 'done').length
  return a.steps.length ? ` · ${done}/${Math.max(a.total ?? 0, a.steps.length)}` : ''
}
function label(a: CrewAgent) {
  const stuck = a.block && !a.block.resolved ? `, stuck on: ${a.block.title}` : ''
  return `${a.name}, ${a.role}, ${CHIP[a.state].label}${stuck}`
}

/* ---------- View: fit, zoom, pan ---------- */
const stage = useTemplateRef<HTMLElement>('stage')
const view = reactive({ s: 1, x: 0, y: 0 })
function fit() {
  const el = stage.value
  if (!el) return
  const w = el.clientWidth
  const h = el.clientHeight
  stacked.value = w < STACK_BELOW
  if (stacked.value) {
    view.s = 1
    view.x = (w - worldW.value) / 2
    view.y = STACK_TOP
    return
  }
  const s = Math.min(1, (w - 96) / worldW.value, (h - 140) / worldH.value)
  view.s = s
  view.x = (w - worldW.value * s) / 2
  view.y = (h - worldH.value * s) / 2
}
function zoom(f: number) {
  const el = stage.value
  if (!el) return
  const cx = el.clientWidth / 2
  const cy = el.clientHeight / 2
  const s = Math.min(1.6, Math.max(0.4, view.s * f))
  view.x = cx - ((cx - view.x) * s) / view.s
  view.y = cy - ((cy - view.y) * s) / view.s
  view.s = s
}
let drag: { x: number, y: number, vx: number, vy: number } | null = null
const dragging = ref(false)
function down(e: PointerEvent) {
  if ((e.target as HTMLElement).closest('.acc-card, .acc-block, .acc-tb, .acc-detail')) return
  drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
  dragging.value = true
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!drag || !stage.value) return
  const scale = stage.value.getBoundingClientRect().width / (stage.value.offsetWidth || 1)
  view.x = drag.vx + (e.clientX - drag.x) / scale
  view.y = drag.vy + (e.clientY - drag.y) / scale
}
function up() {
  drag = null
  dragging.value = false
}
let ro: ResizeObserver | undefined
onMounted(() => {
  fit()
  ro = new ResizeObserver(fit)
  if (stage.value) ro.observe(stage.value)
})
onBeforeUnmount(() => ro?.disconnect())

/* ---------- Keyboard and details ---------- */
const focusId = ref('research')
const openId = ref<string>()
const opened = computed(() => props.agents.find(a => a.id === openId.value))
const cards = ref<Record<string, HTMLElement>>({})
function setCard(id: string, el: unknown) {
  if (el) cards.value[id] = el as HTMLElement
}
function focusCard(id: string) {
  focusId.value = id
  nextTick(() => cards.value[id]?.focus())
}
function onKey(e: KeyboardEvent, a: CrewAgent) {
  if (e.target !== e.currentTarget) return
  const i = team.value.indexOf(a)
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    if (a.id === ORCHESTRATOR_ID) return focusCard(team.value[0]!.id)
    const next = team.value[Math.min(team.value.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)))]!
    focusCard(next.id)
  }
  else if (e.key === 'ArrowUp') {
    e.preventDefault()
    focusCard(stacked.value && i > 0 ? team.value[i - 1]!.id : ORCHESTRATOR_ID)
  }
  else if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (a.id === ORCHESTRATOR_ID) focusCard(team.value[0]!.id)
    else if (stacked.value) focusCard(team.value[Math.min(team.value.length - 1, i + 1)]!.id)
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    toggle(a.id)
  }
  else if (e.key === 'Escape' && openId.value) {
    openId.value = undefined
  }
}
function toggle(id: string) {
  openId.value = openId.value === id ? undefined : id
  focusId.value = id
}
function close() {
  const id = openId.value
  openId.value = undefined
  if (id) focusCard(id)
}

/** Opens an agent's steps, e.g. from the chat */
defineExpose({ open: (id: string) => { openId.value = id; focusId.value = id } })

// The light on a working line: a fading trail of stacked dashes that runs down, then rests
const TRAIL = 8
const lit = new WeakSet<Element>()
function runLight(el: unknown) {
  if (!(el instanceof SVGGElement) || lit.has(el)) return
  lit.add(el)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.querySelectorAll('path').forEach((p, i) => {
    const L = p.getTotalLength()
    const shift = i * 2.75
    p.style.strokeDasharray = `${44 - i * 5.5} ${L}`
    p.animate([
      { strokeDashoffset: 44 - shift, opacity: 1 },
      { offset: 0.72, strokeDashoffset: -(L - 88) - shift, opacity: 0 },
      { strokeDashoffset: -(L - 88) - shift, opacity: 0 },
    ], { duration: 2500, iterations: Infinity, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'both' })
  })
}

// A new block glows once on its card
const glow = ref(new Set<string>())
watch(() => blocked.value.map(a => a.id).join(), (now, before) => {
  const was = new Set((before ?? '').split(','))
  for (const id of now.split(',').filter(Boolean)) {
    if (was.has(id)) continue
    glow.value = new Set([...glow.value, id])
    setTimeout(() => {
      const s = new Set(glow.value)
      s.delete(id)
      glow.value = s
    }, 1800)
  }
})

const worldStyle = computed(() => ({ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }))
const gridStyle = computed(() => ({ backgroundSize: `${18 * view.s}px ${18 * view.s}px`, backgroundPosition: `${view.x}px ${view.y}px` }))
</script>

<template>
  <div
    ref="stage"
    class="acc relative h-full overflow-hidden"
    :style="gridStyle"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <div class="acc-world" :data-drag="dragging || undefined" :style="worldStyle">
      <svg class="acc-lines" :width="worldW" :height="worldH" aria-hidden="true">
        <g v-for="l in lines" :key="l.a.id" :data-state="loading || empty ? 'idle' : l.a.state" :data-tone="tone(l.a)" :style="{ '--acc-color': l.a.color }">
          <path class="acc-line" :d="l.d" />
          <g v-if="!loading && l.a.state === 'running'" :ref="runLight" class="acc-light">
            <path v-for="i in TRAIL" :key="i" :d="l.d" />
          </g>
          <circle :cx="l.from[0]" :cy="l.from[1]" r="3" class="acc-end" />
          <circle :cx="l.to[0]" :cy="l.to[1]" r="3" class="acc-end" />
        </g>
        <g v-for="a in blocked" :key="`b-${a.id}`" :data-tone="tone(a)" data-link>
          <path class="acc-line" :d="`M${pos(a).x + CARD_W / 2} ${pos(a).y + CARD_H}V${pos(a).y + CARD_H + BLOCK_GAP}`" />
        </g>
      </svg>

      <div role="list" aria-label="Agents in this run">
        <div
          v-for="a in agents"
          :key="a.id"
          :ref="el => setCard(a.id, el)"
          class="acc-card"
          role="listitem"
          :tabindex="focusId === a.id ? 0 : -1"
          :data-state="loading ? 'loading' : empty ? 'idle' : a.state"
          :data-tone="tone(a)"
          :data-glow="glow.has(a.id) || undefined"
          :data-open="openId === a.id || undefined"
          :aria-label="loading ? 'Loading' : label(a)"
          :aria-expanded="openId === a.id"
          aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Escape"
          :style="{ left: `${pos(a).x}px`, top: `${pos(a).y}px` }"
          @click="!loading && toggle(a.id)"
          @focus="focusId = a.id"
          @keydown="onKey($event, a)"
        >
          <template v-if="loading">
            <span class="flex items-center gap-2"><Skeleton :width="24" :height="24" :radius="7" /><Skeleton :width="90" :height="9" :radius="5" /></span>
            <Skeleton :width="150" :height="8" :radius="4" />
            <Skeleton :width="150" :height="8" :radius="4" class="mt-1" />
            <Skeleton :width="180" :height="8" :radius="4" />
          </template>
          <template v-else>
            <span class="acc-head">
              <span class="acc-tile"><PixelMark :cells="a.dots" :color="a.color" :twinkle="a.state === 'running'" /></span>
              <b class="min-w-0 flex-1 truncate font-medium text-(--as-strong)">{{ a.name }}</b>
              <span class="acc-chip" :data-state="empty ? 'idle' : a.state">
                <Spinner v-if="!empty && a.state === 'running'" :size="11" />
                <UIcon v-else-if="!empty && CHIP[a.state].icon" :name="CHIP[a.state].icon!" class="size-[11px]" />
                {{ CHIP[empty ? 'idle' : a.state].label }}
              </span>
            </span>
            <span class="acc-role truncate">{{ a.role }} · {{ a.model }}<span class="tabular-nums">{{ count(a) }}</span></span>
            <ol class="acc-steps">
              <li v-if="!a.steps.length" data-state="idle">
                {{ a.state === 'queued' ? 'Waits for its turn' : 'Nothing yet' }}
              </li>
              <li v-for="s in a.steps.slice(-3)" :key="s.id" :data-state="s.state">
                <i aria-hidden="true">
                  <Spinner v-if="s.state === 'running'" :size="12" />
                  <UIcon v-else :name="STEP_ICON[s.state]!" class="size-2.5" />
                </i>
                <span class="truncate" :title="s.label">{{ s.label }}</span>
              </li>
            </ol>
          </template>
        </div>
      </div>

      <TransitionGroup name="acc-drop">
        <div
          v-for="a in blocked"
          :key="`${a.id}-${a.block!.id}`"
          class="acc-block"
          :data-tone="a.block!.tone"
          :style="{ left: `${pos(a).x}px`, top: `${pos(a).y + CARD_H + BLOCK_GAP}px` }"
        >
          <b class="flex items-center gap-2 font-medium text-(--as-strong)">
            <UIcon name="i-hugeicons-alert-02" class="acc-block-icon size-[13px] shrink-0" />
            <span class="truncate">{{ a.block!.title }}</span>
          </b>
          <span class="truncate text-xs text-(--as-muted)">{{ a.block!.detail }}</span>
          <span class="mt-1.5 flex gap-1" role="group" :aria-label="`${a.name}: ${a.block!.title}`">
            <button v-for="(act, i) in a.block!.actions" :key="act.id" type="button" class="acc-btn" :data-primary="i === 0 || undefined" @click="emit('resolve', a.id, a.block!.id, act.id)">
              <UIcon v-if="act.icon" :name="act.icon" class="size-3" />{{ act.short }}
            </button>
          </span>
        </div>
      </TransitionGroup>
    </div>

    <!-- An agent's steps, over the canvas -->
    <Transition name="acc-slide">
      <aside v-if="opened && !loading" class="acc-detail" :aria-label="`${opened.name}'s steps`" @keydown.esc="close">
        <header class="flex items-center gap-2">
          <span class="acc-tile"><PixelMark :cells="opened.dots" :color="opened.color" :twinkle="opened.state === 'running'" /></span>
          <b class="min-w-0 flex-1 truncate text-[13px] font-medium text-(--as-strong)">{{ opened.name }}</b>
          <span class="acc-chip" :data-state="opened.state">{{ CHIP[opened.state].label }}</span>
          <button type="button" class="acc-x" aria-label="Close the steps" @click="close">
            <UIcon name="i-hugeicons-cancel-01" class="size-3.5" />
          </button>
        </header>
        <p class="m-0 text-xs text-(--as-muted)">
          {{ opened.role }} · {{ opened.model }}
        </p>
        <span class="acc-label">Steps</span>
        <ol class="acc-steps acc-steps-lg">
          <li v-if="!opened.steps.length" data-state="idle">
            {{ opened.state === 'queued' ? 'Waits for its turn' : 'Nothing yet' }}
          </li>
          <li v-for="s in opened.steps" :key="s.id" :data-state="s.state">
            <i aria-hidden="true">
              <Spinner v-if="s.state === 'running'" :size="12" />
              <UIcon v-else :name="STEP_ICON[s.state]!" class="size-2.5" />
            </i>
            <span>{{ s.label }}<span class="sr-only">, {{ s.state }}</span></span>
          </li>
        </ol>
        <div v-if="opened.block && !opened.block.resolved" class="acc-block acc-block-inline" :data-tone="opened.block.tone">
          <b class="flex items-center gap-2 font-medium text-(--as-strong)">
            <UIcon name="i-hugeicons-alert-02" class="acc-block-icon size-[13px] shrink-0" />{{ opened.block.title }}
          </b>
          <span class="text-xs text-(--as-muted)">{{ opened.block.detail }}</span>
          <span class="mt-1.5 flex flex-wrap gap-1" role="group" :aria-label="opened.block.title">
            <button v-for="(act, i) in opened.block.actions" :key="act.id" type="button" class="acc-btn" :data-primary="i === 0 || undefined" @click="emit('resolve', opened.id, opened.block.id, act.id)">
              <UIcon v-if="act.icon" :name="act.icon" class="size-3" />{{ act.long }}
            </button>
          </span>
        </div>
      </aside>
    </Transition>

    <div class="acc-tb" role="toolbar" aria-label="Canvas">
      <UTooltip v-for="b in [{ l: 'Zoom out', i: 'i-hugeicons-minus-sign', f: () => zoom(1 / 1.2) }, { l: 'Zoom in', i: 'i-hugeicons-plus-sign', f: () => zoom(1.2) }]" :key="b.l" :text="b.l">
        <button type="button" :aria-label="b.l" @click="b.f">
          <UIcon :name="b.i" class="size-[15px]" />
        </button>
      </UTooltip>
      <span class="acc-sep" aria-hidden="true" />
      <UTooltip text="Fit to view">
        <button type="button" aria-label="Fit to view" @click="fit">
          <UIcon name="i-hugeicons-arrow-expand" class="size-[15px]" />
        </button>
      </UTooltip>
      <UTooltip text="Run again">
        <button type="button" aria-label="Run again" :disabled="loading || empty" @click="emit('again')">
          <UIcon name="i-hugeicons-reload" class="size-[15px]" />
        </button>
      </UTooltip>
    </div>
  </div>
</template>

<style>
.acc {
  --acc-bg: #fafafa;
  --acc-dot: rgba(0, 0, 0, 0.13);
  --acc-wait: #e8a33d;
  --acc-error: #e5484d;
  --acc-good: #1e8a4f;
  --acc-line: rgba(0, 0, 0, 0.12);
  --acc-wait-edge: rgba(255, 156, 0, 0.45);
  --acc-error-edge: rgba(240, 68, 56, 0.45);
  --acc-wait-wave: #ff9c00;
  --acc-error-wave: #f04438;
  --acc-wave-a: 24%;
  --acc-error-wave-a: 20%;
  --acc-float: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 4px 16px -4px rgba(0, 0, 0, 0.08);
  background-color: var(--acc-bg);
  background-image: radial-gradient(circle, var(--acc-dot) 0.8px, transparent 1.1px);
  touch-action: none;
  cursor: grab;
}
:where(.dark, [data-theme="dark"]) .acc {
  --acc-bg: #151517;
  --acc-dot: rgba(255, 255, 255, 0.11);
  --acc-wait: #d9973a;
  --acc-error: #e5534b;
  --acc-good: #7dcf9f;
  --acc-line: rgba(255, 255, 255, 0.14);
  --acc-wait-edge: rgba(255, 179, 92, 0.45);
  --acc-error-edge: rgba(255, 107, 95, 0.5);
  --acc-wait-wave: #ffb35c;
  --acc-error-wave: #ff6b5f;
  --acc-error-wave-a: 24%;
  --acc-float: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 4px 16px -4px rgba(0, 0, 0, 0.5);
}
.acc-world {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  transition: transform 420ms var(--as-ease);
}
.acc-world[data-drag] {
  transition: none;
}
.acc-lines {
  position: absolute;
  overflow: visible;
}
.acc-line {
  fill: none;
  stroke: color-mix(in srgb, var(--acc-color) 50%, var(--as-card));
  stroke-width: 1.5;
  stroke-linecap: round;
  transition: stroke 300ms;
}
.acc-end {
  fill: var(--as-card);
  stroke: color-mix(in srgb, var(--acc-color) 50%, var(--as-card));
  stroke-width: 1.5;
  transition: stroke 300ms;
}
.acc-lines [data-state="idle"] :is(.acc-line, .acc-end),
.acc-lines [data-state="queued"] :is(.acc-line, .acc-end) {
  stroke: var(--acc-line);
}
.acc-lines [data-tone]:not([data-link]) .acc-line {
  stroke-dasharray: 4 4;
}
.acc-lines [data-tone="wait"] :is(.acc-line, .acc-end) {
  stroke: var(--acc-wait-edge);
}
.acc-lines [data-tone="error"] :is(.acc-line, .acc-end) {
  stroke: var(--acc-error-edge);
}
.acc-light path {
  fill: none;
  stroke: var(--acc-color);
  stroke-width: 1.5;
  stroke-opacity: 0.2;
  opacity: 0;
  filter: drop-shadow(0 0 1.5px color-mix(in srgb, var(--acc-color) 30%, transparent));
}
.acc-card {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 248px;
  height: 152px;
  padding: 12px 12px 10px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
  font-size: 13px;
  cursor: pointer;
  transition: box-shadow 160ms, opacity 240ms;
}
.acc-card[data-state="idle"],
.acc-card[data-state="queued"] {
  opacity: 0.62;
}
.acc-card[data-tone="wait"] {
  --acc-edge: var(--acc-wait-edge);
  --acc-pulse: color-mix(in srgb, var(--acc-wait-wave) var(--acc-wave-a), transparent);
  box-shadow: 0 0 0 1px var(--acc-edge), 0 4px 16px -6px rgba(178, 94, 0, 0.2);
}
.acc-card[data-tone="error"] {
  --acc-edge: var(--acc-error-edge);
  --acc-pulse: color-mix(in srgb, var(--acc-error-wave) var(--acc-error-wave-a), transparent);
  box-shadow: 0 0 0 1px var(--acc-edge), 0 4px 16px -6px rgba(215, 36, 0, 0.18);
}
.acc-card > * {
  position: relative;
  z-index: 1;
}
.acc-card[data-open] {
  box-shadow: 0 0 0 1.5px var(--as-accent), var(--as-shadow-card);
}
/* Once, when a block lands: a ring drifts off the card and a wave runs down from the line */
.acc-card[data-glow] {
  animation: acc-flash 1.8s cubic-bezier(0.25, 0.8, 0.3, 1) both;
}
.acc-card[data-glow]::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(circle at 50% 0, transparent calc(var(--acc-wave) - 150px), color-mix(in srgb, var(--acc-pulse) 35%, transparent) calc(var(--acc-wave) - 95px), color-mix(in srgb, var(--acc-pulse) 80%, transparent) calc(var(--acc-wave) - 50px), var(--acc-pulse) calc(var(--acc-wave) - 22px), color-mix(in srgb, var(--acc-pulse) 45%, transparent) calc(var(--acc-wave) + 6px), transparent calc(var(--acc-wave) + 34px));
  pointer-events: none;
  animation: acc-wave 1.1s cubic-bezier(0.25, 0.8, 0.3, 1) both;
}
@property --acc-wave {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}
@keyframes acc-flash {
  from { outline: 1px solid var(--acc-edge); outline-offset: 0; }
  to { outline: 1px solid transparent; outline-offset: 12px; }
}
@keyframes acc-wave {
  from { --acc-wave: 0px; opacity: 1; }
  60% { opacity: 1; }
  to { --acc-wave: 400px; opacity: 0; }
}
.acc-card:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 2px;
}
.acc-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.acc-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.acc-chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 19px;
  padding: 0 6px 0 5px;
  border-radius: 5px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
}
.acc-chip[data-state="running"] {
  background: color-mix(in srgb, var(--as-accent) 18%, transparent);
  color: var(--as-accent);
}
.acc-chip[data-state="waiting"] {
  background: color-mix(in srgb, var(--acc-wait) 18%, transparent);
  color: var(--acc-wait);
}
.acc-chip[data-state="failed"] {
  background: color-mix(in srgb, var(--acc-error) 16%, transparent);
  color: var(--acc-error);
}
.acc-chip[data-state="done"] {
  background: color-mix(in srgb, var(--acc-good) 16%, transparent);
  color: var(--acc-good);
}
.acc-role {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.acc-steps {
  display: grid;
  gap: 3px;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}
.acc-steps li {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  color: var(--as-text);
  font-size: 12px;
  line-height: 16px;
}
.acc-steps li[data-state="idle"] {
  color: var(--as-faint);
}
.acc-steps li[data-state="running"],
.acc-steps li[data-state="waiting"],
.acc-steps li[data-state="failed"] {
  color: var(--as-ink);
  font-weight: 500;
}
.acc-steps li[data-state="skipped"] {
  color: var(--as-muted);
  text-decoration: line-through;
}
.acc-steps i {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
.acc-steps [data-state="done"] i,
.acc-steps [data-state="skipped"] i {
  background: var(--as-muted);
  color: var(--as-card);
}
.acc-steps [data-state="running"] i {
  color: var(--as-accent);
}
.acc-steps [data-state="waiting"] i {
  color: var(--acc-wait);
}
.acc-steps [data-state="failed"] i {
  color: var(--acc-error);
}
.acc-steps-lg li {
  font-size: 13px;
  line-height: 20px;
}
.acc-block {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 248px;
  min-height: 96px;
  padding: 10px 10px 10px 12px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: 0 0 0 1px var(--acc-edge), var(--acc-float);
  font-size: 13px;
  --acc-tone: var(--acc-wait);
  --acc-edge: var(--acc-wait-edge);
}
.acc-block[data-tone="error"] {
  --acc-tone: var(--acc-error);
  --acc-edge: var(--acc-error-edge);
}
.acc-block-inline {
  position: relative;
  width: auto;
  min-height: 0;
  margin-top: 6px;
}
.acc-block-icon {
  color: var(--acc-tone);
}
.acc-btn {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
}
.acc-btn:hover {
  background: var(--as-hover);
}
.acc-btn[data-primary] {
  background: rgba(0, 0, 0, 0.88);
  box-shadow: none;
  color: var(--as-card);
}
:where(.dark, [data-theme="dark"]) .acc-btn[data-primary] {
  background: rgba(255, 255, 255, 0.9);
}
.acc-btn[data-primary]:hover {
  opacity: 0.9;
}
.acc-btn:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 1px;
}
.acc-drop-enter-active {
  transition: opacity 280ms var(--as-ease), transform 280ms var(--as-ease);
}
.acc-drop-enter-from {
  opacity: 0;
  transform: translateY(-6px);
}
.acc-detail {
  position: absolute;
  top: 56px;
  right: 10px;
  bottom: 10px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 340px;
  padding: 14px;
  overflow-y: auto;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 16px 40px -12px rgba(0, 0, 0, 0.3);
  cursor: default;
}
.acc-label {
  margin-top: 10px;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
}
.acc-x {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--as-muted);
}
.acc-x:hover {
  background: var(--as-hover);
  color: var(--as-ink);
}
.acc-slide-enter-active,
.acc-slide-leave-active {
  transition: opacity 240ms var(--as-ease), transform 240ms var(--as-ease);
}
.acc-slide-enter-from,
.acc-slide-leave-to {
  opacity: 0;
  transform: translateX(16px);
}
.acc-tb {
  position: absolute;
  bottom: 12px;
  left: 12px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 4px 16px -4px rgba(0, 0, 0, 0.2);
  cursor: default;
}
.acc-tb button {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-muted);
}
.acc-tb button:hover:not(:disabled) {
  background: var(--as-hover);
  color: var(--as-ink);
}
.acc-tb button:disabled {
  opacity: 0.5;
}
.acc-sep {
  width: 0.5px;
  height: 16px;
  margin: 0 4px;
  background: var(--as-line-strong);
}
@media (prefers-reduced-motion: reduce) {
  .acc-world,
  .acc-card {
    transition: none;
  }
  .acc-light {
    display: none;
  }
  .acc-card[data-glow],
  .acc-card[data-glow]::before {
    animation: none;
  }
  .acc-card[data-glow]::before {
    opacity: 0;
  }
  .acc-drop-enter-active {
    transition: none;
  }
}
</style>
