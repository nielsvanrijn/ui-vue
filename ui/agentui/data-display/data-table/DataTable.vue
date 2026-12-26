<script lang="ts">
export type TagTone = 'blue' | 'violet' | 'pink' | 'green' | 'amber' | 'gray'
export type DataColumnType = 'title' | 'tag' | 'link' | 'number' | 'text'
export type DataValue = string | number | null | undefined

export interface DataColumn {
  key: string
  label: string
  /** Iconify name in front of the label */
  icon?: string
  /** Width in px, or any CSS width such as '30%' */
  width?: number | string
  type?: DataColumnType
  /** false locks just this column */
  editable?: boolean
  /** Tag choices – defaults to the tags already in the column */
  options?: string[]
  /** Number format – grouped digits with a real minus sign by default */
  format?: Intl.NumberFormatOptions | ((value: number) => string)
  /** Cell alignment – numbers end-aligned by default, the rest start */
  align?: 'start' | 'center' | 'end'
}

export interface DataRow {
  id: string
  /** Iconify name before the title – or use the logo slot */
  logo?: string
  [key: string]: DataValue
}

interface Cell { r: number, c: number }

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
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { portalTargetInjectionKey } from '@nuxt/ui/composables'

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
  /** false hides the title row (heading, undo, redo); the title still names the grid */
  header?: boolean
  /** Size of the column-head icons in px */
  columnIconSize?: number
  /**
   * Below this width the table scrolls sideways; px or any CSS length, so a var() can switch it with the layout.
   * Defaults to the sum of the column widths.
   */
  minWidth?: number | string
}>(), { editable: true, header: true, columnIconSize: 12 })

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
const picker = ref<{ top: number, left: number, width: number, fixed: boolean } | null>(null)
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
    picker.value = el ? pickerBox(el) : null
    return
  }
  draft.value = seed ?? (current == null ? '' : String(current))
  nextTick(() => {
    const el = input.value?.[0]
    el?.focus()
    if (el && seed == null) el.setSelectionRange(el.value.length, el.value.length)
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

// The picker follows Nuxt UI's portal target, so it scales with a transformed overlay layer
const portal = inject(portalTargetInjectionKey, undefined)
const portalTo = computed(() => {
  const v = portal?.value
  return v == null || typeof v === 'boolean' ? 'body' : v
})
function pickerBox(cell: HTMLElement) {
  const r = cell.getBoundingClientRect()
  const to = portalTo.value
  const host = to === 'body' ? null : typeof to === 'string' ? document.querySelector<HTMLElement>(to) : to
  if (!host) return { top: r.top + 4, left: r.left + 6, width: Math.max(150, r.width - 12), fixed: true }
  const h = host.getBoundingClientRect()
  const k = host.offsetWidth ? h.width / host.offsetWidth : 1
  const width = r.width / k
  return { top: (r.top - h.top) / k + 4, left: (r.left - h.left) / k + 6, width: Math.max(150, width - 12), fixed: false }
}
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
const minWidth = computed(() => {
  if (props.minWidth != null) return typeof props.minWidth === 'number' ? `${props.minWidth}px` : props.minWidth
  return `${40 + props.columns.reduce((s, c) => s + (typeof c.width === 'number' ? c.width : 120), 0)}px`
})
const colWidth = (w: DataColumn['width']) => (w == null ? undefined : typeof w === 'number' ? `${w}px` : w)
const tone = (v: DataValue) => props.tagTones?.[String(v)] ?? 'gray'
const sortLabel = (key: string) => (sort.value?.key === key ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : 'none')
const display = (col: DataColumn, v: DataValue) => (v == null || v === '' ? '' : col.type === 'number' && typeof v === 'number' ? formatNumber(v, col.format) : String(v))
const href = (v: DataValue) => {
  const s = String(v ?? '')
  return /^https?:\/\//.test(s) ? s : `https://${s}`
}
const linkText = (v: DataValue) => String(v ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '')
const footerHint = computed(() => (props.editable ? 'Double-click a cell to edit' : 'Select cells to copy'))
const COLS = computed(() => props.columns.map((c, i) => ({ ...c, i })))
const JUSTIFY = { start: 'justify-start', center: 'justify-center', end: 'justify-end' } as const
const cellClass = (col: DataColumn) => [JUSTIFY[col.align ?? (col.type === 'number' ? 'end' : 'start')], col.type === 'number' && 'tabular-nums']
const headIcon = computed(() => (props.columnIconSize === 12 ? undefined : { width: `${props.columnIconSize}px`, height: `${props.columnIconSize}px`, margin: 0 }))
</script>

<template>
  <div ref="root" class="dtc w-full min-w-0 overflow-hidden rounded-[10px] text-[13px]/5">
    <!-- Title row -->
    <div v-if="header" class="flex h-[52px] items-center pr-3 pl-4">
      <span class="grid size-[18px] shrink-0 place-items-center" aria-hidden="true">
        <slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-4" />
        </slot>
      </span>
      <h3 :id="`${uid}-title`" class="m-0 ml-2 min-w-0 flex-1 truncate text-[15px]/6 font-medium text-highlighted">
        {{ title }}
      </h3>
      <template v-if="editable">
        <button type="button" class="dtc-icon" aria-label="Undo" aria-keyshortcuts="Meta+Z Control+Z" :disabled="!undoStack.length" @click="undo">
          <UIcon name="i-lucide-undo-2" class="size-3.5" />
        </button>
        <button type="button" class="dtc-icon ml-0.5" aria-label="Redo" aria-keyshortcuts="Meta+Shift+Z Control+Shift+Z" :disabled="!redoStack.length" @click="redo">
          <UIcon name="i-lucide-redo-2" class="size-3.5" />
        </button>
      </template>
    </div>

    <div class="overflow-x-auto">
      <table
        ref="grid"
        role="grid"
        tabindex="0"
        class="w-full table-fixed border-collapse outline-none"
        :style="{ minWidth }"
        :aria-labelledby="header ? `${uid}-title` : undefined"
        :aria-label="header ? undefined : title"
        aria-multiselectable="true"
        :aria-activedescendant="editing ? undefined : activeId"
        :aria-rowcount="view.length + 1"
        @keydown="onKey"
        @copy="onCopy"
        @cut="onCut"
        @paste="onPaste"
      >
        <colgroup>
          <col style="width: 40px">
          <col v-for="col in columns" :key="col.key" :style="{ width: colWidth(col.width) }">
        </colgroup>
        <thead>
          <tr class="dtc-row h-9">
            <th class="relative p-0 text-left font-normal">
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
                  <UIcon :name="someChecked ? 'i-lucide-minus' : 'i-lucide-check'" class="dtc-tick size-3" />
                </span>
              </label>
            </th>
            <th
              v-for="col in COLS"
              :key="col.key"
              role="columnheader"
              :aria-sort="sortLabel(col.key)"
              class="relative px-1.5 text-left font-normal"
            >
              <button
                type="button"
                class="dtc-head group"
                :data-active="(range && col.i >= range.c0 && col.i <= range.c1) || sort?.key === col.key || undefined"
                @click="toggleSort(col.key)"
              >
                <UIcon v-if="col.icon" :name="col.icon" class="dtc-dim m-px size-3 shrink-0" :style="headIcon" />
                <span class="truncate">{{ col.label }}</span>
                <UIcon
                  name="i-lucide-arrow-down"
                  class="dtc-arrow ml-auto size-3 shrink-0"
                  :data-sorted="sort?.key === col.key || undefined"
                  :class="sort?.key === col.key && sort.dir === 'asc' && 'rotate-180'"
                />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, r) in view"
            :key="row.id"
            class="dtc-row dtc-body h-10"
            :data-state="checked.has(row.id) ? 'checked' : focus?.r === r ? 'focus' : undefined"
            :aria-rowindex="r + 2"
            :aria-selected="checked.has(row.id)"
          >
            <td class="relative p-0">
              <label class="dtc-check-hit">
                <input type="checkbox" class="peer sr-only" :checked="checked.has(row.id)" :aria-label="`Select ${row[columns.find(c => c.type === 'title')?.key ?? columns[0]!.key] ?? 'row'}`" @change="toggleRow(row.id)">
                <span class="dtc-check" :data-state="checked.has(row.id) ? 'on' : 'off'" aria-hidden="true">
                  <UIcon name="i-lucide-check" class="dtc-tick size-3" />
                </span>
              </label>
            </td>
            <td
              v-for="col in COLS"
              :id="cellId(r, col.i)"
              :key="col.key"
              role="gridcell"
              class="dtc-cell relative p-0 select-none"
              :data-state="isFocus(r, col.i) ? 'focus' : inRange(r, col.i) && multi ? 'range' : undefined"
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
                class="dtc-input"
                :inputmode="col.type === 'number' ? 'decimal' : undefined"
                :aria-label="col.label"
                @keydown.stop="onInputKey"
                @blur="endEdit(true)"
              >
              <div v-else class="flex min-w-0 items-center gap-2 px-3" :class="cellClass(col)">
                <template v-if="col.type === 'title'">
                  <span v-if="row.logo || $slots.logo" class="grid size-4 shrink-0 place-items-center">
                    <slot name="logo" :row="row">
                      <UIcon :name="row.logo!" class="size-4" />
                    </slot>
                  </span>
                  <span class="truncate font-medium" :title="display(col, row[col.key])">{{ display(col, row[col.key]) }}</span>
                </template>
                <span
                  v-else-if="col.type === 'tag' && row[col.key] != null && row[col.key] !== ''"
                  class="dtc-tag"
                  :data-tone="tone(row[col.key])"
                >{{ row[col.key] }}</span>
                <a
                  v-else-if="col.type === 'link' && row[col.key]"
                  :href="href(row[col.key])"
                  target="_blank"
                  rel="noopener noreferrer"
                  tabindex="-1"
                  class="dtc-link truncate"
                  title="⌘-click to open"
                  @click="!($event.metaKey || $event.ctrlKey) && $event.preventDefault()"
                >{{ linkText(row[col.key]) }}</a>
                <span v-else class="dtc-muted truncate tabular-nums" :title="display(col, row[col.key])">{{ display(col, row[col.key]) }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Footer -->
    <div class="dtc-foot-bar flex h-[45px] items-center pr-4 pl-2">
      <div v-if="checked.size" class="flex items-center gap-0.5 pl-2">
        <span class="mr-2 font-medium">{{ checked.size }} selected</span>
        <button v-if="editable" type="button" class="dtc-btn" data-tone="danger" @click="deleteChecked">
          <UIcon name="i-lucide-trash-2" class="m-px size-3.5" />Delete
        </button>
        <button type="button" class="dtc-btn pl-2.5" @click="setChecked(new Set())">
          Clear
        </button>
      </div>
      <button v-else-if="editable" type="button" class="dtc-btn" @click="addRow">
        <UIcon name="i-lucide-plus" class="dtc-dim m-px size-3.5" />Add row
      </button>
      <span class="dtc-hint ml-auto truncate text-xs tabular-nums" aria-live="polite">{{ status || footerHint }}</span>
    </div>

    <Teleport :to="portalTo">
      <Transition name="dtc-drop">
        <div
          v-if="picker && editing"
          ref="pickerEl"
          role="listbox"
          :aria-label="columns[editing.c]?.label"
          class="dtc dtc-menu z-50 flex flex-col gap-0.5 rounded-[10px] p-1"
          :class="picker.fixed ? 'fixed' : 'absolute'"
          :style="{ top: `${picker.top}px`, left: `${picker.left}px`, width: `${picker.width}px` }"
        >
          <div
            v-for="(opt, i) in colOptions(editing.c)"
            :key="opt"
            role="option"
            :aria-selected="String(view[editing.r]?.[columns[editing.c]!.key] ?? '') === opt"
            class="dtc-opt"
            :data-active="i === pickIndex || undefined"
            @mouseenter="pickIndex = i"
            @mousedown.prevent="pickTag(opt)"
          >
            <span class="dtc-tag" :data-tone="tone(opt)">{{ opt }}</span>
            <UIcon
              v-if="String(view[editing.r]?.[columns[editing.c]!.key] ?? '') === opt"
              name="i-lucide-check"
              class="dtc-accent ml-auto size-3.5 shrink-0"
            />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style>
/* Colours follow the original: alpha steps of the highlighted text colour */
.dtc {
  --dtc-fg: color-mix(in oklab, var(--ui-text-highlighted) 88%, transparent);
  --dtc-muted: color-mix(in oklab, var(--ui-text-highlighted) 61%, transparent);
  --dtc-dim: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  --dtc-hint: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  --dtc-line: color-mix(in oklab, var(--ui-text-highlighted) 6%, transparent);
  --dtc-underline: color-mix(in oklab, var(--ui-text-highlighted) 16%, transparent);
  --dtc-box: color-mix(in oklab, var(--ui-text-highlighted) 22%, transparent);
  --dtc-hover: color-mix(in oklab, var(--ui-text-highlighted) 3%, transparent);
  --dtc-opt: color-mix(in oklab, var(--ui-text-highlighted) 6%, transparent);
  --dtc-row: color-mix(in oklab, var(--ui-text-highlighted) 1.6%, transparent);
  --dtc-accent: rgb(0 96 226 / 0.765);
  --dtc-tint: rgb(0 96 226 / 0.05);
  --dtc-danger: rgb(240 68 56);
  --dtc-danger-bg: rgb(240 68 56 / 0.08);
  --dtc-card: var(--ui-bg);
  background: var(--dtc-card);
  color: var(--dtc-fg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .dtc {
  --dtc-fg: color-mix(in oklab, var(--ui-text-highlighted) 90%, transparent);
  --dtc-muted: color-mix(in oklab, var(--ui-text-highlighted) 62%, transparent);
  --dtc-dim: color-mix(in oklab, var(--ui-text-highlighted) 50%, transparent);
  --dtc-hint: color-mix(in oklab, var(--ui-text-highlighted) 46%, transparent);
  --dtc-line: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
  --dtc-underline: color-mix(in oklab, var(--ui-text-highlighted) 22%, transparent);
  --dtc-box: color-mix(in oklab, var(--ui-text-highlighted) 28%, transparent);
  --dtc-hover: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
  --dtc-opt: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
  --dtc-row: color-mix(in oklab, var(--ui-text-highlighted) 2.4%, transparent);
  --dtc-accent: rgb(79 176 254);
  --dtc-tint: rgb(77 141 255 / 0.14);
  --dtc-danger: rgb(255 107 95);
  --dtc-danger-bg: rgb(255 107 95 / 0.14);
  --dtc-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.dtc-muted, .dtc-link { color: var(--dtc-muted); }
.dtc-dim { color: var(--dtc-dim); }
.dtc-hint { color: var(--dtc-hint); }
.dtc-accent { color: var(--dtc-accent); }
.dtc-row > * { border-top: 1px solid var(--dtc-line); }
.dtc-foot-bar { margin-top: 0.5px; border-top: 1px solid var(--dtc-line); }
.dtc-body:hover, .dtc-body[data-state='focus'] { background: var(--dtc-row); }
.dtc-body[data-state='checked'], .dtc-cell[data-state='range'] { background: var(--dtc-tint); }
.dtc-cell[data-state='focus'] { background: var(--dtc-card); }
.dtc-cell[data-state='focus']::after {
  content: '';
  position: absolute;
  inset: 1px;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1.5px var(--dtc-accent);
  pointer-events: none;
}
.dtc-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--dtc-dim);
  transition: background-color 140ms, color 140ms, opacity 140ms;
}
.dtc-icon:hover:not(:disabled) { background: var(--dtc-hover); color: var(--dtc-fg); }
.dtc-icon:disabled { opacity: 0.4; }
.dtc-head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  height: 28px;
  padding: 0 6px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--dtc-muted);
  transition: background-color 140ms, color 140ms;
}
.dtc-head:hover { background: var(--dtc-hover); color: var(--dtc-fg); }
.dtc-head[data-active] { color: var(--dtc-fg); }
.dtc-arrow { color: var(--dtc-dim); opacity: 0; transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms; }
.dtc-head:hover .dtc-arrow { opacity: 1; }
.dtc-arrow[data-sorted] { color: var(--dtc-accent); opacity: 1; }
.dtc-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--dtc-muted);
  transition: background-color 140ms, color 140ms;
}
.dtc-btn:hover { background: var(--dtc-hover); color: var(--dtc-fg); }
.dtc-btn[data-tone='danger'] { color: var(--dtc-danger); }
.dtc-btn[data-tone='danger']:hover { background: var(--dtc-danger-bg); }
.dtc-icon:focus-visible,
.dtc-head:focus-visible,
.dtc-btn:focus-visible { outline: 2px solid var(--dtc-accent); outline-offset: 1px; }
.dtc-link {
  text-decoration: underline 1px var(--dtc-underline);
  text-underline-offset: 3px;
  transition: text-decoration-color 140ms, color 140ms;
}
.dtc-link:hover { color: var(--dtc-fg); text-decoration-color: var(--dtc-fg); }
.dtc-input {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  padding: 0 12px;
  background: transparent;
  font-size: 13px;
  color: var(--dtc-fg);
  caret-color: var(--dtc-accent);
  outline: none;
}
.dtc-tag {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--dtc-tag-fg);
  background: var(--dtc-tag-bg);
}
.dtc-cell .dtc-tag { position: relative; top: 0.7px; }
.dtc-tag[data-tone='gray'] { --dtc-tag-fg: var(--dtc-muted); --dtc-tag-bg: rgb(0 0 0 / 0.05); }
.dtc-tag[data-tone='blue'] { --dtc-tag-fg: rgb(1 144 254); --dtc-tag-bg: rgb(0 96 226 / 0.08); }
.dtc-tag[data-tone='violet'] { --dtc-tag-fg: rgb(138 53 214); --dtc-tag-bg: rgb(166 81 240 / 0.09); }
.dtc-tag[data-tone='pink'] { --dtc-tag-fg: rgb(194 31 120); --dtc-tag-bg: rgb(238 62 158 / 0.08); }
.dtc-tag[data-tone='green'] { --dtc-tag-fg: rgb(30 138 79); --dtc-tag-bg: rgb(95 200 138 / 0.09); }
.dtc-tag[data-tone='amber'] { --dtc-tag-fg: rgb(180 100 0); --dtc-tag-bg: rgb(240 160 0 / 0.1); }
.dark .dtc-tag[data-tone='gray'] { --dtc-tag-bg: rgb(255 255 255 / 0.08); }
.dark .dtc-tag[data-tone='blue'] { --dtc-tag-fg: rgb(139 203 254); --dtc-tag-bg: rgb(77 141 255 / 0.16); }
.dark .dtc-tag[data-tone='violet'] { --dtc-tag-fg: rgb(185 138 240); --dtc-tag-bg: rgb(185 138 240 / 0.18); }
.dark .dtc-tag[data-tone='pink'] { --dtc-tag-fg: rgb(240 109 181); --dtc-tag-bg: rgb(240 109 181 / 0.16); }
.dark .dtc-tag[data-tone='green'] { --dtc-tag-fg: rgb(125 207 159); --dtc-tag-bg: rgb(125 207 159 / 0.15); }
.dark .dtc-tag[data-tone='amber'] { --dtc-tag-fg: rgb(240 190 90); --dtc-tag-bg: rgb(240 190 90 / 0.15); }
.dtc-check-hit {
  display: grid;
  place-items: center;
  width: 40px;
  height: 32px;
  cursor: pointer;
}
.dtc-check {
  display: grid;
  place-items: center;
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: var(--dtc-card);
  box-shadow: inset 0 0 0 0.5px var(--dtc-box), 0 1px 1px rgb(0 0 0 / 0.04);
  color: var(--dtc-card);
  transition: background-color 140ms, box-shadow 140ms;
}
.dark .dtc-check { box-shadow: inset 0 0 0 0.5px var(--dtc-box); }
.dtc-check[data-state='on'],
.dtc-check[data-state='mixed'] { background: var(--dtc-fg); box-shadow: none; }
.dtc-tick { opacity: 0; transform: scale(0.6); transition: opacity 140ms, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.dtc-check[data-state='on'] .dtc-tick,
.dtc-check[data-state='mixed'] .dtc-tick { opacity: 1; transform: none; }
.peer:focus-visible + .dtc-check { outline: 2px solid var(--dtc-accent); outline-offset: 2px; }
.dtc-menu.dtc { box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05); }
.dark .dtc-menu.dtc { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6); }
.dtc-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 6px;
  border-radius: 6px;
  cursor: pointer;
}
.dtc-opt[data-active] { background: var(--dtc-opt); }
.dtc-drop-enter-active { transition: opacity 140ms, transform 160ms cubic-bezier(0.22, 1, 0.36, 1); }
.dtc-drop-leave-active { transition: opacity 100ms; }
.dtc-drop-enter-from { opacity: 0; transform: translateY(-4px) scale(0.98); }
.dtc-drop-leave-to { opacity: 0; }
@media (pointer: coarse) {
  .dtc-check { width: 18px; height: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .dtc-tick, .dtc-arrow, .dtc-drop-enter-active, .dtc-drop-leave-active { transition: none; }
}
</style>
