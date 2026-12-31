<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { CENTER, COLORS, formatNumber, ringOf, smallRings } from './rings'
import type { ActivityDay, ActivityMetric } from './rings'

const props = withDefaults(defineProps<{
  /** One ring per metric, from the outside in; three or four fit */
  metrics: ActivityMetric[]
  days: ActivityDay[]
  /** Accessible name of the section */
  label?: string
}>(), {
  label: 'Activity',
})
const emit = defineEmits<{
  /** A value on the same day crossed its goal */
  ringClose: [metric: string, day: string]
}>()
/** Id of the selected day; the last one by default */
const day = defineModel<string>('day')
/** Id of the goal that stands alone */
const focused = defineModel<string | null>('focused', { default: null })

const STIFFNESS = stiffnessFor(0.24)

const root = useTemplateRef<HTMLElement>('root')
const id = useId()

const index = computed(() => {
  const i = props.days.findIndex(d => d.id === day.value)
  return i < 0 ? props.days.length - 1 : i
})
const today = computed(() => props.days[index.value])
const valueOf = (d: ActivityDay | undefined, m: ActivityMetric) => d?.values[m.id] ?? 0
const share = (value: number, m: ActivityMetric) => m.goal > 0 ? Math.max(0, value) / m.goal : 0
const percent = (part: number) => Math.round(part * 100)

const rings = computed(() => props.metrics.map((metric, i) => {
  const value = valueOf(today.value, metric)
  return { metric, value, part: share(value, metric), color: metric.color ?? COLORS[i % COLORS.length]!, ...ringOf(i) }
}))
const small = computed(() => smallRings(props.metrics.length))

/* What is on screen; it follows the values on springs */
const shown = ref(props.metrics.map(() => 0))
const pill = ref(index.value)
let speeds = props.metrics.map(() => 0)
let pillSpeed = 0
const awake = ref(false)

const drawn = computed(() => rings.value.map((r, i) => {
  const part = share(shown.value[i] ?? 0, r.metric)
  return { part, first: Math.min(1, part), second: Math.min(1, Math.max(0, part - 1)), text: formatNumber(shown.value[i] ?? 0) }
}))
const overall = computed(() => percent(drawn.value.reduce((sum, d) => sum + d.first, 0) / (drawn.value.length || 1)))

function jump() {
  shown.value = rings.value.map(r => r.value)
  speeds = shown.value.map(() => 0)
  pill.value = index.value
  pillSpeed = 0
  awake.value = false
}

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  let moving = false
  shown.value = rings.value.map((r, i) => {
    const [value, speed] = pull(shown.value[i] ?? 0, speeds[i] ?? 0, r.value, STIFFNESS, dt)
    const least = (r.metric.goal || 1) / 5000
    const rests = Math.abs(r.value - value) < least && Math.abs(speed) < least * 20
    if (!rests) moving = true
    speeds[i] = rests ? 0 : speed
    return rests ? r.value : value
  });
  [pill.value, pillSpeed] = pull(pill.value, pillSpeed, index.value, STIFFNESS, dt)
  if (Math.abs(index.value - pill.value) < 0.001 && Math.abs(pillSpeed) < 0.02) {
    pill.value = index.value
    pillSpeed = 0
  }
  else moving = true
  if (!moving) awake.value = false
}, { active: awake })

function sweep() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) jump()
  else awake.value = true
}
onMounted(() => {
  // Another set of goals starts from its own values
  watch(() => props.metrics.map(m => m.id).join('\n'), jump)
  watch(() => [index.value, ...rings.value.map(r => r.value)].join(), sweep, { immediate: true })
})

watch(() => ({ day: today.value?.id, parts: rings.value.map(r => ({ id: r.metric.id, part: r.part })) }), (now, before) => {
  if (!now.day || now.day !== before.day) return
  for (const { id: metric, part } of now.parts) {
    const was = before.parts.find(p => p.id === metric)
    if (was && was.part < 1 && part >= 1) emit('ringClose', metric, now.day)
  }
})

/* Goals */
const hovered = ref<string | null>(null)
const alone = computed(() => {
  const wanted = hovered.value ?? focused.value
  return props.metrics.some(m => m.id === wanted) ? wanted : null
})
function enter(e: PointerEvent, metric: string) {
  if (e.pointerType !== 'touch') hovered.value = metric
}
function focus(e: FocusEvent, metric: string) {
  if ((e.target as HTMLElement).matches(':focus-visible')) hovered.value = metric
}

/* Week */
const radios = useTemplateRef<HTMLElement[]>('radios')
function key(e: KeyboardEvent) {
  const last = props.days.length - 1
  let to = index.value
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(last, to + 1)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, to - 1)
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = last
  else return
  e.preventDefault()
  if (to !== index.value) day.value = props.days[to]!.id
  radios.value?.[to]?.focus()
}
</script>

<template>
  <section ref="root" class="uia @container w-full max-w-152" :aria-label="label">
    <div class="flex flex-col items-center gap-4 @min-[30rem]:flex-row @min-[30rem]:gap-7">
      <div class="relative size-46 shrink-0 @min-[30rem]:size-54">
        <svg
          class="block size-full overflow-visible"
          viewBox="0 0 220 220"
          fill="none"
          stroke-linecap="round"
          role="img"
          :aria-label="`${today?.label}: ${rings.map(r => `${r.metric.label} ${percent(r.part)}%`).join(', ')}`"
        >
          <g v-for="(r, i) in rings" :key="r.metric.id" class="uia-ring" :data-quiet="(alone && alone !== r.metric.id) || undefined">
            <mask :id="`${id}-${i}`" maskUnits="userSpaceOnUse" x="0" y="0" width="220" height="220">
              <circle
                :cx="CENTER"
                :cy="CENTER"
                :r="r.middle"
                stroke="#fff"
                stroke-width="17"
                stroke-linecap="butt"
                pathLength="1"
                :stroke-dasharray="drawn[i]!.first < 1 ? `${drawn[i]!.first} 1` : undefined"
                :transform="`rotate(-90 ${CENTER} ${CENTER})`"
              />
            </mask>
            <path :d="r.ticks" class="uia-track" stroke-width="2.2" />
            <path :d="r.ticks" :mask="`url(#${id}-${i})`" :stroke="r.color" stroke-width="2.6" />
            <circle
              v-if="drawn[i]!.second"
              :cx="CENTER"
              :cy="CENTER"
              :r="r.lap"
              :stroke="r.color"
              stroke-width="1.5"
              pathLength="1"
              :stroke-dasharray="drawn[i]!.second < 1 ? `${drawn[i]!.second} 1` : undefined"
              :transform="`rotate(-90 ${CENTER} ${CENTER})`"
            />
          </g>
          <g
            v-for="(r, i) in rings"
            :key="r.metric.id"
            :transform="`rotate(${drawn[i]!.part * 360} ${CENTER} ${CENTER}) translate(${CENTER} ${CENTER - r.middle})`"
          >
            <rect class="uia-halo" x="-3.55" y="-10.65" width="7.1" height="21.3" rx="3.55" />
            <rect class="uia-hand" x="-1.55" y="-8.65" width="3.1" height="17.3" rx="1.55" :data-quiet="(alone && alone !== r.metric.id) || undefined" />
          </g>
        </svg>

        <div class="pointer-events-none absolute inset-0 grid place-items-center *:col-start-1 *:row-start-1" aria-hidden="true">
          <div class="uia-sum" :data-on="!alone || undefined">
            <span class="uia-figure">{{ overall }}<span class="text-sm/3.5 text-toned">%</span></span>
            <span class="text-xs/3.75 text-toned">of goals</span>
          </div>
          <div v-for="(r, i) in rings" :key="r.metric.id" class="uia-sum" :data-on="alone === r.metric.id || undefined">
            <span class="uia-figure">{{ drawn[i]!.text }}</span>
            <span class="text-xs/3.75 text-toned">{{ r.metric.unit }} {{ r.metric.label.toLowerCase() }}</span>
          </div>
        </div>
      </div>

      <div class="flex w-full min-w-0 flex-col gap-0.5 @min-[30rem]:flex-1">
        <button
          v-for="(r, i) in rings"
          :key="r.metric.id"
          type="button"
          class="uia-row flex w-full cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2 text-left outline-offset-2 outline-(--arc-accent)/72 hover:bg-muted focus-visible:outline-2 aria-pressed:bg-muted @min-[30rem]:py-2.5"
          :aria-pressed="focused === r.metric.id"
          :aria-label="`${r.metric.label}, ${formatNumber(r.value)} of ${formatNumber(r.metric.goal)} ${r.metric.unit}, ${percent(r.part)} percent`"
          :data-quiet="(alone && alone !== r.metric.id) || undefined"
          @click="focused = focused === r.metric.id ? null : r.metric.id"
          @pointerenter="enter($event, r.metric.id)"
          @pointerleave="hovered = null"
          @focus="focus($event, r.metric.id)"
          @blur="hovered = null"
        >
          <span class="h-7.5 w-0.75 shrink-0 rounded-[2px] @min-[30rem]:h-8" :style="{ background: r.color }" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[13px]/[18.85px] font-medium text-highlighted">{{ r.metric.label }}</span>
            <span class="block truncate text-xs/[17.4px] text-toned tabular-nums">{{ drawn[i]!.text }} / {{ formatNumber(r.metric.goal) }} {{ r.metric.unit }}</span>
          </span>
          <span class="flex shrink-0 items-center gap-1.5 text-[13px]/[18.85px] text-toned tabular-nums">
            <UIcon name="i-lucide-check" class="uia-check -mr-px size-3.5" :data-on="r.part >= 1 || undefined" :style="{ color: r.color }" />
            {{ percent(drawn[i]!.part) }}%
          </span>
        </button>
      </div>
    </div>

    <div class="relative mt-5 flex gap-0.5" role="radiogroup" aria-label="Day" @keydown="key">
      <span
        class="uia-pill pointer-events-none absolute inset-y-0 left-0 rounded-[14px]"
        :style="{ width: `calc((100% - ${(days.length - 1) * 2}px) / ${days.length})`, transform: `translateX(calc(${pill} * (100% + 2px)))` }"
      />
      <button
        v-for="(d, n) in days"
        :key="d.id"
        ref="radios"
        type="button"
        role="radio"
        class="relative flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1 rounded-[14px] pt-2 pb-1.5 text-xs/[17.4px] text-toned outline-offset-2 outline-(--arc-accent)/72 transition-colors duration-140 ease-(--arc-ease-standard) hover:text-highlighted focus-visible:outline-2 aria-checked:text-(--arc-link)"
        :aria-checked="n === index"
        :aria-label="d.label"
        :tabindex="n === index ? 0 : -1"
        @click="day = d.id"
      >
        <svg class="block size-7.5" viewBox="0 0 32 32" fill="none" :stroke-width="small.width" aria-hidden="true">
          <g v-for="(r, i) in rings" :key="r.metric.id" transform="rotate(-90 16 16)">
            <circle cx="16" cy="16" :r="small.radii[i]" class="uia-small-track" />
            <circle
              cx="16"
              cy="16"
              :r="small.radii[i]"
              class="uia-small"
              :stroke="r.color"
              stroke-linecap="round"
              pathLength="1"
              :style="{ strokeDasharray: `${Math.min(1, share(valueOf(d, r.metric), r.metric))} 1`, opacity: valueOf(d, r.metric) > 0 ? 1 : 0 }"
            />
          </g>
        </svg>
        <span class="max-w-full truncate">{{ d.short }}</span>
      </button>
    </div>
  </section>
</template>

<style>
:where(:root) { --uia-halo: var(--ui-bg); --uia-pill: color-mix(in oklab, var(--arc-accent) 8%, white); }
:where(.dark) { --uia-halo: color-mix(in oklab, var(--ui-bg) 60%, black); --uia-pill: color-mix(in oklab, var(--arc-accent) 13%, var(--ui-bg)); }

.uia-pill { background: var(--uia-pill); }
.uia-ring { transition: opacity 0.18s var(--arc-ease-standard); }
.uia-ring[data-quiet] { opacity: 0.22; }
.uia-track { stroke: color-mix(in oklab, var(--ui-text) 11%, transparent); }
.uia-small-track { stroke: color-mix(in oklab, var(--ui-text) 9%, transparent); }
.uia-small { transition: stroke-dasharray 0.28s var(--arc-ease-standard), opacity 0.14s; }
.uia-halo { fill: var(--uia-halo); }
.uia-hand { fill: var(--ui-text-highlighted); transition: fill 0.18s var(--arc-ease-standard); }
.uia-hand[data-quiet] { fill: color-mix(in oklab, var(--ui-text-highlighted) 22%, transparent); }

.uia-sum { display: flex; flex-direction: column; align-items: center; gap: 2px; white-space: nowrap; opacity: 0; transition: opacity 0.14s var(--arc-ease-standard); }
.uia-sum[data-on] { opacity: 1; }
.uia-figure { font-size: 20px; line-height: 1; letter-spacing: -0.05em; color: var(--ui-text-highlighted); font-variant-numeric: tabular-nums; }
@container (min-width: 30rem) { .uia-figure { font-size: 24px; } }

.uia-row { transition: background-color 0.14s var(--arc-ease-standard), opacity 0.18s var(--arc-ease-standard); }
.uia-row[data-quiet] { opacity: 0.5; }
.uia-check { --icon-stroke: 1.6; opacity: 0; scale: 0.6; transition: opacity 0.14s var(--arc-ease-standard), scale 0.18s var(--arc-ease-spring); }
.uia-check[data-on] { opacity: 1; scale: 1; }
@media (prefers-reduced-motion: reduce) {
  .uia-ring, .uia-small, .uia-hand, .uia-sum, .uia-row, .uia-check { transition: none; }
}
</style>
