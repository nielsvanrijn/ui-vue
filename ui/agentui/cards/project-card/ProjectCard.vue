<script lang="ts">
export type ProjectTone = 'red' | 'amber' | 'green' | 'blue' | 'violet' | 'gray'
export interface ProjectTask { id: string, label: string, done?: boolean, assignee?: string }
export interface ProjectOption { id: string, label: string, tone?: ProjectTone, icon?: string }
export interface ProjectMember { name: string, avatar?: string }

export const DEFAULT_STATUSES: ProjectOption[] = [
  { id: 'todo', label: 'To do', tone: 'violet' },
  { id: 'progress', label: 'In progress', tone: 'amber' },
  { id: 'review', label: 'In review', tone: 'blue' },
  { id: 'done', label: 'Done', tone: 'green' },
]

const R = 12.5
const C = 16
// Gap between two ring segments, in degrees
const GAP = 19.8

function point(deg: number) {
  const a = (deg - 90) * Math.PI / 180
  return `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`
}

function arc(i: number, n: number) {
  const step = 360 / n
  const from = i * step + GAP / 2
  const to = (i + 1) * step - GAP / 2
  return `M ${point(from)} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to)}`
}

const HUES = [30, 121.8, 340, 243.5, 175, 224.5, 45, 290]

function hue(name: string) {
  let h = 0
  for (const c of name) h = (h * 33 + c.charCodeAt(0)) >>> 0
  return HUES[h % HUES.length]
}

function initials(name: string) {
  return name.trim().charAt(0).toUpperCase()
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface ProjectCardProps {
  /** Name of the project */
  title: string
  /** One ring segment and one row each; assignee is a member's name */
  tasks: ProjectTask[]
  /** Id of the chosen status, for v-model:status – the first option when left out */
  status?: string
  statuses?: ProjectOption[]
  /** Ready-to-show due date, e.g. "Oct 24" – shown as "Due Oct 24" */
  due?: string
  /** The avatars in the head; hovering one shows only that person's subtasks */
  members?: ProjectMember[]
  /** A dark button in the last row of the open card */
  action?: { label: string, onClick: () => void }
  /** The line in the last row while nothing is hovered – "2 left" / "All done" by default */
  hint?: string
  /** Hover opens under the mouse; taps and the keyboard always toggle */
  trigger?: 'hover' | 'click'
  /** Controlled open state, for v-model:open */
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<ProjectCardProps>(), {
  status: undefined,
  statuses: () => DEFAULT_STATUSES,
  members: () => [],
  trigger: 'hover',
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{
  'update:tasks': [tasks: ProjectTask[]]
  'update:status': [id: string]
  'update:open': [open: boolean]
}>()
defineSlots<{ hint?: () => unknown }>()

const id = useId()

// Ticks and the status live inside the card until the parent passes new values
const taskState = ref<ProjectTask[]>(props.tasks)
watch(() => props.tasks, t => (taskState.value = t))
const statusState = ref(props.status ?? props.statuses[0]?.id)
watch(() => props.status, s => s !== undefined && (statusState.value = s))

const openState = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? openState.value)
function setOpen(v: boolean) {
  if (v === isOpen.value) return
  if (props.open === undefined) openState.value = v
  emit('update:open', v)
  if (!v) statusOpen.value = false
}

const current = computed(() => props.statuses.find(s => s.id === statusState.value) ?? props.statuses[0])
const doneCount = computed(() => taskState.value.filter(t => t.done).length)
const left = computed(() => taskState.value.length - doneCount.value)

const hoverTask = ref<string | null>(null)
const hoverMember = ref<string | null>(null)
const pinned = ref<string | null>(null)
const filter = computed(() => hoverMember.value ?? pinned.value)
const statusOpen = ref(false)

function memberOf(name?: string) {
  return name ? props.members.find(m => m.name === name) : undefined
}
function avatarStyle(name: string) {
  return { '--pjc-h': hue(name) }
}

const label = computed(() => {
  const parts = [`${props.title}: ${doneCount.value} of ${taskState.value.length} done`]
  if (current.value) parts.push(current.value.label)
  if (props.due) parts.push(`due ${props.due}`)
  return parts.join(', ')
})

// The line in the last row: a person, a subtask, or the summary
const line = computed<{ key: string, name?: string, text: string }>(() => {
  const task = taskState.value.find(t => t.id === hoverTask.value)
  if (task) {
    if (!task.assignee) return { key: `t-${task.id}-${task.done}`, text: task.done ? 'Done' : 'Not assigned yet' }
    return { key: `t-${task.id}-${task.done}`, text: task.done ? 'Done by ' : 'Assigned to ', name: task.assignee }
  }
  if (filter.value) {
    const mine = taskState.value.filter(t => t.assignee === filter.value)
    const done = mine.filter(t => t.done).length
    return { key: `m-${filter.value}-${done}`, name: filter.value, text: ` · ${done} of ${mine.length} done` }
  }
  const text = props.hint ?? (left.value ? `${left.value} left` : 'All done')
  return { key: `h-${text}`, text }
})

function toggleTask(t: ProjectTask) {
  const next = taskState.value.map(x => (x.id === t.id ? { ...x, done: !x.done } : x))
  taskState.value = next
  emit('update:tasks', next)
}

function pickStatus(s: ProjectOption) {
  statusState.value = s.id
  emit('update:status', s.id)
  statusOpen.value = false
  nextTick(() => pillEl.value?.focus())
}

function togglePin(name: string) {
  pinned.value = pinned.value === name ? null : name
}

// Opening: hover under a mouse, toggles for taps, clicks with trigger click and the keyboard
const root = ref<HTMLElement>()
const headEl = ref<HTMLButtonElement>()
const pillEl = ref<HTMLButtonElement>()
let lastPointer = ''
function onEnter(e: PointerEvent) {
  if (e.pointerType === 'mouse' && props.trigger === 'hover') setOpen(true)
}
function onLeave(e: PointerEvent) {
  hoverTask.value = null
  hoverMember.value = null
  if (e.pointerType === 'mouse' && props.trigger === 'hover') setOpen(false)
}
function onHeadClick(e: MouseEvent) {
  // A mouse in hover mode already opened the card
  if (props.trigger === 'hover' && lastPointer === 'mouse' && e.detail > 0) return
  setOpen(!isOpen.value)
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (statusOpen.value) {
    statusOpen.value = false
    pillEl.value?.focus()
  }
  else if (isOpen.value) {
    setOpen(false)
    headEl.value?.focus()
  }
  else return
  e.preventDefault()
  e.stopPropagation()
}

function onDocDown(e: PointerEvent) {
  lastPointer = e.pointerType
  if (isOpen.value && root.value && !root.value.contains(e.target as Node)) setOpen(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocDown, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown, true))

const optionEls = ref<HTMLButtonElement[]>([])
function onOptionKey(e: KeyboardEvent, i: number) {
  const n = props.statuses.length
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!d) return
  e.preventDefault()
  optionEls.value[(i + d + n) % n]?.focus()
}
function toggleStatus() {
  statusOpen.value = !statusOpen.value
  if (statusOpen.value) {
    nextTick(() => optionEls.value[Math.max(0, props.statuses.findIndex(s => s.id === statusState.value))]?.focus())
  }
}
</script>

<template>
  <div
    ref="root"
    class="pjc @container w-full max-w-[320px] min-w-0"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @keydown="onKey"
  >
    <div class="pjc-card" :data-open="isOpen || undefined">
      <!-- Head -->
      <div class="relative flex h-16 items-center gap-2.5 p-3">
        <button
          ref="headEl"
          type="button"
          class="pjc-head absolute inset-0 rounded-[10px]"
          :aria-label="label"
          :aria-expanded="isOpen"
          :aria-controls="`${id}-body`"
          @click="onHeadClick"
        />

        <span class="pjc-ring pointer-events-none relative grid size-8 shrink-0 place-items-center" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="32" height="32" fill="none" class="absolute inset-0">
            <circle v-if="taskState.length === 1" :cx="16" :cy="16" :r="12.5" :data-done="taskState[0]!.done || undefined" :data-hover="hoverTask === taskState[0]!.id || undefined" :data-faded="(filter && taskState[0]!.assignee !== filter) || undefined" />
            <template v-else>
              <path
                v-for="(t, i) in taskState"
                :key="t.id"
                :d="arc(i, taskState.length)"
                :data-done="t.done || undefined"
                :data-hover="hoverTask === t.id || undefined"
                :data-faded="(filter && t.assignee !== filter) || undefined"
              />
            </template>
          </svg>
          <span :key="doneCount" class="pjc-num">{{ doneCount }}</span>
        </span>

        <span class="pointer-events-none flex min-w-0 flex-1 flex-col">
          <span class="pjc-title truncate" :title="title">{{ title }}</span>
          <span class="pjc-sub flex h-5 min-w-0 items-center gap-1.5">
            <button
              v-if="current"
              ref="pillEl"
              type="button"
              class="pjc-pill pointer-events-auto relative z-[1]"
              :data-tone="current.tone ?? 'gray'"
              :title="current.label"
              :aria-expanded="statusOpen"
              :aria-controls="`${id}-status`"
              :tabindex="isOpen ? 0 : -1"
              @click="isOpen ? toggleStatus() : setOpen(true)"
            >
              <UIcon v-if="current.icon" :name="current.icon" class="size-3 shrink-0" />
              <svg v-else viewBox="0 0 12 12" width="12" height="12" fill="none" class="shrink-0" aria-hidden="true">
                <template v-if="(current.tone ?? 'gray') === 'violet'"><circle cx="6" cy="6" r="4.25" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.2 2.25" /></template>
                <template v-else-if="current.tone === 'amber'"><circle cx="6" cy="6" r="4.25" stroke="currentColor" stroke-width="1.2" /><path d="M6 3.4a2.6 2.6 0 0 1 0 5.2V3.4Z" fill="currentColor" /></template>
                <template v-else-if="current.tone === 'blue'"><path d="M1.2 6S3 2.7 6 2.7 10.8 6 10.8 6 9 9.3 6 9.3 1.2 6 1.2 6Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" /><circle cx="6" cy="6" r="1.4" fill="currentColor" /></template>
                <template v-else-if="current.tone === 'green'"><circle cx="6" cy="6" r="4.25" stroke="currentColor" stroke-width="1.2" /><path d="m4.1 6.1 1.3 1.3 2.5-2.7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" /></template>
                <template v-else-if="current.tone === 'red'"><circle cx="6" cy="6" r="4.25" stroke="currentColor" stroke-width="1.2" /><path d="M6 3.7v2.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" /><circle cx="6" cy="8.1" r=".7" fill="currentColor" /></template>
                <template v-else><circle cx="6" cy="6" r="4.25" stroke="currentColor" stroke-width="1.2" /></template>
              </svg>
              <span class="truncate">{{ current.label }}</span>
            </button>
            <span v-if="due" class="truncate tabular-nums" :title="due"><span class="@max-[289px]:hidden">Due </span>{{ due }}</span>
          </span>
        </span>

        <span v-if="members.length" class="pjc-people relative z-[1] flex shrink-0">
          <button
            v-for="m in members"
            :key="m.name"
            type="button"
            class="pjc-person"
            :title="m.name"
            :aria-label="`Only ${m.name}'s subtasks`"
            :aria-pressed="pinned === m.name"
            :tabindex="isOpen ? 0 : -1"
            :data-hover="filter === m.name || undefined"
            :data-faded="(filter && filter !== m.name) || undefined"
            @pointerenter="hoverMember = m.name"
            @pointerleave="hoverMember = null"
            @focus="hoverMember = m.name"
            @blur="hoverMember = null"
            @click="isOpen ? togglePin(m.name) : setOpen(true)"
          >
            <span class="pjc-avatar size-5 text-[9px]" :style="avatarStyle(m.name)">
              <img v-if="m.avatar" :src="m.avatar" alt="" class="size-full rounded-full object-cover">
              <template v-else>{{ initials(m.name) }}</template>
            </span>
          </button>
        </span>
      </div>

      <!-- Body -->
      <div :id="`${id}-body`" class="pjc-fold" :inert="!isOpen || undefined">
        <div class="min-h-0">
          <div class="pjc-fold pjc-status-fold" :data-open="statusOpen || undefined" :inert="!statusOpen || undefined">
            <div class="min-h-0">
              <div :id="`${id}-status`" role="radiogroup" aria-label="Status" class="flex flex-wrap gap-1 px-3 pt-px pb-3">
                <button
                  v-for="(s, i) in statuses"
                  :key="s.id"
                  ref="optionEls"
                  type="button"
                  role="radio"
                  class="pjc-option"
                  :data-tone="s.tone ?? 'gray'"
                  :title="s.label"
                  :aria-checked="s.id === statusState"
                  :tabindex="s.id === statusState ? 0 : -1"
                  @click="pickStatus(s)"
                  @keydown="onOptionKey($event, i)"
                >
                  <UIcon v-if="s.icon" :name="s.icon" class="size-3" />
                  <span v-else class="pjc-dot" />
                  <span>{{ s.label }}</span>
                </button>
              </div>
            </div>
          </div>

          <ul class="pjc-list" :aria-label="`${title} subtasks`">
            <li v-for="t in taskState" :key="t.id">
              <button
                type="button"
                role="checkbox"
                class="pjc-row"
                :aria-checked="!!t.done"
                :data-done="t.done || undefined"
                :data-faded="(filter && t.assignee !== filter) || undefined"
                @pointerenter="hoverTask = t.id"
                @pointerleave="hoverTask = null"
                @focus="hoverTask = t.id"
                @blur="hoverTask = null"
                @click="toggleTask(t)"
              >
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" class="pjc-check shrink-0" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.3" class="pjc-check-ring" />
                  <circle cx="8" cy="8" r="7" class="pjc-check-fill" />
                  <path d="m5.2 8.2 1.9 1.9 3.7-4" pathLength="1" class="pjc-check-mark" />
                </svg>
                <span class="min-w-0 flex-1 truncate text-left" :title="t.label">{{ t.label }}</span>
                <span v-if="t.assignee" class="pjc-avatar pjc-row-avatar size-[18px] text-[8px]" :style="avatarStyle(t.assignee)" aria-hidden="true">
                  <img v-if="memberOf(t.assignee)?.avatar" :src="memberOf(t.assignee)!.avatar" alt="" class="size-full rounded-full object-cover">
                  <template v-else>{{ initials(t.assignee) }}</template>
                </span>
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div class="pjc-fold" :inert="!isOpen || undefined">
        <div class="min-h-0">
          <div class="pjc-tray flex h-11 items-center gap-2 pr-2 pl-3">
            <span class="pjc-hint min-w-0 flex-1 truncate" aria-live="polite">
              <span :key="line.key" class="pjc-hint-line">
                <slot v-if="line.key.startsWith('h-') && $slots.hint" name="hint" />
                <template v-else-if="line.name && line.text.startsWith(' ')"><b>{{ line.name }}</b>{{ line.text }}</template>
                <template v-else>{{ line.text }}<b v-if="line.name">{{ line.name }}</b></template>
              </span>
            </span>
            <button v-if="action" type="button" class="pjc-action" :title="action.label" @click="action.onClick()">
              <span>{{ action.label }}</span>
              <svg viewBox="0 0 12 12" width="12" height="12" fill="none" aria-hidden="true"><path d="M2.5 6h7M6.5 3l3 3-3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.pjc {
  --pjc-bg: #fff;
  --pjc-text: rgb(0 0 0 / 0.88);
  --pjc-strong: #000;
  --pjc-muted: rgb(0 0 0 / 0.45);
  --pjc-soft: rgb(0 0 0 / 0.61);
  --pjc-line: rgb(0 0 0 / 0.06);
  --pjc-rule: rgb(0 0 0 / 0.024);
  --pjc-fill: rgb(0 0 0 / 0.03);
  --pjc-chip: rgb(0 0 0 / 0.06);
  --pjc-accent: rgb(0 96 226 / 0.765);
  --pjc-track: rgb(0 0 0 / 0.08);
  --pjc-track-hover: rgb(0 0 0 / 0.2);
  --pjc-box: rgb(0 0 0 / 0.27);
  --pjc-box-hover: rgb(0 0 0 / 0.5);
  --pjc-btn: rgb(0 0 0 / 0.88);
  --pjc-btn-text: rgb(252 252 252);
  --pjc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --pjc-av-s: 61%;
  --pjc-av-l: 92%;
  --pjc-av-fs: 40%;
  --pjc-av-fl: 36%;
  --pjc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  font-size: 13px;
  line-height: 20px;
  color: var(--pjc-text);
}
:is(.dark, [data-theme='dark']) .pjc {
  --pjc-bg: rgb(28 28 30);
  --pjc-text: rgb(255 255 255 / 0.9);
  --pjc-strong: #fff;
  --pjc-muted: rgb(255 255 255 / 0.46);
  --pjc-soft: rgb(255 255 255 / 0.62);
  --pjc-line: rgb(255 255 255 / 0.08);
  --pjc-rule: rgb(255 255 255 / 0.022);
  --pjc-fill: rgb(255 255 255 / 0.04);
  --pjc-chip: rgb(255 255 255 / 0.08);
  --pjc-accent: rgb(79 176 254);
  --pjc-track: rgb(255 255 255 / 0.1);
  --pjc-track-hover: rgb(255 255 255 / 0.26);
  --pjc-box: rgb(255 255 255 / 0.3);
  --pjc-box-hover: rgb(255 255 255 / 0.55);
  --pjc-btn: rgb(255 255 255 / 0.9);
  --pjc-btn-text: rgb(28 28 30);
  --pjc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
  --pjc-av-s: 26%;
  --pjc-av-l: 26%;
  --pjc-av-fs: 60%;
  --pjc-av-fl: 82%;
}

.pjc-card { background: var(--pjc-bg); border-radius: 10px; box-shadow: var(--pjc-shadow); }
.pjc-head { cursor: pointer; outline: none; }
.pjc-head:focus-visible { box-shadow: inset 0 0 0 2px var(--pjc-accent); }
.pjc-title { font-weight: 500; color: var(--pjc-strong); }
.pjc-sub { font-size: 12px; line-height: 16px; color: var(--pjc-muted); }

/* Tones */
.pjc [data-tone='violet'] { --pjc-tone: rgb(166 81 240); --pjc-tone-bg: rgb(166 81 240 / 0.08); }
.pjc [data-tone='amber'] { --pjc-tone: rgb(143 108 0); --pjc-tone-bg: rgb(232 176 0 / 0.1); }
.pjc [data-tone='blue'] { --pjc-tone: rgb(0 96 226 / 0.9); --pjc-tone-bg: rgb(0 96 226 / 0.06); }
.pjc [data-tone='green'] { --pjc-tone: rgb(30 138 79); --pjc-tone-bg: rgb(95 200 138 / 0.08); }
.pjc [data-tone='red'] { --pjc-tone: rgb(214 45 45); --pjc-tone-bg: rgb(230 60 60 / 0.08); }
.pjc [data-tone='gray'] { --pjc-tone: rgb(0 0 0 / 0.55); --pjc-tone-bg: rgb(0 0 0 / 0.05); }
:is(.dark, [data-theme='dark']) .pjc [data-tone='violet'] { --pjc-tone: rgb(185 138 240); --pjc-tone-bg: rgb(185 138 240 / 0.18); }
:is(.dark, [data-theme='dark']) .pjc [data-tone='amber'] { --pjc-tone: rgb(230 194 77); --pjc-tone-bg: rgb(230 194 77 / 0.14); }
:is(.dark, [data-theme='dark']) .pjc [data-tone='blue'] { --pjc-tone: rgb(144 205 254); --pjc-tone-bg: rgb(77 141 255 / 0.14); }
:is(.dark, [data-theme='dark']) .pjc [data-tone='green'] { --pjc-tone: rgb(95 200 138); --pjc-tone-bg: rgb(125 207 159 / 0.14); }
:is(.dark, [data-theme='dark']) .pjc [data-tone='red'] { --pjc-tone: rgb(248 113 113); --pjc-tone-bg: rgb(248 113 113 / 0.14); }
:is(.dark, [data-theme='dark']) .pjc [data-tone='gray'] { --pjc-tone: rgb(255 255 255 / 0.6); --pjc-tone-bg: rgb(255 255 255 / 0.08); }

.pjc-pill {
  display: inline-flex; align-items: center; gap: 5px; height: 20px; min-width: 0; padding: 0 6px 0 5px;
  border-radius: 5px; font-weight: 500; color: var(--pjc-tone); background: var(--pjc-tone-bg);
  transition: box-shadow 0.16s; outline: none; cursor: pointer;
}
.pjc-pill[aria-expanded='true'] { box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--pjc-tone) 55%, transparent); }
.pjc-pill:focus-visible { box-shadow: 0 0 0 2px var(--pjc-accent); }

/* Ring */
.pjc-ring path, .pjc-ring circle {
  stroke: var(--pjc-track); stroke-width: 3px;
  transition: stroke 0.22s, stroke-width 0.24s var(--pjc-ease), opacity 0.22s;
}
.pjc-ring [data-done] { stroke: var(--pjc-accent); }
.pjc-ring [data-hover] { stroke-width: 4.25px; }
.pjc-ring [data-hover]:not([data-done]) { stroke: var(--pjc-track-hover); }
.pjc-ring [data-faded] { opacity: 0.3; }
.pjc-num {
  position: relative; font-size: 12px; line-height: 12px; font-weight: 500; color: var(--pjc-strong);
  font-variant-numeric: tabular-nums; animation: pjc-num 0.32s var(--pjc-ease) backwards;
}

/* People */
.pjc-person {
  border-radius: 50%; outline: none; cursor: pointer;
  transition: transform 0.24s var(--pjc-ease), opacity 0.22s;
}
.pjc-person + .pjc-person { margin-left: -5px; }
@container (max-width: 289px) { .pjc-person + .pjc-person { margin-left: -8px; } }
.pjc-person[data-hover] { transform: scale(1.1); position: relative; z-index: 1; }
.pjc-person[data-faded] { opacity: 0.4; }
.pjc-avatar {
  display: grid; place-items: center; flex-shrink: 0; border-radius: 50%; font-weight: 500; line-height: 1;
  color: hsl(var(--pjc-h) var(--pjc-av-fs) var(--pjc-av-fl));
  background: hsl(var(--pjc-h) var(--pjc-av-s) var(--pjc-av-l));
  box-shadow: 0 0 0 1.5px var(--pjc-bg);
  transition: box-shadow 0.2s;
}
.pjc-person[aria-pressed='true'] .pjc-avatar { box-shadow: 0 0 0 1.5px var(--pjc-bg), 0 0 0 2.5px var(--pjc-accent); }
.pjc-person:focus-visible .pjc-avatar { box-shadow: 0 0 0 1.5px var(--pjc-bg), 0 0 0 3px var(--pjc-accent); }

/* Folding parts */
.pjc-fold {
  display: grid; grid-template-rows: 0fr; opacity: 0;
  transition: grid-template-rows 0.52s var(--pjc-ease), opacity 0.26s;
}
.pjc-card[data-open] > .pjc-fold { grid-template-rows: 1fr; opacity: 1; transition: grid-template-rows 0.52s var(--pjc-ease), opacity 0.38s 0.12s; }
.pjc-card > .pjc-fold > div { overflow: hidden; }
.pjc-status-fold > div { overflow: hidden; }
.pjc-status-fold[data-open] { grid-template-rows: 1fr; opacity: 1; transition: grid-template-rows 0.52s var(--pjc-ease), opacity 0.38s 0.12s; }

.pjc-option {
  display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 2px 7px 2px 6px; border-radius: 6px;
  font-size: 12px; line-height: 16px; font-weight: 500; color: var(--pjc-soft);
  box-shadow: inset 0 0 0 0.5px var(--pjc-line); outline: none; cursor: pointer;
  transition: background-color 0.12s ease-out, color 0.12s ease-out;
}
.pjc-option:hover { background: var(--pjc-fill); color: var(--pjc-text); }
.pjc-option[aria-checked='true'] { background: var(--pjc-chip); color: var(--pjc-text); }
.pjc-option:focus-visible { box-shadow: inset 0 0 0 0.5px var(--pjc-line), 0 0 0 2px var(--pjc-accent); }
.pjc-option .iconify { color: var(--pjc-tone); }
.pjc-dot { width: 6px; height: 6px; border-radius: 1.5px; background: var(--pjc-tone); }

.pjc-list { position: relative; margin: 0 6px; padding: 6px; border-top: 1px solid transparent; list-style: none; }
.pjc-list::before { content: ''; position: absolute; top: -1px; left: 6px; right: 6px; height: 1px; background: var(--pjc-rule); }
:is(.dark, [data-theme='dark']) .pjc-list::before { left: -6px; right: -6px; background: linear-gradient(90deg, transparent, var(--pjc-rule) 15%, var(--pjc-rule) 96%, transparent); }
.pjc-row {
  display: flex; align-items: center; gap: 10px; width: calc(100% + 12px); height: 32px; margin: 0 -6px; padding: 0 6px;
  border-radius: 6px; outline: none; cursor: pointer;
  transition: background-color 0.09s ease-out, color 0.2s, opacity 0.22s;
}
.pjc-row[data-done] { color: var(--pjc-muted); }
.pjc-row:hover, .pjc-row:focus-visible { background: var(--pjc-fill); }
.pjc-row:focus-visible { box-shadow: inset 0 0 0 1.5px var(--pjc-accent); }
.pjc-row[data-faded] { opacity: 0.35; }
.pjc-check-ring { stroke: var(--pjc-box); stroke-width: 1.1px; transition: stroke 0.16s; }
.pjc-row:hover .pjc-check-ring, .pjc-row:focus-visible .pjc-check-ring { stroke: var(--pjc-box-hover); }
.pjc-check-fill { fill: var(--pjc-accent); transform: scale(0); transform-origin: 8px 8px; transition: transform 0.34s var(--pjc-ease); }
.pjc-check-mark { stroke: #fff; stroke-width: 1.5px; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset 0.28s var(--pjc-ease) 0.08s; }
.pjc-row[data-done] .pjc-check-fill { transform: scale(1); }
.pjc-row[data-done] .pjc-check-mark { stroke-dashoffset: 0; }
.pjc-row-avatar { opacity: 0; transform: translateX(4px); transition: opacity 0.2s, transform 0.24s var(--pjc-ease); }
.pjc-row:hover .pjc-row-avatar, .pjc-row:focus-visible .pjc-row-avatar { opacity: 1; transform: none; }

.pjc-tray { border-top: 1px solid var(--pjc-line); }
.pjc-hint { font-size: 12px; line-height: 16px; color: var(--pjc-muted); font-variant-numeric: tabular-nums; }
.pjc-hint b { font-weight: 400; color: var(--pjc-strong); }
.pjc-hint-line { display: inline-block; max-width: 100%; vertical-align: top; animation: pjc-in 0.28s var(--pjc-ease) backwards; }
.pjc-action {
  display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 7px 0 10px; border-radius: 6px; flex-shrink: 0;
  font-weight: 500; color: var(--pjc-btn-text); background: var(--pjc-btn); transition: opacity 0.16s; outline: none; cursor: pointer;
}
.pjc-action svg { transition: transform 0.22s var(--pjc-ease); }
.pjc-action:hover { opacity: 0.88; }
.pjc-action:hover svg { transform: translateX(2px); }
.pjc-action:focus-visible { box-shadow: 0 0 0 2px var(--pjc-bg), 0 0 0 4px var(--pjc-accent); }

@media (hover: none) {
  .pjc-row { height: 40px; }
  .pjc-option { height: 32px; padding-inline: 9px 10px; }
  .pjc-row-avatar { opacity: 1; transform: none; }
}

@keyframes pjc-num { from { transform: scale(0.6); opacity: 0; } }
@keyframes pjc-in { from { transform: translateY(5px); opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .pjc *, .pjc *::before { transition: none !important; animation: none !important; }
}
</style>
