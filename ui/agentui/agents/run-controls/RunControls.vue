<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from './PixelMark.vue'
import { PERMISSIONS, clock, countWords, type RunAgent, type RunMode, type RunPermission, type RunQueued, type RunStatus, type RunSteer } from './run-controls'

export interface RunControlsProps {
  /** Its id gives it its own pixel mark */
  agent?: RunAgent
  /** What was asked; without it the run area shows a quiet start */
  prompt?: string
  /** The answer so far */
  answer?: string
  status?: RunStatus
  steers?: RunSteer[]
  queue?: RunQueued[]
  /** Controlled, for v-model:mode */
  mode?: RunMode
  defaultMode?: RunMode
  /** Controlled, for v-model:permission */
  permission?: RunPermission
  defaultPermission?: RunPermission
  /** Share of the context window in use, 0–1 */
  context?: number
  /** Seconds the run took */
  took?: number
  placeholder?: string
}

const props = withDefaults(defineProps<RunControlsProps>(), {
  agent: () => ({ id: 'agent', name: 'Agent' }),
  prompt: undefined,
  answer: '',
  status: 'idle',
  steers: () => [],
  queue: () => [],
  mode: undefined,
  defaultMode: 'act',
  permission: undefined,
  defaultPermission: 'ask',
  context: undefined,
  took: undefined,
  placeholder: undefined,
})
const emit = defineEmits<{
  'send': [text: string]
  'steer': [text: string]
  'queue': [text: string]
  'unqueue': [id: string]
  'stop': []
  'resume': []
  'retry': []
  'dismiss': []
  'update:mode': [mode: RunMode]
  'update:permission': [permission: RunPermission]
}>()
defineSlots<{ empty?: () => unknown }>()

const uid = useId()

const innerMode = ref<RunMode>(props.defaultMode)
const mode = computed(() => props.mode ?? innerMode.value)
function setMode(m: RunMode) {
  innerMode.value = m
  emit('update:mode', m)
}
const innerPerm = ref<RunPermission>(props.defaultPermission)
const perm = computed(() => props.permission ?? innerPerm.value)
const permInfo = computed(() => PERMISSIONS.find(p => p.id === perm.value) ?? PERMISSIONS[0]!)
function setPerm(p: RunPermission) {
  innerPerm.value = p
  emit('update:permission', p)
}

const running = computed(() => props.status === 'running')
const halted = computed(() => props.status === 'stopped' || props.status === 'error')
const words = computed(() => countWords(props.answer))

const statusWord = computed(() => {
  switch (props.status) {
    case 'running': return `${props.answer ? 'Writing' : 'Thinking'}${props.steers.length ? ' · steered' : ''}`
    case 'stopped': return 'Stopped'
    case 'error': return 'Connection lost'
    case 'done': return 'Done'
    default: return ''
  }
})

// The answer in pieces, with each steering note at the character it landed on
const pieces = computed(() => {
  const text = props.answer
  const steers = props.steers.map((s, i) => ({ ...s, i, at: Math.min(Math.max(0, s.at), text.length) })).sort((a, b) => a.at - b.at)
  const out: ({ kind: 'text', text: string, key: string } | { kind: 'steer', text: string, key: string })[] = []
  let from = 0
  for (const s of steers) {
    if (s.at > from) out.push({ kind: 'text', text: text.slice(from, s.at), key: `t${from}` })
    out.push({ kind: 'steer', text: s.text, key: `s${s.i}` })
    from = s.at
  }
  out.push({ kind: 'text', text: text.slice(from), key: `t${from}` })
  return out
})

// Composer
const text = ref('')
const field = ref<HTMLTextAreaElement>()
const hasText = computed(() => text.value.trim().length > 0)
const placeholderText = computed(() => props.placeholder ?? (running.value ? 'Steer the agent, or queue what\'s next…' : 'Ask the agent…'))
function submit(kind: 'send' | 'steer' | 'queue') {
  const t = text.value.trim()
  if (!t) return
  if (kind === 'send') emit('send', t)
  else if (kind === 'steer') emit('steer', t)
  else emit('queue', t)
  text.value = ''
}
function onFieldKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (menuOpen.value) return closeMenu(true)
    if (running.value) {
      e.preventDefault()
      emit('stop')
    }
    return
  }
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
  e.preventDefault()
  if (!running.value) submit('send')
  else submit(e.altKey ? 'queue' : 'steer')
}

// Esc stops the run from anywhere in the card
function onCardKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (menuOpen.value) {
    e.preventDefault()
    closeMenu(true)
  }
  else if (running.value) {
    e.preventDefault()
    emit('stop')
  }
}

// Mode radio group
const modeEls = ref<HTMLButtonElement[]>([])
function onModeKey(e: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const next: RunMode = e.key === 'Home' ? 'chat' : e.key === 'End' ? 'act' : mode.value === 'chat' ? 'act' : 'chat'
  setMode(next)
  modeEls.value[next === 'chat' ? 0 : 1]?.focus()
}

// Permission menu
const menuOpen = ref(false)
const permBtn = ref<HTMLButtonElement>()
const menuEl = ref<HTMLElement>()
const menuItems = () => [...(menuEl.value?.querySelectorAll<HTMLElement>('[role=menuitemradio]') ?? [])]
/** Keyboard opens land on an item; a pointer open focuses the menu itself, so no ring shows */
async function openMenu(focusIndex?: number, byPointer = false) {
  menuOpen.value = true
  await nextTick()
  if (byPointer) return menuEl.value?.focus()
  menuItems()[focusIndex ?? PERMISSIONS.findIndex(p => p.id === perm.value)]?.focus()
}
function closeMenu(refocus: boolean) {
  menuOpen.value = false
  if (refocus) permBtn.value?.focus()
}
function onPermBtnKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    openMenu(e.key === 'ArrowDown' ? 0 : PERMISSIONS.length - 1)
  }
}
function onMenuKey(e: KeyboardEvent) {
  const items = menuItems()
  const i = items.indexOf(document.activeElement as HTMLElement)
  let n = -1
  if (e.key === 'ArrowDown') n = (i + 1) % items.length
  else if (e.key === 'ArrowUp') n = (i - 1 + items.length) % items.length
  else if (e.key === 'Home') n = 0
  else if (e.key === 'End') n = items.length - 1
  else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeMenu(true)
    return
  }
  else if (e.key === 'Tab') {
    closeMenu(false)
    return
  }
  if (n < 0) return
  e.preventDefault()
  items[n]?.focus()
}
function pick(p: RunPermission) {
  setPerm(p)
  closeMenu(true)
}
const menuWrap = ref<HTMLElement>()
function onDocDown(e: PointerEvent) {
  if (menuOpen.value && !menuWrap.value?.contains(e.target as Node)) closeMenu(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))

// Context ring
const ctx = computed(() => (props.context === undefined || !Number.isFinite(props.context) ? undefined : Math.min(1, Math.max(0, props.context))))
const RING = 2 * Math.PI * 6

// The conversation keeps to the bottom while it streams, unless you scrolled up
const scroller = ref<HTMLElement>()
const scrolled = ref(false)
let stick = true
function onScroll() {
  const el = scroller.value!
  scrolled.value = el.scrollTop > 2
  stick = el.scrollHeight - el.scrollTop - el.clientHeight < 24
}
watch(() => [props.answer.length, props.steers.length, props.status, props.prompt], async () => {
  await nextTick()
  const el = scroller.value
  if (el && stick) el.scrollTop = el.scrollHeight
  if (el) scrolled.value = el.scrollTop > 2
})
// A new turn starts at the bottom again
watch(() => props.prompt, () => (stick = true))

// Polite status line – the streamed words themselves are not announced
const live = computed(() => {
  if (props.status === 'idle') return props.queue.length ? `${props.queue.length} queued` : ''
  const q = props.queue.length ? `, ${props.queue.length} queued` : ''
  const w = props.status === 'running' ? (props.answer ? 'Writing' : 'Thinking') : statusWord.value
  return `${props.agent.name}: ${w}${q}`
})

const round = computed(() => {
  if (running.value && hasText.value) return { title: 'Steer (Enter)', label: 'Steer the agent now (Enter)' }
  if (running.value) return { title: 'Stop (Esc)', label: 'Stop the run (Esc)' }
  return { title: 'Send (Enter)', label: 'Send (Enter)' }
})

const fieldLabel = computed(() => (running.value ? 'Steer or queue a message' : 'Message'))
const fieldHint = computed(() => (running.value
  ? 'Enter steers the agent now, Option Enter queues the message, Shift Enter adds a line, Escape stops the run'
  : 'Enter sends, Shift Enter adds a line'))
</script>

<template>
  <section class="rcl @container relative w-full min-w-0 overflow-hidden rounded-[10px]" :aria-label="`${agent.name} run`" @keydown="onCardKey">
    <div
      ref="scroller"
      class="rcl-run h-[252px] overflow-y-auto overscroll-contain rounded-t-[10px] outline-none"
      :data-scrolled="scrolled || undefined"
      role="region"
      aria-label="Conversation"
      tabindex="0"
      @scroll="onScroll"
    >
      <div v-if="!prompt" class="flex h-full flex-col items-center justify-center gap-2.5 px-6 text-center">
        <slot name="empty">
          <PixelMark :id="agent.id" :size="16" class="rcl-mark" />
          <p class="rcl-dim m-0 text-[12.5px] leading-5">{{ `${agent.name} is ready – ask it anything.` }}</p>
        </slot>
      </div>
      <div v-else :key="prompt" class="rcl-turn flex min-h-full flex-col px-4 pt-4 pb-2">
        <p class="rcl-bubble m-0 ms-auto mb-3.5 max-w-[400px] px-3 py-[7px] text-[13px] leading-5 break-words whitespace-pre-wrap" dir="auto">{{ prompt }}</p>

        <div class="flex h-5 min-w-0 items-center gap-2 text-[12px] leading-4">
          <PixelMark :id="agent.id" :size="16" :twinkle="running" class="rcl-mark" />
          <span class="rcl-strong min-w-0 truncate font-medium" :title="agent.name">{{ agent.name }}</span>
          <span class="rcl-dim shrink-0 whitespace-nowrap" :class="status === 'error' && 'rcl-err'">{{ statusWord }}</span>
        </div>

        <div class="rcl-answer mt-1.5 flex-1 ps-6 text-[13px] leading-5 break-words whitespace-pre-wrap" dir="auto">
          <template v-for="p in pieces" :key="p.key">
            <span v-if="p.kind === 'text'">{{ p.text }}</span>
            <span v-else class="rcl-steer mx-1 inline-flex max-w-full items-center gap-1 rounded-full ps-[5px] pe-[7px] align-[1px] text-[12px] leading-5 whitespace-normal" :title="`You steered: ${p.text}`">
              <svg class="size-3.5 shrink-0 rtl:-scale-x-100" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.4 1.75V4a6.5 6.5 0 0 0 6.5 6.5h2.2" /><path d="M9.9 8.75c.4.35 1.75 1.25 1.75 1.75s-1.35 1.4-1.75 1.75" /></svg>
              <span class="sr-only">You steered: </span><span>{{ p.text }}</span>
            </span>
          </template><span v-if="running && !answer" class="rcl-dots inline-flex gap-1 pt-1.5" aria-hidden="true"><i /><i /><i /></span><span v-else-if="running" class="rcl-caret ms-0.5 inline-block h-3.5 w-[7px] rounded-[2px] align-[-2px]" aria-hidden="true" /><span v-else-if="halted" class="rcl-cut ms-1 inline-block h-3.5 w-[1.5px] rounded-full align-[-2px]" aria-hidden="true" />
        </div>

        <div class="rcl-after mt-2.5 flex min-h-7 items-center gap-2 ps-6 text-[12px] leading-4">
          <span v-if="running" class="rcl-esc rcl-dim"><kbd class="rcl-kbd me-0.5 inline-block rounded-[4px] px-1 font-sans text-[11px] leading-4">Esc</kbd> to stop</span>
          <template v-else-if="halted">
            <span class="min-w-0 flex-1 truncate" :class="status === 'error' ? 'rcl-err' : 'rcl-dim'">{{ status === 'error' ? `Cut off at ${words} words` : `Stopped at ${words} words` }}</span>
            <button type="button" class="rcl-primary rcl-act inline-flex h-7 shrink-0 items-center gap-[5px] rounded-[7px] ps-[7px] pe-[9px] text-[12.5px] leading-5 font-medium" @click="emit('resume')">
              <svg class="size-3.5 rtl:-scale-x-100" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M4.25 3.1v7.8a.6.6 0 0 0 .9.5l6-3.9a.6.6 0 0 0 0-1L5.15 2.6a.6.6 0 0 0-.9.5z" /></svg>Resume
            </button>
            <button type="button" class="rcl-ghost rcl-act inline-flex h-7 shrink-0 items-center gap-[5px] rounded-[7px] ps-[7px] pe-[9px] text-[12.5px] leading-5 font-medium" @click="emit('retry')">
              <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12a10 10 0 1 1-2.6-6.7V2" /></svg>Retry
            </button>
            <button type="button" class="rcl-ghost rcl-act inline-flex h-7 shrink-0 items-center gap-[5px] rounded-[7px] ps-[7px] pe-[9px] text-[12.5px] leading-5 font-medium" @click="emit('dismiss')">
              <UIcon name="i-lucide-x" class="size-3.5" />Dismiss
            </button>
          </template>
          <template v-else-if="status === 'done'">
            <span class="rcl-dim min-w-0 flex-1 truncate tabular-nums">{{ took !== undefined ? `Done in ${clock(took)}` : 'Done' }}</span>
            <button type="button" class="rcl-ghost rcl-act inline-flex h-7 shrink-0 items-center gap-[5px] rounded-[7px] ps-[7px] pe-[9px] text-[12.5px] leading-5 font-medium" @click="emit('retry')">
              <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12a10 10 0 1 1-2.6-6.7V2" /></svg>Retry
            </button>
          </template>
        </div>
      </div>
    </div>

    <div class="rcl-tray rounded-[10px] p-1">
      <TransitionGroup v-if="queue.length" tag="ul" name="rcl-rise" class="rcl-queue m-0 list-none overflow-y-auto px-1 pt-0.5 pb-1" aria-label="Queued messages">
        <li v-for="(q, i) in queue" :key="q.id" class="rcl-dim flex h-[30px] items-center gap-2 ps-2 pe-0.5 text-[12.5px] leading-5">
          <svg class="size-3.5 shrink-0" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.5 3.5h9M2.5 5.8h9" /><rect x="2.5" y="8.2" width="9" height="2.3" rx="1.15" /></svg>
          <span class="rcl-strong min-w-0 flex-1 truncate" dir="auto" :title="q.text">{{ q.text }}</span>
          <span v-if="i === 0" class="rcl-faint shrink-0 text-[11.5px] tabular-nums">Next</span>
          <button type="button" class="rcl-x grid size-6 shrink-0 place-items-center rounded-md" :aria-label="`Remove “${q.text}” from the queue`" @click="emit('unqueue', q.id)">
            <svg class="size-3.5" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.75 3.75l6.5 6.5M10.25 3.75l-6.5 6.5" /></svg>
          </button>
        </li>
      </TransitionGroup>

      <div class="rcl-composer rounded-lg px-2 pt-2.5 pb-2">
        <textarea
          ref="field"
          v-model="text"
          rows="2"
          class="rcl-field block h-10 w-full resize-none bg-transparent px-1 text-[13px] leading-5 outline-none"
          :placeholder="placeholderText"
          :aria-label="fieldLabel"
          :aria-describedby="`${uid}-hint`"
          @keydown="onFieldKey"
        />
        <span :id="`${uid}-hint`" class="sr-only">{{ fieldHint }}</span>

        <div class="mt-2 flex h-7 items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-1.5">
            <div class="rcl-modes flex shrink-0 rounded-[7px] p-0.5" role="radiogroup" aria-label="Mode" @keydown="onModeKey">
              <button
                v-for="(m, i) in (['chat', 'act'] as const)"
                :key="m"
                :ref="(el) => (modeEls[i] = el as HTMLButtonElement)"
                type="button"
                role="radio"
                :aria-checked="mode === m"
                :tabindex="mode === m ? 0 : -1"
                class="rcl-mode h-6 rounded-[5px] px-2.5 text-[12.5px] font-medium"
                :data-on="mode === m || undefined"
                @click="setMode(m)"
              >{{ m === 'chat' ? 'Chat' : 'Act' }}</button>
            </div>

            <div v-if="mode === 'act'" ref="menuWrap" class="relative min-w-0">
              <button
                ref="permBtn"
                type="button"
                class="rcl-perm inline-flex h-7 max-w-full items-center gap-1.5 rounded-[7px] ps-2 pe-1.5 text-[12.5px]"
                :data-tone="perm === 'full' ? 'alert' : undefined"
                :aria-label="`Permissions: ${permInfo.label}`"
                :title="permInfo.hint"
                aria-haspopup="menu"
                :aria-expanded="menuOpen"
                :aria-controls="`${uid}-menu`"
                @click="menuOpen ? closeMenu(false) : openMenu(undefined, $event.detail > 0)"
                @keydown="onPermBtnKey"
              >
                <UIcon :name="permInfo.icon" class="size-4 shrink-0" />
                <span class="rcl-perm-label truncate">{{ permInfo.label }}</span>
                <svg class="size-3 shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5c.9 1.2 2.3 3 3 3s2.1-1.8 3-3" /></svg>
              </button>
              <div
                v-if="menuOpen"
                :id="`${uid}-menu`"
                ref="menuEl"
                class="rcl-menu absolute bottom-[calc(100%+6px)] start-0 z-20 w-[272px] rounded-[10px] p-1"
                role="menu"
                aria-label="What the agent may do"
                tabindex="-1"
                @keydown="onMenuKey"
              >
                <button
                  v-for="p in PERMISSIONS"
                  :key="p.id"
                  type="button"
                  role="menuitemradio"
                  :aria-checked="perm === p.id"
                  tabindex="-1"
                  class="rcl-item flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-start"
                  :data-tone="p.id === 'full' ? 'alert' : undefined"
                  @click="pick(p.id)"
                >
                  <UIcon :name="p.icon" class="rcl-item-icon size-4 shrink-0" />
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="rcl-strong text-[13px] leading-5">{{ p.label }}</span>
                    <span class="rcl-dim text-[12px] leading-4">{{ p.hint }}</span>
                  </span>
                  <UIcon v-if="perm === p.id" name="i-lucide-check" class="rcl-strong size-3.5 shrink-0" />
                </button>
              </div>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <span
              v-if="ctx !== undefined"
              class="rcl-ctx inline-flex h-7 items-center gap-[5px] px-1.5 text-[12px] tabular-nums"
              :data-high="ctx >= 0.8 || undefined"
              :title="`${Math.round(ctx * 100)}% of the context window in use`"
            >
              <svg class="size-4 -rotate-90" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="6" fill="none" stroke="var(--ui-rcl-track)" stroke-width="2" />
                <circle class="rcl-ctx-arc" cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2" :stroke-dasharray="`${ctx * RING} ${RING}`" />
              </svg>
              <span class="rcl-ctx-num">{{ Math.round(ctx * 100) }}%</span>
              <span class="sr-only"> of the context in use</span>
            </span>

            <button v-if="running && hasText" type="button" class="rcl-ghost rcl-act inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px]" title="Queue (⌥ Enter)" aria-label="Queue for after the run (Option Enter)" @click="submit('queue')">
              <UIcon name="i-lucide-list-plus" class="size-3.5" />Queue
            </button>
            <!-- One button for every state, so its fill fades between them -->
            <button
              type="button"
              class="rcl-round grid size-7 place-items-center rounded-full"
              :class="running || hasText ? 'rcl-primary' : 'rcl-idle'"
              :title="round.title"
              :aria-label="round.label"
              :aria-disabled="!running && !hasText"
              @click="running ? (hasText ? submit('steer') : emit('stop')) : submit('send')"
            >
              <svg v-if="running && hasText" class="size-4 rtl:-scale-x-100" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3v4a3 3 0 0 0 3 3h5" /><path d="M9.5 7.5 12 10l-2.5 2.5" /></svg>
              <svg v-else-if="running" class="size-4" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="2" fill="currentColor" /></svg>
              <svg v-else class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12.5v-9M4.5 7 8 3.5 11.5 7" /></svg>
            </button>
          </div>
        </div>
      </div>
    </div>

    <span class="sr-only" aria-live="polite">{{ live }}</span>
  </section>
</template>

<style>
.rcl {
  --ui-rcl-fg: rgb(0 0 0 / 0.88);
  --ui-rcl-dim: rgb(0 0 0 / 0.45);
  --ui-rcl-faint: rgb(0 0 0 / 0.3);
  --ui-rcl-track: rgb(0 0 0 / 0.08);
  --ui-rcl-soft: rgb(0 0 0 / 0.03);
  --ui-rcl-key: rgb(0 0 0 / 0.14);
  --ui-rcl-hover: rgb(0 0 0 / 0.04);
  --ui-rcl-card: #fff;
  --ui-rcl-tray: #f6f6f6;
  --ui-rcl-mark: rgb(0 96 226 / 0.78);
  --ui-rcl-blue: #0070d6;
  --ui-rcl-red: #e5484d;
  --ui-rcl-orange: #f08a3c;
  --ui-rcl-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-rcl-menu: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: var(--ui-rcl-fg);
  background: var(--ui-rcl-card);
  box-shadow: var(--ui-rcl-raise);
}
.dark .rcl, [data-theme="dark"] .rcl {
  --ui-rcl-fg: rgb(255 255 255 / 0.9);
  --ui-rcl-dim: rgb(255 255 255 / 0.46);
  --ui-rcl-faint: rgb(255 255 255 / 0.3);
  --ui-rcl-track: rgb(255 255 255 / 0.14);
  --ui-rcl-soft: rgb(255 255 255 / 0.04);
  --ui-rcl-key: rgb(255 255 255 / 0.2);
  --ui-rcl-hover: rgb(255 255 255 / 0.06);
  --ui-rcl-card: #1c1c1e;
  --ui-rcl-tray: #262628;
  --ui-rcl-mark: rgb(77 141 255 / 0.85);
  --ui-rcl-blue: #4fb0fe;
  --ui-rcl-red: #ff6369;
  --ui-rcl-orange: #f9a26c;
  --ui-rcl-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-rcl-menu: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 16px 32px -12px rgb(0 0 0 / 0.7);
}
.rcl-strong { color: var(--ui-rcl-fg); }
.rcl-dim { color: var(--ui-rcl-dim); }
.rcl-faint { color: var(--ui-rcl-faint); }
.rcl-err { color: var(--ui-rcl-red); }
.rcl-mark { color: var(--ui-rcl-mark); }

.rcl-run:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.rcl-run[data-scrolled] { -webkit-mask-image: linear-gradient(to bottom, transparent, #000 28px); mask-image: linear-gradient(to bottom, transparent, #000 28px); }
.rcl-turn { animation: rcl-enter 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.rcl-bubble {
  background: var(--ui-rcl-soft);
  box-shadow: inset 0 0 0 0.5px var(--ui-rcl-track);
  border-radius: 14px 14px 4px 14px;
}
[dir="rtl"] .rcl-bubble { border-radius: 14px 14px 14px 4px; }
.rcl-answer { overflow-wrap: anywhere; }
.rcl-steer {
  color: var(--ui-rcl-blue);
  background: color-mix(in oklab, #0190fe 10%, transparent);
  animation: rcl-drop 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dark .rcl-steer { background: color-mix(in oklab, #3b9eff 16%, transparent); }
.rcl-caret { background: var(--ui-rcl-fg); animation: rcl-caret 1s ease-in-out infinite; }
.rcl-cut { background: var(--ui-rcl-dim); }
.rcl-kbd { color: var(--ui-rcl-dim); background: var(--ui-rcl-soft); box-shadow: inset 0 0 0 0.5px var(--ui-rcl-key); }
.rcl-dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--ui-rcl-faint); animation: rcl-bob 1.2s ease-in-out infinite; }
.rcl-dots i:nth-child(2) { animation-delay: 150ms; }
.rcl-dots i:nth-child(3) { animation-delay: 300ms; }

.rcl-act { cursor: pointer; transition: background-color 150ms ease, color 150ms ease; }
.rcl-after .rcl-act { animation: rcl-fade 240ms ease-out both; }
.rcl-act:focus-visible, .rcl-round:focus-visible, .rcl-x:focus-visible, .rcl-mode:focus-visible, .rcl-perm:focus-visible, .rcl-item:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.rcl-primary { color: var(--ui-rcl-card); background: var(--ui-rcl-fg); }
.dark .rcl-primary { color: #161618; }
.rcl-primary:hover { background: color-mix(in oklab, var(--ui-rcl-fg) 80%, var(--ui-rcl-card)); }
.rcl-ghost { color: var(--ui-rcl-dim); }
.rcl-ghost:hover { color: var(--ui-rcl-fg); background: var(--ui-rcl-hover); }
.rcl-round { cursor: pointer; transition: background-color 180ms ease; }
.rcl-idle { color: var(--ui-rcl-faint); background: color-mix(in oklab, var(--ui-rcl-fg) 5%, transparent); cursor: default; }

.rcl-tray { background: var(--ui-rcl-tray); }
.rcl-queue { max-height: 124px; }
.rcl-x { color: var(--ui-rcl-dim); cursor: pointer; }
.rcl-x:hover { color: var(--ui-rcl-fg); background: var(--ui-rcl-hover); }
.rcl-composer { background: var(--ui-rcl-card); box-shadow: 0 0 0 0.5px var(--ui-rcl-track), 0 1px 2px rgb(0 0 0 / 0.04); }
.rcl-field { color: var(--ui-rcl-fg); }
.rcl-field::placeholder { color: var(--ui-rcl-faint); }
.rcl-modes { background: var(--ui-rcl-soft); box-shadow: inset 0 0 0 0.5px var(--ui-rcl-track); }
.rcl-mode { color: var(--ui-rcl-dim); cursor: pointer; transition: color 150ms ease, background-color 150ms ease; }
.rcl-mode[data-on] { color: var(--ui-rcl-fg); background: var(--ui-rcl-card); box-shadow: var(--ui-rcl-raise); }
.rcl-perm { color: var(--ui-rcl-dim); cursor: pointer; transition: background-color 150ms ease, color 150ms ease; }
.rcl-perm:hover, .rcl-perm[aria-expanded="true"] { background: var(--ui-rcl-hover); color: var(--ui-rcl-fg); }
.rcl-perm[data-tone="alert"] { color: var(--ui-rcl-red); }
.rcl-menu { background: var(--ui-rcl-card); box-shadow: var(--ui-rcl-menu); animation: rcl-pop 160ms cubic-bezier(0.22, 1, 0.36, 1) both; transform-origin: bottom left; }
.rcl-item, .rcl-menu { cursor: pointer; outline: none; }
.rcl-item:hover, .rcl-item:focus-visible { background: var(--ui-rcl-hover); }
.rcl-item-icon { color: var(--ui-rcl-dim); }
.rcl-item[data-tone="alert"] .rcl-item-icon { color: var(--ui-rcl-red); }
.rcl-ctx { color: var(--ui-rcl-dim); }
.rcl-ctx[data-high] { color: var(--ui-rcl-orange); }
.rcl-ctx-arc { transition: stroke-dasharray 400ms ease; }

.rcl-rise-enter-active { animation: rcl-rise 260ms cubic-bezier(0.22, 1, 0.36, 1) both; }

@keyframes rcl-fade { from { opacity: 0; } }
@keyframes rcl-rise { from { opacity: 0; transform: translateY(6px); } }
@keyframes rcl-enter { from { opacity: 0; transform: translateY(6px); filter: blur(2px); } }
@keyframes rcl-bob { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; transform: translateY(-2px); } }
@keyframes rcl-drop { from { opacity: 0; transform: translateY(-8px) scale(0.96); } }
@keyframes rcl-caret { 50% { opacity: 0.25; } }
@keyframes rcl-pop { from { opacity: 0; transform: translateY(4px) scale(0.98); } }

@container (max-width: 420px) {
  .rcl-perm-label, .rcl-ctx-num { display: none; }
}
@media (pointer: coarse) {
  .rcl-esc { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .rcl-turn, .rcl-steer, .rcl-caret, .rcl-dots i, .rcl-after .rcl-act, .rcl-menu, .rcl-rise-enter-active { animation: none; }
  .rcl-ctx-arc, .rcl-round { transition: none; }
}
</style>
