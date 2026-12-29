<script setup lang="ts">
import { onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'
import type { NoteInk } from './data'
import { calm } from './veil'

const props = defineProps<{ inks: NoteInk[], published?: boolean }>()
const ink = defineModel<string>('ink', { required: true })
/** The dried cover as an image, kept with the document */
const print = defineModel<string>('print')

const id = useId()
const effect = useTemplateRef<InstanceType<typeof InkSmoke>>('effect')
const paper = useTemplateRef<HTMLElement>('paper')

/** wet: the ink still moves; dry: a copy of it has taken its place; still: a cover that was never poured here */
const cover = ref<'blank' | 'wet' | 'dry' | 'still'>(props.published ? print.value ? 'dry' : 'still' : 'blank')

interface Drop { x: number, y: number, at: number }
const drops = ref<Drop[]>([])
const FALL = 300
const DRY = 2050
/** Until the moving ink has faded out over its copy, as in the style below */
const FADE = 900

let timers: ReturnType<typeof setTimeout>[] = []
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))
let round = 0
function halt() {
  round++
  timers.forEach(clearTimeout)
  timers = []
  drops.value = []
}
onBeforeUnmount(halt)

const between = (a: number, b: number) => a + Math.random() * (b - a)

function pour() {
  halt()
  print.value = undefined
  if (calm()) {
    cover.value = 'still'
    return
  }
  cover.value = 'wet'
  effect.value?.warm()
  const flip = Math.random() < 0.5
  drops.value = [
    { x: between(0.44, 0.52), y: between(0.4, 0.55), at: 0 },
    { x: between(0.2, 0.26), y: between(0.4, 0.62), at: 260 },
    { x: between(0.72, 0.78), y: between(0.36, 0.6), at: 480 },
    { x: between(0.33, 0.38), y: between(0.3, 0.44), at: 690 },
    { x: between(0.6, 0.65), y: between(0.6, 0.74), at: 860 },
    { x: between(0.08, 0.12), y: between(0.4, 0.6), at: 1010 },
    { x: between(0.88, 0.92), y: between(0.4, 0.6), at: 1130 },
  ].map(d => flip ? { ...d, x: 1 - d.x } : d)
  for (const d of drops.value) {
    later(() => {
      const r = paper.value?.getBoundingClientRect()
      if (r) effect.value?.trigger({ x: r.left + d.x * r.width, y: r.top + d.y * r.height }, { preset: 'drop', intensity: between(1.4, 2) })
    }, d.at + FALL)
  }
  later(dry, DRY)
}

/** Keeps the ink as it lies at this moment; the moving canvas fades out over its own copy */
function dry() {
  const wet = paper.value?.parentElement?.querySelector<HTMLCanvasElement>(':scope > canvas')
  const area = paper.value?.getBoundingClientRect()
  const from = wet?.getBoundingClientRect()
  drops.value = []
  if (!wet?.width || !area || !from) {
    cover.value = 'still'
    return
  }
  const k = wet.width / from.width
  const to = document.createElement('canvas')
  to.width = Math.round(area.width * k)
  to.height = Math.round(area.height * k)
  to.getContext('2d')?.drawImage(wet, (from.left - area.left) * k, (from.top - area.top) * k)
  // Encoding a picture this size at once would hold up the page
  const mine = round
  to.toBlob((blob) => {
    if (!blob) return
    const reader = new FileReader()
    reader.onload = () => {
      if (mine !== round) return
      print.value = reader.result as string
      cover.value = 'dry'
      later(() => effect.value?.stop(), FADE + 100)
    }
    reader.readAsDataURL(blob)
  }, 'image/png')
}

// Out of sight the ink is gone at once, so the cover dries as it lies
const onScreen = useOnScreen(paper)
watch(onScreen, (on) => {
  if (on || cover.value !== 'wet') return
  halt()
  dry()
})

watch(() => props.published, (on) => {
  if (on) return
  halt()
  cover.value = 'blank'
})

defineExpose({ pour })
</script>

<template>
  <div class="nec relative h-38 overflow-hidden rounded-2xl" :data-cover="cover">
    <img v-if="print" :src="print" alt="" class="nec-print absolute inset-0 size-full object-cover">
    <svg class="nec-still absolute inset-0 size-full" viewBox="0 0 720 152" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <filter :id="`${id}-marble`" x="-10%" y="-40%" width="120%" height="180%">
        <feTurbulence type="fractalNoise" baseFrequency="0.011 0.014" numOctaves="3" seed="8" />
        <feDisplacementMap in="SourceGraphic" scale="190" xChannelSelector="R" yChannelSelector="G" />
        <feGaussianBlur stdDeviation="1.1" />
      </filter>
      <g :filter="`url(#${id}-marble)`" fill="none" stroke="currentColor">
        <g v-for="(c, i) in [[70, 60], [215, 105], [365, 55], [520, 100], [665, 60]]" :key="i">
          <circle v-for="n in 7" :key="n" :cx="c[0]" :cy="c[1]" :r="n * 13" :stroke-width="n % 3 ? 3.5 : 9" :opacity="n % 3 ? 0.4 : 0.85 - n * 0.05" />
        </g>
      </g>
    </svg>
    <InkSmoke ref="effect" color="var(--ned-wet)" :spread="28" class="nec-wet pointer-events-none absolute! inset-0 flex!">
      <div ref="paper" class="size-full" />
    </InkSmoke>
    <i
      v-for="d in drops"
      :key="d.at"
      class="nec-drop"
      :style="{ 'left': `${d.x * 100}%`, 'top': `${d.y * 100}%`, 'animation-delay': `${d.at}ms`, 'animation-duration': `${FALL}ms` }"
      aria-hidden="true"
    />

    <fieldset class="nec-inks absolute inset-0 flex flex-col items-center justify-center gap-2" :disabled="published" :inert="published || undefined">
      <legend class="sr-only">
        Cover ink
      </legend>
      <span class="flex items-center gap-1">
        <label v-for="i in inks" :key="i.name" class="nec-pot relative grid size-10 cursor-pointer place-items-center" :title="i.name" :style="{ '--nec-pot': i.color }">
          <input v-model="ink" type="radio" class="sr-only" :name="`${id}-ink`" :value="i.name" :aria-label="i.name">
          <span />
        </label>
      </span>
      <span class="text-xs/4 text-muted" aria-hidden="true">{{ ink }}, for the cover when you publish</span>
    </fieldset>
  </div>
</template>

<style>
.nec {
  background: var(--ui-bg-elevated);
  transition: background-color 1.4s 0.4s;
}

.nec:not([data-cover='blank']) {
  background: color-mix(in oklab, var(--ned-ink) 12%, var(--ui-bg-elevated));
}

.nec-print,
.nec-still {
  opacity: 0;
}

.nec-still {
  color: var(--ned-wet);
  transition: opacity 0.4s;
}

.nec-wet {
  z-index: 1;
}

[data-cover='dry'] > .nec-print,
[data-cover='still'] > .nec-still {
  opacity: 1;
}

[data-cover='dry'] > .nec-wet {
  opacity: 0;
  transition: opacity 0.9s ease-out;
}

.nec-drop {
  position: absolute;
  z-index: 2;
  width: 10px;
  height: 10px;
  margin: -5px;
  border-radius: 0 50% 50% 50%;
  background: var(--ned-wet);
  opacity: 0;
  animation: nec-fall both cubic-bezier(0.5, 0, 0.9, 0.6);
}

@keyframes nec-fall {
  from { opacity: 1; transform: translateY(-130px) rotate(45deg) scale(0.9); }
  99% { opacity: 1; }
  to { opacity: 0; transform: rotate(45deg); }
}

.nec-inks {
  transition: opacity 0.25s;
}

.nec:not([data-cover='blank']) .nec-inks {
  opacity: 0;
}

.nec-pot span {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: radial-gradient(circle at 34% 28%, color-mix(in oklab, var(--nec-pot), #fff 40%), var(--nec-pot) 48%, color-mix(in oklab, var(--nec-pot), #000 20%));
  transition: scale 0.2s, box-shadow 0.2s;
}

.nec-pot:hover span {
  scale: 1.1;
}

.nec-pot :checked + span {
  box-shadow: 0 0 0 2.5px var(--ui-bg-elevated), 0 0 0 4.5px color-mix(in oklab, var(--nec-pot), var(--ui-text-highlighted) 12%);
}

.nec-pot :focus-visible + span {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 7px;
}

@media (prefers-reduced-motion: reduce) {
  .nec,
  .nec-inks,
  .nec-pot span {
    transition: none;
  }
}
</style>
