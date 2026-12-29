import type { ComponentPublicInstance, MaybeRefOrGetter } from 'vue'
import { isRef, toValue } from 'vue'
import type { MaskFn } from './engine/renderer/core'
import type { RimOptions } from './engine/rim'

export type MetalFxVariant = 'button' | 'circle'
export type MetalFxTheme = 'dark' | 'light' | 'auto'
export type MetalFxPreset = 'chromatic' | 'silver' | 'gold'

/** An element or component, or a ref or function that gives one */
export type MetalFxTarget = MaybeRefOrGetter<Element | ComponentPublicInstance | null | undefined>

/** A neighbour that catches the metal; `strength` turns down one of them */
export type MetalFxReflectionTarget = MetalFxTarget | { ref: MetalFxTarget, strength?: number }

export interface MetalFxProps {
  /** `button`: a 1px ring; `circle`: a 2px ring that is always a true circle */
  variant?: MetalFxVariant
  /** All metal on a page shares one material: the preset set last wins */
  preset?: MetalFxPreset
  /** `auto` follows the nearest `.dark` or `.light` class, and the system's colour scheme without one */
  theme?: MetalFxTheme
  /** 0–1, over the metal and the glow */
  strength?: number
  /** Multiplies the glow only, on top of `strength` */
  glowGain?: number
  /** Holds the metal on its current frame */
  paused?: boolean
  /** In px; read from the wrapped element when left out */
  borderRadius?: number
  /** Takes the wrapped element's own background, border, outline and shadow away */
  normalizeHostStyles?: boolean
  /** Neighbours that catch a mirrored reflection; dark theme only */
  reflectionTargets?: ReadonlyArray<MetalFxReflectionTarget>
  /** Leaves out the halo that wanders along the ring */
  disableGlow?: boolean
  /** Light rim along the ring's top inside edge; an object tunes it */
  innerShadow?: boolean | Partial<RimOptions>
  /** Zoom of the metal; the variant's own (1.6 or 1.3) times `scale` when left out */
  shaderScale?: number
  /** Ring width in px; the variant's own (1 or 2) times `scale` when left out */
  ringCssPx?: number
  /** Multiplies every fixed size inside: the ring, the glow, the reflections */
  scale?: number
  /** Paints where the metal shows, instead of a ring */
  mask?: MaskFn
  /** With a `mask`: keep the glow inside it, or along the element's edge */
  glowMode?: 'mask' | 'ring'
}

const isTarget = (given: MetalFxReflectionTarget): given is MetalFxTarget =>
  !given || typeof given === 'function' || isRef(given) || given instanceof Element || '$el' in given

export function resolveTarget(target: MetalFxTarget): HTMLElement | null {
  const value = toValue(target)
  const el = value && '$el' in value ? value.$el as unknown : value
  return el instanceof HTMLElement ? el : null
}

export function resolveReflectionTargets(targets: ReadonlyArray<MetalFxReflectionTarget> = []): { el: HTMLElement, strength: number }[] {
  return targets.flatMap((given) => {
    const el = resolveTarget(isTarget(given) ? given : given.ref)
    return el ? [{ el, strength: isTarget(given) ? 1 : given.strength ?? 1 }] : []
  })
}
