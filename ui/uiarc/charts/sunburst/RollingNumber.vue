<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

/** A formatted number whose digits roll like a counter, up for a higher value and down for a lower one */
const props = defineProps<{ value: number, text: string }>()

const STIFFNESS = stiffnessFor(0.24)
const el = useTemplateRef<HTMLElement>('el')
const line = useTemplateRef<HTMLElement>('line')
/** Keyed from the right, so that the same place keeps its wheel when the number gets longer */
const places = computed(() => [...props.text].map((char, i, all) => ({ char, key: all.length - i, digit: /\d/.test(char) })))

interface Wheel { at: number, speed: number, to: number }
const wheels = new Map<number, Wheel>()
const rolling = ref(false)
let still = false

function paint() {
  places.value.forEach(({ key, digit }, i) => {
    const wheel = wheels.get(key)
    if (!digit || !wheel) return
    const low = Math.floor(wheel.at)
    const faces = line.value?.children[i]?.children
    ;[low, low + 1].forEach((n, k) => {
      const face = faces?.[k + 1] as HTMLElement | undefined
      if (!face) return
      const off = n - wheel.at
      face.textContent = String(((n % 10) + 10) % 10)
      face.style.transform = `translateY(${off.toFixed(3)}em)`
      face.style.opacity = String(Math.max(0, 1 - off * off).toFixed(3))
    })
  })
}
function rest() {
  rolling.value = false
  if (el.value) el.value.style.width = ''
}
useTicker(el, (ms) => {
  let moving = false
  for (const w of wheels.values()) {
    ;[w.at, w.speed] = pull(w.at, w.speed, w.to, STIFFNESS, Math.min(ms, 64))
    if (Math.abs(w.to - w.at) < 0.004 && Math.abs(w.speed) < 0.1) {
      w.at = w.to
      w.speed = 0
    }
    else moving = true
  }
  paint()
  if (!moving) rest()
}, { active: rolling })

onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
})
watch(() => [props.value, props.text] as const, async ([value], [before]) => {
  if (still || !el.value || !line.value) return
  const up = value >= before
  const old = new Map(wheels)
  wheels.clear()
  for (const { key, char, digit } of places.value) {
    if (!digit) continue
    const goal = Number(char)
    const w = old.get(key) ?? { at: shown.get(key) ?? goal, speed: 0, to: shown.get(key) ?? goal }
    const turn = (((goal - w.to) % 10) + 10) % 10
    w.to += up ? turn : turn && turn - 10
    wheels.set(key, w)
  }
  remember()
  el.value.style.width = `${el.value.offsetWidth}px`
  rolling.value = true
  await nextTick()
  if (!el.value || !line.value) return
  paint()
  void el.value.offsetWidth
  el.value.style.width = `${line.value.offsetWidth}px`
})
/** The digits before a change, where a wheel starts */
const shown = new Map<number, number>()
function remember() {
  shown.clear()
  for (const { key, char, digit } of places.value) if (digit) shown.set(key, Number(char))
}
remember()
</script>

<template>
  <span ref="el" class="arc-sb-roll" :data-rolling="rolling || undefined">
    <span class="sr-only">{{ text }}</span>
    <span ref="line" class="arc-sb-line" aria-hidden="true">
      <span v-for="p in places" :key="p.key" class="arc-sb-place">
        <span :class="p.digit && 'arc-sb-flat'">{{ p.char }}</span>
        <template v-if="p.digit"><span class="arc-sb-face" /><span class="arc-sb-face" /></template>
      </span>
    </span>
  </span>
</template>

<style>
.arc-sb-roll { position: relative; display: inline-flex; justify-content: center; white-space: pre; font-variant-numeric: tabular-nums; }
.arc-sb-roll[data-rolling] { transition: width 0.24s var(--arc-ease-spring); }
.arc-sb-line { display: flex; flex: none; }
.arc-sb-place { position: relative; display: block; }
.arc-sb-face { position: absolute; inset: 0; display: none; text-align: center; }
[data-rolling] .arc-sb-face { display: block; }
[data-rolling] .arc-sb-flat { opacity: 0; }
</style>
