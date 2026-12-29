<script lang="ts">
export interface EngraveLight { value: string, label: string }

/** Time the beam spends on one character, and before it starts moving, in ms */
const PACE = 130
const LEAD = 220
/** The light falls in through the top edge, slanting away from the top-left corner where the sweep starts */
const FALL = 96
const LIGHTS: EngraveLight[] = [
  { value: '#ffb84e', label: 'Amber' },
  { value: '#ff4d6a', label: 'Rose' },
  { value: '#2ee6a0', label: 'Green' },
  { value: '#3d9bff', label: 'Blue' },
  { value: '#a56bff', label: 'Violet' },
]
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import { useLevel } from '../../../device'
import Lasers from '../../effects/lasers/Lasers.vue'
import { LASERS_SUPPORT } from '../../effects/lasers/support'

const props = withDefaults(defineProps<{
  /** Lines printed on the card */
  title?: string
  detail?: string
  number?: string
  icon?: string
  label?: string
  placeholder?: string
  maxlength?: number
  /** Lights to choose from; an empty list hides the choice */
  lights?: EngraveLight[]
  engraveLabel?: string
  busyLabel?: string
  againLabel?: string
}>(), {
  title: 'Member',
  detail: undefined,
  number: undefined,
  icon: 'i-hugeicons-saturn-01',
  label: 'Your engraving',
  placeholder: 'Your name',
  maxlength: 18,
  lights: () => LIGHTS,
  engraveLabel: 'Engrave',
  busyLabel: 'Engraving',
  againLabel: 'Engrave again',
})

const text = defineModel<string>({ default: '' })
/** Colour of the light, any CSS colour */
const color = defineModel<string>('color', { default: '#ffb84e' })
const emit = defineEmits<{ engrave: [text: string] }>()

const id = useId()
const lasers = useTemplateRef<InstanceType<typeof Lasers>>('lasers')
const level = useLevel(() => LASERS_SUPPORT)
const line = useTemplateRef<HTMLElement>('line')
/** Characters that are in the glass, of the text they were cut from */
const cut = ref(0)
const done = ref('')
const busy = ref(false)
let gone = false

const shown = computed(() => Array.from(text.value.trim()))
const engraved = computed(() => !!done.value && done.value === shown.value.join(''))
const depth = computed(() => busy.value ? cut.value : engraved.value ? shown.value.length : 0)

async function engrave() {
  const word = shown.value.join('')
  if (busy.value || !word) return
  busy.value = true
  cut.value = 0
  done.value = ''
  const letters = [...line.value?.children ?? []]
  // `hold` follows `busy`, so the beam stays lit until the last character is cut
  await nextTick()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    lasers.value?.trigger(centre(letters[letters.length >> 1]!), { angle: FALL })
    cut.value = letters.length
    await wait(900)
  }
  else {
    const spots = letters.map(centre)
    // One steady beam that runs along the line, from the left edge of the first character to the right edge of the last
    const from = { x: spots[0]!.x - letters[0]!.getBoundingClientRect().width / 2, y: spots[0]!.y }
    const to = { x: spots.at(-1)!.x + letters.at(-1)!.getBoundingClientRect().width / 2, y: spots.at(-1)!.y }
    lasers.value?.trigger(from, { angle: FALL, intensity: 0.8 })
    await wait(LEAD)
    const span = PACE * letters.length
    const start = performance.now()
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        if (gone) return resolve()
        const t = Math.min(1, (now - start) / span)
        const x = from.x + (to.x - from.x) * t
        lasers.value?.aim({ x, y: from.y + (to.y - from.y) * t })
        cut.value = spots.filter(s => s.x <= x).length
        if (t < 1) requestAnimationFrame(step)
        else resolve()
      }
      requestAnimationFrame(step)
    })
    cut.value = letters.length
    await wait(120)
  }
  if (gone) return
  done.value = word
  busy.value = false
  emit('engrave', word)
}

function centre(el: Element) {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

onBeforeUnmount(() => {
  gone = true
})

defineExpose({ engrave })
</script>

<template>
  <div class="w-full max-w-100" :style="{ '--lcb-light': color }">
    <Lasers ref="lasers" :trigger-on="0" :color="color" :hold="busy" class="flex! w-full">
      <div class="lcb-card flex w-full flex-col justify-between rounded-[20px] p-5 sm:p-6" :class="level !== 'full' && 'lcb-plain'">
        <div class="flex items-start justify-between">
          <UIcon :name="icon" class="size-7 text-highlighted" />
          <span class="text-right">
            <span class="block text-sm/5 font-medium text-highlighted">{{ title }}</span>
            <span v-if="detail" class="block text-xs/4.5 text-toned">{{ detail }}</span>
          </span>
        </div>
        <div>
          <p ref="line" class="lcb-line whitespace-pre" aria-hidden="true">
            <span v-for="(c, i) in shown" :key="`${i}${c}`" class="lcb-char" :class="{ 'lcb-cut': i < depth }">{{ c }}</span>
          </p>
          <p class="sr-only">{{ engraved ? `Engraved: ${done}` : 'Not engraved yet' }}</p>
          <p v-if="number" class="mt-1.5 text-xs/4.5 tabular-nums text-toned">{{ number }}</p>
        </div>
      </div>
    </Lasers>

    <form class="relative z-20 mt-8" @submit.prevent="engrave">
      <div class="mb-2 flex items-baseline justify-between">
        <label :for="id" class="text-sm/5 font-medium text-highlighted">{{ label }}</label>
        <span class="text-xs/4.5 tabular-nums text-toned">{{ Array.from(text).length }} / {{ maxlength }}</span>
      </div>
      <UInput :id="id" v-model="text" :placeholder="placeholder" :maxlength="maxlength" :readonly="busy" size="lg" color="neutral" autocomplete="off" class="w-full" />
      <div class="mt-4 flex items-center justify-between gap-4">
        <div v-if="lights.length" class="-ml-1 flex" role="group" aria-label="Colour of the light">
          <button
            v-for="l in lights"
            :key="l.value"
            type="button"
            class="grid size-8 cursor-pointer place-items-center rounded-full outline-inverted focus-visible:outline-2"
            :aria-label="l.label"
            :aria-pressed="color === l.value"
            @click="color = l.value"
          >
            <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="color === l.value && 'outline-2'" :style="{ backgroundColor: l.value }" />
          </button>
        </div>
        <UButton type="submit" size="lg" color="neutral" class="ml-auto" :label="busy ? busyLabel : engraved ? againLabel : engraveLabel" :disabled="!shown.length" :aria-disabled="busy" />
      </div>
    </form>
    <p class="sr-only" role="status">{{ busy ? busyLabel : engraved ? `Engraved: ${done}` : '' }}</p>
  </div>
</template>

<style>
.lcb-card {
  aspect-ratio: 1.6;
  container-type: inline-size;
  background: linear-gradient(150deg, rgb(255 255 255 / 0.62), rgb(255 255 255 / 0.26) 50%, rgb(255 255 255 / 0.44));
  backdrop-filter: blur(14px) saturate(1.3);
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.75),
    inset 0 1px 0 0 #fff,
    0 0 0 1px rgb(20 30 60 / 0.09),
    0 1px 2px rgb(20 30 60 / 0.06),
    0 22px 44px -20px rgb(20 30 60 / 0.3);
}
.dark .lcb-card {
  background: linear-gradient(150deg, rgb(255 255 255 / 0.13), rgb(255 255 255 / 0.045) 48%, rgb(255 255 255 / 0.08));
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.12),
    inset 0 1px 0 0 rgb(255 255 255 / 0.22),
    0 24px 48px -20px rgb(0 0 0 / 0.7);
}
.lcb-plain {
  backdrop-filter: none;
}
.lcb-line {
  min-height: 1.3em;
  font-size: min(28px, 8.1cqw);
  font-weight: 500;
  line-height: 1.3;
  letter-spacing: 0.01em;
}
/* Before it is cut the text is only a pencil mark */
.lcb-char {
  --lcb-etch: rgb(24 32 60 / 0.78);
  --lcb-edge: 0 1px 0 rgb(255 255 255 / 0.9), 0 -0.5px 0 rgb(10 16 40 / 0.35);
  display: inline-block;
  color: color-mix(in oklab, var(--ui-text) 24%, transparent);
}
.dark .lcb-char {
  --lcb-etch: rgb(255 255 255 / 0.9);
  --lcb-edge: 0 1px 0 rgb(255 255 255 / 0.25), 0 -1px 1px rgb(0 0 0 / 0.65);
}
.lcb-cut {
  color: var(--lcb-etch);
  text-shadow: var(--lcb-edge);
  animation: lcb-cool 1.5s cubic-bezier(0.3, 0.2, 0.4, 1);
}
/* Fresh from the laser a character still glows, then it cools to frosted glass */
@keyframes lcb-cool {
  from {
    color: color-mix(in oklab, var(--lcb-light) 45%, #fff);
    text-shadow: 0 0 3px var(--lcb-light), 0 0 14px var(--lcb-light);
  }
  35% {
    color: var(--lcb-light);
    text-shadow: 0 0 2px color-mix(in oklab, var(--lcb-light) 60%, transparent), 0 0 12px color-mix(in oklab, var(--lcb-light) 60%, transparent);
  }
}
@media (prefers-reduced-motion: reduce) {
  .lcb-cut {
    animation: none;
  }
}
</style>
