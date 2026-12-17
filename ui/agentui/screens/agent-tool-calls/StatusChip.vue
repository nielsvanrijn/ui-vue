<script lang="ts">
export type ChipTone = 'running' | 'waiting' | 'done' | 'failed' | 'quiet'

const ICONS: Record<ChipTone, string | null> = {
  running: null,
  waiting: 'i-hugeicons-clock-01',
  done: 'i-hugeicons-tick-02',
  failed: 'i-hugeicons-alert-02',
  quiet: 'i-hugeicons-square',
}
</script>

<script setup lang="ts">
import Spinner from '../../feedback/spinner/Spinner.vue'

withDefaults(defineProps<{
  tone: ChipTone
  label: string
  /** Icon only, 16px square – the label stays for screen readers */
  compact?: boolean
  /** Replaces the tone's icon */
  icon?: string
}>(), { compact: false })
</script>

<template>
  <span class="atc-chip" :data-tone="tone" :data-compact="compact || undefined">
    <Spinner v-if="tone === 'running' && !icon" :size="compact ? 10 : 11" />
    <UIcon v-else :name="icon ?? ICONS[tone]!" class="atc-chip__icon" aria-hidden="true" />
    <span :class="compact ? 'sr-only' : 'truncate'">{{ label }}</span>
  </span>
</template>

<style>
.atc-chip {
  --atc-c: var(--as-muted);
  --atc-b: var(--as-chip);
  display: inline-flex;
  height: 20px;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 0 6px 0 5px;
  border-radius: 5px;
  background: var(--atc-b);
  color: var(--atc-c);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}
.atc-chip__icon { width: 11px; height: 11px; flex: none; }
.atc-chip[data-compact] { width: 16px; height: 16px; justify-content: center; padding: 0; border-radius: 4px; }
.atc-chip[data-compact] .atc-chip__icon { width: 9px; height: 9px; }
.atc-chip[data-tone='quiet'] .atc-chip__icon { width: 8px; height: 8px; }
.atc-chip[data-tone='running'] { --atc-c: #0070d6; --atc-b: rgba(0, 112, 214, 0.1); }
.atc-chip[data-tone='waiting'] { --atc-c: #b25e00; --atc-b: rgba(255, 159, 10, 0.17); }
.atc-chip[data-tone='done'] { --atc-c: #1c8c45; --atc-b: rgba(28, 160, 69, 0.11); }
.atc-chip[data-tone='failed'] { --atc-c: #dd4122; --atc-b: rgba(235, 60, 30, 0.1); }
:where(.dark, [data-theme='dark']) .atc-chip[data-tone='running'] { --atc-c: #4fb0fe; --atc-b: rgba(0, 119, 255, 0.227); }
:where(.dark, [data-theme='dark']) .atc-chip[data-tone='waiting'] { --atc-c: #ffb35c; --atc-b: rgba(251, 106, 0, 0.145); }
:where(.dark, [data-theme='dark']) .atc-chip[data-tone='done'] { --atc-c: #5fc88a; --atc-b: rgba(0, 240, 74, 0.12); }
:where(.dark, [data-theme='dark']) .atc-chip[data-tone='failed'] { --atc-c: #ff8a7a; --atc-b: rgba(255, 53, 35, 0.17); }
</style>
