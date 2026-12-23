<script setup lang="ts">
import EmptyState from './EmptyState.vue'
</script>

<template>
  <div class="esd mx-auto grid w-full max-w-[440px] gap-3 py-[21px]">
    <section class="grid gap-2.5">
      <h3 class="esd-head flex items-center gap-1.5 px-0.5 text-[10px]/4 font-medium tracking-[0.5px] uppercase">
        Schedules
        <span class="esd-count tabular-nums">0</span>
      </h3>

      <EmptyState
        icon="i-hugeicons-calendar-03"
        title="No schedules yet"
        text="Runs you ask an agent to repeat show up here, with their next time."
      >
        <template #action>
          <UButton label="New schedule" icon="i-hugeicons-plus-sign" variant="ghost" class="esd-btn" :ui="{ leadingIcon: 'esd-btn__icon' }" />
        </template>
      </EmptyState>
    </section>

    <aside class="esd-panel overflow-hidden">
      <div class="esd-panel__head flex h-10 items-center px-3.5 text-[13px]/[1.42857] font-medium">
        Run details
      </div>
      <div class="h-[132px] px-4">
        <EmptyState
          bare
          tall
          icon="i-hugeicons-activity-01"
          title="Nothing open"
          text="Pick a run to see its steps, tokens and cost."
        />
      </div>
    </aside>
  </div>
</template>

<style>
.esd {
  --esd-head: rgba(0, 0, 0, 0.61);
  --esd-count: rgba(0, 0, 0, 0.27);
  --esd-ink: #000;
  --esd-ink-soft: rgba(0, 0, 0, 0.88);
  --esd-icon: rgba(0, 0, 0, 0.45);
  --esd-surface: #fff;
  --esd-line: rgba(0, 0, 0, 0.06);
  --esd-raise: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
}
.dark .esd {
  --esd-head: rgba(255, 255, 255, 0.62);
  --esd-count: rgba(255, 255, 255, 0.28);
  --esd-ink: rgba(255, 255, 255, 0.9);
  --esd-ink-soft: rgba(255, 255, 255, 0.9);
  --esd-icon: rgba(255, 255, 255, 0.5);
  --esd-surface: #141416;
  --esd-line: rgba(255, 255, 255, 0.08);
  --esd-raise: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.esd-head { margin: 0; color: var(--esd-head); }
.esd-count { color: var(--esd-count); }

.esd-btn {
  gap: 4px;
  height: 24px;
  padding: 0 8px 0 6px;
  border-radius: 6px;
  background: var(--esd-surface);
  box-shadow: var(--esd-raise);
  color: var(--esd-ink);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
}
.esd-btn { transition: background-color 0.14s, color 0.14s, box-shadow 0.14s, transform 0.16s cubic-bezier(0.22, 1, 0.36, 1); }
.dark .esd-btn { background: #1c1c1e; }
.esd-btn:hover { background: var(--esd-surface); box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.07); }
.dark .esd-btn:hover { background: #1c1c1e; box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 1px 2px rgba(0, 0, 0, 0.4); }
.esd-btn:active { transform: scale(0.97); }
.esd-btn .esd-btn__icon { width: 14px; height: 14px; color: var(--esd-icon); }

.esd-panel { border-radius: 10px; background: var(--esd-surface); box-shadow: var(--esd-raise); }
.esd-panel__head { color: var(--esd-ink-soft); box-shadow: inset 0 -0.5px 0 var(--esd-line); }
</style>
