<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import type { CursorSprite, GravityOptions } from './gravity'
import ThinkingOrb from './ThinkingOrb.vue'
import type { OrbSize, OrbState } from './types'

const RUN: { state: OrbState, now: string, done: string, ms: number }[] = [
  { state: 'connecting', now: 'Connecting to the studio calendar', done: 'Calendar connected', ms: 2800 },
  { state: 'searching', now: 'Searching last year\'s workshops', done: 'Found six that sold out', ms: 3400 },
  { state: 'weaving', now: 'Planning three evenings', done: 'Three evenings planned', ms: 3000 },
  { state: 'solving', now: 'Fitting them around room bookings', done: 'No clashes left', ms: 3600 },
  { state: 'composing', now: 'Writing the invitations', done: 'Invitations ready to send', ms: 3200 },
]
const DONE_MS = 3600

const STATES: { state: OrbState, label: string }[] = [
  { state: 'working', label: 'Working' },
  { state: 'searching', label: 'Searching' },
  { state: 'solving', label: 'Solving' },
  { state: 'listening', label: 'Listening' },
  { state: 'connecting', label: 'Connecting' },
  { state: 'weaving', label: 'Weaving' },
  { state: 'composing', label: 'Composing' },
  { state: 'breathing', label: 'Breathing' },
  { state: 'shaping', label: 'Shaping' },
]
const SIZES: OrbSize[] = [64, 32, 20]
const INKS: { label: string, color?: string }[] = [
  { label: 'Grey' },
  { label: 'Blue', color: '#3b82f6' },
  { label: 'Green', color: '#10b981' },
  { label: 'Orange', color: '#f97316' },
]
const PULLS = [
  { key: 'reach', label: 'Reach', min: 40, max: 240 },
  { key: 'strength', label: 'Tail', min: 0, max: 32 },
  { key: 'deform', label: 'Bend', min: 0, max: 32 },
] as const

// Our own drawing of an arrow, so it differs a little from the pointer it stands in for
const POINTER: CursorSprite = {
  src: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="66" viewBox="0 0 16 22"><path d="M2 2v15.2l3.9-3.6 2.7 6 2.8-1.2-2.7-5.9h5.3z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>')}`,
  width: 16,
  height: 22,
  hotX: 2,
  hotY: 2,
}

const step = ref(0)
const current = computed(() => RUN[step.value])

const size = ref<OrbSize>(64)
const ink = ref(INKS[0]!)
const pulls = ref(false)
const pull = reactive({ reach: 160, strength: 11, deform: 19 })
const gravity = computed<GravityOptions | false>(() => pulls.value && { ...pull, sprite: POINTER })

let timer: ReturnType<typeof setTimeout> | undefined
function next() {
  timer = setTimeout(() => {
    step.value = (step.value + 1) % (RUN.length + 1)
    next()
  }, current.value?.ms ?? DONE_MS)
}
onMounted(next)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-10 pb-8">
      <div class="w-full max-w-100 rounded-3xl bg-default p-5 text-left ring ring-default dark:bg-[#1c1c1f]">
        <div class="flex items-center gap-4">
          <ThinkingOrb v-if="current" :state="current.state" :color="ink.color" :gravity="gravity" aria-hidden="true" class="shrink-0" />
          <span v-else class="grid size-16 shrink-0 place-items-center">
            <span class="grid size-11 place-items-center rounded-full bg-success/15 text-success">
              <UIcon name="i-lucide-check" class="size-5.5 [--icon-stroke:2.5]" />
            </span>
          </span>
          <div class="min-w-0">
            <p class="text-base font-medium text-pretty text-highlighted">
              {{ current?.now ?? 'Your spring programme is ready' }}
            </p>
            <p class="mt-0.5 text-sm text-muted tabular-nums">
              {{ current ? `Step ${step + 1} of ${RUN.length}` : '48 invitations, not sent yet' }}
            </p>
          </div>
        </div>
        <ul class="mt-5 space-y-3 border-t border-default pt-5 text-sm">
          <li v-for="(item, i) in RUN" :key="item.state" class="flex h-5 items-center gap-3">
            <span class="grid size-5 shrink-0 place-items-center">
              <UIcon v-if="i < step" name="i-lucide-check" class="size-4 text-toned" />
              <ThinkingOrb v-else-if="i === step" :state="item.state" :size="20" :color="ink.color" aria-hidden="true" />
              <span v-else class="size-1.5 rounded-full bg-accented" />
            </span>
            <span class="truncate" :class="i === step ? 'text-highlighted' : i < step ? 'text-toned' : 'text-dimmed'">{{ i < step ? item.done : item.now }}</span>
          </li>
        </ul>
      </div>
    </div>

    <ul class="mx-auto grid w-full max-w-220 grid-cols-3 gap-y-5 px-4 pb-8 min-[861px]:grid-cols-9">
      <li v-for="s in STATES" :key="s.state" class="flex flex-col items-center gap-2">
        <span class="grid size-16 place-items-center">
          <ThinkingOrb :state="s.state" :size="size" :color="ink.color" :gravity="gravity" aria-hidden="true" />
        </span>
        <span class="text-xs text-muted">{{ s.label }}</span>
      </li>
    </ul>

    <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex items-center gap-2" role="group" aria-label="Size">
        <UButton
          v-for="s in SIZES"
          :key="s"
          :label="`${s} px`"
          size="sm"
          color="neutral"
          :variant="s === size ? 'solid' : 'outline'"
          :aria-pressed="s === size"
          @click="size = s"
        />
      </div>
      <div class="flex items-center gap-1" role="group" aria-label="Ink">
        <button
          v-for="i in INKS"
          :key="i.label"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="i.label"
          :aria-pressed="i.label === ink.label"
          @click="ink = i"
        >
          <span class="size-4.5 rounded-full bg-inverted outline-offset-2 outline-inverted" :class="i.label === ink.label && 'outline-2'" :style="{ background: i.color }" />
        </button>
      </div>
      <USwitch v-model="pulls" label="Cursor gravity" color="neutral" />
      <div v-if="pulls" class="flex w-full flex-wrap justify-center gap-x-6 gap-y-3">
        <label v-for="p in PULLS" :key="p.key" class="flex items-center gap-3 text-xs text-muted">
          <span class="w-9 text-left">{{ p.label }}</span>
          <USlider v-model="pull[p.key]" :min="p.min" :max="p.max" size="xs" color="neutral" class="w-28" :aria-label="p.label" />
          <span class="w-11 text-left tabular-nums">{{ pull[p.key] }} px</span>
        </label>
      </div>
    </div>
  </div>
</template>
