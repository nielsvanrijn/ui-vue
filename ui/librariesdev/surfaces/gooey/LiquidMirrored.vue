<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { measureRadius, normalizeRadius, offsetTo, roundedRectPath, type CornerRadii } from './geometry'
import { svgElement, useInPage, useLiquid, useReducedMotion } from './hooks'
import { easingFunction, resolveTransition, type Transition } from './spring'

const props = defineProps<{
  x: number
  y: number
  scale: number
  transition: Transition
  delay: number
  radius?: number | CornerRadii
}>()

const { group, silhouette, onLayout } = useLiquid()
const wrap = useTemplateRef<HTMLDivElement>('wrap')
const reduced = useReducedMotion()
const timing = computed(() => resolveTransition(props.transition, reduced.value))

// Kept apart from the template ref, which is gone while a Transition still plays the item out
let element: HTMLDivElement | null = null
let blob: SVGPathElement | undefined
let now = { x: props.x, y: props.y, s: props.scale }
let frame = 0

function measure() {
  const el = element
  if (!el || !group.value || !blob) return
  const { x, y } = offsetTo(el, group.value)
  const w = el.offsetWidth
  const h = el.offsetHeight
  const radii = props.radius != null ? normalizeRadius(props.radius) : measureRadius(el.firstElementChild ?? el, w, h)
  const d = roundedRectPath(x, y, w, h, radii)
  if (blob.getAttribute('d') !== d) blob.setAttribute('d', d)
}

// The element and its liquid are written in the same frame from one clock: a CSS transition would
// keep the element moving through a busy main thread while the liquid stands still.
function write() {
  const transform = `translate(${now.x}px, ${now.y}px)${now.s !== 1 ? ` scale(${now.s})` : ''}`
  if (element) element.style.transform = transform
  if (blob) blob.style.transform = transform
}

function go() {
  cancelAnimationFrame(frame)
  const from = { ...now }
  const to = { x: props.x, y: props.y, s: props.scale }
  const { duration, easing } = timing.value
  if (duration <= 0 || (from.x === to.x && from.y === to.y && from.s === to.s)) {
    now = to
    write()
    return
  }
  const ease = easingFunction(easing)
  const start = performance.now() + props.delay
  const tick = (time: number) => {
    const p = Math.min(1, Math.max(0, (time - start) / duration))
    const e = ease(p)
    now = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s: from.s + (to.s - from.s) * e }
    write()
    if (p < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}

useInPage(() => wrap.value, () => {
  element = wrap.value!
  blob = svgElement('path', { transformBox: 'fill-box', transformOrigin: 'center', willChange: 'transform' })
  silhouette.value?.append(blob)
  measure()
  go()
  const resize = new ResizeObserver(measure)
  resize.observe(element)
  resize.observe(group.value!)
  const off = onLayout(measure)
  return () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    off()
    blob?.remove()
    blob = undefined
  }
})

watch(() => [props.x, props.y, props.scale, props.delay, timing.value.duration, timing.value.easing], go, { flush: 'post' })
watch(() => JSON.stringify(props.radius), measure, { flush: 'post' })
</script>

<template>
  <!-- `transform` is written by the script only, so a render halfway never jumps to the end -->
  <div ref="wrap" :style="{ display: 'inline-block', willChange: 'transform' }">
    <slot />
  </div>
</template>
