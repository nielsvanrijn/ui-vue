<script lang="ts">
/** Letters as people see them: a family emoji or a Thai syllable with its marks stays one piece */
const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
const graphemes = (s: string) => (segmenter ? Array.from(segmenter.segment(s), x => x.segment) : Array.from(s))

type Piece = { space: string } | { word: string, i: number } | { letters: { ch: string, i: number }[] }
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

export interface TextRevealProps {
  /** The text to reveal */
  text: string
  /** Reveal word by word or letter by letter */
  by?: 'word' | 'char'
  /** Time between two pieces, in ms */
  stagger?: number
  /** Wait before the first piece, in ms */
  delay?: number
  /** Time each piece takes to arrive, in ms */
  duration?: number
  /** Element to render */
  as?: 'p' | 'h1' | 'h2' | 'h3' | 'span'
  /** Reveal only the first time; otherwise it plays again each time it enters the view */
  once?: boolean
}

const props = withDefaults(defineProps<TextRevealProps>(), {
  by: 'word',
  stagger: 40,
  delay: 0,
  duration: 700,
  as: 'p',
  once: true,
})

const root = ref<HTMLElement>()
const shown = ref(false)
let io: IntersectionObserver | undefined

onMounted(() => {
  const el = root.value
  if (!el || typeof IntersectionObserver === 'undefined') {
    shown.value = true
    return
  }
  io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        shown.value = true
        if (props.once) io?.disconnect()
      }
      else if (!props.once) {
        shown.value = false
      }
    }
  // From the first visible pixel: a paragraph taller than the screen would never reach 30%
  }, { threshold: 0 })
  io.observe(el)
})
onBeforeUnmount(() => io?.disconnect())

// Words and the whitespace between them; whitespace stays plain text so lines wrap normally
const pieces = computed<Piece[]>(() => {
  let i = 0
  return props.text.split(/(\s+)/).filter(Boolean).map((part) => {
    if (/^\s+$/.test(part)) return { space: part }
    if (props.by === 'word') return { word: part, i: i++ }
    return { letters: graphemes(part).map(ch => ({ ch, i: i++ })) }
  })
})
</script>

<template>
  <component
    :is="as"
    ref="root"
    class="trv"
    :data-shown="shown ? '' : undefined"
    :style="{ '--trv-stagger': `${stagger}ms`, '--trv-delay': `${delay}ms`, '--trv-duration': `${duration}ms` }"
  >
    <span class="trv-sr">{{ text }}</span>
    <span aria-hidden="true"><template v-for="(p, k) in pieces" :key="k"><template v-if="'space' in p">{{ p.space }}</template><span v-else-if="'word' in p" class="trv-p" :style="{ '--trv-i': p.i }">{{ p.word }}</span><span v-else class="trv-w"><span v-for="l in p.letters" :key="l.i" class="trv-p" :style="{ '--trv-i': l.i }">{{ l.ch }}</span></span></template></span>
  </component>
</template>

<style>
.trv {
  --trv-blur: 8px;
  --trv-rise: 0.35em;
  --trv-ease: cubic-bezier(0.2, 0.7, 0.2, 1);
}
.dark .trv { --trv-blur: 6px; }
.trv-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
/* Letter by letter: the letters of a word sit in one unbreakable group */
.trv-w {
  display: inline-block;
  max-width: 100%;
  white-space: nowrap;
}
/* A word longer than the line breaks inside instead of running past it */
.trv-p, .trv-w { overflow-wrap: anywhere; }
.trv-w:has(> .trv-p) { white-space: normal; }
.trv-p {
  display: inline-block;
  opacity: 0;
  filter: blur(var(--trv-blur));
  transform: translateY(var(--trv-rise));
  will-change: opacity, filter, transform;
}
.trv[data-shown] .trv-p {
  animation: trv-in var(--trv-duration) var(--trv-ease) both;
  animation-delay: calc(var(--trv-delay) + var(--trv-i) * var(--trv-stagger));
}
@keyframes trv-in {
  from { opacity: 0; filter: blur(var(--trv-blur)); transform: translateY(var(--trv-rise)); }
  to { opacity: 1; filter: blur(0); transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .trv .trv-p,
  .trv[data-shown] .trv-p {
    opacity: 1;
    filter: none;
    transform: none;
    animation: none;
  }
}
</style>
