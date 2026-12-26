<script lang="ts">
export interface GaugeItem {
  name: string
  value: number
  /** CSS colour of the ring and its legend dot */
  color: string
}

/** Innermost ring first */
export const defaultGaugeData: GaugeItem[] = [
  { name: 'Series 3', value: 660, color: 'var(--uui-brand-400)' },
  { name: 'Series 2', value: 774, color: 'var(--uui-brand-600)' },
  { name: 'Series 1', value: 866, color: 'var(--uui-brand-700)' },
]

export const gaugeSizes = {
  xs: { height: 220, inner: 52, outer: 86, subtitle: 'text-xs', subtitleDy: '-1.175em', title: 'text-xl', titleDy: '1.25em' },
  sm: { height: 268, inner: 61, outer: 110, subtitle: 'text-xs', subtitleDy: '-1.35em', title: 'text-display-xs', titleDy: '1.15em' },
  md: { height: 312, inner: 74, outer: 132, subtitle: 'text-sm', subtitleDy: '-1.45em', title: 'text-display-sm', titleDy: '1.075em' },
  lg: { height: 356, inner: 84, outer: 154, subtitle: 'text-sm', subtitleDy: '-1.4em', title: 'text-display-md', titleDy: '1em' },
}
</script>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

export interface ActivityGaugeProps {
  /** Large text in the middle */
  title?: string
  /** Small text above the title */
  subtitle?: string
  /** One ring per item, innermost first */
  data?: GaugeItem[]
  /** Value of a full ring */
  max?: number
  size?: keyof typeof gaugeSizes
  legend?: boolean
}

const props = withDefaults(defineProps<ActivityGaugeProps>(), {
  title: '1,000',
  subtitle: 'Active users',
  data: () => defaultGaugeData,
  max: 1000,
  size: 'xs',
  legend: true,
})

const s = computed(() => gaugeSizes[props.size])
const box = computed(() => 2 * s.value.outer)
const c = computed(() => box.value / 2)
const cy = computed(() => s.value.height / 2)
const band = computed(() => (s.value.outer - s.value.inner) / props.data.length)
// Ring layout as Recharts' radial bars: 10% gap each side, whole-pixel thickness
const rings = computed(() => props.data.map((item, i) => {
  const width = Math.floor(band.value * 0.8)
  const r = s.value.inner + i * band.value + band.value * 0.1 + width / 2
  return { ...item, i, r, width, d: arc(r, width, item.value) }
}))

/** Clockwise from 12 o'clock; round ends stay inside the value's angle as in Recharts */
function arc(r: number, width: number, value: number) {
  const sweep = Math.min(Math.max(value / props.max, 0), 1) * 2 * Math.PI
  const cap = Math.min(width / 2 / r, sweep / 2)
  const from = cap
  const to = sweep - cap
  if (sweep >= 2 * Math.PI - 1e-6) return `M ${c.value} ${c.value - r} a ${r} ${r} 0 1 1 0 ${2 * r} a ${r} ${r} 0 1 1 0 ${-2 * r}`
  const pt = (a: number) => `${c.value + r * Math.sin(a)} ${c.value - r * Math.cos(a)}`
  return `M ${pt(from)} A ${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${pt(to)}`
}

const root = ref<HTMLElement>()
const active = ref<number | null>(null)
const mouse = ref({ x: 0, y: 0 })
const tip = ref<HTMLElement>()
const tipSize = ref({ w: 0, h: 0 })

function onMove(e: PointerEvent) {
  const rect = root.value!.getBoundingClientRect()
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  const d = Math.hypot(x - rect.width / 2, y - cy.value)
  const i = Math.floor((d - s.value.inner) / band.value)
  if (i < 0 || i >= props.data.length) return onLeave()
  active.value = i
  mouse.value = { x, y }
}
function onLeave() {
  active.value = null
}
function onKey(e: KeyboardEvent) {
  if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
  e.preventDefault()
  const n = props.data.length
  const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1
  active.value = ((active.value ?? (step > 0 ? -1 : 0)) + step + n) % n
  const width = root.value?.offsetWidth ?? box.value
  mouse.value = { x: width / 2 + rings.value[active.value]!.r, y: cy.value }
}

watch(active, async () => {
  await nextTick()
  if (tip.value) tipSize.value = { w: tip.value.offsetWidth, h: tip.value.offsetHeight }
})
const tipPos = computed(() => {
  const { x, y } = mouse.value
  const width = root.value?.offsetWidth ?? 0
  const left = x + 10 + tipSize.value.w > width ? x - 10 - tipSize.value.w : x + 10
  const top = y + 10 + tipSize.value.h > s.value.height ? y - 10 - tipSize.value.h : y + 10
  return `translate(${Math.max(0, left)}px, ${Math.max(0, top)}px)`
})
</script>

<template>
  <div ref="root" class="relative w-full font-medium" :style="{ height: `${s.height}px` }" @pointermove="onMove" @pointerleave="onLeave">
    <svg
      :width="box"
      :height="box"
      :viewBox="`0 0 ${box} ${box}`"
      class="absolute left-1/2 -translate-x-1/2 outline-none"
      :style="{ top: `${cy - c}px` }"
      tabindex="0"
      role="img"
      :aria-label="`${subtitle} ${title}: ${data.map(d => `${d.name} ${d.value}`).join(', ')}`"
      @keydown="onKey"
      @blur="onLeave"
    >
      <circle v-for="ring in rings" :key="`bg-${ring.i}`" :cx="c" :cy="c" :r="ring.r" fill="none" :stroke-width="ring.width" class="stroke-(--uui-neutral-100)" />
      <circle v-if="active !== null" :cx="c" :cy="c" :r="s.inner + (active + 0.5) * band" fill="none" class="stroke-(--ui-color-neutral-300)" />
      <path v-for="ring in rings" :key="ring.i" :d="ring.d" fill="none" :stroke="ring.color" :stroke-width="ring.width" stroke-linecap="round" />
      <text v-if="title || subtitle" x="50%" y="50%" text-anchor="middle" dominant-baseline="middle">
        <tspan v-if="subtitle" x="50%" :dy="title ? s.subtitleDy : '1%'" class="fill-current text-muted font-medium" :class="s.subtitle">{{ subtitle }}</tspan>
        <tspan v-if="title" x="50%" :dy="subtitle ? s.titleDy : '1%'" class="fill-current text-highlighted font-semibold" :class="s.title">{{ title }}</tspan>
      </text>
    </svg>

    <ul v-if="legend" class="absolute inset-x-0 bottom-0 flex flex-row justify-center gap-3">
      <li v-for="item in [...data].reverse()" :key="item.name" class="flex items-center gap-2 text-sm text-muted">
        <span class="block size-2 rounded-full ring-[0.5px] ring-black/10 ring-inset" :style="{ background: item.color }" />
        {{ item.name }}
      </li>
    </ul>

    <div v-if="active !== null" ref="tip" class="pointer-events-none absolute top-0 left-0 transition-transform duration-400" :style="{ transform: tipPos }">
      <div class="uag-tip flex whitespace-nowrap flex-col gap-0.5 rounded-lg px-3 py-2">
        <p class="text-xs/4.5 font-semibold text-white">{{ data[active]!.value }}</p>
        <p class="text-xs/4.5 text-(--ui-color-neutral-300)">{{ data[active]!.name }}</p>
      </div>
    </div>
  </div>
</template>

<style>
.uag-tip {
  background: var(--ui-color-neutral-950);
  box-shadow: 0 12px 16px -4px rgb(0 0 0 / 0.08), 0 4px 6px -2px rgb(0 0 0 / 0.03), 0 2px 2px -1px rgb(0 0 0 / 0.04);
}
.dark .uag-tip { background: var(--ui-color-neutral-900); }
</style>
