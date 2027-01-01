<script setup lang="ts">
import { computed, onBeforeUnmount, onBeforeUpdate, onMounted, ref, useTemplateRef, watch } from 'vue'

/** Text that rolls in place when it changes: only the digits or words that differ move */
const props = defineProps<{
  text: string
  /** 1 comes from below, -1 from above; by default a larger number comes from below */
  direction?: number
  /** Rolls the text as one piece */
  whole?: boolean
  /** Glides the box to the width of the new text */
  glide?: boolean
  /** Colour class of the letters; another tone rolls them too */
  tone?: string
}>()

const amountIn = (text: string) => Number(text.replace(/,/g, '').replace(/\u2212/g, '-').match(/-?\d+(?:\.\d+)?/)?.[0] ?? Number.NaN)
const isNumber = computed(() => !props.whole && !/\p{L}/u.test(props.text))
/** Digits are keyed by their place from the right, words by everything up to them */
const pieces = computed(() => {
  const { text } = props
  if (!text) return []
  if (props.whole) return [{ slot: 'all', key: text, text }]
  if (isNumber.value) return [...text].map((c, i, all) => ({ slot: `n${all.length - i}`, key: c, text: c }))
  const words = text.match(/\S+\s*/g) ?? [text]
  return words.map((word, i) => ({ slot: `w${i}`, key: words.slice(0, i + 1).join(''), text: word }))
})

const way = ref(1)
watch(() => props.text, (now, before) => {
  way.value = props.direction ?? (amountIn(now) < amountIn(before) ? -1 : 1)
})

/* A slot that disappears leaves the flow where it stood */
const track = useTemplateRef<{ $el: HTMLElement }>('track')
const places = new Map<string, { left: number, right: number }>()
onBeforeUpdate(() => {
  const el = track.value?.$el
  if (!el) return
  places.clear()
  for (const slot of el.children as HTMLCollectionOf<HTMLElement>) {
    if (slot.style.position !== 'absolute') places.set(slot.dataset.slot!, { left: slot.offsetLeft, right: el.offsetWidth - slot.offsetLeft - slot.offsetWidth })
  }
})
function lift(el: Element) {
  const slot = el as HTMLElement
  const place = places.get(slot.dataset.slot!)
  slot.style.position = 'absolute'
  if (isNumber.value) slot.style.right = `${place?.right ?? 0}px`
  else slot.style.left = `${place?.left ?? 0}px`
}

const sizer = useTemplateRef<HTMLElement>('sizer')
const width = ref<number>()
const gliding = ref(false)
let sizes: ResizeObserver | undefined
onMounted(() => {
  if (!sizer.value) return
  let measured: string | undefined
  // Only new text glides; a font that loads does not
  sizes = new ResizeObserver(([entry]) => {
    if (!entry) return
    gliding.value = measured !== undefined && measured !== props.text
    width.value = entry.borderBoxSize[0]?.inlineSize
    measured = props.text
  })
  sizes.observe(sizer.value)
})
onBeforeUnmount(() => sizes?.disconnect())
</script>

<template>
  <span
    class="arc-spk-roll relative inline-flex max-w-full align-top whitespace-pre"
    :class="isNumber && 'justify-end'"
    :data-glide="gliding || undefined"
    :style="{ 'width': width === undefined ? undefined : `${width}px`, '--way': way }"
  >
    <span v-if="glide" ref="sizer" class="invisible absolute top-0 left-0" aria-hidden="true">{{ text }}</span>
    <TransitionGroup ref="track" tag="span" name="arc-spk-roll" class="relative inline-block" :class="whole && 'max-w-full truncate'" @before-leave="lift">
      <span v-for="p in pieces" :key="p.slot" :data-slot="p.slot" class="relative inline-block" :class="whole && 'max-w-full truncate align-top'">
        <Transition name="arc-spk-roll">
          <span :key="`${tone}${p.key}`" class="arc-spk-glyph inline-block" :class="[tone, whole && 'max-w-full truncate align-top']">{{ p.text }}</span>
        </Transition>
      </span>
    </TransitionGroup>
  </span>
</template>

<style>
.arc-spk-roll { overflow-x: clip; }
.arc-spk-roll[data-glide] { transition: width 0.24s var(--arc-ease-spring); }
.arc-spk-roll-enter-active { transition: opacity 0.18s var(--arc-ease-enter), transform 0.18s var(--arc-ease-enter), filter 0.18s var(--arc-ease-enter); }
.arc-spk-roll-leave-active { transition: opacity 0.14s var(--arc-ease-standard), transform 0.14s var(--arc-ease-standard), filter 0.14s var(--arc-ease-standard); }
.arc-spk-glyph.arc-spk-roll-leave-active { position: absolute; top: 0; left: 0; }
.justify-end > * > * > .arc-spk-glyph.arc-spk-roll-leave-active { right: 0; left: auto; }
.arc-spk-roll-enter-from { opacity: 0; transform: translateY(calc(0.3em * var(--way))); filter: blur(4px); }
.arc-spk-roll-leave-to { opacity: 0; transform: translateY(calc(-0.3em * var(--way))); filter: blur(2px); }
@media (prefers-reduced-motion: reduce) {
  .arc-spk-roll[data-glide], .arc-spk-roll-enter-active, .arc-spk-roll-leave-active { transition: none; }
}
</style>
