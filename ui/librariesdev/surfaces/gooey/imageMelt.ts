import { shallowRef, type ShallowRef } from 'vue'

/** Image melt: two cards with a picture whose surfaces run molten where they touch. The cards stay
 *  in the page for layout and interaction; an SVG layer in the group paints them. */
export interface ImageMeltOptions {
  /** Goo blur: how far the bodies reach for each other and how wide their colours average */
  blur?: number
  /** Sharpness of the liquid's edge */
  contrast?: number
  /** How far each crisp face dissolves back before the other, as a factor of its half diagonal */
  reach?: number
  /** Softness of that dissolve */
  fade?: number
  /** Displacement of the molten layer, px */
  warp?: number
  /** 0 to 1: marbling where they touch */
  mix?: number
  /** Blur of the marbled colours: low keeps detail */
  mixBlur?: number
  /** How deep the marbling reaches into each card */
  gravity?: number
  /** Wavelength of the warp: low gives long rolls, high fine ripples */
  waviness?: number
}

export const IMAGE_MELT_DEFAULTS: Required<ImageMeltOptions> = {
  blur: 7,
  contrast: 40,
  reach: 0.8,
  fade: 17,
  warp: 0,
  mix: 1,
  mixBlur: 8,
  gravity: 1.9,
  waviness: 12,
}

export interface ImageMeltEntry {
  el: HTMLElement
  src: string
  opts: Required<ImageMeltOptions>
}

/** The group's melt items in the order they came; the first two form the pair */
export interface ImageMeltRegistry {
  entries: Readonly<ShallowRef<ImageMeltEntry[]>>
  /** Adds, updates or (with `null`) removes the entry of one item */
  set: (key: symbol, entry: ImageMeltEntry | null) => void
}

export function createImageMeltRegistry(): ImageMeltRegistry {
  const items = new Map<symbol, ImageMeltEntry>()
  const entries = shallowRef<ImageMeltEntry[]>([])
  return {
    entries,
    set(key, entry) {
      if (entry) items.set(key, entry)
      else if (!items.delete(key)) return
      entries.value = [...items.values()]
    },
  }
}

export interface CardGeometry { x: number, y: number, w: number, h: number, r: number }

export function readGeometry(group: HTMLElement, el: HTMLElement): CardGeometry {
  const outer = group.getBoundingClientRect()
  const box = el.getBoundingClientRect()
  const radius = Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
  return { x: box.left - outer.left, y: box.top - outer.top, w: box.width, h: box.height, r: Math.min(radius, box.width / 2, box.height / 2) }
}
