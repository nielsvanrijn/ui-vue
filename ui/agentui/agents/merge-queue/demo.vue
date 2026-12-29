<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import MergeQueue, { type QueueBranch } from './MergeQueue.vue'

const start = (): QueueBranch[] => [
  { id: 'search', name: 'feat/saved-search', commits: 4, added: 386, removed: 41 },
  { id: 'upload', name: 'fix/upload-retry', commits: 2, added: 52, removed: 17 },
  { id: 'digest', name: 'feat/weekly-digest', commits: 3, added: 204, removed: 9 },
]
const HASH: Record<string, string> = { search: '5d20c9e', upload: 'a94f1b2', digest: '3e7760d' }

const branches = ref(start())
const run = ref(0)
const set = (id: string, patch: Partial<QueueBranch>) => {
  branches.value = branches.value.map(b => (b.id === id ? { ...b, ...patch } : b))
}
const merging = (id: string, progress: number) => () => set(id, { status: 'merging', progress })
const merged = (id: string) => set(id, { status: 'merged', commit: HASH[id] })

let timers: ReturnType<typeof setTimeout>[] = []
function play(steps: [number, () => void][]) {
  timers.forEach(clearTimeout)
  timers = steps.map(([ms, fn]) => setTimeout(fn, ms))
}

function begin() {
  play([
    [900, merging('search', 0)],
    [1500, merging('search', 0.34)],
    [2100, merging('search', 0.67)],
    [2700, merging('search', 1)],
    [3500, () => merged('search')],
    [4300, merging('upload', 0)],
    [5000, merging('upload', 1)],
    [5900, () => set('upload', { status: 'conflict', conflicts: 3 })],
    [10400, () => resolve('upload')],
  ])
}
// Someone pressing Resolve just gets there sooner
function resolve(id: string) {
  set(id, { status: 'merging', progress: 1, conflicts: undefined })
  play([
    [900, () => merged(id)],
    [1700, merging('digest', 0)],
    [2300, merging('digest', 0.5)],
    [2900, merging('digest', 1)],
    [3800, () => merged('digest')],
    [8000, () => {
      branches.value = start()
      run.value++
      begin()
    }],
  ])
}

onMounted(begin)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto w-full max-w-[420px]">
    <MergeQueue :key="run" :branches="branches" @resolve="b => resolve(b.id)" />
  </div>
</template>
