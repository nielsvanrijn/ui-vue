<script lang="ts">
import type { ShellChat, ShellNavItem } from '../app-shell/shell'
import type { ChatMessage } from '../assistant-home/chat'

export const RAIL_NAV: (ShellNavItem & { dot?: boolean })[] = [
  { label: 'Chats', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Tasks', icon: 'i-hugeicons-check-list' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle' },
  { label: 'Folders', icon: 'i-hugeicons-folder-01' },
  { label: 'Integrations', icon: 'i-hugeicons-plug-01' },
]
export const RAIL_FOOT: ShellNavItem[] = [
  { label: 'Notifications', icon: 'i-hugeicons-notification-01', dot: true },
  { label: 'Settings', icon: 'i-hugeicons-settings-01' },
]
export const RAIL_PROJECTS = ['Summer collection', 'Brand', 'Hiring', 'Research']
export const RAIL_CHATS: ShellChat[] = [
  { id: 'c-tone', title: 'Tone of voice, in five rules', pinned: true },
  { id: 'c-fabric', title: 'Best fabric for a summer overshirt', project: 'Summer collection' },
  { id: 'c-colors', title: 'Colour names for the linen line', project: 'Summer collection' },
  { id: 'c-sizing', title: 'Size chart for relaxed fits', project: 'Summer collection' },
  { id: 'c-hiring', title: 'Questions for the pattern maker', project: 'Hiring' },
  { id: 'c-trip', title: 'Packing list for Lisbon' },
  { id: 'c-email', title: 'Reply to the agency' },
]

export interface RailTools {
  items: { label: string, time: string, icon: string }[]
  total: string
}
export const RAIL_TOOLS: Record<string, RailTools> = {
  a1: {
    total: '3.1s',
    items: [
      { label: 'Searched the web for “linen vs cotton breathability”', time: '1.4s', icon: 'i-hugeicons-search-01' },
      { label: 'Read 6 pages', time: '3.1s', icon: 'i-hugeicons-file-02' },
      { label: 'Compared weights, creasing and price', time: '0.9s', icon: 'i-hugeicons-table' },
    ],
  },
  a2: {
    total: '1.2s',
    items: [{ label: 'Searched the web for “overshirt fabric weight gsm”', time: '1.2s', icon: 'i-hugeicons-search-01' }],
  },
}

export const RAIL_THREAD: ChatMessage[] = [
  { id: 'u1', role: 'user', text: 'What\'s the best fabric for a summer overshirt – linen, cotton or a blend?' },
  {
    id: 'a1',
    role: 'assistant',
    blocks: [
      { slot: 'tools' },
      { p: 'Linen breathes best – it pulls moisture off the skin and dries fast, which is why it feels cool on a hot day. The trade-off is creasing: a pure linen overshirt looks lived-in after an hour.' },
      { p: 'For an overshirt I\'d take a linen-cotton blend around 55/45 at 160–180 gsm: it keeps most of the coolness, creases far less and is soft from the first wear. Pure linen if the relaxed look is the point; seersucker if it has to look sharp all day.' },
      { slot: 'files' },
    ],
  },
  { id: 'u2', role: 'user', text: 'Which weight for a shirt you can wear open over a T-shirt?' },
  {
    id: 'a2',
    role: 'assistant',
    blocks: [
      { slot: 'tools' },
      { p: 'Go a little heavier than a shirt: 180–200 gsm. It hangs straight when it\'s open, doesn\'t cling to the T-shirt underneath and still breathes – under 160 gsm it starts to look like a shirt you forgot to button.' },
    ],
  },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ShellChatList from '../app-shell/ShellChatList.vue'
import { FILE_ICON, PROJECT_ICON, fileKind, useWorkArea } from '../app-shell/shell'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import ChatThread from '../assistant-home/ChatThread.vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { useChatThread, type ScreenUser } from '../assistant-home/chat'

const props = withDefaults(defineProps<{
  workspace?: string
  user?: ScreenUser
  /** The thread and the work area show placeholders; sending waits */
  loading?: boolean
  /** No chats yet */
  empty?: boolean
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  loading: false,
  empty: false,
})

const emit = defineEmits<{
  /** An icon, a sidebar item or a project */
  navigate: [label: string]
}>()

const section = ref('Chats')
const active = ref('Best fabric for a summer overshirt')
const project = ref<string>()
const chats = computed(() => (props.empty ? [] : RAIL_CHATS))
const projectItems = computed(() => [
  [
    { label: 'Projects', type: 'label' as const },
    { label: 'All projects', icon: 'i-hugeicons-dashboard-circle', type: 'checkbox' as const, checked: !project.value, onSelect: () => pickProject(undefined) },
  ],
  RAIL_PROJECTS.map(p => ({ label: p, icon: PROJECT_ICON, type: 'checkbox' as const, checked: project.value === p, onSelect: () => pickProject(p) })),
  [{ label: 'New project', icon: 'i-hugeicons-folder-add', onSelect: () => goSection('New project') }],
])
function pickProject(p?: string) {
  project.value = p
  if (p) emit('navigate', p)
}

const now = ref('')
const wa = useWorkArea({
  tabs: [{ artifact: 'fabric-comparison.csv', from: 'Just now' }, { artifact: 'sources.md' }],
  editable: true,
  newTab: { sources: [{ id: 'fabric', title: 'fabric-comparison.csv', source: 'This chat', mark: 'F', artifact: 'fabric-comparison.csv' }, { id: 'sources', title: 'sources.md', source: 'This chat', mark: 'S', artifact: 'sources.md' }] },
  artifacts: {
    'fabric-comparison.csv': { updated: 'Just now', table: [['Fabric', 'Weight (gsm)', 'Breathes', 'Creases'], ['Linen', '150–190', 'Best', 'A lot'], ['Linen-cotton 55/45', '160–180', 'Very well', 'Some'], ['Cotton poplin', '110–130', 'Well', 'Little'], ['Cotton seersucker', '140–160', 'Very well', 'Hardly']] },
    'sources.md': { updated: 'Just now', doc: { title: 'Sources', bullets: ['Textile Exchange – Preferred fiber report', 'Linen vs cotton: moisture and drying times', 'Fabric weights explained (gsm)', 'Seersucker: why it stays crisp', 'Overshirt buying guide', 'Care guide for linen blends'] } },
  },
}, true)

const { messages } = useChatThread(props.empty ? [] : RAIL_THREAD)
const busy = ref(false)
const tools = reactive<Record<string, RailTools>>({ ...RAIL_TOOLS })
const openTools = ref(new Set<string>())
const pending = ref<string>()
// The answer that just landed: caret, pulsing avatar and Stop until it settles
const settling = ref<string>()
const scroller = useTemplateRef<HTMLElement>('scroller')
let n = 0

let replyTimer: ReturnType<typeof setTimeout> | undefined
let doneTimer: ReturnType<typeof setTimeout> | undefined

// Like the original: the question goes in, and after a short beat the answer lands whole, its search already done
function ask(text: string) {
  if (props.loading || props.empty) {
    pending.value = text
    return
  }
  if (busy.value) return
  busy.value = true
  n++
  const id = `a${n}-${Date.now()}`
  messages.value = [...messages.value, { id: `u${n}-${Date.now()}`, role: 'user', text }]
  replyTimer = setTimeout(() => {
    tools[id] = { total: `${(1 + (n % 3) * 0.3).toFixed(1)}s`, items: [{ label: `Searched the web for “${text.slice(0, 40)}”`, time: '1.1s', icon: 'i-hugeicons-search-01' }] }
    messages.value = [...messages.value, { id, role: 'assistant', blocks: [
      { slot: 'tools' },
      { p: 'Here\'s what I found: the sources agree on the main point, and the comparison sheet has the numbers side by side. Want me to turn it into a short brief for the supplier?' },
    ] }]
    settling.value = id
    doneTimer = setTimeout(settle, 2500)
  }, 720)
}
function settle() {
  clearTimeout(doneTimer)
  busy.value = false
  settling.value = undefined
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
function toggleTools(id: string) {
  const s = new Set(openTools.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  openTools.value = s
}

// The chats column, resized by dragging its edge
const listW = ref(272)
function dragList(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const x0 = e.clientX
  const w0 = listW.value
  const s = el.getBoundingClientRect().width / (el.offsetWidth || 1)
  const move = (ev: PointerEvent) => (listW.value = Math.min(380, Math.max(220, w0 + (ev.clientX - x0) / s)))
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
}
function listKey(e: KeyboardEvent) {
  const d = e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0
  if (!d) return
  e.preventDefault()
  listW.value = Math.min(380, Math.max(220, listW.value + d * (e.shiftKey ? 4 : 1)))
}

const shell = useTemplateRef<InstanceType<typeof AppShell>>('shell')
function search() {
  shell.value?.openSearch()
}
function goSection(label: string) {
  section.value = label
  emit('navigate', label)
}
function openChat(c: ShellChat) {
  active.value = c.title
  emit('navigate', c.title)
}

let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const fmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
  now.value = fmt.format(new Date())
  clock = setInterval(() => (now.value = fmt.format(new Date())), 30000)
})
onBeforeUnmount(() => {
  clearInterval(clock)
  clearTimeout(replyTimer)
  clearTimeout(doneTimer)
})
const times: Record<string, string> = { a1: '6:38 PM', a2: '6:42 PM' }
</script>

<template>
  <AppShell
    ref="shell"
    class="acr"
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="RAIL_NAV"
    :projects="RAIL_PROJECTS"
    :chats="chats"
    :default-open-folders="['Summer collection']"
    :work-area="wa"
    :side-cards="false"
    :collapsed="true"
    rail="apps"
    :rail-foot="RAIL_FOOT"
    :rail-active="section"
    panel-title="Artifacts"
    :panel-width="{ default: 420, min: 300, max: 640 }"
    @navigate="goSection"
    @open-chat="openChat"
  >
    <template #sidebar="{ collapsed }">
      <!-- Narrow: the shell's drawer holds the chats -->
      <div v-if="!collapsed" class="flex flex-col">
        <button type="button" class="as-item" @click="goSection('New chat')">
          <UIcon name="i-hugeicons-pencil-edit-02" class="as-cicon size-4 shrink-0" />
          <span class="truncate">New chat</span>
        </button>
        <ShellChatList :project="project" />
      </div>
    </template>

    <div class="flex h-full min-h-0">
      <!-- Chats column -->
      <nav class="acr-list relative flex shrink-0 flex-col pt-2.5 pr-2 pb-2 pl-2.5 max-[900px]:hidden" :style="{ width: `${listW}px` }" aria-label="Chats">
        <header class="flex h-7 shrink-0 items-center justify-between gap-1">
          <UDropdownMenu :items="projectItems" :content="{ align: 'start', sideOffset: 6 }" :ui="{ content: 'as-vars as-menu as-cmenu acr-pmenu w-[220px]' }">
            <button type="button" class="flex h-[30px] min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-(--as-ink) hover:bg-(--as-chip) data-[state=open]:bg-(--as-chip)">
              <span class="truncate">{{ project ?? 'All projects' }}</span>
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3 shrink-0 text-(--as-faint)" />
            </button>
          </UDropdownMenu>
          <button type="button" class="as-icon-btn" aria-label="Search" aria-keyshortcuts="Meta+K" aria-haspopup="dialog" @click="search">
            <UIcon name="i-hugeicons-search-01" class="size-4" />
          </button>
        </header>
        <div class="mt-3 -mr-1 flex min-h-0 flex-1 flex-col overflow-y-auto pr-1">
          <button type="button" class="as-item" @click="goSection('New chat')">
            <UIcon name="i-hugeicons-pencil-edit-02" class="as-cicon size-4 shrink-0" />
            <span class="truncate">New chat</span>
          </button>
          <ShellChatList :project="project" />
          <p v-if="!chats.length" class="mt-4 px-1.5 text-xs/4 text-(--as-faint)">
            No chats yet – they show up here once you start one.
          </p>
        </div>
        <div
          class="as-resizer top-0! bottom-0! -right-1.5"
          role="separator"
          tabindex="0"
          aria-orientation="vertical"
          aria-label="Resize chats"
          :aria-valuenow="Math.round(listW)"
          aria-valuemin="220"
          aria-valuemax="380"
          @pointerdown="dragList"
          @dblclick="listW = 272"
          @keydown="listKey"
        />
      </nav>

      <!-- Thread -->
      <section class="acr-chat flex min-w-0 flex-1 flex-col">
        <h1 class="sr-only">
          {{ empty ? 'New chat' : active }}
        </h1>
        <div ref="scroller" class="acr-scroll min-h-0 flex-1 overflow-y-auto px-6 pt-14 pb-8">
          <div v-if="loading" class="mx-auto flex max-w-[680px] flex-col gap-6" aria-busy="true" aria-label="Loading the chat">
            <Skeleton width="72%" :height="38" :radius="16" class="self-end" />
            <div class="flex flex-col gap-3">
              <Skeleton :width="130" :height="10" line="22px" />
              <Skeleton :width="110" :height="10" line="22px" />
              <div><Skeleton :height="10" line="22px" /><Skeleton width="45%" :height="10" line="22px" /></div>
              <div><Skeleton :height="10" line="22px" /><Skeleton :height="10" line="22px" /><Skeleton width="30%" :height="10" line="22px" /></div>
            </div>
          </div>
          <ChatThread v-else class="acr-thread mx-auto max-w-[680px]" :messages="messages" rise="quick" :streaming="settling" role="log" aria-live="polite" :aria-busy="busy" aria-label="Conversation">
            <template #assistant-head="{ message, streaming }">
              <span class="flex items-center gap-2 font-medium text-(--as-ink)">
                <span class="grid size-4 place-items-center"><PixelMark cells="101010101" color="var(--acr-violet)" :twinkle="streaming" :stagger="90" :dim="0.35" :off-opacity="0.16" off-twinkle /></span>
                Assistant
                <time class="text-xs text-(--as-faint) tabular-nums">{{ times[message.id] ?? now }}</time>
              </span>
            </template>
            <template #block-tools="{ message }">
              <div v-if="tools[message.id]" class="flex flex-col items-start">
                <button type="button" class="acr-tools-head" :aria-expanded="openTools.has(message.id)" :aria-controls="`acr-tools-${message.id}`" @click="toggleTools(message.id)">
                  <UIcon v-if="message.shown === undefined" name="i-hugeicons-tick-02" class="size-3.5 text-(--acr-good)" />
                  <UIcon v-else name="i-hugeicons-loading-03" class="size-3.5 animate-spin" />
                  <span>{{ message.shown === undefined ? `Ran ${tools[message.id]!.items.length} tool${tools[message.id]!.items.length > 1 ? 's' : ''} · ${tools[message.id]!.total}` : 'Searching the web' }}</span>
                  <UIcon name="i-hugeicons-arrow-right-01" class="acr-tools-chev size-3" />
                </button>
                <div :id="`acr-tools-${message.id}`" class="acr-fold" :data-open="openTools.has(message.id) || undefined" :inert="!openTools.has(message.id) || undefined">
                  <ul class="acr-tools-list">
                    <li v-for="t in tools[message.id]!.items" :key="t.label" class="flex h-7 items-center gap-2">
                      <UIcon name="i-hugeicons-tick-02" class="size-3 shrink-0 text-(--acr-good)" />
                      <UIcon :name="t.icon" class="size-[13px] shrink-0 text-(--as-faint)" />
                      <span class="min-w-0 flex-1 truncate text-[13px]" :title="t.label">{{ t.label }}<span class="sr-only">, done</span></span>
                      <span class="text-xs text-(--as-faint) tabular-nums">{{ t.time }}</span>
                    </li>
                  </ul>
                </div>
              </div>
            </template>
            <template #block-files>
              <div class="-mt-0.5 flex flex-wrap gap-1.5">
                <button v-for="f in ['fabric-comparison.csv', 'sources.md']" :key="f" type="button" class="acr-file" :title="f" @click="wa.open(f)">
                  <UIcon :name="FILE_ICON[fileKind(f)]" class="size-3.5 shrink-0" :style="{ color: `var(--as-file-${fileKind(f)})` }" />
                  <span class="truncate">{{ f }}</span>
                </button>
              </div>
            </template>
          </ChatThread>
        </div>
        <div class="acr-foot shrink-0 px-6 pt-1 pb-5">
          <div v-if="settling" class="mx-auto flex max-w-[680px] justify-end px-0.5 pb-2">
            <button type="button" class="acr-stop" @click="settle">
              <span class="size-[9px] rounded-[2px] bg-current" aria-hidden="true" />Stop
            </button>
          </div>
          <ChatComposer plus-menu="full" class="mx-auto max-w-[680px]!" placeholder="Ask anything – it searches the web" :tray="false" @send="ask" />
        </div>
      </section>
    </div>
  </AppShell>
</template>

<style>
/* A narrow chat column: tighter padding and spacing */
.acr-chat { container-type: inline-size; }
@container (max-width: 560px) {
  .acr-scroll { padding: 64px 12px 24px; }
  .acr-scroll .acr-thread { gap: 18px; }
  .acr-foot { padding: 4px 12px 8px; }
}
.acr-pmenu [data-slot="label"] {
  height: 25px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 400;
  color: var(--as-faint);
}
.acr-pmenu [data-state="checked"] [data-slot="itemTrailingIcon"] {
  color: var(--as-ink);
}
.acr {
  --acr-list: #fbfbfb;
  --acr-good: #1e8a4f;
  --acr-violet: #a651f0;
}
:where(.dark, [data-theme="dark"]) .acr {
  --acr-list: #111113;
  --acr-good: #7dcf9f;
  --acr-violet: #b98af0;
}
.acr-list {
  border-right: 1px solid var(--as-line);
  background: var(--acr-list);
}
.acr-thread {
  gap: 24px;
}
.acr-thread .asct-user {
  max-width: 80%;
  border-radius: 16px;
}
.acr-thread .asct-answer {
  align-items: stretch;
  gap: 12px;
}
.acr-stop {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 12px 0 10px;
  border-radius: 999px;
  background: #fff;
  color: var(--as-ink);
  font-size: 12.5px;
  font-weight: 500;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  animation: acr-fade 200ms ease backwards;
}
:where(.dark, [data-theme="dark"]) .acr-stop {
  background: #1b1b1e;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.acr-stop:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
@keyframes acr-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .acr-stop { animation: none; }
}
.acr-tools-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  margin-left: -8px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 13px;
  line-height: 20.8px;
  transition: background-color 140ms ease, color 140ms ease;
}
.acr-tools-head:hover {
  background: var(--as-hover);
  color: var(--as-text);
}
.acr-tools-chev {
  color: var(--as-faint);
  opacity: 0;
  transition: opacity 140ms ease, transform 240ms cubic-bezier(0.23, 1, 0.32, 1);
}
.acr-tools-head:hover .acr-tools-chev,
.acr-tools-head:focus-visible .acr-tools-chev {
  opacity: 1;
}
.acr-tools-head[aria-expanded="true"] .acr-tools-chev {
  transform: rotate(90deg);
}
.acr-fold {
  display: grid;
  grid-template-rows: 0fr;
  width: 100%;
  opacity: 0;
  transition: grid-template-rows 460ms cubic-bezier(0.23, 1, 0.32, 1), opacity 300ms ease;
}
.acr-fold[data-open] {
  grid-template-rows: 1fr;
  opacity: 1;
}
.acr-fold li {
  transform: translateY(-4px);
  transition: transform 460ms cubic-bezier(0.23, 1, 0.32, 1);
}
.acr-fold[data-open] li {
  transform: none;
}
.acr-tools-list {
  min-height: 0;
  margin: 0 0 0 7px;
  padding: 0 0 0 12px;
  overflow: hidden;
  list-style: none;
  box-shadow: inset 1px 0 0 var(--as-line);
}
.acr-file {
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
}
.acr-file:hover {
  background: var(--as-chip-hover);
}
</style>
