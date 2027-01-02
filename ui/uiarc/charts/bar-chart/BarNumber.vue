<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

/** A formatted number whose digits roll, up for a higher value; its width glides along. Decoration: the text is elsewhere */
const props = defineProps<{ value: number, text: string }>()

const STIFFNESS = stiffnessFor(0.3)
const root = useTemplateRef<HTMLElement>('root')
const line = useTemplateRef<HTMLElement>('line')
/** Keyed from the right, so a place keeps its wheel when the number gets longer */
const places = computed(() => [...props.text].map((char, i, all) => ({ char, key: all.length - i, digit: /\d/.test(char) })))

interface Wheel { at: number, speed: number, to: number }
const wheels = new Map<number, Wheel>()
const rolling = ref(false)
const width = ref<number>()
const gliding = ref(false)
let way = 1

function turn() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const keys = new Set<number>()
  for (const { key, char, digit } of places.value) {
    if (!digit) continue
    keys.add(key)
    const goal = Number(char)
    const wheel = wheels.get(key)
    if (!wheel || still) {
      wheels.set(key, { at: goal, speed: 0, to: goal })
      continue
    }
    const on = (((goal - wheel.to) % 10) + 10) % 10
    wheel.to += way > 0 ? on : on && on - 10
  }
  for (const key of wheels.keys()) if (!keys.has(key)) wheels.delete(key)
  rolling.value = [...wheels.values()].some(w => w.at !== w.to)
  paint()
}

// Two faces are enough: the digit that leaves and the one that comes in
function paint() {
  places.value.forEach(({ key, digit }, i) => {
    const wheel = wheels.get(key)
    if (!digit || !wheel) return
    const low = Math.floor(wheel.at)
    const faces = line.value?.children[i]?.children
    for (const k of [0, 1]) {
      const face = faces?.[k + 1] as HTMLElement | undefined
      if (!face) continue
      const off = low + k - wheel.at
      face.textContent = String((((low + k) % 10) + 10) % 10)
      face.style.transform = `translateY(${off.toFixed(3)}em)`
      face.style.opacity = (1 - off * off).toFixed(3)
    }
  })
}

useTicker(root, (ms) => {
  let moving = false
  for (const w of wheels.values()) {
    if (w.at === w.to) continue
    ;[w.at, w.speed] = pull(w.at, w.speed, w.to, STIFFNESS, Math.min(ms, 64))
    if (Math.abs(w.to - w.at) < 0.004 && Math.abs(w.speed) < 0.1) {
      w.at = w.to
      w.speed = 0
    }
    else moving = true
  }
  paint()
  rolling.value = moving
}, { active: rolling })

watch(() => props.value, (now, before) => {
  if (now !== before) way = now > before ? 1 : -1
}, { flush: 'sync' })
watch(() => props.text, turn, { flush: 'post' })

let sizes: ResizeObserver | undefined
onMounted(() => {
  turn()
  let measured: string | undefined
  // Only a new number glides; a font that loads does not
  sizes = new ResizeObserver(([entry]) => {
    if (!entry) return
    gliding.value = measured !== undefined && measured !== props.text
    width.value = entry.borderBoxSize[0]?.inlineSize
    measured = props.text
  })
  sizes.observe(line.value!)
})
onBeforeUnmount(() => sizes?.disconnect())
</script>

<template>
  <span ref="root" class="arc-bar-roll" :data-rolling="rolling || undefined" :data-glide="gliding || undefined" :style="{ width: width === undefined ? undefined : `${width}px` }">
    <span ref="line" class="relative inline-flex flex-none">
      <span v-for="p in places" :key="`${p.digit}${p.key}`" :class="p.digit && 'arc-bar-wheel'">
        <template v-if="p.digit"><span class="arc-bar-flat">{{ p.char }}</span><span class="arc-bar-face" /><span class="arc-bar-face" /></template>
        <template v-else>{{ p.char }}</template>
      </span>
    </span>
  </span>
</template>

<style>
.arc-bar-roll { position: relative; display: inline-flex; justify-content: flex-end; overflow-x: clip; white-space: pre; }
.arc-bar-roll[data-glide] { transition: width 0.24s var(--arc-ease-spring); }
.arc-bar-wheel { position: relative; display: inline-block; mask-image: linear-gradient(to bottom, transparent, #000 12%, #000 88%, transparent); }
.arc-bar-face { position: absolute; inset: 0; display: none; text-align: center; }
[data-rolling] .arc-bar-face { display: block; }
[data-rolling] .arc-bar-flat { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .arc-bar-roll[data-glide] { transition: none; }
}
</style>
