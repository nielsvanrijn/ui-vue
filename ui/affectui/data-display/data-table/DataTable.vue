<script lang="ts">
export type TagTone = 'blue' | 'violet' | 'pink' | 'green' | 'amber' | 'gray'
export type DataColumnType = 'title' | 'tag' | 'link' | 'number' | 'text'
export type DataValue = string | number | null | undefined

export interface DataColumn {
  key: string
  label: string
  /** Iconify name in front of the label */
  icon?: string
  /** Width in px */
  width?: number
  type?: DataColumnType
  /** false locks just this column */
  editable?: boolean
  /** Tag choices – defaults to the tags already in the column */
  options?: string[]
  /** Number format – grouped digits with a real minus sign by default */
  format?: Intl.NumberFormatOptions | ((value: number) => string)
}

export interface DataRow {
  id: string
  /** Iconify name before the title – or use the logo slot */
  logo?: string
  [key: string]: DataValue
}

interface Cell { r: number, c: number }

const TONES: Record<TagTone, string> = {
  blue: 'bg-sky-500/10 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300',
  violet: 'bg-violet-500/10 text-violet-600 dark:bg-violet-500/25 dark:text-violet-300',
  pink: 'bg-pink-500/10 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300',
  green: 'bg-green-500/10 text-green-700 dark:bg-green-500/20 dark:text-green-300',
  amber: 'bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  gray: 'bg-neutral-500/10 text-neutral-600 dark:bg-neutral-500/20 dark:text-neutral-300',
}

function letter(i: number) {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

function formatNumber(v: number, format?: DataColumn['format']) {
  if (typeof format === 'function') return format(v)
  return new Intl.NumberFormat('en-US', format).format(v).replace('-', '−')
}

function parseNumber(s: string): number | null {
  const t = s.trim().replace(/[−–]/g, '-').replace(/[,\s]/g, '')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

function compare(a: DataValue, b: DataValue) {
  const ea = a == null || a === ''
  const eb = b == null || b === ''
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  const da = Date.parse(String(a))
  const db = Date.parse(String(b))
  if (!Number.isNaN(da) && !Number.isNaN(db) && Number.isNaN(Number(a))) return da - db
  return String(a).localeCompare(String(b), undefined, { numeric: true })
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<{
  /** Heading in the title row, also the grid's accessible name */
  title: string
  /** Iconify name in front of the heading */
  icon?: string
  columns: DataColumn[]
  /** Starting rows */
  rows: DataRow[]
  tagTones?: Record<string, TagTone>
  /** false keeps selection and copy, but turns off editing, paste, delete and Add row */
  editable?: boolean
}>(), { editable: true })

const emit = defineEmits<{
  'rows-change': [rows: DataRow[]]
  'selection-change': [ids: string[]]
}>()
defineSlots<{
  icon?: () => unknown
  logo?: (p: { row: DataRow }) => unknown
}>()

const uid = useId()
const data = ref<DataRow[]>(props.rows.map(r => ({ ...r })))
watch(() => props.rows, (r) => {
  data.value = r.map(x => ({ ...x }))
  undoStack.value = []
  redoStack.value = []
})

// Sorting maps display rows to data rows
const sort = ref<{ key: string, dir: 'asc' | 'desc' } | null>(null)
const order = computed(() => {
  const idx = data.value.map((_, i) => i)
  const s = sort.value
  if (!s) return idx
  return idx.sort((a, b) => {
    const d = compare(data.value[a]![s.key], data.value[b]![s.key])
    return s.dir === 'asc' ? d : -d
  })
})
const view = computed(() => order.value.map(i => data.value[i]!))
function toggleSort(key: string) {
  const s = sort.value
  sort.value = !s || s.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null
}

// Selection: anchor plus the moving end, in display coordinates
const anchor = ref<Cell | null>(null)
const focus = ref<Cell | null>(null)
const range = computed(() => {
  if (!anchor.value || !focus.value) return null
  return {
    r0: Math.min(anchor.value.r, focus.value.r),
    r1: Math.max(anchor.value.r, focus.value.r),
    c0: Math.min(anchor.value.c, focus.value.c),
    c1: Math.max(anchor.value.c, focus.value.c),
  }
})
const inRange = (r: number, c: number) => !!range.value && r >= range.value.r0 && r <= range.value.r1 && c >= range.value.c0 && c <= range.value.c1
const isFocus = (r: number, c: number) => focus.value?.r === r && focus.value?.c === c
const multi = computed(() => !!range.value && (range.value.r0 !== range.value.r1 || range.value.c0 !== range.value.c1))
const status = computed(() => {
  if (!range.value || !focus.value) return ''
  if (!multi.value) return `${letter(focus.value.c)}${focus.value.r + 1}`
  let n = 0
  for (let r = range.value.r0; r <= range.value.r1; r++) {
    for (let c = range.value.c0; c <= range.value.c1; c++) {
      const v = view.value[r]?.[props.columns[c]!.key]
      if (v != null && v !== '') n++
    }
  }
  return `${n} ${n === 1 ? 'value' : 'values'}`
})

function select(cell: Cell, extend = false) {
  const r = Math.max(0, Math.min(view.value.length - 1, cell.r))
  const c = Math.max(0, Math.min(props.columns.length - 1, cell.c))
  if (view.value.length === 0) return
  focus.value = { r, c }
  if (!extend || !anchor.value) anchor.value = { r, c }
}

// Checked rows
const checked = ref(new Set<string>())
const allChecked = computed(() => data.value.length > 0 && data.value.every(r => checked.value.has(r.id)))
const someChecked = computed(() => checked.value.size > 0 && !allChecked.value)
function setChecked(next: Set<string>) {
  checked.value = next
  emit('selection-change', data.value.filter(r => next.has(r.id)).map(r => r.id))
}
function toggleRow(id: string) {
  const next = new Set(checked.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  setChecked(next)
}
function toggleAll() {
  setChecked(allChecked.value ? new Set() : new Set(data.value.map(r => r.id)))
}

// History
const undoStack = ref<DataRow[][]>([])
const redoStack = ref<DataRow[][]>([])
const snapshot = () => data.value.map(r => ({ ...r }))
function commit(mutate: (rows: DataRow[]) => void) {
  const before = snapshot()
  const next = snapshot()
  mutate(next)
  if (JSON.stringify(before) === JSON.stringify(next)) return
  undoStack.value = [...undoStack.value.slice(-99), before]
  redoStack.value = []
  data.value = next
  emit('rows-change', snapshot())
}
function undo() {
  const prev = undoStack.value.at(-1)
  if (!prev) return
  redoStack.value = [...redoStack.value, snapshot()]
  undoStack.value = undoStack.value.slice(0, -1)
  data.value = prev
  afterHistory()
}
function redo() {
  const next = redoStack.value.at(-1)
  if (!next) return
  undoStack.value = [...undoStack.value, snapshot()]
  redoStack.value = redoStack.value.slice(0, -1)
  data.value = next
  afterHistory()
}
function afterHistory() {
  emit('rows-change', snapshot())
  const ids = new Set(data.value.map(r => r.id))
  if ([...checked.value].some(id => !ids.has(id))) setChecked(new Set([...checked.value].filter(id => ids.has(id))))
  if (focus.value) select(focus.value, true)
}

const canEdit = (c: number) => props.editable && props.columns[c]?.editable !== false

function setCells(cells: { r: number, c: number, v: DataValue }[]) {
  commit((rows) => {
    for (const { r, c, v } of cells) {
      const row = rows[order.value[r]!]
      const col = props.columns[c]
      if (!row || !col || !canEdit(c)) continue
      row[col.key] = col.type === 'number' && typeof v === 'string' ? (parseNumber(v) ?? (v.trim() ? v : null)) : v
    }
  })
}

// Editing
const editing = ref<Cell | null>(null)
const draft = ref('')
const input = ref<HTMLInputElement[]>()
const grid = ref<HTMLElement>()
const tagCell = ref<HTMLElement | null>(null)
const picker = ref<{ top: number, left: number, width: number } | null>(null)
const pickIndex = ref(0)

const colOptions = (c: number) => {
  const col = props.columns[c]!
  if (col.options?.length) return col.options
  return [...new Set(data.value.map(r => r[col.key]).filter((v): v is string | number => v != null && v !== '').map(String))]
}

function startEdit(seed?: string) {
  const f = focus.value
  if (!f || !canEdit(f.c) || !view.value[f.r]) return
  const col = props.columns[f.c]!
  anchor.value = { ...f }
  editing.value = { ...f }
  const current = view.value[f.r]![col.key]
  if (col.type === 'tag') {
    const opts = colOptions(f.c)
    const at = seed ? opts.findIndex(o => o.toLowerCase().startsWith(seed.toLowerCase())) : opts.indexOf(String(current ?? ''))
    pickIndex.value = Math.max(0, at)
    const el = grid.value?.querySelector<HTMLElement>(`#${CSS.escape(cellId(f.r, f.c))}`)
    const rect = el?.getBoundingClientRect()
    picker.value = rect ? { top: rect.top + 4, left: rect.left + 6, width: Math.max(160, rect.width - 12) } : null
    return
  }
  draft.value = seed ?? (current == null ? '' : String(current))
  nextTick(() => {
    const el = input.value?.[0]
    el?.focus()
    if (seed == null) el?.select()
  })
}

function endEdit(save: boolean, move?: 'down' | 'right' | 'left') {
  const e = editing.value
  if (!e) return
  const col = props.columns[e.c]!
  if (save && col.type !== 'tag') setCells([{ r: e.r, c: e.c, v: draft.value.trim() === '' ? null : draft.value }])
  editing.value = null
  picker.value = null
  if (move === 'down') select({ r: e.r + 1, c: e.c })
  else if (move === 'right') select({ r: e.r, c: e.c + 1 })
  else if (move === 'left') select({ r: e.r, c: e.c - 1 })
  nextTick(() => grid.value?.focus({ preventScroll: true }))
}

function pickTag(value: string) {
  const e = editing.value
  if (!e) return
  setCells([{ r: e.r, c: e.c, v: value }])
  endEdit(false)
}

function onInputKey(ev: KeyboardEvent) {
  if (ev.key === 'Enter') {
    ev.preventDefault()
    endEdit(true, 'down')
  }
  else if (ev.key === 'Tab') {
    ev.preventDefault()
    endEdit(true, ev.shiftKey ? 'left' : 'right')
  }
  else if (ev.key === 'Escape') {
    ev.preventDefault()
    endEdit(false)
  }
}

// Grid keyboard
function onKey(ev: KeyboardEvent) {
  if (editing.value) {
    if (!picker.value) return
    const opts = colOptions(editing.value.c)
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault()
      pickIndex.value = (pickIndex.value + (ev.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length
    }
    else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault()
      if (opts[pickIndex.value] != null) pickTag(opts[pickIndex.value]!)
    }
    else if (ev.key === 'Escape' || ev.key === 'Tab') {
      ev.preventDefault()
      endEdit(false)
    }
    return
  }
  const mod = ev.metaKey || ev.ctrlKey
  const f = focus.value ?? { r: 0, c: 0 }
  const lastR = view.value.length - 1
  const lastC = props.columns.length - 1
  const arrows: Record<string, Cell> = {
    ArrowUp: { r: mod ? 0 : f.r - 1, c: f.c },
    ArrowDown: { r: mod ? lastR : f.r + 1, c: f.c },
    ArrowLeft: { r: f.r, c: mod ? 0 : f.c - 1 },
    ArrowRight: { r: f.r, c: mod ? lastC : f.c + 1 },
  }
  if (arrows[ev.key]) {
    ev.preventDefault()
    if (!focus.value) return select({ r: 0, c: 0 })
    return select(arrows[ev.key]!, ev.shiftKey)
  }
  if (ev.key === 'Tab') {
    if (!focus.value) return
    const next = ev.shiftKey ? f.c - 1 : f.c + 1
    if (next < 0 || next > lastC) return
    ev.preventDefault()
    return select({ r: f.r, c: next })
  }
  if (mod && ev.key.toLowerCase() === 'z') {
    ev.preventDefault()
    if (!props.editable) return
    return ev.shiftKey ? redo() : undo()
  }
  if (mod && ev.key.toLowerCase() === 'y') {
    ev.preventDefault()
    return props.editable && redo()
  }
  if (mod && ev.key.toLowerCase() === 'a') {
    ev.preventDefault()
    anchor.value = { r: 0, c: 0 }
    focus.value = { r: lastR, c: lastC }
    return
  }
  if (!focus.value) return
  if (ev.key === 'Enter' || ev.key === 'F2') {
    ev.preventDefault()
    return startEdit()
  }
  if (ev.key === 'Escape') {
    if (multi.value) {
      ev.preventDefault()
      anchor.value = { ...focus.value }
    }
    return
  }
  if (ev.key === 'Delete' || ev.key === 'Backspace') {
    ev.preventDefault()
    return clearRange()
  }
  if (ev.key.length === 1 && !mod && !ev.altKey) {
    ev.preventDefault()
    startEdit(ev.key === ' ' ? undefined : ev.key)
  }
}

function rangeCells() {
  const g = range.value
  if (!g) return []
  const out: { r: number, c: number }[] = []
  for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) out.push({ r, c })
  return out
}
function clearRange() {
  if (!props.editable) return
  setCells(rangeCells().map(x => ({ ...x, v: null })))
}

function toTsv() {
  const g = range.value
  if (!g) return ''
  const lines: string[] = []
  for (let r = g.r0; r <= g.r1; r++) {
    const vals: string[] = []
    for (let c = g.c0; c <= g.c1; c++) {
      const v = view.value[r]?.[props.columns[c]!.key]
      vals.push(v == null ? '' : String(v).replace(/[\t\n]/g, ' '))
    }
    lines.push(vals.join('\t'))
  }
  return lines.join('\n')
}
function onCopy(ev: ClipboardEvent) {
  if (editing.value || !range.value) return
  ev.preventDefault()
  ev.clipboardData?.setData('text/plain', toTsv())
}
function onCut(ev: ClipboardEvent) {
  if (editing.value || !range.value) return
  onCopy(ev)
  clearRange()
}
function onPaste(ev: ClipboardEvent) {
  if (editing.value || !range.value || !props.editable) return
  const text = ev.clipboardData?.getData('text/plain')
  if (text == null) return
  ev.preventDefault()
  const grid2 = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t'))
  const g = range.value
  const one = grid2.length === 1 && grid2[0]!.length === 1
  const cells: { r: number, c: number, v: DataValue }[] = []
  // A single value fills the whole range, like a spreadsheet
  if (one) for (const x of rangeCells()) cells.push({ ...x, v: grid2[0]![0]! })
  else {
    grid2.forEach((line, i) => line.forEach((v, j) => {
      const r = g.r0 + i
      const c = g.c0 + j
      if (r < view.value.length && c < props.columns.length) cells.push({ r, c, v: v === '' ? null : v })
    }))
    focus.value = { r: Math.min(view.value.length - 1, g.r0 + grid2.length - 1), c: Math.min(props.columns.length - 1, g.c0 + grid2[0]!.length - 1) }
    anchor.value = { r: g.r0, c: g.c0 }
  }
  setCells(cells)
}

// Pointer
let dragging = false
function onCellDown(ev: MouseEvent, r: number, c: number) {
  if (ev.button !== 0) return
  if (editing.value && !(editing.value.r === r && editing.value.c === c)) endEdit(true)
  if (editing.value) return
  select({ r, c }, ev.shiftKey)
  dragging = true
  grid.value?.focus({ preventScroll: true })
  ev.preventDefault()
}
function onCellEnter(r: number, c: number) {
  if (dragging) select({ r, c }, true)
}
function onCellDbl(r: number, c: number) {
  select({ r, c })
  startEdit()
}
const stopDrag = () => (dragging = false)

function onOutside(ev: PointerEvent) {
  const t = ev.target as Node
  if (root.value?.contains(t) || pickerEl.value?.contains(t)) return
  if (editing.value) endEdit(true)
  anchor.value = null
  focus.value = null
}
const root = ref<HTMLElement>()
const pickerEl = ref<HTMLElement>()
function onScroll() {
  if (picker.value) endEdit(false)
}
onMounted(() => {
  window.addEventListener('mouseup', stopDrag)
  document.addEventListener('pointerdown', onOutside)
  window.addEventListener('scroll', onScroll, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('mouseup', stopDrag)
  document.removeEventListener('pointerdown', onOutside)
  window.removeEventListener('scroll', onScroll, true)
})

function addRow() {
  const id = `row-${Date.now().toString(36)}`
  commit(rows => rows.push({ id }))
  nextTick(() => {
    const r = view.value.findIndex(x => x.id === id)
    const c = Math.max(0, props.columns.findIndex(x => x.type === 'title'))
    select({ r, c })
    grid.value?.focus({ preventScroll: true })
    startEdit()
  })
}
function deleteChecked() {
  const ids = checked.value
  commit(rows => rows.splice(0, rows.length, ...rows.filter(r => !ids.has(r.id))))
  setChecked(new Set())
  anchor.value = null
  focus.value = null
}

const cellId = (r: number, c: number) => `${uid}-c${r}-${c}`
const activeId = computed(() => (focus.value ? cellId(focus.value.r, focus.value.c) : undefined))
const minWidth = computed(() => 42 + props.columns.reduce((s, c) => s + (c.width ?? 150), 0))
const tone = (v: DataValue) => TONES[props.tagTones?.[String(v)] ?? 'gray']
const sortLabel = (key: string) => (sort.value?.key === key ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : 'none')
const display = (col: DataColumn, v: DataValue) => (v == null || v === '' ? '' : col.type === 'number' && typeof v === 'number' ? formatNumber(v, col.format) : String(v))
const href = (v: DataValue) => {
  const s = String(v ?? '')
  return /^https?:\/\//.test(s) ? s : `https://${s}`
}
const footerHint = computed(() => (props.editable ? 'Double-click a cell to edit' : 'Select cells to copy'))
const COLS = computed(() => props.columns.map((c, i) => ({ ...c, i })))
</script>

<template>
  <div ref="root" class="dtc w-full min-w-0 overflow-hidden rounded-[14px] bg-default text-[13px]/5 text-default shadow-xs ring ring-default">
    <!-- Title row -->
    <div class="flex h-[60px] items-center gap-3 border-b border-default pr-3.5 pl-[26px]">
      <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
        <slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-4 text-highlighted" />
        </slot>
      </span>
      <h3 :id="`${uid}-title`" class="m-0 min-w-0 flex-1 truncate text-[15px]/6 font-medium text-highlighted">
        {{ title }}
      </h3>
      <template v-if="editable">
        <button type="button" class="dtc-icon" aria-label="Undo" aria-keyshortcuts="Meta+Z Control+Z" :disabled="!undoStack.length" @click="undo">
          <UIcon name="i-lucide-undo-2" class="size-4" />
        </button>
        <button type="button" class="dtc-icon" aria-label="Redo" aria-keyshortcuts="Meta+Shift+Z Control+Shift+Z" :disabled="!redoStack.length" @click="redo">
          <UIcon name="i-lucide-redo-2" class="size-4" />
        </button>
      </template>
    </div>

    <div class="overflow-x-auto">
      <table
        ref="grid"
        role="grid"
        tabindex="0"
        class="w-full table-fixed border-collapse outline-none"
        :style="{ minWidth: `${minWidth}px` }"
        :aria-labelledby="`${uid}-title`"
        aria-multiselectable="true"
        :aria-activedescendant="editing ? undefined : activeId"
        :aria-rowcount="view.length + 1"
        @keydown="onKey"
        @copy="onCopy"
        @cut="onCut"
        @paste="onPaste"
      >
        <colgroup>
          <col style="width: 42px">
          <col v-for="col in columns" :key="col.key" :style="col.width ? { width: `${col.width}px` } : undefined">
        </colgroup>
        <thead>
          <tr class="h-9 border-b border-default">
            <th class="p-0 text-left font-normal">
              <label class="dtc-check-hit">
                <input
                  type="checkbox"
                  class="peer sr-only"
                  :checked="allChecked"
                  :indeterminate="someChecked"
                  aria-label="Select all rows"
                  @change="toggleAll"
                >
                <span class="dtc-check" :data-state="allChecked ? 'on' : someChecked ? 'mixed' : 'off'" aria-hidden="true">
                  <UIcon v-if="allChecked" name="i-lucide-check" class="dtc-pop size-3" />
                  <UIcon v-else-if="someChecked" name="i-lucide-minus" class="dtc-pop size-3" />
                </span>
              </label>
            </th>
            <th
              v-for="col in COLS"
              :key="col.key"
              role="columnheader"
              :aria-sort="sortLabel(col.key)"
              class="px-1.5 text-left font-normal"
            >
              <button
                type="button"
                class="group flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-1.5 text-xs font-medium text-muted transition-colors hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                :class="sort?.key === col.key && 'text-highlighted'"
                @click="toggleSort(col.key)"
              >
                <UIcon v-if="col.icon" :name="col.icon" class="size-3.5 shrink-0 text-dimmed" />
                <span class="truncate">{{ col.label }}</span>
                <UIcon
                  name="i-lucide-arrow-up"
                  class="dtc-arrow ml-auto size-3 shrink-0 text-blue-500"
                  :class="[sort?.key === col.key ? 'opacity-100' : 'opacity-0', sort?.key === col.key && sort.dir === 'desc' && 'rotate-180']"
                />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, r) in view"
            :key="row.id"
            class="h-10 border-b border-default"
            :class="checked.has(row.id) ? 'bg-blue-500/6 dark:bg-blue-500/12' : focus?.r === r && 'bg-muted/60'"
            :aria-rowindex="r + 2"
            :aria-selected="checked.has(row.id)"
          >
            <td class="p-0">
              <label class="dtc-check-hit">
                <input type="checkbox" class="peer sr-only" :checked="checked.has(row.id)" :aria-label="`Select ${row[columns.find(c => c.type === 'title')?.key ?? columns[0]!.key] ?? 'row'}`" @change="toggleRow(row.id)">
                <span class="dtc-check" :data-state="checked.has(row.id) ? 'on' : 'off'" aria-hidden="true">
                  <UIcon v-if="checked.has(row.id)" name="i-lucide-check" class="dtc-pop size-3" />
                </span>
              </label>
            </td>
            <td
              v-for="col in COLS"
              :id="cellId(r, col.i)"
              :key="col.key"
              role="gridcell"
              class="relative p-0 select-none"
              :class="inRange(r, col.i) && multi && !isFocus(r, col.i) && 'bg-blue-500/6 dark:bg-blue-500/12'"
              :aria-selected="inRange(r, col.i)"
              :aria-readonly="!canEdit(col.i) || undefined"
              @mousedown="onCellDown($event, r, col.i)"
              @mouseenter="onCellEnter(r, col.i)"
              @dblclick="onCellDbl(r, col.i)"
            >
              <input
                v-if="editing && editing.r === r && editing.c === col.i && col.type !== 'tag'"
                ref="input"
                v-model="draft"
                class="absolute inset-0 z-10 h-full w-full rounded-[3px] bg-default px-[13px] text-[13px] text-highlighted outline-none ring-2 ring-blue-500 ring-inset"
                :inputmode="col.type === 'number' ? 'decimal' : undefined"
                :aria-label="col.label"
                @keydown.stop="onInputKey"
                @blur="endEdit(true)"
              >
              <div class="flex h-10 min-w-0 items-center gap-2 px-[13px]" :class="col.type === 'number' && 'justify-end tabular-nums'">
                <template v-if="col.type === 'title'">
                  <span v-if="row.logo || $slots.logo" class="grid size-5 shrink-0 place-items-center">
                    <slot name="logo" :row="row">
                      <UIcon :name="row.logo!" class="size-4.5" />
                    </slot>
                  </span>
                  <span class="truncate font-medium text-highlighted" :title="display(col, row[col.key])">{{ display(col, row[col.key]) }}</span>
                </template>
                <span
                  v-else-if="col.type === 'tag' && row[col.key] != null && row[col.key] !== ''"
                  class="inline-flex h-5 max-w-full items-center truncate rounded-md px-1.5 text-xs/5 font-medium"
                  :class="tone(row[col.key])"
                >{{ row[col.key] }}</span>
                <a
                  v-else-if="col.type === 'link' && row[col.key]"
                  :href="href(row[col.key])"
                  target="_blank"
                  rel="noopener noreferrer"
                  tabindex="-1"
                  class="dtc-link truncate text-muted hover:text-highlighted"
                  title="⌘-click to open"
                  @click="!($event.metaKey || $event.ctrlKey) && $event.preventDefault()"
                >{{ row[col.key] }}</a>
                <span v-else class="truncate text-muted" :title="display(col, row[col.key])">{{ display(col, row[col.key]) }}</span>
              </div>
              <span v-if="isFocus(r, col.i) && !(editing && col.type !== 'tag')" class="pointer-events-none absolute inset-0 rounded-[3px] ring-2 ring-blue-500 ring-inset" aria-hidden="true" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Footer -->
    <div class="flex h-11 items-center gap-5 pr-5 pl-[18px]">
      <template v-if="checked.size">
        <span class="pl-1.5 text-[13px] text-highlighted">{{ checked.size }} selected</span>
        <button v-if="editable" type="button" class="dtc-foot text-error" @click="deleteChecked">
          <UIcon name="i-lucide-trash-2" class="size-4" />Delete
        </button>
        <button type="button" class="dtc-foot text-muted hover:text-highlighted" @click="setChecked(new Set())">
          Clear
        </button>
      </template>
      <button v-else-if="editable" type="button" class="dtc-foot text-muted hover:text-highlighted" @click="addRow">
        <UIcon name="i-lucide-plus" class="size-4" />Add row
      </button>
      <span class="ml-auto truncate text-xs text-dimmed tabular-nums" aria-live="polite">{{ status || footerHint }}</span>
    </div>

    <Teleport to="body">
      <Transition name="dtc-drop">
        <div
          v-if="picker && editing"
          ref="pickerEl"
          role="listbox"
          :aria-label="columns[editing.c]?.label"
          class="dtc fixed z-50 rounded-xl bg-default p-1 shadow-lg ring ring-default"
          :style="{ top: `${picker.top}px`, left: `${picker.left}px`, width: `${picker.width}px` }"
        >
          <div
            v-for="(opt, i) in colOptions(editing.c)"
            :key="opt"
            role="option"
            :aria-selected="String(view[editing.r]?.[columns[editing.c]!.key] ?? '') === opt"
            class="flex h-[34px] cursor-pointer items-center gap-2 rounded-lg px-1.5"
            :class="i === pickIndex && 'bg-elevated'"
            @mouseenter="pickIndex = i"
            @mousedown.prevent="pickTag(opt)"
          >
            <span class="inline-flex h-5 items-center truncate rounded-md px-1.5 text-xs/5 font-medium" :class="tone(opt)">{{ opt }}</span>
            <UIcon
              v-if="String(view[editing.r]?.[columns[editing.c]!.key] ?? '') === opt"
              name="i-lucide-check"
              class="ml-auto size-3.5 shrink-0 text-blue-500"
            />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style>
.dtc-icon {
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.5rem;
  color: var(--ui-text-muted);
  transition: background-color 150ms, color 150ms;
}
.dtc-icon:hover:not(:disabled) { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.dtc-icon:disabled { color: var(--ui-text-dimmed); opacity: 0.6; }
.dtc-icon:focus-visible,
.dtc-foot:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.dtc-foot {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 1.75rem;
  border-radius: 0.375rem;
  font-size: 13px;
  font-weight: 500;
  transition: color 150ms;
}
.dtc-link {
  text-decoration: underline;
  text-decoration-color: var(--ui-border-accented);
  text-underline-offset: 5px;
  padding: 3px 0 4px;
}
.dtc-check-hit {
  display: grid;
  place-items: center;
  width: 42px;
  height: 2.25rem;
  cursor: pointer;
}
.dtc-check {
  display: grid;
  place-items: center;
  width: 15px;
  height: 15px;
  border-radius: 4px;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  color: var(--ui-bg);
  transition: background-color 150ms, box-shadow 150ms;
}
.dtc-check[data-state='on'],
.dtc-check[data-state='mixed'] { background: var(--ui-bg-inverted); box-shadow: none; }
.peer:focus-visible + .dtc-check { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.dtc-pop { animation: dtc-pop 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.dtc-arrow { transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms; }
.dtc-drop-enter-active { transition: opacity 140ms, transform 160ms cubic-bezier(0.22, 1, 0.36, 1); }
.dtc-drop-leave-active { transition: opacity 100ms; }
.dtc-drop-enter-from { opacity: 0; transform: translateY(-4px) scale(0.98); }
.dtc-drop-leave-to { opacity: 0; }
@keyframes dtc-pop { from { transform: scale(0.4); opacity: 0; } }
@media (pointer: coarse) {
  .dtc-check { width: 18px; height: 18px; }
  .dtc-check-hit { height: 2.25rem; min-width: 2.25rem; }
}
@media (prefers-reduced-motion: reduce) {
  .dtc-pop { animation: none; }
  .dtc-arrow, .dtc-drop-enter-active, .dtc-drop-leave-active { transition: none; }
}
</style>
