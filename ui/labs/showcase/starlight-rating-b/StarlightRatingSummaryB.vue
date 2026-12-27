<script lang="ts">
const STAR = 'M12 3.1l2.75 5.58 6.15.9-4.45 4.33 1.05 6.13L12 17.15l-5.5 2.89 1.05-6.13L3.1 9.58l6.15-.9z'

/** About as long as the star needs from a press `rise` px below the bar, in ms */
const flight = (rise: number) => 1000 * (Math.sqrt(Math.max(20, rise + 66) / 440) + 0.387)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import Starlight from '../../effects/starlight/Starlight.vue'

const props = withDefaults(defineProps<{
  /** Number of ratings per score, from 1 star up, without the user's own */
  counts: number[]
  /** Question above the stars */
  label?: string
  /** Replaces the question once rated */
  ratedLabel?: string
  /** Noun after the total */
  unit?: string
  /** Locale for the numbers */
  locale?: string
  disabled?: boolean
  /** Any CSS colour for the dust; defaults to starlight gold */
  color?: string
}>(), {
  label: 'Tap to rate',
  ratedLabel: 'Your rating',
  unit: 'ratings',
  locale: 'en',
  disabled: false,
  color: undefined,
})

/** The user's own rating, 0 for none */
const rating = defineModel<number>({ default: 0 })

const emit = defineEmits<{
  /** The star has landed and the vote is counted in the bars */
  counted: [rating: number]
}>()

defineSlots<{
  /** Beside the question, e.g. a link to the reviews */
  action?: (props: { rating: number }) => unknown
}>()

const name = useId()
const light = useTemplateRef<InstanceType<typeof Starlight>>('light')
const bars = useTemplateRef<HTMLElement[]>('bars')
const stars = useTemplateRef<HTMLElement[]>('stars')

const hovered = ref(0)
/** The vote as counted in the bars; follows `rating` when the star lands */
const counted = ref(rating.value)
const landed = ref(0)

const top = computed(() => props.counts.length)
const rows = computed(() => props.counts
  .map((n, i) => ({ score: i + 1, n: n + (counted.value === i + 1 ? 1 : 0) }))
  .reverse())
const total = computed(() => rows.value.reduce((sum, r) => sum + r.n, 0))
const average = computed(() => total.value ? rows.value.reduce((sum, r) => sum + r.n * r.score, 0) / total.value : 0)

const whole = computed(() => new Intl.NumberFormat(props.locale))
const decimal = computed(() => new Intl.NumberFormat(props.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))

let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

let chosen = false
function choose(value: number) {
  hovered.value = 0
  chosen = true
  rating.value = value
}

function land() {
  counted.value = rating.value
  if (!rating.value) return
  landed.value++
  emit('counted', rating.value)
}

// Only the user's own choice sends a star; a value set from outside is counted quietly
watch(rating, async (value) => {
  clearTimeout(timer)
  const own = chosen
  chosen = false
  if (!own || !value) return land()
  // An earlier vote leaves its bar while the new one is on its way
  counted.value = 0
  await nextTick()
  const star = stars.value?.[value - 1]?.getBoundingClientRect()
  const bar = bars.value?.[top.value - value]
  if (!star || !bar) return land()
  const from = { x: star.left + star.width / 2, y: star.top + star.height / 2 }
  light.value?.trigger(from, { preset: 'twinkle', target: bar, intensity: 0.3 })
  light.value?.trigger(from, { preset: 'wish', target: bar, intensity: 0.75 + value * 0.15 })
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  timer = setTimeout(land, calm ? 0 : flight(from.y - bar.getBoundingClientRect().top))
})
</script>

<template>
  <Starlight ref="light" :color="color" :spread="110" class="w-full">
    <div class="w-full rounded-2xl border border-default bg-default shadow-sm">
      <div class="flex items-center gap-5 p-5 min-[641px]:gap-7 min-[641px]:p-6">
        <div class="shrink-0">
          <div class="text-5xl font-semibold tracking-tight text-highlighted tabular-nums min-[641px]:text-6xl">
            <span class="sr-only">Average </span>{{ decimal.format(average) }}
          </div>
          <p class="mt-1.5 text-xs text-muted tabular-nums">
            {{ whole.format(total) }} {{ unit }}
          </p>
        </div>

        <ul class="flex min-w-0 flex-1 flex-col">
          <li
            v-for="row in rows"
            :key="row.score"
            class="flex h-6 items-center gap-2.5 text-xs tabular-nums transition-colors duration-300"
            :class="counted === row.score ? 'font-medium text-highlighted' : 'text-muted'"
          >
            <span class="w-2 text-right" aria-hidden="true">{{ row.score }}</span>
            <span class="sr-only">{{ row.score }} of {{ top }} stars:</span>
            <span ref="bars" class="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-accented" aria-hidden="true">
              <span
                class="srb-bar absolute inset-y-0 left-0 rounded-full"
                :class="counted === row.score ? 'bg-warning' : 'bg-inverted/70'"
                :style="{ width: `${total ? row.n / total * 100 : 0}%` }"
              />
            </span>
            <span :key="counted === row.score ? landed : 0" class="w-7 text-right" :class="{ 'srb-count': landed && counted === row.score }">
              {{ whole.format(row.n) }}
            </span>
            <span v-if="counted === row.score" class="sr-only">, including yours</span>
          </li>
        </ul>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-default py-2.5 pr-3 pl-5 min-[641px]:pr-4 min-[641px]:pl-6">
        <span :id="`${name}-label`" class="text-sm font-medium text-highlighted">{{ rating ? ratedLabel : label }}</span>
        <div class="flex items-center">
          <slot name="action" :rating="rating" />
          <div role="radiogroup" :aria-labelledby="`${name}-label`" class="flex" @pointerleave="hovered = 0">
            <label
              v-for="i in top"
              :key="i"
              class="srb-star relative flex h-10 w-9 items-center justify-center"
              :class="disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'"
              @pointerenter="$event.pointerType === 'mouse' && !disabled && (hovered = i)"
            >
              <input
                type="radio"
                class="peer sr-only"
                :name="name"
                :value="i"
                :checked="rating === i"
                :disabled="disabled"
                @change="choose(i)"
              >
              <span class="sr-only">{{ i }} of {{ top }} stars</span>
              <span class="pointer-events-none absolute inset-0.5 rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-warning" />
              <span ref="stars" class="size-6.5" aria-hidden="true">
                <svg viewBox="0 0 24 24" class="size-full overflow-visible" :data-on="i <= (hovered || rating) || undefined">
                  <path :d="STAR" />
                </svg>
              </span>
            </label>
          </div>
        </div>
      </div>
      <span class="sr-only" role="status">{{ landed && counted ? `Rated ${counted} of ${top}. Average ${decimal.format(average)}` : '' }}</span>
    </div>
  </Starlight>
</template>

<style>
.srb-star svg {
  fill: transparent;
  stroke: var(--ui-text-dimmed);
  stroke-width: 1.6;
  stroke-linejoin: round;
  transition: fill 0.15s, stroke 0.15s, transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.srb-star svg[data-on] {
  fill: var(--ui-warning);
  stroke: var(--ui-warning);
}

@media (hover: hover) {
  .srb-star:hover input:enabled ~ span svg {
    transform: scale(1.14);
  }
}

.srb-star:active input:enabled ~ span svg {
  transform: translateY(3px) scale(0.84);
}

.srb-bar {
  transition: width 0.7s cubic-bezier(0.2, 0.9, 0.2, 1), background-color 0.3s;
}

.srb-count {
  animation: srb-count 0.45s cubic-bezier(0.2, 0.9, 0.2, 1);
}

@keyframes srb-count {
  from { transform: translateY(-7px); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .srb-star svg,
  .srb-star:hover svg,
  .srb-bar {
    transition: none;
    transform: none !important;
  }

  .srb-count {
    animation: none;
  }
}
</style>
