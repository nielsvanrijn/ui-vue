<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { CardGeometry, ImageMeltOptions } from './imageMelt'

const props = defineProps<{
  a: CardGeometry
  b: CardGeometry
  srcA: string
  srcB: string
  opts: Required<ImageMeltOptions>
  width: number
  height: number
}>()

const id = `lgm-${useId().replace(/[^\w-]/g, '')}`
const to = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals

const seam = computed(() => {
  const { a, b } = props
  const ca = { x: a.x + a.w / 2, y: a.y + a.h / 2 }
  const cb = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
  const dx = cb.x - ca.x
  const dy = cb.y - ca.y
  const distance = Math.max(1e-3, Math.hypot(dx, dy))
  const gap = Math.hypot(Math.max(Math.abs(dx) - (a.w + b.w) / 2, 0), Math.max(Math.abs(dy) - (a.h + b.h) / 2, 0))
  const near = Math.max(0, Math.min(1, 1 - gap / Math.max(8, props.opts.blur * 2.6)))
  // Along the seam
  const tx = -dy / distance
  const ty = dx / distance
  const overlap = Math.max(0, (a.w + b.w) / 2 - Math.abs(dx)) * Math.abs(tx) + Math.max(0, (a.h + b.h) / 2 - Math.abs(dy)) * Math.abs(ty)
  return { x: (ca.x + cb.x) / 2, y: (ca.y + cb.y) / 2, near: near * near * (3 - 2 * near), overlap, angle: Math.round(Math.atan2(ty, tx) * 180 / Math.PI) }
})

// Eased nearness, so the melt grows in rather than popping up where the goo first bridges
const nearness = ref(seam.value.near)
let frame = 0
let last = 0
function ease(time: number) {
  const dt = Math.min(0.05, Math.max(0, time - last) / 1000)
  last = time
  const target = seam.value.near
  const next = nearness.value + (target - nearness.value) * (1 - Math.exp(-14 * dt))
  nearness.value = Math.abs(next - target) < 0.004 ? target : next
  frame = nearness.value === target ? 0 : requestAnimationFrame(ease)
}
function run() {
  if (frame || nearness.value === seam.value.near) return
  last = performance.now()
  frame = requestAnimationFrame(ease)
}
onMounted(run)
watch(() => seam.value.near, run)
onBeforeUnmount(() => cancelAnimationFrame(frame))

const look = computed(() => {
  const { a, b, opts } = props
  const n = nearness.value
  const rA = Math.hypot(a.w, a.h) / 2 * opts.reach * n
  const rB = Math.hypot(b.w, b.h) / 2 * opts.reach * n
  const half = 0.5 * seam.value.overlap * n
  const blur = to(2 + (opts.blur - 2) * n, 1)
  return {
    rA,
    rB,
    half,
    blur,
    colorBlur: to(blur * 2.5, 1),
    mix: to(opts.mix * n, 2),
    warp: to(opts.warp * n, 1),
    edge: to(0.4 + (2 + opts.blur * 0.8) * n, 1),
    contrast: `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${opts.contrast} ${to(0.5 - opts.contrast * (5 / 12), 2)}`,
    waves: (2 + opts.waviness * 1.2) / 1000,
  }
})
const turn = computed(() => `rotate(${seam.value.angle}, ${seam.value.x}, ${seam.value.y})`)

const cards = computed(() => [
  { key: 'a', box: props.a, src: props.srcA, erase: look.value.rB },
  { key: 'b', box: props.b, src: props.srcB, erase: look.value.rA },
].map(c => ({ ...c, at: `translate(${c.box.x}, ${c.box.y})`, rect: { width: c.box.w, height: c.box.h, rx: c.box.r } })))
</script>

<template>
  <svg
    aria-hidden="true"
    focusable="false"
    data-gooey-imagemelt=""
    :width="width"
    :height="height"
    :viewBox="`0 0 ${width} ${height}`"
    style="position: absolute; inset: 0; overflow: visible; pointer-events: none"
  >
    <defs>
      <!-- No x or y: the rects that use these sit in a translated group, which moves the pattern along -->
      <pattern v-for="c in cards" :id="`${id}-p${c.key}`" :key="c.key" patternUnits="userSpaceOnUse" :width="c.box.w" :height="c.box.h">
        <image :href="c.src" :width="c.box.w" :height="c.box.h" preserveAspectRatio="xMidYMid slice" />
      </pattern>
      <!-- Goo on colour: the contrast works on alpha only, and the colours come from a wider blur
           clipped into that shape, so the inner edges average away while the outline stays liquid -->
      <filter :id="`${id}-goo`" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" :stdDeviation="look.blur" result="b" />
        <feColorMatrix in="b" type="matrix" :values="look.contrast" result="goo" />
        <feGaussianBlur in="SourceGraphic" :stdDeviation="look.colorBlur" result="bc" />
        <feComposite in="bc" in2="goo" operator="in" result="mix" />
        <feTurbulence type="fractalNoise" :baseFrequency="look.waves" numOctaves="2" seed="4" result="wn" />
        <feDisplacementMap in="mix" in2="wn" :scale="look.warp" xChannelSelector="R" yChannelSelector="G" result="warped" />
        <feComposite in="warped" in2="warped" operator="over" result="s1" />
        <feComposite in="s1" in2="s1" operator="over" result="s2" />
        <feComposite in="s2" in2="s2" operator="over" result="solid" />
        <feGaussianBlur in="solid" stdDeviation="0.6" />
      </filter>
      <filter :id="`${id}-soft`" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur :stdDeviation="opts.fade" />
      </filter>
      <filter :id="`${id}-edge`" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur :stdDeviation="look.edge" />
      </filter>
      <template v-if="look.mix > 0.01">
        <!-- Two nested displacements fold the molten colours into streaks, clipped to the goo's shape -->
        <filter :id="`${id}-marble`" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" :stdDeviation="opts.mixBlur" result="c" />
          <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="2" seed="5" result="n1" />
          <feDisplacementMap in="c" in2="n1" :scale="look.mix * 90" xChannelSelector="R" yChannelSelector="G" result="d1" />
          <feTurbulence type="fractalNoise" baseFrequency="0.019" numOctaves="2" seed="11" result="n2" />
          <feDisplacementMap in="d1" in2="n2" :scale="look.mix * 50" xChannelSelector="R" yChannelSelector="G" result="d2" />
          <feComposite in="d2" in2="d2" operator="over" result="m1" />
          <feComposite in="m1" in2="m1" operator="over" result="m2" />
          <feGaussianBlur in="m2" stdDeviation="0.6" result="marble" />
          <feGaussianBlur in="SourceGraphic" :stdDeviation="look.blur" result="mb" />
          <feColorMatrix in="mb" type="matrix" :values="look.contrast" result="mg" />
          <feTurbulence type="fractalNoise" :baseFrequency="look.waves" numOctaves="2" seed="4" result="mwn" />
          <feDisplacementMap in="mg" in2="mwn" :scale="look.warp" xChannelSelector="R" yChannelSelector="G" result="mshape" />
          <feComposite in="marble" in2="mshape" operator="in" />
        </filter>
        <mask :id="`${id}-marblemask`" maskUnits="userSpaceOnUse" x="0" y="0" :width="width" :height="height">
          <g :filter="`url(#${id}-soft)`">
            <ellipse :cx="seam.x" :cy="seam.y" :rx="(look.rA + look.rB) / 2 + look.half" :ry="(look.rA + look.rB) / 2 * opts.gravity" :transform="turn" fill="#fff" />
          </g>
        </mask>
      </template>
      <!-- A crisp face is its card minus a soft ellipse along the seam -->
      <mask v-for="c in cards" :id="`${id}-m${c.key}`" :key="c.key" maskUnits="userSpaceOnUse" x="0" y="0" :width="width" :height="height">
        <g :filter="`url(#${id}-edge)`"><g :transform="c.at"><rect v-bind="c.rect" fill="#fff" /></g></g>
        <g :filter="`url(#${id}-soft)`">
          <ellipse :cx="seam.x" :cy="seam.y" :rx="c.erase + look.half" :ry="c.erase" :transform="turn" fill="#000" />
        </g>
      </mask>
    </defs>

    <g :filter="`url(#${id}-goo)`">
      <g v-for="c in cards" :key="c.key" :transform="c.at"><rect v-bind="c.rect" :fill="`url(#${id}-p${c.key})`" /></g>
    </g>
    <g v-if="look.mix > 0.01" :mask="`url(#${id}-marblemask)`">
      <g :filter="`url(#${id}-marble)`">
        <g v-for="c in cards" :key="c.key" :transform="c.at"><rect v-bind="c.rect" :fill="`url(#${id}-p${c.key})`" /></g>
      </g>
    </g>
    <g v-for="c in cards" :key="c.key" :mask="`url(#${id}-m${c.key})`">
      <g :transform="c.at"><rect v-bind="c.rect" :fill="`url(#${id}-p${c.key})`" /></g>
    </g>
  </svg>
</template>
