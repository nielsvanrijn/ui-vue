<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellChat } from '../app-shell/shell'
import ChatSidebar from '../assistant-home/ChatSidebar.vue'
import { CHAT_CHATS, CHAT_NAV, CHAT_PROJECTS, type ScreenUser } from '../assistant-home/chat'
import { sampleAnswer, sampleTurns, startQuestions, type ChartFocus as BlockFocus } from '../../blocks/revenue-chat/revenue-chat'
import AnalystChat from './AnalystChat.vue'
import type { AnalystAnswer, AnalystTurn, ChartFocus } from './analyst'

const props = withDefaults(defineProps<{
  /** How the screen answers; without it the sample answers its own questions and picked parts of its charts */
  onAsk?: (question: string, focus?: ChartFocus) => AnalystAnswer | Promise<AnalystAnswer>
  /** The conversation so far */
  turns?: AnalystTurn[]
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
  turns: () => sampleTurns,
  chats: () => [{ id: 'c-revenue', title: 'Q3 revenue review' }, ...CHAT_CHATS.filter(c => !c.pinned)],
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

// The block's sample only sees its own chart kinds
const sample = (question: string, focus?: ChartFocus) => sampleAnswer(question, focus as BlockFocus | undefined)

function go(label: string) {
  active.value = label
  emit('navigate', label)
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
      :title="active || 'Revenue'"
      placeholder="Ask about revenue, customers or plans..."
      reading="Stripe and HubSpot"
      empty-title="Ask about your revenue"
      empty-text="Answers come with charts – trends, splits and forecasts from your Stripe and HubSpot data."
      :starters="startQuestions"
    />
  </AppShell>
</template>
