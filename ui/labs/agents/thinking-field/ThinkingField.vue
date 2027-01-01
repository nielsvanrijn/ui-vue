<script lang="ts">
import type { FieldState } from './field'

const LABELS: Record<FieldState, string> = {
  thinking: 'Thinking…',
  searching: 'Searching…',
  connecting: 'Connecting…',
  sorting: 'Sorting…',
  working: 'Working…',
  listening: 'Listening…',
  writing: 'Writing…',
  done: 'Done',
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { aim, createNeedles, designFor, roamAt, swing } from './field'
import type { Dot } from './field'

const props = withDefaults(defineProps<{
  state?: FieldState
  /** In CSS px. Drawn for 20, 32 and 64, and a finer one for large sizes */
  size?: number
  /** Any CSS colour for the needles; the brightest stay in the text colour */
  color?: string
  speed?: number
  /** Searching follows the pointer over the field */
  follow?: boolean
}>(), { state: 'thinking', size: 64, color: undefined, speed: 1, follow: false })

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let design = designFor(props.size)
let needles = createNeedles(design)
const dot: Dot = { x: 0, y: 0, size: 0 }
let pointer: { x: number, y: number } | undefined
let time = 0
let ink = ''
let tint = ''

function paint() {
  const el = canvas.value
  const c = el?.getContext('2d')
  if (!el || !c) return
  const { size } = props
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const px = Math.round(size * dpr)
  if (el.width !== px) el.width = el.height = px
  c.setTransform(px / 2, 0, 0, px / 2, px / 2, px / 2)
  c.clearRect(-1, -1, 2, 2)
  c.lineCap = 'round'

  // A closed ring is drawn as one, or the needle ends show through each other
  const first = needles[0]!
  const closed = props.state === 'done' && Math.abs(first.length - (Math.PI * 2 * first.r) / first.of * 1.02) < 0.004
  if (closed) {
    c.strokeStyle = tint
    c.globalAlpha = first.glow
    c.lineWidth = design.thick * (0.85 + 0.2 * first.glow)
    c.beginPath()
    c.arc(0, 0, first.r, 0, Math.PI * 2)
    c.stroke()
  }

  for (const n of needles) {
    if (n.length < 0.03 || (closed && n.ring === 0)) continue
    const half = Math.max(0.001, (n.length - design.thick * 0.7) / 2)
    const dx = Math.cos(n.angle) * half
    const dy = Math.sin(n.angle) * half
    const stroke = (css: string, alpha: number) => {
      c.strokeStyle = css
      c.globalAlpha = Math.min(1, alpha)
      c.beginPath()
      c.moveTo(n.x - dx, n.y - dy)
      c.lineTo(n.x + dx, n.y + dy)
      c.stroke()
    }
    c.lineWidth = design.thick * (0.85 + 0.2 * n.glow)
    stroke(tint, n.glow)
    const bright = (n.glow - 0.88) / 0.12
    if (bright > 0.02 && tint !== ink) stroke(ink, bright)
  }
  if (dot.size > 0.02) {
    c.fillStyle = ink
    c.globalAlpha = dot.size
    c.beginPath()
    c.arc(dot.x, dot.y, design.dot, 0, Math.PI * 2)
    c.fill()
  }
  c.globalAlpha = 1
}

function step(dt: number) {
  const k = 1 - Math.exp(-Math.min(dt, 0.1) * 14)
  const searching = props.state === 'searching'
  if (searching) {
    const to = pointer ?? roamAt(time, design)
    // A hidden dot appears in its place, a visible one travels there
    const q = dot.size < 0.05 ? 1 : k
    dot.x += (to.x - dot.x) * q
    dot.y += (to.y - dot.y) * q
  }
  dot.size += ((searching ? 1 : 0) - dot.size) * k
  for (const n of needles) swing(n, aim(n, props.state, time, design, dot), dt)
}

/** Without motion: one telling moment of the state, at rest */
function still() {
  time = 1.9
  for (let i = 0; i < 90; i++) step(1 / 30)
  paint()
}

function readInks() {
  const css = getComputedStyle(canvas.value!)
  ink = css.color
  tint = css.getPropertyValue('--field-tint').trim() || ink
  if (reduced?.matches) paint()
}

function move(e: PointerEvent) {
  if (!props.follow) return
  const box = canvas.value!.getBoundingClientRect()
  const x = ((e.clientX - box.x) / box.width) * 2 - 1
  const y = ((e.clientY - box.y) / box.height) * 2 - 1
  const over = Math.max(1, Math.hypot(x, y) / 0.6)
  pointer = { x: x / over, y: y / over }
}

let reduced: MediaQueryList | undefined
let themes: MutationObserver | undefined
useTicker(canvas, (dt) => {
  if (reduced?.matches) return
  time += (dt / 1000) * props.speed
  step(dt / 1000)
  paint()
}, { fps: () => props.size <= 32 ? 30 : 60 })

onMounted(() => {
  reduced = matchMedia('(prefers-reduced-motion: reduce)')
  readInks()
  themes = new MutationObserver(readInks)
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  watch(() => props.color, readInks, { flush: 'post' })
  watch(() => props.size, (size) => {
    design = designFor(size)
    needles = createNeedles(design)
  })
  watch([() => props.state, () => props.size], () => {
    time = 0
    if (reduced?.matches) still()
  }, { immediate: true })
})
onBeforeUnmount(() => themes?.disconnect())
</script>

<template>
  <canvas
    ref="canvas"
    role="img"
    class="block text-highlighted"
    :aria-label="LABELS[state]"
    :style="{ 'width': `${size}px`, 'height': `${size}px`, '--field-tint': color }"
    @pointermove="move"
    @pointerleave="pointer = undefined"
  />
</template>
