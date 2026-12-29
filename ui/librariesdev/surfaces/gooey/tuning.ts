import { EVOLVE_DEFAULTS, MOVE_DEFAULTS, type EvolveOptions, type MoveOptions } from './observer'

/** `morph`: pieces merge and change shape like jelly. `move`: the surface trails a moving element.
 *  `bend`: the body bows with its speed. `melt`: two pictures run into each other. */
export type LiquidEffect = 'morph' | 'move' | 'melt' | 'bend'

/** All knobs run 0 to 1 unless noted; the defaults are the library's tuned look */
export interface MorphTuning {
  /** Liquid shape changes: the surface springs behind size changes and settles like jelly */
  shape?: boolean
  /** Tempo of the shape physics; 2 is twice as fast. Default 1 */
  speed?: number
  /** How much the shape overshoots and wobbles. Default 0.5 */
  bounce?: number
  /** Most px the content blurs by while the shape changes. Default 7 */
  contentBlur?: number
  /** Raw engine options, merged over the knobs */
  advanced?: {
    evolve?: EvolveOptions
    /** Shrinks the liquid by px per side, so an opaque picture covers its own liquid */
    blobInset?: number
    /** Px the liquid swells back out near a neighbour */
    bridgeGrow?: number
  }
}

export interface MoveTuning {
  /** How tightly the liquid chases the element: 0 is syrup, 1 near-instant. Default 0.5 */
  springiness?: number
  /** Overshoot on arrival. Default 0.5 */
  wobble?: number
  /** Stretch with speed. Default 0.36 */
  stretch?: number
  /** Size of the droplet behind it; 0 leaves it out. Default 0.575 */
  trail?: number
  /** Raw spring values, merged over the knobs */
  advanced?: MoveOptions
}

/** The live bend is on the item's element as `--lg-bend-x`, `--lg-bend-y` (px) and `--lg-bend-xn`,
 *  `--lg-bend-yn` (unitless), so the content can lean along */
export interface BendTuning {
  /** Bow of the long edges. Default 0.6 */
  vertical?: number
  /** Deformation of the rounded ends. Default 0.35 */
  horizontal?: number
  /** Raw spring values, merged over the knobs */
  advanced?: MoveOptions
}

/** Raw options of `dissolve` */
export interface DissolveOptions {
  /** Melt blur in px */
  blur?: number
  /** Strength of the liquid warp */
  warp?: number
  /** Drift toward the contact, px */
  pull?: number
  /** Distance at which melting starts, px */
  range?: number
  /** Size of the melt zone around the contact, px */
  zone?: number
  /** 0 to 1: breaks the melted copy into tendrils, so the liquid behind shows through */
  mix?: number
  /** Px the melt is drawn toward the neighbour's centre */
  gravity?: number
  /** 0 to 1: how pointed that flow is */
  taper?: number
  /** Noise frequency: below 1 broad swirls, above 1 fine veins */
  warpFreq?: number
  /** Px per second the noise drifts while the item moves */
  flowSpeed?: number
  warpStyle?: 'fractalNoise' | 'turbulence'
  /** Noise octaves */
  detail?: number
  /** While false the melt fades out, however close the neighbour is */
  active?: boolean
  /** How long that takes, ms */
  releaseMs?: number
  /** Ms its opacity takes to reach zero. Default `releaseMs` */
  fadeMs?: number
  /** 0 to 1: ceiling on the whole melt, even at full contact. Default 1 */
  strength?: number
  /** How deep the piece may sink into its neighbour before the melt is gone, as a part of the
   *  smaller body. Default 0.45 */
  sink?: number
  /** `liquid`: the group's fill. `image`: the liquid is the picture itself */
  surface?: 'liquid' | 'image'
  /** Blur of the layer that averages both pictures at the seam, px; 0 leaves it out. Default 1.6 × `blur` */
  seamBlur?: number
}

const unit = (v: number) => Math.min(1, Math.max(0, v))

/** Damping ratio from a 0..1 bounciness knob: 0.5 lands on the tuned defaults' ratio, 0 is critically damped */
const zeta = (bounce: number) => Math.max(0.12, 1 - 1.1 * unit(bounce))

export function morphOptions(t: MorphTuning | undefined): EvolveOptions {
  // Stiffness × s² with damping × s keeps the ratio, so `speed` changes the tempo and not the character
  const s = Math.max(0.25, t?.speed ?? 1)
  const k = zeta(t?.bounce ?? 0.5) / zeta(0.5)
  return {
    massStiffness: EVOLVE_DEFAULTS.massStiffness * s * s,
    massDamping: EVOLVE_DEFAULTS.massDamping * s * k,
    sizeStiffness: EVOLVE_DEFAULTS.sizeStiffness * s * s,
    sizeDamping: EVOLVE_DEFAULTS.sizeDamping * s * k,
    // Not tied to `bounce`: a bouncing radius reads as flicker
    radiusStiffness: EVOLVE_DEFAULTS.radiusStiffness * s * s,
    radiusDamping: EVOLVE_DEFAULTS.radiusDamping * s,
    cornerDuration: EVOLVE_DEFAULTS.cornerDuration / s,
    contentBlur: t?.contentBlur ?? EVOLVE_DEFAULTS.contentBlur,
    ...t?.advanced?.evolve,
  }
}

export function moveOptions(t: MoveTuning | undefined): MoveOptions {
  // Exponential around the default: 0 gives about 120, 0.5 the tuned 380, 1 about 1200
  const stiffness = MOVE_DEFAULTS.stiffness * 10 ** (unit(t?.springiness ?? 0.5) - 0.5)
  return {
    stiffness,
    damping: MOVE_DEFAULTS.damping * Math.sqrt(stiffness / MOVE_DEFAULTS.stiffness) * (zeta(t?.wobble ?? 0.5) / zeta(0.5)),
    stretch: 0.5 * unit(t?.stretch ?? 0.36),
    tail: 0.8 * unit(t?.trail ?? 0.575),
    ...t?.advanced,
  }
}

export function bendOptions(t: BendTuning | undefined): MoveOptions {
  return {
    ...moveOptions({ springiness: 1, stretch: 0, trail: 0 }),
    bend: unit(t?.vertical ?? 0.6),
    bendX: unit(t?.horizontal ?? 0.35),
    ...t?.advanced,
  }
}

export function dissolveOptions(d: boolean | number | DissolveOptions | undefined): DissolveOptions | undefined {
  if (d === undefined || d === false) return undefined
  return {
    warp: 26,
    blur: 8,
    mix: 0.7,
    gravity: 60,
    taper: 1,
    warpFreq: 1.7,
    flowSpeed: 22,
    detail: 2,
    zone: 18,
    range: 49,
    releaseMs: 110,
    strength: typeof d === 'number' ? unit(d) : 1,
    ...(typeof d === 'object' ? d : undefined),
  }
}
