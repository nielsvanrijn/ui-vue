<script setup lang="ts">
import { ref } from 'vue'
import ColorPicker from './ColorPicker.vue'

const PRESETS = [
  { value: '#0190fe', label: 'Blue' },
  { value: '#1ab0f0', label: 'Sky' },
  { value: '#13b3a0', label: 'Teal' },
  { value: '#5cc489', label: 'Green' },
  { value: '#e8b000', label: 'Amber' },
  { value: '#f08a30', label: 'Orange' },
  { value: '#ee4c9c', label: 'Pink' },
  { value: '#a651f0', label: 'Purple' },
]
const color = ref('#a651f0')
</script>

<template>
  <div class="flex min-h-[620px] w-full items-start justify-center px-4 py-16">
    <div class="w-full max-w-[420px] overflow-hidden rounded-xl bg-default shadow-xs ring ring-default">
      <div class="flex items-center gap-3 px-4 py-3.5">
        <span class="grid size-7 shrink-0 place-items-center rounded-md" :style="{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }" aria-hidden="true">
          <svg viewBox="0 0 12 12" class="size-3" fill="currentColor"><rect x="1" y="1" width="2" height="2" /><rect x="5" y="1" width="2" height="2" /><rect x="9" y="1" width="2" height="2" /><rect x="5" y="5" width="2" height="2" /><rect x="9" y="5" width="2" height="2" /><rect x="1" y="9" width="2" height="2" /><rect x="9" y="9" width="2" height="2" /></svg>
        </span>
        <div class="min-w-0 flex-1">
          <p class="m-0 truncate text-[13px]/5 font-medium text-highlighted">
            Research agent
          </p>
          <p class="m-0 truncate text-xs text-muted">
            Its color on runs, mentions and the board
          </p>
        </div>
        <ColorPicker v-model="color" label="Agent color" :presets="PRESETS" align="end" default-open />
      </div>
      <div class="flex items-center gap-2 border-t border-default px-4 py-3 text-xs">
        <svg viewBox="0 0 12 12" class="size-3 shrink-0" :style="{ color }" fill="currentColor" aria-hidden="true"><rect x="1" y="1" width="2" height="2" /><rect x="5" y="1" width="2" height="2" /><rect x="9" y="1" width="2" height="2" /><rect x="5" y="5" width="2" height="2" /><rect x="9" y="5" width="2" height="2" /><rect x="1" y="9" width="2" height="2" /><rect x="9" y="9" width="2" height="2" /></svg>
        <p class="m-0 min-w-0 flex-1 truncate text-muted">
          <span class="font-medium" :style="{ color }">Research agent</span> finished “Competitor pricing”
        </p>
        <span class="shrink-0 text-dimmed">2m</span>
      </div>
    </div>
  </div>
</template>
