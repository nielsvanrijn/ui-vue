<script setup lang="ts">
import { computed, ref } from 'vue'
import Rating, { type RatingValue } from './Rating.vue'

const WORDS = ['Poor', 'Fair', 'Good', 'Great', 'Excellent']
const helpful = ref<RatingValue>(null)
const stars = ref<RatingValue>(4)
const word = computed(() => (typeof stars.value === 'number' ? WORDS[stars.value - 1] : ''))
</script>

<template>
  <div class="rtgd-stage grid min-h-[400px] place-items-center">
    <section class="rtgd-card w-full max-w-[400px]">
      <div class="grid gap-2 px-4 pt-3.5 pb-2.5">
        <div class="flex items-center gap-2">
          <span class="grid size-4 shrink-0 grid-cols-3 place-content-center gap-[1.5px] p-0.5" aria-hidden="true">
            <i v-for="n in 9" :key="n" class="rtgd-dot" :class="[4, 6, 8].includes(n) && 'opacity-0'" />
          </span>
          <span class="rtgd-strong font-medium">Research agent</span>
          <span class="rtgd-faint text-xs">2m</span>
        </div>
        <p class="rtgd-text m-0">
          Three of the five competitors raised prices this quarter, by 8 to 15%. Linear and Height moved seats to annual billing only; the others kept monthly plans.
        </p>
        <div class="-me-1 flex h-7 items-center gap-3">
          <span class="rtgd-muted flex-1 text-xs" aria-live="polite">{{ helpful ? 'Thanks – this helps the agent learn' : 'Was this helpful?' }}</span>
          <Rating v-model="helpful" variant="thumbs" size="sm" />
        </div>
      </div>
      <div class="rtgd-row flex items-center gap-3 px-4 py-3.5">
        <span id="rtgd-run" class="rtgd-strong flex-1 font-medium">Rate this run</span>
        <Rating v-model="stars" aria-labelledby="rtgd-run" />
        <span class="rtgd-muted w-16 text-right text-xs" aria-live="polite">{{ word }}</span>
      </div>
      <div class="rtgd-row rtgd-muted flex h-10 items-center gap-2 px-4 text-xs">
        <Rating :model-value="4.5" read-only size="sm" />
        <span><b class="rtgd-ink font-medium">4.5</b> · 2,184 runs rated</span>
      </div>
    </section>
  </div>
</template>

<style>
.rtgd-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; font-size: 13px; line-height: 20px; }
.rtgd-card {
  border-radius: 10px;
  background: #fff;
  color: rgba(0, 0, 0, 0.88);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.rtgd-row { box-shadow: inset 0 0.5px 0 rgba(0, 0, 0, 0.06); }
.rtgd-dot { display: block; width: 3px; height: 3px; border-radius: 0.75px; background: rgba(0, 96, 226, 0.78); }
.rtgd-strong { color: #000; }
.rtgd-ink { color: rgba(0, 0, 0, 0.88); }
.rtgd-text { color: rgba(0, 0, 0, 0.61); }
.rtgd-muted { color: rgba(0, 0, 0, 0.45); }
.rtgd-faint { color: rgba(0, 0, 0, 0.3); }
.dark .rtgd-card { background: #141416; color: rgba(255, 255, 255, 0.9); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4); }
.dark .rtgd-row { box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.08); }
.dark .rtgd-dot { background: rgba(77, 141, 255, 0.85); }
.dark .rtgd-strong { color: #fff; }
.dark .rtgd-ink { color: rgba(255, 255, 255, 0.9); }
.dark .rtgd-text { color: rgba(255, 255, 255, 0.62); }
.dark .rtgd-muted { color: rgba(255, 255, 255, 0.46); }
.dark .rtgd-faint { color: rgba(255, 255, 255, 0.3); }
</style>
