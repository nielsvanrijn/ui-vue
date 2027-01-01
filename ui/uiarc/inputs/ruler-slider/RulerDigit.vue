<script setup lang="ts">
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

/** One digit on a wheel of ten that turns the way the number moved */
const props = defineProps<{
  digit: number
  /** 1 turns up, -1 turns down */
  direction: number
  reduced: boolean
}>()

const STIFFNESS = stiffnessFor(0.3)
const root = useTemplateRef<HTMLElement>('root')
const faces = useTemplateRef<HTMLElement[]>('faces')
const active = ref(false)
/** Place on the wheel, counting on past nine */
let at = props.digit
let goal = at
let speed = 0

// Only two digits show at a time: the one leaving the window and the one coming in
function paint() {
  const base = Math.floor(at)
  faces.value?.forEach((el, i) => {
    const off = base + i - at
    el.textContent = String((((base + i) % 10) + 10) % 10)
    el.style.transform = `translateY(${off.toFixed(4)}em)`
    el.style.opacity = (1 - off * off).toFixed(4)
  })
}
onMounted(paint)

watch(() => props.digit, (to, from) => {
  goal += props.direction < 0 ? -((from - to + 10) % 10) : (to - from + 10) % 10
  if (!props.reduced) return void (active.value = true)
  at = goal
  speed = 0
  paint()
})

useTicker(root, (ms) => {
  [at, speed] = pull(at, speed, goal, STIFFNESS, Math.min(ms, 64))
  if (Math.abs(goal - at) < 0.002 && Math.abs(speed) < 0.02) {
    at = goal
    speed = 0
    active.value = false
  }
  paint()
}, { active })
</script>

<template>
  <!-- The unseen digit holds the width and the baseline -->
  <span ref="root"><span class="opacity-0">{{ digit }}</span><span v-for="n in 2" :key="n" ref="faces" class="absolute inset-0 text-center" :class="n === 2 && 'opacity-0'">{{ n === 1 ? digit : '' }}</span></span>
</template>
