<script lang="ts">
import type { CornerRadii } from './geometry'
import type { ImageMeltOptions } from './imageMelt'
import type { Transition } from './spring'
import type { BendTuning, DissolveOptions, LiquidEffect, MorphTuning, MoveTuning } from './tuning'

export interface LiquidItemProps {
  effect?: LiquidEffect
  morph?: MorphTuning
  move?: MoveTuning
  bend?: BendTuning
  /** Tuning of `effect="melt"`, and its picture when there is no `<img>` in the item */
  melt?: ImageMeltOptions & { src?: string }
  /** Pictures in the item melt into a neighbour they touch: `true`, 0 to 1, or all options */
  dissolve?: boolean | number | DissolveOptions
  /** Position in px: the item and its liquid move there together. Leave these out to move the element yourself */
  x?: number
  y?: number
  scale?: number
  /** Spring preset, spring values, or `{ duration, ease }` for x, y and scale */
  transition?: Transition
  /** Delay of that transition in ms */
  delay?: number
  /** The liquid follows the element's rendered box, for elements you move or transition yourself.
   *  Implied by `morph.shape`, `dissolve`, `move` and `bend` */
  observe?: boolean
  /** Overrides the measured border radius */
  radius?: number | CornerRadii
}
</script>

<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import LiquidMelt from './LiquidMelt.vue'
import LiquidMirrored from './LiquidMirrored.vue'
import LiquidObserved from './LiquidObserved.vue'
import { bendOptions, dissolveOptions, morphOptions, moveOptions } from './tuning'

const props = withDefaults(defineProps<LiquidItemProps>(), {
  effect: 'morph',
  morph: undefined,
  move: undefined,
  bend: undefined,
  melt: undefined,
  dissolve: undefined,
  x: 0,
  y: 0,
  scale: 1,
  transition: 'smooth',
  delay: 0,
  observe: undefined,
  radius: undefined,
})

defineSlots<{
  /** One element: the liquid takes its size and corners, so leave its background transparent */
  default?: () => unknown
}>()

const observed = computed(() => {
  if (props.effect === 'bend') return { move: bendOptions(props.bend) }
  if (props.effect === 'move') return { move: moveOptions(props.move) }
  const contact = dissolveOptions(props.dissolve)
  if (!props.observe && !props.morph?.shape && !contact) return null
  return {
    evolve: props.morph?.shape ? morphOptions(props.morph) : undefined,
    contact,
    blobInset: props.morph?.advanced?.blobInset,
    bridgeGrow: props.morph?.advanced?.bridgeGrow,
  }
})

if (process.env.NODE_ENV !== 'production') {
  watchEffect(() => {
    if (props.effect === 'move' && props.dissolve) console.warn('[gooey] `dissolve` is ignored with effect="move": the liquid trails the element, so the melt would not line up with it.')
  })
}
</script>

<template>
  <LiquidMelt v-if="effect === 'melt'" :melt="melt">
    <slot />
  </LiquidMelt>
  <LiquidObserved v-else-if="observed" v-bind="observed" :radius="radius">
    <slot />
  </LiquidObserved>
  <LiquidMirrored v-else :x="x" :y="y" :scale="scale" :transition="transition" :delay="delay" :radius="radius">
    <slot />
  </LiquidMirrored>
</template>
