<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import CollaborationStream from '../../agents/collaboration-stream/CollaborationStream.vue'
import ContextWindow, { type ContextPart } from '../../agents/context-window/ContextWindow.vue'
import type { StreamAgent, StreamMessage, StreamSend } from '../../agents/collaboration-stream/stream'
import SessionPlan, { type SessionStatus, type SessionStep } from './SessionPlan.vue'

export interface SessionContext {
  parts: ContextPart[]
  limit: number
  model?: string
  /** Iconify name of the model's logo */
  modelIcon?: string
}

export interface LiveSessionProps {
  /** The agents in the session; "you" is there on its own */
  agents: StreamAgent[]
  messages: StreamMessage[]
  /** What the team works on – the label of the whole session */
  task: string
  steps: SessionStep[]
  status?: SessionStatus
  /** When the session started – the plan counts its running time from here */
  startedAt?: number | Date
  /** The shared context – leave it out to show the plan alone */
  context?: SessionContext
  /** Agents are still at work – the stream follows new messages and says so */
  live?: boolean
  /** Names that get their logo when a message mentions them, e.g. { Stripe: 'i-selfhst-stripe' } */
  logos?: Record<string, Component | string>
  /** Controlled agent the session is narrowed to (v-model:focus-agent) */
  focusAgent?: string | null
  defaultFocusAgent?: string | null
  /** A message from you – to everyone, to the agents named with @, or as a reply */
  onSend?: (message: StreamSend) => void
  onPause?: () => void
  onResume?: () => void
  /** The stream's height when the plan goes under it on narrow widths */
  maxHeight?: number
}

const props = withDefaults(defineProps<LiveSessionProps>(), {
  status: 'running',
  startedAt: undefined,
  context: undefined,
  live: false,
  logos: () => ({}),
  focusAgent: undefined,
  defaultFocusAgent: null,
  onSend: undefined,
  onPause: undefined,
  onResume: undefined,
  maxHeight: 560,
})

const emit = defineEmits<{ 'update:focusAgent': [id: string | null] }>()

const localFocus = ref(props.defaultFocusAgent)
const focus = computed(() => (props.focusAgent !== undefined ? props.focusAgent : localFocus.value))
function setFocus(id: string | null) {
  localFocus.value = id
  emit('update:focusAgent', id)
}

// From 860px the stream sits beside the side column and takes its height
const root = ref<HTMLElement>()
// Starts wide so the server render already has the side-by-side height
const wide = ref(true)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => (wide.value = (e?.contentRect.width ?? 0) >= 860))
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())

const agentCount = computed(() => {
  const n = props.agents.filter(a => a.id !== 'you').length
  return `${n} ${n === 1 ? 'agent' : 'agents'}`
})
</script>

<template>
  <section ref="root" class="lss @container w-full min-w-0" :aria-label="task">
    <div class="lss-grid grid gap-4">
      <div class="lss-main flex min-w-0 flex-col">
        <CollaborationStream
          :agents="agents"
          :messages="messages"
          :task="task"
          :live="live"
          :logos="logos"
          :focus-agent="focus"
          :on-send="onSend"
          :max-height="maxHeight"
          :fill="wide"
          @update:focus-agent="setFocus"
        />
      </div>
      <aside class="lss-side grid min-w-0 content-start gap-4" :aria-label="`${task}: plan and context`">
        <SessionPlan
          :steps="steps"
          :meta="agentCount"
          :status="status"
          :started-at="startedAt"
          :focus-agent="focus"
          :on-pause="onPause"
          :on-resume="onResume"
        />
        <ContextWindow
          v-if="context"
          class="lss-context max-w-none"
          title="Shared context"
          :parts="context.parts"
          :limit="context.limit"
          :model="context.model"
          :model-icon="context.modelIcon"
          :cells="120"
          :columns="30"
        />
      </aside>
    </div>
  </section>
</template>

<style>
@container (min-width: 860px) {
  .lss-grid { grid-template-columns: minmax(0, 1fr) 300px; }
  /* Side by side the stream is exactly as tall as the plan and the context; its messages scroll */
  .lss-main { position: relative; }
  .lss-main > * { position: absolute; inset: 0; }
}
@container (min-width: 560px) and (max-width: 859.98px) {
  .lss-side { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
}
</style>
