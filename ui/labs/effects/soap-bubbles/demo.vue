<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import BubbleButton from './BubbleButton.vue'
import SoapBubbles from './SoapBubbles.vue'
import type { SoapBubblesPreset } from './useSoapBubbles'

type Kind = 'button' | 'blow'

const KINDS: { value: Kind, label: string }[] = [
  { value: 'button', label: 'Bubble button' },
  { value: 'blow', label: 'Blow' },
]
const PRESETS: { value: SoapBubblesPreset, label: string }[] = [
  { value: 'soft', label: 'Soft' },
  { value: 'light', label: 'Light' },
  { value: 'grand', label: 'Grand' },
]
const TINTS: { label: string, color?: string, dot: string }[] = [
  { label: 'Natural film', dot: 'conic-gradient(from 40deg, #e7c46a, #e08fc4, #8fb4f0, #8fe0b8, #e7c46a)' },
  { label: 'Primary colour', color: 'var(--ui-primary)', dot: 'var(--ui-primary)' },
  { label: 'Rose', color: '#f472a8', dot: '#f472a8' },
  { label: 'Lagoon', color: '#38bdf8', dot: '#38bdf8' },
]
const LENGTH = 600

const kind = ref<Kind>('button')
const preset = ref<SoapBubblesPreset>('soft')
const tint = ref(0)
const seed = ref(4)
const color = computed(() => TINTS[tint.value]!.color)
const main = useTemplateRef<InstanceType<typeof BubbleButton>>('main')
const bubbles = useTemplateRef<InstanceType<typeof SoapBubbles>>('bubbles')

const playing = ref(false)
const left = ref(LENGTH)
const clock = computed(() => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`)
let timer: ReturnType<typeof setInterval> | undefined

function toggle() {
  playing.value = !playing.value
  clearInterval(timer)
  if (playing.value) {
    timer = setInterval(() => {
      left.value = left.value > 1 ? left.value - 1 : LENGTH
    }, 1000)
  }
}
onBeforeUnmount(() => clearInterval(timer))

function shift(by: number) {
  left.value = Math.min(LENGTH, Math.max(1, left.value - by))
}

const thanks = ref(128)
const mine = ref(false)

function thank() {
  mine.value = !mine.value
  thanks.value += mine.value ? 1 : -1
  if (mine.value) bubbles.value?.trigger()
}

function play(next: SoapBubblesPreset) {
  preset.value = next
  const shown = kind.value === 'button' ? main.value : bubbles.value
  shown?.trigger(undefined, { preset: next })
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-16 pb-10">
      <section v-if="kind === 'button'" class="flex w-76 flex-col items-center text-center min-[641px]:w-96" aria-label="Breathing exercise">
        <p class="text-sm text-muted">
          Breathing exercise
        </p>
        <h3 class="mt-1 text-xl font-semibold text-highlighted">
          Slow down before bed
        </h3>
        <p class="mt-8 text-6xl font-light tracking-tight text-highlighted tabular-nums">
          {{ clock }}
        </p>
        <div class="mt-10 flex items-center gap-4 min-[641px]:gap-5">
          <BubbleButton icon="i-lucide-rotate-ccw" aria-label="Back 15 seconds" :preset="preset" :color="color" :seed="seed + 10" @click="shift(-15)" />
          <BubbleButton ref="main" :size="64" :preset="preset" :color="color" :seed="seed" class="min-w-40" @click="toggle">
            <template #icon>
              <UIcon :name="playing ? 'i-lucide-pause' : 'i-lucide-play'" class="size-5" />
            </template>
            {{ playing ? 'Pause' : left < LENGTH ? 'Resume' : 'Start' }}
          </BubbleButton>
          <BubbleButton icon="i-lucide-rotate-cw" aria-label="Forward 15 seconds" :preset="preset" :color="color" :seed="seed + 20" @click="shift(15)" />
        </div>
      </section>

      <article v-else class="w-76 rounded-2xl bg-default p-5 text-left shadow-lg shadow-black/5 ring ring-default min-[641px]:w-96 min-[641px]:p-6 dark:bg-[#1c1c1f] dark:shadow-black/40">
        <div class="flex items-center gap-3">
          <span class="grid size-9 place-items-center rounded-full bg-elevated text-sm font-medium text-toned">MO</span>
          <div class="text-sm">
            <p class="font-medium text-highlighted">
              Mara Okafor
            </p>
            <p class="text-muted">
              Release notes, 2 hours ago
            </p>
          </div>
        </div>
        <h3 class="mt-5 text-lg font-semibold text-pretty text-highlighted">
          Exports now finish in seconds
        </h3>
        <p class="mt-2 text-sm/6 text-pretty text-toned">
          We rewrote the export queue from scratch. A year of orders used to take four minutes. It now takes about nine seconds, and you can keep working while it runs.
        </p>
        <div class="mt-8 flex items-center justify-between">
          <SoapBubbles ref="bubbles" :preset="preset" :color="color" :seed="seed" :spread="300">
            <UButton
              :label="mine ? 'Thanked' : 'Say thanks'"
              :icon="mine ? 'i-lucide-check' : 'i-lucide-heart'"
              color="neutral"
              :variant="mine ? 'subtle' : 'solid'"
              size="lg"
              class="rounded-full px-5"
              :aria-pressed="mine"
              @click="thank"
            />
          </SoapBubbles>
          <span class="text-sm text-muted tabular-nums">{{ thanks }} thanks</span>
        </div>
      </article>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex items-center gap-2" role="group" aria-label="Kind">
        <UButton
          v-for="k in KINDS"
          :key="k.value"
          :label="k.label"
          size="sm"
          color="neutral"
          :variant="k.value === kind ? 'solid' : 'outline'"
          :aria-pressed="k.value === kind"
          @click="kind = k.value"
        />
      </div>
      <div class="flex items-center gap-2" role="group" aria-label="Preset">
        <UButton
          v-for="p in PRESETS"
          :key="p.value"
          :label="p.label"
          size="sm"
          color="neutral"
          :variant="p.value === preset ? 'solid' : 'outline'"
          :aria-pressed="p.value === preset"
          @click="play(p.value)"
        />
      </div>
      <div class="flex items-center gap-1" role="group" aria-label="Tint">
        <button
          v-for="(t, i) in TINTS"
          :key="t.label"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="t.label"
          :aria-pressed="tint === i"
          @click="tint = i"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="tint === i && 'outline-2'" :style="{ background: t.dot }" />
        </button>
      </div>
      <UButton icon="i-lucide-dices" size="sm" color="neutral" variant="ghost" aria-label="Another film" @click="seed++, bubbles?.trigger()" />
    </div>
  </div>
</template>
