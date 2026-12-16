<script setup lang="ts">
import DataTable, { type DataColumn, type DataRow } from './DataTable.vue'

const columns: DataColumn[] = [
  { key: 'tool', label: 'Tool', icon: 'i-lucide-text-align-start', type: 'title', width: 216 },
  { key: 'category', label: 'Category', icon: 'i-lucide-layout-grid', type: 'tag', width: 185 },
  { key: 'website', label: 'Website', icon: 'i-lucide-link', type: 'link', width: 149 },
  { key: 'renews', label: 'Renews', icon: 'i-lucide-calendar', type: 'text' },
]

const rows: DataRow[] = [
  { id: 'figma', logo: 'i-logos-figma', tool: 'Figma', category: 'Design', website: 'figma.com', renews: 'Mar 12, 2026' },
  { id: 'linear', logo: 'i-simple-icons-linear', tool: 'Linear', category: 'Issue tracking', website: 'linear.app', renews: 'Jan 4, 2026' },
  { id: 'vercel', logo: 'i-simple-icons-vercel', tool: 'Vercel', category: 'Hosting', website: 'vercel.com', renews: 'Aug 21, 2026' },
  { id: 'framer', logo: 'i-simple-icons-framer', tool: 'Framer', category: 'Website', website: 'framer.com', renews: 'May 2, 2026' },
  { id: 'loom', logo: 'i-logos-loom-icon', tool: 'Loom', category: 'Video', website: 'loom.com', renews: 'Nov 18, 2026' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[720px] py-8">
    <DataTable
      title="Design Stack"
      :columns="columns"
      :rows="rows"
      :tag-tones="{ 'Design': 'violet', 'Issue tracking': 'blue', 'Hosting': 'gray', 'Website': 'pink', 'Video': 'green' }"
    >
      <template #icon>
        <span class="grid size-4 place-items-center rounded-[4px] bg-blue-600">
          <UIcon name="i-lucide-text-align-start" class="size-3 text-white" />
        </span>
      </template>
      <template #logo="{ row }">
        <UIcon v-if="row.logo" :name="row.logo" class="size-4 text-highlighted" :style="row.id === 'linear' ? { color: '#5e6ad2' } : undefined" />
      </template>
    </DataTable>
  </div>
</template>
