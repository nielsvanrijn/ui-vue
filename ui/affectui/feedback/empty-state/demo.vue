<script setup lang="ts">
import EmptyState from './EmptyState.vue'
</script>

<template>
  <div class="mx-auto grid w-full max-w-[440px] gap-3 px-4 py-14">
    <div class="flex items-center gap-2 px-0.5 text-[10px]/4 font-medium tracking-wider uppercase">
      <span class="text-muted">Schedules</span>
      <span class="text-dimmed tabular-nums">0</span>
    </div>

    <EmptyState
      icon="i-lucide-calendar-days"
      title="No schedules yet"
      text="Runs you ask an agent to repeat show up here, with their next time."
    >
      <template #action>
        <UButton label="New schedule" icon="i-lucide-plus" color="neutral" variant="outline" size="sm" class="h-7 px-2 text-xs font-medium shadow-xs" />
      </template>
    </EmptyState>

    <div class="mt-1 overflow-hidden rounded-xl bg-default shadow-xs ring ring-default">
      <div class="border-b border-default px-5 py-3 text-[13px]/[1.42857] font-medium text-highlighted">
        Run details
      </div>
      <div class="px-6 pt-4 pb-6">
        <EmptyState
          bare
          icon="i-lucide-chart-spline"
          title="Nothing open"
          text="Pick a run to see its steps, tokens and cost."
        />
      </div>
    </div>
  </div>
</template>
