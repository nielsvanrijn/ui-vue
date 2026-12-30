<script lang="ts">
export interface WindowAgent { id: string, name: string }

/** Minutes from midnight → "09:05", wrapping around the clock */
export function clockLabel(min: number) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Minutes → "1h 05m" or "45m" */
export function lengthLabel(min: number) {
  const m = Math.max(0, Math.round(min))
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const LABEL_W = 32
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'

export interface RunWindowProps {
  /** The ruler, in minutes from midnight, e.g. [510, 690] */
  range: [number, number]
  /** The window, in minutes from midnight */
  start: number
  end: number
  /** Now, in minutes – a thin line */
  now?: number
  /** Makes the window movable */
  onChange?: (start: number, end: number) => void
  /** What the window snaps to, in minutes */
  step?: number
  agent?: WindowAgent
  label?: string
  title?: string
  /** Iconify name of the mark before the title */
  icon?: string
  actionLabel?: string
  onAction?: () => void
}

const props = withDefaults(defineProps<RunWindowProps>(), {
  now: undefined,
  onChange: undefined,
  step: 5,
  agent: undefined,
  label: 'Run',
  title: 'Run Window',
  icon: undefined,
  actionLabel: 'Open',
  onAction: undefined,
})
defineSlots<{ icon?: () => unknown }>()

const uid = useId()
const r0 = computed(() => Math.min(props.range[0], props.range[1]))
const r1 = computed(() => Math.max(props.range[0], props.range[1], r0.value + 1))
const span = computed(() => r1.value - r0.value)
const step = computed(() => (props.step > 0 ? props.step : 5))
const minLen = computed(() => Math.min(step.value * 2, span.value))

// Kept inside the ruler and at least two steps long
const win = computed(() => {
  const s = clamp(props.start, r0.value, r1.value - minLen.value)
  const e = clamp(props.end, s + minLen.value, r1.value)
  return { s, e }
})
const pct = (m: number) => ((m - r0.value) / span.value) * 100

const trackEl = ref<HTMLElement>()
const width = ref(460)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!trackEl.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(([e]) => (width.value = Math.max(80, e!.contentRect.width)))
  ro.observe(trackEl.value)
})
onBeforeUnmount(() => ro?.disconnect())
const px = (m: number) => (pct(m) / 100) * width.value

const ticks = computed(() => {
  const every = span.value <= 240 ? 15 : span.value <= 720 ? 60 : 180
  const tall = every === 15 ? 60 : every * 3
  const out: { m: number, tall: boolean }[] = []
  for (let m = Math.ceil(r0.value / every) * every; m <= r1.value; m += every) out.push({ m, tall: m % tall === 0 })
  return out
})

// Labels above the ruler: the window's times win, the ruler's own step aside
const labels = computed(() => {
  const w = width.value
  const xs = px(win.value.s)
  const xe = px(win.value.e)
  const out: { key: string, text: string, left: number, strong: boolean }[] = []
  if (xe - xs < LABEL_W + 10) {
    const text = `${clockLabel(win.value.s)}–${clockLabel(win.value.e)}`
    const half = LABEL_W + 2
    out.push({ key: 'w', text, left: clamp((xs + xe) / 2, half, w - half) - half, strong: true })
  }
  else {
    out.push({ key: 's', text: clockLabel(win.value.s), left: clamp(xs - LABEL_W / 2, 0, w - LABEL_W), strong: true })
    out.push({ key: 'e', text: clockLabel(win.value.e), left: clamp(xe - LABEL_W / 2, 0, w - LABEL_W), strong: true })
  }
  const lo = Math.min(...out.map(l => l.left))
  const hi = Math.max(...out.map(l => l.left + (l.key === 'w' ? (LABEL_W + 2) * 2 : LABEL_W)))
  if (lo > LABEL_W + 8) out.unshift({ key: 'r0', text: clockLabel(r0.value), left: 0, strong: false })
  if (hi < w - LABEL_W - 8) out.push({ key: 'r1', text: clockLabel(r1.value), left: w - LABEL_W, strong: false })
  return out
})
const labelTicks = computed(() => {
  const keys = new Set(labels.value.map(l => l.key))
  const out: { m: number, edge: boolean }[] = []
  if (keys.has('r0')) out.push({ m: r0.value, edge: true })
  out.push({ m: win.value.s, edge: false }, { m: win.value.e, edge: false })
  if (keys.has('r1')) out.push({ m: r1.value, edge: true })
  return out
})

const nowIn = computed(() => props.now !== undefined && props.now >= r0.value && props.now <= r1.value)
const phase = computed(() => {
  if (props.now === undefined) return 'idle'
  if (props.now < win.value.s) return 'before'
  if (props.now < win.value.e) return 'running'
  return 'after'
})
const nowShare = computed(() => (props.now === undefined ? 0 : clamp((props.now - win.value.s) / (win.value.e - win.value.s), 0, 1) * 100))
const status = computed(() => {
  switch (phase.value) {
    case 'before': return `Starts in ${lengthLabel(win.value.s - props.now!)}`
    case 'running': return `Running · ${lengthLabel(win.value.e - props.now!)} left`
    case 'after': return 'Done'
    default: return `${clockLabel(win.value.s)}–${clockLabel(win.value.e)}`
  }
})
const times = computed(() => `${clockLabel(win.value.s)} to ${clockLabel(win.value.e)}`)

// Dragging the window or a grip, snapped to the step
type Mode = 'move' | 'start' | 'end'
const drag = ref<{ mode: Mode, x: number, s: number, e: number } | null>(null)
const snap = (m: number) => Math.round(m / step.value) * step.value
function apply(mode: Mode, s0: number, e0: number, dm: number) {
  const len = e0 - s0
  if (mode === 'move') {
    const s = clamp(snap(s0 + dm), r0.value, r1.value - len)
    return [s, s + len] as const
  }
  if (mode === 'start') return [clamp(snap(s0 + dm), r0.value, e0 - minLen.value), e0] as const
  return [s0, clamp(snap(e0 + dm), s0 + minLen.value, r1.value)] as const
}
function emit(s: number, e: number) {
  if (s !== win.value.s || e !== win.value.e) props.onChange?.(s, e)
}
function onDown(mode: Mode, ev: PointerEvent) {
  if (!props.onChange || ev.button !== 0) return
  ev.preventDefault()
  ev.stopPropagation()
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
  ;(ev.currentTarget as HTMLElement).focus({ preventScroll: true })
  drag.value = { mode, x: ev.clientX, s: win.value.s, e: win.value.e }
}
function onMove(ev: PointerEvent) {
  const d = drag.value
  if (!d) return
  const dir = getComputedStyle(trackEl.value!).direction === 'rtl' ? -1 : 1
  const dm = ((ev.clientX - d.x) / width.value) * span.value * dir
  emit(...apply(d.mode, d.s, d.e, dm))
}
function onUp() {
  drag.value = null
}
function onKey(mode: Mode, ev: KeyboardEvent) {
  if (!props.onChange) return
  const by = ev.shiftKey ? 30 : step.value
  let dm = 0
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') dm = by
  else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') dm = -by
  else return
  if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && getComputedStyle(ev.currentTarget as HTMLElement).direction === 'rtl') dm = -dm
  ev.preventDefault()
  ev.stopPropagation()
  emit(...apply(mode, win.value.s, win.value.e, dm))
}
</script>

<template>
  <section class="rwn @container w-full min-w-0 rounded-xl p-0.5" :aria-labelledby="`${uid}-t`">
    <header class="flex h-12 items-center gap-2.5 ps-3 pe-2.5">
      <span class="rwn-raised rwn-icon grid size-7 shrink-0 place-items-center rounded-lg">
        <slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-4" />
          <svg v-else class="size-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="2" y="3" width="12" height="11" rx="2.5" stroke="currentColor" stroke-width="1.5" />
            <path d="M2 6.75h12M5.25 1.75v2.5M10.75 1.75v2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            <rect x="5" y="9" width="6" height="2.5" rx="1" fill="currentColor" />
          </svg>
        </slot>
      </span>
      <h3 :id="`${uid}-t`" class="rwn-strong m-0 min-w-0 flex-1 truncate text-[14px] leading-5 font-medium" :title="title">{{ title }}</h3>
      <button
        v-if="onAction"
        type="button"
        class="rwn-raised rwn-btn rwn-strong inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md ps-2.5 pe-2 text-[13px] font-medium"
        @click="onAction()"
      >
        {{ actionLabel }}
        <svg class="rwn-muted size-3.5 rtl:-scale-x-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-5-5 5 5-5 5" /></svg>
      </button>
    </header>

    <div class="rwn-panel rounded-[10px]" :data-phase="phase">
      <div class="relative h-[26px]" aria-hidden="true">
        <span
          v-for="l in labels"
          :key="l.key"
          class="rwn-label absolute top-0 text-[11px] leading-[14px] whitespace-nowrap tabular-nums"
          :class="[l.strong ? 'rwn-label-strong font-medium' : 'rwn-muted', l.key === 'r1' && 'text-end', l.key === 'r0' ? 'rwn-label-r0' : l.key === 'r1' ? 'rwn-label-r1' : '']"
          :style="{ insetInlineStart: `${l.left}px`, minWidth: `${LABEL_W}px` }"
        >{{ l.text }}</span>
        <span v-for="t in labelTicks" :key="`lt${t.m}`" class="rwn-ltick absolute top-[17px] h-[5px] w-px" :class="t.edge && 'rwn-ltick-edge'" :style="{ insetInlineStart: `min(${pct(t.m)}%, calc(100% - 1px))` }" />
      </div>

      <div
        ref="trackEl"
        class="rwn-track relative mt-1.5 h-[38px] rounded-lg"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      >
        <span
          v-for="t in ticks"
          :key="t.m"
          class="rwn-tick absolute w-px"
          :class="t.tall ? 'top-[10px] h-[18px]' : 'top-[13px] h-3'"
          :style="{ insetInlineStart: `${pct(t.m)}%` }"
          aria-hidden="true"
        />

        <div
          class="rwn-win absolute top-0.5 z-[1] h-[34px] rounded-[7px]"
          :class="drag && 'rwn-dragging'"
          :data-movable="onChange ? '' : undefined"
          :style="{ insetInlineStart: `${pct(win.s)}%`, width: `${pct(win.e) - pct(win.s)}%` }"
          :role="onChange ? 'slider' : 'group'"
          :tabindex="onChange ? 0 : undefined"
          :aria-label="onChange ? `Move the window, ${times}` : `${agent ? `${agent.name}, ` : ''}${times}`"
          :aria-valuemin="onChange ? r0 : undefined"
          :aria-valuemax="onChange ? r1 - (win.e - win.s) : undefined"
          :aria-valuenow="onChange ? win.s : undefined"
          :aria-valuetext="onChange ? times : undefined"
          @pointerdown="onDown('move', $event)"
          @keydown="onKey('move', $event)"
        >
          <span class="rwn-fill absolute inset-0 overflow-hidden rounded-[7px]" aria-hidden="true">
            <span v-if="phase === 'running'" class="rwn-ahead absolute inset-y-0 end-0" :style="{ insetInlineStart: `${nowShare}%` }" />
            <span v-if="phase === 'running'" class="rwn-sweep absolute inset-y-0 start-0" :style="{ width: `${nowShare}%` }" />
          </span>
          <span class="relative flex h-full min-w-0 items-center gap-[7px] ps-3.5 pe-[22px] text-white" aria-hidden="true">
            <PixelMark v-if="agent" :cells="rolledPattern(agent.id || 'agent', true)" :size="12" :cell="2.5" :gap="1" :radius="0.6" :twinkle="phase === 'running'" :dim="0.25" transition="opacity 240ms ease" />
            <span v-if="agent" class="rwn-agent min-w-0 truncate text-[12px] leading-4 font-medium" :title="agent.name">{{ agent.name }}</span>
          </span>
          <template v-if="onChange">
            <span
              class="rwn-grip rwn-grip-start absolute top-1 start-0.5 h-[26px] w-[min(14px,calc(50%-2px))] rounded-[4px]"
              role="slider"
              tabindex="0"
              aria-label="Start"
              :aria-valuemin="r0"
              :aria-valuemax="win.e - minLen"
              :aria-valuenow="win.s"
              :aria-valuetext="clockLabel(win.s)"
              @pointerdown="onDown('start', $event)"
              @keydown="onKey('start', $event)"
            />
            <span
              class="rwn-grip rwn-grip-end absolute top-1 end-0.5 h-[26px] w-[min(14px,calc(50%-2px))] rounded-[4px]"
              role="slider"
              tabindex="0"
              aria-label="End"
              :aria-valuemin="win.s + minLen"
              :aria-valuemax="r1"
              :aria-valuenow="win.e"
              :aria-valuetext="clockLabel(win.e)"
              @pointerdown="onDown('end', $event)"
              @keydown="onKey('end', $event)"
            />
          </template>
        </div>

        <span
          v-if="nowIn"
          class="rwn-now pointer-events-none absolute -top-1 h-[46px] w-[1.5px] rounded-[1px]"
          :style="{ insetInlineStart: `calc(${pct(now!)}% - 0.75px)` }"
          aria-hidden="true"
        />
      </div>

      <div class="mt-2.5 flex items-center justify-between gap-3 text-[12px] leading-4">
        <span class="rwn-text min-w-0 truncate">{{ label }}<span class="rwn-faint"> · </span><span class="rwn-muted tabular-nums">{{ lengthLabel(win.e - win.s) }}</span></span>
        <span :key="phase" class="rwn-status shrink-0 tabular-nums" :class="phase !== 'running' && 'rwn-muted'">{{ status }}</span>
      </div>
    </div>
  </section>
</template>

<style>
.rwn {
  --rwn-focus: rgb(0 96 226 / 0.7);
  --ui-rwn-from: #ee3e9e;
  --ui-rwn-to: #f04438;
  --ui-rwn-icon: #f04438;
  --ui-rwn-pink: #ee3e9e;
  --ui-rwn-fg: #000;
  --ui-rwn-text: rgb(0 0 0 / 0.88);
  --ui-rwn-dim: rgb(0 0 0 / 0.45);
  --ui-rwn-faint: rgb(0 0 0 / 0.27);
  --ui-rwn-tick: rgb(0 0 0 / 0.1);
  --ui-rwn-band: rgb(0 0 0 / 0.03);
  --ui-rwn-ahead: rgb(255 255 255 / 0.42);
  --ui-rwn-line: rgb(0 0 0 / 0.06);
  --ui-rwn-raised: #fff;
  --ui-rwn-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-rwn-hover: #f7f7f7;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: rgb(0 0 0 / 0.61);
  background: rgb(0 0 0 / 0.02);
  box-shadow: inset 0 0 0 0.5px var(--ui-rwn-line);
}
.dark .rwn, [data-theme="dark"] .rwn {
  --rwn-focus: rgb(77 141 255 / 0.8);
  --ui-rwn-from: #e2449c;
  --ui-rwn-to: #f25a4e;
  --ui-rwn-icon: #ff6b5f;
  --ui-rwn-pink: #f45cae;
  --ui-rwn-fg: #fff;
  --ui-rwn-text: rgb(255 255 255 / 0.9);
  --ui-rwn-dim: rgb(255 255 255 / 0.45);
  --ui-rwn-faint: rgb(255 255 255 / 0.28);
  --ui-rwn-tick: rgb(255 255 255 / 0.14);
  --ui-rwn-band: rgb(255 255 255 / 0.04);
  --ui-rwn-ahead: rgb(28 28 31 / 0.5);
  --ui-rwn-line: rgb(255 255 255 / 0.08);
  --ui-rwn-raised: #1c1c1f;
  --ui-rwn-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-rwn-hover: #252528;
  color: rgb(255 255 255 / 0.62);
  background: rgb(255 255 255 / 0.024);
}
.rwn-strong { color: var(--ui-rwn-fg); }
.rwn-text { color: var(--ui-rwn-text); }
.rwn-muted { color: var(--ui-rwn-dim); }
.rwn-faint { color: var(--ui-rwn-faint); }
.rwn-icon { color: var(--ui-rwn-icon); }
.rwn-raised, .rwn-panel { background: var(--ui-rwn-raised); box-shadow: var(--ui-rwn-raise); }
.rwn-panel { padding: 27px 18px; }
.rwn-btn { cursor: pointer; transition: background-color 150ms ease; }
.rwn-btn:hover { background: var(--ui-rwn-hover); }
.rwn-btn:focus-visible { outline: 2px solid var(--rwn-focus); outline-offset: 2px; }

.rwn-label { transition: inset-inline-start 260ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.rwn-label-strong { color: var(--ui-rwn-text); text-align: center; }
.rwn-ltick { background: var(--ui-rwn-text); transition: inset-inline-start 260ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.rwn-ltick-edge { background: var(--ui-rwn-faint); }
.rwn-track::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(90deg, transparent, var(--ui-rwn-band) 8%, var(--ui-rwn-band) 92%, transparent);
}
.rwn-tick { background: var(--ui-rwn-tick); }
.rwn-status { animation: rwn-in 220ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.rwn-status:not(.rwn-muted) { color: var(--ui-rwn-pink); }
@keyframes rwn-in { from { opacity: 0; transform: translateY(2px); } }

.rwn-win { transition: inset-inline-start 200ms cubic-bezier(0.32, 0.72, 0.24, 1), width 200ms cubic-bezier(0.32, 0.72, 0.24, 1); touch-action: none; }
.rwn-win[data-movable] { cursor: grab; }
.rwn-win.rwn-dragging { cursor: grabbing; transition: none; }
.rwn-win:focus-visible, .rwn-grip:focus-visible { outline: 2px solid var(--rwn-focus); outline-offset: 2px; }
.rwn-fill {
  background: linear-gradient(90deg, var(--ui-rwn-from), var(--ui-rwn-to));
  box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 4px 14px -6px color-mix(in oklab, var(--ui-rwn-to) 70%, transparent);
}
.rwn-panel[data-phase="after"] .rwn-fill { opacity: 0.75; filter: saturate(0.6); }
.rwn-ahead { background: var(--ui-rwn-ahead); border-start-end-radius: 7px; border-end-end-radius: 7px; }
.rwn-sweep { overflow: hidden; }
.rwn-sweep::before {
  content: "";
  position: absolute;
  inset-block: 0;
  left: 0;
  width: 220%;
  background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.5) 50%, transparent 70%);
  animation: rwn-sweep 2s linear infinite;
}
@keyframes rwn-sweep { from { transform: translateX(-65.4545%); } to { transform: translateX(65.4545%); } }
.rwn-grip { cursor: ew-resize; touch-action: none; }
.rwn-grip::before {
  content: "";
  position: absolute;
  top: 5px;
  inset-inline-start: calc(50% - 1.5px);
  width: 3px;
  height: 16px;
  border-radius: 2px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.15);
  opacity: 0;
  transition: opacity 150ms ease;
}
.rwn-grip-end::before, .rwn-win:hover .rwn-grip::before, .rwn-grip:focus-visible::before { opacity: 1; }
.rwn-now { background: var(--ui-rwn-text); z-index: 2; }

@container (max-width: 420px) {
  .rwn-agent, .rwn-label-r0, .rwn-label-r1 { display: none; }
  .rwn-panel { padding-inline: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .rwn-win, .rwn-label, .rwn-ltick { transition: none; }
  .rwn-status { animation: none; }
  .rwn-sweep { display: none; }
}
</style>
