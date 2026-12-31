<script setup lang="ts">
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

/** A number that counts to each new value, written straight to the DOM. Whole goals count in whole steps */
const props = defineProps<{
  value: number
  format: (value: number) => string
}>()

const STIFFNESS = stiffnessFor(0.16)
const el = useTemplateRef<HTMLElement>('el')
const first = props.format(props.value)
const active = ref(false)
let still = false
let now = props.value
let speed = 0
let near = 0

const write = () => {
  if (el.value) el.value.textContent = props.format(Number.isInteger(props.value) ? Math.round(now) : now)
}
onMounted(() => (still = matchMedia('(prefers-reduced-motion: reduce)').matches))
watch(() => props.value, (to) => {
  near = Math.max(Math.abs(to - now) * 0.001, 1e-6)
  if (still) now = to
  else active.value = true
  write()
})
watch(() => props.format, write)

useTicker(el, (ms) => {
  [now, speed] = pull(now, speed, props.value, STIFFNESS, Math.min(ms, 64))
  if (Math.abs(props.value - now) < near && Math.abs(speed) < near * 20) {
    now = props.value
    speed = 0
    active.value = false
  }
  write()
}, { active })
</script>

<template>
  <span ref="el">{{ first }}</span>
</template>
