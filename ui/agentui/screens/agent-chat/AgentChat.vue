<script lang="ts">
import type { ChatMessage } from '../assistant-home/chat'
import type { ShellChat } from '../app-shell/shell'

export const AGENTS = [
  { name: 'Campaign manager', icon: 'i-hugeicons-megaphone-01', active: true },
  { name: 'Brand research', icon: 'i-hugeicons-target-02' },
  { name: 'Creative pipeline', icon: 'i-hugeicons-paint-board' },
  { name: 'Audience research', icon: 'i-hugeicons-user-group' },
  { name: 'Creative direction', icon: 'i-hugeicons-compass-01' },
]

export const AGENT_CHATS: ShellChat[] = [
  { id: 'c-q3-messaging', title: 'Q3 launch messaging', pinned: true },
  { id: 'c-ad-hooks', title: 'Ad hooks for the linen overshirt', project: 'Q3 Campaign', unread: true },
  { id: 'c-budget', title: 'Q3 budget split by channel', project: 'Q3 Campaign' },
  { id: 'c-creative', title: 'Generate on-brand creative' },
  { id: 'c-onboarding', title: 'Onboarding email draft' },
  { id: 'c-calendar', title: 'August content calendar' },
]

export const AGENT_THREAD: ChatMessage[] = [
  { id: 'u1', role: 'user', text: 'Desire-driven' },
  {
    id: 'a1',
    role: 'assistant',
    blocks: [
      { p: 'I\'ll pull your bestseller first, then line up the creative generation.' },
      { slot: 'worked' },
      { p: 'Your bestseller is the Linen Overshirt (the only product synced so far – Shopify is still importing, so treat that ranking as provisional).' },
      { p: 'Before I brief and generate the ads, I need one thing I can\'t infer, because it drives the whole copy structure: how should we sell this shirt?' },
      { slot: 'agents' },
    ],
  },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import ChatThread from '../assistant-home/ChatThread.vue'
import { CHAT_NAV, CHAT_PROJECTS, START_SOURCES, useChatThread, type ScreenUser } from '../assistant-home/chat'
import BriefPanel from './BriefPanel.vue'

const props = withDefaults(defineProps<{
  workspace?: string
  user?: ScreenUser
  /** The chat's name, the thread and the brief show placeholders; sending waits */
  loading?: boolean
  /** No chat yet */
  empty?: boolean
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  loading: false,
  empty: false,
})

const emit = defineEmits<{
  navigate: [label: string]
}>()

const TITLE = 'Generate on-brand creative'
const active = ref(TITLE)
const chats = computed(() => (props.empty ? [] : AGENT_CHATS))

const wa = useWorkArea({
  tabs: [{ id: 'brief', title: 'Summer launch', icon: 'i-hugeicons-task-01' }],
  defaultTabs: ['brief'],
  editable: true,
  newTab: {
    sources: [
      { id: 'guide', title: 'brand-guide.md', source: 'Summer launch', mark: 'B', artifact: 'brand-guide.md' },
      { id: 'budget', title: 'launch-budget.csv', source: 'Summer launch', mark: 'L', artifact: 'launch-budget.csv' },
      { id: 'photos', title: 'product-photos', source: 'Summer launch', mark: 'P', artifact: 'product-photos' },
      ...START_SOURCES.slice(0, 1),
    ],
  },
  artifacts: {
    'brand-guide.md': { updated: 'Edited yesterday', doc: { title: 'Brand guide – summer', paragraphs: ['Warm, unhurried, a little sun-faded. We sell the feeling of the first warm evening, not the fabric spec.', 'Photograph on skin and in daylight; no studio white.'], bullets: ['Sand, olive and off-white lead; ink only for type', 'Say “linen”, never “flax”', 'One claim per ad'] } },
    'launch-budget.csv': { table: [['Channel', 'Share', 'Per week'], ['Instagram', '55%', '1320'], ['TikTok', '35%', '840'], ['Facebook', '10%', '240'], ['Total', '100%', '=SUM(C2:C4)']] },
    'product-photos': { files: [{ name: 'overshirt-back.png', size: '398 KB', modified: 'Nov 4' }, { name: 'overshirt-detail.png', size: '276 KB', modified: 'Nov 4' }, { name: 'overshirt-front.png', size: '412 KB', modified: 'Nov 4' }] },
  },
})

const { messages, busy, send } = useChatThread(AGENT_THREAD)
const pending = ref<string>()
const scroller = useTemplateRef<HTMLElement>('scroller')

function ask(text: string) {
  if (props.loading || props.empty) {
    pending.value = text
    return
  }
  send(text, [
    { p: `Got it – “${text}”. I'll hand that to the Campaign manager and update the brief on the right.` },
    { p: 'Check the selling angle and the channels there, then press Generate ads when it looks right.' },
  ])
}
watch(() => props.loading, (v) => {
  if (!v && pending.value && !props.empty) {
    ask(pending.value)
    pending.value = undefined
  }
})
watch(messages, () => nextTick(() => {
  const el = scroller.value
  if (el) el.scrollTop = el.scrollHeight
}), { deep: true })
// A thread longer than the page opens at its end and stays there as the page resizes, unless scrolled up
let atEnd = true
let endRo: ResizeObserver | undefined
onMounted(() => {
  const el = scroller.value
  if (!el) return
  el.addEventListener('scroll', () => (atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 8), { passive: true })
  endRo = new ResizeObserver(() => {
    if (atEnd) el.scrollTop = el.scrollHeight
  })
  endRo.observe(el)
})
onBeforeUnmount(() => endRo?.disconnect())

// The original's phone layout follows the shell's width (600px and below)
const root = useTemplateRef<HTMLElement>('root')
const phone = ref(false)
let shellRo: ResizeObserver | undefined
onMounted(() => {
  const shell = root.value?.closest('.as-root')
  if (!shell) return
  shellRo = new ResizeObserver(([e]) => (phone.value = !!e && e.contentRect.width <= 600))
  shellRo.observe(shell)
})
onBeforeUnmount(() => shellRo?.disconnect())

function go(label: string) {
  active.value = label
  emit('navigate', label)
}
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="CHAT_NAV"
    :projects="CHAT_PROJECTS"
    :chats="chats"
    :default-open-folders="['Q3 Campaign']"
    :work-area="wa"
    panel-title="Brief"
    :panel-width="{ default: 380, min: 320, max: 520 }"
    @navigate="go"
    @open-chat="c => go(c.title)"
  >
    <template #tab-brief>
      <BriefPanel :loading="loading" :empty="empty" />
    </template>

    <div ref="root" class="acs flex h-full flex-col" :data-phone="phone || undefined">
      <header class="acs-head flex h-12 shrink-0 items-center gap-3 pr-3 pl-5 text-(--as-muted)">
        <span class="flex min-w-0 items-center gap-2">
          <button type="button" class="acs-home flex items-center gap-2 hover:text-(--as-ink)" @click="go('New chat')">
            <UIcon name="i-hugeicons-pencil-edit-02" class="size-4" />Home
          </button>
          <i class="acs-home text-(--as-faint) not-italic" aria-hidden="true">/</i>
          <Skeleton v-if="loading" :width="160" :height="10" line />
          <b v-else class="truncate font-medium text-(--as-ink)" :title="empty ? 'New chat' : TITLE">{{ empty ? 'New chat' : TITLE }}</b>
          <UDropdownMenu
            v-if="!empty"
            :items="[[{ label: 'Rename', icon: 'i-hugeicons-edit-02' }, { label: 'Pin', icon: 'i-hugeicons-pin' }, { label: 'Share', icon: 'i-hugeicons-share-08' }], [{ label: 'Delete', icon: 'i-hugeicons-delete-02', color: 'error' }]]"
            :content="{ align: 'start' }"
            :ui="{ content: 'as-vars min-w-[160px]' }"
          >
            <button type="button" class="as-icon-btn -ml-0.5 size-6!" aria-label="Chat options">
              <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
            </button>
          </UDropdownMenu>
        </span>
      </header>

      <div ref="scroller" class="acs-scroll min-h-0 flex-1 overflow-y-auto px-8 pt-10 pb-4">
        <div v-if="loading" class="mx-auto flex max-w-[680px] flex-col gap-[22px]" aria-busy="true" aria-label="Loading the chat">
          <Skeleton :width="118" :height="35" :radius="12" class="self-end" />
          <div class="flex flex-col gap-3">
            <Skeleton width="62%" :height="10" line="22px" />
            <Skeleton :width="130" :height="10" line="22px" />
            <Skeleton width="100%" :height="10" line="22px" />
            <Skeleton width="78%" :height="10" line="22px" />
            <Skeleton width="100%" :height="10" line="22px" />
            <Skeleton width="54%" :height="10" line="22px" />
          </div>
          <div class="flex flex-wrap gap-1.5">
            <Skeleton v-for="w in [163, 137, 146, 159, 152]" :key="w" :width="w" :height="30" :radius="999" />
          </div>
        </div>

        <div v-else-if="empty" class="grid h-full place-items-center">
          <EmptyState bare title="No chats yet" text="Ask the orchestrator for a campaign, a brief or a report – it brings in the agents it needs." icon="i-hugeicons-bubble-chat">
            <template #action>
              <UButton color="neutral" variant="outline" size="sm" label="Start a chat" @click="go('New chat')" />
            </template>
          </EmptyState>
        </div>

        <ChatThread v-else class="mx-auto max-w-[680px]" :messages="messages" rise :rise-initial="false" role="log" aria-live="polite" :aria-busy="busy" aria-label="Conversation">
          <template #block-worked>
            <span class="asct-worked -my-1 flex items-center gap-2.5">
              <span class="asct-mark" aria-hidden="true"><i v-for="i in 9" :key="i" /></span>
              Worked for 3m 38s
            </span>
          </template>
          <template #block-agents>
            <span class="pt-1 text-[12.5px]/5 text-(--as-muted)">Agents working</span>
            <ul class="-mt-1.5 m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Agents working">
              <li v-for="a in AGENTS" :key="a.name" class="acs-agent" :data-active="a.active || undefined">
                <UIcon :name="a.icon" class="size-4 shrink-0" />
                <span class="truncate" :title="a.name">{{ a.name }}</span>
                <span v-if="a.active" class="sr-only">, working now</span>
              </li>
            </ul>
          </template>
        </ChatThread>
      </div>

      <div class="acs-foot mx-auto flex w-full max-w-[744px] shrink-0 flex-col gap-2 px-8 pt-2 pb-6">
        <span class="acs-who flex items-center gap-2 text-(--as-muted)">
          <span class="grid size-[22px] place-items-center rounded-full bg-(--as-chip) text-(--as-ink)"><UIcon name="i-hugeicons-ai-brain-01" class="size-3.5" /></span>
          <b class="font-medium text-(--as-ink)">Orchestrator</b>
          Routes each request
        </span>
        <ChatComposer plus-menu="full" class="max-w-none!" placeholder="Ask anything or @ to add context" :tray="false" @send="ask" />
      </div>
    </div>
  </AppShell>
</template>

<style>
.as-root[data-narrow] .acs-head { padding: 0 calc(22px + var(--as-trail, 0px)) 0 calc(20px + var(--as-lead, 0px)); }
.acs[data-phone] .acs-home { display: none; }
.acs[data-phone] .acs-scroll { padding: 24px 16px 12px; }
.acs[data-phone] .acs-foot { padding: 6px 8px 8px; }
.acs[data-phone] .acs-who { padding-left: 6px; }
.acs-agent {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  max-width: 100%;
  padding: 0 12px 0 10px;
  border-radius: 999px;
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
  color: var(--as-text);
  font-size: 13px;
  line-height: 20.8px;
}
.acs-agent[data-active] {
  background: var(--as-chip);
  box-shadow: none;
  color: var(--as-ink);
}
</style>
