<script lang="ts">
export interface ConstellationItem {
  id: string
  label: string
  description?: string
  disabled?: boolean
}

const FLIGHT = 460
/** Time a line takes to reach the next star, in ms */
const LINE = 520
/** Time between two stars when the light runs through the finished figure, in ms */
const RUN = 80
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, useId, useTemplateRef, watch } from 'vue'
import Starlight from '../../effects/starlight/Starlight.vue'
import { BACKDROP, figureFor, type SkyFigure } from './figures'

const props = withDefaults(defineProps<{
  items: ConstellationItem[]
  title?: string
  /** Replaces the title once everything is done */
  doneTitle?: string
  /** Stars and lines of the sky; defaults to a known constellation with as many stars as there are items */
  figure?: SkyFigure
  /** Any CSS colour for the dust; defaults to starlight gold */
  color?: string
}>(), {
  title: 'Get started',
  doneTitle: 'You’re all set',
  figure: undefined,
  color: undefined,
})

/** Ids of the items that are done */
const done = defineModel<string[]>({ default: () => [] })

const emit = defineEmits<{
  /** The last star is lit and the figure is whole */
  complete: []
}>()

defineSlots<{
  item?: (props: { item: ConstellationItem, done: boolean }) => unknown
  footer?: (props: { complete: boolean }) => unknown
}>()

const id = useId()
const light = useTemplateRef<InstanceType<typeof Starlight>>('light')
const card = useTemplateRef<HTMLElement>('card')
const list = useTemplateRef<HTMLElement>('list')
const air = useTemplateRef<HTMLElement>('air')
const boxes = useTemplateRef<HTMLElement[]>('boxes')
const points = useTemplateRef<HTMLElement[]>('points')

const sky = computed(() => props.figure ?? figureFor(props.items.length))
const isDone = (item: ConstellationItem) => done.value.includes(item.id)
const count = computed(() => props.items.filter(isDone).length)

/** Items whose light has reached the sky */
const lit = reactive(new Set(done.value))
const pointed = ref<string>()
const starOn = (i: number) => !!props.items[i] && lit.has(props.items[i].id)
const whole = computed(() => props.items.length > 0 && props.items.every(item => lit.has(item.id)))

/** Lines are drawn from the star that completed them */
const from = reactive<Record<number, number>>({})
const lines = computed(() => sky.value.links
  .filter(([a, b]) => sky.value.stars[a] && sky.value.stars[b] && a !== b)
  .map(([a, b], i) => {
    const [s, e] = from[i] === b ? [b, a] : [a, b]
    const [p, q] = [sky.value.stars[s]!, sky.value.stars[e]!]
    return { x1: `${p[0]}%`, y1: `${p[1]}%`, x2: `${q[0]}%`, y2: `${q[1]}%`, on: starOn(a) && starOn(b) }
  }))

const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const timer = setTimeout(() => {
    timers.delete(timer)
    fn()
  }, ms)
  timers.add(timer)
}
onBeforeUnmount(() => timers.forEach(clearTimeout))

function centre(el: HTMLElement | undefined) {
  const box = el?.getBoundingClientRect()
  return box && { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

const sparkle = (i: number, intensity: number) =>
  light.value?.trigger(centre(points.value?.[i]), { preset: 'twinkle', target: list.value ?? undefined, intensity })

watch(done, (now) => {
  for (const key of lit) if (!now.includes(key)) lit.delete(key)
  props.items.forEach((item, i) => {
    if (now.includes(item.id) && !lit.has(item.id) && !flying.has(item.id)) send(item, i)
  })
}, { deep: true })

/** Carries a light from the checkbox up to its star */
const flying = new Set<string>()
function send(item: ConstellationItem, i: number) {
  const a = centre(boxes.value?.[i])
  const b = centre(points.value?.[i])
  const box = air.value?.getBoundingClientRect()
  if (!a || !b || !box || matchMedia('(prefers-reduced-motion: reduce)').matches) return arrive(item, i)
  flying.add(item.id)
  const mote = document.createElement('span')
  const dot = document.createElement('span')
  mote.className = 'scl-mote'
  mote.append(dot)
  air.value!.append(mote)
  const [x, y] = [a.x - box.left, a.y - box.top]
  // Two axes with their own easing make the arc
  mote.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${x + b.x - a.x}px)` }], { duration: FLIGHT, easing: 'cubic-bezier(0.6, 0, 0.9, 0.6)', fill: 'both' })
  dot.animate([
    { transform: `translateY(${y}px) scale(0.4)` },
    { transform: `translateY(${y + b.y - a.y}px) scale(1)` },
  ], { duration: FLIGHT, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)', fill: 'both' })
  later(() => {
    mote.remove()
    flying.delete(item.id)
    if (isDone(item)) arrive(item, i)
  }, FLIGHT)
}

function arrive(item: ConstellationItem, i: number) {
  const reached: number[] = []
  sky.value.links.forEach(([a, b], k) => {
    if (a !== i && b !== i) return
    from[k] = i
    const other = a === i ? b : a
    if (starOn(other)) reached.push(other)
  })
  lit.add(item.id)
  sparkle(i, 0.75)
  if (reached.length) later(() => reached.forEach(other => sparkle(other, 0.2)), LINE)
  if (!whole.value) return
  later(() => {
    if (!whole.value) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    // The light runs once through the whole figure and leaves from the last star
    if (!calm) props.items.forEach((_, k) => later(() => sparkle(k, 0.3), k * RUN))
    later(() => {
      light.value?.trigger(centre(points.value?.[props.items.length - 1]), { preset: 'wish', target: card.value ?? undefined, intensity: 1.5 })
    }, calm ? 0 : props.items.length * RUN)
    emit('complete')
  }, reached.length ? LINE : 0)
}

function toggle(item: ConstellationItem) {
  done.value = isDone(item) ? done.value.filter(key => key !== item.id) : [...done.value, item.id]
}
</script>

<template>
  <Starlight ref="light" :color="color" :spread="110" class="w-full">
    <section ref="card" :aria-labelledby="`${id}-title`" class="relative w-full rounded-2xl border border-default bg-default shadow-sm">
      <div class="scl-sky relative overflow-hidden rounded-t-[calc(1rem-1px)]">
        <header class="relative flex items-baseline justify-between gap-3 px-5 pt-4">
          <h3 :id="`${id}-title`" class="text-base font-semibold text-highlighted">
            {{ whole ? doneTitle : title }}
          </h3>
          <span class="shrink-0 text-sm text-muted tabular-nums" role="status">
            <template v-if="whole"><span class="sr-only">You drew </span>{{ sky.name }}</template>
            <template v-else>{{ count }} of {{ items.length }}</template>
          </span>
        </header>

        <svg class="absolute inset-0 size-full text-muted transition-opacity duration-700" :style="{ opacity: 0.55 + 0.45 * count / Math.max(1, items.length) }" aria-hidden="true">
          <circle v-for="(s, i) in BACKDROP" :key="i" :cx="`${s.x}%`" :cy="`${s.y}%`" :r="s.r" fill="currentColor" :opacity="s.o" />
        </svg>

        <div class="relative mx-5 mt-3 mb-8 h-29 min-[641px]:h-32" aria-hidden="true">
          <svg class="scl-lines absolute inset-0 size-full overflow-visible" :data-whole="whole || undefined">
            <g v-for="(line, i) in lines" :key="i">
              <line :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" class="scl-guide" />
              <line :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" pathLength="1" class="scl-line" :data-on="line.on || undefined" />
            </g>
          </svg>
          <span
            v-for="(item, i) in items"
            :key="item.id"
            ref="points"
            class="scl-star absolute size-0"
            :style="{ left: `${sky.stars[i]?.[0] ?? 50}%`, top: `${sky.stars[i]?.[1] ?? 50}%` }"
            :data-on="lit.has(item.id) || undefined"
            :data-pointed="pointed === item.id || undefined"
          >
            <span class="scl-ring" />
            <svg viewBox="-12 -12 24 24" class="scl-glint"><path d="M0-12C.5-2.4 2.4-.5 12 0 2.4.5.5 2.4 0 12-.5 2.4-2.4.5-12 0-2.4-.5-.5-2.4 0-12z" /></svg>
            <span class="scl-core" />
          </span>
        </div>
      </div>

      <ul ref="list" class="border-t border-default p-2" @pointerleave="pointed = undefined">
        <li v-for="item in items" :key="item.id">
          <label
            class="scl-row relative flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors"
            :class="item.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-elevated/60'"
            @pointerenter="pointed = item.id"
            @focusin="pointed = item.id"
            @focusout="pointed = undefined"
          >
            <input
              type="checkbox"
              class="peer sr-only"
              :checked="isDone(item)"
              :disabled="item.disabled"
              :aria-describedby="item.description ? `${id}-${item.id}` : undefined"
              @change="toggle(item)"
            >
            <span class="pointer-events-none absolute inset-0 rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-warning" />
            <span
              ref="boxes"
              class="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full transition-colors"
              :class="isDone(item) ? 'bg-warning text-highlighted dark:text-inverted' : 'ring ring-inset ring-accented'"
              aria-hidden="true"
            >
              <UIcon name="i-lucide-check" class="scl-check size-3" :data-on="isDone(item) || undefined" />
            </span>
            <slot name="item" :item="item" :done="isDone(item)">
              <span class="min-w-0 text-sm">
                <span class="block font-medium transition-colors" :class="isDone(item) ? 'text-muted' : 'text-highlighted'">{{ item.label }}</span>
                <span v-if="item.description" :id="`${id}-${item.id}`" class="mt-0.5 block text-pretty" :class="isDone(item) ? 'text-dimmed' : 'text-muted'">{{ item.description }}</span>
              </span>
            </slot>
          </label>
        </li>
      </ul>
      <div v-if="$slots.footer" class="border-t border-default p-3">
        <slot name="footer" :complete="whole" />
      </div>

      <div ref="air" class="pointer-events-none absolute inset-0 z-10" aria-hidden="true" />
    </section>
  </Starlight>
</template>

<style>
.scl-sky {
  --scl-gold: var(--ui-warning);
  background: linear-gradient(to bottom, transparent 20%, color-mix(in oklab, var(--ui-info) 9%, transparent));
}

.scl-guide {
  stroke: var(--ui-text-dimmed);
  stroke-dasharray: 0.5 5;
  stroke-linecap: round;
}

.scl-line {
  stroke: var(--scl-gold);
  stroke-width: 1.25;
  stroke-dasharray: 1 1;
  stroke-dashoffset: 1;
  opacity: 0;
  transition: stroke-dashoffset 0.3s ease-in, opacity 0.05s 0.25s;
}

.scl-line[data-on] {
  stroke-dashoffset: 0;
  opacity: 0.75;
  transition: stroke-dashoffset 0.52s cubic-bezier(0.5, 0, 0.3, 1), opacity 0.05s;
}

.scl-lines[data-whole] .scl-line {
  opacity: 1;
  filter: drop-shadow(0 0 4px var(--scl-gold));
}

.scl-star > * {
  position: absolute;
  translate: -50% -50%;
}

.scl-core {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1.5px var(--ui-text-dimmed), 0 0 0 5px var(--ui-bg);
  transition: background-color 0.2s, box-shadow 0.3s;
}

.scl-star[data-on] .scl-core {
  background: color-mix(in oklab, var(--scl-gold), white 45%);
  box-shadow: 0 0 0 1px var(--scl-gold), 0 0 14px 3px color-mix(in oklab, var(--scl-gold) 55%, transparent);
}

.scl-glint {
  width: 34px;
  height: 34px;
  max-width: none;
  fill: var(--scl-gold);
  opacity: 0;
  scale: 0.2;
  rotate: -45deg;
  transition: opacity 0.2s, scale 0.5s cubic-bezier(0.2, 1.5, 0.4, 1), rotate 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.scl-star[data-on] .scl-glint {
  opacity: 0.85;
  scale: 1;
  rotate: 0deg;
}

.scl-ring {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1px solid var(--scl-gold);
  opacity: 0;
  scale: 0.5;
  transition: opacity 0.2s, scale 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.scl-star[data-pointed]:not([data-on]) .scl-ring {
  opacity: 0.8;
  scale: 1;
}

.scl-check {
  opacity: 0;
  scale: 0.4;
  transition: opacity 0.12s, scale 0.25s cubic-bezier(0.2, 1.6, 0.4, 1);
  --icon-stroke: 3;
}

.scl-check[data-on] {
  opacity: 1;
  scale: 1;
}

.scl-mote,
.scl-mote > span {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
}

.scl-mote > span {
  width: 6px;
  height: 6px;
  margin: -3px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--ui-warning), white 45%);
  box-shadow: 0 0 0 1px var(--ui-warning), 0 0 12px 4px color-mix(in oklab, var(--ui-warning) 60%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .scl-line,
  .scl-line[data-on],
  .scl-glint,
  .scl-ring,
  .scl-check {
    transition: opacity 0.2s;
  }
}
</style>
