<script lang="ts">
export interface EffectRow { id: string, el: HTMLElement }
export type EffectKind = 'sand' | 'fire'

interface Ghost { id: string, node: HTMLElement, x: number, y: number, w: number, h: number }

/** Rows that leave together: all sand shares one wind, fire takes rows that touch as one sheet */
interface Batch {
  key: number
  kind: EffectKind
  ghosts: Ghost[]
  x: number
  y: number
  w: number
  h: number
  state: 'leaving' | 'gone' | 'returning'
}

const CASCADE = 120
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, shallowReactive, shallowRef, triggerRef } from 'vue'
import SandDust from '../../effects/sand-dust/SandDust.vue'
import { rectOf as layoutRect, scaleOf } from '../../effects/space'
import BurnRowA from '../../showcase/fire-embers-burn-delete-a/BurnRowA.vue'
import { ghostOf } from './ghost'

// Copies of the rows, on a layer over the whole screen: outside the list's scroll container, so sand and
// flames can cross the panes
const props = defineProps<{ screen: HTMLElement | null }>()

const emit = defineEmits<{
  /** Nothing of the row stands any more; its gap can close */
  hidden: [id: string]
  /** The row is whole again and the real one can take over */
  back: [id: string]
}>()

const batches = shallowRef<Batch[]>([])
const sands = new Map<number, InstanceType<typeof SandDust>>()
const burners = shallowReactive(new Map<number, () => void>())
const timers = new Set<ReturnType<typeof setTimeout>>()
const frames = new Map<string, number>()
let keys = 0

onBeforeUnmount(clear)

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function later(ms: number, run: () => void) {
  const t = setTimeout(() => {
    timers.delete(t)
    run()
  }, ms)
  timers.add(t)
}

/** Rects relative to the layer, in its own px */
function rectOf(el: HTMLElement) {
  const zoom = scaleOf(props.screen!)
  const home = layoutRect(props.screen!, zoom)
  const r = layoutRect(el, zoom)
  return { x: r.left - home.left, y: r.top - home.top, w: r.width, h: r.height }
}

function bounds(batch: Batch, rects: Map<string, ReturnType<typeof rectOf>>) {
  const all = [...rects.values()]
  batch.x = Math.min(...all.map(r => r.x))
  batch.y = Math.min(...all.map(r => r.y))
  batch.w = Math.max(...all.map(r => r.x + r.w)) - batch.x
  batch.h = Math.max(...all.map(r => r.y + r.h)) - batch.y
  for (const g of batch.ghosts) {
    const r = rects.get(g.id)
    if (r) Object.assign(g, { x: r.x - batch.x, y: r.y - batch.y, w: r.w, h: r.h })
  }
}

function make(kind: EffectKind, rows: EffectRow[], state: Batch['state']): Batch {
  const zoom = scaleOf(props.screen!)
  const ghosts = rows.map(({ id, el }): Ghost => ({ id, node: ghostOf(el, e => layoutRect(e, zoom)), x: 0, y: 0, w: 0, h: 0 }))
  const batch: Batch = { key: ++keys, kind, ghosts, x: 0, y: 0, w: 0, h: 0, state }
  bounds(batch, new Map(rows.map(r => [r.id, rectOf(r.el)])))
  return batch
}

/** Rows that lie against each other burn as one sheet */
function sheets(rows: EffectRow[]) {
  const runs: EffectRow[][] = []
  let end = -Infinity
  for (const row of rows) {
    const r = rectOf(row.el)
    if (r.y - end < 6) runs.at(-1)!.push(row)
    else runs.push([row])
    end = r.y + r.h
  }
  return runs
}

function hidden(ghost: Ghost) {
  cancelAnimationFrame(frames.get(ghost.id) ?? 0)
  const look = () => {
    if (!ghost.node.isConnected) return frames.delete(ghost.id)
    if (getComputedStyle(ghost.node).visibility !== 'hidden') return frames.set(ghost.id, requestAnimationFrame(look))
    frames.delete(ghost.id)
    emit('hidden', ghost.id)
  }
  frames.set(ghost.id, requestAnimationFrame(look))
}

const duration = (b: Batch) => 1.25 + Math.min(0.9, b.ghosts.length * 0.14)

/** Takes rows away. The caller hides the real ones; `origin` is the press, in client coordinates */
async function away(kind: EffectKind, rows: EffectRow[], origin?: { x: number, y: number }) {
  if (!rows.length || !props.screen) return
  const added = kind === 'sand' ? [make(kind, rows, 'leaving')] : sheets(rows).map(r => make(kind, r, 'leaving'))
  batches.value = [...batches.value, ...added]
  await nextTick()
  for (const [n, batch] of added.entries()) {
    if (kind === 'sand') {
      batch.ghosts.forEach((g, i) => later(i * CASCADE, () => {
        if (batch.state === 'returning') return
        const r = g.node.getBoundingClientRect()
        const inside = origin && origin.x >= r.left && origin.x <= r.right && origin.y >= r.top - 2 && origin.y <= r.bottom + 2
        sands.get(batch.key)?.trigger(inside ? origin : { x: r.right - 20, y: r.top + r.height / 2 }, { preset: 'dissolve', target: g.node })
        hidden(g)
      }))
    }
    else {
      later(n * CASCADE, () => burners.get(batch.key)?.())
      later(n * CASCADE + (still() ? 450 : duration(batch) * 1000), () => batch.ghosts.forEach(g => emit('hidden', g.id)))
    }
  }
}

/** Brings rows back in the places they have now */
async function back(kind: EffectKind, rows: EffectRow[]) {
  if (!rows.length || !props.screen) return
  const ids = new Set(rows.map(r => r.id))
  const old = batches.value.filter(b => b.ghosts.some(g => ids.has(g.id)))
  if (kind === 'fire') {
    batches.value = [...batches.value.filter(b => !old.includes(b)), ...sheets(rows).map(r => make(kind, r, 'returning'))]
    return
  }
  for (const batch of old) {
    batch.state = 'returning'
    const rects = new Map(rows.filter(r => batch.ghosts.some(g => g.id === r.id)).map(r => [r.id, rectOf(r.el)]))
    batch.ghosts = batch.ghosts.filter(g => rects.has(g.id))
    bounds(batch, rects)
    triggerRef(batches)
    await nextTick()
    for (const [i, g] of batch.ghosts.entries()) {
      cancelAnimationFrame(frames.get(g.id) ?? 0)
      const run = () => sands.get(batch.key)?.trigger(undefined, { preset: 'restore', target: g.node })
      if (i) later(i * CASCADE * 0.6, run)
      else run()
      // A row the sand had not reached yet never left
      later(i * CASCADE * 0.6 + 60, () => whole(batch, g))
    }
  }
}

function whole(batch: Batch, g: Ghost) {
  const look = () => {
    if (!g.node.isConnected) return
    // The effect holds a paused animation on a row until its last grain is home
    if (g.node.getAnimations().length) return void frames.set(g.id, requestAnimationFrame(look))
    frames.delete(g.id)
    finish(batch, g.id)
  }
  look()
}

function finish(batch: Batch, id: string) {
  emit('back', id)
  const left = batch.ghosts.filter(g => g.id !== id)
  // The real row paints first, so nothing blinks
  requestAnimationFrame(() => {
    batch.ghosts = batch.ghosts.filter(g => g.id !== id)
    if (!left.length) batches.value = batches.value.filter(b => b !== batch)
    else triggerRef(batches)
  })
}

function burned(batch: Batch) {
  batches.value = batches.value.filter(b => b !== batch)
}

/** Lets go of dissolved rows that can't come back any more */
function drop() {
  const settled = batches.value.filter(b => b.kind === 'sand' && b.state === 'leaving')
  for (const b of settled) b.state = 'gone'
  batches.value = batches.value.filter(b => b.state !== 'gone' || b.ghosts.some(g => getComputedStyle(g.node).visibility !== 'hidden'))
}

function clear() {
  timers.forEach(clearTimeout)
  timers.clear()
  frames.forEach(cancelAnimationFrame)
  frames.clear()
  batches.value = []
}

function ended(batch: Batch) {
  if (batch.state === 'gone') burned(batch)
}

function adopt(el: unknown, ghost: Ghost) {
  if (el instanceof HTMLElement && ghost.node.parentNode !== el) el.replaceChildren(ghost.node)
}

function keepSand(el: unknown, key: number) {
  if (el) sands.set(key, el as InstanceType<typeof SandDust>)
  else sands.delete(key)
}

function keepBurner(el: unknown, key: number) {
  if (el) burners.set(key, (el as InstanceType<typeof BurnRowA>).burn)
  else burners.delete(key)
}

const px = (b: { x: number, y: number, w: number, h: number }) => ({ left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` })

defineExpose({ away, back, drop, clear })
</script>

<template>
  <div
    v-if="batches.length"
    class="pointer-events-none absolute inset-0 z-40 overflow-hidden"
    aria-hidden="true"
  >
    <div v-for="b in batches" :key="b.key" class="absolute" :style="px(b)">
      <SandDust v-if="b.kind === 'sand'" :ref="el => keepSand(el, b.key)" class="size-full" :spread="180" @end="ended(b)">
        <div class="relative size-full">
          <div v-for="g in b.ghosts" :key="g.id" :ref="el => adopt(el, g)" class="absolute" :style="px(g)" />
        </div>
      </SandDust>
      <ul v-else>
        <BurnRowA
          :ref="el => keepBurner(el, b.key)"
          :duration="duration(b)"
          :intensity="0.65"
          :restored="b.state === 'returning'"
          @gone="burned(b)"
          @back="b.ghosts.forEach(g => finish(b, g.id))"
        >
          <div class="relative" :style="{ height: `${b.h}px` }">
            <div v-for="g in b.ghosts" :key="g.id" :ref="el => adopt(el, g)" class="absolute" :style="px(g)" />
          </div>
        </BurnRowA>
      </ul>
    </div>
  </div>
</template>
