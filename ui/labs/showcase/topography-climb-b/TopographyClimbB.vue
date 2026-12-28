<script lang="ts">
export interface ClimbTask {
  value: string
  title: string
  description?: string
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import Topography from '../../effects/topography/Topography.vue'

const props = withDefaults(defineProps<{
  tasks: ClimbTask[]
  title?: string
  description?: string
  /** Under the count, and once everything is done */
  countLabel?: string
  doneLabel?: string
  /** Fixes the terrain */
  seed?: number
  /** Speed of the drift; 0 keeps the land still */
  speed?: number
  disabled?: boolean
}>(), {
  title: 'Checklist',
  description: undefined,
  countLabel: 'done',
  doneLabel: 'All done',
  seed: 5,
  speed: 0.4,
  disabled: false,
})

/** Values of the finished tasks */
const model = defineModel<string[]>({ default: () => [] })
const emit = defineEmits<{ finish: [] }>()

const id = useId()
const map = useTemplateRef<InstanceType<typeof Topography>>('map')
const summits = useTemplateRef<HTMLElement[]>('summits')
const done = computed(() => props.tasks.filter(t => model.value.includes(t.value)).length)
const all = computed(() => props.tasks.length > 0 && done.value === props.tasks.length)

/**
 * One peak per count, all in the same place: a higher one grows over the last, and sinks to show it again.
 * Raising a single peak anew would change its height in one jump.
 */
function raise() {
  map.value?.release()
  summits.value?.slice(0, done.value).forEach((target, i) => {
    map.value?.trigger(undefined, { preset: 'rise', target, hold: true, intensity: 0.4 + 1.6 * (i + 1) / props.tasks.length })
  })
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
  const sizes = new ResizeObserver(raise)
  sizes.observe(root)
  stops.push(() => drawn.disconnect(), () => sizes.disconnect())
})
onBeforeUnmount(() => stops.forEach(stop => stop()))
watch(done, raise, { flush: 'post' })
watch(all, on => on && emit('finish'))
</script>

<template>
  <section class="tcb grid w-full overflow-hidden rounded-3xl border border-default min-[761px]:grid-cols-[1fr_1.1fr]" :aria-labelledby="`${id}-title`">
    <Topography
      ref="map"
      :seed="seed"
      :speed="speed"
      :density="13"
      :line-width="1.2"
      color="color-mix(in oklab, var(--ui-text-highlighted) 78%, var(--tcb-bg))"
      class="grid h-72 place-items-center overflow-hidden border-b border-default min-[761px]:h-auto min-[761px]:border-r min-[761px]:border-b-0"
    >
      <div class="tcb-disc relative grid size-26 place-items-center rounded-full" :class="{ 'tcb-all': all }">
        <span v-for="t in tasks" :key="t.value" ref="summits" class="absolute inset-0" aria-hidden="true" />
        <Transition name="tcb-count" mode="out-in">
          <UIcon v-if="all" name="i-lucide-flag" class="relative size-9" />
          <p v-else :key="done" class="relative text-center" aria-hidden="true">
            <span class="block text-3xl/8 font-semibold tracking-tight text-highlighted tabular-nums">{{ done }}<span class="text-dimmed">/{{ tasks.length }}</span></span>
            <span class="block text-xs/4 text-muted">{{ countLabel }}</span>
          </p>
        </Transition>
      </div>
    </Topography>

    <div class="p-5 min-[641px]:p-8">
      <h3 :id="`${id}-title`" class="text-xl/7 font-semibold tracking-tight text-highlighted">{{ title }}</h3>
      <p v-if="description" class="mt-1 text-sm/5 text-muted">{{ description }}</p>

      <fieldset class="mt-5 -mx-3" :disabled="disabled">
        <legend class="sr-only">{{ title }}</legend>
        <label v-for="t in tasks" :key="t.value" class="tcb-task flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5">
          <input v-model="model" type="checkbox" class="sr-only" :value="t.value">
          <span class="tcb-box mt-px grid size-5 shrink-0 place-items-center rounded-full">
            <UIcon name="i-lucide-check" class="tcb-tick size-3.5" />
          </span>
          <span class="min-w-0">
            <span class="tcb-title block text-[15px]/5.5 font-medium">{{ t.title }}</span>
            <span v-if="t.description" class="block text-[13px]/5 text-muted">{{ t.description }}</span>
          </span>
        </label>
      </fieldset>
    </div>
    <p class="sr-only" role="status">{{ all ? doneLabel : `${done} of ${tasks.length} ${countLabel}` }}</p>
  </section>
</template>

<style>
.tcb {
  --tcb-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  background: var(--tcb-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 24px 48px -32px rgb(0 0 0 / 0.25);
}

.tcb-disc {
  background: var(--tcb-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  transition: background-color 0.5s, color 0.5s;
}

.tcb-all {
  color: var(--ui-text-inverted);
  background: var(--ui-bg-inverted);
}

.tcb-task {
  transition: background-color 0.15s;
}

.tcb-task:hover {
  background: var(--ui-bg-elevated);
}

.tcb-task:has(:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: -2px;
}

.tcb-task:has(:disabled) {
  cursor: not-allowed;
}

.tcb-box {
  color: transparent;
  box-shadow: inset 0 0 0 1.5px var(--ui-border-accented);
  transition: background-color 0.2s, color 0.2s, box-shadow 0.2s;
}

.tcb-task:has(:checked) .tcb-box {
  color: var(--ui-text-inverted);
  background: var(--ui-bg-inverted);
  box-shadow: none;
}

.tcb-tick {
  --icon-stroke: 2.5;
}

.tcb-title {
  color: var(--ui-text-highlighted);
  transition: color 0.2s;
}

.tcb-task:has(:checked) .tcb-title {
  color: var(--ui-text-muted);
}

.tcb-count-enter-active,
.tcb-count-leave-active {
  transition: opacity 0.18s, translate 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tcb-count-enter-from {
  opacity: 0;
  translate: 0 8px;
}

.tcb-count-leave-to {
  opacity: 0;
  translate: 0 -8px;
}

@media (prefers-reduced-motion: reduce) {
  .tcb-disc {
    transition: none;
  }

  .tcb-count-enter-from,
  .tcb-count-leave-to {
    translate: none;
  }
}
</style>
