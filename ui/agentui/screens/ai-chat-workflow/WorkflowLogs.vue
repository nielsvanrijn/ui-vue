<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Spinner from '../../feedback/spinner/Spinner.vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { FLOW_SHEET, GROUPS, PLACEHOLDER, SHEETS_ICON, STEPS, type FlowTable, type RunMode, type StepRun, type StepState } from './workflow'

// The docked logs: the steps of the last run in the order they started, grouped by their tag, and
// the selected step's input or output as a table.
const props = defineProps<{
  /** Step ids in the order they started */
  entries: string[]
  states: Record<string, StepState>
  runs: Record<string, StepRun | undefined>
  mode?: RunMode
  status?: { kind: 'running' | 'success' | 'warn', text: string }
  selected?: string
  loading?: boolean
  folded?: boolean
}>()

const emit = defineEmits<{
  'select': [id: string]
  'openSheet': [el: HTMLElement]
  'update:folded': [folded: boolean]
}>()

const tab = ref<'input' | 'output'>('output')
const CHIP_COLS = ['status', 'result']
const CHIP_STATUS: Record<string, string> = { Scheduled: 'done', Ready: 'done', Placeholder: 'warn' }

const rows = computed(() => {
  const out: ({ kind: 'group', id: string, label: string, tone: string } | { kind: 'step', id: string })[] = []
  let last = ''
  for (const id of props.entries) {
    const s = STEPS.find(x => x.id === id)!
    if (s.group !== last) {
      const g = GROUPS.find(x => x.id === s.group)!
      out.push({ kind: 'group', id: `g-${id}`, label: g.label, tone: g.tone })
      last = s.group
    }
    out.push({ kind: 'step', id })
  }
  return out
})
const step = (id: string) => STEPS.find(s => s.id === id)!

const current = computed(() => (props.selected ? step(props.selected) : undefined))
const state = computed(() => (props.selected ? props.states[props.selected] ?? 'idle' : 'idle'))
const run = computed(() => (props.selected ? props.runs[props.selected] : undefined))
const data = computed<FlowTable | string>(() => {
  if (!current.value) return 'Run the workflow to see what each step gets and gives.'
  if (state.value === 'running') return 'Running…'
  if (!run.value || state.value === 'idle' || state.value === 'skipped') return 'This step didn\'t run.'
  return tab.value === 'input' ? run.value.input : run.value.output
})
const count = computed(() => {
  const d = data.value
  if (typeof d === 'string') return ''
  return `${d.rows.length} ${d.rows.length === 1 ? 'item' : 'items'}`
})

// Keep the selected step in view as the run goes on
const list = useTemplateRef<HTMLElement>('list')
function keepInView(behavior: ScrollBehavior) {
  const ul = list.value
  const li = ul?.querySelector<HTMLElement>('[aria-pressed="true"]')?.parentElement
  if (!ul || !li) return
  if (ul.scrollWidth > ul.clientWidth) {
    const right = li.offsetLeft + li.offsetWidth + 6 - (ul.scrollLeft + ul.clientWidth)
    const left = ul.scrollLeft - li.offsetLeft + 6
    if (right > 0) ul.scrollTo({ left: ul.scrollLeft + right, behavior })
    else if (left > 0) ul.scrollTo({ left: ul.scrollLeft - left, behavior })
    return
  }
  const below = li.offsetTop + li.offsetHeight + 10 - (ul.scrollTop + ul.clientHeight)
  const above = ul.scrollTop - li.offsetTop + 44
  if (below > 0) ul.scrollTo({ top: ul.scrollTop + below, behavior })
  else if (above > 0) ul.scrollTo({ top: ul.scrollTop - above, behavior })
}
watch(() => [props.selected, props.entries.length], () => nextTick(() => keepInView('smooth')))
// A list that was hidden (the chat tab on phones) or changed shape catches up at once
let ro: ResizeObserver | undefined
watch(list, (el) => {
  ro?.disconnect()
  if (!el) return
  ro ??= new ResizeObserver(() => keepInView('instant'))
  ro.observe(el)
})
onBeforeUnmount(() => ro?.disconnect())

/* ---------- The steps list's edge ---------- */
const listW = ref<number>()
function clamp(v: number) {
  return Math.min(360, Math.max(180, v))
}
function drag(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const list = el.parentElement!.querySelector('.caw-logs__list') as HTMLElement
  const scale = list.getBoundingClientRect().width / (list.offsetWidth || 1)
  const x0 = e.clientX
  const w0 = list.offsetWidth
  const move = (ev: PointerEvent) => (listW.value = clamp(w0 + (ev.clientX - x0) / scale))
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
}
function key(e: KeyboardEvent) {
  const now = listW.value ?? 232
  const n = e.shiftKey ? 40 : 10
  const next = e.key === 'ArrowLeft' ? now - n : e.key === 'ArrowRight' ? now + n : e.key === 'Home' ? 180 : e.key === 'End' ? 360 : undefined
  if (next === undefined) return
  e.preventDefault()
  listW.value = clamp(next)
}
</script>

<template>
  <div class="caw-logs" role="region" aria-label="Logs" :data-folded="folded || undefined" :style="{ '--caw-list': `${listW ?? 232}px` }">
    <aside class="caw-logs__list">
      <header class="caw-logs__head">
        <button type="button" class="caw-logs__toggle" :aria-expanded="!folded" @click="emit('update:folded', !folded)">
          <UIcon name="i-hugeicons-arrow-down-01" class="caw-logs__chev size-3.5" />Logs
        </button>
        <span v-if="mode && !loading" class="caw-chip" :data-status="mode === 'live' ? 'live' : undefined">{{ mode === 'live' ? 'Live' : 'Sample data' }}</span>
      </header>
      <div v-if="loading" class="flex flex-col gap-3 px-3.5 pt-[15px]" aria-hidden="true">
        <Skeleton :width="120" :height="7" :radius="4" />
        <Skeleton :width="90" :height="7" :radius="4" />
        <Skeleton :width="140" :height="7" :radius="4" />
      </div>
      <p v-else-if="!status" class="caw-logs__none">
        No runs yet. Test workflow runs it with sample rows.
      </p>
      <template v-else>
        <p class="caw-logs__status" :data-status="status.kind" role="status">
          <Spinner v-if="status.kind === 'running'" :size="12" />
          <UIcon v-else :name="status.kind === 'warn' ? 'i-hugeicons-alert-02' : 'i-hugeicons-tick-02'" class="size-3 shrink-0" />
          {{ status.text }}
        </p>
        <ul ref="list" class="caw-logs__steps">
          <template v-for="r in rows" :key="r.id">
            <li v-if="r.kind === 'group'" class="caw-logs__group" aria-hidden="true">
              <span class="caw-tag" :data-tone="r.tone" dir="auto" :title="r.label">{{ r.label }}</span>
            </li>
            <li v-else>
              <button type="button" :aria-pressed="selected === r.id" :data-state="states[r.id]" @click="emit('select', r.id)">
                <span class="caw-tile">
                  <PixelMark v-if="step(r.id).mark" :cells="step(r.id).mark" color="rgba(77, 141, 255, 0.85)" />
                  <UIcon v-else :name="step(r.id).icon!" class="size-[13px]" />
                </span>
                <span class="min-w-0 flex-1 truncate text-start" dir="auto" :title="step(r.id).name">{{ step(r.id).name }}</span>
                <small class="caw-num">
                  <Spinner v-if="states[r.id] === 'running'" :size="12" />
                  <UIcon v-else-if="states[r.id] === 'warn'" name="i-hugeicons-alert-02" class="size-3 text-(--caw-warn)" />
                  <template v-else-if="runs[r.id] && states[r.id] === 'done'">{{ runs[r.id]!.ms }}</template>
                </small>
              </button>
            </li>
          </template>
        </ul>
      </template>
    </aside>
    <div
      class="caw-split caw-split--list"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label="Resize the steps list"
      :aria-valuenow="listW ?? 232"
      aria-valuemin="180"
      aria-valuemax="360"
      @pointerdown="drag"
      @dblclick="listW = undefined"
      @keydown="key"
    />

    <div class="caw-data">
      <header class="caw-data__head">
        <b dir="auto" :title="current?.name ?? 'Output'">{{ current?.name ?? 'Output' }}</b>
        <button v-if="current?.sheet && !loading" type="button" class="caw-sheetlink" aria-haspopup="dialog" @click="emit('openSheet', $event.currentTarget as HTMLElement)">
          <UIcon :name="SHEETS_ICON" class="size-[13px]" />{{ FLOW_SHEET }}
        </button>
        <span class="caw-seg" role="tablist" aria-label="Data">
          <button type="button" role="tab" :aria-selected="tab === 'input'" @click="tab = 'input'">Input</button>
          <button type="button" role="tab" :aria-selected="tab === 'output'" @click="tab = 'output'">Output</button>
        </span>
        <span v-if="count && !loading" class="caw-num caw-data__count">{{ count }}</span>
      </header>
      <div v-if="loading" class="flex flex-col gap-3 px-3.5 pt-[15px]" aria-hidden="true">
        <Skeleton :width="260" :height="7" :radius="4" />
        <Skeleton :width="220" :height="7" :radius="4" />
        <Skeleton :width="240" :height="7" :radius="4" />
      </div>
      <div v-else class="caw-data__body" tabindex="0" role="region" :aria-label="`${current?.name ?? 'Step'} – ${tab}`">
        <p v-if="typeof data === 'string'" class="caw-data__none">
          {{ data }}
        </p>
        <table v-else class="caw-table">
          <thead>
            <tr>
              <th v-for="c in data.cols" :key="c" scope="col">
                {{ c }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in data.rows" :key="i">
              <td v-for="(cell, j) in row" :key="j" :data-col="data.cols[j]" :title="cell" dir="auto">
                <span v-if="CHIP_COLS.includes(data.cols[j]!)" class="caw-chip" :data-status="CHIP_STATUS[cell]">{{ cell }}</span>
                <span v-else-if="cell === PLACEHOLDER" class="caw-placeholder">{{ cell }}</span>
                <template v-else>
                  {{ cell }}
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style>
.caw-logs {
  --caw-list: 232px;
  position: relative;
  display: grid;
  grid-template-columns: var(--caw-list) minmax(0, 1fr);
  height: 100%;
  overflow: hidden;
  background: var(--as-card);
  box-shadow: inset 0 0.5px 0 var(--as-line-strong);
}
.caw-logs__list {
  display: flex;
  flex-direction: column;
  min-height: 0;
  box-shadow: inset -0.5px 0 0 var(--as-line);
}
.caw-logs__head,
.caw-data__head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  height: 40px;
  box-shadow: inset 0 -0.5px 0 var(--as-line);
}
.caw-logs__head {
  padding: 0 10px 0 8px;
}
.caw-logs__toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 6px;
  border-radius: 6px;
  color: var(--as-strong);
  font-weight: 500;
}
.caw-logs__toggle:hover {
  background: var(--as-hover);
}
.caw-logs__chev {
  color: var(--as-muted);
  transition: transform 200ms var(--as-ease);
}
.caw-logs[data-folded] .caw-logs__chev {
  transform: rotate(-90deg);
}
.caw-logs__none,
.caw-data__none {
  margin: 0;
  padding: 12px 14px;
  color: var(--as-muted);
  font-size: 12px;
  line-height: 18px;
}
.caw-logs__status {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 10px 14px 4px;
  color: var(--as-muted);
  font-size: 12px;
}
.caw-logs__status[data-status="success"] .iconify {
  color: var(--caw-good);
}
.caw-logs__status[data-status="warn"] {
  color: var(--caw-warn);
}
.caw-logs__steps {
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 8px 6px 10px;
  overflow-y: auto;
  list-style: none;
}
.caw-logs__group {
  display: flex;
  height: 34px;
  padding: 10px 6px 4px;
}
.caw-logs__steps button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 34px;
  padding: 0 8px 0 6px;
  border-radius: 6px;
  color: var(--as-ink);
  animation: cwl-rise 220ms var(--as-ease) backwards;
}
.caw-logs__steps button:hover {
  background: var(--as-hover);
}
.caw-logs__steps button[aria-pressed="true"] {
  background: var(--as-chip);
}
.caw-logs__steps button:focus-visible,
.caw-logs__toggle:focus-visible,
.caw-seg button:focus-visible,
.caw-sheetlink:focus-visible,
.caw-data__body:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -2px;
}
.caw-num {
  display: grid;
  flex-shrink: 0;
  align-items: center;
  color: var(--as-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.caw-data {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.caw-data__head {
  padding: 0 12px 0 14px;
}
.caw-data__head > b {
  overflow: hidden;
  color: var(--as-strong);
  font-weight: 500;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.caw-sheetlink {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px 0 6px;
  border-radius: 6px;
  background: var(--as-chip);
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
}
.caw-sheetlink:hover {
  background: var(--as-select);
}
.caw-seg {
  display: flex;
  gap: 2px;
  margin-left: auto;
}
.caw-seg button {
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 12px;
}
.caw-seg button[aria-selected="true"] {
  background: var(--as-chip);
  color: var(--as-strong);
  font-weight: 500;
}
.caw-data__count {
  display: block;
  margin-left: 6px;
}
.caw-data__body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.caw-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  line-height: 18px;
}
.caw-table th {
  position: sticky;
  top: 0;
  height: 32px;
  padding: 0 12px;
  background: var(--as-card);
  box-shadow: inset 0 -0.5px 0 var(--as-line);
  color: var(--as-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 500;
  text-align: start;
  white-space: nowrap;
}
.caw-table td {
  max-width: 420px;
  height: 40px;
  padding: 0 12px;
  overflow: hidden;
  box-shadow: inset 0 -0.5px 0 var(--as-line);
  color: var(--as-ink);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.caw-placeholder {
  color: var(--caw-warn);
  font-style: italic;
}
.caw-table th:first-child,
.caw-table td:first-child {
  padding-left: 14px;
}
.caw-split {
  position: absolute;
  z-index: 4;
}
.caw-split--list {
  top: 0;
  bottom: 0;
  left: calc(var(--caw-list) - 6px);
  width: 12px;
  cursor: col-resize;
}
.caw-split::after {
  content: "";
  position: absolute;
  background: transparent;
  transition: background-color 150ms;
}
.caw-split--list::after {
  top: 0;
  bottom: 0;
  left: 5.5px;
  width: 1px;
}
.caw-split:hover::after,
.caw-split:focus-visible::after {
  background: var(--as-edge-active);
}
.caw-split:focus-visible {
  outline: none;
}
/* A narrow work area: the steps become a row of chips above the step's data */
@container caw-work (max-width: 620px) {
  .caw-logs {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .caw-logs__list {
    box-shadow: none;
  }
  .caw-split--list,
  .caw-logs__status,
  .caw-logs__group {
    display: none;
  }
  .caw-logs__steps {
    display: flex;
    flex: none;
    gap: 2px;
    padding: 0 6px 6px;
    overflow: auto hidden;
    scrollbar-width: none;
  }
  .caw-logs__steps > li {
    flex: none;
    width: 180px;
  }
  /* The time or warning follows the name instead of sitting at the far end */
  .caw-logs__steps button > .truncate {
    flex: 0 1 auto;
  }
}
@keyframes cwl-rise {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .caw-logs__steps button,
  .caw-logs__chev {
    animation: none;
    transition: none;
  }
}
</style>
