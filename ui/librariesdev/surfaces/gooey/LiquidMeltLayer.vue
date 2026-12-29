<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useInPage, useLiquid } from './hooks'
import { readGeometry, type CardGeometry } from './imageMelt'
import LiquidMeltPair from './LiquidMeltPair.vue'

const { group, imageMelt } = useLiquid()
const pair = computed(() => imageMelt.entries.value.length > 1 ? imageMelt.entries.value.slice(0, 2) : null)
const scene = shallowRef<{ a: CardGeometry, b: CardGeometry, width: number, height: number } | null>(null)

let running = false
let frame = 0
let key = ''

const geometryKey = (g: CardGeometry) => [g.x * 2, g.y * 2, g.w, g.h, g.r].map(Math.round).join()

function tick() {
  frame = 0
  const cards = pair.value
  const el = group.value
  if (!running || !cards || !el) return
  const a = readGeometry(el, cards[0]!.el)
  const b = readGeometry(el, cards[1]!.el)
  const next = [geometryKey(a), geometryKey(b), el.offsetWidth, el.offsetHeight].join('|')
  if (next !== key) {
    key = next
    scene.value = { a, b, width: el.offsetWidth, height: el.offsetHeight }
  }
  frame = requestAnimationFrame(tick)
}

function run() {
  if (running && pair.value && !frame) frame = requestAnimationFrame(tick)
}

useInPage(() => group.value, () => {
  running = true
  run()
  return () => {
    running = false
    cancelAnimationFrame(frame)
    frame = 0
  }
})

watch(pair, (cards) => {
  if (!cards) {
    scene.value = null
    key = ''
  }
  run()
})

// Only what the layer paints is hidden, from the moment it paints it: a card on its own stays as it is
let hidden: { el: HTMLElement, opacity: string }[] = []
watch(() => scene.value ? pair.value : null, (cards) => {
  for (const { el, opacity } of hidden) el.style.opacity = opacity
  hidden = (cards ?? []).map(({ el }) => ({ el, opacity: el.style.opacity }))
  for (const { el } of hidden) el.style.opacity = '0'
}, { flush: 'post' })
</script>

<template>
  <LiquidMeltPair v-if="pair && scene" v-bind="scene" :src-a="pair[0]!.src" :src-b="pair[1]!.src" :opts="pair[0]!.opts" />
</template>
