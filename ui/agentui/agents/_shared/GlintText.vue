<script setup lang="ts">
// Text with a band of light or shade running through it. The band is a mask that slides over text standing still, so
// nothing is painted again while it runs. The text has one colour; the mask makes it weaker outside or inside the band:
//   --glint-base, --glint-band    strength outside and inside the band
//   --glint-edge                  half the width of the band, as a share of one stretch
//   --glint-size                  length of one stretch, in widths of the text (at most 3)
//   --glint-from, --glint-to      where the first stretch starts, in widths of the text: from -5 to 0
//   --glint-ms, --glint-ease
defineProps<{
  /** Stands in a line of text, on its baseline */
  inline?: boolean
}>()
</script>

<template>
  <span class="glint" :data-inline="inline || undefined"><span class="glint-win"><span class="glint-text"><slot /></span></span></span>
</template>

<style>
.glint { display: block; width: fit-content; max-width: 100%; overflow: hidden; white-space: nowrap; }
.glint-win {
  --glint-a: rgb(0 0 0 / var(--glint-base, 1));
  --glint-mask: linear-gradient(var(--glint-angle, 90deg), var(--glint-a) calc(50% - var(--glint-edge, 12%)), rgb(0 0 0 / var(--glint-band, 1)) 50%, var(--glint-a) calc(50% + var(--glint-edge, 12%))) 0 0 / calc(100% * var(--glint-size, 2.5) / 6) 100% repeat-x;
  display: block;
  width: 600%;
  -webkit-mask: var(--glint-mask);
  mask: var(--glint-mask);
  animation: glint-win var(--glint-ms, 2200ms) var(--glint-ease, linear) infinite;
}
.glint-text { display: block; width: calc(100% / 6); overflow: hidden; text-overflow: ellipsis; animation: glint-text var(--glint-ms, 2200ms) var(--glint-ease, linear) infinite; }
/* clip, not hidden: hidden would lift the text off the baseline */
.glint[data-inline], .glint[data-inline] .glint-text { overflow: clip; }
.glint[data-inline] { display: inline-block; }
@keyframes glint-win { from { transform: translateX(calc(var(--glint-from, -1.5) * 100% / 6)); } to { transform: translateX(calc(var(--glint-to, 0) * 100% / 6)); } }
@keyframes glint-text { from { transform: translateX(calc(var(--glint-from, -1.5) * -100%)); } to { transform: translateX(calc(var(--glint-to, 0) * -100%)); } }
@media (prefers-reduced-motion: reduce) {
  .glint-win, .glint-text { animation: none; transform: none; }
  .glint-win { -webkit-mask: none; mask: none; opacity: var(--glint-base, 1); }
}
</style>
