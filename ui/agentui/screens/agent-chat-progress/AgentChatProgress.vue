<script lang="ts">
import type { ShellChat } from '../app-shell/shell'
import type { ChatMessage } from '../assistant-home/chat'

export interface ProgressTool {
  name: string
  summary: string
  icon: string
  duration: number
  args: Record<string, unknown>
  result: Record<string, unknown>
}

export const TOOLS: Record<string, ProgressTool> = {
  notion: { name: 'notion.search', summary: 'Searched your call notes in Notion', icon: 'i-simple-icons-notion', duration: 4200, args: { query: 'Sales calls', workspace: 'Sales', since: '30 days' }, result: { pages: 12, newest: 'Northwind – demo call', read: ['Northwind – demo call', 'Globex – intro', 'Initech – pricing'] } },
  drive: { name: 'drive.read_file', summary: 'Read Team Directory (Meetings)', icon: 'i-logos-google-drive', duration: 1800, args: { file: 'Team Directory (Meetings)', sheet: 'People' }, result: { rows: 14, columns: ['name', 'email', 'team'] } },
  match: { name: 'directory.match_people', summary: 'Checked the call\'s people against the team list', icon: 'i-hugeicons-user-multiple-02', duration: 2600, args: { call: 'Northwind – demo call', people: ['Dana Wright', 'Jo Park', 'Sam Lee'] }, result: { team: ['Dana Wright', 'Sam Lee'], customer: ['Jo Park'], note: 'jo.park@gmail.com isn\'t in the Team Directory' } },
}

export const PROGRESS_CHATS: ShellChat[] = [
  { id: 'c-q3-messaging', title: 'Q3 launch messaging', pinned: true },
  { id: 'c-follow-up', title: 'Follow-up after sales calls', project: 'Q3 Campaign' },
  { id: 'c-ad-hooks', title: 'Ad hooks for the linen overshirt', project: 'Q3 Campaign', unread: true },
  { id: 'c-budget', title: 'Q3 budget split by channel', project: 'Q3 Campaign' },
  { id: 'c-onboarding', title: 'Onboarding email draft' },
  { id: 'c-calendar', title: 'August content calendar' },
]

export const PROGRESS_THREAD: ChatMessage[] = [
  { id: 'u1', role: 'user', text: 'Can you automate the follow-up after our sales calls? The notes are in Notion, the team list is in Drive.' },
  {
    id: 'a1',
    role: 'assistant',
    blocks: [
      { slot: 'tool-notion' },
      { p: 'I read your last twelve call notes. Every follow-up has the same three parts: a thank-you, the next step you agreed on and the offer as a link.' },
      { slot: 'tool-drive' },
      { h: 'What happens after each call now:' },
      { ul: ['The notes are read as soon as the call ends in Notion', 'Everyone in the Team Directory counts as your side, the rest as the customer', 'A follow-up email is drafted from the offer template and waits in Slack for your OK'] },
    ],
  },
  { id: 'u2', role: 'user', text: 'Why did the first draft treat Jo from our team as the customer?' },
  {
    id: 'a2',
    role: 'assistant',
    blocks: [
      { slot: 'tool-match' },
      { p: 'Jo joined the call with a personal Gmail address, and only work addresses were in the Team Directory. I added Jo\'s Gmail there – the next draft counts Jo as your side. If more of you join from personal addresses, add them to the list the same way.' },
    ],
  },
]

export const STEPS = [
  'Read the call notes in Notion',
  'Load the Team Directory from Drive',
  'Write the follow-up template',
  'Draft a test email for Northwind',
  'Fix how team and customer are told apart',
]

export const OUTPUTS = [
  { name: 'Team Directory', source: 'Google Sheets', icon: 'i-simple-icons-googlesheets', color: '#1fa463' },
  { name: 'Offer template.docx', source: 'Word', icon: 'i-simple-icons-microsoftword', color: '#2b7cd3' },
  { name: 'call-notes-summary.md', source: 'Markdown', icon: 'i-simple-icons-markdown', color: 'var(--as-muted)' },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import ToolCallCard from '../../agents/tool-call-card/ToolCallCard.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import ChatThread from '../assistant-home/ChatThread.vue'
import { CHAT_NAV, CHAT_PROJECTS, useChatThread, type ScreenUser } from '../assistant-home/chat'
import MidName from './MidName.vue'

const props = withDefaults(defineProps<{
  workspace?: string
  user?: ScreenUser
  /** Placeholders for the messages, tool calls, steps, outputs and what was used; sending waits */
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
  /** A sidebar item; Folders from an output */
  navigate: [label: string]
}>()

const TITLE = 'Follow-up after sales calls'
const active = ref(TITLE)
const chats = computed(() => (props.empty ? [] : PROGRESS_CHATS))
const { messages, busy, send } = useChatThread(PROGRESS_THREAD)
const pending = ref<string>()
const scroller = useTemplateRef<HTMLElement>('scroller')

// The panel is part of the page; narrow, it slides over the chat
const root = useTemplateRef<HTMLElement>('root')
const narrow = ref(false)
// Open beside the chat when wide; as an overlay, closed until asked for, when narrow
const wideOpen = ref(true)
const drawerOpen = ref(false)
const open = computed({
  get: () => (narrow.value ? drawerOpen.value : wideOpen.value),
  set: (v: boolean) => {
    if (narrow.value) drawerOpen.value = v
    else wideOpen.value = v
  },
})
const toggleBtn = useTemplateRef<HTMLButtonElement>('toggleBtn')
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([e]) => {
    if (!e?.contentRect.width) return
    narrow.value = e.contentRect.width < 720
    if (!narrow.value) drawerOpen.value = false
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())
function setOpen(v: boolean) {
  open.value = v
  if (!v) nextTick(() => toggleBtn.value?.focus())
}

const folds = ref({ progress: true, outputs: true, used: true })
const earlier = ref(false)
const outputs = computed(() => (props.empty ? [] : OUTPUTS))
const steps = computed(() => (props.empty ? [] : STEPS))
const shownSteps = computed(() => (earlier.value ? steps.value : steps.value.slice(-2)))

function ask(text: string) {
  if (props.loading || props.empty) {
    pending.value = text
    return
  }
  send(text, [{ p: `On it – I'll check “${text}” against the call notes and the Team Directory and add a step on the right when it's done.` }])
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

function go(label: string) {
  active.value = label
  emit('navigate', label)
}
function openChat(c: ShellChat) {
  go(c.title)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && narrow.value && open.value) setOpen(false)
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
    :side-cards="false"
    @navigate="go"
    @open-chat="openChat"
  >

    <div ref="root" class="acp relative grid h-full grid-rows-[minmax(0,1fr)]" :data-narrow="narrow || undefined" :class="open && !narrow ? 'grid-cols-[minmax(0,1fr)_300px]' : 'grid-cols-1'" @keydown="onKey">
      <section class="flex min-h-0 min-w-0 flex-col" aria-label="Chat">
        <header class="flex h-12 shrink-0 items-center justify-end gap-2 pr-3 pl-5">
          <h1 class="sr-only">
            {{ empty ? 'New chat' : TITLE }}
          </h1>
          <button
            v-if="!open || narrow"
            ref="toggleBtn"
            type="button"
            class="as-icon-btn w-auto! gap-1.5 px-2"
            :aria-expanded="open"
            aria-controls="acp-side"
            :aria-label="`${open ? 'Hide' : 'Show'} progress${outputs.length ? ` – ${outputs.length + 1} outputs` : ''}`"
            @click="setOpen(!open)"
          >
            <span class="flex items-center gap-[5px]">
              <UIcon name="i-hugeicons-left-to-right-list-bullet" class="size-4" />
              <span v-if="outputs.length" class="text-xs tabular-nums">{{ outputs.length + 1 }}</span>
            </span>
          </button>
        </header>

        <div ref="scroller" class="acp-scroll min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6">
          <div v-if="loading" class="mx-auto flex max-w-[680px] flex-col gap-[18px]" aria-busy="true" aria-label="Loading the chat">
            <Skeleton width="80%" :height="60" :radius="16" class="self-end" />
            <Skeleton :height="44" :radius="10" />
            <div class="flex flex-col">
              <Skeleton :height="10" line="22px" /><Skeleton width="40%" :height="10" line="22px" />
            </div>
            <Skeleton :height="44" :radius="10" />
            <div class="flex flex-col">
              <Skeleton width="34%" :height="10" line="22px" /><Skeleton width="70%" :height="10" line="22px" /><Skeleton width="86%" :height="10" line="22px" /><Skeleton width="76%" :height="10" line="22px" />
            </div>
          </div>
          <div v-else-if="empty" class="grid h-full place-items-center">
            <EmptyState bare title="No chats yet" text="Ask for a task – the steps it takes, what it makes and what it uses show up beside the chat." icon="i-hugeicons-bubble-chat">
              <template #action>
                <UButton color="neutral" variant="outline" size="sm" label="Start a chat" @click="go('New chat')" />
              </template>
            </EmptyState>
          </div>
          <ChatThread v-else class="acp-thread mx-auto max-w-[680px]" :messages="messages" role="log" aria-live="polite" :aria-busy="busy" aria-label="Conversation">
            <template v-for="(t, key) in TOOLS" :key="key" #[`block-tool-${key}`]>
              <ToolCallCard class="w-full" :name="t.name" status="success" :summary="t.summary" :duration="t.duration" :args="t.args" :result="t.result">
                <template #icon>
                  <UIcon :name="t.icon" class="size-4" />
                </template>
              </ToolCallCard>
            </template>
          </ChatThread>
        </div>

        <div class="acp-foot shrink-0 px-6 pb-5">
          <ChatComposer plus-menu="full" class="mx-auto max-w-[680px]!" placeholder="Reply…" :tray="false" @send="ask" />
        </div>
      </section>

      <div v-if="narrow && open" class="absolute inset-0 z-10" aria-hidden="true" @click="setOpen(false)" />
      <aside
        v-show="open"
        id="acp-side"
        class="acp-side min-w-0 overflow-y-auto"
        :class="narrow && 'absolute inset-y-0 right-0 z-20 w-[300px] max-w-[calc(100%-40px)]'"
        aria-label="Progress"
      >
        <div class="relative px-4 pb-5">
          <button type="button" class="as-icon-btn absolute top-3 right-3 size-[26px]! rounded-[7px]!" aria-label="Hide progress" @click="setOpen(false)">
            <UIcon name="i-hugeicons-multiplication-sign" class="size-4" />
          </button>

          <!-- Progress -->
          <section class="acp-section">
            <h2 class="acp-head">
              <button type="button" :aria-expanded="folds.progress" @click="folds.progress = !folds.progress">
                Progress<UIcon name="i-hugeicons-arrow-down-01" class="acp-chev" :data-open="folds.progress || undefined" />
              </button>
            </h2>
            <div class="acp-fold" :data-open="folds.progress || undefined" :inert="!folds.progress || undefined">
              <div>
                <div v-if="loading" class="flex flex-col gap-3 pt-1">
                  <Skeleton v-for="w in ['60%', '80%', '70%']" :key="w" :width="w" :height="9" />
                </div>
                <p v-else-if="!steps.length" class="acp-none">
                  No steps yet – they show up here as it works.
                </p>
                <template v-else>
                  <div v-if="steps.length > 2" class="acp-trail relative pb-[9px] pl-[26px]">
                    <button type="button" class="acp-earlier" :aria-expanded="earlier" @click="earlier = !earlier">
                      {{ earlier ? 'Hide earlier steps' : `${steps.length - 2} earlier steps` }}
                    </button>
                  </div>
                  <ol class="m-0 list-none p-0" aria-live="polite">
                    <li v-for="(s, i) in shownSteps" :key="s" class="acp-step" :data-last="i === shownSteps.length - 1 || undefined">
                      <span class="acp-mark" aria-hidden="true"><UIcon v-if="i === shownSteps.length - 1" name="i-hugeicons-tick-02" class="size-3" /></span>
                      <span :title="s">{{ s }}<span class="sr-only"> – done</span></span>
                    </li>
                  </ol>
                </template>
              </div>
            </div>
          </section>

          <!-- Outputs -->
          <section v-if="loading || outputs.length" class="acp-section">
            <h2 class="acp-head">
              <button type="button" :aria-expanded="folds.outputs" @click="folds.outputs = !folds.outputs">
                Outputs<UIcon name="i-hugeicons-arrow-down-01" class="acp-chev" :data-open="folds.outputs || undefined" />
              </button>
            </h2>
            <div class="acp-fold" :data-open="folds.outputs || undefined" :inert="!folds.outputs || undefined">
              <div>
                <template v-if="loading">
                  <Skeleton :height="132" :radius="10" />
                  <div class="mt-3 flex flex-col gap-3">
                    <Skeleton v-for="w in ['70%', '60%', '75%']" :key="w" :width="w" :height="10" />
                  </div>
                </template>
                <template v-else>
                  <button type="button" class="acp-preview grid w-full gap-0.5 pt-0.5 text-left" @click="go('Folders')">
                    <span class="acp-page" aria-hidden="true">
                      <b>Northwind: follow-up</b>
                      <i>Thanks for the demo today – here is what we agreed on and the offer we promised.</i>
                      <span class="grid gap-1.5 pt-1"><span /><span class="w-[82%]" /><span class="w-[64%]" /></span>
                    </span>
                    <span class="flex items-center gap-[9px]">
                      <UIcon name="i-simple-icons-googledocs" class="size-[18px] shrink-0" style="color: #4285f4" />
                      <span class="grid min-w-0">
                        <MidName name="Northwind – follow-up email" class="text-[12.5px]/[18px] text-(--as-ink)" />
                        <span class="text-[11.5px]/4 text-(--as-muted)">Google Docs</span>
                      </span>
                    </span>
                  </button>
                  <ul class="m-0 mt-2 -mx-1 grid list-none gap-px p-0">
                    <li v-for="o in outputs" :key="o.name">
                      <button type="button" class="acp-row" @click="go('Folders')">
                        <UIcon :name="o.icon" class="size-[18px] shrink-0" :style="{ color: o.color }" />
                        <MidName :name="o.name" class="min-w-0 flex-1 text-[12.5px]/[18px] text-(--as-ink)" />
                        <span class="acp-meta">{{ o.source }}</span>
                      </button>
                    </li>
                  </ul>
                </template>
              </div>
            </div>
          </section>

          <!-- Used in this session -->
          <section v-if="loading || !empty" class="acp-section">
            <h2 class="acp-head">
              <button type="button" :aria-expanded="folds.used" @click="folds.used = !folds.used">
                Used in this session<UIcon name="i-hugeicons-arrow-down-01" class="acp-chev" :data-open="folds.used || undefined" />
              </button>
            </h2>
            <div class="acp-fold" :data-open="folds.used || undefined" :inert="!folds.used || undefined">
              <div>
                <div v-if="loading" class="mt-2 flex flex-col gap-3.5">
                  <Skeleton v-for="w in ['55%', '65%', '50%', '60%']" :key="w" :width="w" :height="10" />
                </div>
                <ul v-else class="m-0 mt-2 -mx-1 grid list-none gap-px p-0">
                  <li class="acp-row">
                    <UIcon name="i-hugeicons-attachment-01" class="acp-ico" /><span class="flex-1">Uploads</span><span class="acp-meta">call-screenshot.png +1</span>
                  </li>
                  <li class="acp-row">
                    <UIcon name="i-hugeicons-plug-01" class="acp-ico" /><span class="flex-1">Connectors</span>
                    <span class="flex gap-1.5" aria-label="Notion, Google Drive and Slack"><UIcon name="i-simple-icons-notion" class="size-[15px]" /><UIcon name="i-logos-google-drive" class="size-[15px]" /><UIcon name="i-logos-slack-icon" class="size-[15px]" /></span>
                  </li>
                  <li class="acp-row">
                    <UIcon name="i-hugeicons-globe-02" class="acp-ico" /><span class="flex-1">Web search</span><span class="acp-meta">2 pages</span>
                  </li>
                  <li class="acp-row">
                    <UIcon name="i-hugeicons-magic-wand-01" class="acp-ico" /><span class="flex-1">Skills</span><span class="acp-meta">sales-follow-up</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  </AppShell>
</template>

<style>
.acp[data-narrow] .acp-scroll { padding: 8px 16px 16px; }
.acp[data-narrow] .acp-foot { padding: 0 8px 8px; }
.acp-thread {
  gap: 18px;
}
.acp-thread .asct-answer {
  gap: 10px;
}
.acp-thread .asct-user {
  max-width: 80%;
  border-radius: 16px;
  padding: 9px 14px;
  line-height: 21px;
}
.acp-thread .asct-answer > p,
.acp-thread .asct-list {
  line-height: 22px;
}
.acp-side {
  border-left: 1px solid var(--as-line);
  background: var(--as-main);
}
.acp-section {
  padding: 12px 0;
}
.acp-section + .acp-section {
  border-top: 1px solid var(--as-line);
}
.acp-head {
  margin: 0 0 6px;
  transition: margin-bottom 260ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.acp-head:has(> button[aria-expanded="false"]) {
  margin-bottom: 0;
}
.acp-head button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  margin-left: -6px;
  padding: 0 6px;
  border-radius: 7px;
  color: var(--as-ink);
  font-size: 13px;
  font-weight: 500;
}
.acp-head button {
  transition: background-color 120ms ease;
}
.acp-head button:hover {
  background: var(--as-chip);
}
.acp-chev {
  width: 13px;
  height: 13px;
  color: var(--as-muted);
  transform: rotate(-90deg);
  transition: transform 220ms ease;
}
.acp-chev[data-open] {
  transform: none;
}
.acp-fold {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 260ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.acp-fold[data-open] {
  grid-template-rows: 1fr;
}
.acp-fold[data-open] > div {
  opacity: 1;
}
.acp-fold > div {
  min-height: 0;
  opacity: 0;
  transition: opacity 200ms ease;
  margin: 0 -4px;
  padding: 0 4px;
  overflow: hidden;
}
.acp-none {
  margin: 0;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.acp-trail::before,
.acp-step:not([data-last])::before {
  content: "";
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 7.5px;
  border-left: 1px dashed var(--as-line-strong);
}
.acp-earlier {
  margin: -2px 0 0 -6px;
  padding: 2px 6px;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.acp-earlier:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.acp-step {
  position: relative;
  padding: 0 0 9px 26px;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.acp-step[data-last] {
  padding-bottom: 0;
}
.acp-mark {
  position: absolute;
  top: 1px;
  left: 0;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
}
.acp-step[data-last] .acp-mark {
  border-radius: 50%;
  background: var(--as-muted);
  color: var(--as-main);
}
.acp-page {
  display: grid;
  gap: 6px;
  margin-bottom: 6px;
  padding: 16px 18px;
  border-radius: 10px;
  background: var(--as-main);
  box-shadow: 0 0 0 1px var(--as-line), 0 1px 2px rgba(0, 0, 0, 0.06);
}
.acp-page b {
  color: var(--as-ink);
  font-family: ui-serif, Georgia, serif;
  font-size: 15px;
  font-weight: 500;
  line-height: 20px;
}
.acp-page i {
  color: var(--as-text);
  font-size: 10.5px;
  font-style: normal;
  line-height: 15px;
}
.acp-page span span {
  display: block;
  height: 5px;
  border-radius: 3px;
  background: var(--as-chip);
}
.acp-preview:hover .acp-page {
  box-shadow: 0 0 0 1px var(--as-line-strong), 0 1px 2px rgba(0, 0, 0, 0.06);
}
.acp-row {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  height: 32px;
  padding: 0 4px;
  border-radius: 7px;
  color: var(--as-ink);
  font-size: 12.5px;
  line-height: 18px;
  text-align: left;
}
button.acp-row:hover {
  background: var(--as-hover);
}
.acp-ico {
  width: 18px;
  height: 18px;
  padding: 1px;
  flex-shrink: 0;
  color: var(--as-muted);
}
.acp-meta {
  flex-shrink: 0;
  max-width: 50%;
  overflow: hidden;
  color: var(--as-muted);
  font-size: 11.5px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
