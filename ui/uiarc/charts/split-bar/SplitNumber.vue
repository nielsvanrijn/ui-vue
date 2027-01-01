<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

/** A formatted number whose digits roll to the next one, each on its own wheel. Decoration: the text is elsewhere */
const props = defineProps<{ value: number, text: string }>()

const isDigit = (c: string) => c >= '0' && c <= '9'
/** Digits are keyed by their place from the right, so a column stays itself when the number grows */
const parts = computed(() => {
  const chars = [...props.text]
  let place = chars.filter(isDigit).length
  let run = 0
  return chars.map((char) => {
    if (!isDigit(char)) return { key: `s${place}-${run++}`, char, digit: false }
    run = 0
    return { key: `d${--place}`, char, digit: true }
  })
})

const STIFFNESS = stiffnessFor(0.3)
const root = useTemplateRef<HTMLElement>('root')
const active = ref(false)
/** Place of each wheel, counting on past nine */
const wheels = new Map<string, { at: number, goal: number, speed: number, digit: number, first: string }>()
const read = () => {
  for (const p of parts.value) {
    if (p.digit && !wheels.has(p.key)) wheels.set(p.key, { at: +p.char, goal: +p.char, speed: 0, digit: +p.char, first: p.char })
  }
}
read()

// Only two digits show at a time: the one leaving the window and the one coming in
function paint() {
  root.value?.querySelectorAll<HTMLElement>('[data-wheel]').forEach((el) => {
    const w = wheels.get(el.dataset.wheel!)
    if (!w) return
    const base = Math.floor(w.at)
    for (const n of [0, 1]) {
      const face = el.children[n + 1] as HTMLElement
      const off = base + n - w.at
      face.textContent = String((((base + n) % 10) + 10) % 10)
      face.style.transform = `translateY(${off.toFixed(4)}em)`
      face.style.opacity = (1 - off * off).toFixed(4)
    }
  })
}

let still: MediaQueryList | undefined
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)')
  paint()
})
watch(() => [props.value, props.text] as const, ([value], [before]) => {
  const keys = new Set(parts.value.map(p => p.key))
  for (const key of wheels.keys()) if (!keys.has(key)) wheels.delete(key)
  read()
  for (const p of parts.value) {
    const w = wheels.get(p.key)
    if (!w) continue
    const to = +p.char
    w.goal += value < before ? -((w.digit - to + 10) % 10) : (to - w.digit + 10) % 10
    w.digit = to
    if (still?.matches) {
      w.at = w.goal
      w.speed = 0
    }
  }
  active.value = !still?.matches
  void nextTick(paint)
})

useTicker(root, (ms) => {
  let moving = false
  for (const w of wheels.values()) {
    if (w.at === w.goal) continue
    [w.at, w.speed] = pull(w.at, w.speed, w.goal, STIFFNESS, Math.min(ms, 64))
    if (Math.abs(w.goal - w.at) < 0.002 && Math.abs(w.speed) < 0.02) {
      w.at = w.goal
      w.speed = 0
    }
    else moving = true
  }
  paint()
  if (!moving) active.value = false
}, { active })

/* A column that joins or leaves opens and closes its own width */
function enter(el: Element) {
  const { style, offsetWidth } = el as HTMLElement
  style.width = '0px'
  void (el as HTMLElement).offsetWidth
  style.width = `${offsetWidth}px`
}
function leave(el: Element) {
  const { style } = el as HTMLElement
  style.width = `${(el as HTMLElement).offsetWidth}px`
  void (el as HTMLElement).offsetWidth
  style.width = '0px'
}
const free = (el: Element) => ((el as HTMLElement).style.width = '')
</script>

<template>
  <span ref="root" class="inline-flex items-start whitespace-pre tabular-nums">
    <TransitionGroup name="arc-spl-column" @enter="enter" @after-enter="free" @enter-cancelled="free" @leave="leave">
      <span v-for="p in parts" :key="p.key" :class="p.digit ? 'arc-spl-wheel' : 'inline-block overflow-x-clip'" :data-wheel="p.digit ? p.key : undefined">
        <!-- The unseen digit holds the width and the baseline -->
        <template v-if="p.digit"><span class="opacity-0">{{ p.char }}</span><span class="arc-spl-face">{{ wheels.get(p.key)?.first }}</span><span class="arc-spl-face" /></template>
        <template v-else>{{ p.char }}</template>
      </span>
    </TransitionGroup>
  </span>
</template>

<style>
.arc-spl-wheel {
  --arc-spl-feather: 0.16em;
  position: relative;
  display: inline-block;
  overflow: hidden;
  margin-block: calc(var(--arc-spl-feather) * -1);
  padding-block: var(--arc-spl-feather);
  mask-image: linear-gradient(to bottom, transparent, #000 calc(var(--arc-spl-feather) * 1.5), #000 calc(100% - var(--arc-spl-feather) * 1.5), transparent);
}
.arc-spl-face { position: absolute; inset: var(--arc-spl-feather) 0; text-align: center; }
.arc-spl-column-enter-active, .arc-spl-column-leave-active { transition: width 0.367s var(--arc-ease-spring), opacity 0.367s var(--arc-ease-spring); }
.arc-spl-column-enter-from, .arc-spl-column-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .arc-spl-column-enter-active, .arc-spl-column-leave-active { transition: none; }
}
</style>
