<script lang="ts">
let seq = 0
const newId = (base: string) => `${base}-${Date.now().toString(36)}-${++seq}`
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import FlowSteps from './FlowSteps.vue'
import {
  DEFAULT_TEMPLATES,
  DEFAULT_TRIGGERS,
  FLOW,
  flatten,
  ICONS,
  insertStep,
  moveStep,
  removeStep,
  type FlowStatus,
  type FlowStep,
  type FlowTemplate,
} from './flow'

export interface FlowBuilderProps {
  /** The workflow's name, in the header */
  name?: string
  /** The flow, controlled – the first step is the trigger */
  steps?: FlowStep[]
  defaultSteps?: FlowStep[]
  /** What the + menu offers */
  templates?: FlowTemplate[]
  /** What Add a trigger offers while the flow is empty */
  triggers?: FlowTemplate[]
  /** The test run, by step id; a path id set to skipped fades the whole path */
  status?: Record<string, FlowStatus>
  selected?: string | null
  defaultSelected?: string | null
  /** Run test – needs at least two steps */
  onRun?: () => void
  /** Stop, while it runs */
  onStop?: () => void
  /** Height of the canvas in px */
  height?: number
}

const props = withDefaults(defineProps<FlowBuilderProps>(), {
  name: 'Untitled workflow',
  steps: undefined,
  defaultSteps: () => [],
  templates: () => DEFAULT_TEMPLATES,
  triggers: () => DEFAULT_TRIGGERS,
  status: () => ({}),
  selected: undefined,
  defaultSelected: null,
  height: 420,
})

const emit = defineEmits<{
  'update:steps': [steps: FlowStep[]]
  'update:selected': [id: string | null]
}>()

const uid = useId()
const root = ref<HTMLElement>()
const canvas = ref<HTMLElement>()

/* ---------- Steps, selection, undo ---------- */

const localSteps = ref<FlowStep[]>(props.defaultSteps)
const steps = computed(() => props.steps ?? localSteps.value)
const history = ref<FlowStep[][]>([])

function commit(next: FlowStep[], note?: string) {
  history.value = [...history.value.slice(-49), steps.value]
  localSteps.value = next
  emit('update:steps', next)
  if (note) announce(note)
}

function undo() {
  const prev = history.value.at(-1)
  if (!prev) return
  history.value = history.value.slice(0, -1)
  localSteps.value = prev
  emit('update:steps', prev)
  announce('Undone')
}

const localSelected = ref<string | null>(props.defaultSelected)
const selected = computed(() => props.selected !== undefined ? props.selected : localSelected.value)
function select(id: string | null) {
  localSelected.value = id
  emit('update:selected', id)
}

const flat = computed(() => flatten(steps.value))
const stepCount = computed(() => flat.value.length)

/* ---------- Run ---------- */

const status = computed(() => props.status)
const runningStep = computed(() => flat.value.find(f => props.status[f.step.id] === 'running')?.step)
const running = computed(() => !!runningStep.value)

// Each step's time, measured from when the status you feed changes
const times = ref<Record<string, { start: number, end?: number }>>({})
const now = ref(0)
useTicker(root, () => (now.value = performance.now()), { fps: 10, active: running })
watch(() => ({ ...props.status }), (next, prev) => {
  const t = performance.now()
  const map = { ...times.value }
  for (const id of new Set([...Object.keys(next), ...Object.keys(prev ?? {})])) {
    const was = prev?.[id]
    const is = next[id]
    if (is === 'running' && was !== 'running') map[id] = { start: t }
    else if (was === 'running' && is !== 'running' && map[id]) map[id] = { ...map[id]!, end: t }
    else if (!is || is === 'idle' || is === 'skipped') delete map[id]
  }
  times.value = map
  now.value = t
})

function elapsed(id: string) {
  const t = times.value[id]
  if (!t) return null
  return (t.end ?? now.value) - t.start
}

const summary = computed(() => {
  if (runningStep.value) return { tone: 'running', pill: 'Running', text: runningStep.value.title }
  const failed = flat.value.find(f => props.status[f.step.id] === 'failed')
  if (failed) return { tone: 'failed', pill: 'Failed', text: failed.step.title }
  const done = flat.value.filter(f => props.status[f.step.id] === 'done').length
  if (done) return { tone: 'done', pill: 'Passed', text: `${done} ${done === 1 ? 'step' : 'steps'} ran` }
  return null
})

/* ---------- Live region ---------- */

const live = ref('')
function announce(text: string) {
  live.value = ''
  nextTick(() => { live.value = text })
}
watch(() => summary.value?.tone, (tone) => {
  if (tone === 'done') announce(`Test passed – ${summary.value!.text}`)
  if (tone === 'failed') announce(`Test failed at ${summary.value!.text}`)
})

/* ---------- Menu ---------- */

const menu = ref<{ path: string | null, index: number, top: number, left: number, above: boolean, items: FlowTemplate[], anchor: HTMLElement } | null>(null)
const menuEl = ref<HTMLElement>()
const menuFor = computed(() => menu.value && `${menu.value.path}:${menu.value.index}`)
const MENU_W = 220

function openMenu(anchor: HTMLElement, path: string | null, index: number, items = props.templates) {
  if (menu.value?.anchor === anchor) return closeMenu()
  const r = root.value!.getBoundingClientRect()
  const a = anchor.getBoundingClientRect()
  const estimate = items.length * 32 + 12
  const below = a.bottom - r.top + 6
  const above = below + estimate > r.height && a.top - r.top - 6 - estimate > 0
  menu.value = {
    path,
    index,
    items,
    anchor,
    above,
    top: above ? a.top - r.top - 6 : below,
    left: Math.min(Math.max(8, a.left - r.left + a.width / 2 - MENU_W / 2), r.width - MENU_W - 8),
  }
  nextTick(() => menuEl.value?.querySelector<HTMLElement>('[role=menuitem]')?.focus())
}

function closeMenu(refocus = false) {
  const anchor = menu.value?.anchor
  menu.value = null
  if (refocus) anchor?.focus()
}

function choose(t: FlowTemplate) {
  const m = menu.value
  if (!m) return
  const base = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'step'
  const step: FlowStep = {
    id: newId(base),
    kind: t.kind,
    title: t.title,
    detail: t.detail,
    icon: t.icon,
    paths: t.kind === 'branch' ? (t.paths ?? ['Yes', 'No']).map(label => ({ id: newId(label.toLowerCase()), label, steps: [] })) : undefined,
  }
  closeMenu()
  commit(insertStep(steps.value, m.path, m.index, step), `Added ${t.title}`)
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-step-id="${step.id}"]`)?.focus())
}

function onMenuKey(e: KeyboardEvent) {
  const items = [...(menuEl.value?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  const go = (j: number) => items[(j + items.length) % items.length]?.focus()
  if (e.key === 'ArrowDown') go(i + 1)
  else if (e.key === 'ArrowUp') go(i - 1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(items.length - 1)
  else if (e.key === 'Escape') closeMenu(true)
  else if (e.key === 'Tab') closeMenu()
  else return
  e.preventDefault()
  e.stopPropagation()
}

function onDocPointer(e: PointerEvent) {
  if (!menu.value) return
  const t = e.target as Node
  if (menuEl.value?.contains(t) || menu.value.anchor.contains(t)) return
  closeMenu()
}

/* ---------- Keyboard on steps ---------- */

function focusStep(id: string | undefined) {
  if (id) root.value?.querySelector<HTMLElement>(`[data-step-id="${id}"]`)?.focus()
}

function onStepKey(e: KeyboardEvent, step: FlowStep, path: string | null) {
  const order = flat.value.map(f => f.step.id)
  const i = order.indexOf(step.id)
  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault()
    commit(moveStep(steps.value, path, step.id, e.key === 'ArrowUp' ? -1 : 1), `Moved ${step.title} ${e.key === 'ArrowUp' ? 'up' : 'down'}`)
    nextTick(() => focusStep(step.id))
    return
  }
  const to = { ArrowUp: order[i - 1], ArrowDown: order[i + 1], Home: order[0], End: order.at(-1) }[e.key]
  if (e.key in { ArrowUp: 1, ArrowDown: 1, Home: 1, End: 1 }) {
    e.preventDefault()
    focusStep(to)
    return
  }
  if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault()
    commit(removeStep(steps.value, path, step.id), `Removed ${step.title}`)
    if (selected.value === step.id) select(null)
    nextTick(() => focusStep(order[i - 1] ?? flat.value[0]?.step.id))
  }
}

function onRootKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    undo()
  }
  else if (e.key === 'Escape') {
    if (menu.value) closeMenu(true)
    else if (selected.value) select(null)
  }
}

/* ---------- Canvas: centred, pans by dragging, follows the run ---------- */

const intro = ref(true)
const narrow = ref(false)
let ro: ResizeObserver | undefined
let introTimer: ReturnType<typeof setTimeout> | undefined
let drag: { x: number, y: number, left: number, top: number, id: number } | null = null

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 || (e.target as HTMLElement).closest('button, [role=menu]')) return
  const c = canvas.value!
  drag = { x: e.clientX, y: e.clientY, left: c.scrollLeft, top: c.scrollTop, id: e.pointerId }
}
function onPointerMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const c = canvas.value!
  if (!c.hasPointerCapture(e.pointerId) && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 3) c.setPointerCapture(e.pointerId)
  c.scrollLeft = drag.left - (e.clientX - drag.x)
  c.scrollTop = drag.top - (e.clientY - drag.y)
}
function onPointerUp() {
  drag = null
}

onMounted(() => {
  const c = canvas.value!
  c.scrollLeft = (c.scrollWidth - c.clientWidth) / 2
  ro = new ResizeObserver(([e]) => { narrow.value = e!.contentRect.width < 480 })
  ro.observe(root.value!)
  introTimer = setTimeout(() => { intro.value = false }, 1800)
  document.addEventListener('pointerdown', onDocPointer)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(introTimer)
  document.removeEventListener('pointerdown', onDocPointer)
})

watch(() => runningStep.value?.id, (id) => {
  if (!id) return
  nextTick(() => {
    const c = canvas.value
    const el = c?.querySelector<HTMLElement>(`[data-step-id="${id}"]`)
    if (!c || !el) return
    const cr = c.getBoundingClientRect()
    const er = el.getBoundingClientRect()
    // Only when the step reaches into the faded edge; it then comes to rest well inside
    const fit = (start: number, end: number, size: number, edge: number, rest: number) =>
      end > size - edge ? end - size + rest : start < edge ? start - rest : 0
    const dy = fit(er.top - cr.top, er.bottom - cr.top, c.clientHeight, 20, 56)
    const dx = fit(er.left - cr.left, er.right - cr.left, c.clientWidth, 16, 32)
    if (!dx && !dy) return
    const top = c.scrollTop + dy
    const left = c.scrollLeft + dx
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    c.scrollTo({ top, left, behavior: reduce ? 'auto' : 'smooth' })
  })
})

provide(FLOW, {
  status,
  selected,
  elapsed,
  running,
  intro,
  toggle: id => select(selected.value === id ? null : id),
  openMenu: (anchor, path, index) => openMenu(anchor, path, index),
  menuFor,
  onStepKey,
})
</script>

<template>
  <div
    ref="root"
    class="flb"
   
    :data-intro="intro || undefined"
    :data-running="running || undefined"
    :data-narrow="narrow || undefined"
    @keydown="onRootKey"
  >
    <div class="flb-head">
      <div class="flb-name">
        <h3 :id="`${uid}-name`" class="truncate">
          {{ name }}
        </h3>
        <span>{{ stepCount }} {{ stepCount === 1 ? 'step' : 'steps' }}</span>
      </div>
      <button v-if="running && onStop" type="button" class="flb-run" data-stop @click="onStop()">
        <svg viewBox="0 0 12 12" class="size-3" aria-hidden="true"><rect x="2.5" y="2.5" width="7" height="7" rx="1.5" fill="currentColor" /></svg>
        Stop
      </button>
      <button v-else-if="onRun" type="button" class="flb-run" :disabled="stepCount < 2" @click="onRun()">
        <UIcon name="i-hugeicons-play" class="size-[13px]" aria-hidden="true" />
        Run test
      </button>
    </div>

    <div
      ref="canvas"
      class="flb-canvas"
      role="group"
      :aria-labelledby="`${uid}-name`"
      :style="{ height: `${height}px` }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <div class="flb-flow">
        <FlowSteps v-if="steps.length" :steps="steps" />
        <div v-else class="flb-empty">
          <button type="button" class="flb-add-trigger" aria-haspopup="menu" :aria-expanded="menuFor === 'null:0'" @click="openMenu($event.currentTarget as HTMLElement, null, 0, triggers)">
            <UIcon :name="ICONS.flash" class="size-3.5" />
            Add a trigger
          </button>
        </div>
      </div>
    </div>

    <div class="flb-foot">
      <p v-if="summary" :key="summary.tone + summary.text" class="flb-note">
        <span class="flb-pill" :data-tone="summary.tone">{{ summary.pill }}</span>
        <span class="flb-note-text truncate">{{ summary.text }}</span>
      </p>
      <p v-else class="flb-note flb-note-text">
        Add steps with the + on each line
      </p>
    </div>
    <p class="sr-only" aria-live="polite">
      {{ live }}
    </p>

    <div
      v-if="menu"
      ref="menuEl"
      role="menu"
      class="flb-menu"
      :data-above="menu.above || undefined"
      :style="{ top: `${menu.top}px`, left: `${menu.left}px`, width: `${MENU_W}px` }"
      @keydown="onMenuKey"
    >
      <button v-for="t in menu.items" :key="t.title" type="button" role="menuitem" tabindex="-1" class="flb-menu-item" @click="choose(t)">
        <span class="flb-tile" :data-kind="t.kind">
          <UIcon :name="ICONS[t.icon ?? (t.kind === 'agent' ? 'user' : 'task')]" class="size-3.5" />
        </span>
        <span class="min-w-0 flex-1 truncate">{{ t.title }}</span>
        <span v-if="t.detail" class="flb-menu-detail">{{ t.detail }}</span>
      </button>
    </div>
  </div>
</template>

<style>
.flb {
  --flb-ink: rgba(0, 0, 0, 0.88);
  --flb-strong: #000;
  --flb-muted: rgba(0, 0, 0, 0.45);
  --flb-soft: rgba(0, 0, 0, 0.61);
  --flb-faint: rgba(0, 0, 0, 0.27);
  /* faint as a share of soft */
  --flb-dip: 0.443;
  --flb-card: #fff;
  --flb-tag: rgba(0, 0, 0, 0.06);
  --flb-track: rgba(0, 0, 0, 0.06);
  --flb-hair: rgba(0, 0, 0, 0.08);
  --flb-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --flb-menu-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 4px 12px -4px rgba(0, 0, 0, 0.12), 0 16px 32px -12px rgba(0, 0, 0, 0.16);
  --flb-line: #80c8fe;
  --flb-line-hot: #48affe;
  --flb-blue: rgba(0, 109, 203, 0.95);
  --flb-blue-soft: rgba(0, 143, 245, 0.098);
  --flb-sweep: #0190fe;
  --flb-glow-a: rgba(230, 244, 255, 0.95);
  --flb-glow-b: rgba(150, 205, 250, 0.7);
  --flb-glow-core: #fff;
  --flb-green: rgba(0, 125, 46, 0.88);
  --flb-green-soft: rgba(0, 164, 51, 0.098);
  --flb-red: #c4320a;
  --flb-red-soft: rgba(240, 68, 56, 0.09);
  --flb-agent: rgba(0, 96, 226, 0.78);
  --flb-run-bg: rgba(0, 0, 0, 0.88);
  --flb-run-ink: #fff;
  position: relative;
  font-size: 12px;
  line-height: 16px;
  color: var(--flb-ink);
}
.dark .flb {
  --flb-ink: rgba(255, 255, 255, 0.9);
  --flb-strong: #fff;
  --flb-muted: rgba(255, 255, 255, 0.46);
  --flb-soft: rgba(255, 255, 255, 0.62);
  --flb-faint: rgba(255, 255, 255, 0.28);
  --flb-dip: 0.452;
  --flb-card: #1c1c1e;
  --flb-tag: rgba(255, 255, 255, 0.07);
  --flb-track: rgba(255, 255, 255, 0.07);
  --flb-hair: rgba(255, 255, 255, 0.08);
  --flb-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --flb-menu-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 16px 32px -12px rgba(0, 0, 0, 0.6);
  --flb-line: rgba(79, 176, 254, 0.55);
  --flb-line-hot: #4187bf;
  --flb-blue: #6cbcff;
  --flb-blue-soft: rgba(79, 176, 254, 0.14);
  --flb-sweep: #4fb0fe;
  --flb-glow-a: rgb(208, 234, 246);
  --flb-glow-b: rgba(150, 200, 236, 0.8);
  --flb-glow-core: #fff;
  --flb-green: #6fd398;
  --flb-green-soft: rgba(70, 200, 120, 0.14);
  --flb-red: #ff8a7a;
  --flb-red-soft: rgba(255, 107, 95, 0.14);
  --flb-agent: rgba(77, 141, 255, 0.85);
  --flb-run-bg: rgba(255, 255, 255, 0.9);
  --flb-run-ink: #161618;
}

/* Header and footer */
.flb-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 32px; margin-bottom: 4px; }
.flb-name { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.flb-name h3 { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--flb-strong); }
.flb-name span { font-size: 12px; line-height: 20px; color: var(--flb-muted); white-space: nowrap; }
.flb-run {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 8px; border-radius: 6px;
  font-size: 12.5px; line-height: 20px; font-weight: 500; color: var(--flb-run-ink); background: var(--flb-run-bg); cursor: pointer;
  transition: opacity 160ms ease, transform 120ms ease, background-color 160ms ease-out, box-shadow 160ms ease-out;
}
.flb-run[data-stop] { color: var(--flb-ink); background: var(--flb-card); box-shadow: var(--flb-ring); }
.flb-run:disabled { opacity: 0.4; cursor: default; }
.flb-run:active:not(:disabled) { transform: scale(0.97); }
.flb-run:focus-visible, .flb-plus:focus-visible, .flb-add-trigger:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.flb-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 32px; margin-top: 4px; }
.flb-note { display: flex; align-items: center; gap: 8px; min-width: 0; height: 20px; animation: flb-fade 240ms ease-out; }
.flb-note-text { color: var(--flb-muted); line-height: 20px; }
.flb-pill { flex-shrink: 0; height: 18px; padding: 0 6px; border-radius: 4px; font-size: 11px; line-height: 18px; font-weight: 500; }
.flb-pill[data-tone='running'] { color: var(--flb-blue); background: var(--flb-blue-soft); }
.flb-pill[data-tone='done'] { color: var(--flb-green); background: var(--flb-green-soft); }
.flb-pill[data-tone='failed'] { color: var(--flb-red); background: var(--flb-red-soft); }

/* Canvas */
.flb-canvas {
  position: relative;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  cursor: grab;
  -webkit-mask-image: linear-gradient(transparent, #000 20px, #000 calc(100% - 20px), transparent), linear-gradient(90deg, transparent, #000 16px, #000 calc(100% - 16px), transparent);
  -webkit-mask-composite: source-in;
  mask-image: linear-gradient(transparent, #000 20px, #000 calc(100% - 20px), transparent), linear-gradient(90deg, transparent, #000 16px, #000 calc(100% - 16px), transparent);
  mask-composite: intersect;
}
.flb-canvas::-webkit-scrollbar { display: none; }
.flb-canvas:active { cursor: grabbing; }
.flb-flow { display: flex; justify-content: center; width: max-content; min-width: 100%; padding: 24px 16px 28px; }
.flb-empty { display: grid; place-items: center; height: 200px; }
.flb-add-trigger { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 8px; font-weight: 500; color: var(--flb-ink); background: var(--flb-card); box-shadow: var(--flb-ring); cursor: pointer; }

.flb-list { display: flex; flex-direction: column; align-items: center; }
.flb-item { display: flex; flex-direction: column; align-items: center; }

/* Step card */
.flb-step {
  --flb-w: 256px;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: var(--flb-w);
  height: 92px;
  padding: 10px 10px 9px;
  border-radius: 8px;
  overflow: hidden;
  text-align: left;
  background: var(--flb-card);
  box-shadow: var(--flb-ring);
  cursor: pointer;
  outline: none;
  transition: box-shadow 200ms ease, opacity 300ms ease;
}
.flb[data-narrow] .flb-step { --flb-w: 188px; }
.flb-step:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.flb-step[aria-pressed='true'] { box-shadow: 0 0 0 1.5px var(--ui-primary), var(--flb-ring); }
/* A flash of light when a step starts, stretching down as it fades */
.flb-glow { position: absolute; inset: 0; pointer-events: none; transform-origin: 50% 0; animation: flb-glow-fade 950ms linear both, flb-glow-grow 950ms cubic-bezier(0.45, 0, 0.55, 1) both; }
.flb-glow i { position: absolute; border-radius: 50%; }
.flb-glow i:nth-child(1) { left: -40%; right: -40%; top: -80%; height: 150%; background: radial-gradient(closest-side, var(--flb-glow-a), var(--flb-glow-a) 45%, var(--flb-glow-b) 72%, transparent); filter: blur(14px); }
.flb-glow i:nth-child(2) { left: 18%; width: 40%; top: -40%; height: 95%; background: radial-gradient(closest-side, var(--flb-glow-core), var(--flb-glow-core) 30%, transparent); filter: blur(12px); }
.flb-glow i:nth-child(3) { left: 56%; width: 32%; top: 12%; height: 55%; background: radial-gradient(closest-side, var(--flb-card), transparent); filter: blur(10px); }
.flb-top { position: relative; display: flex; align-items: flex-start; gap: 8px; height: 30px; }
.flb-tile { display: grid; place-items: center; width: 24px; height: 24px; margin-top: 3px; flex-shrink: 0; border-radius: 7px; color: var(--flb-ink); background: var(--flb-card); box-shadow: var(--flb-ring); }
.flb-tile[data-kind='trigger'] { color: var(--flb-card); background: var(--flb-ink); box-shadow: none; }
.flb-text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
.flb-title { font-size: 13px; line-height: 16px; font-weight: 500; color: var(--flb-strong); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.flb-detail { font-size: 11px; line-height: 14px; color: var(--flb-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.flb-tag { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; height: 18px; padding: 0 6px; border-radius: 4px; font-size: 11px; line-height: 16px; font-weight: 500; color: var(--flb-soft); background: var(--flb-tag); white-space: nowrap; }
.flb-tag:not([data-status='idle']) { padding-left: 4px; }
.flb-tag[data-status='skipped'] { padding-left: 6px; }
.flb-tag[data-status='running'] { color: var(--flb-blue); background: var(--flb-blue-soft); }
.flb-tag[data-status='done'] { color: var(--flb-green); background: var(--flb-green-soft); }
.flb-tag[data-status='failed'] { color: var(--flb-red); background: var(--flb-red-soft); padding-left: 6px; }
.flb:not([data-intro]) .flb-tag:not([data-status='idle']) { animation: flb-tag 350ms cubic-bezier(0.22, 1, 0.36, 1); }
.flb-spin { box-sizing: border-box; width: 10px; height: 10px; border-radius: 50%; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); border-top-color: currentColor; animation: flb-spin 0.7s linear infinite; }
.flb-act { position: relative; color: var(--flb-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.flb-step[data-status='running'] .flb-act {
  color: transparent;
}
/* A mask with one dim band slides over the words, which slide back as much and so stand still */
.flb-step[data-status='running'] .flb-band {
  display: block;
  width: 250%;
  color: var(--flb-soft);
  mask-image: linear-gradient(90deg, #000 40%, rgb(0 0 0 / var(--flb-dip)) 50%, #000 60%);
  animation: flb-shine 1.6s linear infinite;
}
.flb-step[data-status='running'] .flb-words { display: block; width: 40%; overflow: hidden; text-overflow: ellipsis; animation: flb-hold 1.6s linear infinite; }
.flb-meter-row { position: relative; display: flex; align-items: center; gap: 8px; height: 14px; margin-top: auto; }
.flb-meter { position: relative; flex: 1; height: 3px; border-radius: 2px; background: var(--flb-track); overflow: hidden; }
.flb-meter i { position: absolute; inset: 0; border-radius: 2px; transform: scaleX(0); transform-origin: left; background: var(--flb-line); transition: transform 300ms ease; }
.flb-step[data-status='done'] .flb-meter i, .flb-step[data-status='failed'] .flb-meter i { transform: scaleX(1); }
.flb-step[data-status='failed'] .flb-meter i { background: var(--flb-red); opacity: 0.5; }
.flb-step[data-status='running'] .flb-meter i { right: 50%; transform: none; background: linear-gradient(90deg, transparent, var(--flb-sweep) 50%, transparent); animation: flb-sweep 1.3s ease-in-out infinite; }
.flb-num { font-size: 11px; line-height: 14px; color: var(--flb-muted); font-variant-numeric: tabular-nums; min-width: 22px; text-align: right; }

/* Lines, dots and + */
.flb-link { position: relative; display: grid; place-items: center; width: 24px; height: 48px; }
.flb-link--end { height: 40px; align-items: end; }
.flb-link::before {
  content: '';
  position: absolute; left: 11.25px; top: 0; bottom: 0; width: 1.5px; border-radius: 1px;
  background: var(--flb-line);
  transform-origin: top;
}
.flb-link--end::before { bottom: 10px; }
.flb-link:is([data-flow='running'], [data-flow='done'])::before { left: 10.75px; width: 2.5px; }
.flb-link[data-flow='running']::before { background: var(--flb-line-hot); }
.flb-link[data-flow='running']::after {
  content: '';
  position: absolute; left: 10.75px; top: 0; width: 2.5px; height: 18px; border-radius: 2px;
  background: linear-gradient(transparent, var(--flb-sweep));
  box-shadow: 0 0 6px var(--flb-sweep);
  animation: flb-drop 700ms cubic-bezier(0.45, 0, 0.55, 1) both;
}
.flb-link[data-flow='skipped']::before { background: repeating-linear-gradient(var(--flb-line) 0 3px, transparent 3px 7px); }
.flb-dot { position: absolute; z-index: 1; top: -3px; left: 8.5px; width: 7px; height: 7px; border-radius: 50%; background: var(--flb-card); box-shadow: inset 0 0 0 1.5px var(--flb-line); }
.flb-plus {
  position: relative; z-index: 1; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%;
  color: var(--flb-muted); background: var(--flb-card); box-shadow: var(--flb-ring); cursor: pointer;
  transition: transform 200ms cubic-bezier(0.32, 0.72, 0.24, 1), color 160ms ease;
}
.flb-plus:hover, .flb-plus[aria-expanded='true'] { color: var(--flb-ink); transform: scale(1.12); }
.flb[data-running] .flb-plus { opacity: 0; pointer-events: none; }
/* While a test runs the open ends shrink to their dot */
.flb[data-running] .flb-link--end { height: 16px; }
.flb[data-running] .flb-link--end::before { opacity: 0; }
@media (pointer: coarse) {
  .flb-plus::after { content: ''; position: absolute; inset: -10px; }
}

/* If / else */
.flb-fork { position: relative; padding-top: 18px; }
.flb-fork > .flb-dot { top: -3px; left: calc(50% - 3.5px); }
.flb-fork::before { content: ''; position: absolute; top: 0; left: calc(50% - 0.75px); width: 1.5px; height: 18px; background: var(--flb-line); }
.flb-lanes { display: flex; align-items: flex-start; }
.flb-lane { position: relative; display: flex; flex-direction: column; align-items: center; padding: 18px 14px 0; }
.flb-lane > * { transition: opacity 300ms ease; }
.flb-lane::before {
  content: '';
  position: absolute; top: 0; left: 0; right: 0; height: 18px;
  border-top: 1.5px solid var(--flb-line);
}
.flb-lane::after { content: ''; position: absolute; top: 0; left: calc(50% - 0.75px); width: 1.5px; height: 18px; background: var(--flb-line); }
.flb-lane[data-edge='first']::before { left: calc(50% - 0.75px); border-left: 1.5px solid var(--flb-line); border-top-left-radius: 10px; }
.flb-lane[data-edge='last']::before { right: calc(50% - 0.75px); border-right: 1.5px solid var(--flb-line); border-top-right-radius: 10px; }
.flb-lane:is([data-edge='first'], [data-edge='last'])::after { display: none; }
.flb-lane[data-edge='only']::before { display: none; }
/* A skipped path fades below its connector and its steps lose their fill */
.flb-lane[data-skipped] > * { opacity: 0.5; }
.flb-step[data-status='skipped'], .flb-step[data-status='skipped'] .flb-tile { background: transparent; box-shadow: inset 0 0 0 1px var(--flb-hair); }
.flb-path {
  position: relative; z-index: 1; max-width: 160px; height: 18px; padding: 0 7px; border-radius: 999px;
  font-size: 11px; line-height: 18px; font-weight: 500; color: var(--flb-blue); background: var(--flb-blue-soft);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  box-shadow: 0 0 0 2px var(--flb-page, transparent);
}
.flb-lane[data-skipped] > .flb-path { text-decoration: line-through; }
.flb-lane > .flb-list > .flb-item:first-child > .flb-link, .flb-lane > .flb-list > .flb-link--end:first-child { height: 36px; }

/* + menu */
.flb-menu {
  position: absolute; z-index: 30; display: grid; padding: 4px; border-radius: 10px;
  background: var(--flb-card); box-shadow: var(--flb-menu-shadow);
  transform-origin: top center; animation: flb-menu 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.flb-menu[data-above] { transform: translateY(-100%); transform-origin: bottom center; animation-name: flb-menu-up; }
.flb-menu-item { display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 8px 0 4px; border-radius: 6px; font-size: 12.5px; color: var(--flb-ink); text-align: left; cursor: pointer; outline: none; }
.flb-menu-item .flb-tile { margin-top: 0; }
.flb-menu-item:is(:hover, :focus-visible) { background: var(--flb-tag); }
.flb-menu-detail { color: var(--flb-muted); font-size: 11.5px; white-space: nowrap; }

/* Entrance: steps rise one after another, lines draw down, dots and + pop in */
.flb[data-intro] .flb-step { animation: flb-rise 480ms cubic-bezier(0.22, 1, 0.36, 1) backwards; animation-delay: calc(var(--flb-i) * 90ms); }
.flb[data-intro] .flb-link::before, .flb[data-intro] .flb-fork::before { animation: flb-grow 360ms ease-out backwards; animation-delay: calc(var(--flb-i) * 90ms - 60ms); }
.flb[data-intro] :is(.flb-dot, .flb-plus, .flb-path) { animation: flb-pop 320ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards; animation-delay: calc(var(--flb-i) * 90ms + 120ms); }

@keyframes flb-rise { from { opacity: 0; transform: translateY(10px); } }
@keyframes flb-grow { from { transform: scaleY(0); } }
@keyframes flb-pop { from { opacity: 0; transform: scale(0.6); } }
@keyframes flb-spin { to { transform: rotate(360deg); } }
@keyframes flb-shine { from { transform: translateX(-60%); } to { transform: none; } }
@keyframes flb-hold { from { transform: translateX(150%); } to { transform: none; } }
@keyframes flb-sweep { from { transform: translateX(-100%); } to { transform: translateX(200%); } }
@keyframes flb-glow-fade {
  0%, 31% { opacity: 1; }
  36.5% { opacity: 0.67; }
  41.6% { opacity: 0.44; }
  46.6% { opacity: 0.28; }
  52% { opacity: 0.17; }
  57% { opacity: 0.1; }
  62% { opacity: 0.058; }
  72% { opacity: 0.018; }
  83% { opacity: 0.004; }
  100% { opacity: 0; }
}
@keyframes flb-glow-grow { to { transform: scale(1.08, 2); } }
@keyframes flb-fade { from { opacity: 0; } }
@keyframes flb-tag { from { opacity: 0; transform: scale(0.85); filter: blur(1px); } }
@keyframes flb-drop { from { transform: translateY(-18px); opacity: 0; } 30% { opacity: 1; } to { transform: translateY(48px); opacity: 0; } }
@keyframes flb-menu { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
@keyframes flb-menu-up { from { opacity: 0; transform: translateY(-100%) scale(0.96); } }

[dir='rtl'] .flb-step { text-align: right; }
@media (prefers-reduced-motion: reduce) {
  .flb *, .flb *::before, .flb *::after { animation: none !important; transition: none !important; }
}
</style>
