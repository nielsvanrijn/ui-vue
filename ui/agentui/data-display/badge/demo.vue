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
  <div class="py-7">
    <div class="bdgd mx-auto w-full max-w-100 overflow-hidden rounded-[10px]">
      <div class="bdgd-head flex h-11 items-center justify-between gap-3 px-4">
        <span class="bdgd-soft flex items-center gap-1.5 text-[10px]/4 font-medium tracking-[0.05em] uppercase">
          Runs
          <Badge :count="6" aria-label="6 runs" />
        </span>
        <span class="bdgd-faint flex items-center gap-1.5 text-xs/4">
          Needs you
          <Badge tone="warning" :count="128" aria-label="128 waiting" />
        </span>
      </div>

      <ul class="py-1">
        <li v-for="run in runs" :key="run.title" class="flex h-12 items-center gap-3 px-4">
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="bdgd-title truncate text-[13px]/5 font-medium">{{ run.title }}</span>
            <span class="bdgd-faint truncate text-xs/4">{{ run.meta }}</span>
          </span>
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
          <Badge v-else-if="run.status === 'scheduled'" icon="i-hugeicons-clock-01">
            Scheduled
          </Badge>
          <Badge v-else icon="i-hugeicons-pause">
            Paused
          </Badge>
        </li>
      </ul>

      <div class="bdgd-foot bdgd-faint flex h-11 items-center gap-2 px-4 text-xs/4">
        <span>Triage agent</span>
        <Badge tone="purple" size="md">
          Beta
        </Badge>
      </div>
    </div>
  </div>
</template>

<style>
.bdgd {
  --bdgd-line: rgba(0, 0, 0, 0.06);
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
}
.dark .bdgd {
  --bdgd-line: rgba(255, 255, 255, 0.08);
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.bdgd-head { box-shadow: inset 0 -0.5px 0 var(--bdgd-line); }
.bdgd-foot { box-shadow: inset 0 0.5px 0 var(--bdgd-line); }
.bdgd-soft { color: rgba(0, 0, 0, 0.61); }
.bdgd-faint { color: rgba(0, 0, 0, 0.45); }
.bdgd-title { color: rgba(0, 0, 0, 0.88); }
.dark .bdgd-soft { color: rgba(255, 255, 255, 0.62); }
.dark .bdgd-faint { color: rgba(255, 255, 255, 0.45); }
.dark .bdgd-title { color: rgba(255, 255, 255, 0.9); }
</style>
