<script lang="ts">
const COUNT = ['No', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh']
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import Petals from '../../effects/petals/Petals.vue'
import { TODAY, WEEK } from './data'
import type { HabitDay } from './useHabitDay'

const props = defineProps<{ day: HabitDay }>()
const emit = defineEmits<{ close: [] }>()

const id = useId()
const petals = useTemplateRef<InstanceType<typeof Petals>>('petals')
const button = useTemplateRef<HTMLButtonElement>('button')

const leaving = ref(false)
const fullDays = computed(() => WEEK.filter(d => d.part === 1).length + 1)
const timers: ReturnType<typeof setTimeout>[] = []

function close() {
  if (leaving.value) return
  leaving.value = true
  petals.value?.trigger(undefined, { preset: 'scatter' })
  // The app is usable again while the last petals blow past
  timers.push(setTimeout(() => emit('close'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 250 : 2200))
}

function onEscape(e: KeyboardEvent) {
  e.preventDefault()
  close()
}

onMounted(() => {
  button.value?.focus({ preventScroll: true })
  // Once the sheet has come to rest
  timers.push(setTimeout(() => leaving.value || petals.value?.trigger(undefined, { preset: 'bloom', hold: true }), 380))
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="absolute inset-0 z-30" :class="leaving && 'hbf-leaving pointer-events-none'" @keydown.esc="onEscape">
    <div class="hbf-dim absolute inset-0" @click="close" />
    <Petals ref="petals" engine="blossom" :spread="150" class="hbf-wrap absolute! inset-x-4 bottom-8">
      <div role="dialog" aria-modal="true" :aria-labelledby="`${id}-title`" :aria-describedby="`${id}-text`" class="hbf-panel relative w-full rounded-[40px] p-6 pt-9 text-center">
        <h2 :id="`${id}-title`" class="text-[26px]/8 font-semibold tracking-tight text-highlighted">
          {{ TODAY.name }} is complete
        </h2>
        <p :id="`${id}-text`" class="mx-auto mt-2 max-w-64 text-[15px]/5.5 text-pretty text-muted">
          All {{ props.day.total }} habits done.<br>{{ COUNT[fullDays] }} full day this week.
        </p>
        <button ref="button" type="button" class="hab-focus hab-press mt-7 h-12 w-full cursor-pointer rounded-full bg-inverted text-[15px] font-medium text-inverted" @click="close">
          Close the day
        </button>
      </div>
    </Petals>
  </div>
</template>

<style>
.hbf-dim {
  background: rgb(0 0 0 / 0.45);
  animation: hba-dim 0.35s;
  transition: opacity 0.6s;
}

.hbf-wrap {
  animation: hba-up 0.5s cubic-bezier(0.2, 0.9, 0.25, 1);
}

.hbf-panel {
  background: var(--hab-card);
  transition: opacity 0.45s 0.15s, scale 0.6s 0.15s;
}

.hbf-leaving .hbf-dim {
  opacity: 0;
}

.hbf-leaving .hbf-panel {
  opacity: 0;
  scale: 0.97;
}

@media (prefers-reduced-motion: reduce) {
  .hbf-dim,
  .hbf-wrap {
    animation: none;
  }

  .hbf-panel {
    transition: opacity 0.2s;
  }
}
</style>
