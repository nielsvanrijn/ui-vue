<script lang="ts">
/** Width of the bar and its characters until they are measured, for the height of the first render */
const GUESS = { width: 640, digit: 7.7, char: 6.4 }

const TONES = ['var(--arc-accent)', 'var(--arc-series-2)', 'var(--arc-series-3)', 'var(--arc-series-4)', 'var(--ui-text-muted)', 'var(--ui-border-accented)']
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import SplitNumber from './SplitNumber.vue'
import { INSET, layoutOf, WORD } from './split'
import type { SplitSegment } from './split'

const props = withDefaults(defineProps<{
  /** The shares in display order. Zero and negative values are left out */
  segments: readonly SplitSegment[]
  /** Heading above the bar; also the accessible name unless `label` is set */
  title?: string
  /** One line under the title */
  description?: string
  /** Number format of the values in the readout. Shares are always percentages with one decimal */
  format?: Intl.NumberFormatOptions
  /** Word after values in the readout, such as sessions */
  unit?: string
  /** Label of the readout when nothing is highlighted */
  totalLabel?: string
  /** Ids switched off at the start when `v-model:hidden` is not used */
  defaultHidden?: readonly string[]
  /** Each legend item toggles its segment and highlights it on hover */
  legend?: boolean
  locale?: string
  /** Accessible name; the title by default */
  label?: string
}>(), {
  title: undefined,
  description: undefined,
  format: undefined,
  unit: undefined,
  totalLabel: 'Total',
  defaultHidden: () => [],
  legend: true,
  locale: 'en-US',
  label: undefined,
})
/** Ids of the segments that are switched off */
const model = defineModel<readonly string[]>('hidden')

const root = useTemplateRef<HTMLElement>('root')
const bar = useTemplateRef<HTMLElement>('bar')
const probe = useTemplateRef<HTMLElement>('probe')
const list = useTemplateRef<HTMLElement>('list')
const titleId = useId()

const own = ref<readonly string[]>([...props.defaultHidden])
const hidden = computed(() => model.value ?? own.value)

const percent = computed(() => new Intl.NumberFormat(props.locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, numberingSystem: 'latn' }))
const number = computed(() => new Intl.NumberFormat(props.locale, { numberingSystem: 'latn', ...props.format }))
const withUnit = (v: number) => `${number.value.format(v)}${props.unit ? ` ${props.unit}` : ''}`

const items = computed(() => {
  const all = props.segments.filter(s => s.value > 0 && Number.isFinite(s.value))
  const shown = (s: SplitSegment) => !hidden.value.includes(s.id)
  const sum = all.reduce((n, s) => n + (shown(s) ? s.value : 0), 0)
  return all.map((s, i) => {
    const on = shown(s)
    const share = on ? s.value / sum : 0
    return { id: s.id, label: s.label, value: s.value, on, share, pct: percent.value.format(share), color: s.color ?? TONES[Math.min(i, TONES.length - 1)]! }
  })
})
const visible = computed(() => items.value.filter(s => s.on))
const total = computed(() => visible.value.reduce((n, s) => n + s.value, 0))

/** The segment under the pointer, on the keyboard or tapped */
const hot = ref<string | null>(null)
const active = computed(() => visible.value.find(s => s.id === hot.value) ?? null)

/* Text sizes come from canvas, so fitting never reads layout */
const width = ref(0)
const font = ref({ family: '', digit: 0 })
let pen: CanvasRenderingContext2D | null = null
const sizes = new Map<string, number>()
function measure(text: string, bold = false) {
  const { family, digit } = font.value
  if (!pen || !family) return text.length * (bold ? GUESS.digit : GUESS.char)
  const key = `${bold}${text}`
  let size = sizes.get(key)
  if (size === undefined) {
    const digits = bold ? text.match(/\d/g)?.length ?? 0 : 0
    pen.font = `${bold ? 500 : 400} 12px ${family}`
    size = pen.measureText(bold ? text.replace(/\d/g, '') : text).width + digits * digit
    sizes.set(key, size)
  }
  return size
}

const layout = computed(() => layoutOf(items.value, active.value?.id ?? null, width.value || GUESS.width, measure))
const place = (id: string) => layout.value.places[id]!

/** Edges of a segment in parts of the bar and the left edge of its label below, each on a spring */
interface Spring { at: number, speed: number, goal: number }
interface Motion { from: Spring, to: Spring, out: Spring | null }
const STIFFNESS = stiffnessFor(0.24)
const springs = new Map<string, Motion>()
const rest = (at: number): Spring => ({ at, speed: 0, goal: at })
const awake = ref(false)
let still: MediaQueryList | undefined
let drawn = 0

/** Gives the springs their goals. `jump` puts them there at once */
function aim(jump: boolean) {
  for (const id of springs.keys()) if (!layout.value.places[id]) springs.delete(id)
  for (const { id } of items.value) {
    const { from, to, out } = place(id)
    let s = springs.get(id)
    // A new segment opens from its own middle
    if (!s) springs.set(id, s = { from: rest((from + to) / 2), to: rest((from + to) / 2), out: null })
    s.from.goal = from
    s.to.goal = to
    // A label that appears is there at once; one that leaves fades where it is
    if (out) {
      if (s.out) s.out.goal = out.x
      else s.out = rest(out.x)
    }
    else s.out = null
    if (jump) for (const v of [s.from, s.to, s.out]) if (v) Object.assign(v, rest(v.goal))
  }
}
aim(true)

const clipOf = (from: number, to: number, px: number) => {
  // Two pixels between segments, none at the ends of the bar
  const left = Math.min(1, from * px)
  const right = Math.min(1, (1 - to) * px)
  return `inset(0 calc(${((1 - to) * 100).toFixed(3)}% + ${right.toFixed(2)}px) 0 calc(${(from * 100).toFixed(3)}% + ${left.toFixed(2)}px) round 4px)`
}
// For the first render only; after that `paint` places everything
const startStyles = new Map([...springs].map(([id, s]) => [id, { clipPath: clipOf(s.from.at, s.to.at, GUESS.width) }]))

const parts = { layer: new Map<string, HTMLElement>(), line: new Map<string, SVGPathElement>(), out: new Map<string, HTMLElement>() }
function keep<T>(map: Map<string, T>, id: string, el: unknown) {
  if (el) map.set(id, el as T)
  else map.delete(id)
}

function paint() {
  const px = width.value
  if (!px) return
  for (const [id, s] of springs) {
    const layer = parts.layer.get(id)
    const from = s.from.at * px
    const to = s.to.at * px
    if (layer) {
      layer.style.clipPath = clipOf(s.from.at, s.to.at, px)
      const [cap, text] = layer.children as HTMLCollectionOf<HTMLElement>
      cap!.style.transform = `translateX(${(to - Math.min(1, px - to) - 3).toFixed(3)}px)`
      // The cap of a sliver would be all there is to see
      cap!.style.opacity = Math.min(1, Math.max(0, (to - from - 4) / 6)).toFixed(3)
      text!.style.transform = `translateX(${(from + INSET).toFixed(3)}px)`
    }
    const out = layout.value.places[id]?.out
    if (!s.out || !out) continue
    const x = s.out.at
    const top = (from + to) / 2
    const end = x + out.width / 2
    parts.out.get(id)?.style.setProperty('left', `${x.toFixed(3)}px`)
    parts.line.get(id)?.setAttribute('d', `M${top.toFixed(1)} 0 C${top.toFixed(1)} 10 ${end.toFixed(1)} 6 ${end.toFixed(1)} 15`)
  }
}
onUpdated(paint)

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  let moving = false
  for (const { from, to, out } of springs.values()) {
    for (const [s, near] of [[from, 0.0001], [to, 0.0001], [out, 0.05]] as const) {
      if (!s || (s.at === s.goal && !s.speed)) continue
      [s.at, s.speed] = pull(s.at, s.speed, s.goal, STIFFNESS, dt)
      if (Math.abs(s.goal - s.at) < near && Math.abs(s.speed) < near * 20) Object.assign(s, rest(s.goal))
      else moving = true
    }
  }
  paint()
  if (!moving) awake.value = false
}, { active: awake })

watch(layout, () => {
  // A new size of the bar or the font is not a change of the data
  const jump = drawn !== width.value || !!still?.matches
  drawn = width.value
  aim(jump)
  paint()
  awake.value = !jump
}, { flush: 'post' })

const said = ref('')
const isLast = (id: string) => visible.value.length === 1 && visible.value[0]!.id === id

function toggle(id: string) {
  const it = items.value.find(s => s.id === id)
  if (!it) return
  if (isLast(id)) {
    said.value = `${it.label} is the only share shown, so it stays on.`
    if (still?.matches) return
    list.value?.children[items.value.indexOf(it)]?.animate(
      { transform: ['none', 'translateX(-3px)', 'translateX(3px)', 'translateX(-2px)', 'translateX(1px)', 'none'] },
      { duration: 280, easing: 'ease-out' },
    )
    return
  }
  const next = it.on ? [...hidden.value, id] : hidden.value.filter(h => h !== id)
  own.value = next
  model.value = next
  said.value = `${it.label} ${it.on ? 'hidden' : 'shown'}.`
}

/** Where the arrow keys go on from, also after that segment was switched off */
let cursor: string | null = null
function key(e: KeyboardEvent) {
  const all = items.value
  if (e.key === 'Escape') {
    if (!active.value) return
    hot.value = cursor = null
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    if (!active.value) return
    const { id } = active.value
    const last = isLast(id)
    toggle(id)
    if (!last) hot.value = null
  }
  else {
    const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 1, End: -1 }[e.key]
    if (!way || !visible.value.length) return
    const from = e.key === 'Home' || e.key === 'End' ? -1 : all.findIndex(s => s.id === (active.value?.id ?? cursor))
    let i = from < 0 && way < 0 ? all.length : from
    do i = (i + way + all.length) % all.length
    while (!all[i]!.on)
    const it = all[i]!
    hot.value = cursor = it.id
    said.value = `${it.label}, ${it.pct}, ${withUnit(it.value)}.`
  }
  e.preventDefault()
}

function blur() {
  if (hot.value === cursor) hot.value = null
  cursor = null
}

const tapped = ref(false)
function point(e: PointerEvent) {
  const r = bar.value!.getBoundingClientRect()
  const at = (e.clientX - r.left) / (r.width || 1)
  hot.value = visible.value.find(s => at <= place(s.id).to)?.id ?? visible.value.at(-1)?.id ?? null
}
function hover(e: PointerEvent) {
  if (e.pointerType === 'mouse') point(e)
}
/** A click, so that a finger that scrolls the page highlights nothing */
function tap(e: MouseEvent) {
  if ((e as PointerEvent).pointerType === 'mouse' || !e.detail) return
  point(e as PointerEvent)
  tapped.value = true
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') hot.value = null
}
function away(e: PointerEvent) {
  if (!bar.value?.contains(e.target as Node)) hot.value = null
}
watch(tapped, on => on ? document.addEventListener('pointerdown', away) : document.removeEventListener('pointerdown', away))
watch(hot, id => id || (tapped.value = false))

let watcher: ResizeObserver | undefined
function size() {
  if (!bar.value || !probe.value) return
  const family = getComputedStyle(probe.value).fontFamily
  const digit = probe.value.getBoundingClientRect().width
  if (family !== font.value.family || digit !== font.value.digit) {
    sizes.clear()
    font.value = { family, digit }
    // Names changed width, the bar did not
    drawn = 0
  }
  width.value = bar.value.clientWidth
}
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)')
  pen = document.createElement('canvas').getContext('2d')
  watcher = new ResizeObserver(size)
  watcher.observe(bar.value!)
  watcher.observe(probe.value!)
})
onBeforeUnmount(() => {
  watcher?.disconnect()
  document.removeEventListener('pointerdown', away)
})

const spoken = computed(() => {
  const name = props.label ?? props.title
  const shares = visible.value.map(s => `${s.label} ${s.pct}`).join(', ')
  return `${name ? `${name}: ` : ''}${shares ? `${shares}. Use the arrow keys to read each share.` : 'no shares'}`
})
</script>

<template>
  <figure
    ref="root"
    class="arc-spl @container relative m-0 w-full min-w-0 text-sm/[1.45] tracking-[-0.07px] text-default"
    :aria-label="label ?? (title ? undefined : 'Split bar')"
    :aria-labelledby="!label && title ? titleId : undefined"
  >
    <span ref="probe" class="invisible absolute text-xs/[1.45] font-medium tabular-nums" aria-hidden="true">0</span>
    <div class="grid gap-x-4 gap-y-2 @[540px]:flex @[540px]:items-end @[540px]:justify-between">
      <div v-if="title || description" class="grid min-w-0 gap-0.5">
        <p v-if="title" :id="titleId" class="font-medium">
          {{ title }}
        </p>
        <p v-if="description" class="text-[13px]/[1.45] text-toned">
          {{ description }}
        </p>
      </div>
      <div class="grid min-w-0 text-xs/[1.45] @[540px]:ml-auto @[540px]:min-h-5.5 @[540px]:justify-items-end @[540px]:text-[13px]/[1.45]" aria-hidden="true">
        <Transition name="arc-spl-read">
          <div v-if="active" :key="active.id" class="arc-spl-read">
            <span class="size-2 flex-none rounded-xs" :style="{ background: active.color }" />
            <span class="min-w-0 truncate text-toned">{{ active.label }}</span>
            <SplitNumber class="text-sm/[1.2] font-medium" :value="active.share" :text="active.pct" />
            <span class="whitespace-nowrap text-muted"><SplitNumber :value="active.value" :text="number.format(active.value)" />{{ unit ? ` ${unit}` : '' }}</span>
          </div>
          <div v-else class="arc-spl-read">
            <span class="text-toned">{{ totalLabel }}</span>
            <SplitNumber class="text-sm/[1.2] font-medium" :value="total" :text="number.format(total)" />
            <span v-if="unit" class="text-muted">{{ unit }}</span>
          </div>
        </Transition>
      </div>
    </div>

    <div
      ref="bar"
      class="arc-spl-bar relative mt-3 h-11 cursor-default touch-pan-y overflow-hidden rounded-xl bg-muted select-none"
      tabindex="0"
      role="group"
      aria-roledescription="split bar"
      :aria-label="spoken"
      @keydown="key"
      @blur="blur"
      @pointermove="hover"
      @pointerleave="leave"
      @click="tap"
    >
      <span
        v-for="s in items"
        :key="s.id"
        :ref="el => keep(parts.layer, s.id, el)"
        class="arc-spl-layer absolute inset-0"
        :class="active && active.id !== s.id && 'opacity-50'"
        :data-hot="active?.id === s.id || undefined"
        :style="[{ '--arc-spl-tone': s.color }, startStyles.get(s.id)]"
        aria-hidden="true"
      >
        <span class="absolute inset-y-0 left-0 w-0.75 bg-(--arc-spl-tone)" :class="!width && 'invisible'" />
        <span class="arc-spl-text absolute inset-y-0 left-0 flex items-center text-xs/[1.45] whitespace-nowrap" :class="(!width || place(s.id).inside === 'none') && 'opacity-0'">
          <span class="arc-spl-name" :class="place(s.id).inside !== 'full' && 'opacity-0'" :style="{ width: place(s.id).inside === 'full' ? `${measure(s.label) + WORD}px` : '0px' }">{{ s.label }}</span>
          <SplitNumber class="font-medium" :value="s.share" :text="s.pct" />
        </span>
      </span>
    </div>

    <!-- Closed, the gap of the lane stays -->
    <div class="arc-spl-lane relative overflow-hidden" :style="layout.lane ? { height: '40px' } : { height: '0px', marginTop: '12px' }" aria-hidden="true">
      <svg class="absolute inset-x-0 top-0 h-10 w-full overflow-visible" fill="none">
        <path v-for="s in items" :key="s.id" :ref="el => keep(parts.line, s.id, el)" class="arc-spl-text stroke-(--ui-border-accented)" :class="!place(s.id).out && 'opacity-0'" />
      </svg>
      <span
        v-for="s in items"
        :key="s.id"
        :ref="el => keep(parts.out, s.id, el)"
        class="arc-spl-out absolute top-4.5 left-0 flex gap-1 text-xs/[1.4] whitespace-nowrap"
        :data-on="!!width && !!place(s.id).out"
      >
        <span v-if="!layout.short" class="text-toned">{{ s.label }}</span>
        <SplitNumber class="font-medium" :value="s.share" :text="s.pct" />
      </span>
    </div>

    <ul
      v-if="legend"
      ref="list"
      class="mt-3 grid list-none grid-cols-2 gap-x-1 gap-y-0.5 p-0 @[540px]:-ml-2 @[540px]:grid-cols-3"
      :aria-label="`${label ?? title ?? 'Split bar'} segments`"
    >
      <li v-for="s in items" :key="s.id" class="min-w-0">
        <button
          type="button"
          class="arc-spl-item flex h-8 w-full cursor-pointer items-center justify-between gap-1 rounded-[10px] px-1 text-xs/[1.45] transition-colors duration-140 hover:bg-muted @[540px]:gap-2 @[540px]:pr-2.5 @[540px]:pl-2 @[540px]:text-[13px]/[1.45]"
          :aria-pressed="s.on"
          :aria-disabled="isLast(s.id) || undefined"
          :aria-label="`${s.label}, ${s.on ? s.pct : 'hidden'}`"
          @click="toggle(s.id)"
          @pointerenter="$event.pointerType === 'mouse' && (hot = s.id)"
          @pointerleave="leave"
        >
          <span class="flex min-w-0 items-center gap-2">
            <span class="arc-spl-swatch size-3 flex-none rounded-[3px]" :data-off="!s.on || undefined" :style="{ '--arc-spl-tone': s.color }" />
            <span class="truncate" :class="s.on ? 'text-toned' : 'text-muted line-through'">{{ s.label }}</span>
          </span>
          <span class="grid flex-none" aria-hidden="true">
            <SplitNumber class="arc-spl-text col-start-1 row-start-1" :class="!s.on && 'opacity-0'" :value="s.share" :text="s.pct" />
            <span class="arc-spl-text col-start-1 row-start-1 text-muted" :class="s.on && 'opacity-0'">Off</span>
          </span>
        </button>
      </li>
    </ul>
    <p class="sr-only" role="status" aria-atomic="true">
      {{ said }}
    </p>
  </figure>
</template>

<style>
.arc-spl-bar { -webkit-tap-highlight-color: transparent; }
.arc-spl-bar:focus, .arc-spl-item:focus { outline: none; }
.arc-spl-bar:focus-visible, .arc-spl-item:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }
.arc-spl-item:focus-visible { outline-offset: -2px; }

.arc-spl-layer {
  background: color-mix(in oklab, var(--arc-spl-tone) 42%, var(--ui-bg));
  transition: opacity 0.18s var(--arc-ease-standard), background-color 0.18s var(--arc-ease-standard);
}
.arc-spl-layer[data-hot] { background: color-mix(in oklab, var(--arc-spl-tone) 62%, var(--ui-bg)); }
.arc-spl-name { overflow: hidden; transition: width 0.367s var(--arc-ease-spring), opacity 0.367s var(--arc-ease-spring); }
.arc-spl-text { transition: opacity 0.14s linear; }
.arc-spl-lane { transition: height 0.367s var(--arc-ease-spring), margin 0.367s var(--arc-ease-spring); }
.arc-spl-out { transition: opacity 0.14s linear, transform 0.367s var(--arc-ease-spring); }
.arc-spl-out[data-on='false'] { opacity: 0; transform: translateY(-4px); }

.arc-spl-read { display: flex; grid-area: 1 / 1; min-width: 0; max-width: 100%; align-items: baseline; gap: 8px; }
.arc-spl-read-enter-active { transition: opacity 0.14s linear, transform 0.245s var(--arc-ease-spring), filter 0.14s var(--arc-ease-standard); }
.arc-spl-read-leave-active { transition: opacity 0.14s linear, transform 0.14s linear, filter 0.14s linear; }
.arc-spl-read-enter-from { opacity: 0; transform: translateY(6px); filter: blur(2px); }
.arc-spl-read-leave-to { opacity: 0; transform: translateY(-6px); filter: blur(2px); }

.arc-spl-swatch { background: linear-gradient(to left, var(--arc-spl-tone) 3px, color-mix(in oklab, var(--arc-spl-tone) 42%, var(--ui-bg)) 3px); }
.arc-spl-swatch[data-off] { background: none; box-shadow: inset 0 0 0 1.5px var(--ui-border-accented); }

@media (prefers-reduced-motion: reduce) {
  .arc-spl-layer, .arc-spl-name, .arc-spl-text, .arc-spl-lane, .arc-spl-out, .arc-spl-read-enter-active, .arc-spl-read-leave-active { transition: none; }
}
</style>
