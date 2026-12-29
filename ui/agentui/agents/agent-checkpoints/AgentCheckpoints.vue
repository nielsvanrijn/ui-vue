<script lang="ts">
export interface Checkpoint {
  id: string
  title: string
  /** Iconify name of a small mark before the title, e.g. the tool it worked with */
  icon?: string
  /** CSS color for the icon */
  iconColor?: string
  /** The checkpoint it follows – a parent that already has a later child starts a new attempt */
  parent?: string
  status?: 'running' | 'done' | 'failed' | 'stopped'
  /** Ms into the run */
  at?: number
  /** Files changed */
  files?: number
  /** In dollars */
  cost?: number
}

const ROW = 30
const MAX_ROWS = 14
const LANE_X = 22
const LANE_GAP = 14

function defaultFormatTime(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
function defaultFormatCost(amount: number) {
  return amount > 0 && amount < 0.01 ? '<$0.01' : `$${amount.toFixed(2)}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface AgentCheckpointsProps {
  /** In the order they were taken – pass them again whenever one is added or changes */
  checkpoints: Checkpoint[]
  /** Id of the checkpoint the agent stands on – the last one by default */
  head?: string
  /** Rewind was pressed – add a checkpoint with this one as parent and move head to it */
  onRewind?: (checkpoint: Checkpoint) => void
  /** What the run is for, next to the title */
  task?: string
  formatTime?: (ms: number) => string
  formatCost?: (amount: number) => string
  title?: string
}

const props = withDefaults(defineProps<AgentCheckpointsProps>(), {
  formatTime: defaultFormatTime,
  formatCost: defaultFormatCost,
  title: 'Checkpoints',
})

const uid = useId()
const titleId = `${uid}-title`
const glintId = `${uid}-glint`

const layout = computed(() => {
  const byId = new Map(props.checkpoints.map(c => [c.id, c]))
  const lane = new Map<string, number>()
  const attempt = new Map<string, number>()
  const hasChild = new Set<string>()
  const startsAttempt = new Set<string>()
  let attempts = props.checkpoints.length ? 1 : 0
  let lanes = 1
  for (const c of props.checkpoints) {
    const p = c.parent ? byId.get(c.parent) : undefined
    if (!p) {
      lane.set(c.id, 0)
      attempt.set(c.id, 1)
    }
    else if (!hasChild.has(p.id)) {
      lane.set(c.id, lane.get(p.id) ?? 0)
      attempt.set(c.id, attempt.get(p.id) ?? 1)
    }
    else {
      attempts++
      lane.set(c.id, lanes++)
      attempt.set(c.id, attempts)
      startsAttempt.add(c.id)
    }
    if (p) hasChild.add(p.id)
  }

  const headId = props.head && byId.has(props.head) ? props.head : props.checkpoints.at(-1)?.id
  const onPath = new Set<string>()
  let cur = headId ? byId.get(headId) : undefined
  while (cur && !onPath.has(cur.id)) {
    onPath.add(cur.id)
    cur = cur.parent ? byId.get(cur.parent) : undefined
  }
  return { byId, lane, attempt, startsAttempt, attempts, lanes, headId, onPath }
})

const index = computed(() => new Map(props.checkpoints.map((c, i) => [c.id, i])))
const xOf = (l: number) => LANE_X + l * LANE_GAP
const yOf = (i: number) => i * ROW + ROW / 2
const gutter = computed(() => xOf(layout.value.lanes - 1) + 16)

const rail = computed(() => {
  const { lane, onPath, byId } = layout.value
  return props.checkpoints.flatMap((c) => {
    const p = c.parent ? byId.get(c.parent) : undefined
    if (!p) return []
    const x0 = xOf(lane.get(p.id) ?? 0)
    const y0 = yOf(index.value.get(p.id) ?? 0)
    const x1 = xOf(lane.get(c.id) ?? 0)
    const y1 = yOf(index.value.get(c.id) ?? 0)
    const d = x0 === x1
      ? `M${x0} ${y0}V${y1}`
      : `M${x0} ${y0}C${x0} ${y0 + 15} ${x1} ${y0 + 12} ${x1} ${y0 + 25.5}V${y1}`
    return [{ key: `${p.id}-${c.id}`, d, curve: x0 !== x1, live: onPath.has(c.id) && onPath.has(p.id) }]
  })
})

const total = computed(() => props.checkpoints.reduce((s, c) => s + (Number.isFinite(c.cost) ? c.cost! : 0), 0))
const hasCost = computed(() => props.checkpoints.some(c => Number.isFinite(c.cost)))
const summary = computed(() => {
  const n = props.checkpoints.length
  const parts = [`${n} ${n === 1 ? 'checkpoint' : 'checkpoints'}`]
  if (layout.value.attempts > 1) parts.push(`${layout.value.attempts} attempts`)
  if (hasCost.value) parts.push(props.formatCost(total.value))
  return parts.join(' · ')
})

function describe(c: Checkpoint) {
  const { attempt, onPath, headId } = layout.value
  const bits = [c.title, `attempt ${attempt.get(c.id)}`]
  if (c.status === 'running') bits.push('in progress')
  if (c.status === 'failed') bits.push('failed')
  if (c.status === 'stopped') bits.push('stopped')
  bits.push(c.id === headId ? 'current' : onPath.has(c.id) ? 'on the current path' : 'left behind')
  return bits.join(', ')
}

/* ---------- Focus: one tab stop, arrows move ---------- */

const focusIndex = ref(-1)
const rows = ref<HTMLElement[]>([])
const tabIndexOf = (i: number) => {
  const active = focusIndex.value >= 0 ? focusIndex.value : (index.value.get(layout.value.headId ?? '') ?? 0)
  return i === active ? 0 : -1
}
function move(i: number) {
  const n = props.checkpoints.length
  if (!n) return
  focusIndex.value = Math.min(Math.max(i, 0), n - 1)
  rows.value[focusIndex.value]?.focus()
}
function onKey(e: KeyboardEvent, i: number) {
  const keys: Record<string, () => void> = {
    ArrowDown: () => move(i + 1),
    ArrowUp: () => move(i - 1),
    Home: () => move(0),
    End: () => move(props.checkpoints.length - 1),
    Enter: () => rewind(props.checkpoints[i]!),
    ' ': () => rewind(props.checkpoints[i]!),
  }
  const run = keys[e.key]
  if (!run) return
  e.preventDefault()
  run()
}
function rewind(c: Checkpoint) {
  if (c.id !== layout.value.headId) props.onRewind?.(c)
}

/* ---------- Motion bookkeeping ---------- */

// Chrome replays finished SVG animations on repaint, so new pieces lose them after a while
const initial = new Set<string>()
const ready = ref(false)
const done = ref(new Set<string>())
const fresh = (key: string) => ready.value && !initial.has(key) && !done.value.has(key)
let doneTimers: ReturnType<typeof setTimeout>[] = []
const pieces = computed(() => [...props.checkpoints.map(c => c.id), ...rail.value.map(r => r.key)])
watch(pieces, (now, before) => {
  const gone = before.filter(k => !now.includes(k))
  if (gone.length) done.value = new Set([...done.value].filter(k => !gone.includes(k)))
  const added = now.filter(k => !before.includes(k))
  if (added.length) doneTimers.push(setTimeout(() => (done.value = new Set([...done.value, ...added])), 1500))
})
// A light sweeps once across the dot the agent lands on
const glintFor = ref<string>()
let glintTimer: ReturnType<typeof setTimeout> | undefined
function glint(id?: string) {
  clearTimeout(glintTimer)
  glintFor.value = id
  glintTimer = setTimeout(() => (glintFor.value = undefined), 1000)
}
watch(() => layout.value.headId, id => ready.value && glint(id))
onBeforeUnmount(() => {
  doneTimers.forEach(clearTimeout)
  doneTimers = []
  clearTimeout(glintTimer)
})

const scroller = ref<HTMLElement>()
function keepHeadInView() {
  const s = scroller.value
  const i = index.value.get(layout.value.headId ?? '')
  if (!s || i == null) return
  const top = i * ROW
  // The list may still be growing: measure against the height it ends at, not the one it has now
  const view = Math.min(props.checkpoints.length, MAX_ROWS) * ROW
  if (top < s.scrollTop) s.scrollTop = top
  else if (top + ROW > s.scrollTop + view) s.scrollTo({ top: top + ROW - view, behavior: 'smooth' })
}

onMounted(() => {
  props.checkpoints.forEach(c => initial.add(c.id))
  rail.value.forEach(s => initial.add(s.key))
  ready.value = true
  glint(layout.value.headId)
  keepHeadInView()
})
watch(() => [props.checkpoints.length, layout.value.headId], () => nextTick(keepHeadInView))
</script>


<template>
  <section class="ack relative min-w-0 overflow-hidden rounded-xl text-[13px] leading-5 @container" :aria-labelledby="titleId">
    <header class="flex items-center gap-2 pt-3 pr-4 pb-1.5 pl-3.5">
      <svg class="ack-faint size-4 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.45">
          <path d="M5 2.5V13.5" />
          <path d="M5 7.9c0 2 1.5 2.7 3.2 2.7H9" />
        </g>
        <circle cx="5" cy="5" r="2.25" />
        <circle cx="11.25" cy="10.6" r="2.25" />
      </svg>
      <h3 :id="titleId" class="m-0 shrink-0 text-[13px] font-medium text-highlighted">
        {{ title }}
      </h3>
      <span v-if="task" class="ack-faint min-w-0 truncate @max-md:hidden" :title="task">{{ task }}</span>
      <span class="ack-faint ml-auto shrink-0 text-xs tabular-nums" role="status" aria-live="polite">{{ summary }}</span>
    </header>

    <div ref="scroller" class="overflow-y-auto overscroll-contain pb-2.5" :style="{ maxHeight: `${MAX_ROWS * ROW + 10}px` }">
      <div class="ack-list relative overflow-hidden" :style="{ height: `${checkpoints.length * ROW}px`, '--ack-gutter': `${gutter}px` }">
        <svg class="pointer-events-none absolute top-0 left-0 overflow-visible" :width="gutter" :height="checkpoints.length * ROW" aria-hidden="true">
          <defs>
            <linearGradient :id="glintId" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stop-color="#fff" stop-opacity="0" />
              <stop offset="0.5" stop-color="#fff" stop-opacity="0.55" />
              <stop offset="1" stop-color="#fff" stop-opacity="0" />
            </linearGradient>
          </defs>
          <path
            v-for="s in rail"
            :key="s.key"
            class="ack-line"
            :class="fresh(s.key) && 'ack-line--new'"
            :data-live="s.live || undefined"
            :data-curve="s.curve || undefined"
            :d="s.d"
            fill="none"
            stroke-width="1.5"
            stroke-linecap="round"
            pathLength="1"
          />
          <g v-for="(c, i) in checkpoints" :key="c.id" :class="fresh(c.id) && 'ack-dot--new'" class="ack-dot">
            <circle
              :cx="xOf(layout.lane.get(c.id) ?? 0)"
              :cy="yOf(i)"
              :r="c.id === layout.headId ? 4.5 : 3.5"
              :class="c.id === layout.headId ? 'ack-head' : layout.onPath.has(c.id) ? 'ack-on' : 'ack-off'"
            />
            <g v-if="glintFor === c.id && c.id === layout.headId" :clip-path="`url(#${glintId}-clip)`">
              <clipPath :id="`${glintId}-clip`">
                <circle :cx="xOf(layout.lane.get(c.id) ?? 0)" :cy="yOf(i)" r="4.5" />
              </clipPath>
              <rect class="ack-glint" :x="xOf(layout.lane.get(c.id) ?? 0) - 4" :y="yOf(i) - 8" width="8" height="16" :fill="`url(#${glintId})`" />
            </g>
          </g>
        </svg>

        <ol class="m-0 list-none p-0" :aria-label="title">
          <li
            v-for="(c, i) in checkpoints"
            :key="c.id"
            :ref="(el) => { if (el) rows[i] = el as HTMLElement }"
            class="ack-row group relative flex h-[30px] cursor-default items-center gap-2 pr-3.5 pl-(--ack-gutter) outline-none focus-visible:bg-elevated/60"
            :class="fresh(c.id) && 'ack-in'"
            :data-off="!layout.onPath.has(c.id) || undefined"
            :aria-current="c.id === layout.headId ? 'step' : undefined"
            :aria-label="describe(c)"
            :tabindex="tabIndexOf(i)"
            @keydown="onKey($event, i)"
            @focus="focusIndex = i"
          >
            <span class="ack-fade ack-tile grid size-[18px] shrink-0 place-items-center rounded-[5px] text-highlighted" aria-hidden="true">
              <slot name="icon" :checkpoint="c">
                <UIcon :name="c.icon ?? 'i-lucide-circle-dot'" class="size-[11px]" :style="c.iconColor ? { color: c.iconColor } : undefined" />
              </slot>
            </span>
            <span class="ack-fade ack-title min-w-0 truncate" :class="c.status === 'running' && 'ack-shine'" :title="c.title" aria-hidden="true">{{ c.title }}</span>
            <span v-if="c.status === 'failed'" class="ack-fade ack-badge ack-badge--failed" aria-hidden="true">Failed</span>
            <span v-else-if="c.status === 'stopped'" class="ack-fade ack-badge" aria-hidden="true">Stopped</span>
            <span v-if="layout.startsAttempt.has(c.id)" class="ack-fade ack-badge" aria-hidden="true">Attempt {{ layout.attempt.get(c.id) }}</span>

            <span class="ack-fade ack-meta ack-faint ml-auto flex shrink-0 items-center gap-2.5 text-xs" :class="onRewind && c.id !== layout.headId && 'group-hover:opacity-0!'" aria-hidden="true">
              <span v-if="c.files" class="ack-files flex w-[58px] items-center gap-1 @max-md:hidden">
                <svg class="ack-faint size-3 shrink-0" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <path d="M1.4 3.2c0-.7.6-1.3 1.3-1.3h1.7c.4 0 .7.2.9.5l.6.9h3.4c.7 0 1.3.6 1.3 1.3V6H1.4Z" />
                  <path d="M1 7c-.1-.7.4-1.3 1-1.3h8c.6 0 1.1.6 1 1.3l-.5 2.4a1.3 1.3 0 0 1-1.3 1H2.8a1.3 1.3 0 0 1-1.3-1Z" opacity="0.45" />
                </svg>{{ c.files }} {{ c.files === 1 ? 'file' : 'files' }}
              </span>
              <span class="w-[30px] text-right tabular-nums">{{ c.at != null ? formatTime(c.at) : '' }}</span>
            </span>
            <button
              v-if="onRewind && c.id !== layout.headId"
              type="button"
              tabindex="-1"
              aria-hidden="true"
              class="ack-rewind absolute top-1/2 right-2.5 flex h-[21px] -translate-y-1/2 scale-96 items-center gap-[5px] rounded-md pr-[9px] pl-[7px] text-xs font-medium text-highlighted opacity-0 group-hover:scale-100 group-hover:opacity-100"
              @click="rewind(c)"
            >
              <UIcon name="i-lucide-rotate-ccw" class="ack-faint size-[11.5px]" />Rewind
            </button>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<style>
.ack {
  --ack-fg: var(--ui-text-highlighted);
  --ack-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --ack-link: #83c7fe;
  --ack-head: #0070d6;
  --ack-off: color-mix(in srgb, var(--ack-fg) 12%, transparent);
  --ack-chip: color-mix(in srgb, var(--ack-fg) 5%, transparent);
  --ack-fail: #c4320a;
  --ack-fail-bg: rgb(240 68 56 / 0.08);
  --ack-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ack-fg) 6%, transparent), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  /* Critically damped springs, sampled */
  --ack-spring: cubic-bezier(0.2, 0.6, 0.35, 1);
  --ack-pop: cubic-bezier(0.2, 0.6, 0.35, 1);
  background: var(--ack-card);
  box-shadow: var(--ack-shadow);
  color: color-mix(in srgb, var(--ack-fg) 62%, transparent);
}
@supports (transition-timing-function: linear(0, 1)) {
  .ack {
    --ack-spring: linear(0, 0.129, 0.352, 0.555, 0.709, 0.815, 0.886, 0.93, 0.958, 0.975, 0.985, 0.991, 0.995, 0.997, 0.998, 0.999, 1);
    --ack-pop: linear(0, 0.235, 0.549, 0.762, 0.882, 0.944, 0.974, 0.988, 0.995, 0.998, 1);
  }
}
.dark .ack {
  --ack-link: #0190fe;
  --ack-head: #4fb0fe;
  --ack-off: color-mix(in srgb, var(--ack-fg) 16%, transparent);
  --ack-chip: color-mix(in srgb, var(--ack-fg) 7%, transparent);
  --ack-fail: #ff8a7a;
  --ack-fail-bg: rgb(255 107 95 / 0.14);
  --ack-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ack-fg) 10%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
}
.ack-faint { color: color-mix(in srgb, var(--ack-fg) 45%, transparent); }
.ack-files { color: color-mix(in srgb, var(--ack-fg) 28%, transparent); }
.ack-title { color: color-mix(in srgb, var(--ack-fg) 90%, transparent); }
.ack-tile, .ack-rewind { background: var(--ack-card); box-shadow: var(--ack-shadow); }
.ack-badge {
  flex-shrink: 0;
  border-radius: 5px;
  padding: 0 6px;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  background: var(--ack-chip);
}
.ack-badge--failed { color: var(--ack-fail); background: var(--ack-fail-bg); }
.ack-rewind { transition: opacity 160ms ease, scale 160ms ease; }
.ack-meta { transition: opacity 160ms ease; }

.ack-list { transition: height 340ms var(--ack-spring); }
.ack-row { transition: padding-left 340ms var(--ack-spring); }
.ack-row .ack-fade { transition: opacity 340ms var(--ack-spring); }
.ack-row[data-off] .ack-fade { opacity: 0.5; }
.ack-in { animation: ack-in 240ms var(--ack-pop) backwards; }

.ack-line { stroke: var(--ack-off); transition: stroke 340ms var(--ack-spring); }
.ack-line[data-live] { stroke: var(--ack-link); }
.ack-line--new { animation: ack-draw 340ms var(--ack-spring) backwards; }
.ack-line--new[data-curve] { animation-duration: 480ms; }
.ack-dot circle { stroke-width: 1.5; transition: fill 200ms var(--ack-spring), stroke 340ms var(--ack-spring); }
.ack-on { fill: var(--ack-link); stroke: var(--ack-card); }
.ack-head { fill: var(--ack-head); stroke: var(--ack-card); }
.ack-off { fill: var(--ack-card); stroke: var(--ack-off); }
.ack-dot--new > circle { transform-box: fill-box; transform-origin: center; animation: ack-pop 240ms var(--ack-pop) backwards; }
.ack-glint { transform-box: fill-box; transform-origin: center; animation: ack-glint 740ms ease-in-out 100ms both; }

.ack-shine {
  color: transparent;
  background: linear-gradient(90deg, color-mix(in srgb, var(--ack-fg) 90%, transparent) 40%, color-mix(in srgb, var(--ack-fg) 28%, transparent) 50%, color-mix(in srgb, var(--ack-fg) 90%, transparent) 60%) 100% 0 / 250% 100%;
  background-clip: text;
  animation: ack-shine 0.8s linear infinite;
}

@keyframes ack-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes ack-pop { from { opacity: 0; transform: scale(0.4); } }
@keyframes ack-draw {
  from { stroke-dasharray: 1; stroke-dashoffset: 1; }
  to { stroke-dasharray: 1; stroke-dashoffset: 0; }
}
@keyframes ack-glint {
  from { transform: translateX(-10px) rotate(20deg); }
  to { transform: translateX(10px) rotate(20deg); }
}
@keyframes ack-shine { to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .ack-list, .ack-row, .ack-row .ack-fade { transition: none; }
  .ack-in, .ack-line--new, .ack-dot--new > circle, .ack-shine { animation: none; }
  .ack-glint { display: none; }
}
</style>
