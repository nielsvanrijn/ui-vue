<script lang="ts">
import type { ShellArtifact, ShellGroup, ShellNavItem, ShellUser, WorkspaceSource } from '../app-shell/shell'
import type { ChatModel } from '../../chat/chat-composer/ChatComposer.vue'
import type {
  ThreadAnswer, ThreadAttachment, ThreadConnection, ThreadDecision, ThreadLabels, ThreadMessage, ThreadSimulate, ThreadTaskDetail,
} from './thread'

const GROUPS: ShellGroup[] = [{ label: 'Workspace', items: [{ label: 'Settings', icon: 'i-hugeicons-settings-01' }] }]
const RETRY_STEPS = [5, 10, 20, 30]
const UPLOAD_RATE = 3e6
const SAMPLE_DICTATION = 'Use Kafka if replay holds up – I\'ll confirm after lunch.'
const MIN = 60_000

export interface AgentThreadProps {
  workspace?: string
  /** The conversation; pass a stable array – the screen follows it. Left out: the sample */
  messages?: ThreadMessage[]
  /** Your app's connection state; left out, the screen follows the browser's online / offline events */
  connection?: ThreadConnection
  /** When you were last here (ms): a "While you were away" card sums up what came after */
  lastSeen?: number
  /** Minutes in another tab after which coming back shows the away card */
  awayAfter?: number
  /** The decisions waiting on you, in order; the first docks above the composer */
  decisions?: ThreadDecision[]
  /** What a task's tab shows, by task id */
  tasks?: Record<string, ThreadTaskDetail>
  /** The head's "9 running · 5 need you" */
  running?: { running: number, needs: number }
  artifacts?: Record<string, ShellArtifact>
  /** Suggested in a New tab of the work area */
  suggested?: WorkspaceSource[]
  /** A model picker in the composer; left out, there is none */
  models?: ChatModel[]
  /** Uploads a file: report 0–1, stop on the signal, reject on failure. Left out: simulated at 3 MB/s */
  upload?: (file: File, progress: (p: number) => void, signal: AbortSignal) => Promise<void>
  /** Turns a voice note into text. Left out: a sample sentence */
  transcribe?: (clip: ThreadAttachment) => Promise<string>
  /** A preset for previews */
  simulate?: ThreadSimulate
  labels?: Partial<ThreadLabels>
  user?: ShellUser
  /** Gray messages while the thread opens */
  loading?: boolean
  /** No chat yet */
  empty?: boolean
  /** "Show in Tasks" in a task's tab (default: navigate("Tasks")) */
  onShowTask?: (taskId: string) => void
  /** "need you" with nothing docked, Open Inbox, an Asked line that isn't docked (default: navigate("Inbox")) */
  onOpenInbox?: (itemId?: string) => void
}

export type { ThreadAnswer }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { FILE_ICON, fileKind, useWorkArea } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Spinner from '../../feedback/spinner/Spinner.vue'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import TaskRing from '../agent-tasks/TaskRing.vue'
import DecisionDock from './DecisionDock.vue'
import ThreadTaskPanel from './ThreadTaskPanel.vue'
import ToolGroup from './ToolGroup.vue'
import {
  ASK_TEXT, DEFAULT_LABELS, SAMPLE_DECISIONS, SAMPLE_TASKS, SAMPLE_THREAD_ARTIFACTS, awayMessages, bytes, clock, decidedReply, latestParts,
  sampleHistory, sampleReply,
  type ThreadAgentMessage, type ThreadPart, type ThreadTaskRef, type ThreadTool, type ThreadUserMessage,
} from './thread'

const props = withDefaults(defineProps<AgentThreadProps>(), {
  workspace: 'Acme',
  awayAfter: 5,
  running: () => ({ running: 9, needs: 5 }),
  user: () => ({ name: 'Alex Morgan' }),
})

const emit = defineEmits<{
  navigate: [label: string]
  send: [text: string, attachments: ThreadAttachment[]]
  stop: []
  retry: [messageId: string]
  reconnect: []
  markRead: []
  decide: [id: string, answer: ThreadAnswer]
  later: [id: string]
  openTask: [taskId: string]
}>()

const L = computed<ThreadLabels>(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const sample = !props.messages
const now = Date.now()
const ready = ref(false)
const announce = ref('')

/* ---------- Messages and the sample player ---------- */

const list = ref<ThreadMessage[]>([])
const outbox = ref<ThreadUserMessage[]>([])
const open = ref<ThreadDecision[]>([])
const awayAt = ref<number | undefined>(props.lastSeen)
let uid = 0
const newId = (p: string) => `${p}${++uid}-${Date.now()}`

watch(() => props.messages, (m) => {
  if (m) list.value = m.map(x => ({ ...x }))
})
watch(() => props.decisions, (d) => {
  if (d) open.value = [...d]
})
watch(() => props.lastSeen, v => (awayAt.value = v))

function preset(): { messages: ThreadMessage[], decisions: string[], play?: ThreadPart[] } {
  const base = sampleHistory(now)
  const ask: ThreadUserMessage = { id: 'm5', role: 'user', at: now - MIN, text: ASK_TEXT }
  const full: ThreadAgentMessage = { id: 'm6', role: 'agent', at: now - MIN + 4000, parts: latestParts() }
  switch (props.simulate) {
    case 'live': return { messages: base, decisions: [], play: latestParts() }
    case 'scrolled': return { messages: [...base, ...awayMessages(now), ask], decisions: ['empty', 'weekly'], play: latestParts() }
    case 'away': return { messages: [...base, ...awayMessages(now)], decisions: ['empty', 'weekly'] }
    case 'uploading':
    case 'dictating': return { messages: [...base, ask, full], decisions: ['queue'] }
    case 'offline': {
      const parts = latestParts()
      const text = parts[1] as { kind: 'text', text: string }
      const cut = 'Staging is ready and the load test holds. One thing I can\'t decide for you: which queue the service runs on.'
      const rest = text.text.slice(cut.length).trim()
      return {
        messages: [
          ...base,
          ask,
          { id: 'm6', role: 'agent', at: now - MIN + 4000, streaming: true, parts: [parts[0]!, { kind: 'text', text: cut }] },
          { id: 'm9', role: 'user', at: now - 20_000, text: SAMPLE_DICTATION, status: 'queued' },
        ],
        decisions: [],
        play: [{ kind: 'text', text: ` ${rest}` }, ...parts.slice(2)],
      }
    }
    case 'error': {
      const tools = (latestParts()[0] as { tools: ThreadTool[] }).tools
      tools[1] = { ...tools[1]!, status: 'failed', ms: 30000, error: 'Timed out after 30s' }
      return {
        messages: [
          ...base,
          ask,
          { id: 'm6', role: 'agent', at: now - MIN + 4000, parts: [{ kind: 'tools', id: 't3', tools }, { kind: 'error', text: 'Couldn\'t reach the staging cluster – the check timed out after 30 seconds.', retry: true }] },
          { id: 'm10', role: 'user', at: now - 30_000, text: 'Also send Dana the load test numbers.', status: 'failed' },
        ],
        decisions: [],
      }
    }
    default: return { messages: [...base, ask, full], decisions: ['queue', 'empty'] }
  }
}

const start = sample ? preset() : undefined
if (props.messages) list.value = props.messages.map(x => ({ ...x }))
else list.value = start!.messages
if (props.decisions) open.value = [...props.decisions]
else if (sample) open.value = start!.decisions.map(id => SAMPLE_DECISIONS[id]!)
if (sample && props.simulate === 'away' && awayAt.value === undefined) awayAt.value = now - 60 * MIN

const lastAgent = computed(() => [...list.value].reverse().find((m): m is ThreadAgentMessage => m.role === 'agent'))
const streaming = computed(() => !props.empty && !props.loading && !!lastAgent.value?.streaming)

// One clock drives the sample: steps run in order, each after its wait, and pause while offline or loading
interface Step { wait: number, run: () => void }
const steps: Step[] = []
let waited = 0
let clockTimer: ReturnType<typeof setInterval> | undefined
const paused = computed(() => props.loading || conn.value !== 'online')

function agent(id: string) {
  return list.value.find((m): m is ThreadAgentMessage => m.id === id && m.role === 'agent')
}
function streamParts(id: string, parts: ThreadPart[], lead = false) {
  for (const [n, part] of parts.entries()) {
    const prev = parts[n - 1]?.kind
    if (part.kind === 'tools') {
      const pid = part.id || newId('t')
      // Tools that open an answer arrive with it
      steps.push({ wait: lead && n === 0 ? 0 : 300, run: () => agent(id)?.parts.push({ kind: 'tools', id: pid, tools: part.tools.map((t, i) => ({ ...t, id: t.id || `${pid}-${i}`, status: 'running', startedAt: Date.now() })) }) })
      let at = 0
      for (const [i, t] of [...part.tools.entries()].sort((a, b) => (a[1].ms ?? 0) - (b[1].ms ?? 0))) {
        steps.push({
          wait: (t.ms ?? 0) - at,
          run: () => {
            const group = agent(id)?.parts.find(p => p.kind === 'tools' && p.id === pid) as { tools: ThreadTool[] } | undefined
            if (group?.tools[i]) group.tools[i] = { ...group.tools[i]!, status: t.status === 'running' ? 'done' : t.status }
          },
        })
        at = t.ms ?? 0
      }
      steps.push({ wait: 750, run: () => {} })
    }
    else if (part.kind === 'text') {
      const words = part.text.split(/(?<=\s)/)
      const continues = part.text.startsWith(' ')
      steps.push({
        wait: continues ? 0 : prev === 'decision' ? 530 : 200,
        run: () => {
          if (!continues) agent(id)?.parts.push({ kind: 'text', text: '' })
        },
      })
      for (let i = 0; i < words.length; i += 2) {
        const chunk = words.slice(i, i + 2).join('')
        steps.push({
          wait: 100,
          run: () => {
            const m = agent(id)
            const last = m && m.parts[lastTextIndex(m)]
            if (last?.kind === 'text') last.text += chunk
          },
        })
      }
    }
    else if (part.kind === 'decision') {
      // The question docks as it is asked
      steps.push({ wait: 530, run: () => {
        agent(id)?.parts.push(structuredClone(part))
        if (sample) dockSample(part.ask.id)
      } })
    }
    else {
      steps.push({ wait: 260, run: () => agent(id)?.parts.push(structuredClone(part)) })
    }
  }
}
function play(parts: ThreadPart[], opts: { id?: string, then?: () => void, delay?: number } = {}) {
  const id = opts.id ?? newId('a')
  if (!opts.id) {
    steps.push({ wait: opts.delay ?? 600, run: () => list.value.push({ id, role: 'agent', at: Date.now(), parts: [], streaming: true }) })
  }
  streamParts(id, parts, !opts.id)
  steps.push({
    wait: 0,
    run: () => {
      const m = agent(id)
      if (m) m.streaming = false
      opts.then?.()
    },
  })
}
function tickClock() {
  if (paused.value || !steps.length) return
  waited += 50
  while (steps.length && waited >= steps[0]!.wait) {
    waited -= steps[0]!.wait
    steps.shift()!.run()
  }
}

function stop() {
  emit('stop')
  if (!sample) return
  steps.length = 0
  waited = 0
  const m = lastAgent.value
  if (!m?.streaming) return
  m.streaming = false
  m.stopped = true
  for (const p of m.parts) {
    if (p.kind === 'tools') p.tools = p.tools.map(t => (t.status === 'running' ? { ...t, status: 'stopped', ms: t.startedAt ? Date.now() - t.startedAt : 0 } : t))
  }
  announce.value = L.value.stopped
}

function retry(id: string) {
  emit('retry', id)
  if (!sample) return
  const i = list.value.findIndex(m => m.id === id)
  const m = list.value[i]
  if (!m) return
  if (m.role === 'user') {
    m.status = 'sending'
    setTimeout(() => {
      m.status = 'sent'
      play(sampleReply(m.text), { delay: 300 })
    }, 600)
  }
  else {
    list.value.splice(i, 1)
    // A failed answer after it: send that one again too
    play(latestParts(), { delay: 200, then: () => dockSample('queue') })
  }
}

/* ---------- Sending ---------- */

const draft = ref('')
const composer = useTemplateRef<InstanceType<typeof ChatComposer>>('composer')

function send() {
  const text = draft.value.trim()
  const files = pending.value.filter(p => p.state === 'done' && !p.voice)
  if (!text && !files.length) return
  const attachments: ThreadAttachment[] = files.map(p => ({ id: p.id, name: p.name, size: p.size, file: p.file }))
  pending.value = pending.value.filter(p => !files.includes(p))
  draft.value = ''
  const msg: ThreadUserMessage = { id: newId('u'), role: 'user', at: Date.now(), text, attachments, status: conn.value === 'online' ? 'sent' : 'queued' }
  follow()
  if (msg.status === 'queued') {
    announce.value = L.value.waiting
    if (sample) list.value.push(msg)
    else outbox.value.push(msg)
    return
  }
  emit('send', text, attachments)
  if (sample) {
    list.value.push(msg)
    play(sampleReply(text || attachments.map(a => a.name).join(', ')))
  }
}
function flushOutbox() {
  if (sample) {
    for (const m of list.value) {
      if (m.role === 'user' && m.status === 'queued') {
        m.status = 'sent'
        emit('send', m.text, m.attachments ?? [])
        play(sampleReply(m.text))
      }
    }
  }
  else {
    for (const m of outbox.value) emit('send', m.text, m.attachments ?? [])
    outbox.value = []
  }
}

const shown = computed<ThreadMessage[]>(() => (sample ? list.value : [...list.value, ...outbox.value]))

/* ---------- Connection ---------- */

const net = ref<ThreadConnection>(sample && props.simulate === 'offline' ? 'offline' : 'online')
const conn = computed<ThreadConnection>(() => props.connection ?? net.value)
const countdown = ref(0)
const backOnline = ref(false)
let attempt = 0
let simHold = sample && props.simulate === 'offline'
let countTimer: ReturnType<typeof setInterval> | undefined
let tryTimer: ReturnType<typeof setTimeout> | undefined
let backTimer: ReturnType<typeof setTimeout> | undefined

function startCountdown() {
  clearInterval(countTimer)
  countdown.value = RETRY_STEPS[Math.min(attempt, RETRY_STEPS.length - 1)]!
  countTimer = setInterval(() => {
    if (--countdown.value <= 0) {
      clearInterval(countTimer)
      tryReconnect()
    }
  }, 1000)
}
function tryReconnect(manual = false) {
  if (manual) emit('reconnect')
  if (props.connection) return
  clearInterval(countTimer)
  clearTimeout(tryTimer)
  net.value = 'reconnecting'
  tryTimer = setTimeout(() => {
    const ok = navigator.onLine && (!simHold || manual || attempt > 0)
    if (ok) return cameBack()
    attempt++
    net.value = 'offline'
    startCountdown()
  }, 1100)
}
function wentOffline() {
  attempt = 0
  backOnline.value = false
  if (!props.connection) {
    net.value = 'offline'
    startCountdown()
  }
}
function cameBack() {
  simHold = false
  attempt = 0
  clearInterval(countTimer)
  net.value = 'online'
  backOnline.value = true
  announce.value = L.value.backOnline
  clearTimeout(backTimer)
  backTimer = setTimeout(() => (backOnline.value = false), 2200)
  flushOutbox()
  for (const clip of pending.value.filter(p => p.voice && p.state === 'saved')) transcribeClip(clip)
}
watch(() => props.connection, (c, before) => {
  if (c === 'online' && before && before !== 'online') cameBack()
  else if (c && c !== 'online' && (!before || before === 'online')) backOnline.value = false
})
const onOffline = () => wentOffline()
const onOnline = () => {
  if (net.value !== 'online') tryReconnect()
}

/* ---------- Uploads and voice notes ---------- */

interface Pending {
  id: string
  name: string
  size: number
  progress: number
  state: 'uploading' | 'done' | 'failed' | 'saved'
  voice?: boolean
  duration?: number
  file?: File
  ctrl?: AbortController
}
const pending = ref<Pending[]>([])
let uploadTimer: ReturnType<typeof setInterval> | undefined

function startUpload(p: Pending) {
  p.state = 'uploading'
  p.progress = p.progress || 0
  if (!props.upload || !p.file) return
  p.ctrl = new AbortController()
  props.upload(p.file, v => (p.progress = v), p.ctrl.signal).then(
    () => (p.state = 'done'),
    () => {
      if (!p.ctrl?.signal.aborted) {
        p.state = 'failed'
        announce.value = `${p.name}: ${L.value.uploadFailed}`
      }
    },
  )
}
function addFiles(files: File[]) {
  for (const file of files) {
    const p: Pending = { id: newId('f'), name: file.name, size: file.size, progress: 0, state: 'uploading', file }
    pending.value.push(p)
    startUpload(pending.value.at(-1)!)
  }
}
// The composer's "Files and folders" opens the file picker
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
function onAttach(item: string) {
  if (item === 'files') fileInput.value?.click()
}
function pickFiles(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.length) addFiles([...input.files])
  input.value = ''
}
function removePending(p: Pending) {
  p.ctrl?.abort()
  pending.value = pending.value.filter(x => x !== p)
}
function tickUploads() {
  if (props.upload || conn.value !== 'online') return
  for (const p of pending.value) {
    if (p.state !== 'uploading' || p.voice) continue
    p.progress = Math.min(1, p.progress + (UPLOAD_RATE * 0.1) / Math.max(p.size, 1))
    if (p.progress >= 1) p.state = 'done'
  }
}

// Dictation: a strip above the composer with a trace and a timer
const dictating = ref<{ start: number } | null>(null)
const dictSecs = ref(0)
const bars = ref<number[]>([])
let dictTimer: ReturnType<typeof setInterval> | undefined

function startDictation(startedAgo = 0) {
  dictating.value = { start: Date.now() - startedAgo }
  bars.value = Array.from({ length: 40 }, () => 0.1)
  clearInterval(dictTimer)
  dictTimer = setInterval(() => {
    if (!dictating.value) return
    dictSecs.value = Math.floor((Date.now() - dictating.value.start) / 1000)
    bars.value = [...bars.value.slice(1), Math.random() < 0.3 ? 0.12 : 0.25 + Math.random() * 0.75]
  }, 90)
}
function stopDictation(keep: boolean) {
  const d = dictating.value
  clearInterval(dictTimer)
  dictating.value = null
  if (!keep || !d) {
    announce.value = 'Recording discarded'
    return
  }
  const clip: Pending = { id: newId('v'), name: L.value.voiceNote, size: 0, progress: 0, state: 'saved', voice: true, duration: Math.max(1, Math.round((Date.now() - d.start) / 1000)) }
  if (conn.value !== 'online') {
    pending.value.push(clip)
    announce.value = L.value.voiceSaved
  }
  else {
    transcribeClip(clip)
  }
}
function transcribeClip(clip: Pending) {
  const attachment: ThreadAttachment = { id: clip.id, name: clip.name, duration: clip.duration }
  const job = props.transcribe ? props.transcribe(attachment) : new Promise<string>(r => setTimeout(() => r(SAMPLE_DICTATION), 500))
  job.then((text) => {
    pending.value = pending.value.filter(p => p.id !== clip.id)
    draft.value = draft.value ? `${draft.value} ${text}` : text
    composer.value?.focus()
  }, () => {})
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/* ---------- Decisions ---------- */

const dockIndex = ref(0)
const folded = ref(sample && ['scrolled', 'uploading', 'dictating'].includes(props.simulate ?? ''))
const pulse = ref(false)
const answeredBy = ref<Record<string, string>>({})
const dock = useTemplateRef<InstanceType<typeof DecisionDock>>('dock')
const docked = computed(() => (props.loading || props.empty ? undefined : open.value[Math.min(dockIndex.value, open.value.length - 1)]))
const needs = computed(() => Math.max(0, props.running.needs - Object.keys(answeredBy.value).length))

function dockSample(id: string) {
  const d = SAMPLE_DECISIONS[id]
  if (d && !open.value.some(x => x.id === id) && !answeredBy.value[id]) open.value.push(d)
}
function showDock(id?: string) {
  const i = id ? open.value.findIndex(d => d.id === id) : dockIndex.value
  if (i < 0) return openInbox(id)
  dockIndex.value = i
  folded.value = false
  pulse.value = false
  nextTick(() => {
    pulse.value = true
    dock.value?.focus()
    setTimeout(() => (pulse.value = false), 700)
  })
}
function later() {
  const d = docked.value
  if (!d) return
  folded.value = true
  emit('later', d.id)
  nextTick(() => composer.value?.focus())
}
// The answered queue moves the ingest task on, in the card where it was asked
function moveIngest() {
  for (const m of list.value) {
    if (m.role !== 'agent') continue
    for (const p of m.parts) {
      if (p.kind === 'task' && p.task.id === 'ingest') p.task = { ...p.task, status: 'Deploying to staging', steps: { done: 3, total: 4 } }
    }
  }
}
function decide(answer: ThreadAnswer, label: string, keyboard: boolean) {
  const d = docked.value
  if (!d) return
  emit('decide', d.id, answer)
  const msg: ThreadUserMessage = { id: newId('u'), role: 'user', at: Date.now(), text: label, answered: d.question }
  list.value.push(msg)
  answeredBy.value = { ...answeredBy.value, [d.id]: msg.id }
  open.value = open.value.filter(x => x.id !== d.id)
  dockIndex.value = Math.min(dockIndex.value, Math.max(0, open.value.length - 1))
  announce.value = `${L.value.answered} ${label}`
  follow()
  if (keyboard) nextTick(() => composer.value?.focus())
  if (sample) play(decidedReply(d, label), { delay: 500, then: () => d.id === 'queue' && moveIngest() })
}
function page(delta: number) {
  const n = open.value.length
  dockIndex.value = (dockIndex.value + delta + n) % n
}
function askState(id: string) {
  return answeredBy.value[id] ? 'answered' : 'waiting'
}
function onAsk(id: string) {
  const by = answeredBy.value[id]
  if (by) {
    root.value?.querySelector(`[data-msg="${by}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    return
  }
  showDock(id)
}
function openInbox(id?: string) {
  if (props.onOpenInbox) props.onOpenInbox(id)
  else emit('navigate', 'Inbox')
}
function onNeeds() {
  if (open.value.length) showDock()
  else openInbox()
}

/* ---------- Away card ---------- */

const awayDismissed = ref(false)
const awayIndex = computed(() => {
  if (awayAt.value === undefined || awayDismissed.value || props.loading) return -1
  return shown.value.findIndex(m => m.at > awayAt.value!)
})
const awaySummary = computed(() => {
  if (awayIndex.value < 0) return undefined
  const after = shown.value.slice(awayIndex.value)
  const done: ThreadTaskRef[] = []
  const asks: { id: string, question: string }[] = []
  for (const m of after) {
    if (m.role !== 'agent') continue
    for (const p of m.parts) {
      if (p.kind === 'task' && p.task.done) done.push(p.task)
      if (p.kind === 'decision' && askState(p.ask.id) === 'waiting') asks.push(p.ask)
    }
  }
  return { done, asks }
})
function markRead() {
  awayDismissed.value = true
  emit('markRead')
}
let hiddenAt = 0
function onVisibility() {
  if (document.hidden) hiddenAt = Date.now()
  else if (hiddenAt && Date.now() - hiddenAt > props.awayAfter * MIN) {
    awayAt.value = hiddenAt
    awayDismissed.value = false
  }
}

/* ---------- Tasks and the work area ---------- */

const taskMap = computed(() => props.tasks ?? (sample ? SAMPLE_TASKS : {}))
const currentTask = ref<ThreadTaskRef>()
const taskTab = { id: 'task', title: 'Task', icon: 'i-hugeicons-task-01' }
const artifacts = props.artifacts ?? (sample ? SAMPLE_THREAD_ARTIFACTS : {})
const wa = useWorkArea({
  tabs: [taskTab],
  defaultTabs: ['task'],
  artifacts,
  newTab: { sources: props.suggested ?? Object.keys(artifacts).slice(0, 4).map(name => ({ id: name, title: name, source: 'Artifact', artifact: name })) },
}, false)
function openTask(t: ThreadTaskRef) {
  currentTask.value = t
  wa.tabs.value = wa.tabs.value.map(x => (x.id === 'task' && x.kind === 'tab' ? { ...x, title: t.title } : x))
  wa.show('task')
  emit('openTask', t.id)
}
function showInTasks() {
  const id = currentTask.value?.id ?? ''
  if (props.onShowTask) props.onShowTask(id)
  else emit('navigate', 'Tasks')
}
function openTaskById(id: string) {
  for (const m of shown.value) {
    if (m.role !== 'agent') continue
    const p = m.parts.find(x => x.kind === 'task' && x.task.id === id)
    if (p && p.kind === 'task') return openTask(p.task)
  }
}

const nav = computed<ShellNavItem[]>(() => [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: props.loading || props.empty || !needs.value ? undefined : needs.value },
  { label: 'Tasks', icon: 'i-hugeicons-task-done-01' },
  { label: 'Memory', icon: 'i-hugeicons-ai-brain-01' },
])

/* ---------- Scrolling: follow the latest, or a Jump pill ---------- */

const root = useTemplateRef<HTMLElement>('root')
const scroller = useTemplateRef<HTMLElement>('scroller')
const col = useTemplateRef<HTMLElement>('col')
const following = ref(true)
const newLines = ref(0)
let leftAt = 0
let observer: ResizeObserver | undefined

function toBottom(smooth = false) {
  const el = scroller.value
  if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
}
function follow() {
  following.value = true
  newLines.value = 0
  nextTick(() => toBottom())
}
// Only scrolling up leaves the latest; the thread or the foot changing size never does
let lastTop = 0
function onScroll() {
  const el = scroller.value
  if (!el) return
  const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  if (atEnd) {
    following.value = true
    newLines.value = 0
  }
  else if (el.scrollTop < lastTop - 1 && following.value) {
    following.value = false
    leftAt = el.scrollHeight
  }
  lastTop = el.scrollTop
}
function onGrow() {
  const el = scroller.value
  if (!el) return
  if (following.value) toBottom()
  else newLines.value = Math.max(0, Math.round((el.scrollHeight - leftAt) / 22))
}
function jump() {
  following.value = true
  newLines.value = 0
  toBottom(true)
}
const jumpLabel = computed(() => `${L.value.jump}${newLines.value ? `, ${newLines.value} new lines` : ''}${streaming.value ? ', still writing' : ''}`)

/* ---------- Keyboard ---------- */

function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}
function onWindowKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
  const t = e.target as Node | null
  if (t && t !== document.body && !root.value?.contains(t)) return
  if (typing(e.target) || props.loading || props.empty) return
  if (e.key === '/') {
    e.preventDefault()
    composer.value?.focus()
  }
  else if (e.key === 'End') {
    e.preventDefault()
    jump()
  }
  else if (/^[1-6]$/.test(e.key) && docked.value && !folded.value) {
    e.preventDefault()
    dock.value?.key(Number(e.key))
  }
}
function onEscape() {
  if (dictating.value) stopDictation(false)
  else if (streaming.value) stop()
}

/* ---------- Lifecycle ---------- */

onMounted(() => {
  ready.value = true
  clockTimer = setInterval(tickClock, 50)
  uploadTimer = setInterval(tickUploads, 100)
  window.addEventListener('keydown', onWindowKey)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisibility)
  observer = new ResizeObserver(onGrow)
  if (col.value) observer.observe(col.value)
  if (scroller.value) observer.observe(scroller.value)

  if (sample && !props.empty) {
    const s = props.simulate
    if (start?.play) {
      if (s === 'offline') play(start.play, { id: 'm6', then: () => dockSample('queue') })
      else if (s === 'live') {
        // Like the original: your message lands a beat after the thread, the answer after that
        steps.push({ wait: 950, run: () => list.value.push({ id: 'm5', role: 'user', at: Date.now(), text: ASK_TEXT }) })
        play(start.play, { delay: 750, then: () => dockSample('queue') })
      }
      else play(start.play, { delay: 900, then: () => dockSample('queue') })
    }
    if (s === 'offline') {
      pending.value.push({ id: 'v0', name: L.value.voiceNote, size: 0, progress: 0, state: 'saved', voice: true, duration: 12 })
      wentOffline()
    }
    if (s === 'uploading') {
      pending.value.push(
        { id: 'f0', name: 'standup-nov-7.mov', size: 48e6, progress: 0.44, state: 'uploading' },
        { id: 'f1', name: 'q4-metrics.csv', size: 2.4e5, progress: 0.3, state: 'failed' },
      )
    }
    if (s === 'dictating') startDictation(3000)
  }
  else if (props.connection === undefined && !navigator.onLine) {
    wentOffline()
  }

  nextTick(() => {
    const card = root.value?.querySelector<HTMLElement>('[data-ath-away]')
    if (card && scroller.value) {
      scroller.value.scrollTop = card.offsetTop - 16
      following.value = false
      leftAt = scroller.value.scrollHeight
    }
    else if (props.simulate === 'scrolled' && scroller.value) {
      toBottom()
      scroller.value.scrollTop -= 160
      following.value = false
      leftAt = scroller.value.scrollHeight
    }
    else {
      toBottom()
    }
  })
})
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  clearInterval(uploadTimer)
  clearInterval(countTimer)
  clearInterval(dictTimer)
  clearTimeout(tryTimer)
  clearTimeout(backTimer)
  for (const p of pending.value) p.ctrl?.abort()
  window.removeEventListener('keydown', onWindowKey)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
  document.removeEventListener('visibilitychange', onVisibility)
  observer?.disconnect()
})

/* ---------- Template helpers ---------- */

function isContinuation(i: number) {
  return i > 0 && shown.value[i]!.role === 'agent' && shown.value[i - 1]!.role === 'agent'
}
function lastTextIndex(m: ThreadAgentMessage) {
  for (let i = m.parts.length - 1; i >= 0; i--) {
    if (m.parts[i]!.kind === 'text') return i
  }
  return -1
}
function stepsLabel(t: ThreadTaskRef) {
  return t.steps ? `, ${t.steps.done} of ${t.steps.total} steps` : ''
}
const pendingIcon = (p: Pending) => (p.voice ? 'i-hugeicons-mic-01' : /\.(mov|mp4|webm)$/i.test(p.name) ? 'i-hugeicons-video-01' : FILE_ICON[fileKind(p.name)])
const pendingTone = (p: Pending) => (p.voice ? 'var(--as-text)' : /\.(mov|mp4|webm)$/i.test(p.name) ? 'var(--as-file-image)' : `var(--as-file-${fileKind(p.name)}, var(--as-muted))`)
</script>

<template>
  <AppShell
    active="Thread"
    :workspace="workspace"
    :user="user"
    :nav="nav"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    @navigate="emit('navigate', $event)"
  >
    <div ref="root" class="ath ath-vars relative flex h-full min-h-0 flex-col overflow-hidden">
      <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

      <header class="ath-head">
        <h1 class="sr-only">
          {{ L.title }}
        </h1>
        <div v-if="!loading && !empty" class="ath-summary">
          <button type="button" class="ath-summary-item" :aria-label="`${running.running} tasks running – open Tasks`" @click="emit('navigate', 'Tasks')">
            <span class="ath-summary-ring" aria-hidden="true" />
            <span class="ath-num -mr-0.5 text-(--as-text)">{{ running.running }}</span>{{ L.running }}
          </button>
          <span class="text-(--as-faint)" aria-hidden="true">·</span>
          <button type="button" class="ath-summary-item" :aria-label="`${needs} questions waiting – ${open.length ? 'show the decision' : 'open the Inbox'}`" @click="onNeeds">
            <span class="ath-dot" aria-hidden="true" />
            <span class="ath-num -mr-0.5 text-(--as-text)">{{ needs }}</span>{{ L.needYou }}
          </button>
        </div>
      </header>

      <div class="relative min-h-0 flex-1">
        <!-- Connection -->
        <div class="ath-banner-wrap" role="status" aria-live="polite">
          <Transition name="ath-drop">
            <div v-if="!loading && conn !== 'online'" class="ath-banner">
              <Spinner :size="13" class="text-(--as-muted)" />
              <span class="text-(--as-ink)">{{ conn === 'reconnecting' ? L.reconnecting : L.offline }}</span>
              <span v-if="conn === 'offline' && countdown > 0 && !connection" class="ath-num text-(--as-faint)">{{ L.retryIn(countdown) }}</span>
              <button type="button" class="ath-link" @click="tryReconnect(true)">{{ L.retryNow }}</button>
            </div>
            <div v-else-if="backOnline" class="ath-banner">
              <UIcon name="i-hugeicons-tick-02" class="size-3.5 text-(--as-file-sheet)" />
              <span class="text-(--as-ink)">{{ L.backOnline }}</span>
            </div>
          </Transition>
        </div>

        <div ref="scroller" class="ath-scroll" @scroll.passive="onScroll">
          <!-- Loading -->
          <div v-if="loading" class="ath-col" aria-busy="true" aria-label="Loading the conversation">
            <div class="flex justify-end">
              <span class="ath-sk-bubble"><Skeleton :width="248" :height="10" /></span>
            </div>
            <div v-for="k in 2" :key="k" class="grid gap-3">
              <div class="flex items-center gap-2">
                <Skeleton :width="16" :height="16" :radius="4" /><Skeleton :width="84" :height="9" /><Skeleton :width="36" :height="9" />
              </div>
              <div class="flex items-center gap-2">
                <Skeleton :width="14" :height="14" radius="50%" /><Skeleton :width="112" :height="9" />
              </div>
              <div class="grid gap-[13px] py-1.5">
                <Skeleton width="100%" :height="9" /><Skeleton width="94%" :height="9" /><Skeleton v-if="k === 1" width="52%" :height="9" />
              </div>
              <template v-if="k === 1">
                <div v-for="w in [168, 152]" :key="w" class="ath-card flex h-[52px] items-center gap-3 pr-2 pl-3">
                  <Skeleton :width="14" :height="14" radius="50%" />
                  <span class="grid flex-1 gap-2"><Skeleton :width="w" :height="9" /><Skeleton :width="w - 48" :height="8" /></span>
                  <Skeleton :width="22" :height="8" /><Skeleton :width="32" :height="10" class="mr-2" />
                </div>
                <div class="mt-3 flex justify-end">
                  <span class="ath-sk-bubble"><Skeleton :width="176" :height="10" /></span>
                </div>
              </template>
            </div>
          </div>

          <!-- Empty -->
          <div v-else-if="empty" class="ath-col h-full justify-center">
            <EmptyState :title="L.emptyTitle" :text="L.emptyText" icon="i-hugeicons-bubble-chat">
              <template #action>
                <UButton :label="L.emptyAction" color="neutral" variant="outline" size="sm" icon="i-hugeicons-pencil-edit-02" @click="emit('navigate', 'New chat')" />
              </template>
            </EmptyState>
          </div>

          <!-- Conversation -->
          <div v-else ref="col" class="ath-col" role="log" aria-live="polite" :aria-busy="streaming" aria-label="Conversation">
            <template v-for="(m, i) in shown" :key="m.id">
              <!-- While you were away -->
              <template v-if="i === awayIndex && awaySummary">
                <section class="ath-card ath-away" data-ath-away :aria-label="L.away">
                  <div class="flex items-baseline gap-2 px-0.5">
                    <h2 class="m-0 text-[13px] font-medium text-(--as-ink)">
                      {{ L.away }}
                    </h2>
                    <span class="text-xs text-(--as-muted)">{{ L.awayCount(awaySummary.done.length, awaySummary.asks.length) }}</span>
                  </div>
                  <ul class="m-0 grid list-none p-0">
                    <li v-for="t in awaySummary.done" :key="t.id">
                      <button type="button" class="ath-away-row" @click="openTask(t)">
                        <TaskRing :value="1" done />
                        <span class="truncate text-(--as-ink)">{{ t.title }}</span>
                        <span class="truncate text-xs text-(--as-muted)">{{ t.status }}</span>
                      </button>
                    </li>
                    <li v-for="a in awaySummary.asks" :key="a.id">
                      <button type="button" class="ath-away-row" @click="showDock(a.id)">
                        <span class="grid size-3.5 place-items-center" aria-hidden="true"><span class="ath-dot" /></span>
                        <span class="min-w-0 flex-1 truncate text-start text-(--as-ink)">{{ a.question }}</span>
                        <span class="ath-badge">{{ L.needsYou }}</span>
                      </button>
                    </li>
                  </ul>
                  <div class="flex gap-1 px-0.5">
                    <button type="button" class="ath-more" @click="emit('navigate', 'Tasks')">
                      {{ L.openTasks }} <UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
                    </button>
                    <button type="button" class="ath-more" @click="openInbox()">
                      {{ L.openInbox }} <UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
                    </button>
                  </div>
                </section>
                <div class="ath-since">
                  <span class="ath-since-line" />
                  <span>{{ L.newSince(ready ? clock(awayAt!) : '') }}</span>
                  <span class="ath-since-line" />
                  <button type="button" class="ath-more" @click="markRead">
                    <UIcon name="i-hugeicons-tick-02" class="size-3" /> {{ L.markRead }}
                  </button>
                </div>
              </template>

              <!-- You -->
              <div v-if="m.role === 'user'" class="ath-user" :data-msg="m.id" :data-status="m.status ?? 'sent'">
                <span class="sr-only">{{ L.you }} said:</span>
                <span v-if="m.answered" class="ath-answered" dir="auto">{{ L.answered }} {{ m.answered }}</span>
                <div v-if="m.attachments?.length" class="flex flex-wrap justify-end gap-1.5">
                  <span v-for="a in m.attachments" :key="a.id" class="ath-file">
                    <UIcon :name="FILE_ICON[fileKind(a.name)]" class="size-3 shrink-0" :style="{ color: `var(--as-file-${fileKind(a.name)}, var(--as-muted))` }" />
                    <span class="truncate">{{ a.name }}</span>
                  </span>
                </div>
                <p v-if="m.text" class="ath-bubble" dir="auto">
                  {{ m.text }}
                </p>
                <span v-if="m.status === 'queued'" class="ath-status">
                  <UIcon name="i-hugeicons-clock-01" class="size-3" /> {{ L.waiting }}
                </span>
                <span v-else-if="m.status === 'sending'" class="ath-status"><Spinner :size="11" /> Sending…</span>
                <span v-else-if="m.status === 'failed'" class="ath-status">
                  <UIcon name="i-hugeicons-alert-02" class="size-3 text-(--ath-red)" /> {{ L.couldntSend }} ·
                  <button type="button" class="ath-retry-link" @click="retry(m.id)">{{ L.retry }}</button>
                </span>
              </div>

              <!-- The orchestrator -->
              <div v-else class="ath-agent" :data-msg="m.id">
                <span v-if="!isContinuation(i)" class="ath-who">
                  <span class="grid size-4 place-items-center"><PixelMark cells="101010101" color="var(--ath-purple)" :twinkle="m.streaming" :stagger="90" :dim="0.35" :off-opacity="0.16" off-twinkle /></span>
                  {{ L.orchestrator }}
                  <time class="ath-num text-xs font-normal text-(--as-faint)" :datetime="ready ? new Date(m.at).toISOString() : undefined">{{ ready ? clock(m.at) : '' }}</time>
                </span>
                <span v-else class="sr-only">{{ L.orchestrator }}:</span>

                <template v-for="(p, j) in m.parts" :key="j">
                  <ToolGroup v-if="p.kind === 'tools'" :tools="p.tools" :labels="L" />
                  <p v-else-if="p.kind === 'text'" class="ath-text" dir="auto">
                    {{ p.text }}<span v-if="m.streaming && j === lastTextIndex(m) && j === m.parts.length - 1" class="ath-caret" aria-hidden="true" />
                  </p>
                  <div v-else-if="p.kind === 'task'" class="ath-card ath-task" :data-follow="m.parts[j - 1]?.kind === 'task' || undefined">
                    <TaskRing :value="p.task.steps ? p.task.steps.done / Math.max(1, p.task.steps.total) : 0" :done="p.task.done" />
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="truncate text-[13px]/5 font-medium text-(--as-ink)" dir="auto" :title="p.task.title">{{ p.task.title }}</span>
                      <span class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ p.task.status }}</span>
                    </span>
                    <span v-if="p.task.steps" class="ath-num text-xs text-(--as-faint)" aria-hidden="true">{{ p.task.steps.done }}/{{ p.task.steps.total }}</span>
                    <button type="button" class="ath-quiet" :aria-label="`${L.open} ${p.task.title} – ${p.task.status}${stepsLabel(p.task)}`" @click="openTask(p.task)">
                      {{ L.open }}
                    </button>
                  </div>
                  <button v-else-if="p.kind === 'decision'" type="button" class="ath-ask" :data-state="askState(p.ask.id)" @click="onAsk(p.ask.id)">
                    <span class="ath-dot mx-1" aria-hidden="true" />
                    <span class="min-w-0 truncate" dir="auto">{{ L.asked }} <span class="text-(--as-text)">{{ p.ask.question }}</span></span>
                    <span class="shrink-0 text-(--as-faint)">· {{ askState(p.ask.id) === 'answered' ? L.answeredBelow : L.waitingAsk }}</span>
                  </button>
                  <div v-else-if="p.kind === 'artifacts'" class="ath-files">
                    <button v-for="name in p.names" :key="name" type="button" class="ath-file" :title="name" @click="wa.open(name)">
                      <UIcon :name="FILE_ICON[fileKind(name)]" class="size-3 shrink-0" :style="{ color: `var(--as-file-${fileKind(name)}, var(--as-muted))` }" />
                      <span class="truncate">{{ name }}</span>
                    </button>
                  </div>
                  <div v-else-if="p.kind === 'error'" class="ath-error">
                    <UIcon name="i-hugeicons-alert-02" class="size-3.5 shrink-0 text-(--ath-red)" />
                    <span class="min-w-0 flex-1" dir="auto">{{ p.text }}</span>
                    <button v-if="p.retry" type="button" class="ath-quiet gap-1.5" @click="retry(m.id)">
                      <UIcon name="i-hugeicons-reload" class="size-3.5" /> {{ L.retry }}
                    </button>
                  </div>
                </template>
                <span v-if="m.stopped" class="ath-status justify-start">
                  <UIcon name="i-hugeicons-stop" class="size-3" /> {{ L.stopped }}
                </span>
              </div>
            </template>
          </div>
        </div>

        <Transition name="ath-rise">
          <button v-if="!following && newLines > 0 && !loading && !empty" type="button" class="ath-jump" :aria-label="jumpLabel" aria-keyshortcuts="End" @click="jump">
            <UIcon name="i-hugeicons-arrow-down-02" class="size-3.5" />
            {{ L.jump }}
            <span v-if="newLines" class="ath-num text-(--as-faint)">{{ newLines }}</span>
          </button>
        </Transition>
      </div>

      <!-- Foot: decision dock, chips, composer -->
      <div class="ath-foot">
        <div class="ath-foot-col">
          <div class="ath-dockwrap" :data-open="docked ? true : undefined">
          <div class="min-h-0">
          <Transition name="ath-dock" mode="out-in">
            <DecisionDock
              v-if="docked && !folded"
              ref="dock"
              :key="docked.id"
              :class="pulse && 'ath-pulse'"
              :decision="docked"
              :index="Math.min(dockIndex, open.length - 1)"
              :total="open.length"
              :labels="L"
              @decide="decide"
              @later="later"
              @page="page"
            />
            <div v-else-if="docked" class="ath-folded">
              <span class="ath-dot" aria-hidden="true" />
              <span class="text-(--as-muted)">{{ L.decisionsWaiting(open.length) }}</span>
              <button type="button" class="ath-link" @click="showDock()">{{ L.show }}</button>
            </div>
          </Transition>
          </div>
          </div>

          <div v-if="dictating" class="ath-dictate" role="group" aria-label="Dictating">
            <button type="button" class="ath-icon" aria-label="Discard recording" aria-keyshortcuts="Escape" @click="stopDictation(false)">
              <UIcon name="i-hugeicons-multiplication-sign" class="size-3.5" />
            </button>
            <span class="ath-rec" aria-hidden="true" />
            <span class="ath-wave" aria-hidden="true">
              <i v-for="(b, k) in bars" :key="k" :style="{ height: `${Math.max(2, b * 18)}px` }" />
            </span>
            <span class="ath-num ml-auto text-xs text-(--as-muted)">{{ mmss(dictSecs) }}</span>
            <button type="button" class="ath-icon ath-icon-solid" aria-label="Use recording" @click="stopDictation(true)">
              <UIcon name="i-hugeicons-tick-02" class="size-3.5" />
            </button>
          </div>
          <div v-else-if="pending.length || streaming" class="flex items-end gap-2">
            <div class="flex min-w-0 flex-1 flex-wrap gap-1.5">
              <div v-for="p in pending" :key="p.id" class="ath-chip" :data-state="p.state">
                <span class="ath-chip-icon" aria-hidden="true">
                  <UIcon :name="pendingIcon(p)" class="size-3.5" :style="{ color: pendingTone(p) }" />
                </span>
                <span class="grid min-w-0">
                  <span class="truncate text-xs font-medium text-(--as-ink)">{{ p.voice ? `${L.voiceNote} · ${mmss(p.duration ?? 0)}` : p.name }}</span>
                  <span v-if="p.voice" class="truncate text-[11px] text-(--as-muted)">{{ L.voiceSaved }}</span>
                  <span v-else-if="p.state === 'failed'" class="flex items-center gap-1 text-[11px] text-(--as-muted)">
                    <UIcon name="i-hugeicons-alert-02" class="size-3 text-(--ath-red)" /> {{ L.uploadFailed }} ·
                    <button type="button" class="ath-retry-link" @click="startUpload(p)">{{ L.retry }}</button>
                  </span>
                  <span v-else-if="p.state === 'uploading'" class="flex items-center gap-1 text-[11px] text-(--as-muted)">
                    <Spinner :size="10" /> <span class="ath-num">{{ Math.round(p.progress * 100) }}% · {{ bytes(p.size) }}</span>
                  </span>
                  <span v-else class="ath-num text-[11px] text-(--as-muted)">{{ bytes(p.size) }}</span>
                </span>
                <button type="button" class="ath-chip-x" :aria-label="`Remove ${p.name}`" @click="removePending(p)">
                  <UIcon name="i-hugeicons-multiplication-sign" class="size-3" />
                </button>
                <span v-if="p.state === 'uploading'" class="ath-chip-bar" :style="{ width: `${p.progress * 100}%` }" aria-hidden="true" />
              </div>
            </div>
            <button v-if="streaming" type="button" class="ath-stop" aria-keyshortcuts="Escape" @click="stop">
              <span class="size-2 rounded-[2px] bg-current" aria-hidden="true" /> {{ L.stop }}
            </button>
          </div>

          <ChatComposer
            ref="composer"
            v-model="draft"
            class="max-w-none!"
            :placeholder="L.placeholder"
            :models="models ?? []"
            :tray="false"
            plus-menu="full"
            :on-dictate="() => startDictation()"
            @send="send"
            @attach="onAttach"
            @keydown.esc="onEscape"
          />
          <input ref="fileInput" type="file" multiple class="hidden" tabindex="-1" aria-hidden="true" @change="pickFiles">
        </div>
      </div>
    </div>

    <template #tab-task>
      <div class="ath-vars">
        <ThreadTaskPanel
          :task="currentTask"
          :detail="currentTask ? taskMap[currentTask.id] : undefined"
          :labels="L"
          :loading="loading"
          @open="wa.open($event, currentTask?.title)"
          @show="showInTasks"
        />
      </div>
    </template>
  </AppShell>
</template>

<style>
.ath-vars {
  --ath-purple: #8f5bd6;
  --ath-red: #d93036;
  --ath-composer: #fff;
  --agt-c-orange: #f28a2e;
  --agt-c-yellow: #e8b000;
  --agt-c-teal: #13b3a0;
  --agt-c-done: #0190fe;
}
:where(.dark, [data-theme="dark"]) .ath-vars {
  --ath-purple: #b98af0;
  --ath-red: #ff6b6b;
  --ath-composer: #1c1c1e;
  --agt-c-orange: #f2a15c;
  --agt-c-yellow: #e6c24d;
  --agt-c-teal: #4fc3b4;
  --agt-c-done: #4fb0fe;
}
.ath {
  color: var(--as-text);
  font-size: 13px;
}
.ath-num { font-variant-numeric: tabular-nums; }
.ath-head {
  position: absolute;
  inset: 0 0 auto;
  z-index: 5;
  display: flex;
  align-items: center;
  height: 48px;
  padding: 0 52px 0 20px;
  pointer-events: none;
}
.ath-summary {
  display: flex;
  align-items: center;
  margin-left: auto;
  border-radius: 8px;
  background: var(--as-main);
  pointer-events: auto;
}
.ath-summary-item {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 12px;
}
.ath-summary-item:hover { background: var(--as-hover); color: var(--as-ink); }
.ath-summary-ring {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--agt-c-teal);
}
.ath-dot {
  display: inline-block;
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--agt-c-yellow);
}
.ath-banner-wrap {
  position: absolute;
  inset: 10px 0 auto;
  z-index: 6;
  display: flex;
  justify-content: center;
  pointer-events: none;
}
.ath-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 4px 0 12px;
  border-radius: 999px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  font-size: 13px;
  pointer-events: auto;
}
.ath-banner > :last-child:not(button) { margin-right: 8px; }
.ath-scroll {
  position: relative;
  height: 100%;
  overflow-y: auto;
  overflow-anchor: none;
  overscroll-behavior: contain;
}
.ath-col {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 728px;
  margin: 0 auto;
  padding: 56px 24px 32px;
  color: var(--as-ink);
  font-size: 14px;
  line-height: 22.4px;
}
.ath-user {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  animation: ath-in 420ms cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
.ath-bubble {
  max-width: 80%;
  margin: 0;
  padding: 8px 14px;
  border-radius: 16px;
  background: var(--as-chip);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.ath-user[data-status="queued"] .ath-bubble,
.ath-user[data-status="sending"] .ath-bubble { color: var(--as-text); }
.ath-answered {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.ath-status {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 4px;
  color: var(--as-muted);
  font-size: 12px;
  line-height: 18px;
}
.ath-retry-link {
  color: var(--as-text);
  font-weight: 500;
}
.ath-retry-link:hover { color: var(--as-ink); }
.ath-agent {
  display: flex;
  flex-direction: column;
  gap: 12px;
  animation: ath-in 420ms cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
.ath-who {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 22px;
  font-size: 13px;
  font-weight: 500;
  line-height: 20.8px;
}
.ath-text {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.ath-caret {
  display: inline-block;
  width: 2px;
  height: 1.05em;
  margin-left: 3px;
  vertical-align: -0.16em;
  border-radius: 1px;
  background: var(--as-ink);
  animation: ath-caret 1.1s ease-in-out infinite;
}
.ath-card {
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.ath-task {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 52px;
  padding: 8px 8px 8px 12px;
  animation: ath-in 380ms cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
.ath-task[data-follow] { margin-top: -4px; }
.ath-quiet {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  color: var(--as-text);
  font-size: 13px;
  font-weight: 500;
}
.ath-quiet:hover { background: var(--as-hover); color: var(--as-ink); }
.ath-ask {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  margin: -2px 0;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 13px;
  text-align: start;
}
.ath-ask:hover { color: var(--as-text); }
.ath-ask[data-state="answered"] .ath-dot { background: var(--as-file-sheet); }
.ath-files {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: -2px;
}
.ath-file {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 26px;
  padding: 0 9px 0 7px;
  border-radius: 6px;
  background: var(--as-chip);
  color: var(--as-ink);
  font-size: 12px;
  line-height: 19.2px;
  transition: background-color 150ms;
}
button.ath-file:hover { background: var(--as-chip-hover); }
.ath-error {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
  color: var(--as-text);
  font-size: 13px;
  line-height: 20px;
}
.ath-error > :last-child { margin-right: -10px; }
.ath-away {
  display: grid;
  gap: 6px;
  padding: 12px 12px 10px;
  border-radius: 12px;
}
.ath-away-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding: 0 2px;
  border-radius: 6px;
  font-size: 13px;
  text-align: start;
}
.ath-away-row:hover { background: var(--as-hover); }
.ath-more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 2px;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 12px;
  line-height: 18px;
}
.ath-more + .ath-more { margin-left: 12px; }
.ath-more:hover { color: var(--as-ink); }
.ath-since {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: -8px 0;
  color: var(--as-muted);
  font-size: 12px;
  line-height: 18px;
}
.ath-since-line {
  flex: 1;
  height: 1px;
  background: var(--as-line);
}
.ath-since .ath-more { margin-right: 6px; color: var(--as-text); }
.ath-badge {
  flex: none;
  padding: 0 6px;
  border-radius: 4px;
  background: rgba(242, 138, 46, 0.14);
  color: #b85f00;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
}
:where(.dark, [data-theme="dark"]) .ath-badge {
  background: rgba(251, 106, 0, 0.145);
  color: #ffb35c;
}
.ath-jump {
  position: absolute;
  bottom: 12px;
  left: 50%;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px 0 10px;
  border-radius: 999px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 4px 12px rgba(0, 0, 0, 0.08);
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
  transform: translateX(-50%);
}
.ath-foot {
  flex: none;
  padding: 4px 24px 20px;
}
.ath-foot-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 680px;
  margin: 0 auto;
}
.ath-folded {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 8px 0 14px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  font-size: 12px;
}
.ath-stop {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 28px;
  margin-left: auto;
  padding: 0 12px 0 10px;
  border-radius: 999px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-size: 12.5px;
  animation: ath-stop-in 200ms ease backwards;
  font-weight: 500;
}
.ath-chip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  max-width: 360px;
  padding: 0 6px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.ath-chip-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: var(--as-chip);
}
.ath-chip-x {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  margin-left: 4px;
  border-radius: 6px;
  color: var(--as-muted);
}
.ath-chip-x:hover { background: var(--as-hover); color: var(--as-ink); }
.ath-chip-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 2px;
  background: var(--as-accent);
  transition: width 120ms linear;
}
.ath-dictate {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 38px;
  padding: 0 5px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.ath-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: var(--as-muted);
}
.ath-icon:hover { background: var(--as-hover); color: var(--as-ink); }
.ath-icon-solid {
  background: var(--as-chip);
  color: var(--as-ink);
}
.ath-rec {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ath-red);
  animation: ath-breathe 1.2s ease-in-out infinite;
}
.ath-wave {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 20px;
}
.ath-wave i {
  display: block;
  width: 2px;
  border-radius: 1px;
  background: var(--as-accent);
  transition: height 90ms;
}
.ath-sk-bubble {
  display: flex;
  align-items: center;
  height: 38px;
  padding: 0 14px;
  border-radius: 16px;
  background: var(--as-chip);
}
.ath-pulse { animation: ath-pulse 700ms ease-out; }

.ath-dock-enter-active, .ath-dock-leave-active { transition: opacity 260ms ease; }
.ath-dock-enter-from, .ath-dock-leave-to { opacity: 0; }
/* The dock's room opens with it, so the thread above slides instead of jumping */
.ath-dockwrap { display: grid; grid-template-rows: 0fr; margin-bottom: -8px; opacity: 0; transition: grid-template-rows 420ms cubic-bezier(0.23, 1, 0.32, 1), margin-bottom 420ms cubic-bezier(0.23, 1, 0.32, 1), opacity 260ms ease; }
.ath-dockwrap[data-open] { grid-template-rows: 1fr; margin-bottom: 0; opacity: 1; }
.ath-dockwrap > div { overflow: clip; overflow-clip-margin: 12px; }
@supports not (overflow-clip-margin: 12px) {
  .ath-dockwrap > div { overflow: visible; clip-path: inset(-12px); }
}
.ath-drop-enter-active, .ath-drop-leave-active { transition: opacity 200ms, transform 260ms var(--as-ease); }
.ath-drop-enter-from, .ath-drop-leave-to { opacity: 0; transform: translateY(-8px); }
.ath-rise-enter-active, .ath-rise-leave-active { transition: opacity 200ms, translate 260ms var(--as-ease); }
.ath-rise-enter-from, .ath-rise-leave-to { opacity: 0; translate: 0 8px; }

@keyframes ath-in {
  from { opacity: 0; transform: translateY(8px); }
}
@keyframes ath-stop-in {
  from { opacity: 0; }
}
@keyframes ath-caret {
  0%, 100% { opacity: 0.6; }
  50% { opacity: 0.12; }
}
@keyframes ath-breathe {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
@keyframes ath-pulse {
  0% { box-shadow: var(--as-shadow-card), 0 0 0 0 var(--as-line-strong); }
  40% { box-shadow: var(--as-shadow-card), 0 0 0 6px var(--as-line-strong); }
  100% { box-shadow: var(--as-shadow-card), 0 0 0 10px transparent; }
}
.ath { container-type: inline-size; }
@container (max-width: 560px) {
  .ath-col { padding-inline: 12px; }
  .ath-foot { padding: 2px 12px 8px; }
  .ath-summary-item { padding-inline: 6px; }
  .ath-bubble { max-width: 88%; }
}
@media (prefers-reduced-motion: reduce) {
  .ath-user, .ath-agent, .ath-task, .ath-caret, .ath-rec, .ath-pulse, .ath-stop { animation: none; }
  .ath-dockwrap, .ath-dock-enter-active, .ath-dock-leave-active, .ath-drop-enter-active, .ath-drop-leave-active, .ath-rise-enter-active, .ath-rise-leave-active { transition: none; }
}
</style>
