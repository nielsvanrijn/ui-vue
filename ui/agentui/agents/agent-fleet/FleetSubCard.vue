<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import GlintText from '../_shared/GlintText.vue'
import FleetBadge from './FleetBadge.vue'
import { branchCost, elapsed, type FleetAgent, type FleetResolveAction } from './fleet'

const props = defineProps<{
  agent: FleetAgent
  clock: number | null
  formatCost: (amount: number) => string
  /** The card reacts to clicks (steps, an answer to give, or a select listener) */
  interactive: boolean
  /** An Answer / Resolve shortcut and buttons in the window */
  resolvable: boolean
  windowOpen: boolean
}>()
const emit = defineEmits<{ activate: [], close: [], resolve: [action: FleetResolveAction] }>()

const windowId = useId()
const card = ref<HTMLElement>()
const firstAction = ref<HTMLElement | { $el: HTMLElement }>()

const needsAnswer = computed(() => props.resolvable && (props.agent.status === 'waiting' || props.agent.status === 'failed'))
const hasWindow = computed(() => !!props.agent.steps?.length || needsAnswer.value)
const time = computed(() => {
  const a = props.agent
  if (a.started == null || props.clock == null) return ''
  return elapsed((a.ended ?? props.clock) - a.started)
})
const steps = computed(() => props.agent.steps?.length ?? 0)
const doneSteps = computed(() => props.agent.steps?.filter(x => !x.status || x.status === 'done').length ?? 0)
const muted = computed(() => props.agent.status === 'queued' || props.agent.status === 'stopped')

watch(() => props.windowOpen, async (open) => {
  if (!open) return
  await nextTick()
  const el = firstAction.value
  ;(el && '$el' in el ? el.$el : el)?.focus?.()
})

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.windowOpen) {
    e.stopPropagation()
    emit('close')
    card.value?.focus()
  }
}

defineExpose({ focus: () => card.value?.focus() })

const stepTone: Record<string, string> = {
  running: 'agf-shine text-highlighted',
  waiting: 'font-semibold text-highlighted',
  failed: 'font-semibold text-error',
  queued: 'text-dimmed/70',
  skipped: 'text-dimmed/70',
}
const stepWord: Record<string, string> = { running: 'Running', waiting: 'Needs you', failed: 'Failed', queued: 'Queued', skipped: 'Skipped' }
</script>

<template>
  <div class="relative h-full" @keydown="onKey">
    <div
      ref="card"
      role="treeitem"
      :aria-label="`${agent.name}, ${agent.status === 'waiting' ? 'needs you' : agent.status}`"
      :aria-haspopup="hasWindow ? 'dialog' : undefined"
      :aria-expanded="hasWindow ? windowOpen : undefined"
      :aria-controls="windowOpen ? windowId : undefined"
      :tabindex="interactive ? 0 : -1"
      class="agf-card flex h-full flex-col gap-1.5 rounded-lg px-2.5 pt-2.5 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :class="[interactive && 'cursor-pointer', windowOpen && 'agf-card-active']"
      @click="interactive && emit('activate')"
      @keydown.enter.prevent="interactive && emit('activate')"
      @keydown.space.prevent="interactive && emit('activate')"
    >
      <div class="flex h-7.5 min-w-0 items-start gap-2" :class="muted && 'opacity-60'">
        <span class="agf-tile mt-1 grid size-[22px] shrink-0 place-items-center rounded-md text-highlighted" aria-hidden="true">
          <slot name="avatar">
            <UIcon :name="agent.avatar ?? 'i-lucide-bot'" class="size-[13px]" />
          </slot>
        </span>
        <span class="grid min-w-0 flex-1">
          <span class="truncate text-[13px] leading-4 font-medium text-highlighted">{{ agent.name }}</span>
          <span v-if="agent.model" class="agf-dim truncate text-[11px] leading-3.5">{{ agent.model }}</span>
        </span>
        <FleetBadge :status="agent.status" />
      </div>
      <div class="flex h-4 min-w-0 items-center gap-1.5 text-xs leading-4" :class="muted && 'opacity-60'">
        <span v-if="agent.tools?.length" class="flex shrink-0" aria-hidden="true">
          <span
            v-for="(tool, i) in agent.tools.slice(0, 3)"
            :key="tool"
            class="agf-tile grid size-4 place-items-center rounded-[4px] text-highlighted"
            :class="i > 0 && '-ml-1'"
          >
            <slot name="tool" :tool="tool">
              <UIcon :name="tool" class="size-2.5" />
            </slot>
          </span>
        </span>
        <span class="min-w-0 truncate" :title="agent.task">{{ agent.task }}</span>
      </div>
      <div class="flex h-5 min-w-0 items-center gap-2 text-[11px] leading-4 tabular-nums" :class="muted && 'opacity-60'">
        <span class="agf-strong min-w-0 truncate font-medium"><GlintText inline v-if="agent.status === 'running'">{{ formatCost(branchCost(agent)) }}</GlintText><template v-else>{{ formatCost(branchCost(agent)) }}</template><span v-if="time" class="agf-dim font-normal"> · {{ time }}</span></span>
        <button
          v-if="needsAnswer"
          type="button"
          tabindex="-1"
          class="agf-tile agf-strong -mr-0.5 ml-auto h-5 shrink-0 cursor-pointer rounded-[5px] px-2 text-[11px] leading-4 font-medium"
          @click.stop="emit('activate')"
        >
          {{ agent.status === 'waiting' ? 'Answer' : 'Resolve' }}
        </button>
        <span v-else-if="steps" class="agf-dim ml-auto shrink-0">{{ steps }} {{ steps === 1 ? 'task' : 'tasks' }}</span>
      </div>
    </div>

    <div
      v-if="windowOpen"
      :id="windowId"
      role="dialog"
      :aria-label="`Tasks of ${agent.name}`"
      class="agf-window agf-card absolute top-full left-0 z-20 mt-1.5 grid w-[max(100%,19rem)] rounded-[10px] text-[12.5px] shadow-lg"
      @click.stop
    >
      <div v-if="needsAnswer" class="grid gap-1.5 p-3" :class="agent.steps?.length ? 'border-b border-default' : ''">
        <p class="m-0 text-[13.5px] font-semibold text-highlighted">
          {{ agent.status === 'waiting' ? 'Needs your answer' : 'Failed' }}
        </p>
        <p class="m-0 leading-snug" :class="agent.status === 'waiting' ? 'text-muted' : 'text-error'">
          {{ agent.status === 'waiting' ? (agent.ask ?? 'This agent needs your decision.') : (agent.error ?? 'This agent failed.') }}
        </p>
        <div class="mt-1.5 flex justify-end gap-1.5">
          <UButton
            :label="agent.status === 'waiting' ? 'Reject' : 'Dismiss'"
            size="sm"
            color="neutral"
            variant="outline"
            @click="emit('resolve', agent.status === 'waiting' ? 'reject' : 'dismiss')"
          />
          <UButton
            ref="firstAction"
            :label="agent.status === 'waiting' ? 'Approve' : 'Retry'"
            size="sm"
            color="neutral"
            @click="emit('resolve', agent.status === 'waiting' ? 'approve' : 'retry')"
          />
        </div>
      </div>
      <div v-if="agent.steps?.length" class="grid gap-1.5 p-1.5">
        <p class="m-0 flex items-center justify-between px-1.5 pt-1 text-[13px]">
          <span class="font-medium text-highlighted">Tasks</span>
          <span class="text-dimmed tabular-nums">{{ doneSteps }}/{{ steps }} done</span>
        </p>
        <ol class="m-0 grid list-none rounded-lg bg-elevated/50 p-1 ring ring-default/60">
          <li
            v-for="(step, i) in agent.steps"
            :key="i"
            class="agf-step flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5"
            :style="{ animationDelay: `${60 + i * 45}ms` }"
          >
            <span class="grid size-5 shrink-0 place-items-center rounded-[5px] bg-default ring ring-default" aria-hidden="true">
              <UIcon v-if="step.tool" :name="step.tool" class="size-3 text-highlighted" />
              <UIcon v-else-if="!step.status || step.status === 'done'" name="i-lucide-check" class="size-3 text-dimmed" />
              <span v-else class="size-1 rounded-full bg-current text-dimmed" />
            </span>
            <span
              class="min-w-0 flex-1 truncate"
              :class="step.status === 'queued' || step.status === 'skipped' ? 'text-dimmed' : step.status === 'waiting' || step.status === 'failed' ? 'font-semibold text-highlighted' : 'text-default'"
            >{{ step.title }}</span>
            <span class="shrink-0 tabular-nums" :class="step.status && step.status !== 'done' ? stepTone[step.status] : 'text-dimmed'" :data-text="step.status ? stepWord[step.status] : undefined">
              {{ !step.status || step.status === 'done' ? (step.took ?? '') : stepWord[step.status] }}
            </span>
          </li>
        </ol>
      </div>
    </div>
  </div>
</template>
