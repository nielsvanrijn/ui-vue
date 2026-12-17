<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellChat } from '../app-shell/shell'
import ChatSidebar from '../assistant-home/ChatSidebar.vue'
import { CHAT_NAV, CHAT_PROJECTS, type ScreenUser } from '../assistant-home/chat'
import AssistantPane from '../ai-chat-agents/AssistantPane.vue'
import ChatSplit from '../ai-chat-agents/ChatSplit.vue'
import { paneChats, usePaneThread, type PaneMessage } from '../ai-chat-agents/pane'
import SheetDialog from './SheetDialog.vue'
import StreamRich from './StreamRich.vue'
import WorkflowCanvas from './WorkflowCanvas.vue'
import WorkflowLogs from './WorkflowLogs.vue'
import {
  ASSISTANT_MARK, FLOW_NEXT, FLOW_PROMPT, FLOW_SHEET, FLOW_SUGGESTIONS, FLOW_TITLE, LIVE_ASK, SAY, SHEETS_ICON, STEPS,
  stepRun, type FlowVersion, type RunMode, type StepRun, type StepState,
} from './workflow'

const props = withDefaults(defineProps<{
  /** The prompt the screen opens with – the sample build plays it; empty starts without a workflow */
  prompt?: string
  chats?: ShellChat[]
  /** Gray lines in the chat, gray steps on the canvas and in the logs */
  loading?: boolean
  /** No workflow yet: the canvas waits and the assistant offers a first prompt */
  empty?: boolean
  workspace?: string
  user?: ScreenUser
}>(), {
  prompt: FLOW_PROMPT,
  chats: () => paneChats({ id: 'c-weekly-posts', title: FLOW_TITLE, project: 'Q3 Campaign' }),
  loading: false,
  empty: false,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})

const emit = defineEmits<{
  /** A prompt was sent – build the workflow from it */
  prompt: [prompt: string]
  /** A test run started, from the assistant or from Test workflow */
  run: [mode: RunMode]
  /** A question in the chat was answered */
  resolve: [block: string, action: string]
  publish: []
  navigate: [label: string]
}>()

const active = ref(FLOW_TITLE)
const root = ref<HTMLElement>()
const { messages, streaming, say, reset } = usePaneThread()

/* ---------- Workflow state ---------- */
const title = ref('New workflow')
const shown = ref<string[]>([])
const states = ref<Record<string, StepState>>({})
const runs = shallowRef<Record<string, StepRun | undefined>>({})
const entries = ref<string[]>([])
const mode = ref<RunMode>()
const status = ref<{ kind: 'running' | 'success' | 'warn', text: string }>()
const selected = ref<string>()
const picked = ref(false)
const glow = ref<string[]>([])
const running = ref(false)
const built = ref(false)
const published = ref(false)
const written = ref(false)
const liveAnswer = ref<string>()
const liveAsked = ref(false)
const finished = ref(false)
const version = ref<FlowVersion>('first')
const fixShown = ref(0)

const meta = computed(() => {
  const out: Record<string, { items?: string, ms?: string, text?: string }> = {}
  for (const s of STEPS) {
    const st = states.value[s.id] ?? 'idle'
    const r = runs.value[s.id]
    if (st === 'running') out[s.id] = { text: 'Running…' }
    else if (st === 'skipped') out[s.id] = { text: 'Skipped – no items on this branch' }
    else if (st === 'warn' && r) out[s.id] = { text: `${r.items} · ${r.ms}` }
    else if (st === 'done' && r) out[s.id] = { items: r.items, ms: r.ms }
  }
  return out
})

/* ---------- Timers ---------- */
let gen = 0
const timers = new Set<ReturnType<typeof setTimeout>>()
const waiting = new Map<string, (action: string) => void>()
let fixesDone: (() => void) | undefined

function sleep(ms: number, g: number) {
  return new Promise<boolean>((done) => {
    const t = setTimeout(() => {
      timers.delete(t)
      done(g === gen)
    }, ms)
    timers.add(t)
  })
}
function sayP(text: string, block?: string) {
  return new Promise<void>(done => say(text, block, done))
}
function stop() {
  gen++
  for (const t of timers) clearTimeout(t)
  timers.clear()
  waiting.clear()
  running.value = false
}

/* ---------- A test run ---------- */
function setState(id: string, st: StepState) {
  states.value = { ...states.value, [id]: st }
}
function start(id: string) {
  setState(id, 'running')
  if (!entries.value.includes(id)) entries.value = [...entries.value, id]
}
function finish(id: string) {
  setState(id, runs.value[id]?.state ?? 'done')
  if (!picked.value) selected.value = id
}

async function runFlow(v: FlowVersion, m: RunMode, g: number) {
  running.value = true
  mode.value = m
  version.value = v
  runs.value = Object.fromEntries(STEPS.map(s => [s.id, stepRun(s.id, v)]))
  states.value = {}
  entries.value = []
  selected.value = undefined
  picked.value = false
  status.value = { kind: 'running', text: 'Running…' }
  emit('run', m)
  const ok = (v: boolean) => v && g === gen
  if (!ok(await sleep(250, g))) return false
  start('trigger')
  if (!ok(await sleep(500, g))) return false
  finish('trigger')
  start('read')
  if (!ok(await sleep(1000, g))) return false
  finish('read')
  start('ask')
  start('write')
  if (!ok(await sleep(800, g))) return false
  finish('ask')
  if (!ok(await sleep(1200, g))) return false
  finish('write')
  start('check')
  if (!ok(await sleep(500, g))) return false
  finish('check')
  if (v === 'first') {
    setState('save', 'skipped')
    if (!ok(await sleep(250, g))) return false
    start('review')
    if (!ok(await sleep(750, g))) return false
    finish('review')
    status.value = { kind: 'warn', text: '2 posts flagged for review · 2.9s' }
  }
  else {
    setState('review', 'skipped')
    start('save')
    if (!ok(await sleep(1000, g))) return false
    finish('save')
    status.value = { kind: 'success', text: 'Success in 3.0s' }
  }
  running.value = false
  return true
}

/* ---------- The sample build ---------- */
function clear() {
  title.value = 'New workflow'
  shown.value = []
  states.value = {}
  runs.value = {}
  entries.value = []
  mode.value = undefined
  status.value = undefined
  selected.value = undefined
  picked.value = false
  built.value = false
  published.value = false
  written.value = false
  liveAnswer.value = undefined
  liveAsked.value = false
  finished.value = false
  fixShown.value = 0
  sheetOpen.value = false
}

async function play(prompt: string) {
  stop()
  const g = gen
  clear()
  reset([{ id: 'u0', role: 'user', text: prompt }])
  const ok = (v: boolean) => v && g === gen
  if (!ok(await sleep(250, g))) return
  await sayP(SAY.plan)
  if (g !== gen) return
  title.value = FLOW_TITLE
  for (const s of STEPS) {
    shown.value = [...shown.value, s.id]
    if (!ok(await sleep(470, g))) return
  }
  built.value = true
  if (!ok(await sleep(300, g))) return
  await sayP(SAY.built)
  if (!ok(await sleep(700, g))) return
  if (!(await runFlow('first', 'sample', g))) return
  if (!ok(await sleep(500, g))) return

  await sayP(SAY.found, 'fixes')
  if (g !== gen) return
  await new Promise<void>(done => (fixesDone = done))
  if (g !== gen) return
  glow.value = ['write', 'save']
  if (!ok(await sleep(1600, g))) return
  glow.value = []
  if (!ok(await sleep(500, g))) return
  if (!(await runFlow('fixed', 'sample', g))) return
  if (!ok(await sleep(500, g))) return

  liveAsked.value = true
  await sayP(SAY.passed, 'live')
  const answer = await new Promise<string>(done => waiting.set('live', done))
  if (g !== gen) return
  if (answer === 'run') {
    if (!ok(await sleep(300, g))) return
    if (!(await runFlow('fixed', 'live', g))) return
    written.value = true
    if (!ok(await sleep(300, g))) return
    await sayP(SAY.done, 'sheet')
  }
  else {
    await sayP(SAY.later)
  }
  finished.value = true
  // The pane scrolls on new messages only; bring the follow-ups into view too
  nextTick(() => {
    const el = root.value?.querySelector<HTMLElement>('.aqp .overflow-y-auto')
    el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  })
}

function onFix(i: number) {
  fixShown.value = i + 1
  if (fixShown.value > SAY.fixes.length) {
    fixesDone?.()
    fixesDone = undefined
  }
}

function resolve(action: 'run' | 'later') {
  if (liveAnswer.value) return
  liveAnswer.value = action === 'run' ? 'Run live test' : 'Not yet'
  emit('resolve', 'live', action)
  waiting.get('live')?.(action)
  waiting.delete('live')
}

function send(text: string) {
  emit('prompt', text)
  if (props.loading) return
  void play(text)
}

function intro() {
  stop()
  clear()
  reset([])
  say(SAY.intro)
}

function test() {
  if (running.value || !built.value) return
  void runFlow(version.value, 'sample', gen)
}

function publish() {
  published.value = true
  emit('publish')
}

onMounted(() => {
  if (props.loading) return
  if (props.empty || !props.prompt) intro()
  else void play(props.prompt)
})
watch(() => props.loading, (v) => {
  if (!v && !messages.value.length) {
    if (props.empty || !props.prompt) intro()
    else void play(props.prompt)
  }
})
onBeforeUnmount(stop)

/* ---------- Selection, logs and the sheet ---------- */
const logsFolded = ref(false)
function select(id: string) {
  selected.value = id
  picked.value = true
  logsFolded.value = false
}

const work = ref<HTMLElement>()
const logsH = ref<number>()
const LOGS_MIN = 120
function clampLogs(v: number) {
  const max = (work.value?.offsetHeight ?? 830) - 180
  return Math.min(max, Math.max(LOGS_MIN, v))
}
function dragLogs(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const box = work.value!
  const logs = box.querySelector('.caw-logs') as HTMLElement
  const scale = box.getBoundingClientRect().height / (box.offsetHeight || 1)
  const y0 = e.clientY
  const h0 = logs.offsetHeight
  logsFolded.value = false
  const move = (ev: PointerEvent) => (logsH.value = clampLogs(h0 - (ev.clientY - y0) / scale))
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
}
function keyLogs(e: KeyboardEvent) {
  const now = logsH.value ?? 252
  const n = e.shiftKey ? 40 : 10
  const next = e.key === 'ArrowUp' ? now + n : e.key === 'ArrowDown' ? now - n : e.key === 'Home' ? LOGS_MIN : e.key === 'End' ? clampLogs(9999) : undefined
  if (next === undefined) return
  e.preventDefault()
  logsFolded.value = false
  logsH.value = clampLogs(next)
}
const workStyle = computed(() => ({ gridTemplateRows: `minmax(0, 1fr) ${logsFolded.value ? 40 : logsH.value ?? 252}px` }))

const sheetOpen = ref(false)
let opener: HTMLElement | undefined
function openSheet(el?: HTMLElement) {
  opener = el
  sheetOpen.value = true
}
function closeSheet() {
  sheetOpen.value = false
  nextTick(() => opener?.focus())
}

const needsYou = computed(() => liveAsked.value && !liveAnswer.value && !streaming.value)
const busy = computed(() => streaming.value || running.value)
const idle = computed(() => props.empty || !messages.value.some(m => m.role === 'user'))

function go(label: string) {
  active.value = label
  emit('navigate', label)
}
function isBlock(m: PaneMessage, b: string) {
  return m.block === b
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
      {{ title }}
    </h1>
    <div ref="root" class="caw-root h-full">
    <ChatSplit label="Workflow" resizable :dot="needsYou ? 'chat' : undefined">
      <template #chat>
        <AssistantPane class="caw-chat" :messages="messages" :busy="busy" :loading="loading" :mark="ASSISTANT_MARK" @send="send" @new-chat="intro">
          <template #block="{ message }">
            <div v-if="isBlock(message, 'fixes')" class="caw-fixes" dir="auto">
              <ol>
                <template v-for="(fix, i) in SAY.fixes" :key="i">
                  <li v-if="i <= fixShown">
                    <StreamRich :text="fix" @done="onFix(i)" />
                  </li>
                </template>
              </ol>
              <p v-if="fixShown >= SAY.fixes.length">
                <StreamRich :text="SAY.again" @done="onFix(SAY.fixes.length)" />
              </p>
            </div>

            <div v-else-if="isBlock(message, 'live')">
              <p v-if="liveAnswer" class="caw-answered">
                <UIcon name="i-hugeicons-tick-02" class="size-3.5 text-(--caw-good)" />{{ liveAnswer }}
              </p>
              <div v-else class="caw-ask">
                <b class="font-medium text-(--as-strong)">{{ LIVE_ASK.title }}</b>
                <span class="text-(--as-muted)">{{ LIVE_ASK.text }}</span>
                <span class="mt-2.5 flex flex-wrap gap-1.5" role="group" :aria-label="LIVE_ASK.title">
                  <button type="button" class="caw-btn" data-primary @click="resolve('run')">
                    <UIcon name="i-hugeicons-play" class="size-3.5" />Run live test
                  </button>
                  <button type="button" class="caw-btn" @click="resolve('later')">Not yet</button>
                </span>
              </div>
            </div>

            <button v-else-if="isBlock(message, 'sheet')" type="button" class="caw-file" aria-haspopup="dialog" @click="openSheet($event.currentTarget as HTMLElement)">
              <span class="caw-file__icon"><UIcon :name="SHEETS_ICON" class="size-4" /></span>
              <span class="grid min-w-0 text-start">
                <b class="truncate font-medium text-(--as-strong)">{{ FLOW_SHEET }}</b>
                <small class="truncate text-xs text-(--as-muted)">2 rows updated</small>
              </span>
            </button>
          </template>
          <template #after>
            <div v-if="!loading && ((idle && !streaming) || finished)" class="-mt-2 flex flex-col">
              <button v-for="s in (finished ? FLOW_NEXT : FLOW_SUGGESTIONS)" :key="s" type="button" class="caw-suggest" @click="send(s)">
                <UIcon name="i-hugeicons-arrow-right-01" class="mt-[3px] size-3.5 shrink-0 text-(--as-muted)" />{{ s }}
              </button>
            </div>
          </template>
        </AssistantPane>
      </template>

      <template #work>
        <section ref="work" class="caw-work" aria-label="Workflow" :style="workStyle">
          <WorkflowCanvas
            :shown="shown"
            :states="states"
            :meta="meta"
            :selected="selected"
            :glow="glow"
            :title="title"
            :ghost="!shown.length"
            :loading="loading"
            :running="running"
            :needs-you="needsYou"
            :published="published"
            :ready="built"
            @select="select"
            @test="test"
            @publish="publish"
          />
          <div
            class="caw-split caw-split--logs"
            role="separator"
            tabindex="0"
            aria-orientation="horizontal"
            aria-label="Resize the logs"
            :aria-valuenow="logsFolded ? 40 : logsH ?? 252"
            :aria-valuemin="LOGS_MIN"
            aria-keyshortcuts="ArrowUp ArrowDown Home End"
            :style="{ bottom: `${(logsFolded ? 40 : logsH ?? 252) - 6}px` }"
            @pointerdown="dragLogs"
            @dblclick="logsH = undefined"
            @keydown="keyLogs"
          />
          <WorkflowLogs
            v-model:folded="logsFolded"
            :entries="entries"
            :states="states"
            :runs="runs"
            :mode="mode"
            :status="status"
            :selected="selected"
            :loading="loading"
            @select="select"
            @open-sheet="openSheet"
          />
          <SheetDialog v-if="sheetOpen" :written="written" @close="closeSheet" />
        </section>
      </template>
    </ChatSplit>
    </div>
  </AppShell>
</template>

<style>
.caw-chat {
  box-shadow: inset -0.5px 0 0 var(--as-line-strong);
}
.caw-work {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  height: 100%;
}
.caw-split--logs {
  right: 0;
  left: 0;
  height: 12px;
  cursor: row-resize;
}
.caw-split--logs::after {
  right: 0;
  left: 0;
  top: 5.5px;
  height: 1px;
}
.caw-fixes {
  color: var(--as-ink);
  line-height: 20px;
}
.caw-fixes ol {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: -2px 0 8px;
  padding-left: 20px;
  list-style: decimal;
}
.caw-fixes li::marker {
  color: var(--as-muted);
}
.caw-fixes p {
  margin: 0;
}
.caw-ask {
  display: grid;
  gap: 4px;
  padding: 10px 12px 12px;
  border-radius: 10px;
  background: var(--as-chip);
  color: var(--as-ink);
  line-height: 20px;
  animation: caw-pop 320ms var(--as-ease) backwards;
}
.caw-ask > span:not([role]) {
  line-height: 18px;
}
.caw-answered {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 7px 12px;
  border-radius: 8px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 12px;
}
.caw-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-weight: 500;
}
.caw-btn[data-primary] {
  background: var(--as-ink);
  box-shadow: none;
  color: var(--as-main);
}
.caw-btn:hover {
  opacity: 0.88;
}
.caw-btn:focus-visible,
.caw-suggest:focus-visible,
.caw-file:focus-visible,
.caw-split--logs:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 1px;
}
.caw-file {
  display: flex;
  align-items: center;
  gap: 12px;
  align-self: flex-start;
  width: 240px;
  padding: 10px 12px 10px 10px;
  border-radius: 10px;
  background: var(--as-chip);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
  line-height: 18px;
  animation: caw-pop 320ms var(--as-ease) backwards;
}
.caw-file:hover {
  background: var(--as-select);
}
.caw-file__icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.caw-suggest {
  display: flex;
  gap: 8px;
  padding: 5px 0;
  color: var(--as-ink);
  text-align: start;
  line-height: 20px;
}
.caw-suggest:hover {
  color: var(--as-strong);
}
@media (prefers-reduced-motion: reduce) {
  .caw-ask,
  .caw-file {
    animation: none;
  }
}
</style>
