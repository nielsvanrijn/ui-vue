<script lang="ts">
/** A segment stops two pixels short of the next, so neighbours read apart without an outline */
const GAP = 2
const FREE = 'free'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import type { UsageMeterSegment, UsageStatus } from './meter'
import UsageNumber from './UsageNumber.vue'
import UsageText from './UsageText.vue'

const props = withDefaults(defineProps<{
  /** What is measured, such as "Workspace storage" */
  label: string
  /** Used amounts in display order. Up to four read clearly */
  segments: UsageMeterSegment[]
  /** The plan limit, in the same unit as the segments */
  limit: number
  unit?: string
  /** Digits after the decimal point */
  decimals?: number
  freeLabel?: string
  overLabel?: string
  /** Share of the limit at which the meter warns that it is almost full */
  warnAt?: number
}>(), {
  unit: '',
  decimals: 1,
  freeLabel: 'Free',
  overLabel: 'Over limit',
  warnAt: 0.9,
})

const titleId = useId()
const hatchId = `arc-um-hatch${titleId.replace(/[^\w-]/g, '')}`
const root = useTemplateRef<HTMLElement>('root')
const track = useTemplateRef<HTMLElement>('track')
const fills = useTemplateRef<HTMLElement[]>('fills')
const hatch = useTemplateRef<SVGSVGElement>('hatch')
const marker = useTemplateRef<HTMLElement>('marker')
const badge = useTemplateRef<HTMLElement>('badge')
const legend = useTemplateRef<HTMLElement>('legend')

/* What it says */
const round = (v: number) => Math.round(v * 10 ** props.decimals) / 10 ** props.decimals
const total = computed(() => round(props.segments.reduce((sum, s) => sum + s.value, 0)))
const free = computed(() => round(Math.max(0, props.limit - total.value)))
const over = computed(() => round(Math.max(0, total.value - props.limit)))
const status = computed<UsageStatus>(() => total.value > props.limit ? 'over' : total.value >= props.limit * props.warnAt ? 'near' : 'ok')
const text = (v: number) => `${v.toFixed(props.decimals)}${props.unit ? ` ${props.unit}` : ''}`
const limitText = computed(() => text(props.limit).replace(/\.0+(?= |$)/, ''))
const badgeText = computed(() => status.value === 'over' ? `${text(over.value)} over` : status.value === 'near' ? 'Almost full' : `${text(free.value)} free`)
const summary = computed(() => {
  const end = status.value === 'over' ? `Over the limit by ${text(over.value)}.` : `${text(free.value)} free${status.value === 'near' ? ', almost full' : ''}.`
  return `${props.label}: ${text(total.value)} of ${limitText.value} used. ${props.segments.map(s => `${s.label} ${text(s.value)}`).join(', ')}. ${end}`
})
const items = computed(() => [
  ...props.segments.map(s => ({ id: s.id, label: s.label, value: s.value })),
  status.value === 'over' ? { id: FREE, label: props.overLabel, value: over.value } : { id: FREE, label: props.freeLabel, value: free.value },
])

/** A new status is announced, and so is a growing overage; changes within a status stay quiet */
const message = ref('')
watch(() => status.value === 'over' ? `over ${over.value}` : status.value, () => {
  message.value = status.value === 'over'
    ? `Over the plan limit by ${text(over.value)}.`
    : status.value === 'near' ? `Almost full. ${text(free.value)} free.` : `Under the limit. ${text(free.value)} free.`
})

/* The bar: every amount and the limit on a spring of its own, so crossing the limit is one movement */
interface Spring { at: number, speed: number, goal: number }
const REVEAL = stiffnessFor(0.18)
const SETTLE = stiffnessFor(0.24)
const amounts = new Map<string, Spring>()
const cap: Spring = { at: props.limit, speed: 0, goal: props.limit }
let stiffness = REVEAL
let width = 0
const ready = ref(false)
const reduced = ref(false)
const awake = ref(false)
/** The bar as drawn is past the limit */
const past = ref(false)

const atOf = (id: string) => amounts.get(id)?.at ?? 0
function paint() {
  const used = props.segments.reduce((sum, s) => sum + atOf(s.id), 0)
  const span = Math.max(cap.at, used, 1e-6)
  let x = 0
  props.segments.forEach((s, i) => {
    const size = (atOf(s.id) / span) * width
    const shown = Math.max(0, size - Math.min(GAP, size, Math.max(0, width - x - size)))
    const el = fills.value?.[i]
    if (el) el.style.transform = `translateX(${x.toFixed(3)}px) scaleX(${width ? (shown / width).toFixed(6) : 0})`
    x += size
  })
  const limitX = Math.round((cap.at / span) * width)
  if (marker.value) marker.value.style.transform = `translateX(${limitX}px)`
  if (hatch.value) hatch.value.style.clipPath = `inset(0 0 0 ${limitX + GAP}px)`
  past.value = used > cap.at + 1e-6
}
function go() {
  const ids = new Set(props.segments.map(s => s.id))
  for (const id of amounts.keys()) {
    if (!ids.has(id)) amounts.delete(id)
  }
  for (const s of props.segments) {
    const spring = amounts.get(s.id) ?? { at: 0, speed: 0, goal: 0 }
    spring.goal = ready.value ? s.value : 0
    amounts.set(s.id, spring)
  }
  cap.goal = props.limit
  if (reduced.value) {
    for (const s of [cap, ...amounts.values()]) {
      s.at = s.goal
      s.speed = 0
    }
  }
  else awake.value = true
  paint()
}
watch(() => `${props.limit}|${props.segments.map(s => `${s.id}:${s.value}`).join('|')}`, () => {
  if (ready.value) stiffness = SETTLE
  go()
}, { flush: 'post' })

useTicker(root, (ms) => {
  const small = Math.max(cap.goal, 1e-6) / 5000
  let moving = false
  for (const s of [cap, ...amounts.values()]) {
    if (s.at === s.goal && !s.speed) continue
    ;[s.at, s.speed] = pull(s.at, s.speed, s.goal, s === cap ? SETTLE : stiffness, Math.min(ms, 64))
    if (Math.abs(s.goal - s.at) < small && Math.abs(s.speed) < small * 10) {
      s.at = s.goal
      s.speed = 0
    }
    else moving = true
  }
  paint()
  if (!moving) awake.value = false
}, { active: awake })

const badgeWidth = ref<string>()
let sizes: ResizeObserver | undefined
let view: IntersectionObserver | undefined
let media: MediaQueryList | undefined
const still = () => (reduced.value = media?.matches ?? false)
watch(reduced, v => v && reveal())
function reveal() {
  view?.disconnect()
  ready.value = true
  go()
}
onMounted(() => {
  media = matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener('change', still)
  width = track.value!.clientWidth
  sizes = new ResizeObserver(() => {
    width = track.value!.clientWidth
    badgeWidth.value = `${badge.value!.offsetWidth}px`
    paint()
  })
  sizes.observe(track.value!)
  sizes.observe(badge.value!)
  if (still()) return
  view = new IntersectionObserver(entries => entries.at(-1)!.isIntersecting && reveal(), { threshold: 0.4 })
  view.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  view?.disconnect()
  media?.removeEventListener('change', still)
})

/* The legend: hover and focus show one category, a press pins it */
const hovered = ref<string | null>(null)
const focused = ref<string | null>(null)
const pinned = ref<string | null>(null)
const roving = ref(0)
const stop = computed(() => Math.min(roving.value, items.value.length - 1))
const activeItem = computed(() => {
  const id = hovered.value ?? focused.value ?? pinned.value
  return items.value.find(i => i.id === id)
})
const lit = (id: string) => activeItem.value ? activeItem.value.id === id ? 'on' : 'off' : undefined
const headline = computed(() => ready.value ? activeItem.value?.value ?? total.value : 0)
const caption = computed(() => {
  const item = activeItem.value
  if (!item) return `${props.unit} of ${limitText.value} used`
  if (item.id === FREE) return `${props.unit} ${status.value === 'over' ? 'over the limit' : 'free'}`
  return `${props.unit} in ${item.label} · ${Math.round((item.value / props.limit) * 100)}% of plan`
})
const pin = (id: string) => (pinned.value = pinned.value === id ? null : id)

function idAt(clientX: number) {
  const r = track.value!.getBoundingClientRect()
  if (!r.width) return null
  const at = ((clientX - r.left) / r.width) * Math.max(props.limit, total.value)
  // Past the limit the hatch stands for the overage, not for the category beneath
  if (at > props.limit) return FREE
  let end = 0
  return props.segments.find(s => at <= (end += s.value))?.id ?? FREE
}
function overBar(e: PointerEvent) {
  if (e.pointerType === 'mouse') hovered.value = idAt(e.clientX)
}
function tapBar(e: PointerEvent) {
  const id = e.pointerType === 'mouse' ? null : idAt(e.clientX)
  if (id) pin(id)
}
function overItem(e: PointerEvent, id: string | null) {
  if (e.pointerType === 'mouse') hovered.value = id
}
function key(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (!pinned.value && !focused.value) return
    e.preventDefault()
    pinned.value = null
    return
  }
  const n = items.value.length
  const to = { ArrowRight: stop.value + 1, ArrowDown: stop.value + 1, ArrowLeft: stop.value - 1, ArrowUp: stop.value - 1, Home: 0, End: n - 1 }[e.key]
  if (to === undefined) return
  e.preventDefault()
  roving.value = (to + n) % n
  legend.value?.querySelectorAll('button')[roving.value]?.focus()
}
</script>

<template>
  <div ref="root" class="arc-um grid min-w-0 gap-4 text-sm/[1.45] tracking-[-0.005em] text-highlighted" role="group" :aria-labelledby="titleId" :data-status="status">
    <div class="flex min-h-7 min-w-0 items-center justify-between gap-3">
      <span :id="titleId" class="min-w-0 font-medium text-balance">{{ label }}</span>
      <!-- Grows from the right edge, so its text never slides -->
      <span class="arc-um-badge" :data-status="status" :style="{ width: badgeWidth }">
        <span ref="badge" class="relative inline-flex flex-none items-center gap-1.5 px-2 whitespace-nowrap">
          <Transition name="arc-um-pop">
            <span v-if="status !== 'ok'" :key="status" class="grid place-items-center">
              <UIcon :name="status === 'over' ? 'i-hugeicons-alert-02' : 'i-hugeicons-alert-circle'" class="size-3.5" />
            </span>
          </Transition>
          <UsageText :text="badgeText" />
        </span>
      </span>
    </div>

    <p class="flex min-w-0 items-baseline gap-2">
      <span class="sr-only">{{ text(total) }} of {{ limitText }} used</span>
      <span class="flex-none text-2xl/[1.1] font-medium tracking-[-0.03em]" aria-hidden="true">
        <UsageNumber :value="headline" :decimals="decimals" :reduced="reduced" />
      </span>
      <span class="min-w-0 flex-1 text-[13px] text-toned" aria-hidden="true"><UsageText :text="caption" /></span>
    </p>

    <!-- Room above and below the track for the limit marker -->
    <div class="relative py-1.25">
      <div
        ref="track"
        class="arc-um-track relative isolate h-3.5 overflow-hidden rounded-full"
        role="img"
        :aria-label="summary"
        @pointermove="overBar"
        @pointerleave="hovered = null"
        @pointerup="tapBar"
      >
        <span v-for="(s, i) in segments" :key="s.id" ref="fills" class="arc-um-fill" :data-index="i" :data-lit="lit(s.id)" />
        <!-- Past the limit the colours stay, struck through, so it reads as over without colour -->
        <svg ref="hatch" class="arc-um-over pointer-events-none absolute inset-0 size-full" :data-past="past || undefined" :data-lit="lit(FREE)" aria-hidden="true" focusable="false">
          <defs>
            <pattern :id="hatchId" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="2.5" height="6" fill="var(--ui-bg)" />
            </pattern>
          </defs>
          <rect class="arc-um-tint" width="100%" height="100%" fill="var(--arc-danger)" />
          <rect width="100%" height="100%" :fill="`url(#${hatchId})`" />
        </svg>
      </div>
      <span ref="marker" class="arc-um-over pointer-events-none absolute inset-y-0 -left-px w-0.5 rounded-[1px] bg-(--ui-text-highlighted)" :data-past="past || undefined" aria-hidden="true" />
    </div>

    <div ref="legend" class="-mx-2 grid grid-cols-[repeat(auto-fit,minmax(108px,1fr))] gap-0.5" role="group" :aria-label="`${label} by category`" @keydown="key">
      <button
        v-for="(item, i) in items"
        :key="item.id"
        type="button"
        class="arc-um-item grid min-w-0 cursor-pointer justify-items-start gap-0.5 rounded-lg p-2 text-left outline-(--arc-accent-strong)/72 focus-visible:outline-2 pointer-coarse:min-h-11"
        :data-lit="lit(item.id)"
        :aria-pressed="pinned === item.id"
        :aria-label="`${item.label}, ${text(item.value)}`"
        :tabindex="i === stop ? 0 : -1"
        @click="roving = i; pin(item.id)"
        @focus="roving = i; focused = item.id"
        @blur="focused = null"
        @pointerenter="overItem($event, item.id)"
        @pointerleave="overItem($event, null)"
      >
        <span class="flex max-w-full min-w-0 items-center gap-2 text-[13px]/[1.45] text-toned">
          <span class="relative grid size-3 flex-none place-items-center" aria-hidden="true">
            <Transition name="arc-um-pop">
              <span v-if="item.id === FREE && status === 'over'" key="alert" class="col-start-1 row-start-1 grid place-items-center text-(--arc-danger)">
                <UIcon name="i-hugeicons-alert-02" class="size-3.5" />
              </span>
              <span v-else key="swatch" class="arc-um-swatch col-start-1 row-start-1 size-2.5 rounded-[3px]" :data-index="item.id === FREE ? FREE : i" />
            </Transition>
          </span>
          <span class="min-w-0 flex-1"><UsageText :text="item.label" /></span>
        </span>
        <span class="flex items-baseline gap-1 pl-5 text-sm/[1.45] font-medium">
          <UsageNumber :value="item.value" :decimals="decimals" :reduced="reduced" />
          <span v-if="unit" class="text-[13px] font-normal text-toned">{{ unit }}</span>
        </span>
      </button>
    </div>
    <p class="sr-only" aria-live="polite" aria-atomic="true">{{ message }}</p>
  </div>
</template>

<style>
.arc-um {
  /* Steps of one accent, strongest first, so the bar reads as one allowance */
  --arc-um-0: var(--arc-accent);
  --arc-um-1: color-mix(in oklab, var(--arc-accent) 62%, var(--ui-bg));
  --arc-um-2: color-mix(in oklab, var(--arc-accent) 36%, var(--ui-bg));
  --arc-um-3: color-mix(in oklab, var(--arc-accent) 22%, var(--ui-bg));
  --arc-um-rest: color-mix(in oklab, var(--ui-text-highlighted) 7%, var(--ui-bg));
  --arc-um-soft: color-mix(in oklab, var(--ui-text-highlighted) 3%, var(--ui-bg));
  --arc-um-tint: 7%;
  --arc-um-edge: 18%;
  /* Critically damped, sampled over 367ms: the widths here move on the same spring as the bar */
  --arc-um-spring: linear(0, 0.0446, 0.1443, 0.2642, 0.3849, 0.4963, 0.594, 0.6768, 0.7452, 0.8009, 0.8454, 0.8807, 0.9084, 0.93, 0.9467, 0.9596, 0.9694, 0.9769, 0.9826, 0.987, 0.9902, 0.9927, 0.9946, 0.9959, 1);
  --icon-stroke: 1.6;
}
.dark .arc-um {
  --arc-um-soft: color-mix(in oklab, var(--ui-text-highlighted) 5%, var(--ui-bg));
  --arc-um-tint: 12%;
  --arc-um-edge: 24%;
}

.arc-um-badge {
  --arc-um-ink: var(--ui-text-toned);
  display: inline-flex;
  flex: none;
  box-sizing: content-box;
  height: 24px;
  align-items: center;
  justify-content: flex-end;
  overflow: hidden;
  border: 1px solid color-mix(in oklab, var(--arc-um-ink) var(--arc-um-edge), var(--ui-bg));
  border-radius: 9999px;
  background: color-mix(in oklab, var(--arc-um-ink) var(--arc-um-tint), var(--ui-bg));
  color: var(--arc-um-ink);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0;
  transition: width 0.367s var(--arc-um-spring), background-color 0.18s var(--arc-ease-standard), color 0.18s var(--arc-ease-standard);
}
.arc-um-badge[data-status='near'] { --arc-um-ink: var(--arc-warning); }
.arc-um-badge[data-status='over'] { --arc-um-ink: var(--arc-danger); }

.arc-um-track { background: var(--arc-um-rest); -webkit-tap-highlight-color: transparent; }
.arc-um-fill {
  position: absolute;
  inset: 0;
  transform: scaleX(0);
  transform-origin: 0 50%;
  transition: opacity 0.14s var(--arc-ease-standard);
}
.arc-um-fill[data-lit='off'] { opacity: 0.28; }
.arc-um :is(.arc-um-fill, .arc-um-swatch)[data-index='0'] { background: var(--arc-um-0); }
.arc-um :is(.arc-um-fill, .arc-um-swatch)[data-index='1'] { background: var(--arc-um-1); }
.arc-um :is(.arc-um-fill, .arc-um-swatch)[data-index='2'] { background: var(--arc-um-2); }
.arc-um :is(.arc-um-fill, .arc-um-swatch)[data-index='3'] { background: var(--arc-um-3); }
.arc-um-swatch[data-index='free'] { background: var(--arc-um-rest); box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.arc-um-over { opacity: 0; transition: opacity 0.14s var(--arc-ease-standard); }
.arc-um-over[data-past] { opacity: 1; }
.arc-um-tint { opacity: 0; transition: opacity 0.14s var(--arc-ease-standard); }
.arc-um-over[data-lit='on'] .arc-um-tint { opacity: 1; }

.arc-um-item { -webkit-tap-highlight-color: transparent; transition: background-color 0.14s var(--arc-ease-standard), opacity 0.14s var(--arc-ease-standard); }
.arc-um-item[aria-pressed='true'] { background: var(--arc-um-soft); }
.arc-um-item[data-lit='off'] { opacity: 0.45; }
@media (hover: hover) and (pointer: fine) {
  .arc-um-item:hover { background: var(--arc-um-soft); }
}

/* The window on a wheel reaches a little past the line and feathers out, so a turning digit fades at the edge */
.arc-um-wheel {
  --arc-um-feather: 0.16em;
  position: relative;
  display: inline-block;
  overflow: hidden;
  margin-block: calc(var(--arc-um-feather) * -1);
  padding-block: var(--arc-um-feather);
  mask-image: linear-gradient(to bottom, transparent, #000 calc(var(--arc-um-feather) * 1.5), #000 calc(100% - var(--arc-um-feather) * 1.5), transparent);
}
.arc-um-face { position: absolute; inset: var(--arc-um-feather) 0; text-align: center; }
.arc-um-column-enter-active, .arc-um-column-leave-active { transition: width 0.367s var(--arc-um-spring), opacity 0.367s var(--arc-um-spring); }
.arc-um-column-enter-from, .arc-um-column-leave-to { opacity: 0; }

.arc-um-text-enter-active { transition: opacity 0.18s var(--arc-ease-enter), transform 0.18s var(--arc-ease-enter), filter 0.18s var(--arc-ease-enter); }
.arc-um-text-leave-active { position: absolute; top: 0; left: 0; max-width: 100%; transition: opacity 0.08s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard), filter 0.08s var(--arc-ease-standard); }
.arc-um-text-enter-from { opacity: 0; transform: translateY(0.3em); filter: blur(4px); }
.arc-um-text-leave-to { opacity: 0; transform: translateY(-0.3em); filter: blur(2px); }

.arc-um-pop-enter-active { transition: transform 0.245s var(--arc-um-spring), opacity 0.14s var(--arc-ease-enter), filter 0.14s var(--arc-ease-enter); }
.arc-um-pop-leave-active { position: absolute; transition: transform 0.08s var(--arc-ease-standard), opacity 0.08s var(--arc-ease-standard), filter 0.08s var(--arc-ease-standard); }
.arc-um-pop-enter-from, .arc-um-pop-leave-to { opacity: 0; transform: scale(0.7); filter: blur(2px); }

@media (prefers-reduced-motion: reduce) {
  .arc-um-badge, .arc-um-fill, .arc-um-over, .arc-um-tint, .arc-um-item { transition: none; }
  .arc-um :is(.arc-um-text-enter-active, .arc-um-pop-enter-active) { transition: opacity 0.14s; }
  .arc-um :is(.arc-um-text-leave-active, .arc-um-pop-leave-active) { transition: opacity 0.08s; }
  .arc-um :is(.arc-um-text-enter-from, .arc-um-text-leave-to, .arc-um-pop-enter-from, .arc-um-pop-leave-to) { transform: none; filter: none; }
}
</style>
