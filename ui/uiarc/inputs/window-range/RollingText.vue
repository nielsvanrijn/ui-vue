<script lang="ts">
/** Numbers keep their place counted from the right, words from the left */
function split(text: string) {
  const parts = text.match(/\d|\D+/g) ?? []
  let digits = parts.filter(p => /\d/.test(p)).length
  let words = 0
  return parts.map(p => /\d/.test(p) ? { id: `d${--digits}`, text: p } : { id: `w${words++}`, text: p })
}
const wheel = (at: number) => String(((at % 10) + 10) % 10)
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

const props = defineProps<{
  text: string
  /** Decides the direction: up when it grows */
  value: number
  /** Changes at once, such as under a finger */
  jump?: boolean
}>()

/** A turning column. `face` gives the text at a whole position */
interface Column { at: number, speed: number, goal: number, face: (at: number) => string }

const ROLL = stiffnessFor(0.24)
const root = useTemplateRef<HTMLElement>('root')
const parts = computed(() => split(props.text))
const columns = new Map<string, Column>()
const turning = ref(false)

function paint() {
  for (const el of root.value?.children ?? []) {
    const c = columns.get((el as HTMLElement).dataset.id!)
    const [rest, ...faces] = el.children as unknown as HTMLElement[]
    el.toggleAttribute('data-turning', !!c)
    rest!.style.opacity = c ? '0' : ''
    const from = c ? Math.floor(c.at) : 0
    faces.forEach((face, i) => {
      const off = c ? from + i - c.at : 1
      face.style.opacity = c ? String(1 - off * off) : '0'
      face.style.transform = `translateY(${off}em)`
      const text = c ? c.face(from + i) : ''
      if (face.textContent !== text) face.textContent = text
    })
  }
}

watch(() => props.text, (_, before) => {
  const still = props.jump || matchMedia('(prefers-reduced-motion: reduce)').matches
  const old = new Map(split(before).map(p => [p.id, p.text]))
  const way = Math.sign(props.value - shown) || 1
  shown = props.value
  if (still) columns.clear()
  else for (const p of parts.value) {
    const from = old.get(p.id)
    if (from === undefined || from === p.text) continue
    const c = columns.get(p.id)
    if (/\d/.test(p.text)) {
      const now = c ? Math.round(c.goal) : Number(from)
      const by = (((Number(p.text) - now) * way) % 10 + 10) % 10
      columns.set(p.id, { at: c?.at ?? now, speed: c?.speed ?? 0, goal: now + by * way, face: wheel })
    }
    else columns.set(p.id, { at: 0, speed: 0, goal: way, face: at => at === way ? p.text : at ? '' : from })
  }
  for (const id of columns.keys()) if (!parts.value.some(p => p.id === id)) columns.delete(id)
  turning.value = columns.size > 0
  paint()
}, { flush: 'post' })
let shown = props.value

useTicker(root, (ms) => {
  for (const [id, c] of columns) {
    [c.at, c.speed] = pull(c.at, c.speed, c.goal, ROLL, Math.min(ms, 64))
    if (Math.abs(c.goal - c.at) < 0.004 && Math.abs(c.speed) < 0.05) columns.delete(id)
  }
  paint()
  if (!columns.size) turning.value = false
}, { active: turning, fps: 120 })
</script>

<template>
  <span ref="root" class="inline-flex whitespace-pre tabular-nums">
    <span v-for="p in parts" :key="p.id" :data-id="p.id" class="arc-wr-reel relative"><span>{{ p.text }}</span><span class="absolute top-0 left-0 opacity-0" /><span class="absolute top-0 left-0 opacity-0" /></span>
  </span>
</template>

<style>
.arc-wr-reel[data-turning] { mask-image: linear-gradient(transparent, #000 12%, #000 88%, transparent); }
</style>
