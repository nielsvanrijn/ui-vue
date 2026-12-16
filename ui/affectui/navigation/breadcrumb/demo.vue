<script setup lang="ts">
import { ref } from 'vue'
import Breadcrumb, { type BreadcrumbItem } from './Breadcrumb.vue'

const run = 'Run #4821 · Summarise Q3 support tickets and draft a fix plan for the export timeout'
const trail: BreadcrumbItem[] = [
  { label: 'Acme', href: '#', icon: 'i-lucide-layout-grid' },
  { label: 'Agents', href: '#' },
  { label: 'Support triage', href: '#' },
  { label: 'Runs', href: '#' },
  { label: run },
]

// A folder trail you can walk back up; the current folder slides in
const path = ref(['Documents', 'Design', 'Brand', 'Logos'])
const folders = ['Exports', 'Print']
const files = () => path.value.map((label, i): BreadcrumbItem => ({
  label,
  icon: i === 0 ? 'i-lucide-folder' : undefined,
  onClick: () => (path.value = path.value.slice(0, i + 1)),
}))
</script>

<template>
  <div class="mx-auto grid w-full max-w-115 gap-8">
    <div class="overflow-hidden rounded-[10px] bg-default shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[0_0_0_0.5px_rgba(255,255,255,0.1),0_1px_2px_rgba(0,0,0,0.4)]">
      <div class="border-b border-default px-4.5 py-4.5">
        <Breadcrumb :items="trail" />
      </div>
      <div class="flex gap-2.5 px-4.5 pt-5 pb-16">
        <UIcon name="i-lucide-circle-play" class="mt-0.5 size-[15px] shrink-0 text-dimmed" />
        <div class="min-w-0">
          <p class="text-[13px]/5 text-highlighted">
            {{ run }}
          </p>
          <p class="mt-0.5 text-xs text-muted">
            Finished 4 min ago · 23 tool calls
          </p>
        </div>
      </div>
    </div>

    <div class="grid gap-3 rounded-[10px] bg-default px-4.5 py-4 shadow-[0_0_0_0.5px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[0_0_0_0.5px_rgba(255,255,255,0.1),0_1px_2px_rgba(0,0,0,0.4)]">
      <Breadcrumb :items="files()" separator="slash" />
      <div class="flex flex-wrap gap-1.5">
        <UButton
          v-for="f in folders"
          :key="f"
          :label="`Open ${f}`"
          icon="i-lucide-folder-open"
          color="neutral"
          variant="outline"
          size="xs"
          @click="path = [...path, f]"
        />
      </div>
    </div>
  </div>
</template>
