<script lang="ts">
export interface ClimbStep {
  title: string
  description?: string
  icon?: string
  /** Text on the button that completes the step */
  action?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import Topography from '../../effects/topography/Topography.vue'

const props = withDefaults(defineProps<{
  steps: ClimbStep[]
  title?: string
  doneTitle?: string
  doneDescription?: string
  /** Runs before a step counts as done; rejecting keeps it open */
  complete?: (step: ClimbStep, index: number) => Promise<unknown>
  errorText?: string
  /** Fixes the terrain */
  seed?: number
  /** Speed of the drift; 0 keeps the land still */
  speed?: number
}>(), {
  title: 'Getting started',
  doneTitle: 'You made it to the top',
  doneDescription: undefined,
  complete: undefined,
  errorText: 'That did not work. Please try again.',
  seed: 41,
  speed: 0.3,
})

/** Number of steps done */
const model = defineModel<number>({ default: 0 })
const emit = defineEmits<{ step: [done: number], finish: [] }>()
defineSlots<{ step?: (props: { step: ClimbStep, index: number }) => unknown, done?: () => unknown }>()

const id = useId()
const map = useTemplateRef<InstanceType<typeof Topography>>('map')
const camps = useTemplateRef<HTMLElement[]>('camps')
const size = ref({ w: 0, h: 0 })
const actions = useTemplateRef<HTMLElement>('actions')
const busy = ref(false)
const failed = ref(false)

const total = computed(() => props.steps.length)
const done = computed(() => Math.min(total.value, Math.max(0, model.value)))
const step = computed(() => props.steps[done.value])

/** Camps in percent: a rising wave on a wide map, switchbacks on a narrow one */
const spots = computed(() => props.steps.map((_, i) => {
  const t = total.value > 1 ? i / (total.value - 1) : 1
  return size.value.w && size.value.w < 560
    ? { x: i % 2 ? 76 - 4 * t : 22 + 8 * t, y: 86 - 54 * t }
    : { x: 10 + 80 * t, y: 76 - 42 * t + (i % 2 ? 9 : -5) }
}))

/** The stretch before each camp, as a smooth curve through all of them */
const legs = computed(() => {
  const { w, h } = size.value
  const at = spots.value.map(s => ({ x: s.x * w / 100, y: s.y * h / 100 }))
  return at.slice(1).map((b, i) => {
    const a = at[i]!
    const p = at[i - 1] ?? a
    const n = at[i + 2] ?? b
    return `M${a.x} ${a.y} C${a.x + (b.x - p.x) / 6} ${a.y + (b.y - p.y) / 6} ${b.x - (n.x - a.x) / 6} ${b.y - (n.y - a.y) / 6} ${b.x} ${b.y}`
  })
})

/** Every camp stands higher than the one before */
function raise() {
  map.value?.release()
  camps.value?.slice(0, done.value).forEach((target, i) => {
    map.value?.trigger(undefined, { preset: 'rise', target, hold: true, intensity: 0.8 + 1.1 * (i + 1) / total.value })
  })
}

async function next() {
  if (busy.value || !step.value) return
  const focused = actions.value?.contains(document.activeElement)
  failed.value = false
  busy.value = true
  try {
    await props.complete?.(step.value, done.value)
    model.value = done.value + 1
    emit('step', done.value)
    if (done.value === total.value) emit('finish')
  }
  catch {
    failed.value = true
  }
  finally {
    busy.value = false
    // The button is disabled while busy and gone at the top, which would lose the keyboard focus
    await nextTick()
    if (focused) actions.value?.querySelector<HTMLElement>('button:last-of-type')?.focus()
  }
}

const stops: (() => void)[] = []
onMounted(() => {
  const root = map.value!.$el as HTMLElement
  // The canvas gets its size with the first drawing; before that there is no land to raise
  const drawn = new MutationObserver(() => {
    drawn.disconnect()
    raise()
  })
  drawn.observe(root.querySelector('canvas')!, { attributes: true, attributeFilter: ['width'] })
  const sizes = new ResizeObserver(() => size.value = { w: root.clientWidth, h: root.clientHeight })
  sizes.observe(root)
  stops.push(() => drawn.disconnect(), () => sizes.disconnect())
})
onBeforeUnmount(() => stops.forEach(stop => stop()))
watch([done, size], raise, { flush: 'post' })
</script>

<template>
  <section class="tca w-full overflow-hidden rounded-3xl border border-default" :aria-labelledby="`${id}-title`">
    <Topography
      ref="map"
      survey
      :seed="seed"
      :speed="speed"
      :line-width="1.1"
      clear="[data-tca-clear]"
      class="h-104 w-full overflow-hidden min-[641px]:h-92"
    >
      <div class="absolute top-6 left-6 min-[641px]:top-8 min-[641px]:left-8">
        <h3 :id="`${id}-title`" data-tca-clear class="text-xl/7 font-semibold tracking-tight text-highlighted min-[641px]:text-2xl/8">{{ title }}</h3>
        <p data-tca-clear class="mt-1 text-sm/5 text-muted tabular-nums">{{ done }} of {{ total }} done</p>
      </div>

      <svg class="pointer-events-none absolute inset-0 size-full" fill="none" stroke-linecap="round" aria-hidden="true">
        <template v-for="(leg, i) in legs" :key="i">
          <path :d="leg" stroke="var(--tca-bg)" stroke-width="7" />
          <path :d="leg" class="tca-ahead" stroke-width="2.5" stroke-dasharray="0.5 7" />
          <path :d="leg" class="tca-walked" :class="{ 'tca-on': i < done }" pathLength="1" stroke-width="2.5" />
        </template>
      </svg>

      <ol>
        <li v-for="(s, i) in steps" :key="i" class="absolute size-9 -translate-1/2" :style="{ left: `${spots[i]!.x}%`, top: `${spots[i]!.y}%` }" :aria-current="i === done ? 'step' : undefined">
          <span ref="camps" class="tca-camp grid size-9 place-items-center rounded-full" :data-state="i < done ? 'done' : i === done ? 'now' : 'ahead'">
            <UIcon :name="i < done && i < total - 1 ? 'i-lucide-check' : s.icon ?? (i === total - 1 ? 'i-lucide-flag' : 'i-lucide-tent')" class="size-4.5" />
          </span>
          <span class="sr-only">{{ s.title }}{{ i < done ? ', done' : '' }}</span>
        </li>
      </ol>
    </Topography>

    <div class="flex min-h-48 flex-col gap-5 border-t border-default p-6 min-[641px]:min-h-31 min-[641px]:flex-row min-[641px]:items-center min-[641px]:gap-10 min-[641px]:px-8">
      <div class="grid min-w-0 flex-1">
        <Transition name="tca-swap">
          <div :key="done" class="col-start-1 row-start-1">
            <slot v-if="step" name="step" :step="step" :index="done">
              <p class="text-base/6 font-semibold text-highlighted">{{ step.title }}</p>
              <p v-if="step.description" class="mt-0.5 max-w-120 text-sm/5 text-muted">{{ step.description }}</p>
            </slot>
            <slot v-else name="done">
              <p class="text-base/6 font-semibold text-highlighted">{{ doneTitle }}</p>
              <p v-if="doneDescription" class="mt-0.5 max-w-120 text-sm/5 text-muted">{{ doneDescription }}</p>
            </slot>
            <p v-if="failed" class="mt-1.5 text-sm/5 text-error" role="alert">{{ errorText }}</p>
          </div>
        </Transition>
      </div>
      <div ref="actions" class="flex shrink-0 items-center gap-2">
        <UButton v-if="done" icon="i-lucide-arrow-left" aria-label="Previous step" color="neutral" variant="ghost" size="lg" class="rounded-full" :disabled="busy" @click="model = done - 1" />
        <UButton v-if="step" :label="step.action ?? 'Continue'" :loading="busy" color="neutral" size="lg" class="flex-1 justify-center rounded-full px-5" @click="next" />
      </div>
    </div>
    <p class="sr-only" role="status">{{ step ? `Step ${done + 1} of ${total}: ${step.title}` : doneTitle }}</p>
  </section>
</template>

<style>
.tca {
  --tca-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  background: var(--tca-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 24px 48px -32px rgb(0 0 0 / 0.25);
}

.tca-ahead {
  stroke: var(--ui-text-dimmed);
}

.tca-walked {
  stroke: var(--ui-primary);
  stroke-dasharray: 1 1;
  stroke-dashoffset: 1;
  opacity: 0;
  transition: stroke-dashoffset 1.1s 0.2s cubic-bezier(0.5, 0, 0.2, 1), opacity 0.1s 0.2s;
}

.tca-on {
  stroke-dashoffset: 0;
  opacity: 1;
}

.tca-camp {
  color: var(--ui-text-dimmed);
  background: var(--tca-bg);
  box-shadow: inset 0 0 0 1.5px var(--ui-border-accented), 0 0 0 3px var(--tca-bg);
  transition: color 0.3s, background-color 0.4s, box-shadow 0.4s;
}

.tca-camp[data-state='now'] {
  color: var(--ui-text-highlighted);
  box-shadow: inset 0 0 0 2px var(--ui-text-highlighted), 0 0 0 3px var(--tca-bg);
}

.tca-camp[data-state='done'] {
  color: var(--ui-text-inverted);
  background: var(--ui-bg-inverted);
  box-shadow: inset 0 0 0 0 transparent, 0 0 0 3px var(--tca-bg);
}

.tca-swap-enter-active,
.tca-swap-leave-active {
  transition: opacity 0.25s, translate 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tca-swap-leave-active {
  pointer-events: none;
}

.tca-swap-enter-from {
  opacity: 0;
  translate: 0 8px;
}

.tca-swap-leave-to {
  opacity: 0;
  translate: 0 -8px;
}

@media (prefers-reduced-motion: reduce) {
  .tca-walked,
  .tca-camp {
    transition: none;
  }

  .tca-swap-enter-from,
  .tca-swap-leave-to {
    translate: none;
  }
}
</style>
