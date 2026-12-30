<script setup lang="ts">
// A band of light over a label that is already there; put it inside the positioned label. The band is a mask that slides
// over text standing still, so nothing is painted again while it runs. Set `--gloss` (colour) and `--gloss-ms` on it.
defineProps<{ text: string }>()
</script>

<template>
  <span class="gloss" aria-hidden="true"><span class="gloss-win"><span class="gloss-text" :data-text="text" /></span></span>
</template>

<style>
.gloss { position: absolute; inset: 0; overflow: hidden; color: var(--gloss); white-space: nowrap; pointer-events: none; }
.gloss-win {
  display: block;
  width: 300%;
  -webkit-mask-image: linear-gradient(90deg, transparent 38%, #000 50%, transparent 62%);
  mask-image: linear-gradient(90deg, transparent 38%, #000 50%, transparent 62%);
  animation: gloss-win var(--gloss-ms, 1600ms) linear infinite;
}
/* As wide as the label, so that both slide over the same distance */
.gloss-text { display: block; width: 33.3333%; animation: gloss-text var(--gloss-ms, 1600ms) linear infinite; }
.gloss-text::before { content: attr(data-text); }
@keyframes gloss-win { from { transform: translateX(-66.6667%); } to { transform: none; } }
@keyframes gloss-text { from { transform: translateX(200%); } to { transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .gloss { display: none; }
}
</style>
