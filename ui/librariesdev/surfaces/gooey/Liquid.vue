<script lang="ts">
import type { CSSProperties } from 'vue'

export interface LiquidProps {
  /** Goo blur in px: how far apart pieces start to bridge */
  blur?: number
  /** Slope of the alpha contrast: how sharp the liquid's edge is */
  contrast?: number
  /** Colour of the liquid; any CSS colour, `var()` too */
  fill?: string
  /** `box-shadow` syntax, drawn on the merged shape; `inset` layers follow the inside of its edge */
  shadow?: string
  /** Extra room in px for pieces that travel outside the group's box */
  filterPadding?: number
  /** Most px the liquid's edge undulates; 0 keeps it calm */
  waviness?: number
  /** Noise frequency of the undulation; lower gives longer waves */
  wavinessFreq?: number
  /** Raw SVG filter primitives that replace the goo filter; the last one's result is what paints */
  filter?: string
}

const LAYER: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' }
</script>

<script setup lang="ts">
import { computed, provide, reactive, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import { LIQUID } from './context'
import { LiquidFilter } from './filter'
import { useInPage } from './hooks'
import { createImageMeltRegistry } from './imageMelt'
import LiquidMeltLayer from './LiquidMeltLayer.vue'
import { ObserveEngine } from './observer'
import { parseShadow } from './shadow'

const props = withDefaults(defineProps<LiquidProps>(), {
  blur: 6,
  contrast: 18,
  fill: '#fff',
  shadow: undefined,
  filterPadding: 24,
  waviness: 0,
  wavinessFreq: 0.018,
  filter: undefined,
})

const root = useTemplateRef<HTMLDivElement>('root')
const silhouette = useTemplateRef<SVGGElement>('silhouette')
const overlay = useTemplateRef<SVGGElement>('overlay')
const id = `gooey-${useId().replace(/[^\w-]/g, '')}`
const size = reactive({ w: 0, h: 0 })

// Kept apart from the template ref, which is gone while a Transition still plays the group out
let element: HTMLDivElement | null = null
const engine = new ObserveEngine(() => element ?? root.value)
watch(() => props.blur, (blur) => { engine.gooBlur = blur }, { immediate: true })
const onScreen = useOnScreen(root)
watch(onScreen, on => engine.rest(!on))

const layoutListeners = new Set<() => void>()
provide(LIQUID, {
  group: root,
  silhouette,
  overlay,
  engine,
  imageMelt: createImageMeltRegistry(),
  onLayout(fn) {
    layoutListeners.add(fn)
    return () => layoutListeners.delete(fn)
  },
})

useInPage(() => root.value, () => {
  const el = element = root.value!
  const measure = () => {
    size.w = el.offsetWidth
    size.h = el.offsetHeight
  }
  measure()
  const resize = new ResizeObserver(measure)
  resize.observe(el)
  const layout = new MutationObserver(() => layoutListeners.forEach(fn => fn()))
  layout.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
  return () => {
    resize.disconnect()
    layout.disconnect()
    engine.dispose()
  }
})

const shadows = computed(() => parseShadow(props.shadow))
// Plain outer shadows run as CSS drop-shadow() on the compositor; WebKit draws SVG filters on the
// CPU, so only what CSS cannot express (spread and inset) stays in the SVG filter.
const svgShadows = computed(() => shadows.value.filter(s => s.inset || s.spread !== 0))
const cssShadow = computed(() => shadows.value
  .filter(s => !s.inset && s.spread === 0)
  .map(s => `drop-shadow(${s.x}px ${s.y}px ${s.blur}px ${s.color})`)
  .join(' ') || undefined)
const region = computed(() => {
  const reach = Math.max(0, ...svgShadows.value.map(s => Math.max(Math.abs(s.x), Math.abs(s.y)) + s.blur * 1.5 + Math.max(0, s.spread)))
  const pad = Math.ceil(props.blur * 3 + reach + props.filterPadding)
  return { x: -pad, y: -pad, width: size.w + pad * 2, height: size.h + pad * 2 }
})

defineExpose({ element: root })
</script>

<template>
  <div ref="root" :style="{ position: 'relative', isolation: 'isolate' }">
    <!-- z-index -1 inside the isolated group: above the group's own background, below every child -->
    <svg aria-hidden="true" focusable="false" data-gooey-svg="" :style="[LAYER, { zIndex: -1, filter: cssShadow, willChange: 'filter, transform' }]">
      <defs>
        <filter v-if="filter" :id="id" filterUnits="userSpaceOnUse" v-bind="region" color-interpolation-filters="sRGB" v-html="filter" />
        <filter v-else :id="id" filterUnits="userSpaceOnUse" v-bind="region" color-interpolation-filters="sRGB">
          <LiquidFilter :blur="blur" :contrast="contrast" :shadows="svgShadows" :waviness="waviness" :waviness-freq="wavinessFreq" />
        </filter>
      </defs>
      <g :id="`${id}-sil`" ref="silhouette" :filter="`url(#${id})`" :style="{ fill }" />
    </svg>
    <!-- Dissolving pictures paint above the content, masked to where there is liquid -->
    <svg aria-hidden="true" focusable="false" data-gooey-overlay="" :style="[LAYER, { zIndex: 9999 }]">
      <defs>
        <!-- By alpha: by luminance a dark fill would hide the pictures -->
        <mask :id="`${id}-meltmask`" maskUnits="userSpaceOnUse" v-bind="region" style="mask-type: alpha">
          <use :href="`#${id}-sil`" />
        </mask>
      </defs>
      <g :mask="`url(#${id}-meltmask)`"><g ref="overlay" /></g>
    </svg>
    <slot />
    <LiquidMeltLayer />
  </div>
</template>
