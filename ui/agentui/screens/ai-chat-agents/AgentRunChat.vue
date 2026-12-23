<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowReactive, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellChat } from '../app-shell/shell'
import ChatSidebar from '../assistant-home/ChatSidebar.vue'
import { CHAT_NAV, CHAT_PROJECTS, type ScreenUser } from '../assistant-home/chat'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import AssistantPane from './AssistantPane.vue'
import ChatSplit from './ChatSplit.vue'
import CrewCanvas from './CrewCanvas.vue'
import PixelMark from './PixelMark.vue'
import { BLOCKS, CREW_PROMPT, CREW_SUGGESTIONS, ORCHESTRATOR_ID, crewAgents, type CrewAgent, type CrewBlock, type CrewStepState } from './crew'
import { paneChats, usePaneThread, type PaneMessage } from './pane'

const props = withDefaults(defineProps<{
  /** The prompt the screen opens with; empty starts with the team idle */
  prompt?: string
  chats?: ShellChat[]
  /** Gray lines in the chat and gray cards on the canvas */
  loading?: boolean
  /** No run yet: the team waits and the assistant offers a first prompt */
  empty?: boolean
  workspace?: string
  user?: ScreenUser
}>(), {
  prompt: CREW_PROMPT,
  chats: () => paneChats({ id: 'c-board', title: 'Board report', project: 'Q3 Campaign' }),
  loading: false,
  empty: false,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})

const emit = defineEmits<{
  /** A prompt was sent */
  prompt: [prompt: string]
  /** A block was answered, in the chat or on the agent's card */
  resolve: [agent: string, block: string, action: string]
  navigate: [label: string]
}>()

const active = ref('Board report')
const canvas = useTemplateRef<InstanceType<typeof CrewCanvas>>('canvas')
const agents = ref<CrewAgent[]>(crewAgents())
const A = (id: string) => agents.value.find(a => a.id === id)!
const title = ref('')
const blocks = shallowReactive<Record<string, { agent: string, block: CrewBlock }>>({})
const { messages, streaming, say, ask, reset } = usePaneThread()

/* ---------- The sample run ---------- */
let gen = 0
const timers = new Set<ReturnType<typeof setTimeout>>()
const waiting = new Map<string, (action: string) => void>()
const playing = ref(false)

function sleep(ms: number, g: number) {
  return new Promise<boolean>((done) => {
    const t = setTimeout(() => {
      timers.delete(t)
      done(g === gen)
    }, ms)
    timers.add(t)
  })
}
function wait(blockId: string) {
  return new Promise<string>(done => waiting.set(blockId, done))
}
function step(agent: string, id: string, label: string, state: CrewStepState = 'running') {
  const a = A(agent)
  const s = a.steps.find(x => x.id === id)
  if (s) {
    s.state = state
    s.label = label
  }
  else {
    a.steps.push({ id, label, state })
  }
}
function block(agent: string, b: CrewBlock, text: string) {
  const copy = { ...b, actions: [...b.actions] }
  A(agent).block = copy
  blocks[b.id] = { agent, block: copy }
  say(text, b.id)
}
function stop() {
  gen++
  for (const t of timers) clearTimeout(t)
  timers.clear()
  waiting.clear()
  playing.value = false
}

async function play(prompt: string) {
  stop()
  const g = gen
  playing.value = true
  agents.value = crewAgents()
  for (const k of Object.keys(blocks)) delete blocks[k]
  title.value = prompt
  reset([{ id: 'u0', role: 'user', text: prompt }])
  const ok = (v: boolean) => v && g === gen
  const next = (ms: number) => sleep(ms, g).then(ok)

  if (!await next(300)) return
  A(ORCHESTRATOR_ID).state = 'running'
  step(ORCHESTRATOR_ID, 'read', 'Reading the request')
  if (!await next(820)) return
  step(ORCHESTRATOR_ID, 'read', 'Reading the request', 'done')
  step(ORCHESTRATOR_ID, 'plan', 'Planning – 4 agents, 1 hand-off')
  if (!await next(810)) return
  step(ORCHESTRATOR_ID, 'plan', 'Planning – 4 agents, 1 hand-off', 'done')
  step(ORCHESTRATOR_ID, 'watch', 'Watching the agents')
  if (!await next(60)) return
  say('On it. Research pulls the numbers, Analyst builds the charts, Writer drafts the slides and Publisher checks and sends – I\'ll tell you when something needs you.')
  if (!await next(125)) return
  for (const a of team.value) a.state = 'queued'

  A('research').state = 'running'
  step('research', 'stripe', 'Pulling Q4 revenue from Stripe')
  if (!await next(1190)) return
  step('research', 'stripe', 'Pulling Q4 revenue from Stripe', 'done')
  step('research', 'hubspot', 'Pulling the pipeline from HubSpot')
  if (!await next(815)) return
  step('research', 'hubspot', 'Pulling the pipeline from HubSpot', 'waiting')
  A('research').state = 'waiting'
  block('research', BLOCKS.hubspot, 'Research is stuck: HubSpot isn\'t connected, and the forecast slide needs the Q4 pipeline.')
  const hub = await wait('hubspot')
  if (g !== gen) return
  A('research').state = 'running'
  if (hub === 'connect') {
    step('research', 'hubspot', 'Pulling the pipeline from HubSpot', 'running')
    if (!await next(950)) return
    step('research', 'hubspot', 'Pulling the pipeline from HubSpot', 'done')
    step('research', 'match', 'Matching 41 deals to accounts')
    if (!await next(1000)) return
    step('research', 'match', 'Matching 41 deals to accounts', 'done')
  }
  else {
    step('research', 'hubspot', 'Pulling the pipeline from HubSpot', 'skipped')
    if (!await next(330)) return
  }
  A('research').state = 'done'

  if (!await next(190)) return
  A('analyst').state = 'running'
  step('analyst', 'monthly', 'Revenue by month, against plan')
  if (!await next(1195)) return
  step('analyst', 'monthly', 'Revenue by month, against plan', 'failed')
  A('analyst').state = 'failed'
  block('analyst', BLOCKS.limit, 'Analyst hit a limit: Stripe rate-limited the revenue export. Retry, or build the deck without the monthly chart?')
  const retry = await wait('limit')
  if (g !== gen) return
  A('analyst').state = 'running'
  if (retry === 'retry') {
    step('analyst', 'monthly', 'Revenue by month, against plan', 'running')
    if (!await next(1160)) return
    step('analyst', 'monthly', 'Revenue by month, against plan', 'done')
    step('analyst', 'forecast', 'Pipeline forecast for Q1')
    if (!await next(990)) return
    step('analyst', 'forecast', 'Pipeline forecast for Q1', 'done')
  }
  else {
    step('analyst', 'monthly', 'Revenue by month, against plan', 'skipped')
    if (!await next(195)) return
  }
  step('analyst', 'headline', 'The 3 headline numbers')
  if (!await next(retry === 'retry' ? 790 : 840)) return
  step('analyst', 'headline', 'The 3 headline numbers', 'done')
  A('analyst').state = 'done'

  if (!await next(130)) return
  A('writer').state = 'running'
  step('writer', 'draft', 'Drafting 12 slides')
  if (!await next(1500)) return
  step('writer', 'draft', 'Drafting 12 slides', 'done')
  step('writer', 'notes', 'Speaker notes for each slide')
  if (!await next(880)) return
  step('writer', 'notes', 'Speaker notes for each slide', 'done')
  A('writer').state = 'done'

  if (!await next(125)) return
  A('publisher').state = 'running'
  step('publisher', 'check', 'Checking every number against Stripe')
  if (!await next(1190)) return
  step('publisher', 'check', 'Checking every number against Stripe', 'done')
  step('publisher', 'send', 'Emailing the deck to the board')
  if (!await next(560)) return
  step('publisher', 'send', 'Emailing the deck to the board', 'waiting')
  A('publisher').state = 'waiting'
  block('publisher', BLOCKS.send, 'The deck is ready – 12 slides, every number checked against Stripe. Publisher wants to email it to the 6 board members.')
  const send = await wait('send')
  if (g !== gen) return
  const sent = send === 'send'
  if (sent) {
    A('publisher').state = 'running'
    step('publisher', 'send', 'Emailing the deck to the board', 'running')
    if (!await next(740)) return
    step('publisher', 'send', 'Emailing the deck to the board', 'done')
  }
  else {
    step('publisher', 'send', 'Saved as a draft – not sent', 'done')
    if (!await next(690)) return
  }
  A('publisher').state = 'done'
  if (!await next(sent ? 255 : 200)) return
  step(ORCHESTRATOR_ID, 'watch', 'Watching the agents', 'done')
  A(ORCHESTRATOR_ID).state = 'done'
  if (!await next(sent ? 80 : 120)) return
  say(sent
    ? 'Done – the deck went to all 6 board members. It\'s also in your drive.'
    : 'Here\'s the draft – nothing was sent. Tell me what to change, or approve it when you\'re happy.', sent ? 'deck-sent' : 'deck-draft')
  playing.value = false
}

function resolve(agent: string, blockId: string, action: string) {
  const entry = blocks[blockId]
  if (!entry || entry.block.resolved) return
  const act = entry.block.actions.find(a => a.id === action)
  entry.block = { ...entry.block, resolved: act?.long ?? action }
  A(agent).block = entry.block
  blocks[blockId] = { ...entry }
  emit('resolve', agent, blockId, action)
  waiting.get(blockId)?.(action)
  waiting.delete(blockId)
}

function send(text: string) {
  emit('prompt', text)
  if (props.loading) return
  void play(text)
}

const idle = computed(() => props.empty || !title.value)
function intro() {
  stop()
  agents.value = crewAgents()
  title.value = ''
  reset([])
  say('Your agents are ready. Tell me what you need – I\'ll split it up, and you\'ll see each of them work on the right.')
}
onMounted(() => {
  if (props.loading) return
  if (props.empty || !props.prompt) intro()
  else void play(props.prompt)
})
watch(() => props.loading, (v) => {
  if (!v && !playing.value && !title.value) {
    if (props.empty || !props.prompt) intro()
    else void play(props.prompt)
  }
})
onBeforeUnmount(stop)

/* ---------- Header ---------- */
const team = computed(() => agents.value.filter(a => a.id !== ORCHESTRATOR_ID))
const doneCount = computed(() => team.value.filter(a => a.state === 'done').length)
const status = computed(() => {
  if (team.value.some(a => a.state === 'failed')) return { tone: 'error', label: 'Failed', icon: 'i-hugeicons-alert-02' }
  if (team.value.some(a => a.state === 'waiting')) return { tone: 'wait', label: 'Needs you', icon: 'i-hugeicons-alert-02' }
  return undefined
})
const busy = computed(() => streaming.value || (playing.value && !status.value))

const DECK_NEXT: Record<string, string[]> = {
  'deck-sent': ['Summarize what the board will ask', 'Schedule a follow-up'],
  'deck-draft': ['Shorten it to 8 slides', 'Send it now'],
}

function chatBlock(m: PaneMessage) {
  return m.block ? blocks[m.block] : undefined
}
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
    :side-cards="false"
    :default-collapsed="true"
    @navigate="go"
    @open-chat="c => go(c.title)"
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
        @open-chat="c => go(c.title)"
      />
    </template>

    <h1 class="sr-only">
      {{ active }}
    </h1>
    <ChatSplit label="Agents" :dot="status?.tone === 'wait' || status?.tone === 'error' ? 'work' : undefined">
      <template #chat>
        <AssistantPane class="acg-chat" :messages="messages" :busy="busy" :loading="loading" @send="send" @new-chat="intro">
          <template #block="{ message }">
            <div v-if="DECK_NEXT[message.block!]" class="flex flex-col">
              <span class="acg-file">
                <span class="acg-file-icon"><UIcon name="i-hugeicons-file-01" class="size-4" /></span>
                <span class="flex min-w-0 flex-col">
                  <b class="truncate font-medium text-(--as-strong)">Board deck Q4.pdf</b>
                  <span class="text-xs text-(--as-muted)">12 slides</span>
                </span>
              </span>
              <button v-for="s in DECK_NEXT[message.block!]" :key="s" type="button" class="acg-suggest" @click="send(s)">
                <UIcon name="i-hugeicons-arrow-right-01" class="mt-[3px] size-3.5 shrink-0 text-(--as-muted)" />{{ s }}
              </button>
            </div>
            <div v-else-if="chatBlock(message)" class="acg-ask" :data-tone="chatBlock(message)!.block.tone">
              <button type="button" class="acg-ask-head" @click="canvas?.open(chatBlock(message)!.agent)">
                <PixelMark :dots="A(chatBlock(message)!.agent).dots" :color="A(chatBlock(message)!.agent).color" :size="3" />
                {{ A(chatBlock(message)!.agent).name }}
                <UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
              </button>
              <template v-if="chatBlock(message)!.block.resolved">
                <span class="flex items-center gap-2 text-(--as-muted)">
                  <UIcon name="i-hugeicons-tick-02" class="size-3.5 text-(--acg-good)" />{{ chatBlock(message)!.block.resolved }}
                </span>
              </template>
              <template v-else>
                <b class="font-medium text-(--as-strong)">{{ chatBlock(message)!.block.title }}</b>
                <span class="flex flex-wrap gap-1.5" role="group" :aria-label="`${A(chatBlock(message)!.agent).name}: ${chatBlock(message)!.block.title}`">
                  <button
                    v-for="(act, i) in chatBlock(message)!.block.actions"
                    :key="act.id"
                    type="button"
                    class="acg-btn"
                    :data-primary="i === 0 || undefined"
                    @click="resolve(chatBlock(message)!.agent, chatBlock(message)!.block.id, act.id)"
                  >
                    <UIcon v-if="act.icon" :name="act.icon" class="size-3.5" />{{ act.long }}
                  </button>
                </span>
              </template>
            </div>
          </template>
          <template #after>
            <div v-if="idle && !loading" class="-mt-2 flex flex-col">
              <button v-for="s in CREW_SUGGESTIONS" :key="s" type="button" class="acg-suggest" @click="send(s)">
                <UIcon name="i-hugeicons-arrow-right-01" class="mt-[3px] size-3.5 shrink-0 text-(--as-muted)" />{{ s }}
              </button>
            </div>
          </template>
        </AssistantPane>
      </template>

      <template #work>
        <section class="relative h-full" aria-label="Agents">
          <header v-if="!loading" class="acg-bar" aria-label="This run">
            <span class="acg-pill min-w-0">
              <UIcon name="i-hugeicons-presentation-bar-chart-01" class="size-[15px] shrink-0" />
              <b class="truncate font-medium text-(--as-ink)" :title="title || 'No run yet'">{{ title || 'No run yet' }}</b>
            </span>
            <span class="ml-auto flex shrink-0 gap-2">
              <span class="acg-pill tabular-nums">{{ doneCount }}/{{ team.length }} done</span>
              <span v-if="status" class="acg-pill" :data-tone="status.tone" role="status">
                <UIcon :name="status.icon" class="size-3.5" />{{ status.label }}
              </span>
            </span>
          </header>
          <span v-else class="acg-bar" aria-hidden="true"><Skeleton :width="260" :height="10" :radius="5" class="mt-2.5 ml-3" /></span>
          <CrewCanvas
            ref="canvas"
            :agents="agents"
            :loading="loading"
            :empty="idle"
            @resolve="resolve"
            @again="play(title || prompt || CREW_PROMPT)"
          />
        </section>
      </template>
    </ChatSplit>
  </AppShell>
</template>

<style>
.acg-chat {
  box-shadow: inset -0.5px 0 0 var(--as-line-strong);
}
.acg-ask {
  --acg-good: #1e8a4f;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 10px;
  background: var(--as-chip);
  color: var(--as-ink);
  animation: acg-in 320ms var(--as-ease) backwards;
}
:where(.dark, [data-theme="dark"]) .acg-ask {
  --acg-good: #7dcf9f;
}
.acg-ask-head {
  display: flex;
  align-items: center;
  gap: 8px;
  align-self: flex-start;
  color: var(--as-muted);
  font-size: 12.5px;
}
.acg-ask-head:hover {
  color: var(--as-ink);
}
.acg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-size: 13px;
}
.acg-btn[data-primary] {
  background: var(--as-strong);
  box-shadow: none;
  color: var(--as-main);
}
.acg-btn:hover {
  opacity: 0.88;
}
.acg-btn:focus-visible,
.acg-suggest:focus-visible,
.acg-ask-head:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 1px;
}
.acg-suggest {
  display: flex;
  gap: 8px;
  padding: 5px 0;
  color: var(--as-ink);
  text-align: start;
  line-height: 20px;
}
.acg-suggest:hover {
  color: var(--as-strong);
}
.acg-file {
  display: flex;
  align-items: center;
  gap: 12px;
  align-self: flex-start;
  width: 240px;
  margin-bottom: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  animation: acg-in 320ms var(--as-ease) backwards;
}
.acg-file-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--as-chip);
  color: var(--as-muted);
}
.acg-bar {
  position: absolute;
  top: 10px;
  right: 10px;
  left: 10px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.acg-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-main);
  color: var(--as-muted);
  pointer-events: auto;
}
.acg-pill[data-tone="wait"] {
  background: color-mix(in srgb, #e8a33d 20%, var(--as-main));
  color: #c27c13;
}
.acg-pill[data-tone="error"] {
  background: color-mix(in srgb, #e5484d 16%, var(--as-main));
  color: #e5484d;
}
.acg-pill[data-tone="good"] {
  background: color-mix(in srgb, #1e8a4f 14%, var(--as-main));
  color: #1e8a4f;
}
:where(.dark, [data-theme="dark"]) .acg-pill[data-tone="wait"] {
  color: #f5a524;
}
:where(.dark, [data-theme="dark"]) .acg-pill[data-tone="good"] {
  color: #7dcf9f;
}
@keyframes acg-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .acg-ask,
  .acg-file {
    animation: none;
  }
}
</style>
