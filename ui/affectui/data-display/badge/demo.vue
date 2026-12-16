<script setup lang="ts">
import Badge from './Badge.vue'

const runs = [
  { title: 'Sync invoices to billing-api', meta: 'Started 2 min ago', status: 'running' },
  { title: 'Draft replies for 14 tickets', meta: 'Waiting since 10:42', status: 'waiting' },
  { title: 'Weekly usage report', meta: 'Finished in 3m 12s', status: 'done' },
  { title: 'Migrate webhooks to v2', meta: 'Rate limited by GitHub', status: 'failed' },
  { title: 'Re-index the help center', meta: 'Tomorrow at 06:00', status: 'scheduled' },
  { title: 'Clean up stale branches', meta: 'Paused by Mara', status: 'paused' },
] as const
</script>

<template>
  <div class="mx-auto w-full max-w-100 overflow-hidden rounded-[10px] bg-default shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[0_0_0_0.5px_rgba(255,255,255,0.1),0_1px_2px_rgba(0,0,0,0.4)]">
    <div class="flex items-center justify-between gap-3 border-b border-default px-4.5 py-[15px]">
      <div class="flex items-center gap-1.5 text-[10px]/4 font-medium tracking-[0.05em] text-highlighted uppercase">
        Runs
        <Badge :count="6" aria-label="6 runs" />
      </div>
      <div class="flex items-center gap-1.5 text-xs text-muted">
        Needs you
        <Badge tone="warning" :count="128" aria-label="128 waiting" />
      </div>
    </div>

    <ul class="py-2">
      <li v-for="run in runs" :key="run.title" class="flex items-center gap-3 px-4.5 py-1.5">
        <div class="min-w-0 flex-1">
          <div class="truncate text-[13px]/5 font-medium text-highlighted">
            {{ run.title }}
          </div>
          <div class="truncate text-xs text-muted">
            {{ run.meta }}
          </div>
        </div>
        <Badge v-if="run.status === 'running'" tone="info" live>
          Running
        </Badge>
        <Badge v-else-if="run.status === 'waiting'" tone="warning" dot>
          Needs you
        </Badge>
        <Badge v-else-if="run.status === 'done'" tone="success">
          Done
        </Badge>
        <Badge v-else-if="run.status === 'failed'" tone="danger">
          Failed
        </Badge>
        <Badge v-else-if="run.status === 'scheduled'" icon="i-lucide-clock">
          Scheduled
        </Badge>
        <Badge v-else icon="i-lucide-pause">
          Paused
        </Badge>
      </li>
    </ul>

    <div class="flex items-center gap-2 border-t border-default px-4.5 py-3 text-xs text-muted">
      Triage agent
      <Badge tone="purple" size="md">
        Beta
      </Badge>
    </div>
  </div>
</template>
