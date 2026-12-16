<script lang="ts">
export type RunningTaskState = 'running' | 'paused' | 'needs-you' | 'done'

export interface RunningTask {
  id: string
  title: string
  /** Short and in the present – for needs-you, what it waits for */
  step: string
  done: number
  total: number
  state: RunningTaskState
}

export interface RunningNowLabels {
  title: string
  running: string
  needsYou: string
  needsYouOne: string
  needsYouBadge: string
  paused: string
  pausedCount: string
  done: string
  pause: string
  resume: string
  open: string
  openAll: string
  empty: string
  idle: string
}

export const defaultRunningNowLabels: RunningNowLabels = {
  title: 'Background tasks',
  running: 'running',
  needsYou: 'need you',
  needsYouOne: 'needs you',
  needsYouBadge: 'Needs you',
  paused: 'Paused',
  pausedCount: 'paused',
  done: 'Done',
  pause: 'Pause',
  resume: 'Resume',
  open: 'Open',
  openAll: 'Open Tasks',
  empty: 'No background tasks',
  idle: 'No tasks running',
}

const PIE = 2 * Math.PI * 2

function share(t: RunningTask) {
  if (!(t.total > 0)) return 0
  return Math.min(1, Math.max(0, t.done / t.total))
}

/** Ring colour: orange early on, amber halfway, teal near the end, blue once done */
function tone(t: RunningTask) {
  if (t.state === 'done') return 'blue'
  if (t.state === 'paused') return 'paused'
  const f = share(t)
  return f < 0.25 ? 'orange' : f < 0.55 ? 'amber' : 'teal'
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface RunningNowProps {
  /** In the order they should be listed */
  tasks: RunningTask[]
  onPause?: (id: string) => void
  onResume?: (id: string) => void
  /** A click on a row, or Open on a task that needs you */
  onOpen?: (id: string) => void
  /** Shows the "Open Tasks" footer */
  onOpenAll?: () => void
  defaultOpen?: boolean
  /** Controlled, for v-model:open */
  open?: boolean
  /** Which edge of the trigger the popover lines up with */
  align?: 'start' | 'end'
  labels?: Partial<RunningNowLabels>
}

const props = withDefaults(defineProps<RunningNowProps>(), {
  onPause: undefined,
  onResume: undefined,
  onOpen: undefined,
  onOpenAll: undefined,
  defaultOpen: false,
  open: undefined,
  align: 'end',
  labels: () => ({}),
})
const emit = defineEmits<{ 'update:open': [open: boolean] }>()

const uid = useId()
const L = computed<RunningNowLabels>(() => ({ ...defaultRunningNowLabels, ...props.labels, needsYouOne: props.labels.needsYouOne ?? props.labels.needsYou ?? defaultRunningNowLabels.needsYouOne }))

const inner = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? inner.value)
function setOpen(v: boolean) {
  inner.value = v
  emit('update:open', v)
}

const counts = computed(() => {
  const n = { running: 0, needs: 0, paused: 0, done: 0 }
  for (const t of props.tasks) {
    if (t.state === 'running') n.running++
    else if (t.state === 'needs-you') n.needs++
    else if (t.state === 'paused') n.paused++
    else n.done++
  }
  return n
})
const needsWord = computed(() => (counts.value.needs === 1 ? L.value.needsYouOne : L.value.needsYou))
const summary = computed(() => {
  const c = counts.value
  const parts: string[] = []
  if (c.running) parts.push(`${c.running} ${L.value.running}`)
  if (c.needs) parts.push(`${c.needs} ${needsWord.value}`)
  if (!parts.length && c.paused) parts.push(`${c.paused} ${L.value.pausedCount}`)
  if (!parts.length && c.done) parts.push(`${c.done} ${L.value.done.toLowerCase()}`)
  return parts.length ? parts.join(', ') : L.value.idle
})
const both = computed(() => counts.value.running > 0 && counts.value.needs > 0)
const big = computed(() => counts.value.running > 999 || counts.value.needs > 999)

function stepText(t: RunningTask) {
  if (t.state === 'done') return L.value.done
  if (t.state === 'paused') return `${L.value.paused} · ${t.step}`
  return t.step
}
function rowLabel(t: RunningTask) {
  const state = t.state === 'running' ? 'running' : t.state === 'needs-you' ? L.value.needsYouBadge : t.state === 'paused' ? L.value.paused : L.value.done
  const step = t.state === 'done' ? '' : ` ${t.step}.`
  const steps = t.total > 0 ? ` ${t.done} of ${t.total} steps` : ''
  return `${t.title} – ${state}.${step}${steps}`
}
const pie = (t: RunningTask) => `${share(t) * PIE} ${PIE}`

// Focus: rows are the stops for the arrow keys; Pause/Resume keep focus on the same button
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const dialog = ref<HTMLElement>()
const rows = () => [...(dialog.value?.querySelectorAll<HTMLElement>('[data-rnw-row]') ?? [])]
let lastIndex = -1

async function openAndFocus(which: 'first' | 'last' | null) {
  if (!isOpen.value) setOpen(true)
  await nextTick()
  if (!which) return
  const r = rows()
  ;(which === 'first' ? r[0] : r[r.length - 1])?.focus()
  if (!r.length) dialog.value?.focus()
}
function close(refocus: boolean) {
  setOpen(false)
  if (refocus) trigger.value?.focus()
}
function onTriggerKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    openAndFocus(e.key === 'ArrowDown' ? 'first' : 'last')
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (isOpen.value) close(false)
    else openAndFocus('first')
  }
  else if (e.key === 'Escape' && isOpen.value) {
    e.preventDefault()
    close(true)
  }
}
function onTriggerClick(e: MouseEvent) {
  // Keyboard activation is handled on keydown
  if (e.detail === 0) return
  if (isOpen.value) close(false)
  else openAndFocus(null)
}
function onListKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    close(true)
    return
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const r = rows()
  if (!r.length) return
  const here = r.findIndex(x => x.closest('li')?.contains(document.activeElement))
  let i = here
  if (e.key === 'ArrowDown') i = here < 0 ? 0 : Math.min(r.length - 1, here + 1)
  else if (e.key === 'ArrowUp') i = here < 0 ? r.length - 1 : Math.max(0, here - 1)
  else if (e.key === 'Home') i = 0
  else i = r.length - 1
  e.preventDefault()
  r[i]!.focus()
}
function onFocusIn(e: FocusEvent) {
  const li = (e.target as HTMLElement).closest('li')
  if (li && dialog.value?.contains(li)) lastIndex = [...li.parentElement!.children].indexOf(li)
}
function onFocusOut(e: FocusEvent) {
  const next = e.relatedTarget as Node | null
  if (isOpen.value && next && !root.value?.contains(next)) setOpen(false)
}
function onDocDown(e: PointerEvent) {
  if (isOpen.value && !root.value?.contains(e.target as Node)) setOpen(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))

// When a focused task finishes or leaves, focus moves to its row or the nearest one
watch(() => props.tasks.map(t => `${t.id}:${t.state}`).join('|'), async () => {
  if (!isOpen.value || lastIndex < 0) return
  await nextTick()
  const a = document.activeElement
  if (a && a !== document.body && root.value?.contains(a)) return
  if (a && a !== document.body) return
  const r = rows()
  r[Math.min(lastIndex, r.length - 1)]?.focus()
})

// A polite word when a task starts waiting for you or finishes
const announce = ref('')
let prev = new Map<string, RunningTaskState>()
watch(() => props.tasks.map(t => [t.id, t.state] as const), (now) => {
  const msgs: string[] = []
  for (const [id, state] of now) {
    const was = prev.get(id)
    if (!was || was === state) continue
    const t = props.tasks.find(x => x.id === id)!
    if (state === 'needs-you') msgs.push(`${t.title} ${L.value.needsYouOne}`)
    else if (state === 'done') msgs.push(`${t.title}: ${L.value.done}`)
  }
  prev = new Map(now)
  if (msgs.length) announce.value = msgs.join('. ')
}, { immediate: true })

function toggle(t: RunningTask) {
  if (t.state === 'running') props.onPause?.(t.id)
  else props.onResume?.(t.id)
}
</script>

<template>
  <div ref="root" class="rnw relative inline-block" :data-align="align" @focusout="onFocusOut">
    <button
      ref="trigger"
      type="button"
      class="rnw-trigger rnw-raised inline-flex h-7 max-w-full items-center gap-2 rounded-md ps-2.5 pe-2 text-[12px] leading-4"
      :data-both="both || undefined"
      :data-big="big || undefined"
      :aria-label="`${L.title}: ${summary}`"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      :aria-controls="`${uid}-pop`"
      @click="onTriggerClick"
      @keydown="onTriggerKey"
    >
      <span v-if="counts.running" class="flex items-center gap-1">
        <span class="rnw-dot-ring me-0.5 size-2 rounded-full" aria-hidden="true" />
        <span class="rnw-swap rnw-strong font-medium tabular-nums"><Transition name="rnw-roll"><span :key="counts.running" class="block" :title="String(counts.running)">{{ counts.running }}</span></Transition></span>
        <span class="rnw-word">{{ L.running }}</span>
      </span>
      <span v-if="both" class="rnw-faint" aria-hidden="true">·</span>
      <span v-if="counts.needs" class="flex items-center gap-1">
        <span class="rnw-dot ms-px me-[3px] size-1.5 rounded-full" aria-hidden="true" />
        <span class="rnw-swap rnw-strong font-medium tabular-nums"><Transition name="rnw-roll"><span :key="counts.needs" class="block" :title="String(counts.needs)">{{ counts.needs }}</span></Transition></span>
        <span class="rnw-word">{{ needsWord }}</span>
      </span>
      <span v-if="!counts.running && !counts.needs" class="truncate">{{ counts.paused ? `${counts.paused} ${L.pausedCount}` : counts.done ? `${counts.done} ${L.done.toLowerCase()}` : L.idle }}</span>
      <svg class="rnw-icon -ms-0.5 size-3 shrink-0 transition-transform duration-200" :class="!isOpen && 'rotate-180'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15c1.5-2 4.5-6 6-6s4.5 4 6 6" /></svg>
    </button>

    <div
      v-if="isOpen"
      :id="`${uid}-pop`"
      ref="dialog"
      class="rnw-pop absolute top-[calc(100%+6px)] z-50 rounded-[10px] p-1"
      role="dialog"
      :aria-label="L.title"
      tabindex="-1"
      @keydown="onListKey"
      @focusin="onFocusIn"
    >
      <div class="flex h-7 items-center gap-1.5 px-2">
        <span class="rnw-head text-[10px] leading-4 font-medium uppercase">{{ L.title }}</span>
        <span class="rnw-faint text-[10px] leading-4 font-medium tabular-nums">{{ tasks.length }}</span>
      </div>

      <p v-if="!tasks.length" class="rnw-dim m-0 px-2 pt-1 pb-3 text-[13px]">{{ L.empty }}</p>
      <ul v-else class="rnw-list m-0 list-none overflow-y-auto p-0">
        <li v-for="t in tasks" :key="t.id" class="rnw-li flex items-center rounded-md" :data-state="t.state">
          <button
            type="button"
            data-rnw-row
            class="rnw-row flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-md ps-[9px] pe-1.5 text-start"
            :aria-label="rowLabel(t)"
            @click="onOpen?.(t.id)"
          >
            <svg class="rnw-ring size-3.5 shrink-0" :data-tone="tone(t)" viewBox="0 0 14 14" aria-hidden="true">
              <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5" />
              <circle class="rnw-pie" cx="7" cy="7" r="2" fill="none" stroke="currentColor" stroke-width="4" transform="rotate(-90 7 7)" :style="{ strokeDasharray: pie(t) }" />
            </svg>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="rnw-title truncate text-[13px] leading-5 font-medium" dir="auto" :title="t.title">{{ t.title }}</span>
              <span class="rnw-swap rnw-dim relative h-4 text-[12px] leading-4">
                <Transition name="rnw-roll"><span :key="stepText(t)" class="block truncate" dir="auto" :title="stepText(t)">{{ stepText(t) }}</span></Transition>
              </span>
            </span>
            <span v-if="t.state === 'needs-you'" class="rnw-badge shrink-0 rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium whitespace-nowrap">{{ L.needsYouBadge }}</span>
            <span v-else-if="t.total > 0" class="rnw-dim shrink-0 text-[12px] leading-4 tabular-nums">{{ t.done }}/{{ t.total }}</span>
          </button>
          <span class="flex shrink-0 justify-center" :class="t.state === 'needs-you' ? 'pe-1.5' : 'w-10'">
            <button
              v-if="t.state === 'needs-you'"
              type="button"
              class="rnw-open rnw-raised rnw-strong h-7 rounded-md px-2 text-[12px] leading-4 font-medium"
              :aria-label="`${L.open} ${t.title} – ${L.needsYouOne}`"
              @click="onOpen?.(t.id)"
            >{{ L.open }}</button>
            <button
              v-else-if="t.state === 'running' || t.state === 'paused'"
              type="button"
              class="rnw-icon-btn rnw-icon grid size-7 place-items-center rounded-md"
              :aria-label="`${t.state === 'running' ? L.pause : L.resume} ${t.title}`"
              :title="t.state === 'running' ? L.pause : L.resume"
              @click="toggle(t)"
            >
              <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <template v-if="t.state === 'running'"><rect x="4" y="4" width="6" height="16" rx="2.5" /><rect x="14" y="4" width="6" height="16" rx="2.5" /></template>
                <path v-else d="M5 7.4c0-2.2 1.4-3.3 3.3-2.3l9.3 5.1c1.9 1 1.9 2.6 0 3.6l-9.3 5.1C6.4 19.9 5 18.8 5 16.6z" />
              </svg>
            </button>
            <svg v-else class="rnw-check size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 14l3.5 3.5L19 6.5" /></svg>
          </span>
        </li>
      </ul>

      <div v-if="onOpenAll" class="rnw-foot mt-1 -mx-1 -mb-1 p-1">
        <button type="button" class="rnw-row flex h-8 w-full items-center gap-2 rounded-md ps-[9px] pe-2 text-start text-[13px] leading-5" @click="onOpenAll()">
          <svg class="rnw-icon size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="7" y="2" width="8" height="3" rx="1.5" /><path d="M7 11h8M7 15h3.5" /><path d="M19 13.5V9.5c0-4.4 0-5.6-4-6M7 3.5c-4 .4-4 1.6-4 6V16c0 5 0 6 6 6h3" /><path d="M14 20s1 0 2 2c0 0 2.2-5 5-6" />
          </svg>
          <span class="rnw-strong-88 min-w-0 flex-1 truncate">{{ L.openAll }}</span>
          <svg class="rnw-icon size-3 shrink-0 rtl:-scale-x-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6c1.5 1.1 6 4.4 6 6s-4.5 4.9-6 6" /></svg>
        </button>
      </div>
    </div>
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
  </div>
</template>

<style>
.rnw {
  --ui-rnw-w: 340px;
  --ui-rnw-orange: #f28a2e;
  --ui-rnw-amber: #e8b000;
  --ui-rnw-teal: #13b3a0;
  --ui-rnw-blue: #0190fe;
  --ui-rnw-badge: #8f6c00;
  --ui-rnw-fg: rgb(0 0 0 / 0.88);
  --ui-rnw-text: rgb(0 0 0 / 0.61);
  --ui-rnw-dim: rgb(0 0 0 / 0.45);
  --ui-rnw-icon: rgb(0 0 0 / 0.447);
  --ui-rnw-badge-bg: 14%;
  --ui-rnw-faint: rgb(0 0 0 / 0.27);
  --ui-rnw-hover: rgb(0 0 0 / 0.04);
  --ui-rnw-rule: rgb(0 0 0 / 0.06);
  --ui-rnw-raised: #fff;
  --ui-rnw-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-rnw-pop: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  color: var(--ui-rnw-fg);
}
.dark .rnw, [data-theme="dark"] .rnw {
  --ui-rnw-orange: #f2a15c;
  --ui-rnw-amber: #e6c24d;
  --ui-rnw-teal: #4fc3b4;
  --ui-rnw-blue: #4fb0fe;
  --ui-rnw-badge: #e6c24d;
  --ui-rnw-fg: rgb(255 255 255 / 0.9);
  --ui-rnw-text: rgb(255 255 255 / 0.62);
  --ui-rnw-dim: rgb(255 255 255 / 0.46);
  --ui-rnw-icon: var(--ui-rnw-dim);
  --ui-rnw-badge-bg: 16%;
  --ui-rnw-faint: rgb(255 255 255 / 0.3);
  --ui-rnw-hover: rgb(255 255 255 / 0.05);
  --ui-rnw-rule: rgb(255 255 255 / 0.08);
  --ui-rnw-raised: #1c1c1e;
  --ui-rnw-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-rnw-pop: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 16px 32px -12px rgb(0 0 0 / 0.7);
}
.rnw-raised { background: var(--ui-rnw-raised); box-shadow: var(--ui-rnw-raise); }
.rnw-strong, .rnw-strong-88 { color: var(--ui-rnw-fg); }
.rnw-dim { color: var(--ui-rnw-dim); }
.rnw-faint { color: var(--ui-rnw-faint); }
.rnw-icon { color: var(--ui-rnw-icon); }
.rnw-head { color: var(--ui-rnw-dim); letter-spacing: 0.5px; }

.rnw-trigger { color: var(--ui-rnw-text); cursor: pointer; transition: background-color 150ms ease; }
.rnw-trigger:hover { background: color-mix(in oklab, var(--ui-rnw-raised) 96%, var(--ui-rnw-fg)); }
.rnw-dot-ring { box-shadow: inset 0 0 0 1.5px var(--ui-rnw-teal); }
.rnw-dot { background: var(--ui-rnw-amber); }
.rnw-swap { position: relative; display: inline-grid; overflow: hidden; }
.rnw-swap > * { grid-area: 1 / 1; }

.rnw-pop {
  width: min(var(--ui-rnw-w), calc(100vw - 32px));
  background: var(--ui-rnw-raised);
  box-shadow: var(--ui-rnw-pop);
  transform-origin: top right;
  animation: rnw-pop 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
  outline: none;
}
.rnw[data-align="end"] .rnw-pop { inset-inline-end: 0; }
.rnw[data-align="start"] .rnw-pop { inset-inline-start: 0; transform-origin: top left; }
@keyframes rnw-pop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }

.rnw-list { max-height: min(286px, calc(100vh - 160px)); }
.rnw-li { height: 52px; }
.rnw-li:hover { background: var(--ui-rnw-hover); }
.rnw-row { cursor: pointer; outline: none; }
.rnw-row:focus-visible, .rnw-icon-btn:focus-visible, .rnw-open:focus-visible, .rnw-trigger:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.rnw-trigger:focus-visible, .rnw-open:focus-visible { outline-offset: 2px; }
.rnw-title { color: var(--ui-rnw-fg); transition: color 300ms ease; }
.rnw-li[data-state="done"] .rnw-title { color: var(--ui-rnw-text); }
.rnw-badge { color: var(--ui-rnw-badge); background: color-mix(in srgb, var(--ui-rnw-amber) var(--ui-rnw-badge-bg), transparent); }
.rnw-icon-btn { cursor: pointer; transition: background-color 150ms ease, color 150ms ease; }
.rnw-icon-btn:hover { background: var(--ui-rnw-hover); color: var(--ui-rnw-fg); }
.rnw-open { cursor: pointer; }
.rnw-badge, .rnw-open { animation: rnw-in 220ms ease both; }
@keyframes rnw-in { from { opacity: 0; } }
.rnw-check { color: var(--ui-rnw-blue); }
.rnw-foot { border-top: 1px solid var(--ui-rnw-rule); }
.rnw-foot .rnw-row:hover { background: var(--ui-rnw-hover); }

.rnw-ring { transition: color 600ms ease; }
.rnw-ring[data-tone="orange"] { color: var(--ui-rnw-orange); }
.rnw-ring[data-tone="amber"] { color: var(--ui-rnw-amber); }
.rnw-ring[data-tone="teal"] { color: var(--ui-rnw-teal); }
.rnw-ring[data-tone="blue"] { color: var(--ui-rnw-blue); }
.rnw-ring[data-tone="paused"] { color: var(--ui-rnw-dim); }
.rnw-pie { transition: stroke-dasharray 500ms cubic-bezier(0.65, 0, 0.35, 1); }

.rnw-roll-enter-active { transition: transform 300ms cubic-bezier(0.33, 1, 0.68, 1), opacity 260ms ease; }
.rnw-roll-leave-active { transition: transform 240ms ease, opacity 220ms ease; }
.rnw-roll-enter-from { transform: translateY(80%); opacity: 0; }
.rnw-roll-leave-to { transform: translateY(-40%); opacity: 0; }

@media (pointer: coarse) {
  .rnw-trigger { height: 36px; }
  .rnw-li { height: 56px; }
  .rnw-icon-btn, .rnw-open { height: 36px; }
  .rnw-icon-btn { width: 36px; }
}
@media (max-width: 359px) {
  .rnw-trigger[data-both] .rnw-word { display: none; }
}
@media (max-width: 419px) {
  .rnw-trigger[data-both][data-big] .rnw-word { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .rnw-pop, .rnw-badge, .rnw-open { animation: none; }
  .rnw-ring, .rnw-pie, .rnw-title { transition: none; }
  .rnw-roll-enter-active, .rnw-roll-leave-active { transition: none; }
}
</style>
