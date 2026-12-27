<script lang="ts">
/** Time a glass needs to fill, and the delay to the next, in ms */
const FILL = 260
const STEP = 110
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import WaterSplash from '../../effects/water-splash/WaterSplash.vue'

const props = withDefaults(defineProps<{
  /** Number of glasses */
  goal?: number
  label?: string
  /** What one glass holds, for the total; 0 hides it */
  glassMl?: number
  /** Any CSS colour for the water; defaults to the theme's info colour */
  color?: string
  /** Hide the "Add a glass" button */
  hideButton?: boolean
  buttonLabel?: string
  doneLabel?: string
  readonly?: boolean
  disabled?: boolean
}>(), {
  goal: 8,
  label: 'Water',
  glassMl: 250,
  color: 'var(--ui-info)',
  hideButton: false,
  buttonLabel: 'Add a glass',
  doneLabel: 'All done for today',
  readonly: false,
  disabled: false,
})

const emit = defineEmits<{
  /** The last glass was filled */
  complete: []
}>()

/** Glasses drunk */
const model = defineModel<number>({ default: 0 })

const labelId = useId()
const water = useTemplateRef<InstanceType<typeof WaterSplash>>('water')
const glasses = useTemplateRef<HTMLElement[]>('glasses')

/** Glasses that are drawn full; follows the model one glass at a time */
const filled = ref(clamp(model.value))
const hover = ref(-1)
const value = computed(() => clamp(model.value))
const locked = computed(() => props.disabled || props.readonly)
const done = computed(() => value.value >= props.goal)
const litres = computed(() => `${Number(((value.value * props.glassMl) / 1000).toFixed(2))} L`)

function clamp(n: number) {
  return Math.max(0, Math.min(props.goal, Math.round(n)))
}

let timers: ReturnType<typeof setTimeout>[] = []
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))

function burst(i: number, preset: 'splash' | 'drip', intensity: number) {
  const el = glasses.value?.[i]
  if (!el) return
  const box = el.getBoundingClientRect()
  water.value?.trigger({ x: box.left + box.width * (0.35 + Math.random() * 0.3), y: box.top }, { preset, target: el, intensity })
}

watch(value, (to) => {
  timers.forEach(clearTimeout)
  timers = []
  const from = filled.value
  const up = to > from
  const n = Math.abs(to - from)
  for (let k = 0; k < n; k++) {
    const i = up ? from + k : from - 1 - k
    later(() => {
      filled.value = up ? i + 1 : i
      if (!up) burst(i, 'drip', 0.5)
    }, k * STEP)
    // Over the rim just as it gets there
    if (up) later(() => burst(i, 'splash', k === n - 1 ? 0.9 : 0.5), k * STEP + FILL - 30)
  }
  if (!up || to < props.goal) return
  const end = (n - 1) * STEP + FILL
  later(() => emit('complete'), end)
  // A wave through the whole row
  for (let i = 0; i < props.goal; i++) later(() => burst(i, 'splash', 0.7), end + 420 + i * 75)
})

function set(n: number) {
  if (!locked.value) model.value = clamp(n)
}

/** Fills up to this glass, or empties it when it was the last full one */
function pick(i: number) {
  hover.value = -1
  set(value.value === i + 1 ? i : i + 1)
}

function onKeydown(e: KeyboardEvent) {
  const to = {
    ArrowRight: value.value + 1,
    ArrowUp: value.value + 1,
    ArrowLeft: value.value - 1,
    ArrowDown: value.value - 1,
    Home: 0,
    End: props.goal,
  }[e.key]
  if (to === undefined) return
  e.preventDefault()
  set(to)
}

onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="glc w-full" :class="disabled && 'opacity-60'" :style="{ '--glc-color': color, '--glc-fill': `${FILL}ms` }">
    <div class="flex items-baseline justify-between gap-3">
      <span :id="labelId" class="text-sm font-semibold text-highlighted">{{ label }}</span>
      <span class="text-sm tabular-nums text-muted">
        <span class="font-medium text-highlighted">{{ value }}</span> of {{ goal }}<template v-if="glassMl"> · {{ litres }}</template>
      </span>
    </div>

    <WaterSplash ref="water" :color="color" :spread="56" class="mt-4 w-full">
      <div
        role="slider"
        :tabindex="disabled ? -1 : 0"
        :aria-labelledby="labelId"
        :aria-valuenow="value"
        aria-valuemin="0"
        :aria-valuemax="goal"
        :aria-valuetext="`${value} of ${goal} glasses`"
        :aria-disabled="disabled || undefined"
        :aria-readonly="readonly || undefined"
        class="glc-row flex w-full justify-between gap-1.5 rounded-xl outline-none min-[400px]:gap-2.5"
        @keydown="onKeydown"
        @pointerleave="hover = -1"
      >
        <div
          v-for="(_, i) in goal"
          :key="i"
          class="flex max-w-11 flex-1"
          :class="!locked && 'cursor-pointer'"
          @pointerenter="e => e.pointerType === 'mouse' && !locked && (hover = i)"
          @click="pick(i)"
        >
          <div
            ref="glasses"
            class="glc-glass relative h-14 w-full rounded-[10px]"
            :class="{ 'glc-full': i < filled, 'glc-aim': i <= hover && i >= filled }"
          >
            <div class="absolute inset-[3px] overflow-hidden rounded-[7px]">
              <div class="glc-water absolute inset-0" />
            </div>
          </div>
        </div>
      </div>
    </WaterSplash>

    <UButton
      v-if="!hideButton"
      :label="done ? doneLabel : buttonLabel"
      :icon="done ? 'i-lucide-check' : 'i-lucide-plus'"
      color="neutral"
      :variant="done ? 'soft' : 'solid'"
      size="lg"
      block
      class="mt-5"
      :disabled="locked || done"
      @click="set(value + 1)"
    />
  </div>
</template>

<style>
.glc-row:focus-visible {
  outline: 2px solid var(--glc-color);
  outline-offset: 6px;
}

.glc-glass {
  background: color-mix(in oklab, var(--ui-text-highlighted) 4%, transparent);
  box-shadow: inset 0 0 0 1.5px var(--ui-border-accented);
  transition: box-shadow 0.25s, translate 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.glc-full {
  box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--glc-color) 45%, transparent);
}

.glc-water {
  background: linear-gradient(
    color-mix(in oklab, var(--glc-color) 58%, white 12%),
    var(--glc-color)
  );
  transform: translateY(102%);
  transition: transform calc(var(--glc-fill) * 1.8) cubic-bezier(0.4, 0, 0.3, 1);
}

.glc-aim .glc-water {
  transform: translateY(82%);
  opacity: 0.55;
}

.glc-full .glc-water {
  transform: none;
  opacity: 1;
  transition-duration: var(--glc-fill);
}

@media (prefers-reduced-motion: reduce) {
  .glc-water,
  .glc-glass,
  .glc-full .glc-water {
    transition: none;
  }
}
</style>
