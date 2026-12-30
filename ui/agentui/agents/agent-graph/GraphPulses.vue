<script lang="ts">
export type Tone = 'call' | 'answer' | 'ask' | 'error'
export interface Track { d: string, back: boolean }
interface Pulse { id: string, tone: Tone, dur: number, track: () => Track | undefined, done: () => void }
interface Ripple { id: string, tone: Tone, x: number, y: number, size: number }
interface Run { start: number, frame: (t: number) => boolean }

// The comet's length
const COMET = 31.3
const RIPPLE_MS = 550
const easeInOutSine = (p: number) => (1 - Math.cos(Math.PI * p)) / 2
const r1 = (n: number) => Math.round(n * 10) / 10
</script>

<script setup lang="ts">
import { nextTick, ref, shallowRef, useId } from 'vue'
import { useTicker } from '../../../motion'
import { sampler } from './graph'

const props = defineProps<{ host?: Element | null }>()

// Comets and rings write their own attributes; Vue only adds and removes them
const pulses = shallowRef<Pulse[]>([])
const ripples = shallowRef<Ripple[]>([])
const running = ref(false)
const runs = new Map<string, Run>()
const root = ref<SVGGElement>()
const uid = useId()
let seq = 0

const on = useTicker(() => props.host, (_, now) => {
  for (const [id, run] of runs) {
    if (run.frame(now)) continue
    runs.delete(id)
    pulses.value = pulses.value.filter(p => p.id !== id)
    ripples.value = ripples.value.filter(r => r.id !== id)
  }
  running.value = runs.size > 0
}, { active: running })

const find = (id: string) => root.value?.querySelector<SVGElement>(`[data-id="${id}"]`)

/** A comet along the track; `done` fires when its head arrives */
function send(tone: Tone, dur: number, track: Pulse['track'], done: () => void) {
  const id = `p${++seq}`
  const start = performance.now()
  pulses.value = [...pulses.value, { id, tone, dur, track, done }]
  nextTick(() => {
    const g = find(id)
    const fade = document.getElementById(`${uid}-${id}`)
    if (!g || !fade) return
    const lines = [...g.querySelectorAll('path')]
    let route = ''
    let path = { length: 0 } as ReturnType<typeof sampler>
    let landed = false
    runs.set(id, { start, frame(t) {
      const age = t - start
      const now = track()
      if (!now || age >= dur) return false
      if (now.d !== route) path = sampler(route = now.d)
      const L = path.length
      const s = (L + COMET) * easeInOutSine(Math.max(0, age) / dur)
      const head = Math.min(s, L)
      const tail = Math.max(0, s - COMET)
      const pts = Array.from({ length: 17 }, (_, k) => {
        const u = tail + ((head - tail) * k) / 16
        return path.at(now.back ? L - u : u)
      })
      const d = `M${pts.map(q => `${q[0]} ${q[1]}`).join('L')}`
      for (const el of lines) el.setAttribute('d', d)
      const ends = { x1: pts[0]![0], y1: pts[0]![1], x2: pts[16]![0], y2: pts[16]![1] }
      for (const [k, v] of Object.entries(ends)) if (fade.getAttribute(k) !== `${v}`) fade.setAttribute(k, `${v}`)
      const op = `${r1(Math.min(1, age / 80, (dur - age) / 165) * 10) / 10}`
      if (g.style.opacity !== op) g.style.opacity = op
      if (!landed && s >= L) {
        landed = true
        done()
      }
      return true
    } })
    running.value = true
  })
}

/** A ring that grows out of a tile */
function ripple(tone: Tone, x: number, y: number, size: number) {
  const id = `r${++seq}`
  const start = performance.now()
  ripples.value = [...ripples.value, { id, tone, x, y, size }]
  nextTick(() => {
    const el = find(id)
    if (!el) return
    runs.set(id, { start, frame(t) {
      if (t - start >= RIPPLE_MS) return false
      const f = 1 - (1 - Math.max(0, t - start) / RIPPLE_MS) ** 2
      const r = size / 2 + 14 * f
      const box = { x: x - r, y: y - r, width: r * 2, height: r * 2, rx: size * 0.27 + (r - size / 2) * 0.29 }
      for (const [k, v] of Object.entries(box)) el.setAttribute(k, v.toFixed(2))
      el.style.opacity = (0.6 * (1 - f)).toFixed(3)
      return true
    } })
    running.value = true
  })
}
defineExpose({ send, ripple, on })
</script>

<template>
  <g ref="root" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <filter :id="`${uid}-blur`" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.5" /></filter>
      <linearGradient v-for="p in pulses" :id="`${uid}-${p.id}`" :key="p.id" gradientUnits="userSpaceOnUse" :data-tone="p.tone">
        <stop class="agg-stop" offset="0" stop-opacity="0" />
        <stop class="agg-stop" offset="1" stop-opacity="1" />
      </linearGradient>
    </defs>
    <rect v-for="r in ripples" :key="r.id" class="agg-ripple" :data-id="r.id" :data-tone="r.tone" :stroke-width="r.tone === 'error' ? 1.5 : 1" style="opacity: 0" />
    <g v-for="p in pulses" :key="p.id" :data-id="p.id" style="opacity: 0">
      <path :stroke="`url(#${uid}-${p.id})`" stroke-width="4" opacity="0.2" :filter="`url(#${uid}-blur)`" />
      <path :stroke="`url(#${uid}-${p.id})`" stroke-width="2" />
    </g>
  </g>
</template>
