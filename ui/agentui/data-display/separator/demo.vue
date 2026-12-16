<script setup lang="ts">
import Separator from './Separator.vue'

const groups = [
  {
    label: 'Today',
    runs: [
      { name: 'Sync invoices to billing-api', meta: '14:02 · 3m 12s' },
      { name: 'Draft replies for 14 tickets', meta: '11:40 · 58s' },
    ],
  },
  {
    label: 'Earlier',
    runs: [
      { name: 'Weekly usage report', meta: 'Mon · 4m 05s' },
      { name: 'Migrate webhooks to v2', meta: 'Sun · failed' },
    ],
  },
]
</script>

<template>
  <section class="sepd mx-auto w-full max-w-100" aria-label="Run history">
    <div class="flex h-12 items-center justify-between gap-3 px-4">
      <span class="sepd-title">Run history</span>
      <span class="sepd-meta flex items-center gap-2">
        <span>12 runs</span>
        <Separator orientation="vertical" />
        <span>1 failed</span>
        <Separator orientation="vertical" />
        <span>41 min</span>
      </span>
    </div>
    <Separator />
    <div v-for="group in groups" :key="group.label" class="pt-2.5">
      <Separator :label="group.label" :decorative="false" class="px-4 pb-1" />
      <ul>
        <li v-for="run in group.runs" :key="run.name" class="flex h-10 items-center justify-between gap-4 px-4">
          <span class="sepd-name truncate">{{ run.name }}</span>
          <span class="sepd-meta shrink-0">{{ run.meta }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style>
.sepd {
  --sepd-fg: rgba(0, 0, 0, 0.88);
  --sepd-title: rgba(0, 0, 0, 0.61);
  --sepd-muted: rgba(0, 0, 0, 0.45);
  padding-bottom: 6px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .sepd {
  --sepd-fg: rgba(255, 255, 255, 0.9);
  --sepd-title: rgba(255, 255, 255, 0.62);
  --sepd-muted: rgba(255, 255, 255, 0.45);
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.sepd-title { font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--sepd-title); }
.sepd-meta { font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--sepd-muted); }
.sepd-name { font-size: 13px; line-height: 20px; color: var(--sepd-fg); }
</style>
