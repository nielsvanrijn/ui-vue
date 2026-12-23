<script lang="ts">
/** Nine cells row by row: 0/1 or booleans, or a string where "1" or "#" is on */
export type PixelCells = ArrayLike<number | boolean> | string

const ALL = '111111111'
</script>

<script setup lang="ts">
import { computed } from 'vue'

// The 3×3 agent mark the agent items share; a wave of fading cells while it works
const props = withDefaults(defineProps<{
  /** Nine cells row by row – all on when left out */
  cells?: PixelCells
  /** Cell colour – any CSS colour; left out, the text colour */
  color?: string
  /** Edge of the box in px, with the grid in its middle; left out, the box hugs the grid */
  size?: number
  /** Edge of one cell in px – 3/16 of `size`, or 3 */
  cell?: number
  /** Space between cells in px – half a cell */
  gap?: number
  /** Corner radius of a cell in px – a quarter cell */
  radius?: number
  /** Cells fade in a wave, as while the agent works */
  twinkle?: boolean
  /** While twinkling, every cell lights and joins the wave */
  twinkleAll?: boolean
  /** Lowest opacity of the twinkle */
  dim?: number
  /** Length of one twinkle in ms */
  duration?: number
  /** Delay per step of the wave in ms; negative runs the wave the other way */
  stagger?: number
  /** Wave order: diagonal from the top left, or cell by cell */
  order?: 'diagonal' | 'reading'
  /** Timing function of the twinkle */
  easing?: string
  /** Opacity of the off cells while twinkling */
  offOpacity?: number
  /** Off cells twinkle too, between `offOpacity` and `dim` */
  offTwinkle?: boolean
  /** CSS transition of cells turning on or off, e.g. "opacity 240ms ease" */
  transition?: string
}>(), {
  cells: ALL,
  color: undefined,
  dim: 0.2,
  duration: 1200,
  stagger: 120,
  order: 'diagonal',
  easing: 'ease-in-out',
  offOpacity: 0,
})

const sq = computed(() => props.cell ?? (props.size ? (props.size * 3) / 16 : 3))

const items = computed(() => Array.from({ length: 9 }, (_, i) => {
  const c = props.cells[i]
  const lit = c === 1 || c === true || c === '1' || c === '#' || (props.twinkle && props.twinkleAll)
  const base = lit ? 1 : props.twinkle ? props.offOpacity : 0
  if (!props.twinkle || !(lit || props.offTwinkle)) return { moving: false, style: { opacity: base } }
  const step = props.order === 'reading' ? i : (i % 3) + Math.floor(i / 3)
  return { moving: true, style: { 'opacity': base, '--pxmk-from': base, 'animationDelay': `${step * props.stagger}ms` } }
}))

const boxStyle = computed(() => ({
  'color': props.color,
  'width': props.size ? `${props.size}px` : undefined,
  'height': props.size ? `${props.size}px` : undefined,
  'gridTemplateColumns': `repeat(3, ${sq.value}px)`,
  'gridAutoRows': `${sq.value}px`,
  'gap': `${props.gap ?? sq.value / 2}px`,
  '--pxmk-r': `${props.radius ?? sq.value / 4}px`,
  '--pxmk-dim': props.dim,
  '--pxmk-dur': `${props.duration}ms`,
  '--pxmk-ease': props.easing,
  '--pxmk-tr': props.transition,
}))
</script>

<template>
  <span class="pxmk" :style="boxStyle" aria-hidden="true">
    <i v-for="(c, i) in items" :key="i" :data-moving="c.moving || undefined" :style="c.style" />
  </span>
</template>

<style>
.pxmk {
  display: inline-grid;
  flex-shrink: 0;
  place-content: center;
}
.pxmk i {
  border-radius: var(--pxmk-r);
  background: currentColor;
  transition: var(--pxmk-tr, none);
}
.pxmk i[data-moving] {
  animation: pxmk-twinkle var(--pxmk-dur) var(--pxmk-ease) infinite both;
}
@keyframes pxmk-twinkle {
  0%, 100% { opacity: var(--pxmk-from); }
  50% { opacity: var(--pxmk-dim); }
}
@media (prefers-reduced-motion: reduce) {
  .pxmk i[data-moving] { animation: none; }
}
</style>
