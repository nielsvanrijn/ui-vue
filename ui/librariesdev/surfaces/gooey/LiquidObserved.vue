<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { normalizeRadius, type CornerRadii } from './geometry'
import { followedElement, svgElement, useInPage, useLiquid } from './hooks'
import { EVOLVE_DEFAULTS, MOVE_DEFAULTS, type BlendConfig, type EvolveOptions, type ItemDynamics, type MoveOptions } from './observer'
import type { DissolveOptions } from './tuning'

const props = defineProps<{
  evolve?: EvolveOptions
  move?: MoveOptions
  contact?: DissolveOptions
  radius?: number | CornerRadii
  blobInset?: number
  bridgeGrow?: number
}>()

const { silhouette, overlay, engine } = useLiquid()
const host = useTemplateRef<HTMLSpanElement>('host')

let target: HTMLElement | null = null
let blend: BlendConfig | undefined
let release: (() => void) | undefined

function live(o: DissolveOptions) {
  return { active: o.active !== false, releaseMs: o.releaseMs ?? 240, fadeMs: o.fadeMs, strength: o.strength ?? 1, sink: o.sink, seamBlur: o.seamBlur }
}

function register() {
  release?.()
  release = undefined
  blend = undefined
  if (!target || !silhouette.value) return
  const blob = svgElement('rect', { willChange: 'transform', transformBox: 'fill-box', transformOrigin: 'center' })
  silhouette.value.append(blob)
  const o = props.contact
  const melt = o && overlay.value ? svgElement('g') : undefined
  if (o && melt) {
    melt.setAttribute('opacity', '0')
    overlay.value!.append(melt)
    blend = {
      host: melt,
      blur: o.blur ?? 8,
      warp: o.warp ?? 26,
      pull: o.pull ?? 4,
      range: o.range,
      zone: o.zone,
      mix: o.mix ?? 0,
      gravity: o.gravity ?? 60,
      taper: o.taper ?? 1,
      warpFreq: o.warpFreq ?? 1.7,
      flowSpeed: o.flowSpeed ?? 22,
      warpStyle: o.warpStyle ?? 'fractalNoise',
      detail: o.detail ?? 2,
      surface: o.surface,
      ...live(o),
    }
  }
  const dynamics: ItemDynamics | undefined = props.evolve || props.move
    ? { evolve: !!props.evolve, move: !!props.move, evolveOpts: { ...EVOLVE_DEFAULTS, ...props.evolve }, moveOpts: { ...MOVE_DEFAULTS, ...props.move } }
    : undefined
  const remove = engine.add({
    target,
    blob,
    radius: props.radius == null ? undefined : normalizeRadius(props.radius)[0],
    blobInset: props.blobInset,
    bridgeGrow: props.bridgeGrow,
    blend,
    dynamics,
  })
  release = () => {
    remove()
    blob.remove()
    melt?.remove()
  }
}

let frame = 0
function follow() {
  const next = followedElement(hostElement)
  if (next === target) return
  target = next
  register()
}

// The template ref is gone while a Transition still plays the unmounted item out
let hostElement: HTMLSpanElement | null = null

useInPage(() => host.value, () => {
  const el = hostElement = host.value!
  // A frame later: the engine starts an observer of its own, which the browser reports as a loop from in here
  const resize = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(follow)
  })
  const read = () => {
    resize.disconnect()
    for (const child of el.children) resize.observe(child)
    follow()
  }
  read()
  const children = new MutationObserver(read)
  children.observe(el, { childList: true })
  return () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    children.disconnect()
    release?.()
    release = undefined
    target = null
  }
})

// Rebuilt only when the structure changes: `active` changes on every drag and goes straight to the engine
const structure = computed(() => {
  const { active, releaseMs, fadeMs, strength, sink, seamBlur, ...fixed } = props.contact ?? {}
  return JSON.stringify([props.evolve, props.move, props.radius, props.blobInset, props.bridgeGrow, !!props.contact, fixed, (seamBlur ?? 1) > 0])
})
watch(structure, register, { flush: 'post' })
watch(() => JSON.stringify(props.contact && live(props.contact)), () => {
  if (!blend || !props.contact) return
  Object.assign(blend, live(props.contact))
  engine.wake()
}, { flush: 'post' })
</script>

<template>
  <span ref="host" style="display: contents"><slot /></span>
</template>
