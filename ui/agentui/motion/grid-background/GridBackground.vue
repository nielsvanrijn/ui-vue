<script lang="ts">
export type GridDirection = 'up' | 'down' | 'left' | 'right' | 'diagonal'

const offsets: Record<GridDirection, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
  diagonal: [-1, 1],
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

export interface GridBackgroundProps {
  /** Cell size in px */
  size?: number
  /** Line colour; defaults to a faint black, or a faint white in dark mode */
  color?: string
  /** Seconds per cell; 0 keeps the grid still */
  speed?: number
  /** Drift direction; "diagonal" runs from top right to bottom left */
  direction?: GridDirection
  /** Uncover the grid with a circle growing from the centre when it first comes into view */
  reveal?: boolean
  /** Radius of the edge fade, in % of the distance to the corners */
  fade?: number
}

const props = withDefaults(defineProps<GridBackgroundProps>(), {
  size: 48,
  color: undefined,
  speed: 3,
  direction: 'diagonal',
  reveal: true,
  fade: 70,
})
defineSlots<{ default?: () => unknown }>()

const root = ref<HTMLElement>()
const shown = ref(!props.reveal)
let io: IntersectionObserver | undefined

onMounted(() => {
  const el = root.value
  if (!props.reveal || !el || typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shown.value = true
    return
  }
  io = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) {
      shown.value = true
      io?.disconnect()
    }
  }, { threshold: 0.2 })
  io.observe(el)
})
onBeforeUnmount(() => io?.disconnect())

const style = computed(() => {
  const [dx, dy] = offsets[props.direction] ?? offsets.diagonal
  return {
    '--gbg-size': `${props.size}px`,
    '--gbg-dx': `${dx * props.size}px`,
    '--gbg-dy': `${dy * props.size}px`,
    '--gbg-speed': `${Math.max(props.speed, 0)}s`,
    '--gbg-fade': `${props.fade}%`,
    ...(props.color ? { '--gbg-line': props.color } : {}),
  }
})
</script>

<template>
  <div
    ref="root"
    class="gbg"
    :style="style"
    :data-reveal="reveal ? '' : undefined"
    :data-shown="shown ? '' : undefined"
    :data-static="speed > 0 ? undefined : ''"
  >
    <div class="gbg-grid" aria-hidden="true">
      <div class="gbg-reveal">
        <div class="gbg-lines" />
      </div>
    </div>
    <div class="gbg-content">
      <slot />
    </div>
  </div>
</template>

<style>
@property --gbg-r {
  syntax: "<percentage>";
  inherits: false;
  initial-value: 0%;
}

.gbg {
  --gbg-color: rgba(0, 0, 0, 0.07);
  --gbg-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  isolation: isolate;
  overflow: hidden;
}
.dark .gbg { --gbg-color: rgba(255, 255, 255, 0.07); }

/* A still radial mask, so the drifting lines dissolve towards the sides */
.gbg-grid {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  mask-image: radial-gradient(ellipse at center, #000 20%, transparent var(--gbg-fade));
}

.gbg-reveal {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.gbg[data-reveal] .gbg-reveal {
  --gbg-r: 0%;
  mask-image: radial-gradient(circle farthest-corner at center, #000 var(--gbg-r), transparent calc(var(--gbg-r) + 12%));
}
.gbg[data-reveal][data-shown] .gbg-reveal {
  animation: gbg-reveal 1.6s var(--gbg-ease) forwards;
}

/* One cell larger on every side, so a shift by one cell loops seamlessly */
.gbg-lines {
  position: absolute;
  inset: calc(var(--gbg-size) * -1);
  background-image:
    linear-gradient(to right, var(--gbg-line, var(--gbg-color)) 1px, transparent 1px),
    linear-gradient(to bottom, var(--gbg-line, var(--gbg-color)) 1px, transparent 1px);
  background-size: var(--gbg-size) var(--gbg-size);
  animation: gbg-drift var(--gbg-speed) linear infinite;
}
.gbg[data-static] .gbg-lines { animation: none; }

.gbg-content {
  position: relative;
  z-index: 1;
  height: 100%;
}

@keyframes gbg-drift {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(var(--gbg-dx), var(--gbg-dy), 0); }
}
@keyframes gbg-reveal {
  from { --gbg-r: 0%; }
  to { --gbg-r: 100%; }
}

@media (prefers-reduced-motion: reduce) {
  .gbg-lines { animation: none; }
  .gbg[data-reveal] .gbg-reveal { mask-image: none; animation: none; }
}
</style>
