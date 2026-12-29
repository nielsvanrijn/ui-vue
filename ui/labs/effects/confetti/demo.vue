<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import Confetti from './Confetti.vue'
import type { ConfettiKind, ConfettiPreset } from './useConfetti'

const KINDS: { value: ConfettiKind, label: string }[] = [
  { value: 'cannon', label: 'Cannon' },
  { value: 'rain', label: 'Rain' },
  { value: 'popper', label: 'Popper' },
]
const PRESETS: { value: ConfettiPreset, label: string }[] = [
  { value: 'burst', label: 'Burst' },
  { value: 'light', label: 'Light' },
  { value: 'grand', label: 'Grand' },
]
const PAPERS: { label: string, colors?: string[], color?: string, dots: string[] }[] = [
  { label: 'Mixed', dots: ['#f0604d', '#f6b93f', '#3f72e0'] },
  { label: 'Primary colour', color: 'var(--ui-primary)', dots: ['var(--ui-primary)'] },
  { label: 'Gold and ivory', colors: ['#d9a441', '#f0cf86', '#f8f0de', '#b97f2c'], dots: ['#d9a441', '#f8f0de', '#b97f2c'] },
  { label: 'Violet and rose', colors: ['#7a5cf0', '#c9b8fb', '#f58fb0', '#fbeef2'], dots: ['#7a5cf0', '#f58fb0', '#c9b8fb'] },
]
const ANGLES = [
  { value: -120, label: 'To the left', icon: 'i-lucide-arrow-up-left' },
  { value: -90, label: 'Straight', icon: 'i-lucide-arrow-up' },
  { value: -60, label: 'To the right', icon: 'i-lucide-arrow-up-right' },
]

const done = ref(false)
const kind = ref<ConfettiKind>('cannon')
const preset = ref<ConfettiPreset>('burst')
const paper = ref(0)
const angle = ref<number>()
const confetti = useTemplateRef<InstanceType<typeof Confetti>>('confetti')

const steps = computed(() => [
  { label: 'Import from CSV', done: true },
  { label: 'Roles and permissions', done: true },
  { label: 'Sign-off from support', done: done.value },
])
const share = computed(() => steps.value.filter(s => s.done).length / steps.value.length)

function complete() {
  done.value = true
  confetti.value?.trigger()
}

function play(next: { kind?: ConfettiKind, preset?: ConfettiPreset }) {
  kind.value = next.kind ?? kind.value
  preset.value = next.preset ?? preset.value
  confetti.value?.trigger(undefined, { kind: kind.value, preset: preset.value })
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-20 pb-10">
      <Confetti ref="confetti" :kind="kind" :preset="preset" :color="PAPERS[paper]!.color" :colors="PAPERS[paper]!.colors" :angle="angle">
        <div class="w-76 rounded-2xl bg-default p-5 text-left shadow-lg shadow-black/5 ring ring-default min-[641px]:w-84 min-[641px]:p-6 dark:bg-[#1c1c1f] dark:shadow-black/40">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="text-base font-medium text-highlighted">
                Public beta
              </p>
              <p class="mt-0.5 text-sm text-muted">
                Milestone 3 of 4, due Friday
              </p>
            </div>
            <span class="text-sm text-muted tabular-nums">{{ Math.round(share * 100) }}%</span>
          </div>

          <div
            class="mt-4 h-1.5 overflow-hidden rounded-full bg-accented"
            role="progressbar"
            aria-label="Public beta"
            :aria-valuenow="Math.round(share * 100)"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div class="h-full rounded-full bg-inverted transition-[width] duration-500 ease-out motion-reduce:transition-none" :style="{ width: `${share * 100}%` }" />
          </div>

          <ul class="mt-5 space-y-2.5 text-sm">
            <li v-for="s in steps" :key="s.label" class="flex items-center gap-2.5" :class="s.done ? 'text-default' : 'text-muted'">
              <span class="grid size-4.5 place-items-center rounded-full transition-colors duration-300" :class="s.done ? 'bg-inverted text-inverted' : 'ring ring-inset ring-accented'">
                <UIcon v-if="s.done" name="i-lucide-check" class="size-3 [--icon-stroke:3]" />
              </span>
              {{ s.label }}
            </li>
          </ul>

          <div class="mt-6 flex h-8 items-center">
            <UButton v-if="!done" label="Complete milestone" color="neutral" block @click="complete" />
            <template v-else>
              <span class="text-sm font-medium text-highlighted">Completed today</span>
              <UButton label="Reopen" size="sm" color="neutral" variant="ghost" class="ml-auto" @click="done = false" />
            </template>
          </div>
        </div>
      </Confetti>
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
          @click="play({ kind: k.value })"
        />
      </div>
      <div class="flex items-center gap-2" role="group" aria-label="Amount">
        <UButton
          v-for="p in PRESETS"
          :key="p.value"
          :label="p.label"
          size="sm"
          color="neutral"
          :variant="p.value === preset ? 'solid' : 'outline'"
          :aria-pressed="p.value === preset"
          @click="play({ preset: p.value })"
        />
      </div>
      <div class="flex items-center gap-1" role="group" aria-label="Paper">
        <button
          v-for="(p, i) in PAPERS"
          :key="p.label"
          type="button"
          class="flex h-7 cursor-pointer items-center rounded-full px-1.5 outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :class="i === paper && 'bg-elevated ring ring-accented'"
          :aria-label="p.label"
          :aria-pressed="i === paper"
          @click="paper = i"
        >
          <span v-for="c in p.dots" :key="c" class="size-3.5 rounded-full ring-1 ring-black/10 not-first:-ml-1" :style="{ backgroundColor: c }" />
        </button>
      </div>
      <div class="flex items-center gap-1" role="group" aria-label="Direction">
        <UButton
          v-for="a in ANGLES"
          :key="a.value"
          :icon="a.icon"
          size="sm"
          color="neutral"
          :variant="a.value === angle ? 'soft' : 'ghost'"
          :aria-label="a.label"
          :aria-pressed="a.value === angle"
          @click="angle = a.value === angle ? undefined : a.value"
        />
      </div>
    </div>
  </div>
</template>
