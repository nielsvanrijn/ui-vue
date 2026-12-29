<script lang="ts">
import type { OrbTint } from './engine/core'
import type { OrbState, ThinkingOrbProps } from './types'

const LABELS: Record<OrbState, string> = {
  working: 'Working…',
  searching: 'Searching…',
  solving: 'Solving…',
  listening: 'Listening…',
  connecting: 'Connecting…',
  weaving: 'Weaving…',
  composing: 'Composing…',
  breathing: 'Thinking…',
  shaping: 'Shaping…',
}

// #rgb, #rrggbb and rgb()/rgba(); anything else gives no tint
function parseTint(color: string | undefined): OrbTint | undefined {
  if (!color) return undefined
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    let h = hex[1]!
    if (h.length === 3) h = h.replace(/./g, c => c + c)
    const n = Number.parseInt(h, 16)
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
  }
  const fn = color.trim().match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i)
  return fn ? { r: Number(fn[1]), g: Number(fn[2]), b: Number(fn[3]) } : undefined
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { paintFrame } from './engine/core'
import { scaleCounts, scaleRadii } from './engine/profiles'
import { MODE_FRAMES } from './engine/registry'
import { attachGravity } from './gravity'
import { resolvePreset } from './presets'
import { useReducedMotion, useResolvedDark } from './theme'

const props = withDefaults(defineProps<ThinkingOrbProps>(), {
  state: 'working',
  size: 64,
  theme: 'auto',
  speed: 1,
  paused: false,
  color: undefined,
  dots: 1,
  dotSize: 1,
  opts: undefined,
  frame: undefined,
  gravity: false,
})

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const dark = useResolvedDark(() => props.theme, canvas)
const reduced = useReducedMotion()

let stopOrb: (() => void) | undefined
let detach: (() => void) | undefined

function startOrb() {
  stopOrb?.()
  stopOrb = undefined
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return

  const { size, paused } = props
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  el.width = Math.round(size * dpr)
  el.height = Math.round(size * dpr)

  const { mode, speed, opts: preset } = resolvePreset(props.state, size)
  // resolvePreset caches its result, so never write to it
  let opts = props.dots !== 1 ? scaleCounts(preset, Math.max(0.1, props.dots)) : preset
  if (props.dotSize !== 1) opts = scaleRadii(opts, Math.max(0.1, props.dotSize))
  if (props.opts) opts = { ...opts, ...props.opts }
  const build = props.frame ?? MODE_FRAMES[mode]
  const tint = parseTint(props.color)
  const rate = speed * props.speed
  const isDark = dark.value

  const paint = (t: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    paintFrame(ctx, build(size, t, opts), isDark, tint)
  }

  if (reduced.value) {
    paint(0.6)
    return
  }

  // One clock for every orb on the page, so they resume in phase
  const now = () => (performance.now() / 1000) * rate
  let raf = 0
  let running = false
  let visible = true
  const loop = () => {
    paint(now())
    if (running) raf = requestAnimationFrame(loop)
  }
  const start = () => {
    if (running || paused) return
    running = true
    raf = requestAnimationFrame(loop)
  }
  const stop = () => {
    running = false
    cancelAnimationFrame(raf)
  }

  paint(now())

  const io = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(([entry]) => {
        visible = entry!.isIntersecting
        if (visible && document.visibilityState !== 'hidden') start()
        else stop()
      })
    : null
  io?.observe(el)
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') stop()
    else if (visible) start()
  }
  document.addEventListener('visibilitychange', onVisibility)
  if (!io) start()

  stopOrb = () => {
    stop()
    io?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
  }
}

function attach() {
  detach?.()
  detach = canvas.value && props.gravity ? attachGravity(canvas.value, props.gravity) : undefined
}

// Objects are compared by content, so an inline literal does not restart the orb on every render
onMounted(() => {
  watch(
    [() => props.state, () => props.size, dark, () => props.speed, () => props.paused, reduced, () => props.color, () => props.dots, () => props.dotSize, () => JSON.stringify(props.opts), () => props.frame],
    startOrb,
    { immediate: true, flush: 'post' },
  )
  watch(() => JSON.stringify(props.gravity), attach, { immediate: true, flush: 'post' })
})
onBeforeUnmount(() => {
  stopOrb?.()
  detach?.()
})

defineExpose({ canvas })
</script>

<template>
  <canvas
    ref="canvas"
    role="img"
    :aria-label="LABELS[state]"
    :style="{ width: `${size}px`, height: `${size}px`, display: 'block' }"
  />
</template>
