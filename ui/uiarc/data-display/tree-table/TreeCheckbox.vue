<script setup lang="ts">
/** Checkbox of the tree table: the check and the dash share three points, so one turns into the other */
defineProps<{ state: boolean | 'mixed' }>()
</script>

<template>
  <button type="button" role="checkbox" tabindex="-1" :aria-checked="state" class="arc-tt-check relative grid size-9.5 flex-none cursor-pointer place-items-center rounded-[14px] pointer-coarse:size-11">
    <span class="arc-tt-box relative block size-4.5 rounded-[5px] border border-accented bg-default" aria-hidden="true">
      <span class="arc-tt-fill absolute -inset-px rounded-[inherit]" />
      <svg class="absolute -inset-px size-4.5 overflow-visible" viewBox="0 0 18 18" fill="none">
        <path class="arc-tt-mark" :d="state === 'mixed' ? 'M4.75 9 L9 9 L13.25 9' : 'M4.25 9.25 L7.25 12.25 L13.75 5.75'" pathLength="1" stroke="#fff" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
  </button>
</template>

<style>
.arc-tt-check { outline: none; -webkit-tap-highlight-color: transparent; }
.arc-tt-check:focus-visible .arc-tt-box { outline: 2px solid color-mix(in oklab, var(--arc-link) 72%, transparent); outline-offset: 2px; }
.arc-tt-box { transition: border-color 0.14s var(--arc-ease-standard), scale 0.24s var(--arc-ease-spring); }
.arc-tt-check:active .arc-tt-box { scale: 0.95; }
.arc-tt-fill { background: var(--arc-accent); opacity: 0; scale: 0.85; transition: opacity 0.14s var(--arc-ease-standard), scale 0.25s var(--arc-ease-spring); }
.arc-tt-mark { stroke-dasharray: 1; stroke-dashoffset: 1; opacity: 0; transition: d 0.37s var(--arc-ease-spring), stroke-dashoffset 0.25s var(--arc-ease-spring), opacity 0.14s var(--arc-ease-standard); }
.arc-tt-check:not([aria-checked='false']) .arc-tt-box { border-color: var(--arc-accent); }
.arc-tt-check:not([aria-checked='false']) .arc-tt-fill { opacity: 1; scale: 1; }
.arc-tt-check:not([aria-checked='false']) .arc-tt-mark { stroke-dashoffset: 0; opacity: 1; }
@media (hover: hover) and (pointer: fine) {
  .arc-tt-check[aria-checked='false']:hover .arc-tt-box { border-color: var(--ui-text-muted); }
}
@media (prefers-reduced-motion: reduce) {
  .arc-tt-box, .arc-tt-fill, .arc-tt-mark { transition: none; }
}
</style>
