<script setup lang="ts">
// Looks like a UPageCard; the short classes keep a page with hundreds of cards small.
// Both stills are in the markup and the html class picks one, so a static build shows the right one at once.
const props = defineProps<{ entry: CatalogEntry }>()
const baseURL = useRuntimeConfig().app.baseURL
const preview = computed(() => previewOf(props.entry, baseURL))
</script>

<template>
  <article class="itc" :class="{ 'itc-text': !preview }">
    <div v-if="preview" class="itc-pic">
      <img :src="preview.light" alt="" class="itc-light" loading="lazy" decoding="async">
      <img :src="preview.dark" alt="" class="itc-dark" loading="lazy" decoding="async">
    </div>
    <span v-if="entry.tier === 'pro'" class="itc-tier">Own build</span>
    <NuxtLink :to="`/${entry.collection}/${entry.slug}`" class="itc-link">{{ entry.name }}</NuxtLink>
    <p :class="preview ? 'sr-only' : 'itc-desc'">{{ entry.description }}</p>
  </article>
</template>

<style>
.itc {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 8px;
  border-radius: 8px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  transition: background-color 150ms cubic-bezier(0.4, 0, 0.2, 1);
}
.itc:has(.itc-link:focus-visible) { outline: 3px solid color-mix(in oklab, var(--ui-primary) 25%, transparent); box-shadow: 0 0 0 1px var(--ui-primary); }
.itc-pic { width: 100%; margin-bottom: 12px; overflow: hidden; border-radius: 6px; background: var(--aui-stage); box-shadow: 0 0 0 1px var(--ui-border); }
.itc-pic img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; transition: transform 300ms cubic-bezier(0, 0, 0.2, 1); }
.itc-dark, .dark .itc-light { display: none; }
.dark .itc-dark { display: block; }
.itc-tier {
  margin: 0 6px 6px;
  padding: 4px 6px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 12px;
  font-weight: 500;
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
}
.itc-link { margin: 0 6px 6px; font-size: 16px; line-height: 24px; font-weight: 600; text-wrap: pretty; color: var(--ui-text-highlighted); outline: none; }
/* The whole card is the link */
.itc-link::after { content: ""; position: absolute; inset: 0; border-radius: inherit; }
.itc-text { padding: 16px; }
.itc-text .itc-tier { margin: 0 0 10px; }
.itc-text .itc-link { margin: 0; }
.itc-desc { margin-top: 4px; font-size: 15px; line-height: 24px; text-wrap: pretty; color: var(--ui-text-muted); }
@media (min-width: 640px) {
  .itc-text { padding: 24px; }
}
@media (hover: hover) {
  .itc:hover { background: color-mix(in oklab, var(--ui-bg-elevated) 50%, transparent); }
  .itc:hover img { transform: scale(1.025); }
}
</style>
