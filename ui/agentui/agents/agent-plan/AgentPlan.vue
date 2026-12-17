<script lang="ts">
export type PlanStepStatus = 'pending' | 'active' | 'done' | 'failed'

export interface PlanStep {
  id: string
  title: string
  detail?: string
  /** Tool the step calls, shown as a mono chip – e.g. "stripe.query" */
  tool?: string
  status?: PlanStepStatus
  /** Duration in ms – measured from when the step turned active when left out */
  duration?: number
  error?: string
}

export type PlanStatus = 'draft' | 'running' | 'done'

const RAYS = Array.from({ length: 8 }, (_, i) => i)

function secs(ms: number) {
  return `${(Math.max(0, ms) / 1000).toFixed(1)}s`
}
// A running clock counts the second it is in
function ticking(ms: number) {
  return `${Math.max(1, Math.ceil(ms / 1000))}s`
}
function took(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onBeforeUpdate, onMounted, onUpdated, reactive, ref, useId, watch } from 'vue'

export interface AgentPlanProps {
  /** Controlled steps, for v-model:steps */
  steps?: PlanStep[]
  /** Initial steps when uncontrolled */
  defaultSteps?: PlanStep[]
  status?: PlanStatus
  /** The goal of the plan – heading and the list's label */
  title?: string
  /** Estimated run time shown in review, e.g. "~2 min" */
  estimate?: string
  /** "Run plan" pressed – gets the steps in their final order; also shows "Run again" once done */
  onRun?: (steps: PlanStep[]) => void
  /** Shows a Cancel button next to Run plan */
  onCancel?: () => void
  /** Shows "Retry from here" under failed steps */
  onRetry?: (stepId: string) => void
}

const props = withDefaults(defineProps<AgentPlanProps>(), {
  steps: undefined,
  defaultSteps: () => [],
  status: 'draft',
})
const emit = defineEmits<{ 'update:steps': [steps: PlanStep[]] }>()

const uid = useId()
const inner = ref<PlanStep[]>(props.defaultSteps.map(s => ({ ...s })))
const list = computed<PlanStep[]>(() => {
  const seen = new Set<string>()
  return (props.steps ?? inner.value).filter(s => s && !seen.has(s.id) && seen.add(s.id))
})
const draft = computed(() => props.status === 'draft')

function commit(next: PlanStep[]) {
  if (props.steps === undefined) inner.value = next
  emit('update:steps', next)
}

// Live region
const said = ref('')
function say(text: string) {
  said.value = ''
  void nextTick(() => (said.value = text))
}

/* ---------- Timing ---------- */
const now = ref(0)
const activeSince = reactive<Record<string, number>>({})
const measured = reactive<Record<string, number>>({})
const runStart = ref<number | null>(null)
const runEnd = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined

function track() {
  const t = Date.now()
  for (const s of list.value) {
    if (s.status === 'active' && activeSince[s.id] == null) activeSince[s.id] = t
    if (s.status !== 'active' && activeSince[s.id] != null) {
      if (s.status === 'done' || s.status === 'failed') measured[s.id] = t - activeSince[s.id]!
      delete activeSince[s.id]
    }
    if (s.status === 'pending' || !s.status) delete measured[s.id]
  }
}
function timeOf(s: PlanStep) {
  if (s.duration != null) return s.duration
  if (s.status === 'active') return activeSince[s.id] != null ? now.value - activeSince[s.id]! : 0
  return measured[s.id]
}

onMounted(() => {
  watch(() => list.value.map(s => `${s.id}:${s.status}`).join('|'), track, { immediate: true })
  watch(() => props.status, (status, prev) => {
    const t = Date.now()
    if (status === 'running' && prev !== 'running') {
      runStart.value = t
      runEnd.value = null
    }
    if (status === 'done') runEnd.value = t
    if (status === 'draft') runStart.value = runEnd.value = null
  }, { immediate: true })
  now.value = Date.now()
  tick = setInterval(() => (now.value = Date.now()), 100)
})
onBeforeUnmount(() => clearInterval(tick))

const doneCount = computed(() => list.value.filter(s => s.status === 'done').length)
const failedIndex = computed(() => list.value.findIndex(s => s.status === 'failed'))
const activeIndex = computed(() => list.value.findIndex(s => s.status === 'active'))
const stopped = computed(() => props.status === 'running' && failedIndex.value >= 0 && activeIndex.value < 0)
const elapsed = computed(() => {
  if (runStart.value == null) return 0
  return (runEnd.value ?? now.value) - runStart.value
})
const doneIn = computed(() => {
  if (runStart.value != null && runEnd.value != null) return runEnd.value - runStart.value
  return list.value.reduce((sum, s) => sum + (timeOf(s) ?? 0), 0)
})
const runningLabel = computed(() => {
  const n = list.value.length
  const at = activeIndex.value >= 0 ? activeIndex.value + 1 : Math.min(doneCount.value + 1, n)
  return `${at} of ${n}`
})

// Finished or failed steps are announced
watch(() => list.value.map(s => s.status).join('|'), () => {
  if (props.status === 'draft') return
  const failed = list.value[failedIndex.value]
  if (failed) say(`Step ${failedIndex.value + 1} failed: ${failed.title}`)
  else if (activeIndex.value >= 0) say(`Running step ${activeIndex.value + 1} of ${list.value.length}: ${list.value[activeIndex.value]!.title}`)
})
watch(() => props.status, (s) => {
  if (s === 'done') say('Plan finished')
})

/* ---------- Editing ---------- */
const items = ref<Record<string, HTMLElement>>({})
function setItem(id: string, el: unknown) {
  if (el) items.value[id] = el as HTMLElement
  else delete items.value[id]
}

const editing = ref<string | null>(null)
const editText = ref('')
const editInput = ref<HTMLInputElement[]>()

function startRename(id: string) {
  if (!draft.value) return
  const step = list.value.find(s => s.id === id)
  if (!step) return
  editing.value = id
  editText.value = step.title
  void nextTick(() => {
    const el = editInput.value?.[0]
    el?.focus()
    el?.select()
  })
}
function saveRename() {
  const id = editing.value
  if (!id) return
  const text = editText.value.trim()
  editing.value = null
  const step = list.value.find(s => s.id === id)
  if (step && text && text !== step.title) {
    commit(list.value.map(s => (s.id === id ? { ...s, title: text } : s)))
    say(`Renamed to '${text}'`)
  }
  void nextTick(() => items.value[id]?.focus())
}
function cancelRename() {
  const id = editing.value
  editing.value = null
  if (id) void nextTick(() => items.value[id]?.focus())
}

const leaving = ref<Set<string>>(new Set())
function remove(id: string) {
  if (!draft.value || leaving.value.has(id)) return
  const index = list.value.findIndex(s => s.id === id)
  const step = list.value[index]
  if (!step) return
  const next = list.value[index + 1] ?? list.value[index - 1]
  leaving.value = new Set([...leaving.value, id])
  const finish = () => {
    leaving.value = new Set([...leaving.value].filter(x => x !== id))
    commit(list.value.filter(s => s.id !== id))
    say(`Removed '${step.title}'`)
    void nextTick(() => (next ? items.value[next.id]?.focus() : addInput.value?.focus()))
  }
  if (reduced()) finish()
  else setTimeout(finish, 240)
}

function move(id: string, to: number) {
  const from = list.value.findIndex(s => s.id === id)
  if (from < 0 || to < 0 || to >= list.value.length || to === from) return
  const next = list.value.slice()
  const [step] = next.splice(from, 1)
  next.splice(to, 0, step!)
  commit(next)
  return step
}

const addText = ref('')
const addInput = ref<HTMLInputElement>()
const fresh = ref<Set<string>>(new Set())
let added = 0
function add() {
  const text = addText.value.trim()
  if (!text) return
  const id = `${uid}-new-${++added}`
  fresh.value = new Set([...fresh.value, id])
  commit([...list.value, { id, title: text, status: 'pending' }])
  addText.value = ''
  say(`Added '${text}' as step ${list.value.length}`)
}

function onKey(e: KeyboardEvent, id: string, index: number) {
  if (!draft.value || editing.value) return
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    const to = index + (e.key === 'ArrowUp' ? -1 : 1)
    if (e.altKey) {
      const step = move(id, to)
      if (step) {
        say(`Moved '${step.title}' to position ${to + 1} of ${list.value.length}`)
        void nextTick(() => items.value[id]?.focus())
      }
    }
    else {
      const target = list.value[to]
      if (target) items.value[target.id]?.focus()
    }
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    startRename(id)
  }
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    remove(id)
  }
}

/* ---------- Drag & FLIP ---------- */
const drag = reactive({ id: null as string | null, offset: 0, pointerY: 0, startIndex: 0 })
let grab = 0

function reduced() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function onGripDown(e: PointerEvent, id: string, index: number) {
  if (!draft.value || e.button !== 0) return
  const el = items.value[id]
  if (!el) return
  e.preventDefault()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  grab = e.clientY - el.getBoundingClientRect().top
  drag.id = id
  drag.startIndex = index
  drag.pointerY = e.clientY
  drag.offset = 0
}
function onGripMove(e: PointerEvent) {
  if (!drag.id) return
  drag.pointerY = e.clientY
  const el = items.value[drag.id]
  if (!el) return
  // Where the step's top would be without the drag
  const natural = el.getBoundingClientRect().top - drag.offset
  const index = list.value.findIndex(s => s.id === drag.id)
  const centre = e.clientY - grab + el.offsetHeight / 2
  let to = index
  for (let i = 0; i < list.value.length; i++) {
    if (i === index) continue
    const other = items.value[list.value[i]!.id]
    if (!other) continue
    const r = other.getBoundingClientRect()
    const mid = r.top + r.height / 2
    if (i < index && centre < mid) {
      to = Math.min(to, i)
    }
    if (i > index && centre > mid) to = Math.max(to, i)
  }
  if (to !== index) move(drag.id, to)
  else drag.offset = e.clientY - grab - natural
}
function onGripUp() {
  if (!drag.id) return
  const index = list.value.findIndex(s => s.id === drag.id)
  // The FLIP in onUpdated glides the dropped step home from where it was let go
  drag.id = null
  drag.offset = 0
  if (index !== drag.startIndex) say(`Moved '${list.value[index]?.title}' to position ${index + 1} of ${list.value.length}`)
}

let before: Record<string, number> = {}
onBeforeUpdate(() => {
  before = {}
  for (const [id, el] of Object.entries(items.value)) before[id] = el.getBoundingClientRect().top - (id === drag.id ? drag.offset : 0)
})
onUpdated(() => {
  const motion = !reduced()
  for (const [id, el] of Object.entries(items.value)) {
    const was = before[id]
    if (was == null) continue
    if (id === drag.id) {
      const natural = el.getBoundingClientRect().top - drag.offset
      drag.offset = drag.pointerY - grab - natural
      continue
    }
    const delta = was - el.getBoundingClientRect().top
    if (!delta || !motion) continue
    el.style.transition = 'none'
    el.style.transform = `translateY(${delta}px)`
    void el.offsetHeight
    el.style.transition = ''
    el.style.transform = ''
  }
  before = {}
})

function run() {
  props.onRun?.(list.value.map(s => ({ ...s })))
}
</script>

<template>
  <section
    class="apl relative w-full max-w-[440px] rounded-[10px] text-[13px] leading-5"
    :data-status="status"
    :aria-label="title ?? 'Plan'"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ said }}</span>
    <span :id="`${uid}-hint`" class="sr-only">Enter to rename, Delete to remove, Alt and arrow keys to move</span>

    <header class="apl-gut grid gap-1 px-4 pt-4 pb-2.5">
      <div class="apl-muted flex items-center gap-2.5 text-xs leading-4">
        <span class="inline-flex items-center gap-1.5 tabular-nums">
          <span class="apl-ico grid size-4 shrink-0 place-items-center" aria-hidden="true"><UIcon name="i-lucide-list" class="size-3.5" /></span>
          Plan · {{ list.length }} {{ list.length === 1 ? 'step' : 'steps' }}
        </span>
        <span v-if="estimate && draft" class="ml-auto inline-flex items-center gap-1.5 tabular-nums">
          <span class="apl-ico grid size-4 shrink-0 place-items-center" aria-hidden="true"><UIcon name="i-lucide-clock" class="size-3.5" /></span>
          <span class="sr-only">Estimated time</span>{{ estimate }}
        </span>
      </div>
      <h3 v-if="title" class="apl-hi m-0 text-[15px] leading-6 font-medium" dir="auto">
        {{ title }}
      </h3>
    </header>

    <ol class="apl-list m-0 list-none px-1.5 pt-0 pb-1.5" :aria-label="title ?? 'Plan'">
      <li
        v-for="(step, index) in list"
        :key="step.id"
        :ref="el => setItem(step.id, el)"
        class="apl-step group relative grid grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-x-2.5 rounded-md py-2 pr-2.5 outline-none"
        :class="[
          draft ? 'pl-[30px]' : 'pl-2.5',
          leaving.has(step.id) && 'apl-leaving',
          fresh.has(step.id) && 'apl-in',
          drag.id === step.id && 'apl-dragging z-10',
        ]"
        :style="drag.id === step.id ? { transform: `translateY(${drag.offset}px)`, transition: 'none' } : undefined"
        :tabindex="draft ? 0 : undefined"
        :aria-describedby="draft ? `${uid}-hint` : undefined"
        :aria-current="step.status === 'active' ? 'step' : undefined"
        :data-state="step.status ?? 'pending'"
        @keydown.self="onKey($event, step.id, index)"
        @dblclick="startRename(step.id)"
      >
        <!-- Drag grip, pointer-only -->
        <span
          v-if="draft"
          class="apl-grip apl-dim absolute top-2 left-1.5 grid h-5 w-[18px] cursor-grab touch-none place-items-center rounded-[5px] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 active:cursor-grabbing"
          aria-hidden="true"
          @pointerdown="onGripDown($event, step.id, index)"
          @pointermove="onGripMove"
          @pointerup="onGripUp"
          @pointercancel="onGripUp"
        >
          <UIcon name="i-hugeicons-drag-drop-vertical" class="size-4" />
        </span>

        <!-- Rail to the next step -->
        <span
          v-if="index < list.length - 1"
          class="apl-rail absolute top-[31px] -bottom-[5px] w-px"
          :class="draft ? 'left-[39.5px] opacity-0' : 'left-[19.5px]'"
          :data-on="step.status === 'done' || undefined"
          aria-hidden="true"
        />

        <span class="apl-marker relative grid size-5 place-items-center rounded-full" :data-state="step.status ?? 'pending'" aria-hidden="true">
          <svg v-if="step.status === 'active'" class="apl-spin apl-pop size-3.5" viewBox="0 0 16 16">
            <line
              v-for="i in RAYS"
              :key="i"
              x1="8"
              y1="1.75"
              x2="8"
              y2="4.75"
              :transform="`rotate(${i * 45} 8 8)`"
              :style="{ animationDelay: `${(i - 8) * 100}ms` }"
            />
          </svg>
          <svg v-else-if="step.status === 'done'" class="apl-pop apl-check size-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4.2 8.4 6.8 11l5-5.6" pathLength="1" />
          </svg>
          <svg v-else-if="step.status === 'failed'" class="apl-pop size-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
            <path d="M8 4.2v4.4M8 11.6h.01" />
          </svg>
          <span v-else class="text-[11px] leading-[11px] font-medium tabular-nums">{{ index + 1 }}</span>
        </span>

        <div class="grid min-w-0 gap-0.5">
          <input
            v-if="editing === step.id"
            ref="editInput"
            v-model="editText"
            class="apl-edit apl-hi -mx-1.5 -my-0.5 min-w-0 rounded-md px-1.5 py-0.5 text-[13px] leading-5 outline-none"
            :aria-label="`Rename step ${index + 1}`"
            @keydown.enter.prevent="saveRename"
            @keydown.esc.prevent="cancelRename"
            @blur="saveRename"
          >
          <span
            v-else
            class="apl-title min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]"
            :class="step.status === 'pending' && !draft ? 'apl-mid' : 'apl-fg'"
            dir="auto"
          >{{ step.title }}</span>

          <span v-if="step.detail || step.tool" class="apl-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-4">
            <span v-if="step.detail" dir="auto">{{ step.detail }}</span>
            <code v-if="step.tool" class="apl-code overflow-hidden rounded-[5px] px-[5px] text-[11px] leading-4 whitespace-nowrap">{{ step.tool }}</code>
          </span>

          <span v-if="step.status === 'failed'" class="apl-fade-err mt-1 grid justify-items-start gap-2">
            <span class="apl-err text-xs leading-4" dir="auto">{{ step.error ?? 'This step failed.' }}</span>
            <button v-if="onRetry" type="button" class="apl-btn" @click="onRetry(step.id)">
              <span class="apl-ico grid size-4 place-items-center" aria-hidden="true"><UIcon name="i-lucide-rotate-cw" class="size-[13px]" /></span>
              Retry from here
            </button>
          </span>
        </div>

        <span class="flex h-5 items-center">
          <button
            v-if="draft && editing !== step.id"
            type="button"
            class="apl-remove apl-ico -my-1 -mr-1.5 grid size-7 cursor-pointer place-items-center rounded-md opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            :aria-label="`Remove '${step.title}'`"
            @click="remove(step.id)"
          >
            <UIcon name="i-lucide-x" class="size-3.5" />
          </button>
          <span
            v-else-if="!draft && timeOf(step) != null && step.status !== 'failed'"
            class="apl-time text-xs leading-5 tabular-nums"
            :class="step.status === 'active' ? 'apl-fg' : 'apl-muted'"
          >
            <span class="sr-only">{{ step.status === 'active' ? 'running for' : 'took' }} </span>{{ secs(timeOf(step)!) }}
          </span>
          <span v-if="!draft" class="sr-only">{{ step.status === 'done' ? 'done' : step.status === 'failed' ? 'failed' : step.status === 'active' ? 'running' : 'pending' }}</span>
        </span>
      </li>
    </ol>

    <!-- Add step folds away once the plan runs -->
    <div class="apl-add grid" :class="draft ? 'grid-rows-[36px] opacity-100' : 'grid-rows-[0px] opacity-0'" :inert="!draft || undefined">
      <div class="min-h-0 overflow-hidden">
        <label class="apl-gut mx-1.5 -mt-1 mb-2 grid cursor-text grid-cols-[20px_minmax(0,1fr)] items-center gap-x-2.5 rounded-md py-1.5 pr-2.5" :class="draft ? 'pl-[30px]' : 'pl-2.5'">
          <span class="apl-ico grid size-5 place-items-center" aria-hidden="true"><UIcon name="i-lucide-plus" class="size-3" /></span>
          <input
            ref="addInput"
            v-model="addText"
            class="apl-input apl-fg min-w-0 bg-transparent text-[13px] leading-5 outline-none"
            placeholder="Add step"
            aria-label="Add step"
            @keydown.enter.prevent="add"
          >
        </label>
      </div>
    </div>

    <footer class="apl-foot flex h-12 items-center gap-3 pr-2.5 pl-4">
      <template v-if="draft">
        <span key="hint" class="apl-hint apl-swap apl-muted min-w-0 truncate text-xs leading-4">Drag to reorder · double-click to rename</span>
        <span key="acts" class="apl-swap ml-auto flex shrink-0 items-center gap-2">
          <button v-if="onCancel" type="button" class="apl-btn" @click="onCancel()">Cancel</button>
          <button type="button" class="apl-btn apl-btn-solid" :disabled="!list.length" @click="run">
            Run plan
            <svg class="size-4" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.8v8.4L12 8z" fill="currentColor" /></svg>
          </button>
        </span>
      </template>
      <template v-else-if="status === 'done'">
        <span key="done" class="apl-swap flex min-w-0 items-center gap-2">
          <svg class="apl-acc size-4 shrink-0" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="7" fill="currentColor" />
            <path d="M5.2 8.2 7.1 10l3.7-4" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span class="apl-fg truncate font-medium tabular-nums">Done in {{ took(doneIn) }}</span>
        </span>
        <span key="again" class="apl-swap ml-auto shrink-0">
          <button v-if="onRun" type="button" class="apl-btn" @click="run">
            <span class="apl-ico grid size-4 place-items-center" aria-hidden="true"><UIcon name="i-lucide-rotate-cw" class="size-[13px]" /></span>
            Run again
          </button>
        </span>
      </template>
      <span v-else-if="stopped" key="stopped" class="apl-swap flex min-w-0 items-center gap-2">
        <svg class="apl-err size-4 shrink-0" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" class="apl-err-fill" />
          <path d="M8 4.8v3.8M8 11.2h.01" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <span class="apl-err truncate">Stopped · step {{ failedIndex + 1 }} failed</span>
      </span>
      <template v-else>
        <span key="running" class="apl-swap flex min-w-0 items-center gap-2">
          <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
            <svg class="apl-spin size-3.5" viewBox="0 0 16 16">
              <line
                v-for="i in RAYS"
                :key="i"
                x1="8"
                y1="1.75"
                x2="8"
                y2="4.75"
                :transform="`rotate(${i * 45} 8 8)`"
                :style="{ animationDelay: `${(i - 8) * 100}ms` }"
              />
            </svg>
          </span>
          <span class="apl-shine apl-muted truncate tabular-nums" :data-text="`Running · ${runningLabel}`">Running · {{ runningLabel }}</span>
        </span>
        <span key="elapsed" class="apl-swap apl-dim ml-auto shrink-0 text-xs leading-4 tabular-nums">{{ ticking(elapsed) }}</span>
      </template>
    </footer>
  </section>
</template>

<style>
.apl {
  --apl-ink: var(--ui-text-highlighted);
  --apl-card: var(--ui-bg);
  --apl-fg: color-mix(in srgb, var(--apl-ink) 88%, transparent);
  --apl-mid: color-mix(in srgb, var(--apl-ink) 61%, transparent);
  --apl-muted: color-mix(in srgb, var(--apl-ink) 45%, transparent);
  --apl-icon: color-mix(in srgb, var(--apl-ink) 44.7%, transparent);
  --apl-dim: color-mix(in srgb, var(--apl-ink) 27%, transparent);
  --apl-code: color-mix(in srgb, var(--apl-ink) 4.3%, transparent);
  --apl-rail: color-mix(in srgb, var(--apl-ink) 8%, transparent);
  --apl-line: color-mix(in srgb, var(--apl-ink) 6%, transparent);
  --apl-accent: rgb(0 96 226 / 0.765);
  --apl-error: #f04438;
  --apl-error-bg: rgb(240 68 56 / 0.08);
  --apl-lift: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --apl-ring: inset 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 1px -1px rgb(0 0 0 / 0.1);
  --apl-solid-fg: #fcfcfc;
  background: var(--apl-card);
  color: var(--apl-fg);
  box-shadow: var(--apl-lift);
}
.dark .apl {
  --apl-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --apl-fg: color-mix(in srgb, var(--apl-ink) 90%, transparent);
  --apl-mid: color-mix(in srgb, var(--apl-ink) 62%, transparent);
  --apl-muted: color-mix(in srgb, var(--apl-ink) 46%, transparent);
  --apl-icon: color-mix(in srgb, var(--apl-ink) 50%, transparent);
  --apl-dim: color-mix(in srgb, var(--apl-ink) 30%, transparent);
  --apl-code: color-mix(in srgb, var(--apl-ink) 7%, transparent);
  --apl-rail: color-mix(in srgb, var(--apl-ink) 10%, transparent);
  --apl-line: color-mix(in srgb, var(--apl-ink) 8%, transparent);
  --apl-accent: #4fb0fe;
  --apl-error: #ff6b5f;
  --apl-error-bg: rgb(255 107 95 / 0.14);
  --apl-lift: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --apl-ring: inset 0 0 0 0.5px rgb(255 255 255 / 0.14);
  --apl-solid-fg: var(--apl-card);
}
.apl-fg { color: var(--apl-fg); }
.apl-hi { color: var(--apl-ink); }
.apl-mid { color: var(--apl-mid); }
.apl-muted { color: var(--apl-muted); }
.apl-dim { color: var(--apl-dim); }
.apl-ico { color: var(--apl-icon); }
.apl-acc { color: var(--apl-accent); }
.apl-err { color: var(--apl-error); }
.apl-err-fill { fill: var(--apl-error-bg); }
.apl-code {
  background: var(--apl-code);
  color: var(--apl-mid);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.apl-foot { border-top: 1px solid var(--apl-line); }
.apl-input::placeholder { color: var(--apl-dim); }
.apl-edit {
  background: var(--apl-card);
  box-shadow: 0 0 0 1px var(--apl-rail);
}
.apl-edit:focus { box-shadow: 0 0 0 1px var(--apl-accent); }

.apl-step {
  transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), padding 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms, background-color 140ms, box-shadow 200ms;
}
.apl-step:focus-visible {
  outline: 2px solid var(--apl-accent);
  outline-offset: -2px;
}
.apl-leaving {
  opacity: 0;
  transform: translateY(-3px);
}
.apl-dragging {
  background: var(--apl-card);
  box-shadow: 0 6px 20px -6px rgb(0 0 0 / 0.18), 0 0 0 0.5px var(--apl-rail);
}
.apl-grip, .apl-remove {
  transition: opacity 140ms, color 140ms, background-color 140ms;
}
.apl-remove:hover {
  color: var(--apl-fg);
  background: var(--apl-code);
}
.apl-remove:focus-visible {
  outline: 2px solid var(--apl-accent);
}

.apl-marker {
  background: var(--apl-card);
  color: var(--apl-muted);
  transition: background-color 320ms, color 320ms, box-shadow 320ms;
}
.apl-marker[data-state='pending'] { box-shadow: var(--apl-ring); }
.apl-marker[data-state='active'] { color: var(--apl-accent); }
.apl-marker[data-state='done'] { background: var(--apl-accent); color: #fff; }
.apl-marker[data-state='failed'] { background: var(--apl-error-bg); color: var(--apl-error); }

.apl-rail {
  background: var(--apl-rail);
  transition: opacity 300ms 240ms, left 420ms cubic-bezier(0.22, 1, 0.36, 1);
}
.apl-rail.opacity-0 { transition-delay: 0s; }
.apl-rail::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--apl-accent);
  transform: scaleY(0);
  transform-origin: top;
  transition: transform 560ms cubic-bezier(0.22, 1, 0.36, 1);
}
.apl-rail[data-on]::after { transform: scaleY(1); }

.apl-spin { color: var(--apl-accent); }
.apl-spin line {
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  opacity: 0.18;
  animation: apl-ray 800ms linear infinite;
}
.apl-pop { animation: apl-pop 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.apl-check path {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: apl-draw 420ms cubic-bezier(0.22, 1, 0.36, 1) 80ms forwards;
}
.apl-time { animation: apl-fade 300ms ease backwards; }
.apl-fade-err { animation: apl-fade 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.apl-swap { animation: apl-fade 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.apl-in { animation: apl-fade 380ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }

.apl-add { transition: grid-template-rows 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms; }

.apl-btn {
  display: inline-flex;
  height: 28px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--apl-card);
  box-shadow: var(--apl-lift);
  color: var(--apl-ink);
  font-size: 13px;
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms, opacity 140ms, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.apl-btn:has(> .apl-ico:first-child) { padding-left: 8px; }
.apl-btn:hover { background: color-mix(in srgb, var(--apl-card), var(--apl-ink) 4%); }
.apl-btn:active { transform: scale(0.97); }
.apl-btn:focus-visible { outline: 2px solid var(--apl-accent); outline-offset: 2px; }
.apl-btn:disabled { opacity: 0.5; cursor: default; transform: none; }
.apl-btn-solid {
  padding-right: 8px;
  background: var(--apl-fg);
  box-shadow: none;
  color: var(--apl-solid-fg);
}
.apl-btn-solid:hover { background: var(--apl-ink); }

.apl-shine { position: relative; display: inline-block; }
.apl-shine::after {
  content: attr(data-text);
  content: attr(data-text) / "";
  position: absolute;
  inset: 0;
  color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--apl-ink) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat;
  background-clip: text;
  animation: apl-sweep 1.6s linear infinite;
  pointer-events: none;
}

@media (hover: none) {
  .apl-grip, .apl-remove { opacity: 1; }
}
@media (max-width: 400px) {
  .apl-hint { display: none; }
}
@keyframes apl-fade {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: none; }
}
@keyframes apl-sweep {
  from { background-position: 100% 0; }
  to { background-position: 0% 0; }
}
@keyframes apl-ray {
  0% { opacity: 1; }
  100% { opacity: 0.18; }
}
@keyframes apl-pop {
  from { transform: scale(0.5); opacity: 0; }
  to { transform: none; opacity: 1; }
}
@keyframes apl-draw {
  to { stroke-dashoffset: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .apl-step, .apl-rail, .apl-rail::after, .apl-add { transition: none !important; }
  .apl-in, .apl-swap, .apl-pop, .apl-time, .apl-fade-err, .apl-shine::after { animation: none; }
  .apl-check path { animation: none; stroke-dashoffset: 0; }
  .apl-spin line { animation: none; opacity: 0.6; }
}
</style>
