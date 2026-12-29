<script setup lang="ts">
import { computed, ref } from 'vue'
import BorderBeam from './BorderBeam.vue'
import type { BorderBeamColorVariant, BorderBeamLook, BorderBeamSize } from './types'

const TYPES: { value: BorderBeamSize, label: string }[] = [
  { value: 'md', label: 'Card' },
  { value: 'line', label: 'Line' },
  { value: 'sm', label: 'Button' },
  { value: 'pulse-inner', label: 'Pulse inside' },
  { value: 'pulse-outside', label: 'Pulse outside' },
]
const LOOKS: { value: BorderBeamLook, label: string }[] = [
  { value: 'glow', label: 'Glow' },
  { value: 'dither', label: 'Dither' },
]
const COLOURS: { value: BorderBeamColorVariant, dot: string }[] = [
  { value: 'colorful', dot: 'conic-gradient(#ff3264, #ff7828, #32c850, #288cff, #b428f0, #ff3264)' },
  { value: 'ocean', dot: '#5b6cff' },
  { value: 'sunset', dot: '#ff7a3c' },
  { value: 'forest', dot: '#2fae6a' },
  { value: 'candy', dot: '#f0489f' },
  { value: 'ice', dot: '#5ac8f0' },
  { value: 'gold', dot: '#f0be3c' },
  { value: 'mono', dot: '#9a9aa2' },
]
const MOODS = ['calm', 'confused', 'frustrated'] as const
const LINES = [
  { time: '13:52', text: 'We kept the lamp lit with whale oil until I was nine.' },
  { time: '14:06', text: 'After that my father drove to the village twice a week for paraffin.' },
  { time: '14:21', text: 'You could smell it on his coat before he came in.' },
]
const LETTERS = [
  { title: 'To the water board, 2 February', note: 'Three pages, handwritten' },
  { title: 'From the mayor of Zierikzee', note: 'Typed, with a map' },
]

const type = ref<BorderBeamSize>('md')
const look = ref<BorderBeamLook>('glow')
const colour = ref<BorderBeamColorVariant>('colorful')
const mood = ref<typeof MOODS[number]>('calm')
const working = ref(true)
const beam = computed(() => ({
  size: type.value,
  look: look.value,
  colorVariant: colour.value,
  mood: mood.value,
  done: !working.value,
  theme: 'auto' as const,
}))

function pick(next: BorderBeamSize) {
  type.value = next
  working.value = true
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-6 pt-10 pb-8">
      <BorderBeam v-if="type === 'md'" key="md" v-bind="beam" class="w-full max-w-105 shadow-xl shadow-black/5 dark:shadow-black/40">
        <div class="rounded-3xl bg-default p-6 ring ring-default ring-inset dark:bg-[#1c1c1f]" :aria-busy="working">
          <div class="flex items-center justify-between gap-4">
            <div class="min-w-0">
              <h3 class="truncate font-medium text-highlighted">
                The lighthouse keeper
              </h3>
              <p class="mt-0.5 text-sm text-muted tabular-nums">
                {{ working ? 'Writing out minute 14 of 52' : 'Stopped at minute 14' }}
              </p>
            </div>
            <UButton
              :icon="working ? 'i-lucide-pause' : 'i-lucide-play'"
              :aria-label="working ? 'Pause' : 'Continue'"
              color="neutral"
              variant="soft"
              class="rounded-full"
              @click="working = !working"
            />
          </div>
          <ul class="mt-6 space-y-4 text-sm/6">
            <li v-for="line in LINES" :key="line.time" class="flex gap-4">
              <span class="text-muted tabular-nums">{{ line.time }}</span>
              <span class="text-toned">{{ line.text }}</span>
            </li>
          </ul>
        </div>
      </BorderBeam>

      <div v-else-if="type === 'line'" class="w-full max-w-120">
        <BorderBeam v-bind="beam" class="shadow-lg shadow-black/5 dark:shadow-black/40">
          <div class="flex h-14 items-center gap-3 rounded-2xl bg-default pr-2 pl-4 ring ring-default ring-inset dark:bg-[#1c1c1f]">
            <UIcon name="i-lucide-search" class="size-4.5 shrink-0 text-muted" />
            <span class="min-w-0 flex-1 truncate text-highlighted">letters, flood of 1953</span>
            <UButton :label="working ? 'Stop' : 'Search'" color="neutral" :variant="working ? 'soft' : 'solid'" class="rounded-xl" @click="working = !working" />
          </div>
        </BorderBeam>
        <p class="mt-5 px-4 text-sm text-muted" role="status">
          {{ working ? 'Reading 1,204 scans' : 'Two letters found' }}
        </p>
        <ul class="mt-2 h-32 space-y-1">
          <li v-for="letter in LETTERS" :key="letter.title" class="flex h-14 flex-col justify-center rounded-xl px-4 text-sm">
            <template v-if="working">
              <span class="h-2.5 w-3/5 rounded-full bg-accented/60" />
              <span class="mt-2.5 h-2.5 w-2/5 rounded-full bg-accented/40" />
            </template>
            <template v-else>
              <span class="font-medium text-highlighted">{{ letter.title }}</span>
              <span class="text-muted">{{ letter.note }}</span>
            </template>
          </li>
        </ul>
      </div>

      <div v-else-if="type === 'sm'" class="w-full max-w-90 rounded-3xl bg-default p-6 shadow-xl shadow-black/5 ring ring-default dark:bg-[#1c1c1f] dark:shadow-black/40">
        <p class="text-sm text-muted">
          Photo 88, box 12
        </p>
        <p class="mt-1 text-lg/7 font-medium text-pretty" :class="working ? 'text-dimmed' : 'text-highlighted'">
          {{ working ? 'No title yet' : 'Two sisters on the new sea wall' }}
        </p>
        <div class="mt-8 flex items-center justify-between">
          <BorderBeam v-bind="beam">
            <button type="button" class="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-elevated px-4 text-sm font-medium text-highlighted outline-none focus-visible:bg-accented" @click="working = !working">
              <UIcon name="i-lucide-sparkles" class="size-4" />
              {{ working ? 'Thinking of a title' : 'Suggest another' }}
            </button>
          </BorderBeam>
          <span class="text-sm text-muted">1954</span>
        </div>
      </div>

      <BorderBeam v-else-if="type === 'pulse-inner'" key="inner" v-bind="beam" class="w-full max-w-95 shadow-xl shadow-black/5 dark:shadow-black/40">
        <div class="rounded-3xl bg-default p-6 ring ring-default ring-inset dark:bg-[#1c1c1f]">
          <h3 class="text-lg font-medium text-highlighted">
            {{ working ? 'Publish 38 photos?' : '38 photos are public' }}
          </h3>
          <p class="mt-1.5 min-h-12 text-sm/6 text-pretty text-muted">
            {{ working ? 'Box 12 is sorted and dated. Two faces still have no name.' : 'Anyone can open box 12 now. You can still add the two names.' }}
          </p>
          <UButton :label="working ? 'Publish box 12' : 'Take offline'" color="neutral" :variant="working ? 'solid' : 'soft'" size="lg" block class="mt-6 rounded-full" @click="working = !working" />
        </div>
      </BorderBeam>

      <BorderBeam v-else key="outside" v-bind="beam" class="w-full max-w-110">
        <div class="rounded-3xl border border-default bg-default p-3 dark:bg-[#1c1c1f]">
          <p class="min-h-20 px-2.5 pt-1.5 text-base/6 text-pretty" :class="working ? 'text-muted' : 'text-highlighted'">
            {{ working ? 'Ask the archive about a street, a family or a year' : 'Who lived above the bakery on Haven 14 in 1931?' }}
          </p>
          <div class="flex items-center justify-between">
            <UButton icon="i-lucide-image-plus" aria-label="Add a photo" color="neutral" variant="ghost" class="rounded-full" />
            <UButton :label="working ? 'Use an example' : 'Clear'" color="neutral" :variant="working ? 'solid' : 'soft'" class="rounded-full px-3.5" @click="working = !working" />
          </div>
        </div>
      </BorderBeam>
    </div>

    <div class="flex flex-col items-center gap-4 px-4 pb-8">
      <div class="flex flex-wrap justify-center gap-2" role="group" aria-label="Type">
        <UButton
          v-for="t in TYPES"
          :key="t.value"
          :label="t.label"
          size="sm"
          color="neutral"
          :variant="t.value === type ? 'solid' : 'outline'"
          :aria-pressed="t.value === type"
          @click="pick(t.value)"
        />
      </div>
      <div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        <div class="flex gap-2" role="group" aria-label="Look">
          <UButton
            v-for="l in LOOKS"
            :key="l.value"
            :label="l.label"
            size="sm"
            color="neutral"
            :variant="l.value === look ? 'soft' : 'ghost'"
            :aria-pressed="l.value === look"
            @click="look = l.value"
          />
        </div>
        <div class="flex items-center gap-1" role="group" aria-label="Colour">
          <button
            v-for="c in COLOURS"
            :key="c.value"
            type="button"
            class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
            :aria-label="c.value"
            :aria-pressed="colour === c.value"
            @click="colour = c.value"
          >
            <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="colour === c.value && 'outline-2'" :style="{ background: c.dot }" />
          </button>
        </div>
      </div>
      <!-- Only the dither answers to a mood -->
      <div class="flex gap-2 transition-opacity" :class="look === 'glow' && 'opacity-0'" :inert="look === 'glow'" role="group" aria-label="Mood">
        <UButton
          v-for="m in MOODS"
          :key="m"
          :label="m"
          size="sm"
          color="neutral"
          class="capitalize"
          :variant="m === mood ? 'soft' : 'ghost'"
          :aria-pressed="m === mood"
          @click="mood = m"
        />
      </div>
    </div>
  </div>
</template>
