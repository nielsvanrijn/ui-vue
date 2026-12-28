<script setup lang="ts">
import { computed, ref } from 'vue'
import SegmentedControl from '../../../agentui/navigation/segmented-control/SegmentedControl.vue'
import FintechEntry from './FintechEntry.vue'
import type { Entry } from './data'

const props = defineProps<{ entries: Entry[] }>()

type Filter = 'all' | 'in' | 'out'
const filter = ref<Filter>('all')
const OPTIONS: { value: Filter, label: string }[] = [{ value: 'all', label: 'All' }, { value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }]

const days = computed(() => {
  const groups = new Map<string, Entry[]>()
  for (const entry of props.entries) {
    if (filter.value !== 'all' && entry.amount > 0 !== (filter.value === 'in')) continue
    groups.set(entry.day, [...(groups.get(entry.day) ?? []), entry])
  }
  return [...groups]
})
</script>

<template>
  <div class="flex h-full flex-col bg-default px-4 pt-11">
    <h2 class="flex h-11 shrink-0 items-center px-1 text-[26px] font-semibold tracking-[-0.02em] text-highlighted">Activity</h2>
    <SegmentedControl v-model="filter" :options="OPTIONS" variant="tray" size="lg" full-width aria-label="Show" class="mt-2 shrink-0" />
    <div class="fta-scroll -mx-4 mt-3 min-h-0 flex-1 overflow-y-auto px-4 pb-5">
      <section v-for="[day, list] in days" :key="day" class="mt-3">
        <h3 class="px-1 text-[14px]/5 font-medium text-muted">{{ day }}</h3>
        <ul>
          <FintechEntry v-for="entry in list" :key="entry.id" :entry="entry" />
        </ul>
      </section>
    </div>
  </div>
</template>
