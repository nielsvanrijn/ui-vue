<script setup lang="ts">
import { ref, toRaw, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellChat } from '../app-shell/shell'
import ChatSidebar from '../assistant-home/ChatSidebar.vue'
import { CHAT_CHATS, CHAT_NAV, CHAT_PROJECTS, type ScreenUser } from '../assistant-home/chat'
import AnalystChat from '../ai-chat-revenue/AnalystChat.vue'
import type { ChartFocus } from '../ai-chat-revenue/analyst'
import SpendPlan from './SpendPlan.vue'
import { describeSpend, movedLevers, planTotals, sampleAnswer, sampleTurns, startQuestions, type PlanChart, type PlanLever, type SpendAnswer, type SpendTurn } from './spend'

const props = withDefaults(defineProps<{
  /** How the screen answers; without it the sample answers the questions it offers */
  onAsk?: (question: string, focus?: ChartFocus) => SpendAnswer | Promise<SpendAnswer>
  /** The changes a plan offers; they replace the sample plan's levers */
  levers?: PlanLever[]
  /** The conversation so far */
  turns?: SpendTurn[]
  /** The chats in the sidebar */
  chats?: ShellChat[]
  /** Gray lines, cards and chart in place of the conversation */
  loading?: boolean
  /** A new chat – a short note and questions to start with */
  empty?: boolean
  workspace?: string
  user?: ScreenUser
}>(), {
  onAsk: undefined,
  levers: undefined,
  turns: () => sampleTurns,
  chats: () => [{ id: 'c-spend', title: 'AI spend in November' }, ...CHAT_CHATS.filter(c => !c.pinned)],
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})

const emit = defineEmits<{
  /** A sidebar item, project or chat */
  navigate: [label: string]
}>()

const active = ref(props.chats[0]?.title ?? '')
// AnalystChat is generic, so its instance type is written out
const chat = useTemplateRef<{ ask: (question: string) => Promise<void> }>('chat')

function go(label: string) {
  active.value = label
  emit('navigate', label)
}

function sample(question: string, focus?: ChartFocus): SpendAnswer {
  const a = sampleAnswer(question, focus)
  if (props.levers && a.chart?.kind === 'plan') a.chart = { ...a.chart, levers: props.levers.map(l => ({ ...l })) }
  return a
}

function planRows(plan: PlanChart) {
  const t = planTotals(plan, movedLevers.get(toRaw(plan)) ?? {})
  return [['Month', 'Today\'s path', 'With the plan'], ...plan.months.map((m, i) => [m, t.path[i]!.toFixed(0), t.planned[i]!.toFixed(0)])]
}

defineExpose({ ask: (q: string) => chat.value?.ask(q) })
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="CHAT_NAV"
    :projects="CHAT_PROJECTS"
    :chats="chats"
    :side-cards="false"
    default-collapsed
    @navigate="go"
    @open-chat="(c: ShellChat) => go(c.title)"
  >
    <template #sidebar="{ collapsed }">
      <ChatSidebar
        :collapsed="collapsed"
        :nav="CHAT_NAV"
        :projects="CHAT_PROJECTS"
        :chats="chats"
        :active="active"
        :open-folders="['Q3 Campaign']"
        @navigate="go"
        @open-chat="(c: ShellChat) => go(c.title)"
      />
    </template>

    <AnalystChat
      ref="chat"
      :on-ask="onAsk"
      :sample="sample"
      :turns="turns"
      :loading="loading"
      :empty="empty"
      :title="active || 'AI spend'"
      placeholder="Ask about spend, models or teams…"
      reading="your usage"
      empty-title="Ask about your AI spend"
      empty-text="Answers come with charts – where the money goes, how it grows and what to change, from your usage data."
      :starters="startQuestions"
      :describe="describeSpend"
      :rows="planRows"
    >
      <template #chart="{ chart: plan, ask }">
        <SpendPlan :plan="plan" @ask="ask" />
      </template>
    </AnalystChat>
  </AppShell>
</template>
