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
  <span class="mgr-body">
    <template v-if="more !== undefined">
      <span class="mgr-t truncate">+{{ more }} more</span>
      <span class="mgr-s truncate">{{ more === 1 ? 'memory' : 'memories' }} behind this spot</span>
    </template>
    <template v-else-if="memory">
      <span class="flex min-w-0 items-baseline gap-2">
        <span class="mgr-t min-w-0 flex-1 truncate" :title="memory.text">{{ memory.text }}</span>
        <span v-if="off" class="mgr-when shrink-0">Off</span>
      </span>
      <span v-if="memory.source" class="mgr-s truncate" :title="memory.source">{{ memory.source }}</span>
      <span v-if="memory.artifact" class="mgr-from">
        <UIcon :name="logo![0]" class="size-4 shrink-0" :style="{ color: logo![1] }" />
        <span class="truncate" :title="memory.artifact.name">{{ artifactLabel }}</span>
      </span>
    </template>
    <template v-else-if="tool">
      <span class="flex h-[18px] min-w-0 items-center gap-1.5">
        <span class="grid size-3.5 shrink-0 place-items-center">
          <slot name="logo">
            <UIcon v-if="tool.logo" :name="tool.logo" class="size-3.5" :style="{ color: tool.color }" />
            <span v-else class="text-[11px] font-semibold">{{ tool.name.charAt(0) }}</span>
          </slot>
        </span>
        <span class="mgr-t min-w-0 flex-1 truncate" :title="tool.name">{{ tool.name }}</span>
        <span v-if="active" class="mgr-when mgr-shine shrink-0">In use</span>
        <span v-else-if="off" class="mgr-when shrink-0">Off</span>
        <span v-else-if="isNum(tool.used)" class="mgr-when shrink-0">{{ ago(tool.used, now) }}</span>
      </span>
      <span v-if="meta" class="mgr-m truncate" :title="meta">{{ meta }}</span>
      <span v-if="tool.note" class="mgr-s truncate" :title="tool.note">{{ tool.note }}</span>
    </template>
  </span>
</template>
