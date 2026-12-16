<script setup lang="ts">
import { computed } from 'vue'
import { ago, artifactLogo, isNum, type Memory, type MemoryTool } from './memory-graph'

const props = defineProps<{
  memory?: Memory
  tool?: MemoryTool
  /** "+N more" */
  more?: number
  active?: boolean
  off?: boolean
  outdated?: boolean
  now: number
}>()
defineSlots<{ logo?: () => unknown }>()

const logo = computed(() => (props.memory?.artifact ? artifactLogo(props.memory.artifact) : null))
const artifactLabel = computed(() => {
  const a = props.memory?.artifact
  if (!a) return ''
  return a.kind ? `${a.kind.charAt(0).toUpperCase()}${a.kind.slice(1)} · ${a.name}` : a.name
})
const meta = computed(() => [props.tool?.access, props.tool?.scope].filter(Boolean).join(' · '))
</script>

<template>
  <span class="mgr-card-body block">
    <template v-if="more !== undefined">
      <span class="flex h-full flex-col justify-center">
        <span class="block text-[13px] font-medium text-highlighted">+{{ more }} more</span>
        <span class="mt-0.5 block text-[12px] text-muted">{{ more === 1 ? 'memory' : 'memories' }} behind this spot</span>
      </span>
    </template>
    <template v-else-if="memory">
      <span class="flex min-w-0 items-baseline gap-2">
        <span class="min-w-0 flex-1 truncate text-[13px] leading-[18px] font-medium text-highlighted" :title="memory.text">{{ memory.text }}</span>
        <span v-if="off" class="shrink-0 text-[11px] leading-4 text-dimmed">Off</span>
        <span v-else-if="outdated" class="shrink-0 text-[11px] leading-4 text-dimmed">Outdated</span>
      </span>
      <span v-if="memory.source" class="block truncate text-xs text-muted" :title="memory.source">{{ memory.source }}</span>
      <span v-if="memory.artifact" class="mt-[3px] flex min-w-0 items-center gap-1.5 text-xs text-toned">
        <UIcon :name="logo![0]" class="size-3.5 shrink-0" :style="{ color: logo![1] }" />
        <span class="truncate" :title="memory.artifact.name">{{ artifactLabel }}</span>
      </span>
    </template>
    <template v-else-if="tool">
      <span class="flex min-w-0 items-center gap-1.5">
        <span class="grid size-3.5 shrink-0 place-items-center">
          <slot name="logo">
            <UIcon v-if="tool.logo" :name="tool.logo" class="size-3.5" :style="{ color: tool.color }" />
            <span v-else class="text-[11px] font-semibold text-highlighted">{{ tool.name.charAt(0) }}</span>
          </slot>
        </span>
        <span class="min-w-0 flex-1 truncate text-[13px] leading-[18px] font-medium text-highlighted" :title="tool.name">{{ tool.name }}</span>
        <span v-if="active" class="shrink-0 text-[11px] leading-4 text-toned">In use</span>
        <span v-else-if="off" class="shrink-0 text-[11px] leading-4 text-dimmed">Off</span>
        <span v-else-if="isNum(tool.used)" class="shrink-0 text-[11px] leading-4 text-dimmed">{{ ago(tool.used, now) }}</span>
      </span>
      <span v-if="meta" class="block truncate text-xs text-toned" :title="meta">{{ meta }}</span>
      <span v-if="tool.note" class="block truncate text-xs text-muted" :title="tool.note">{{ tool.note }}</span>
    </template>
  </span>
</template>
