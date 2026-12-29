<script setup lang="ts">
import { computed } from 'vue'
import { MAIN_COLOR, ROW, checkState, lanePath, laneX, type GraphNode } from './pulls'

// One drawing beside all rows. Each pull request is a group on its own row, so a push moves them together
const props = defineProps<{
  nodes: GraphNode[]
  /** Ids that just came in: their lane draws up and their dot lands */
  fresh: Set<string>
  /** The stack under the pointer */
  lit?: string
  /** The row on top is the newest one: a bold ring */
  newest?: boolean
}>()

const main = computed(() => props.nodes.filter(n => n.lane === 0))
const mainPieces = computed(() => main.value.slice(0, -1).map((n, i) => ({ n, length: (main.value[i + 1]!.row - n.row) * ROW })))
// Outer lanes first, so a nearer one covers the stretch they share
const lanes = computed(() => props.nodes.filter(n => n.baseRow !== undefined).sort((a, b) => b.lane - a.lane))
const at = (n: GraphNode) => ({ transform: `translateY(${n.row * ROW + ROW / 2}px)` })
const color = (n: GraphNode) => (n.pr.state === 'closed' ? 'var(--as-muted)' : n.color)
const faded = (n: GraphNode) => (props.lit !== undefined && props.lit !== n.stack) || undefined
</script>

<template>
  <svg class="prs-graph" :height="nodes.length * ROW" width="58" aria-hidden="true">
    <g v-for="m in mainPieces" :key="`m${m.n.pr.id}`" class="prs-g" :style="at(m.n)">
      <path :d="`M${laneX(0)} 0V${m.length}`" :stroke="MAIN_COLOR" />
    </g>
    <g v-for="n in lanes" :key="`l${n.pr.id}`" class="prs-g" :data-faded="faded(n)" :data-fresh="fresh.has(n.pr.id) || undefined" :style="at(n)">
      <path :d="lanePath(n)" :stroke="n.color" class="prs-lane" :data-draft="n.pr.state === 'draft' || undefined" :pathLength="fresh.has(n.pr.id) ? 1 : undefined" />
      <path v-if="fresh.has(n.pr.id)" :d="lanePath(n)" :stroke="n.color" class="prs-spark" pathLength="1" />
    </g>
    <g v-for="n in nodes" :key="n.pr.id" class="prs-g" :data-faded="faded(n)" :data-fresh="fresh.has(n.pr.id) || undefined" :style="{ ...at(n), color: color(n) }">
      <g class="prs-dot" :style="{ transformOrigin: `${laneX(n.lane)}px 0` }">
        <template v-if="newest && n.row === 0">
          <circle v-if="checkState(n.pr) === 'running'" :cx="laneX(n.lane)" r="8.5" class="prs-halo prs-breathe" :style="{ transformOrigin: `${laneX(n.lane)}px 0` }" />
          <circle :cx="laneX(n.lane)" r="3.9" class="prs-ring" stroke-width="2.2" />
        </template>
        <template v-else>
          <circle :cx="laneX(n.lane)" r="6" class="prs-halo" />
          <circle v-if="n.pr.state === 'draft'" :cx="laneX(n.lane)" r="2.4" class="prs-ring" stroke-width="1.4" />
          <circle v-else :cx="laneX(n.lane)" r="3" fill="currentColor" />
        </template>
      </g>
    </g>
  </svg>
</template>

<style>
.prs-graph { position: absolute; inset-block-start: 0; inset-inline-start: 0; z-index: 1; overflow: visible; pointer-events: none; }
.prs-graph:dir(rtl) { transform: scaleX(-1); }
.prs-graph path { fill: none; stroke-width: 1.5; }
.prs-g { transition: opacity 160ms; }
.prs-g[data-faded] { opacity: 0.35; }
.prs-lane[data-draft] { stroke-dasharray: 3 3; }
.prs-halo { fill: color-mix(in srgb, currentColor 20%, var(--as-main)); }
.prs-ring { fill: var(--as-main); stroke: currentColor; }
.prs-breathe { animation: prs-breathe 1.8s ease-in-out infinite; }
@keyframes prs-breathe { 50% { transform: scale(0.68); opacity: 0.4; } }

/* Only while a row comes in: otherwise a filter would slide the whole graph */
[data-pushing] .prs-g { transition: opacity 160ms, transform 260ms var(--as-ease); }
.prs-g[data-fresh] { transition: none !important; }
.prs-g[data-fresh] .prs-lane { stroke-dasharray: 1; animation: prs-draw 460ms 240ms cubic-bezier(0.45, 0, 0.35, 1) backwards; }
@keyframes prs-draw { from { stroke-dashoffset: 1; } }
.prs-spark { stroke-dasharray: 0.12 2; stroke-linecap: round; opacity: 0; filter: brightness(1.7) drop-shadow(0 0 3px currentColor); animation: prs-spark 460ms 240ms cubic-bezier(0.45, 0, 0.35, 1); }
@keyframes prs-spark { from { stroke-dashoffset: 0.12; opacity: 1; } 85% { opacity: 1; } to { stroke-dashoffset: -0.92; opacity: 0; } }
.prs-g[data-fresh] .prs-dot { animation: prs-land 340ms 640ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards; }
@keyframes prs-land { from { opacity: 0; transform: scale(0); } }
@media (prefers-reduced-motion: reduce) {
  .prs-g, [data-pushing] .prs-g { transition: none; }
  .prs-breathe, .prs-g[data-fresh] :is(.prs-lane, .prs-dot) { animation: none; }
  .prs-spark { display: none; }
}
</style>
