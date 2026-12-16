<script setup lang="ts">
import { ref } from 'vue'
import IconButton from './IconButton.vue'

const pinned = ref(false)
const liked = ref(true)
</script>

<template>
  <div class="aib-stage -m-6 grid min-h-[478px] place-items-center rounded-lg p-6 sm:-m-10 sm:p-10">
    <section class="aib-card w-full max-w-[400px]">
      <header class="flex h-[52px] items-center justify-between gap-3 pr-3 pl-4">
        <p class="aib-card-title">
          <span>Runs</span><span class="aib-card-count">24</span>
        </p>
        <div class="flex items-center gap-[6px]">
          <IconButton variant="secondary" icon="i-lucide-search" label="Search runs" />
          <IconButton variant="secondary" icon="i-lucide-settings-2" label="Filter" />
          <IconButton
            variant="secondary"
            class="aib-tilt"
            icon="i-lucide-pin"
            label="Pinned runs only"
            :pressed="pinned"
            @click="pinned = !pinned"
          />
          <IconButton variant="primary" icon="i-lucide-plus" label="New run" />
        </div>
      </header>
      <div class="aib-card-body px-4 pt-[14px] pb-[10px]">
        <p>Summarised 14 support tickets – three mention the export timeout, so I opened a draft fix in billing-api.</p>
        <div class="mt-2 -ml-1 flex items-center gap-[2px]">
          <IconButton size="sm" icon="i-lucide-copy" label="Copy" />
          <IconButton size="sm" icon="i-lucide-thumbs-up" label="Good answer" :pressed="liked" @click="liked = !liked" />
          <IconButton size="sm" icon="i-lucide-rotate-cw" label="Regenerate" disabled />
          <IconButton size="sm" icon="i-lucide-ellipsis" label="More" />
        </div>
      </div>
    </section>
  </div>
</template>

<style>
.aib-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.aib-card {
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.aib-card > header { box-shadow: inset 0 -0.5px 0 rgba(0, 0, 0, 0.06); }
.aib-card-title { display: flex; gap: 6px; font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.05em; text-transform: uppercase; color: rgba(0, 0, 0, 0.61); }
.aib-card-count { color: rgba(0, 0, 0, 0.27); font-variant-numeric: tabular-nums; }
.aib-card-body { font-size: 13px; line-height: 20px; color: rgba(0, 0, 0, 0.88); }
/* The original's pin leans over */
.aib-tilt .aib-icon { transform: rotate(45deg); }
.dark .aib-stage { background: #1f1f21; }
.dark .aib-card { background: #141416; box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4); }
.dark .aib-card > header { box-shadow: inset 0 -0.5px 0 rgba(255, 255, 255, 0.08); }
.dark .aib-card-title { color: rgba(255, 255, 255, 0.62); }
.dark .aib-card-count { color: rgba(255, 255, 255, 0.28); }
.dark .aib-card-body { color: rgba(255, 255, 255, 0.9); }
</style>
