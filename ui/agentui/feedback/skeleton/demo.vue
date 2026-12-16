<script setup lang="ts">
import { ref } from 'vue'
import Skeleton from './Skeleton.vue'
import SkeletonLoading from './SkeletonLoading.vue'

// Each run's mark is a 3×3 dot pattern in its agent's color
const runs = [
  { title: 'Summarize competitor pricing pages', meta: 'Research agent · 14 sources', time: '2m', color: 'rgba(0, 96, 226, 0.78)', dots: '111010101' },
  { title: 'Triage new support tickets', meta: 'Support agent · 23 tickets', time: '8m', color: 'rgba(166, 81, 240, 0.85)', dots: '000101111' },
  { title: 'Review pull request #482', meta: 'Code agent · 6 files', time: '21m', color: 'rgba(19, 179, 160, 0.9)', dots: '010111101' },
  { title: 'Draft the weekly product digest', meta: 'Writer agent · 1 draft', time: '1h', color: 'rgba(242, 138, 46, 0.9)', dots: '010101111' },
  { title: 'Sync CRM contacts', meta: 'Ops agent · 312 records', time: '3h', color: 'rgba(95, 200, 138, 0.95)', dots: '111010101' },
]
const widths = [[212, 136], [164, 124], [176, 104], [196, 112], [128, 128]]
const loading = ref(true)
</script>

<template>
  <section class="skd mx-auto w-full max-w-105" aria-label="Recent runs">
    <header class="skd-head">
      <h3 class="skd-heading">
        Recent runs
      </h3>
      <div class="skd-toggle" role="group" aria-label="Preview state">
        <button type="button" :aria-pressed="!loading" @click="loading = false">
          Data
        </button>
        <button type="button" :aria-pressed="loading" @click="loading = true">
          Loading
        </button>
      </div>
    </header>

    <SkeletonLoading v-if="loading" label="Loading runs" class="skd-list">
      <div v-for="([title, meta], i) in widths" :key="i" class="skd-row">
        <Skeleton class="mt-0.5" :width="16" :height="16" :radius="4" />
        <span class="grid">
          <Skeleton class="skd-title" :width="title" :height="10" line />
          <Skeleton class="skd-meta" :width="meta" :height="8" line />
        </span>
        <span class="skd-time">
          <Skeleton class="ml-auto" :width="20" :height="8" line />
        </span>
      </div>
    </SkeletonLoading>
    <div v-else class="skd-list">
      <div v-for="run in runs" :key="run.title" class="skd-row">
        <span class="skd-mark" aria-hidden="true">
          <i v-for="(d, k) in run.dots" :key="k" :style="{ background: run.color, opacity: d === '1' ? 1 : 0 }" />
        </span>
        <span class="grid min-w-0">
          <span class="skd-title truncate">{{ run.title }}</span>
          <span class="skd-meta truncate">{{ run.meta }}</span>
        </span>
        <span class="skd-time">{{ run.time }}</span>
      </div>
    </div>
  </section>
</template>

<style>
.skd {
  --skd-fg: rgba(0, 0, 0, 0.88);
  --skd-muted: rgba(0, 0, 0, 0.45);
  --skd-dimmed: rgba(0, 0, 0, 0.35);
  --skd-rule: rgba(0, 0, 0, 0.06);
  --skd-track: rgba(0, 0, 0, 0.04);
  --skd-thumb: #fff;
  --skd-thumb-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px 0 rgba(0, 0, 0, 0.08);
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .skd {
  --skd-fg: rgba(255, 255, 255, 0.9);
  --skd-muted: rgba(255, 255, 255, 0.46);
  --skd-dimmed: rgba(255, 255, 255, 0.34);
  --skd-rule: rgba(255, 255, 255, 0.08);
  --skd-track: rgba(255, 255, 255, 0.06);
  --skd-thumb: rgba(255, 255, 255, 0.12);
  --skd-thumb-shadow: none;
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.skd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 10px 0 16px;
  box-shadow: inset 0 -0.5px 0 var(--skd-rule);
}
.skd-heading { font-size: 13px; font-weight: 500; line-height: 20px; color: var(--skd-fg); }
.skd-toggle { display: flex; gap: 2px; padding: 2px; border-radius: 8px; background: var(--skd-track); }
.skd-toggle button {
  height: 24px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  color: var(--skd-muted);
  cursor: pointer;
}
.skd-toggle button[aria-pressed="true"] { background: var(--skd-thumb); color: var(--skd-fg); box-shadow: var(--skd-thumb-shadow); }
.skd-toggle button:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.skd-list { padding: 4px 0; }
.skd-row {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto;
  column-gap: 12px;
  padding: 10px 16px;
}
.skd-row + .skd-row { box-shadow: inset 0 0.5px 0 var(--skd-rule); }
.skd-title { font-size: 13px; line-height: 20px; color: var(--skd-fg); }
.skd-meta { font-size: 12px; line-height: 16px; color: var(--skd-muted); }
.skd-time { display: flex; justify-content: flex-end; min-width: 24px; padding-top: 2px; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--skd-dimmed); }
.skd-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; place-content: center; width: 16px; height: 16px; margin-top: 2px; }
.skd-mark i { width: 3px; height: 3px; border-radius: 0.75px; }
</style>
