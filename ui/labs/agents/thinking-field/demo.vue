<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { FieldState } from './field'
import ThinkingField from './ThinkingField.vue'

const STATES: { state: FieldState, label: string, text: string }[] = [
  { state: 'thinking', label: 'Thinking', text: 'Reading your question' },
  { state: 'searching', label: 'Searching', text: 'Looking through 214 trail notes' },
  { state: 'connecting', label: 'Connecting', text: 'Linking huts to ferry times' },
  { state: 'sorting', label: 'Sorting', text: 'Putting the stages in order' },
  { state: 'working', label: 'Working', text: 'Checking wind for each day' },
  { state: 'listening', label: 'Listening', text: 'Go ahead, I\'m listening' },
  { state: 'writing', label: 'Writing', text: 'Writing your route' },
  { state: 'done', label: 'Done', text: 'Five days, 82 km, all huts free' },
]
const INKS: { label: string, color?: string }[] = [
  { label: 'Plain' },
  { label: 'Red', color: '#ef4444' },
  { label: 'Blue', color: '#3b82f6' },
  { label: 'Green', color: '#10b981' },
]

const at = ref(0)
const ink = ref(INKS[0]!)
/** Runs through the states until someone picks one */
const auto = ref(true)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => auto.value && (at.value = (at.value + 1) % STATES.length), 4200)
})
onBeforeUnmount(() => clearInterval(timer))

function pick(i: number) {
  auto.value = false
  at.value = i
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-200 flex-col items-center gap-8">
    <!-- The three sizes at work: avatar, message, line of text -->
    <div class="flex w-full max-w-110 flex-col gap-4 rounded-2xl bg-default p-5 ring ring-default">
      <div class="flex items-center gap-4">
        <ThinkingField :state="STATES[at]!.state" :size="64" :color="ink.color" follow aria-hidden="true" />
        <div class="min-w-0">
          <p class="font-medium text-highlighted">Trail planner</p>
          <p class="truncate text-sm text-muted">{{ STATES[at]!.text }}</p>
        </div>
      </div>
      <div class="flex items-center gap-3 rounded-xl bg-muted p-3">
        <ThinkingField :state="STATES[at]!.state" :size="32" :color="ink.color" aria-hidden="true" />
        <p class="min-w-0 truncate text-sm text-toned">Five days along the coast, sleeping in huts</p>
      </div>
      <p class="flex items-center gap-2 text-sm text-toned">
        <ThinkingField :state="STATES[at]!.state" :size="20" :color="ink.color" aria-hidden="true" />
        {{ STATES[at]!.label }}
      </p>
    </div>

    <div class="grid w-full grid-cols-4 gap-2 min-[861px]:grid-cols-8" role="group" aria-label="State">
      <button
        v-for="(s, i) in STATES"
        :key="s.state"
        type="button"
        class="flex cursor-pointer flex-col items-center gap-4 rounded-2xl py-4 text-xs text-muted transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-inverted aria-pressed:bg-default aria-pressed:text-highlighted aria-pressed:ring aria-pressed:ring-default"
        :aria-pressed="i === at"
        @click="pick(i)"
      >
        <ThinkingField v-for="size in [64, 32, 20]" :key="size" :state="s.state" :size="size" :color="ink.color" aria-hidden="true" />
        {{ s.label }}
      </button>
    </div>

    <div class="flex items-center gap-1" role="group" aria-label="Colour">
      <button
        v-for="i in INKS"
        :key="i.label"
        type="button"
        class="grid size-7 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-inverted"
        :aria-label="i.label"
        :aria-pressed="i.label === ink.label"
        @click="ink = i"
      >
        <span class="size-4.5 rounded-full bg-inverted outline-offset-2 outline-inverted" :class="i.label === ink.label && 'outline-2'" :style="{ background: i.color }" />
      </button>
    </div>
  </div>
</template>
