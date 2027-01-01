<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import SankeyFlow from './SankeyFlow.vue'
import type { SankeyLink, SankeyNode } from './sankey'

const NODES: SankeyNode[] = [
  { id: 'lottery', label: 'Lottery' },
  { id: 'charity', label: 'Charity' },
  { id: 'club', label: 'Club' },
  { id: 'started', label: 'Started' },
  { id: 'absent', label: 'Did not start' },
  { id: 'steady', label: 'Steady' },
  { id: 'fast', label: 'Fast' },
  { id: 'slow', label: 'Slow' },
  { id: 'finished', label: 'Finished' },
  { id: 'stopped', label: 'Stopped' },
]
/** Runners per flow */
const RACES: Record<string, [source: string, target: string, value: number][]> = {
  2025: [
    ['lottery', 'started', 3050], ['lottery', 'absent', 1850],
    ['charity', 'started', 1760], ['charity', 'absent', 1340],
    ['club', 'started', 1480], ['club', 'absent', 420],
    ['started', 'steady', 3590], ['started', 'fast', 1980], ['started', 'slow', 720],
    ['steady', 'finished', 2240], ['steady', 'stopped', 1350],
    ['fast', 'finished', 1610], ['fast', 'stopped', 370],
    ['slow', 'finished', 410], ['slow', 'stopped', 310],
  ],
  2026: [
    ['lottery', 'started', 3720], ['lottery', 'absent', 1780],
    ['charity', 'started', 2250], ['charity', 'absent', 1550],
    ['club', 'started', 1880], ['club', 'absent', 420],
    ['started', 'steady', 4300], ['started', 'fast', 2640], ['started', 'slow', 910],
    ['steady', 'finished', 2960], ['steady', 'stopped', 1340],
    ['fast', 'finished', 2310], ['fast', 'stopped', 330],
    ['slow', 'finished', 560], ['slow', 'stopped', 350],
  ],
}
const year = ref('2026')
const links = computed<SankeyLink[]>(() => RACES[year.value]!.map(([source, target, value]) => ({ source, target, value })))
const entries = computed(() => year.value === '2026' ? '11,600 entries' : '9,900 entries')
</script>

<template>
  <section class="mx-auto grid w-full max-w-163.5 gap-4 rounded-3xl bg-default px-4 py-4.5 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex items-start justify-between gap-3">
      <div class="grid gap-0.5">
        <h3 class="text-[15px]/[16.5px] font-medium tracking-[-0.45px] text-highlighted">
          Marathon day
        </h3>
        <p class="text-xs/[17.4px] text-muted">
          {{ entries }}
        </p>
      </div>
      <DemoSegments v-model="year" label="Year" :options="[{ value: '2025', label: '2025' }, { value: '2026', label: '2026' }]" />
    </div>
    <SankeyFlow
      :nodes="NODES"
      :links="links"
      :label="`Marathon day, ${year}`"
      :columns="['Entry', 'Start line', 'Pace', 'Result']"
      unit="runners"
      total-label="entries"
    />
  </section>
</template>
