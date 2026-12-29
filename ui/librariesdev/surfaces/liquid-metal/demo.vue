<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { BEND } from './engine/bend/config'
import MetalBadge from './MetalBadge.vue'
import MetalFx from './MetalFx.vue'
import MetalText from './MetalText.vue'
import type { MetalFxPreset } from './types'
import { useMetalBend } from './useMetalBend'
import { useMetalTextReflection } from './useMetalTextReflection'

const PRESETS: { value: MetalFxPreset, dot: string }[] = [
  { value: 'chromatic', dot: 'conic-gradient(#8fb7ff, #f3f6ff, #ff9d7a, #2b2e3a, #8fb7ff)' },
  { value: 'silver', dot: 'linear-gradient(135deg, #f4f4f6, #7c7c85)' },
  { value: 'gold', dot: 'linear-gradient(135deg, #ffe6a3, #b0802a)' },
]
const WAVE = [18, 30, 24, 42, 36, 58, 46, 30, 52, 74, 60, 88, 70, 48, 62, 40, 54, 34, 66, 92, 78, 56, 44, 60, 38, 28, 46, 32, 22, 36, 26, 16]
const EXTRAS = [
  { icon: 'i-lucide-wind', label: 'Wind filter', isNew: true },
  { icon: 'i-lucide-cloud-upload', label: 'Backup of every take', isNew: false },
  { icon: 'i-lucide-map-pin', label: 'Recordings on the map', isNew: false },
]

const preset = ref<MetalFxPreset>('chromatic')
const strength = ref(1)
const glow = ref(true)
const bend = ref(true)
const paused = ref(false)
const recording = ref(false)

const record = useTemplateRef<InstanceType<typeof MetalFx>>('record')
const upgrade = useTemplateRef<InstanceType<typeof MetalFx>>('upgrade')
const format = useTemplateRef<HTMLElement>('format')
const input = useTemplateRef<HTMLElement>('input')
const brand = useTemplateRef<HTMLElement>('brand')

const bendConfig = () => ({ ...BEND, enabled: bend.value })
useMetalBend(record, bendConfig)
useMetalBend(upgrade, bendConfig)
useMetalTextReflection(brand)

let calm: MediaQueryList | undefined
const followMotion = () => {
  paused.value = !!calm?.matches
  bend.value = !calm?.matches
}
onMounted(() => {
  calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (calm.matches) followMotion()
  calm.addEventListener('change', followMotion)
})
onBeforeUnmount(() => calm?.removeEventListener('change', followMotion))
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 flex-col items-center justify-center gap-6 px-4 pt-10 pb-8 min-[861px]:flex-row min-[861px]:gap-8">
      <section class="flex h-110 w-full max-w-92 flex-col rounded-3xl bg-default p-6 shadow-xl shadow-black/5 ring ring-default dark:bg-[#1c1c1f] dark:shadow-black/40">
        <p class="text-sm text-muted">
          Take 7, reed bed north
        </p>
        <h3 class="mt-1 text-2xl font-semibold tracking-tight text-highlighted">
          Marsh before sunrise
        </h3>
        <div class="mt-8 flex h-28 items-center gap-1" aria-hidden="true">
          <span
            v-for="(level, i) in WAVE"
            :key="i"
            class="flex-1 rounded-full"
            :class="i < 21 ? 'bg-inverted' : 'bg-accented'"
            :style="{ height: `${level}%` }"
          />
        </div>
        <div class="mt-4 flex justify-between text-sm text-muted tabular-nums">
          <span aria-live="polite">{{ recording ? 'Recording' : 'On hold' }}</span>
          <span>42:17</span>
        </div>
        <div class="mt-auto flex items-center justify-center gap-2.5">
          <button ref="format" type="button" class="h-10 flex-1 cursor-pointer rounded-full bg-elevated text-sm font-medium text-toned outline-inverted focus-visible:outline-2">
            48 kHz
          </button>
          <MetalFx
            ref="record"
            variant="circle"
            inner-shadow
            :preset="preset"
            :strength="strength"
            :disable-glow="!glow"
            :paused="paused"
            :reflection-targets="[format, input]"
          >
            <button type="button" class="grid size-16 cursor-pointer place-items-center rounded-full bg-elevated" :aria-label="recording ? 'Hold the recording' : 'Go on recording'" @click="recording = !recording">
              <UIcon :name="recording ? 'i-lucide-pause' : 'i-lucide-mic'" class="size-6" />
            </button>
          </MetalFx>
          <button ref="input" type="button" class="h-10 flex-1 cursor-pointer rounded-full bg-elevated text-sm font-medium text-toned outline-inverted focus-visible:outline-2">
            Stereo
          </button>
        </div>
      </section>

      <section class="flex h-110 w-full max-w-92 flex-col rounded-3xl bg-default p-6 shadow-xl shadow-black/5 ring ring-default dark:bg-[#1c1c1f] dark:shadow-black/40">
        <h3 class="flex items-baseline gap-2 text-4xl leading-tight font-semibold text-highlighted">
          <span ref="brand">Heron</span>
          <MetalText
            :preset="preset"
            :strength="strength"
            :paused="paused"
            :reflection-targets="[{ ref: brand, strength: 0.7 }]"
            class="text-highlighted dark:text-[#e2e2e2]"
          >
            Plus
          </MetalText>
        </h3>
        <p class="mt-3 text-sm/6 text-pretty text-muted">
          For people who sit still in the cold until something starts to sing.
        </p>
        <ul class="mt-6 divide-y divide-default text-sm text-highlighted">
          <li v-for="extra in EXTRAS" :key="extra.label" class="flex h-13 items-center gap-3">
            <UIcon :name="extra.icon" class="size-4.5 text-muted" />
            <span class="flex-1">{{ extra.label }}</span>
            <MetalBadge v-if="extra.isNew" :preset="preset" :strength="strength" :paused="paused" />
          </li>
        </ul>
        <MetalFx
          ref="upgrade"
          class="mt-auto w-full"
          :preset="preset"
          :strength="strength"
          :disable-glow="!glow"
          :paused="paused"
        >
          <button type="button" class="h-12 w-full cursor-pointer rounded-full bg-elevated text-sm font-medium">
            Try Plus for 14 days
          </button>
        </MetalFx>
        <p class="mt-3 text-center text-xs text-muted">
          Then €4 a month
        </p>
      </section>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex items-center gap-1" role="group" aria-label="Metal">
        <button
          v-for="p in PRESETS"
          :key="p.value"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="p.value"
          :aria-pressed="preset === p.value"
          @click="preset = p.value"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="preset === p.value && 'outline-2'" :style="{ background: p.dot }" />
        </button>
      </div>
      <label class="flex items-center gap-3 text-sm text-toned">
        Strength
        <USlider v-model="strength" :min="0" :max="1" :step="0.05" color="neutral" size="sm" class="w-28" aria-label="Strength" />
      </label>
      <USwitch v-model="glow" label="Glow" color="neutral" size="sm" />
      <USwitch v-model="bend" label="Bend" color="neutral" size="sm" />
      <USwitch v-model="paused" label="Pause" color="neutral" size="sm" />
    </div>
  </div>
</template>
