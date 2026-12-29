import type { InjectionKey, ShallowRef } from 'vue'
import type { ImageMeltRegistry } from './imageMelt'
import type { ObserveEngine } from './observer'

export interface LiquidContext {
  group: Readonly<ShallowRef<HTMLElement | null>>
  /** The filtered SVG group behind the content; every item draws its shape in it */
  silhouette: Readonly<ShallowRef<SVGGElement | null>>
  /** The SVG group above the content, for dissolving pictures */
  overlay: Readonly<ShallowRef<SVGGElement | null>>
  engine: ObserveEngine
  /** Items with `effect="melt"` */
  imageMelt: ImageMeltRegistry
  /** Calls back when elements in the group come, go or change class: a neighbour may have moved without resizing */
  onLayout: (fn: () => void) => () => void
}

export const LIQUID: InjectionKey<LiquidContext> = Symbol('liquid')
