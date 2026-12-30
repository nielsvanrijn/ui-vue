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

/** Share of the dots in the lighter version; two states have few enough already */
const LIGHT_DOTS = 0.6
const SPARSE: OrbState[] = ['connecting', 'shaping']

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
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useLevel, watchPace } from '../../../device'
import { useTicker } from '../../../motion'
import { scaleCounts, scaleRadii } from './engine/profiles'
import { MODE_FRAMES } from './engine/registry'
import { attachGravity } from './gravity'
import { paintDots } from './painter'
import { resolvePreset } from './presets'
import { ORBS_SUPPORT } from './support'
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
const level = useLevel(() => ORBS_SUPPORT)
const light = computed(() => level.value !== 'full')

let draw: (() => void) | undefined
let detach: (() => void) | undefined

function startOrb() {
  draw = undefined
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return

  const { size } = props
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  el.width = Math.round(size * dpr)
  el.height = Math.round(size * dpr)

  const { mode, speed, opts: preset } = resolvePreset(props.state, size)
  // resolvePreset caches its result, so never write to it
  const dots = props.dots * (light.value && !SPARSE.includes(props.state) ? LIGHT_DOTS : 1)
  let opts = dots !== 1 ? scaleCounts(preset, Math.max(0.1, dots)) : preset
  if (props.dotSize !== 1) opts = scaleRadii(opts, Math.max(0.1, props.dotSize))
  if (props.opts) opts = { ...opts, ...props.opts }
  const build = props.frame ?? MODE_FRAMES[mode]
  const tint = parseTint(props.color)
  const rate = speed * props.speed
  const isDark = dark.value

  const paint = (t: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    paintDots(ctx, build(size, t, opts), isDark, tint)
  }

  if (reduced.value) {
    paint(0.6)
    return
  }

  // One clock for every orb on the page, so they resume in phase
  draw = () => paint((performance.now() / 1000) * rate)
  draw()
}

// Slow: a dot moves about half a pixel in a thirtieth of a second. On a small orb that is every state but two
const QUICK: OrbState[] = ['solving', 'connecting']
const DRIFTING: OrbState[] = ['breathing', 'composing', 'weaving']
const slow = () => props.speed <= 1 && !props.frame && (props.size <= 32 ? !QUICK.includes(props.state) : DRIFTING.includes(props.state))
const fps = computed(() => light.value ? slow() ? 20 : 30 : slow() ? 30 : 60)
const active = () => !props.paused && !reduced.value
const seen = useTicker(canvas, () => draw?.(), { fps, active })

let unwatch: (() => void) | undefined
function endWatch() {
  unwatch?.()
  unwatch = undefined
}

function attach() {
  detach?.()
  detach = canvas.value && props.gravity ? attachGravity(canvas.value, props.gravity) : undefined
}

// Objects are compared by content, so an inline literal does not restart the orb on every render
onMounted(() => {
  watch(
    [() => props.state, () => props.size, dark, () => props.speed, reduced, light, () => props.color, () => props.dots, () => props.dotSize, () => JSON.stringify(props.opts), () => props.frame],
    startOrb,
    { immediate: true, flush: 'post' },
  )
  watch(() => seen.value && active() && fps.value === 60, on => on ? unwatch ??= watchPace() : endWatch(), { immediate: true })
  watch(() => JSON.stringify(props.gravity), attach, { immediate: true, flush: 'post' })
})
onBeforeUnmount(() => {
  endWatch()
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
