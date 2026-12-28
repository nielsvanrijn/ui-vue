<script lang="ts">
export interface TerrainPeak {
  id: string
  x: number
  y: number
  power: number
  /** Size of the marker it rises under */
  size: number
}

export interface TerrainBox { x: number, y: number, w: number, h: number }
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import Topography from '../../effects/topography/Topography.vue'

/** A contour map of a fixed size whose peaks follow `peaks`; what is in the slot sits on it in map px */
const props = withDefaults(defineProps<{
  width: number
  height: number
  seed: number
  density?: number
  peaks?: TerrainPeak[]
  /** Places the contours bend round */
  clear?: TerrainBox[]
  survey?: boolean
}>(), {
  density: 18,
  peaks: () => [],
  clear: () => [],
  survey: true,
})

const map = useTemplateRef<InstanceType<typeof Topography>>('map')
const marks = new Map<string, Element>()

function raise() {
  map.value?.release()
  for (const peak of props.peaks) {
    map.value?.trigger(undefined, { preset: 'rise', target: marks.get(peak.id), hold: true, intensity: peak.power })
  }
}

let drawn: MutationObserver | undefined
onMounted(() => {
  // The canvas gets its size with the first drawing; before that there is no land to raise
  drawn = new MutationObserver(() => {
    drawn?.disconnect()
    raise()
  })
  drawn.observe(map.value!.$el.querySelector('canvas')!, { attributes: true, attributeFilter: ['width'] })
})
onBeforeUnmount(() => drawn?.disconnect())
watch(() => props.peaks.map(p => p.id).join(), () => nextTick(raise))
</script>

<template>
  <div class="hkt absolute top-0 left-0" :style="{ width: `${width}px`, height: `${height}px` }">
    <TransitionGroup name="hkt-shade">
      <span
        v-for="p in peaks"
        :key="p.id"
        class="hkt-shade absolute rounded-full"
        :style="{ left: `${p.x}px`, top: `${p.y}px`, width: `${150 + p.power * 90}px` }"
      />
    </TransitionGroup>
    <Topography ref="map" :survey="survey" :seed="seed" :density="density" :speed="0" :line-width="1" color="var(--hk-ink)" clear="[data-hkt-clear]" class="size-full">
      <div class="invisible absolute inset-0" aria-hidden="true">
        <span
          v-for="p in peaks"
          :key="p.id"
          :ref="el => { if (el) marks.set(p.id, el as Element); else marks.delete(p.id) }"
          class="absolute"
          :style="{ left: `${p.x - p.size / 2}px`, top: `${p.y - p.size / 2}px`, width: `${p.size}px`, height: `${p.size}px` }"
        />
        <span v-for="(b, i) in clear" :key="i" data-hkt-clear class="absolute" :style="{ left: `${b.x}px`, top: `${b.y}px` }">
          <span class="block" :style="{ width: `${b.w}px`, height: `${b.h}px` }" />
        </span>
      </div>
      <slot />
    </Topography>
  </div>
</template>

<style>
.hkt-shade {
  aspect-ratio: 1;
  translate: -50% -50%;
  background: radial-gradient(closest-side, var(--hk-high), transparent);
}

.hkt-shade-enter-active { transition: opacity 1.4s ease-out, scale 1.8s cubic-bezier(0.2, 0.7, 0.2, 1); }
.hkt-shade-leave-active { transition: opacity 0.8s ease-out; }
.hkt-shade-enter-from { opacity: 0; scale: 0.4; }
.hkt-shade-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .hkt-shade-enter-from { scale: 1; }
}
</style>
