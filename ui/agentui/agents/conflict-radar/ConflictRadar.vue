<script lang="ts">
export interface RadarAgent {
  id: string
  name: string
  /** Model or branch – shown when pointing at the agent */
  model?: string
  /** Iconify name for the agent's mark */
  avatar?: string
  /** Tint of the mark */
  color?: string
  status?: 'running' | 'done'
}
export interface RadarEdit {
  agentId: string
  /** First and last line the edit touches */
  lines: [number, number]
  /** The agent's way, in one sentence – shown when the edit is part of a conflict */
  summary?: string
  /** Still writing – a sheen runs over the bar */
  active?: boolean
}
export interface RadarFile { path: string, edits: RadarEdit[] }

const overlaps = (a: RadarEdit, b: RadarEdit) => a.lines[0] <= b.lines[1] && b.lines[0] <= a.lines[1]
/** The edits of a file that overlap at least one other agent's edit */
function conflictEdits(f: RadarFile) {
  return f.edits.filter(e => f.edits.some(o => o !== e && o.agentId !== e.agentId && overlaps(e, o)))
}
function split(path: string) {
  const i = path.lastIndexOf('/')
  return { dir: i < 0 ? '' : path.slice(0, i + 1), name: path.slice(i + 1) }
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const linesText = (e: RadarEdit) => (e.lines[0] === e.lines[1] ? `Line ${e.lines[0]}` : `Lines ${e.lines[0]}–${e.lines[1]}`)
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'

export interface ConflictRadarProps {
  agents: RadarAgent[]
  files: RadarFile[]
  title?: string
  /** The agent kept per conflicting file, for v-model:resolved – leave it out and the component keeps the picks */
  resolved?: Record<string, string>
}

const props = withDefaults(defineProps<ConflictRadarProps>(), { title: 'Parallel work', resolved: undefined })
const emit = defineEmits<{
  'resolve': [path: string, agentId: string]
  'update:resolved': [value: Record<string, string>]
  'merge': []
}>()
defineSlots<{ avatar?: (p: { agent: RadarAgent }) => unknown }>()

const uid = useId()
const own = ref<Record<string, string>>({})
const picks = computed(() => props.resolved ?? own.value)

const rows = computed(() => props.files.map((f) => {
  const clash = conflictEdits(f)
  const agentIds = props.agents.map(a => a.id).filter(id => clash.some(e => e.agentId === id))
  const kept = clash.length ? picks.value[f.path] : undefined
  const lo = Math.min(...clash.map(e => e.lines[0]))
  const hi = Math.max(...clash.map(e => e.lines[1]))
  return { file: f, ...split(f.path), conflict: clash.length > 0, agentIds, kept, range: clash.length ? [lo, hi] as const : null }
}))
type Row = (typeof rows.value)[number]
const conflicts = computed(() => rows.value.filter(r => r.conflict))
const open = computed(() => conflicts.value.filter(r => !r.kept))
const running = computed(() => props.agents.filter(a => a.status === 'running'))
const ready = computed(() => !open.value.length && !running.value.length)

// The conflict shown below the grid – follows the next open one unless someone picked a row
const focusPath = ref<string | null>(null)
const focused = computed(() => conflicts.value.find(r => r.file.path === focusPath.value) ?? null)
watch(() => open.value.map(r => r.file.path).join('|'), () => {
  if (focused.value && !focused.value.kept) return
  const next = open.value[0]
  if (next) focusPath.value = next.file.path
}, { immediate: true })
watch(() => conflicts.value.length, (n) => {
  if (!n) focusPath.value = null
})

function show(path: string) {
  focusPath.value = path
}
function keep(path: string, agentId: string) {
  const next = { ...picks.value, [path]: agentId }
  if (props.resolved === undefined) own.value = next
  emit('update:resolved', next)
  emit('resolve', path, agentId)
}

const ways = computed(() => {
  const r = focused.value
  if (!r) return []
  return r.agentIds.map((id) => {
    const agent = props.agents.find(a => a.id === id)!
    const edit = r.file.edits.find(e => e.agentId === id)!
    return { agent, edit }
  })
})
function onWayKey(e: KeyboardEvent, i: number) {
  const n = ways.value.length
  let j = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % n
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + n) % n
  else return
  e.preventDefault()
  const w = ways.value[j]!
  keep(focused.value!.file.path, w.agent.id)
  nextTick(() => document.getElementById(`${uid}-w-${w.agent.id}`)?.focus())
}

const editOf = (f: RadarFile, agentId: string) => f.edits.find(e => e.agentId === agentId)
function cellState(r: Row, agentId: string) {
  const e = editOf(r.file, agentId)
  if (!e) return 'none'
  if (!r.conflict || !r.agentIds.includes(agentId)) return 'changed'
  if (!r.kept) return 'conflict'
  return r.kept === agentId ? 'kept' : 'dropped'
}
const STATE_LABEL = { changed: 'Changed', conflict: 'Conflict', kept: 'Kept', dropped: 'Left out', none: '' } as const
function cellText(r: Row, a: RadarAgent) {
  const s = cellState(r, a.id)
  const e = editOf(r.file, a.id)
  if (!e) return `${a.name}: no changes`
  return `${a.name}: ${linesText(e).toLowerCase()}${s === 'conflict' ? ', conflict' : s === 'kept' ? ', kept' : s === 'dropped' ? ', not kept' : ''}${e.active ? ', still writing' : ''}`
}
// The line joins the first and last bars of a conflict
function lineOf(r: Row) {
  const idx = r.agentIds.map(id => props.agents.findIndex(a => a.id === id)).sort((a, b) => a - b)
  const n = props.agents.length
  return { left: `${((idx[0]! + 0.5) / n) * 100}%`, right: `${100 - ((idx.at(-1)! + 0.5) / n) * 100}%` }
}

// Pointer details: a bar's lines, or an agent's numbers
interface Tip { x: number, y: number, title: string, tag?: string, tone?: string, sub: string }
const tip = ref<Tip | null>(null)
const tipEl = ref<HTMLElement>()
useKeepInside(tipEl, tip, { sideways: true })
const root = ref<HTMLElement>()
function point(e: MouseEvent, t: Omit<Tip, 'x' | 'y'>) {
  const box = root.value!.getBoundingClientRect()
  const el = (e.currentTarget as HTMLElement).getBoundingClientRect()
  tip.value = { ...t, x: el.left + el.width / 2 - box.left, y: el.top - box.top }
}
function barTip(r: Row, a: RadarAgent): Omit<Tip, 'x' | 'y'> {
  const e = editOf(r.file, a.id)!
  const s = cellState(r, a.id)
  const others = r.agentIds.filter(id => id !== a.id).map(id => props.agents.find(x => x.id === id)?.name)
  const tag = e.active && (s === 'changed' || s === 'conflict') ? 'Writing…' : STATE_LABEL[s]
  return { title: a.name, tag, tone: e.active && s === 'changed' ? 'conflict' : s, sub: `${linesText(e)}${s !== 'changed' && others.length ? ` · overlaps ${others.join(', ')}` : ''}` }
}
function agentTip(a: RadarAgent): Omit<Tip, 'x' | 'y'> {
  const files = props.files.filter(f => f.edits.some(e => e.agentId === a.id)).length
  const openN = open.value.filter(r => r.agentIds.includes(a.id)).length
  const kept = conflicts.value.filter(r => r.kept === a.id).length
  const running = a.status === 'running'
  return { title: a.name, tag: running ? 'Working' : 'Done', tone: running ? 'changed' : 'kept', sub: `${a.model ? `${a.model} · ` : ''}${plural(files, 'file')} · ${plural(openN, 'open conflict')} · ${kept} kept` }
}

const badge = computed(() => {
  if (open.value.length) return `${plural(open.value.length, 'conflict')} to settle`
  if (running.value.length) return `Waiting for ${plural(running.value.length, 'agent')}`
  return ''
})
const announce = computed(() => {
  const r = focused.value
  if (!r) return ''
  if (r.kept) return `${r.name} settled: kept ${props.agents.find(a => a.id === r.kept)?.name}`
  return `${r.name} conflicts between ${ways.value.map(w => w.agent.name).join(' and ')}. Pick a way.`
})
function rowTone(r: Row) {
  if (focused.value?.file.path !== r.file.path) return undefined
  return r.kept ? 'settled' : 'conflict'
}
</script>

<template>
  <section ref="root" class="crc @container relative w-full min-w-0 rounded-[10px] text-[13px]" :aria-labelledby="`${uid}-t`">
    <header class="crc-rule-b flex h-13 items-center gap-2.5 ps-4 pe-3">
      <UIcon name="i-lucide-radar" class="crc-mark size-4 shrink-0" aria-hidden="true" />
      <h3 :id="`${uid}-t`" class="crc-strong m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium">
        {{ title }}
      </h3>
      <button
        type="button"
        class="crc-badge"
        :data-ready="badge ? undefined : ''"
        :disabled="!ready"
        @click="ready && emit('merge')"
      >
        <Transition name="crc-swap" mode="out-in">
          <span :key="badge || 'merge'">{{ badge || `Merge ${plural(agents.length, 'branch', 'branches')}` }}</span>
        </Transition>
      </button>
    </header>

    <div role="table" :aria-label="title" :style="{ '--crc-cols': agents.length }">
      <div role="rowgroup">
        <div role="row" class="crc-grid h-8">
          <div role="columnheader" class="crc-legend crc-faint flex items-center gap-3 overflow-hidden ps-4 pe-3 text-[11px] leading-4">
            <span class="sr-only">File</span>
            <span v-for="l in (['changed', 'conflict', 'kept'] as const)" :key="l" class="inline-flex shrink-0 items-center gap-1.5" aria-hidden="true">
              <i class="crc-bar crc-chip" :data-s="l" />{{ STATE_LABEL[l] }}
            </span>
          </div>
          <div
            v-for="a in agents"
            :key="a.id"
            role="columnheader"
            class="crc-rule-s flex min-w-0 items-center justify-center gap-1.5 px-3"
            @mouseenter="point($event, agentTip(a))"
            @mouseleave="tip = null"
          >
            <span class="crc-avatar" :data-running="a.status === 'running' ? '' : undefined" aria-hidden="true">
              <slot name="avatar" :agent="a">
                <UIcon :name="a.avatar ?? 'i-lucide-bot'" mode="svg" class="crc-logo size-[11px]" :style="{ color: a.color }" />
              </slot>
            </span>
            <span class="crc-agent-name crc-faint truncate text-[12px] leading-4">{{ a.name }}</span>
            <span class="sr-only">{{ a.status === 'running' ? ', working' : ', done' }}</span>
          </div>
        </div>
      </div>

      <div role="rowgroup">
        <div
          v-for="r in rows"
          :key="r.file.path"
          role="row"
          class="crc-grid crc-row crc-rule-t h-9"
          :data-tone="rowTone(r)"
        >
          <div role="rowheader" class="flex min-w-0 items-center">
            <component
              :is="r.conflict ? 'button' : 'span'"
              :type="r.conflict ? 'button' : undefined"
              class="crc-file flex h-full min-w-0 flex-1 items-center gap-2.5 ps-4 pe-3 text-start"
              :aria-expanded="r.conflict ? focused?.file.path === r.file.path : undefined"
              :aria-controls="r.conflict ? `${uid}-ways` : undefined"
              @click="r.conflict && show(r.file.path)"
            >
              <i class="crc-dot" :data-s="r.conflict ? (r.kept ? 'kept' : 'conflict') : undefined" aria-hidden="true" />
              <span v-if="r.conflict" class="sr-only">{{ r.kept ? 'Settled:' : 'Conflict:' }}</span>
              <span class="min-w-0 truncate text-[13px] leading-5">
                <span class="crc-dir">{{ r.dir }}</span><span :class="r.conflict ? 'crc-strong-soft' : 'crc-soft'">{{ r.name }}</span>
              </span>
            </component>
          </div>
          <div role="cell" class="relative grid grid-cols-subgrid" :style="{ gridColumn: `2 / span ${agents.length}` }">
            <span v-if="r.conflict" class="crc-line" :data-off="r.kept ? '' : undefined" :style="lineOf(r)" aria-hidden="true" />
            <div v-for="a in agents" :key="a.id" class="crc-rule-s relative grid place-items-center">
              <span class="sr-only">{{ cellText(r, a) }}</span>
              <Transition name="crc-bar">
                <span
                  v-if="editOf(r.file, a.id)"
                  class="crc-bar crc-cell"
                  :data-s="cellState(r, a.id)"
                  :data-active="editOf(r.file, a.id)!.active && cellState(r, a.id) !== 'kept' && cellState(r, a.id) !== 'dropped' ? '' : undefined"
                  aria-hidden="true"
                  @mouseenter="point($event, barTip(r, a))"
                  @mouseleave="tip = null"
                />
                <i v-else class="crc-bar crc-empty" aria-hidden="true" />
              </Transition>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div :id="`${uid}-ways`" class="crc-panel crc-rule-t" aria-live="polite">
      <span class="sr-only">{{ announce }}</span>
      <template v-if="focused">
        <Transition name="crc-swap" mode="out-in" appear>
          <p :key="`${focused.file.path}-${!!focused.kept}`" class="m-0 flex items-baseline gap-2 truncate px-4 pt-3.5 pb-2">
            <span class="crc-strong-soft text-[13px] leading-5 font-medium">{{ focused.kept ? 'Settled' : 'Pick a way' }}</span>
            <span class="crc-faint truncate text-[12px] leading-4">{{ focused.name }}<template v-if="focused.range"> · lines {{ focused.range[0] }}–{{ focused.range[1] }}</template></span>
          </p>
        </Transition>
        <Transition name="crc-swap" mode="out-in" appear>
          <div
            :key="focused.file.path"
            role="radiogroup"
            :aria-label="`Ways to settle ${focused.name}`"
            class="grid gap-2 px-3 pt-0.5 pb-3"
            :style="{ gridTemplateColumns: `repeat(${ways.length}, minmax(0, 1fr))` }"
          >
            <button
              v-for="(w, i) in ways"
              :id="`${uid}-w-${w.agent.id}`"
              :key="w.agent.id"
              type="button"
              role="radio"
              class="crc-way"
              :aria-checked="focused.kept === w.agent.id"
              :data-off="focused.kept && focused.kept !== w.agent.id ? '' : undefined"
              :tabindex="(focused.kept ? focused.kept === w.agent.id : i === 0) ? 0 : -1"
              @click="keep(focused.file.path, w.agent.id)"
              @keydown="onWayKey($event, i)"
            >
              <span class="flex items-center gap-2">
                <span class="crc-avatar" aria-hidden="true">
                  <slot name="avatar" :agent="w.agent">
                    <UIcon :name="w.agent.avatar ?? 'i-lucide-bot'" mode="svg" class="crc-logo size-[11px]" :style="{ color: w.agent.color }" />
                  </slot>
                </span>
                <span class="crc-strong-soft min-w-0 flex-1 truncate text-[13px] leading-5 font-medium">{{ w.agent.name }}</span>
                <span v-if="focused.kept === w.agent.id" class="crc-kept-tag"><UIcon name="i-lucide-check" class="size-3" />Kept</span>
              </span>
              <span class="crc-soft mt-2 block text-[12px] leading-[18px]">{{ w.edit.summary ?? linesText(w.edit) }}</span>
            </button>
          </div>
        </Transition>
      </template>
      <p v-else class="crc-faint m-0 grid h-full place-items-center text-[12px] leading-4">
        {{ running.length ? `Watching ${plural(running.length, 'agent')} for overlaps` : 'No overlaps – ready to merge' }}
      </p>
    </div>

    <Transition name="crc-tip">
      <span
        v-if="tip"
        ref="tipEl"
        class="crc-tip pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full"
        :style="{ left: `${tip.x}px`, top: `${tip.y - 6}px` }"
        aria-hidden="true"
      >
        <span class="flex items-center gap-2">
          <b class="crc-strong-soft text-[12px] leading-4 font-medium">{{ tip.title }}</b>
          <span v-if="tip.tag" class="crc-tag" :data-s="tip.tone">{{ tip.tag }}</span>
        </span>
        <span class="crc-faint mt-0.5 block text-[11px] leading-4">{{ tip.sub }}</span>
      </span>
    </Transition>
  </section>
</template>

<style>
.crc {
  --crc-fg: var(--ui-text-highlighted);
  --crc-card: var(--ui-bg);
  --crc-rule: color-mix(in srgb, var(--crc-fg) 6%, transparent);
  --crc-fill: color-mix(in srgb, var(--crc-fg) 6%, transparent);
  --crc-zebra: color-mix(in srgb, var(--crc-fg) 1%, transparent);
  --crc-hi: color-mix(in srgb, var(--crc-fg) 5.5%, transparent);
  --crc-raise: color-mix(in srgb, var(--crc-fg) 2.4%, transparent);
  --crc-ink: 88%;
  --crc-ink-soft: 61%;
  --crc-ink-faint: 45%;
  --crc-ink-dim: 27%;
  --crc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --crc-pop: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 6px 16px -2px rgb(0 0 0 / 0.12);
  --crc-mark: rgb(0 96 226 / 0.765);
  --crc-changed: 0 96 226;
  --crc-changed-a: 0.12;
  --crc-changed-r: 0.32;
  --crc-conflict: 242 138 46;
  --crc-conflict-a: 0.22;
  --crc-conflict-r: 0.6;
  --crc-conflict-row: 0.06;
  --crc-conflict-dot: rgb(178 94 0);
  --crc-kept: 95 200 138;
  --crc-kept-a: 0.2;
  --crc-kept-r: 0.4;
  --crc-kept-dot: rgb(30 138 79);
  --crc-kept-text: rgb(46 168 101);
  --crc-sheen: rgb(255 255 255 / 0.7);
  --crc-merge: rgb(0 0 0 / 0.88);
  --crc-merge-text: rgb(252 252 252);
  --crc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  background: var(--crc-card);
  box-shadow: var(--crc-shadow);
  color: color-mix(in srgb, var(--crc-fg) var(--crc-ink-soft), transparent);
}
.dark .crc,
[data-theme='dark'] .crc {
  --crc-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --crc-rule: color-mix(in srgb, var(--crc-fg) 8%, transparent);
  --crc-fill: color-mix(in srgb, var(--crc-fg) 10%, transparent);
  --crc-zebra: color-mix(in srgb, var(--crc-fg) 1.6%, transparent);
  --crc-hi: color-mix(in srgb, var(--crc-fg) 8%, transparent);
  --crc-raise: color-mix(in srgb, var(--crc-fg) 4%, transparent);
  --crc-ink: 90%;
  --crc-ink-soft: 62%;
  --crc-ink-dim: 28%;
  --crc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --crc-pop: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 6px 16px -2px rgb(0 0 0 / 0.55);
  --crc-mark: rgb(79 176 254);
  --crc-changed: 79 176 254;
  --crc-changed-a: 0.2;
  --crc-changed-r: 0.5;
  --crc-conflict: 242 161 92;
  --crc-conflict-a: 0.2;
  --crc-conflict-r: 0.55;
  --crc-conflict-row: 0.08;
  --crc-conflict-dot: rgb(255 179 92);
  --crc-kept: 125 207 159;
  --crc-kept-a: 0.18;
  --crc-kept-r: 0.5;
  --crc-kept-dot: rgb(65 189 116);
  --crc-kept-text: rgb(125 207 159);
  --crc-sheen: rgb(255 255 255 / 0.2);
  --crc-merge: rgb(255 255 255 / 0.92);
  --crc-merge-text: rgb(17 17 19);
}
.crc-strong { color: var(--crc-fg); }
.crc-strong-soft { color: color-mix(in srgb, var(--crc-fg) var(--crc-ink), transparent); }
.crc-soft { color: color-mix(in srgb, var(--crc-fg) var(--crc-ink-soft), transparent); }
.crc-faint { color: color-mix(in srgb, var(--crc-fg) var(--crc-ink-faint), transparent); }
.crc-dir { color: color-mix(in srgb, var(--crc-fg) var(--crc-ink-dim), transparent); }
.crc-mark { color: var(--crc-mark); }
.crc-rule-b { border-bottom: 1px solid var(--crc-rule); }
.crc-rule-t { border-top: 1px solid var(--crc-rule); }
.crc-rule-s { border-inline-start: 1px solid var(--crc-rule); }
.crc-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(var(--crc-cols), 6.5rem);
}
.crc-row { transition: background-color 160ms ease; }
.crc-row:nth-child(even) { background: var(--crc-zebra); }
.crc-row[data-tone='conflict'] { background: rgb(var(--crc-conflict) / var(--crc-conflict-row)); }
.crc-row[data-tone='settled'] { background: var(--crc-hi); }
.crc-file:is(button) { cursor: pointer; }
.crc-file:is(button):focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.crc-badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  height: 1.5rem;
  padding: 0 0.5rem;
  border-radius: 6px;
  background: var(--crc-card);
  box-shadow: var(--crc-shadow);
  color: color-mix(in srgb, var(--crc-fg) var(--crc-ink-faint), transparent);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  cursor: default;
  transition: background-color 240ms ease, color 240ms ease, box-shadow 240ms ease;
}
.crc-badge[data-ready] { background: var(--crc-merge); color: var(--crc-merge-text); box-shadow: none; cursor: pointer; }
.crc-badge[data-ready]:hover { opacity: 0.9; }
.crc-badge:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.crc-avatar {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  border-radius: 5px;
  background: var(--crc-card);
  box-shadow: var(--crc-shadow);
}
.crc-avatar[data-running] { animation: crc-breathe 1.4s ease-in-out infinite alternate; }
/* Monochrome logos without their own fill follow the text colour */
.crc-logo { fill: currentColor; }
.crc-dot {
  width: 6px;
  height: 6px;
  flex-shrink: 0;
  border-radius: 9999px;
  background: var(--crc-fill);
  transition: background-color 300ms ease;
}
.crc-dot[data-s='conflict'] { background: var(--crc-conflict-dot); }
.crc-dot[data-s='kept'] { background: var(--crc-kept-dot); }
.crc-bar {
  --t: var(--crc-changed);
  --ta: var(--crc-changed-a);
  --tr: var(--crc-changed-r);
  position: relative;
  z-index: 1;
  display: block;
  width: 32px;
  height: 8px;
  border-radius: 4px;
  overflow: hidden;
  background: linear-gradient(rgb(var(--t) / var(--ta)), rgb(var(--t) / var(--ta))), var(--crc-card);
  box-shadow: inset 0 0 0 0.5px rgb(var(--t) / var(--tr));
  transition: box-shadow 300ms ease, width 300ms var(--crc-ease), background 300ms ease;
}
.crc-bar[data-s='conflict'] { --t: var(--crc-conflict); --ta: var(--crc-conflict-a); --tr: var(--crc-conflict-r); }
.crc-bar[data-s='kept'] { --t: var(--crc-kept); --ta: var(--crc-kept-a); --tr: var(--crc-kept-r); }
.crc-bar[data-s='dropped'], .crc-empty { width: 12px; background: linear-gradient(var(--crc-fill), var(--crc-fill)), var(--crc-card); box-shadow: inset 0 0 0 0.5px transparent; }
.crc-empty { width: 4px; height: 4px; border-radius: 9999px; }
.crc-chip { width: 12px; height: 6px; border-radius: 3px; }
.crc-cell { animation: crc-grow 520ms var(--crc-ease); }
.crc-bar[data-active]::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 14px;
  background: linear-gradient(90deg, transparent, var(--crc-sheen), transparent);
  opacity: 0.8;
  animation: crc-sheen 1.3s ease-in-out infinite;
}
.crc-line {
  position: absolute;
  top: 50%;
  height: 1.5px;
  margin-top: -0.75px;
  background: rgb(var(--crc-conflict) / var(--crc-conflict-r));
  overflow: hidden;
  transform-origin: left center;
  animation: crc-draw 560ms var(--crc-ease);
  transition: opacity 300ms ease;
}
.crc-line[data-off] { opacity: 0; }
.crc-line::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 32px;
  height: 1.5px;
  background: linear-gradient(90deg, transparent, var(--crc-conflict-dot), transparent);
  animation: crc-run 1.6s linear infinite;
}
.crc-panel { height: 164px; }
.crc-way {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  min-width: 0;
  min-height: 104px;
  padding: 12px;
  border-radius: 8px;
  background: linear-gradient(var(--crc-raise), var(--crc-raise)), var(--crc-card);
  box-shadow: var(--crc-shadow);
  text-align: start;
  cursor: pointer;
  transition: box-shadow 200ms ease, opacity 300ms ease, background-color 160ms ease;
}
.crc-way[aria-checked='true'] { background: var(--crc-card); }
.crc-way[data-off] { opacity: 0.5; }
.crc-way:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.crc-kept-tag {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 3px;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: rgb(var(--crc-kept) / 0.12);
  color: var(--crc-kept-text);
  font-size: 11px;
  font-weight: 500;
  animation: crc-rise 380ms var(--crc-ease);
}
.crc-tip {
  padding: 7px 10px 8px;
  border-radius: 8px;
  background: var(--crc-card);
  box-shadow: var(--crc-pop);
  white-space: nowrap;
}
.crc-tag {
  --t: var(--crc-changed);
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: rgb(var(--t) / 0.2);
  color: rgb(var(--t));
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
}
.crc-tag[data-s='conflict'] { --t: var(--crc-conflict); }
.crc-tag[data-s='kept'] { --t: var(--crc-kept); }
.crc-tag[data-s='dropped'] { background: var(--crc-fill); color: color-mix(in srgb, var(--crc-fg) var(--crc-ink-soft), transparent); }
.crc-swap-enter-active { transition: opacity 320ms var(--crc-ease), transform 320ms var(--crc-ease); }
.crc-swap-leave-active { transition: opacity 120ms ease; }
.crc-swap-enter-from { opacity: 0; transform: translateY(3px); }
.crc-swap-leave-to { opacity: 0; }
.crc-bar-leave-active { transition: transform 200ms ease, opacity 200ms ease; position: absolute; }
.crc-bar-leave-to { transform: scaleX(0); opacity: 0; }
.crc-tip-enter-active, .crc-tip-leave-active { transition: opacity 140ms ease, transform 180ms var(--crc-ease); }
.crc-tip-enter-from, .crc-tip-leave-to { opacity: 0; }
@keyframes crc-grow { from { transform: scaleX(0); } }
@keyframes crc-draw { from { transform: scaleX(0); } }
@keyframes crc-sheen { from { transform: translateX(-14px); } to { transform: translateX(32px); } }
@keyframes crc-run { from { transform: translateX(-32px); } to { transform: translateX(240px); } }
@keyframes crc-breathe { to { opacity: 0.55; } }
@keyframes crc-rise { from { transform: translateY(4px); opacity: 0; } }
@container (max-width: 440px) {
  .crc-grid { grid-template-columns: minmax(0, 1fr) repeat(var(--crc-cols), 3rem); }
  .crc-agent-name, .crc-dir, .crc-legend > span { display: none; }
  .crc-way { padding: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .crc *, .crc-swap-enter-active, .crc-swap-leave-active { animation: none !important; transition: none !important; }
}
</style>
