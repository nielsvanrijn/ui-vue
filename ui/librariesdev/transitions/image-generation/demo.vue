<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import type { CycleEvent } from './cycle'
import ImageGeneration from './ImageGeneration.vue'
import type { PresetName } from './presets'
import { SUBJECTS, type Subject } from './scenes'

const PRESETS: { value: PresetName, label: string }[] = [
  { value: 'pixels-organic', label: 'Organic' },
  { value: 'pixels-mechanic', label: 'Mechanic' },
  { value: 'sweep-gradient', label: 'Sweep' },
]
const CELLS = [{ value: 0.6, label: 'Fine' }, { value: 1, label: 'Normal' }, { value: 1.8, label: 'Coarse' }]
const POOL = SUBJECTS.flatMap(s => s.images)
const TILES = [
  { class: 'col-span-2 aspect-2/1', delay: 1 },
  { class: 'aspect-square', delay: 2.4 },
  { class: 'aspect-square', delay: 3.8 },
]

const view = ref<'studio' | 'wall'>('studio')
const preset = ref<PresetName>('pixels-organic')
const cells = ref(1)
const reduced = ref(false)
// Nearly still: the cells stay put, a picture still settles in
const speed = computed(() => (reduced.value ? 0.01 : 1))

const subject = shallowRef<Subject>(SUBJECTS[0]!)
const phase = ref<CycleEvent['phase']>('idle')
const working = ref(false)
const card = useTemplateRef<InstanceType<typeof ImageGeneration>>('card')
const status = computed(() => (working.value ? 'Drawing' : phase.value === 'idle' || phase.value === 'hide' ? 'Ready when you are' : 'Done'))
let timer: ReturnType<typeof setTimeout> | undefined

/** Stands in for the request: about two and a half seconds until the picture is there */
function draw() {
  clearTimeout(timer)
  working.value = true
  if (phase.value === 'reveal' || phase.value === 'visible') card.value?.triggerRegenerate({ durationMs: 2600 })
  else timer = setTimeout(() => card.value?.triggerReveal({ hold: 'manual' }), 2600)
}

function pick(next: Subject) {
  if (working.value || next === subject.value) return
  subject.value = next
  draw()
}

function onPhase(event: CycleEvent) {
  phase.value = event.phase
  if (event.phase === 'visible') working.value = false
}

function show(next: typeof view.value) {
  if (next === view.value) return
  clearTimeout(timer)
  view.value = next
  phase.value = 'idle'
  working.value = false
}

// The tiles share one pool: a picture is never in two of them at once
const showing = reactive<Record<number, string>>({})
function onTile(tile: number, event: CycleEvent) {
  if (event.src) showing[tile] = event.src
  else delete showing[tile]
}

onMounted(() => {
  reduced.value = matchMedia('(prefers-reduced-motion: reduce)').matches
  draw()
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-10 pb-8">
      <div v-if="view === 'studio'" class="w-full max-w-110 rounded-3xl bg-default p-3 text-left shadow-xl shadow-black/10 ring ring-default dark:bg-[#1c1c1f] dark:shadow-black/40">
        <ImageGeneration
          ref="card"
          :preset="preset"
          :pixel-scale="cells"
          :speed="speed"
          :images="subject.images"
          class="block w-full"
          role="img"
          :aria-label="working ? 'The picture is being drawn' : phase === 'visible' ? subject.prompt : 'No picture yet'"
          :aria-busy="working"
          @cycle="onPhase"
        >
          <div class="aspect-4/3 rounded-2xl" />
        </ImageGeneration>

        <div class="px-2 pt-4 pb-1">
          <p class="text-pretty text-highlighted">
            {{ subject.prompt }}
          </p>
          <p class="mt-1 text-sm text-muted" aria-live="polite">
            {{ status }}
          </p>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 px-2 pt-3 pb-1">
          <div class="flex gap-1" role="group" aria-label="Subject">
            <UButton
              v-for="s in SUBJECTS"
              :key="s.name"
              :label="s.name"
              color="neutral"
              :variant="s === subject ? 'subtle' : 'ghost'"
              :aria-pressed="s === subject"
              :disabled="working"
              class="rounded-full"
              @click="pick(s)"
            />
          </div>
          <div class="flex gap-1.5">
            <UButton
              icon="i-lucide-eraser"
              color="neutral"
              variant="ghost"
              class="rounded-full"
              aria-label="Clear the picture"
              :disabled="phase !== 'visible'"
              @click="card?.triggerHide()"
            />
            <UButton :label="phase === 'visible' ? 'Again' : 'Draw'" icon="i-lucide-sparkles" color="neutral" class="rounded-full" :disabled="working || phase === 'hide'" @click="draw" />
          </div>
        </div>
      </div>

      <div v-else class="grid w-full max-w-110 grid-cols-2 gap-3">
        <ImageGeneration
          v-for="(tile, i) in TILES"
          :key="i"
          :preset="preset"
          :pixel-scale="cells"
          :speed="speed"
          :images="POOL"
          auto-reveal
          :reveal-initial-delay="tile.delay"
          :reveal-hold-ms="reduced ? 1e9 : [2500, 5000]"
          :exclude-srcs="() => Object.values(showing)"
          class="block"
          :class="tile.class"
          @cycle="onTile(i, $event)"
        >
          <div class="rounded-2xl" :class="tile.class" />
        </ImageGeneration>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex items-center gap-2" role="group" aria-label="Scene">
        <UButton label="One picture" size="sm" color="neutral" :variant="view === 'studio' ? 'solid' : 'outline'" :aria-pressed="view === 'studio'" @click="show('studio')" />
        <UButton label="On repeat" size="sm" color="neutral" :variant="view === 'wall' ? 'solid' : 'outline'" :aria-pressed="view === 'wall'" @click="show('wall')" />
      </div>
      <div class="flex items-center gap-2" role="group" aria-label="Effect">
        <UButton v-for="p in PRESETS" :key="p.value" :label="p.label" size="sm" color="neutral" :variant="p.value === preset ? 'solid' : 'outline'" :aria-pressed="p.value === preset" @click="preset = p.value" />
      </div>
      <div class="flex items-center gap-2" role="group" aria-label="Cell size">
        <UButton v-for="c in CELLS" :key="c.value" :label="c.label" size="sm" color="neutral" :variant="c.value === cells ? 'solid' : 'outline'" :aria-pressed="c.value === cells" @click="cells = c.value" />
      </div>
    </div>
  </div>
</template>
