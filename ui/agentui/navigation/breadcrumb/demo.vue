<script setup lang="ts">
import Breadcrumb, { type BreadcrumbItem } from './Breadcrumb.vue'

const run = 'Run #4821 · Summarise Q3 support tickets and draft a fix plan for the export timeout'
const trail: BreadcrumbItem[] = [
  { label: 'Acme', href: '#', icon: 'i-lucide-layout-grid-circles' },
  { label: 'Agents', href: '#' },
  { label: 'Research bot', href: '#' },
  { label: 'Runs', href: '#' },
  { label: run },
]
</script>

<template>
  <div class="bcrd">
    <section class="bcrd-card">
      <header class="bcrd-bar">
        <Breadcrumb :items="trail" />
      </header>
      <div class="bcrd-body">
        <div class="bcrd-leaf">
          <UIcon name="i-lucide-circle-play" mode="svg" class="bcrd-icon" />
          <span class="bcrd-text">
            <span class="bcrd-name">{{ run }}</span>
            <span class="bcrd-meta">Finished 4 min ago · 23 tool calls</span>
          </span>
        </div>
      </div>
    </section>
  </div>
</template>

<style>
.bcrd { display: grid; justify-items: center; width: 100%; }
.bcrd-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  max-width: 460px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  font-size: 13px;
  line-height: 20px;
  --bcrd-rule: rgba(0, 0, 0, 0.06);
  --bcrd-ink: rgba(0, 0, 0, 0.88);
  --bcrd-muted: rgba(0, 0, 0, 0.45);
}
.dark .bcrd-card {
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --bcrd-rule: rgba(255, 255, 255, 0.08);
  --bcrd-ink: rgba(255, 255, 255, 0.9);
  --bcrd-muted: rgba(255, 255, 255, 0.45);
}
.bcrd-bar { display: flex; align-items: center; height: 48px; padding: 0 16px; box-shadow: inset 0 -0.5px 0 var(--bcrd-rule); }
.bcrd-bar > .bcr { flex: 1; }
.bcrd-body { min-height: 136px; padding: 6px; }
.bcrd-leaf { display: flex; gap: 10px; padding: 10px; color: var(--bcrd-ink); }
.bcrd-icon { flex: none; width: 16px; height: 16px; margin-top: 2px; color: var(--bcrd-muted); }
.bcrd-text { display: grid; gap: 2px; min-width: 0; }
.bcrd-meta { color: var(--bcrd-muted); font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }
/* Hugeicons-like stroke weight */
.bcrd-icon *, .bcrd-bar .bcr-icon svg * { stroke-width: 1.5; }
</style>
