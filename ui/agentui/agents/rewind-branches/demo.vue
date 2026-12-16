<script setup lang="ts">
import RewindBranches from './RewindBranches.vue'
import type { RewindBranch } from './rewind'

const branches: RewindBranch[] = [
  {
    id: 'main',
    name: 'Attempt 1',
    base: 4000,
    tasks: [
      { id: 'read', label: 'Read schema', start: 0, end: 6, tokens: 18000 },
      { id: 'write', label: 'Write migration', start: 6, end: 14, tokens: 11000 },
      { id: 'run', label: 'Run migration', start: 14, end: 20, tokens: 9000 },
      { id: 'drop', label: 'Drop old table', start: 20, end: 26, failed: true, tokens: 7000 },
    ],
    checkpoints: [
      { id: 'read', at: 6, label: 'Schema read' },
      { id: 'written', at: 14, label: 'Migration written' },
    ],
    result: { ok: false, label: '12 tests fail' },
  },
  {
    id: 'retry',
    name: 'Attempt 2',
    parent: 'main',
    checkpoint: 'written',
    tasks: [
      { id: 'backfill', label: 'Add backfill', start: 14, end: 21, tokens: 10000 },
      { id: 'run', label: 'Run migration', start: 21, end: 26, tokens: 9000 },
      { id: 'test', label: 'Run tests', start: 26, end: 30, failed: true, tokens: 14000 },
    ],
    checkpoints: [{ id: 'backfilled', at: 21, label: 'Backfill added' }],
    result: { ok: false, label: 'Timeout' },
  },
  {
    id: 'batched',
    name: 'Attempt 3',
    parent: 'retry',
    checkpoint: 'backfilled',
    tasks: [
      { id: 'batch', label: 'Batch the backfill', start: 21, end: 28, tokens: 8000 },
      { id: 'test', label: 'Run tests', start: 28, end: 33, tokens: 12000 },
    ],
    result: { ok: true, label: 'Tests pass' },
  },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[772px] py-12">
    <RewindBranches title="Migrate billing to Stripe v2" :branches="branches" agent-id="migrator" />
  </div>
</template>
