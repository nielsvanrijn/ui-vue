<script setup lang="ts">
import DataTable, { type DataColumn, type DataRow } from './DataTable.vue'

const columns: DataColumn[] = [
  { key: 'tool', label: 'Tool', icon: 'i-lucide-text-align-justify-start', type: 'title', width: '30%' },
  { key: 'category', label: 'Category', icon: 'i-lucide-layout-grid', type: 'tag', width: '26%' },
  { key: 'website', label: 'Website', icon: 'i-lucide-link', type: 'link' },
  { key: 'renews', label: 'Renews', icon: 'i-lucide-calendar', type: 'text', width: '18%' },
]

const rows: DataRow[] = [
  { id: 'figma', logo: 'i-logos-figma', tool: 'Figma', category: 'Design', website: 'https://figma.com', renews: 'Mar 12, 2026' },
  { id: 'linear', logo: 'i-simple-icons-linear', tool: 'Linear', category: 'Issue tracking', website: 'https://linear.app', renews: 'Jan 4, 2026' },
  { id: 'vercel', logo: 'i-simple-icons-vercel', tool: 'Vercel', category: 'Hosting', website: 'https://vercel.com', renews: 'Aug 21, 2026' },
  { id: 'framer', logo: 'i-simple-icons-framer', tool: 'Framer', category: 'Website', website: 'https://framer.com', renews: 'May 2, 2026' },
  { id: 'loom', logo: 'i-logos-loom-icon', tool: 'Loom', category: 'Video', website: 'https://loom.com', renews: 'Nov 18, 2026' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[720px]">
    <DataTable
      title="Design Stack"
      :columns="columns"
      :rows="rows"
      :tag-tones="{ 'Design': 'violet', 'Issue tracking': 'blue', 'Hosting': 'gray', 'Website': 'pink', 'Video': 'green' }"
    >
      <template #icon>
        <span class="grid size-[14.4px] place-items-center rounded-[3.6px] bg-[#0060e2]">
          <UIcon name="i-lucide-text-align-justify-start" class="size-2.5 text-white" />
        </span>
      </template>
      <template #logo="{ row }">
        <UIcon v-if="row.logo" :name="row.logo" class="size-4" :style="row.id === 'linear' ? { color: '#5e6ad2' } : undefined" />
      </template>
    </DataTable>
  </div>
</template>
