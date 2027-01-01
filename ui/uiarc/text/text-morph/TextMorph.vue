<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'

const props = withDefaults(defineProps<{
  /** The current label, one short line. Change it to morph */
  text: string
  as?: 'span' | 'div' | 'p' | 'strong' | 'h1' | 'h2' | 'h3'
}>(), { as: 'span' })

const frame = useTemplateRef<HTMLElement>('frame')
const track = useTemplateRef<{ $el: HTMLElement }>('track')

/** Letters match by character and occurrence: the second "i" of one label is the second "i" of the next */
function keysOf(text: string) {
  const seen = new Map<string, number>()
  return Array.from(text, (char) => {
    const count = seen.get(char) ?? 0
    seen.set(char, count + 1)
    return { char: char === ' ' ? '\u00A0' : char, key: `${char}-${count}` }
  })
}

const before = ref(props.text)
/** New letters come in one after the other, in reading order */
const glyphs = computed(() => {
  const kept = new Set(keysOf(before.value).map(g => g.key))
  let order = 0
  return keysOf(props.text).map(g => ({ ...g, delay: `${kept.has(g.key) ? 0 : Math.min(order++, 8) * 14}ms` }))
})

const GLIDE = 360
const width = (el: HTMLElement) => parseFloat(getComputedStyle(el).width)
const leaving = (el: Element) => el.classList.contains('arc-tmo-leave-active')
let running: Animation[] = []

watch(() => props.text, async (_, old) => {
  before.value = old
  const box = frame.value
  const row = track.value?.$el
  if (!box || !row) return
  const wide = width(box)
  const spots = new Map([...row.children].filter(el => !leaving(el)).map(el => [el as HTMLElement, el.getBoundingClientRect().left]))
  await nextTick()
  running.forEach(a => a.cancel())
  running = []
  if (!box.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return

  // One curve for the edge and the letters, so that they move together
  const curve = getComputedStyle(box).getPropertyValue('--arc-ease-spring').trim()
  const timing = { duration: GLIDE, easing: CSS.supports('transition-timing-function', curve) ? curve : 'cubic-bezier(0.22, 1, 0.36, 1)' }
  running.push(box.animate([{ width: `${wide}px` }, { width: `${width(row)}px` }], timing))

  const start = row.getBoundingClientRect()
  const scale = start.width / width(row) || 1
  const moves = [...spots].map(([el, left]) => leaving(el)
    ? { el, left: (left - start.left) / scale }
    : { el, by: (left - el.getBoundingClientRect().left) / scale })
  for (const { el, left, by } of moves) {
    if (left !== undefined) el.style.left = `${left}px`
    else if (Math.abs(by!) > 0.1) running.push(el.animate([{ transform: `translateX(${by}px)` }, { transform: 'none' }], timing))
  }
})
</script>

<template>
  <component :is="as">
    <span class="sr-only select-none">{{ text }}</span>
    <span ref="frame" class="arc-tmo" aria-hidden="true">
      <TransitionGroup ref="track" tag="span" name="arc-tmo" class="arc-tmo-track">
        <span v-for="g in glyphs" :key="g.key" class="arc-tmo-glyph" :style="{ '--arc-tmo-delay': g.delay }">{{ g.char }}</span>
      </TransitionGroup>
    </span>
  </component>
</template>

<style>
/* The soft right edge lies in the padding, so text at rest is never dimmed; equal negative margins keep the layout as it is */
.arc-tmo { position: relative; display: inline-block; box-sizing: content-box; padding: 0.5em 0.5em 0.5em 0.2em; margin: -0.5em -0.5em -0.5em -0.2em; text-align: start; white-space: nowrap; mask-image: linear-gradient(90deg, #000 calc(100% - 0.5em), transparent); }
.arc-tmo-track { position: relative; display: inline-block; width: max-content; }
.arc-tmo-glyph { display: inline-block; white-space: pre; }
.arc-tmo-enter-active { transition: opacity 0.18s var(--arc-ease-enter) var(--arc-tmo-delay), translate 0.18s var(--arc-ease-enter) var(--arc-tmo-delay), filter 0.18s var(--arc-ease-enter) var(--arc-tmo-delay); }
.arc-tmo-leave-active { position: absolute; top: 0; transition: opacity 0.12s var(--arc-ease-standard), translate 0.12s var(--arc-ease-standard), filter 0.12s var(--arc-ease-standard); }
.arc-tmo-enter-from { opacity: 0; translate: 0 0.08em; filter: blur(3px); }
.arc-tmo-leave-to { opacity: 0; translate: 0 -0.06em; filter: blur(3px); }
@media (prefers-reduced-motion: reduce) {
  .arc-tmo-enter-active { transition: none; }
  .arc-tmo-leave-active { display: none; }
}
</style>
