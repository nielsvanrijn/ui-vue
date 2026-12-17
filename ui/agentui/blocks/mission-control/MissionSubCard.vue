<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { branchCost, dollars, elapsed, STATUS_LABEL, type FleetResolveAction } from '../../agents/agent-fleet/fleet'
import MissionBadge from './MissionBadge.vue'
import type { MissionAgent } from './mission'

const props = defineProps<{
  agent: MissionAgent
  now: number | null
  windowOpen: boolean
  dim: boolean
}>()
const emit = defineEmits<{ activate: [], close: [], resolve: [action: FleetResolveAction] }>()
defineSlots<{ avatar?: (props: { agent: MissionAgent }) => unknown }>()

const windowId = useId()
const card = ref<HTMLElement>()
const windowEl = ref<HTMLElement>()
const needsAnswer = computed(() => props.agent.status === 'waiting' || props.agent.status === 'failed')
const waiting = computed(() => props.agent.status === 'waiting')
const time = computed(() => {
  const a = props.agent
  if (a.started == null || props.now == null) return ''
  return elapsed((a.ended ?? props.now) - a.started)
})

watch(() => props.windowOpen, async (open) => {
  if (!open) return
  await nextTick()
  windowEl.value?.querySelector<HTMLElement>('button:last-child')?.focus()
})
function close() {
  emit('close')
  card.value?.focus()
}
function activate() {
  if (needsAnswer.value) emit('activate')
}
</script>

<template>
  <div class="relative h-full" @keydown.esc="windowOpen && close()">
    <div
      ref="card"
      role="treeitem"
      :aria-label="`${agent.name}: ${STATUS_LABEL[agent.status]}`"
      :aria-haspopup="needsAnswer ? 'dialog' : undefined"
      :aria-expanded="needsAnswer ? windowOpen : undefined"
      :aria-controls="windowOpen ? windowId : undefined"
      :tabindex="needsAnswer ? 0 : -1"
      class="mcf-card flex h-full flex-col gap-1.5 rounded-lg px-2.5 pt-2.5 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :class="[needsAnswer && 'cursor-pointer', windowOpen && 'mcf-card-active']"
      :data-dim="dim || undefined"
      @click="activate"
      @keydown.enter.prevent="activate"
      @keydown.space.prevent="activate"
    >
      <span class="flex h-[23px] min-w-0 items-start gap-2">
        <span class="mcf-tile mt-[3px] grid size-[17px] shrink-0 place-items-center rounded-md text-highlighted" aria-hidden="true">
          <slot name="avatar" :agent="agent"><UIcon :name="agent.avatar ?? 'i-lucide-bot'" class="size-2.5" /></slot>
        </span>
        <span class="grid min-w-0 flex-1">
          <span class="truncate text-[13px] leading-3 font-medium text-highlighted">{{ agent.name }}</span>
          <span v-if="agent.model" class="mcf-dim truncate text-[11px] leading-[11px]">{{ agent.model }}</span>
        </span>
        <MissionBadge :status="agent.status" />
      </span>
      <span class="flex h-3 min-w-0 items-center gap-1.5 text-xs leading-3">
        <span v-if="agent.tools?.length" class="flex shrink-0" aria-hidden="true">
          <span v-for="(tool, t) in agent.tools.slice(0, 3)" :key="tool" class="mcf-tile grid size-3 place-items-center rounded-[4px] text-highlighted" :class="t > 0 && '-ml-[3px]'">
            <UIcon :name="tool" class="size-2" />
          </span>
        </span>
        <span class="min-w-0 truncate" :title="agent.task">{{ agent.task }}</span>
      </span>
      <span class="flex h-[15px] min-w-0 items-center gap-2 text-[11px] leading-3 tabular-nums">
        <span class="mcf-strong min-w-0 truncate font-medium"><span :class="agent.status === 'running' && 'mcf-shine'">{{ dollars(branchCost(agent)) }}</span><span v-if="time" class="mcf-dim font-normal"> · {{ time }}</span></span>
        <button
          v-if="needsAnswer"
          type="button"
          tabindex="-1"
          aria-hidden="true"
          class="mcf-tile mcf-strong ml-auto h-[15px] shrink-0 cursor-pointer rounded-[5px] px-2 text-[11px] leading-[15px] font-medium"
          @click.stop="activate"
        >
          {{ waiting ? 'Answer' : 'Resolve' }}
        </button>
      </span>
    </div>

    <div
      v-if="windowOpen"
      :id="windowId"
      ref="windowEl"
      role="dialog"
      :aria-label="waiting ? `${agent.name} needs your answer` : `${agent.name} failed`"
      class="mcf-window mcf-card absolute top-full left-0 z-20 mt-1.5 grid w-[max(100%,17rem)] gap-1.5 rounded-[10px] p-3 text-[12.5px] shadow-lg"
      @click.stop
    >
      <p class="m-0 text-[13px] font-medium text-highlighted">{{ waiting ? 'Needs your answer' : 'Failed' }}</p>
      <p class="m-0 leading-snug" :class="waiting ? 'text-muted' : 'text-error'">
        {{ waiting ? (agent.ask ?? 'This agent needs your decision.') : (agent.error ?? 'This agent failed.') }}
      </p>
      <div class="mt-1 flex justify-end gap-1.5">
        <UButton :label="waiting ? 'Reject' : 'Dismiss'" size="xs" color="neutral" variant="outline" @click="emit('resolve', waiting ? 'reject' : 'dismiss')" />
        <UButton :label="waiting ? 'Approve' : 'Retry'" size="xs" color="neutral" @click="emit('resolve', waiting ? 'approve' : 'retry')" />
      </div>
    </div>
  </div>
</template>
