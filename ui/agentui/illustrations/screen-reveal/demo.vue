<script setup lang="ts">
import { ref } from 'vue'
import DemoScreen, { type DemoPage } from './DemoScreen.vue'
import ScreenReveal from './ScreenReveal.vue'

const PAGES: { id: DemoPage, label: string, icon: string }[] = [
  { id: 'usage', label: 'Usage', icon: 'i-hugeicons-chart-line-data-01' },
  { id: 'overview', label: 'Overview', icon: 'i-hugeicons-dashboard-square-02' },
  { id: 'workflow', label: 'Workflow Builder', icon: 'i-hugeicons-workflow-square-03' },
  { id: 'run', label: 'Run Detail', icon: 'i-hugeicons-activity-03' },
  { id: 'board', label: 'Kanban Board', icon: 'i-hugeicons-kanban' },
]
const page = ref<DemoPage>('usage')
const plays = ref(0)
// The list of screens comes in as the camera settles
const settled = ref(false)
</script>

<template>
  <div class="srd stage-bleed">
    <div class="srd-list" :data-in="settled || undefined">
      <button v-for="p in PAGES" :key="p.id" type="button" :aria-pressed="page === p.id" @click="page = p.id">
        <UIcon :name="p.icon" />{{ p.label }}
      </button>
      <button type="button" class="srd-replay" @click="plays++">
        <UIcon name="i-hugeicons-reload" />Play again
      </button>
    </div>
    <ScreenReveal class="srd-frame" :replay-key="plays" @done="settled = true">
      <div class="srd-pad">
        <!-- Another screen fades in without the film -->
        <div :key="page" class="srd-screen">
          <DemoScreen :page="page" />
        </div>
      </div>
    </ScreenReveal>
  </div>
</template>

<style>
.srd { position: relative; height: 690px; overflow: hidden; }
.srd-list { position: absolute; top: 72px; left: 48px; z-index: 1; display: grid; gap: 2px; width: 176px; --icon-stroke: 1.5; }
.srd-list button { display: flex; align-items: center; gap: 9px; height: 32px; padding: 0 11px; border: 0; border-radius: 8px; background: none; color: var(--ui-text-muted); font-size: 13.5px; font-weight: 500; line-height: 20px; white-space: nowrap; cursor: pointer; opacity: 0; transition: background-color 140ms ease, color 140ms ease; }
.srd-list button:hover { color: var(--ui-text-highlighted); }
.srd-list button[aria-pressed="true"] { background: color-mix(in srgb, var(--ui-text-highlighted) 7%, transparent); color: var(--ui-text-highlighted); }
.srd-list button:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.srd-list :is(svg, .iconify) { flex: none; width: 15px; height: 15px; }
.srd-list[data-in] button { opacity: 1; animation: srd-item 450ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.srd-list[data-in] button:nth-child(2) { animation-delay: 50ms; }
.srd-list[data-in] button:nth-child(3) { animation-delay: 100ms; }
.srd-list[data-in] button:nth-child(4) { animation-delay: 150ms; }
.srd-list[data-in] button:nth-child(5) { animation-delay: 200ms; }
.srd-list[data-in] button:nth-child(6) { animation-delay: 250ms; }
.srd-list .srd-replay { margin-top: 10px; color: var(--ui-text-dimmed); font-weight: 400; }
/* The screen runs out into the page on the right and at the bottom */
.srd-frame { position: absolute; inset: 0 0 0 200px; mask-image: linear-gradient(90deg, #000 50%, transparent 97%), linear-gradient(#000 48%, transparent 94%); mask-composite: intersect; }
.srd-pad { box-sizing: border-box; height: 100%; padding: 72px 0 0 65px; }
.srd-screen { width: max-content; zoom: 0.8056; animation: srd-swap 350ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes srd-swap { from { opacity: 0; transform: translateY(6px); } }
@keyframes srd-item { from { opacity: 0; filter: blur(5px); transform: translateX(-16px); } }
/* Phones: the screens as a row on top */
@media (max-width: 860px) {
  .srd { height: 470px; }
  .srd-list { top: 60px; right: 0; left: 0; display: flex; width: auto; padding-inline: 44px 16px; overflow-x: auto; scrollbar-width: none; }
  .srd-list .srd-replay { margin-top: 0; }
  .srd-frame { inset: 92px 0 0; }
  .srd-pad { padding: 24px 0 0 44px; }
  .srd-screen { zoom: 0.5; }
}
@media (prefers-reduced-motion: reduce) {
  .srd-screen, .srd-list[data-in] button { animation: none; }
}
</style>
