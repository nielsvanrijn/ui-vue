<script lang="ts">
import type { ShellCellStyle } from './shell'

export type SheetFormat = NonNullable<ShellCellStyle['format']>
export interface CellPos { r: number, c: number }

export class SheetError {
  constructor(readonly code: string) {}
}
export type SheetValue = number | string | boolean | null | SheetError
type Arg = SheetValue | { range: SheetValue[] }

export function colName(c: number) {
  let s = ''
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
export function colIndex(letters: string) {
  return [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
}
export const cellName = (p: CellPos) => `${colName(p.c)}${p.r + 1}`

const NUM_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i
const PCT_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)%$/
const GROUPED_RE = /^[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/

/** A typed value: numbers and percentages become numbers, the rest stays text */
export function literal(raw: string): SheetValue {
  const t = raw.trim()
  if (!t) return null
  if (NUM_RE.test(t)) return Number(t)
  if (GROUPED_RE.test(t)) return Number(t.replace(/,/g, ''))
  if (PCT_RE.test(t)) return Number(t.slice(0, -1)) / 100
  return t
}

const TOKEN = /\s*(?:(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)|"((?:[^"]|"")*)"|(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)(?![A-Z0-9_(])|([A-Z][A-Z0-9.]*)\s*\(|(TRUE|FALSE)(?![A-Z0-9_(])|(#[A-Z0-9/]+[!?])|(<=|>=|<>|[-+*/^&=<>(),%]))/iy
type Tok = { t: 'num', v: number } | { t: 'str', v: string } | { t: 'ref', v: string } | { t: 'fn', v: string } | { t: 'bool', v: boolean } | { t: 'err', v: string } | { t: 'op', v: string }

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < src.length) {
    if (!src.slice(TOKEN.lastIndex).trim()) break
    const m = TOKEN.exec(src)
    if (!m) throw new SheetError('#NAME?')
    if (m[1] != null) out.push({ t: 'num', v: Number(m[1]) })
    else if (m[2] != null) out.push({ t: 'str', v: m[2].replace(/""/g, '"') })
    else if (m[3] != null) out.push({ t: 'ref', v: m[3].toUpperCase().replace(/\$/g, '') })
    else if (m[4] != null) out.push({ t: 'fn', v: m[4].toUpperCase() })
    else if (m[5] != null) out.push({ t: 'bool', v: m[5].toUpperCase() === 'TRUE' })
    else if (m[6] != null) out.push({ t: 'err', v: m[6].toUpperCase() })
    else out.push({ t: 'op', v: m[7]! })
  }
  return out
}

const isErr = (v: unknown): v is SheetError => v instanceof SheetError
const VALUE = () => new SheetError('#VALUE!')

function scalar(a: Arg): SheetValue {
  return a && typeof a === 'object' && 'range' in a ? VALUE() : a
}
function toNum(v: SheetValue): number | SheetError {
  if (isErr(v)) return v
  if (v == null || v === '') return 0
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const l = literal(v)
  return typeof l === 'number' ? l : VALUE()
}
function toText(v: SheetValue) {
  if (v == null) return ''
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  return String(v)
}

/** Numbers of the arguments: in a range only the numbers count, a direct argument must be one */
function numbers(args: Arg[]): number[] | SheetError {
  const out: number[] = []
  for (const a of args) {
    if (a && typeof a === 'object' && 'range' in a) {
      for (const v of a.range) {
        if (isErr(v)) return v
        if (typeof v === 'number') out.push(v)
      }
    }
    else {
      const n = toNum(a as SheetValue)
      if (isErr(n)) return n
      out.push(n)
    }
  }
  return out
}

const FUNCS: Record<string, (args: Arg[]) => SheetValue> = {
  SUM: a => withNums(a, n => n.reduce((s, x) => s + x, 0)),
  AVERAGE: a => withNums(a, n => (n.length ? n.reduce((s, x) => s + x, 0) / n.length : new SheetError('#DIV/0!'))),
  MIN: a => withNums(a, n => (n.length ? Math.min(...n) : 0)),
  MAX: a => withNums(a, n => (n.length ? Math.max(...n) : 0)),
  COUNT: a => a.reduce<number>((s, x) => s + (x && typeof x === 'object' && 'range' in x ? x.range.filter(v => typeof v === 'number').length : typeof x === 'number' ? 1 : 0), 0),
  COUNTA: a => a.reduce<number>((s, x) => s + (x && typeof x === 'object' && 'range' in x ? x.range.filter(v => v != null && v !== '').length : x != null ? 1 : 0), 0),
  ABS: a => one(a, x => Math.abs(x)),
  ROUND: (a) => {
    if (a.length < 1 || a.length > 2) return VALUE()
    const x = toNum(scalar(a[0]!))
    const d = a[1] == null ? 0 : toNum(scalar(a[1]))
    if (isErr(x)) return x
    if (isErr(d)) return d
    const f = 10 ** Math.trunc(d)
    return Math.sign(x) * Math.round(Math.abs(x) * f) / f
  },
  IF: (a) => {
    if (a.length < 2 || a.length > 3) return VALUE()
    const c = truthy(scalar(a[0]!))
    if (isErr(c)) return c
    return c ? scalar(a[1]!) : a.length > 2 ? scalar(a[2]!) : false
  },
  AND: a => logic(a, v => v.every(Boolean)),
  OR: a => logic(a, v => v.some(Boolean)),
  NOT: (a) => {
    const c = a.length === 1 ? truthy(scalar(a[0]!)) : VALUE()
    return isErr(c) ? c : !c
  },
}
function withNums(a: Arg[], fn: (n: number[]) => SheetValue) {
  const n = numbers(a)
  return isErr(n) ? n : fn(n)
}
function one(a: Arg[], fn: (x: number) => number) {
  if (a.length !== 1) return VALUE()
  const x = toNum(scalar(a[0]!))
  return isErr(x) ? x : fn(x)
}
function truthy(v: SheetValue): boolean | SheetError {
  if (isErr(v)) return v
  if (typeof v === 'string') {
    if (/^(true|false)$/i.test(v)) return v.toUpperCase() === 'TRUE'
    return VALUE()
  }
  return !!v
}
function logic(a: Arg[], fn: (v: boolean[]) => boolean) {
  const vals: boolean[] = []
  for (const x of a) {
    for (const v of x && typeof x === 'object' && 'range' in x ? x.range.filter(v => v != null) : [x as SheetValue]) {
      const t = truthy(v)
      if (isErr(t)) return t
      vals.push(t)
    }
  }
  return vals.length ? fn(vals) : VALUE()
}

function parseRef(ref: string): CellPos {
  const m = /^([A-Z]+)(\d+)$/.exec(ref)!
  return { r: Number(m[2]) - 1, c: colIndex(m[1]!) }
}

function compare(a: SheetValue, b: SheetValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a == null && typeof b === 'number') return -b
  if (b == null && typeof a === 'number') return a
  return toText(a).toLowerCase().localeCompare(toText(b).toLowerCase())
}

/** Works out a formula (without its "="); get returns a cell's value */
export function evaluate(src: string, get: (p: CellPos) => SheetValue): SheetValue {
  const toks = tokenize(src)
  let i = 0
  const peek = () => toks[i]
  const isOp = (...ops: string[]) => peek()?.t === 'op' && ops.includes((peek() as { v: string }).v)
  const fail = () => {
    throw new SheetError('#NAME?')
  }
  const bin = (a: Arg, b: Arg, fn: (x: number, y: number) => SheetValue): SheetValue => {
    const x = toNum(scalar(a))
    const y = toNum(scalar(b))
    if (isErr(x)) return x
    if (isErr(y)) return y
    return fn(x, y)
  }

  function cmp(): Arg {
    let a = cat()
    while (isOp('=', '<>', '<', '>', '<=', '>=')) {
      const op = (toks[i++] as { v: string }).v
      const b = cat()
      const x = scalar(a)
      const y = scalar(b)
      if (isErr(x)) a = x
      else if (isErr(y)) a = y
      else {
        const d = compare(x, y)
        a = op === '=' ? d === 0 : op === '<>' ? d !== 0 : op === '<' ? d < 0 : op === '>' ? d > 0 : op === '<=' ? d <= 0 : d >= 0
      }
    }
    return a
  }
  function cat(): Arg {
    let a = add()
    while (isOp('&')) {
      i++
      const x = scalar(a)
      const y = scalar(add())
      a = isErr(x) ? x : isErr(y) ? y : toText(x) + toText(y)
    }
    return a
  }
  function add(): Arg {
    let a = mul()
    while (isOp('+', '-')) {
      const op = (toks[i++] as { v: string }).v
      a = bin(a, mul(), (x, y) => (op === '+' ? x + y : x - y))
    }
    return a
  }
  function mul(): Arg {
    let a = pow()
    while (isOp('*', '/')) {
      const op = (toks[i++] as { v: string }).v
      a = bin(a, pow(), (x, y) => (op === '*' ? x * y : y === 0 ? new SheetError('#DIV/0!') : x / y))
    }
    return a
  }
  function pow(): Arg {
    let a = unary()
    while (isOp('^')) {
      i++
      a = bin(a, unary(), (x, y) => x ** y)
    }
    return a
  }
  function unary(): Arg {
    if (isOp('-', '+')) {
      const neg = (toks[i++] as { v: string }).v === '-'
      return bin(unary(), 0, x => (neg ? -x : x))
    }
    let a = primary()
    while (isOp('%')) {
      i++
      a = bin(a, 0, x => x / 100)
    }
    return a
  }
  function primary(): Arg {
    const t = toks[i++]
    if (!t) return fail()
    if (t.t === 'num' || t.t === 'str' || t.t === 'bool') return t.v
    if (t.t === 'err') return new SheetError(t.v)
    if (t.t === 'ref') {
      const [a, b] = t.v.split(':')
      if (!b) return get(parseRef(a!))
      const p = parseRef(a!)
      const q = parseRef(b)
      const range: SheetValue[] = []
      for (let r = Math.min(p.r, q.r); r <= Math.max(p.r, q.r); r++)
        for (let c = Math.min(p.c, q.c); c <= Math.max(p.c, q.c); c++) range.push(get({ r, c }))
      return { range }
    }
    if (t.t === 'fn') {
      const args: Arg[] = []
      if (!isOp(')')) {
        do {
          if (args.length && isOp(',')) i++
          args.push(cmp())
        } while (isOp(','))
      }
      if (!isOp(')')) return fail()
      i++
      const fn = FUNCS[t.v]
      return fn ? fn(args) : fail()
    }
    if (t.v === '(') {
      const a = cmp()
      if (!isOp(')')) return fail()
      i++
      return a
    }
    return fail()
  }

  try {
    const out = cmp()
    if (i < toks.length) return new SheetError('#NAME?')
    return scalar(out)
  }
  catch (e) {
    return isErr(e) ? e : new SheetError('#NAME?')
  }
}

interface Ref { r: number, c: number, absR: boolean, absC: boolean }
const REF_RE = /"(?:[^"]|"")*"|(\$?)([A-Z]{1,3})(\$?)(\d+)(?::(\$?)([A-Z]{1,3})(\$?)(\d+))?(?![A-Z0-9_(])/gi
const refText = (x: Ref) => `${x.absC ? '$' : ''}${colName(x.c)}${x.absR ? '$' : ''}${x.r + 1}`

/** Rewrites the cell references of a formula; fn returns the new refs, or null for #REF! */
export function mapRefs(raw: string, fn: (a: Ref, b?: Ref) => [Ref, Ref?] | null) {
  if (!raw.startsWith('=')) return raw
  return '=' + raw.slice(1).replace(REF_RE, (m, ac, cl, ar, rw, bc, cl2, br, rw2, off: number, all: string) => {
    if (m.startsWith('"') || /[A-Z0-9_.$]/i.test(all[off - 1] ?? '')) return m
    const a: Ref = { r: Number(rw) - 1, c: colIndex(cl), absR: !!ar, absC: !!ac }
    const b: Ref | undefined = cl2 ? { r: Number(rw2) - 1, c: colIndex(cl2), absR: !!br, absC: !!bc } : undefined
    const out = fn(a, b)
    if (!out || out.some(x => x && (x.r < 0 || x.c < 0))) return '#REF!'
    return out[1] ? `${refText(out[0])}:${refText(out[1])}` : refText(out[0])
  })
}

/** The relative refs of a formula moved by dr rows and dc columns, as a copy does */
export function shiftFormula(raw: string, dr: number, dc: number) {
  const s = (x: Ref): Ref => ({ ...x, r: x.absR ? x.r : x.r + dr, c: x.absC ? x.c : x.c + dc })
  return mapRefs(raw, (a, b) => [s(a), b && s(b)])
}

const fmt = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat('en-US', o)
const F_GENERAL = fmt({ maximumSignificantDigits: 10 })
const F_NUMBER = fmt({ maximumFractionDigits: 2 })
const F_PERCENT = fmt({ style: 'percent', maximumFractionDigits: 2 })
const F_CURRENCY = fmt({ style: 'currency', currency: 'USD' })
export const F_STATUS = fmt({ maximumFractionDigits: 4 })

export function formatValue(v: SheetValue, raw: string, format: SheetFormat | undefined): string {
  if (isErr(v)) return v.code
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '#NUM!'
    const f = format ?? (PCT_RE.test(raw.trim()) ? 'percent' : 'general')
    if (f === 'general') return raw.startsWith('=') ? F_GENERAL.format(v) : raw.trim()
    return (f === 'number' ? F_NUMBER : f === 'percent' ? F_PERCENT : F_CURRENCY).format(v)
  }
  return toText(v)
}

export const FORMATS: { value: SheetFormat, label: string, icon: string }[] = [
  { value: 'general', label: 'General', icon: 'i-hugeicons-text-font' },
  { value: 'number', label: 'Number', icon: 'i-hugeicons-hashtag' },
  { value: 'percent', label: 'Percent', icon: 'i-hugeicons-percent' },
  { value: 'currency', label: 'Currency', icon: 'i-hugeicons-dollar-02' },
]

const ROW_H = 26
const HEAD_W = 30
const MIN_W = 76
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, useId, watch } from 'vue'
import type { ContextMenuItem, DropdownMenuItem } from '@nuxt/ui'
import type { ShellArtifact } from './shell'

const props = defineProps<{
  name: string
  artifact: ShellArtifact
}>()

const emit = defineEmits<{
  change: [artifact: ShellArtifact]
}>()

interface State {
  rows: string[][]
  styles: Record<string, ShellCellStyle>
  widths?: number[]
}

const uid = useId()
const state = shallowRef<State>(load(props.artifact))
let lastEmitted: ShellArtifact | undefined

function load(a: ShellArtifact): State {
  return { rows: (a.table ?? []).map(r => [...r]), styles: { ...a.sheet?.styles }, widths: a.sheet?.widths && [...a.sheet.widths] }
}
watch(() => props.artifact, (a) => {
  if (toRaw(a) === lastEmitted) return
  state.value = load(a)
  undoStack.value = []
  redoStack.value = []
})

const raw = (r: number, c: number) => state.value.rows[r]?.[c] ?? ''
const styleOf = (r: number, c: number) => state.value.styles[`${r}:${c}`]

// The data's extent, and the grid around it: 4 rows and 2 columns to spare
const extent = computed(() => {
  let rows = 0
  let cols = 0
  state.value.rows.forEach((row, r) => row.forEach((v, c) => {
    if (v.trim()) {
      rows = Math.max(rows, r + 1)
      cols = Math.max(cols, c + 1)
    }
  }))
  return { rows, cols }
})
const nRows = computed(() => Math.max(extent.value.rows + 4, 10))
const nCols = computed(() => Math.max(extent.value.cols + 2, 4))

const values = computed(() => {
  const cache = new Map<string, SheetValue>()
  const busy = new Set<string>()
  const get = (p: CellPos): SheetValue => {
    const key = `${p.r}:${p.c}`
    if (cache.has(key)) return cache.get(key)!
    if (busy.has(key)) return new SheetError('#REF!')
    const src = raw(p.r, p.c)
    let v: SheetValue
    if (src.startsWith('=') && src.length > 1) {
      busy.add(key)
      v = evaluate(src.slice(1), get)
      busy.delete(key)
    }
    else v = literal(src)
    cache.set(key, v)
    return v
  }
  return Array.from({ length: nRows.value }, (_, r) => Array.from({ length: nCols.value }, (_, c) => get({ r, c })))
})
const valueAt = (r: number, c: number) => values.value[r]?.[c] ?? null

interface View { text: string, num: boolean, err: boolean, bold: boolean }
const view = computed<View[][]>(() => values.value.map((row, r) => row.map((v, c) => {
  const s = styleOf(r, c)
  return { text: formatValue(v, raw(r, c), s?.format), num: typeof v === 'number', err: isErr(v), bold: !!s?.bold }
})))

// Column widths: set ones, otherwise fitted to the text
const mounted = ref(false)
let measureCtx: CanvasRenderingContext2D | null = null
function textWidth(text: string, bold: boolean) {
  if (!text) return 0
  if (mounted.value && measureCtx) {
    measureCtx.font = `${bold ? 500 : 400} 12px Inter, ui-sans-serif, system-ui, sans-serif`
    return measureCtx.measureText(text).width
  }
  return text.length * (bold ? 6.8 : 6.5)
}
const widths = computed(() => Array.from({ length: nCols.value }, (_, c) => state.value.widths?.[c]
  ?? Math.min(320, Math.max(MIN_W, Math.round(Math.max(...view.value.map(row => textWidth(row[c]!.text, row[c]!.bold))) + 20)))))
const lefts = computed(() => widths.value.reduce<number[]>((a, w, i) => [...a, a[i]! + w], [HEAD_W]))

// Selection: the anchor is the active cell, head the far corner
const anchor = ref<CellPos>({ r: Math.min(1, Math.max(0, (props.artifact.table?.length ?? 1) - 1)), c: 0 })
const head = ref<CellPos>({ ...anchor.value })
const sel = computed(() => ({
  r1: Math.min(anchor.value.r, head.value.r),
  r2: Math.max(anchor.value.r, head.value.r),
  c1: Math.min(anchor.value.c, head.value.c),
  c2: Math.max(anchor.value.c, head.value.c),
}))
type Rect = typeof sel.value
const inRect = (x: Rect, r: number, c: number) => r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2
const single = computed(() => sel.value.r1 === sel.value.r2 && sel.value.c1 === sel.value.c2)
const rectName = (x: Rect) => {
  const a = cellName({ r: x.r1, c: x.c1 })
  return x.r1 === x.r2 && x.c1 === x.c2 ? a : `${a}:${cellName({ r: x.r2, c: x.c2 })}`
}
const cellId = (r: number, c: number) => `${uid}-${r}-${c}`
const clampPos = (p: CellPos): CellPos => ({ r: Math.max(0, Math.min(nRows.value - 1, p.r)), c: Math.max(0, Math.min(nCols.value - 1, p.c)) })

function select(a: CellPos, h: CellPos = a) {
  anchor.value = clampPos(a)
  head.value = clampPos(h)
  nextTick(reveal)
}
function reveal() {
  document.getElementById(cellId(head.value.r, head.value.c))?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function box(x: Rect) {
  return { left: `${lefts.value[x.c1]}px`, top: `${ROW_H * (x.r1 + 1)}px`, width: `${lefts.value[x.c2 + 1]! - lefts.value[x.c1]!}px`, height: `${ROW_H * (x.r2 - x.r1 + 1)}px` }
}
const activeRect = computed(() => ({ r1: anchor.value.r, r2: anchor.value.r, c1: anchor.value.c, c2: anchor.value.c }))

// Live region
const live = ref('')
function announce(text: string) {
  live.value = ''
  nextTick(() => (live.value = text))
}

// History and change
const undoStack = shallowRef<State[]>([])
const redoStack = shallowRef<State[]>([])

function emitChange() {
  const rows = state.value.rows
  const { rows: h, cols: w } = extent.value
  const table = rows.slice(0, h).map(row => Array.from({ length: w }, (_, c) => row[c] ?? ''))
  const sheet = { ...props.artifact.sheet, styles: { ...state.value.styles } }
  if (state.value.widths) sheet.widths = [...state.value.widths]
  else delete sheet.widths
  lastEmitted = { ...toRaw(props.artifact), table, sheet }
  emit('change', lastEmitted)
}
function commit(next: Partial<State>) {
  undoStack.value = [...undoStack.value.slice(-99), state.value]
  redoStack.value = []
  state.value = { ...state.value, ...next }
  emitChange()
}
function undo() {
  const prev = undoStack.value.at(-1)
  if (!prev) return
  redoStack.value = [...redoStack.value, state.value]
  undoStack.value = undoStack.value.slice(0, -1)
  state.value = prev
  emitChange()
  select(anchor.value, head.value)
  announce('Undone')
}
function redo() {
  const next = redoStack.value.at(-1)
  if (!next) return
  undoStack.value = [...undoStack.value, state.value]
  redoStack.value = redoStack.value.slice(0, -1)
  state.value = next
  emitChange()
  announce('Redone')
}

function withCells(set: { r: number, c: number, v: string }[]) {
  const rows = state.value.rows.map(r => [...r])
  for (const { r, c, v } of set) {
    while (rows.length <= r) rows.push([])
    const row = rows[r]!
    while (row.length <= c) row.push('')
    row[c] = v
  }
  return rows
}
function setCells(set: { r: number, c: number, v: string }[], styles?: Record<string, ShellCellStyle>) {
  commit({ rows: withCells(set), ...(styles && { styles }) })
}
function eachSel(fn: (r: number, c: number) => void) {
  const s = sel.value
  for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) fn(r, c)
}
function clearSel() {
  const set: { r: number, c: number, v: string }[] = []
  eachSel((r, c) => raw(r, c) && set.push({ r, c, v: '' }))
  if (!set.length) return
  setCells(set)
  announce(`${rectName(sel.value)} cleared`)
}

// Formatting
const activeStyle = computed(() => styleOf(anchor.value.r, anchor.value.c))
const activeFormat = computed<SheetFormat>(() => activeStyle.value?.format ?? 'general')
function restyle(fn: (s: ShellCellStyle) => ShellCellStyle) {
  const styles = { ...state.value.styles }
  eachSel((r, c) => {
    const key = `${r}:${c}`
    const s = fn({ ...styles[key] })
    if (!s.bold) delete s.bold
    if (!s.format || s.format === 'general') delete s.format
    if (Object.keys(s).length) styles[key] = s
    else delete styles[key]
  })
  commit({ styles })
}
function toggleBold() {
  const on = !activeStyle.value?.bold
  restyle(s => ({ ...s, bold: on }))
  announce(on ? 'Bold' : 'Not bold')
}
function setFormat(format: SheetFormat) {
  restyle(s => ({ ...s, format }))
  announce(`Format: ${FORMATS.find(f => f.value === format)!.label}`)
}

// Structure: insert and delete rows and columns, sort
function remapStyles(fn: (r: number, c: number) => CellPos | null) {
  const out: Record<string, ShellCellStyle> = {}
  for (const [key, s] of Object.entries(state.value.styles)) {
    const [r, c] = key.split(':').map(Number) as [number, number]
    const p = fn(r, c)
    if (p) out[`${p.r}:${p.c}`] = s
  }
  return out
}
function insert(axis: 'row' | 'col', at: number) {
  const move = (x: Ref): Ref => (axis === 'row' ? { ...x, r: x.r >= at ? x.r + 1 : x.r } : { ...x, c: x.c >= at ? x.c + 1 : x.c })
  let rows = state.value.rows.map(row => row.map(v => mapRefs(v, (a, b) => [move(a), b && move(b)])))
  rows = axis === 'row' ? [...rows.slice(0, at), [], ...rows.slice(at)] : rows.map(row => (row.length > at ? [...row.slice(0, at), '', ...row.slice(at)] : row))
  const styles = remapStyles((r, c) => (axis === 'row' ? { r: r >= at ? r + 1 : r, c } : { r, c: c >= at ? c + 1 : c }))
  const w = state.value.widths && axis === 'col' ? [...state.value.widths.slice(0, at), MIN_W, ...state.value.widths.slice(at)] : state.value.widths
  commit({ rows, styles, widths: w })
  announce(axis === 'row' ? `Row inserted at ${at + 1}` : `Column inserted at ${colName(at)}`)
}
function remove(axis: 'row' | 'col', from: number, to: number) {
  const n = to - from + 1
  const key = axis === 'row' ? 'r' : 'c'
  const shift = (x: Ref, end: boolean): Ref | null => {
    const v = x[key]
    if (v < from) return x
    if (v > to) return { ...x, [key]: v - n }
    return end ? { ...x, [key]: from - 1 } : { ...x, [key]: from }
  }
  const rows = state.value.rows
    .map(row => row.map(v => mapRefs(v, (a, b) => {
      if (!b) return a[key] >= from && a[key] <= to ? null : [shift(a, false)!]
      const s = shift(a, false)!
      const e = shift(b, true)!
      return e[key] < s[key] ? null : [s, e]
    })))
  const kept = axis === 'row' ? rows.filter((_, r) => r < from || r > to) : rows.map(row => row.filter((_, c) => c < from || c > to))
  const styles = remapStyles((r, c) => {
    const v = axis === 'row' ? r : c
    if (v >= from && v <= to) return null
    const nv = v > to ? v - n : v
    return axis === 'row' ? { r: nv, c } : { r, c: nv }
  })
  const w = state.value.widths && axis === 'col' ? state.value.widths.filter((_, c) => c < from || c > to) : state.value.widths
  commit({ rows: kept, styles, widths: w })
  select(axis === 'row' ? { r: from, c: anchor.value.c } : { r: anchor.value.r, c: from })
  announce(axis === 'row' ? (n > 1 ? `${n} rows deleted` : `Row ${from + 1} deleted`) : (n > 1 ? `${n} columns deleted` : `Column ${colName(from)} deleted`))
}
// Sorts the rows below the first by the active cell's column; empty cells go last
function sort(dir: 1 | -1) {
  const c = anchor.value.c
  const last = extent.value.rows - 1
  if (last < 2) return
  const idx = Array.from({ length: last }, (_, i) => i + 1)
  const order = [...idx].sort((a, b) => {
    const x = valueAt(a, c)
    const y = valueAt(b, c)
    const ex = x == null || x === ''
    const ey = y == null || y === ''
    if (ex || ey) return ex === ey ? a - b : ex ? 1 : -1
    if (typeof x === 'number' && typeof y !== 'number') return -dir
    if (typeof y === 'number' && typeof x !== 'number') return dir
    return dir * compare(x, y) || a - b
  })
  const to = new Map(order.map((from, i) => [from, i + 1]))
  // A ref to one cell follows its row; ranges stay as they are
  const rows = state.value.rows.map(row => row.map(v => mapRefs(v, (a, b) => (b ? [a, b] : [{ ...a, r: to.get(a.r) ?? a.r }]))))
  const sorted = [rows[0] ?? [], ...order.map(r => rows[r] ?? []), ...rows.slice(last + 1)]
  const styles = remapStyles((r, cc) => ({ r: to.get(r) ?? r, c: cc }))
  commit({ rows: sorted, styles })
  announce(`Sorted by column ${colName(c)}, ${dir > 0 ? 'A to Z' : 'Z to A'}`)
}

// Clipboard: tab-separated text; inside the sheet formulas move along
interface Clip { text: string, origin: Rect, raws: string[][], styles: (ShellCellStyle | undefined)[][], cut: boolean }
const clip = ref<Clip>()
function copy(cut = false) {
  const s = sel.value
  const raws: string[][] = []
  const styles: (ShellCellStyle | undefined)[][] = []
  const lines: string[] = []
  for (let r = s.r1; r <= s.r2; r++) {
    const rr: string[] = []
    const ss: (ShellCellStyle | undefined)[] = []
    const tt: string[] = []
    for (let c = s.c1; c <= s.c2; c++) {
      rr.push(raw(r, c))
      ss.push(styleOf(r, c))
      tt.push(view.value[r]?.[c]?.text ?? '')
    }
    raws.push(rr)
    styles.push(ss)
    lines.push(tt.join('\t'))
  }
  clip.value = { text: lines.join('\n'), origin: { ...s }, raws, styles, cut }
  announce(`${rectName(s)} ${cut ? 'cut' : 'copied'}`)
  return clip.value.text
}
function paste(text: string) {
  const c = clip.value
  const internal = c && c.text.replace(/\r/g, '') === text.replace(/\r/g, '').replace(/\n$/, '')
  const data = internal ? c.raws : text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t'))
  const h = data.length
  const w = Math.max(...data.map(r => r.length))
  const s = sel.value
  // One cell fills the whole selection
  const fill = h === 1 && w === 1 && !single.value
  const target: Rect = fill ? { ...s } : { r1: s.r1, c1: s.c1, r2: s.r1 + h - 1, c2: s.c1 + w - 1 }
  const set: { r: number, c: number, v: string }[] = []
  const styles = { ...state.value.styles }
  if (internal && c.cut) {
    for (let r = c.origin.r1; r <= c.origin.r2; r++) for (let cc = c.origin.c1; cc <= c.origin.c2; cc++) {
      if (!inRect(target, r, cc)) {
        set.push({ r, c: cc, v: '' })
        delete styles[`${r}:${cc}`]
      }
    }
  }
  for (let r = target.r1; r <= target.r2; r++) for (let cc = target.c1; cc <= target.c2; cc++) {
    const i = fill ? 0 : r - target.r1
    const j = fill ? 0 : cc - target.c1
    let v = data[i]?.[j] ?? ''
    if (internal) {
      if (!c.cut) v = shiftFormula(v, r - (c.origin.r1 + i), cc - (c.origin.c1 + j))
      const st = c.styles[i]?.[j]
      if (st) styles[`${r}:${cc}`] = st
      else delete styles[`${r}:${cc}`]
    }
    set.push({ r, c: cc, v })
  }
  setCells(set, styles)
  if (internal && c.cut) clip.value = undefined
  select({ r: target.r1, c: target.c1 }, { r: target.r2, c: target.c2 })
  announce(`Pasted into ${rectName(target)}`)
}
function onClipboard(e: ClipboardEvent) {
  if (document.activeElement !== gridEl.value || editing.value) return
  e.preventDefault()
  if (e.type === 'paste') paste(e.clipboardData?.getData('text/plain') ?? '')
  else {
    e.clipboardData?.setData('text/plain', copy(e.type === 'cut'))
  }
}
async function menuCopy(cut: boolean) {
  const text = copy(cut)
  await navigator.clipboard?.writeText(text).catch(() => {})
}
async function menuPaste() {
  const text = await navigator.clipboard?.readText().catch(() => undefined)
  const t = text ?? clip.value?.text
  if (t != null) paste(t)
}

// Editing: in the cell or in the formula bar
const editing = ref(false)
const draft = ref('')
/** enter: typing replaced the cell, arrows write and move; edit: F2 or a double-click, arrows move the caret */
const editMode = ref<'enter' | 'edit'>('enter')
const editEl = ref<HTMLInputElement | null>(null)
const barEl = ref<HTMLInputElement | null>(null)
const lastInput = ref<HTMLInputElement | null>(null)
const point = ref<{ start: number, end: number, from: CellPos, to: CellPos }>()
const pointRect = computed(() => point.value && {
  r1: Math.min(point.value.from.r, point.value.to.r),
  r2: Math.max(point.value.from.r, point.value.to.r),
  c1: Math.min(point.value.from.c, point.value.to.c),
  c2: Math.max(point.value.from.c, point.value.to.c),
})

function startEdit(text: string, mode: 'enter' | 'edit', focus: 'cell' | 'bar' | false = 'cell') {
  editing.value = true
  draft.value = text
  editMode.value = mode
  point.value = undefined
  select(anchor.value)
  if (!focus) return
  nextTick(() => {
    const el = focus === 'bar' ? barEl.value : editEl.value
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
    lastInput.value = el
  })
}
function stopEdit(write: boolean, move?: CellPos, keepFocus = true) {
  if (!editing.value) return
  const p = { ...anchor.value }
  editing.value = false
  point.value = undefined
  if (write && draft.value !== raw(p.r, p.c)) {
    setCells([{ ...p, v: draft.value }])
    announce(`${cellName(p)}: ${view.value[p.r]?.[p.c]?.text || 'empty'}`)
  }
  if (move) select({ r: p.r + move.r, c: p.c + move.c })
  if (keepFocus) nextTick(() => gridEl.value?.focus({ preventScroll: true }))
}
const canPoint = () => {
  const el = lastInput.value
  if (!editing.value || !draft.value.startsWith('=') || !el) return false
  const at = el.selectionStart ?? draft.value.length
  if (point.value && point.value.end === at) return true
  return /[=(,+\-*/^&<>:]\s*$/.test(draft.value.slice(0, at))
}
function pointAt(p: CellPos, extend: boolean) {
  const el = lastInput.value!
  const cur = point.value
  const from = extend && cur ? cur.from : p
  const text = rectName({ r1: Math.min(from.r, p.r), r2: Math.max(from.r, p.r), c1: Math.min(from.c, p.c), c2: Math.max(from.c, p.c) })
  const start = cur && cur.end === (el.selectionStart ?? -1) ? cur.start : (el.selectionStart ?? draft.value.length)
  const end = cur && cur.end === (el.selectionStart ?? -1) ? cur.end : start
  draft.value = draft.value.slice(0, start) + text + draft.value.slice(end)
  point.value = { start, end: start + text.length, from, to: p }
  nextTick(() => {
    el.focus()
    el.setSelectionRange(start + text.length, start + text.length)
  })
}
function onEditKey(e: KeyboardEvent) {
  const moves: Record<string, CellPos> = { Enter: { r: 1, c: 0 }, Tab: { r: 0, c: 1 } }
  if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault()
    const m = moves[e.key]!
    return stopEdit(true, e.shiftKey ? { r: -m.r, c: -m.c } : m)
  }
  if (e.key === 'Escape') {
    e.preventDefault()
    return stopEdit(false)
  }
  const arrows: Record<string, CellPos> = { ArrowUp: { r: -1, c: 0 }, ArrowDown: { r: 1, c: 0 }, ArrowLeft: { r: 0, c: -1 }, ArrowRight: { r: 0, c: 1 } }
  if (arrows[e.key] && editMode.value === 'enter' && e.target === editEl.value && !draft.value.startsWith('=') && !e.shiftKey) {
    e.preventDefault()
    stopEdit(true, arrows[e.key])
  }
}
function onEditInput(e: Event) {
  draft.value = (e.target as HTMLInputElement).value
  point.value = undefined
}
function onBarFocus() {
  lastInput.value = barEl.value
  if (!editing.value) startEdit(raw(anchor.value.r, anchor.value.c), 'edit', false)
}
const editorWidth = computed(() => Math.max(widths.value[anchor.value.c] ?? MIN_W, Math.ceil(textWidth(draft.value, false)) + 18))

// Name box
const refDraft = ref<string>()
function onRefKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    refDraft.value = undefined
    gridEl.value?.focus()
    return
  }
  if (e.key !== 'Enter') return
  e.preventDefault()
  const m = /^\s*\$?([A-Z]{1,3})\$?(\d+)(?:\s*:\s*\$?([A-Z]{1,3})\$?(\d+))?\s*$/i.exec(refDraft.value ?? '')
  refDraft.value = undefined
  if (m) {
    const a = { r: Number(m[2]) - 1, c: colIndex(m[1]!) }
    const b = m[3] ? { r: Number(m[4]) - 1, c: colIndex(m[3]) } : a
    select(a, b)
  }
  gridEl.value?.focus()
}

// Keyboard on the grid
const gridEl = ref<HTMLTableElement | null>(null)
const wrapEl = ref<HTMLElement | null>(null)
const focused = ref(false)

const isEmpty = (r: number, c: number) => !raw(r, c).trim()
// ⌘ + arrow, as in Excel: to the end of a run of filled cells, or to the next filled cell or the edge
function jump(p: CellPos, dr: number, dc: number): CellPos {
  const inside = (q: CellPos) => q.r >= 0 && q.c >= 0 && q.r < nRows.value && q.c < nCols.value
  const step = (q: CellPos) => ({ r: q.r + dr, c: q.c + dc })
  let q = p
  const next = step(q)
  if (!inside(next)) return q
  if (!isEmpty(q.r, q.c) && !isEmpty(next.r, next.c)) {
    while (inside(step(q)) && !isEmpty(step(q).r, step(q).c)) q = step(q)
    return q
  }
  q = next
  while (inside(step(q)) && isEmpty(q.r, q.c)) q = step(q)
  return q
}

function onGridKey(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey
  const k = e.key
  if ((e.shiftKey && k === 'F10') || k === 'ContextMenu') {
    e.preventDefault()
    return openContextAtCell()
  }
  if (mod) {
    const lk = k.toLowerCase()
    if (lk === 'z') return prevent(e, e.shiftKey ? redo : undo)
    if (lk === 'y') return prevent(e, redo)
    if (lk === 'b') return prevent(e, toggleBold)
    if (lk === 'a') {
      return prevent(e, () => {
        const { rows, cols } = extent.value
        select({ r: 0, c: 0 }, { r: Math.max(rows, 1) - 1, c: Math.max(cols, 1) - 1 })
        announce(`${rectName(sel.value)} selected`)
      })
    }
  }
  const dirs: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
  const d = dirs[k]
  if (d) {
    e.preventDefault()
    const from = e.shiftKey ? head.value : anchor.value
    const to = mod ? jump(from, d[0], d[1]) : clampPos({ r: from.r + d[0], c: from.c + d[1] })
    if (e.shiftKey) {
      head.value = to
      nextTick(reveal)
    }
    else select(to)
    return
  }
  if (k === 'Tab') {
    const c = anchor.value.c + (e.shiftKey ? -1 : 1)
    if (c < 0 || c >= nCols.value) return
    return prevent(e, () => select({ r: anchor.value.r, c }))
  }
  if (k === 'Enter') return prevent(e, () => select({ r: anchor.value.r + (e.shiftKey ? -1 : 1), c: anchor.value.c }))
  if (k === 'Home') return prevent(e, () => select(mod ? { r: 0, c: 0 } : { r: anchor.value.r, c: 0 }))
  if (k === 'End') return prevent(e, () => select(mod ? { r: extent.value.rows - 1, c: extent.value.cols - 1 } : { r: anchor.value.r, c: Math.max(0, extent.value.cols - 1) }))
  if (k === 'F2') return prevent(e, () => startEdit(raw(anchor.value.r, anchor.value.c), 'edit'))
  if (k === 'Delete' || k === 'Backspace') return prevent(e, clearSel)
  if (k === 'Escape' && clip.value) return prevent(e, () => (clip.value = undefined))
  if (k.length === 1 && !mod && !e.altKey) {
    e.preventDefault()
    if (editing.value) draft.value += k
    else startEdit(k, 'enter')
  }
}
function prevent(e: Event, fn: () => void) {
  e.preventDefault()
  fn()
}

// Mouse: select, drag a range, point at cells in a formula, fill, resize columns
const drag = ref<'select' | 'point' | 'fill'>()
const fillTo = ref<CellPos>()
const cellAt = (x: number, y: number): CellPos | undefined => {
  const td = document.elementFromPoint(x, y)?.closest<HTMLElement>('td[data-c]')
  return td && gridEl.value?.contains(td) ? { r: Number(td.dataset.r), c: Number(td.dataset.c) } : undefined
}
function startDrag(kind: 'select' | 'point' | 'fill') {
  drag.value = kind
  window.addEventListener('mousemove', onDragMove)
  window.addEventListener('mouseup', endDrag)
}
function onDragMove(e: MouseEvent) {
  const p = cellAt(e.clientX, e.clientY)
  if (!p) return
  if (drag.value === 'select') head.value = p
  else if (drag.value === 'point' && point.value && (p.r !== point.value.to.r || p.c !== point.value.to.c)) pointAt(p, true)
  else if (drag.value === 'fill') fillTo.value = p
}
function endDrag() {
  if (drag.value === 'fill' && fillTo.value) fill()
  drag.value = undefined
  fillTo.value = undefined
  window.removeEventListener('mousemove', onDragMove)
  window.removeEventListener('mouseup', endDrag)
}
function onCellDown(e: MouseEvent, r: number, c: number) {
  const p = { r, c }
  if (e.button === 2) {
    if (!inRect(sel.value, r, c)) select(p)
    return
  }
  if (e.button !== 0) return
  if (editing.value && canPoint()) {
    e.preventDefault()
    pointAt(p, e.shiftKey)
    startDrag('point')
    return
  }
  if (editing.value) stopEdit(true, undefined, false)
  if (e.shiftKey) head.value = p
  else select(p)
  startDrag('select')
}
function onHeadDown(e: MouseEvent, axis: 'row' | 'col' | 'all', i = 0) {
  if (e.button !== 0) return
  e.preventDefault()
  if (editing.value) stopEdit(true, undefined, false)
  gridEl.value?.focus({ preventScroll: true })
  const lastR = nRows.value - 1
  const lastC = nCols.value - 1
  if (axis === 'all') return select({ r: 0, c: 0 }, { r: lastR, c: lastC })
  if (axis === 'row') {
    if (e.shiftKey) head.value = { r: i, c: lastC }
    else select({ r: i, c: 0 }, { r: i, c: lastC })
  }
  else if (e.shiftKey) head.value = { r: lastR, c: i }
  else select({ r: 0, c: i }, { r: lastR, c: i })
}

// The fill handle copies the selection along, formulas shifted like a paste
const fillRect = computed(() => {
  const t = fillTo.value
  if (!t) return
  const s = sel.value
  if (inRect(s, t.r, t.c)) return
  const dr = t.r > s.r2 ? t.r - s.r2 : t.r < s.r1 ? t.r - s.r1 : 0
  const dc = t.c > s.c2 ? t.c - s.c2 : t.c < s.c1 ? t.c - s.c1 : 0
  if (Math.abs(dr) >= Math.abs(dc)) return { ...s, r1: Math.min(s.r1, t.r), r2: Math.max(s.r2, t.r) }
  return { ...s, c1: Math.min(s.c1, t.c), c2: Math.max(s.c2, t.c) }
})
function fill() {
  const f = fillRect.value
  if (!f) return
  const s = sel.value
  const h = s.r2 - s.r1 + 1
  const w = s.c2 - s.c1 + 1
  const set: { r: number, c: number, v: string }[] = []
  const styles = { ...state.value.styles }
  const mod = (n: number, m: number) => ((n % m) + m) % m
  for (let r = f.r1; r <= f.r2; r++) for (let c = f.c1; c <= f.c2; c++) {
    if (inRect(s, r, c)) continue
    const sr = s.r1 + mod(r - s.r1, h)
    const sc = s.c1 + mod(c - s.c1, w)
    set.push({ r, c, v: shiftFormula(raw(sr, sc), r - sr, c - sc) })
    const st = styleOf(sr, sc)
    if (st) styles[`${r}:${c}`] = st
    else delete styles[`${r}:${c}`]
  }
  setCells(set, styles)
  select({ r: f.r1, c: f.c1 }, { r: f.r2, c: f.c2 })
  anchor.value = { r: s.r1, c: s.c1 }
  announce(`Filled ${rectName(f)}`)
}

function onResizeDown(e: PointerEvent, c: number) {
  e.preventDefault()
  e.stopPropagation()
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const start = e.clientX
  const base = [...widths.value]
  const before = state.value
  let moved = false
  const move = (ev: PointerEvent) => {
    moved = true
    const next = [...base]
    next[c] = Math.max(40, Math.round(base[c]! + ev.clientX - start))
    state.value = { ...state.value, widths: next }
  }
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    if (!moved) return
    const after = state.value
    state.value = before
    commit({ widths: after.widths })
    announce(`Column ${colName(c)} is ${after.widths![c]}px wide`)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
}

// Menus
const menuOpen = ref(false)
function openContextAtCell() {
  const td = document.getElementById(cellId(anchor.value.r, anchor.value.c))
  const r = td?.getBoundingClientRect()
  wrapEl.value?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: (r?.left ?? 0) + 8, clientY: (r?.bottom ?? 0) - 4 }))
}
function onMenuOpen(open: boolean) {
  menuOpen.value = open
  if (!open) setTimeout(() => !editing.value && gridEl.value?.focus({ preventScroll: true }))
}
const colLetter = computed(() => colName(anchor.value.c))
const rowSpan = computed(() => sel.value.r2 - sel.value.r1 + 1)
const colSpan = computed(() => sel.value.c2 - sel.value.c1 + 1)
const formatItems = computed(() => FORMATS.map(f => ({
  label: f.label,
  icon: f.icon,
  type: 'checkbox' as const,
  checked: activeFormat.value === f.value,
  onSelect: () => setFormat(f.value),
})))
const rowsColsItems = computed<DropdownMenuItem[][]>(() => [
  [
    { label: 'Insert row above', icon: 'i-hugeicons-insert-row-up', onSelect: () => insert('row', sel.value.r1) },
    { label: 'Insert column left', icon: 'i-hugeicons-insert-column-left', onSelect: () => insert('col', sel.value.c1) },
  ],
  [
    { label: rowSpan.value > 1 ? 'Delete rows' : 'Delete row', icon: 'i-hugeicons-row-delete', onSelect: () => remove('row', sel.value.r1, sel.value.r2) },
    { label: colSpan.value > 1 ? 'Delete columns' : 'Delete column', icon: 'i-hugeicons-column-delete', onSelect: () => remove('col', sel.value.c1, sel.value.c2) },
  ],
])
const sub = { content: 'as-vars as-menu-sub' }
const contextItems = computed<ContextMenuItem[][]>(() => [
  [
    { label: 'Cut', icon: 'i-hugeicons-scissor-01', kbds: ['meta', 'x'], onSelect: () => menuCopy(true) },
    { label: 'Copy', icon: 'i-hugeicons-copy-01', kbds: ['meta', 'c'], onSelect: () => menuCopy(false) },
    { label: 'Paste', icon: 'i-hugeicons-clipboard-paste', kbds: ['meta', 'v'], onSelect: menuPaste },
  ],
  [
    {
      label: 'Insert',
      icon: 'i-hugeicons-add-01',
      ui: sub,
      children: [
        [
          { label: 'Row above', icon: 'i-hugeicons-insert-row-up', onSelect: () => insert('row', sel.value.r1) },
          { label: 'Row below', icon: 'i-hugeicons-insert-row-down', onSelect: () => insert('row', sel.value.r2 + 1) },
        ],
        [
          { label: 'Column left', icon: 'i-hugeicons-insert-column-left', onSelect: () => insert('col', sel.value.c1) },
          { label: 'Column right', icon: 'i-hugeicons-insert-column-right', onSelect: () => insert('col', sel.value.c2 + 1) },
        ],
      ],
    },
    {
      label: 'Delete',
      icon: 'i-hugeicons-delete-02',
      ui: sub,
      children: [
        [{ label: 'Clear contents', icon: 'i-hugeicons-eraser-01', kbds: ['backspace'], onSelect: clearSel }],
        [
          { label: rowSpan.value > 1 ? 'Delete rows' : 'Delete row', icon: 'i-hugeicons-row-delete', onSelect: () => remove('row', sel.value.r1, sel.value.r2) },
          { label: colSpan.value > 1 ? 'Delete columns' : 'Delete column', icon: 'i-hugeicons-column-delete', onSelect: () => remove('col', sel.value.c1, sel.value.c2) },
        ],
      ],
    },
    {
      label: 'Sort',
      icon: 'i-hugeicons-sorting-a-z-01',
      ui: sub,
      children: [[
        { label: `A to Z by ${colLetter.value}`, icon: 'i-hugeicons-sorting-a-z-01', onSelect: () => sort(1) },
        { label: `Z to A by ${colLetter.value}`, icon: 'i-hugeicons-sorting-z-a-01', onSelect: () => sort(-1) },
      ]],
    },
    {
      label: 'Format',
      icon: 'i-hugeicons-text-font',
      ui: sub,
      children: [
        [{ label: 'Bold', icon: 'i-hugeicons-text-bold', type: 'checkbox', checked: !!activeStyle.value?.bold, kbds: ['meta', 'b'], onSelect: toggleBold }],
        formatItems.value,
      ],
    },
  ],
])

// Toolbar: one Tab stop, arrows move between the tools; a tip under the hovered tool
const toolsEl = ref<HTMLElement | null>(null)
const toolIndex = ref(0)
const tools = () => [...(toolsEl.value?.querySelectorAll<HTMLElement>('[data-tool]') ?? [])]
function onToolKey(e: KeyboardEvent) {
  const list = tools()
  const i = list.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -2
  if (n === -2) return
  e.preventDefault()
  toolIndex.value = (n + list.length) % list.length
  list[toolIndex.value]?.focus()
}
const tip = ref<{ text: string, keys?: string, x: number }>()
let tipTimer: ReturnType<typeof setTimeout> | undefined
function showTip(e: PointerEvent, text: string, keys?: string) {
  const el = e.currentTarget as HTMLElement
  const x = el.offsetLeft + el.offsetWidth / 2
  clearTimeout(tipTimer)
  if (tip.value) tip.value = { text, keys, x }
  else tipTimer = setTimeout(() => (tip.value = { text, keys, x }), 500)
}
function hideTip() {
  clearTimeout(tipTimer)
  tip.value = undefined
}

const status = computed(() => {
  if (single.value) return
  let sum = 0
  let nums = 0
  let count = 0
  eachSel((r, c) => {
    const v = valueAt(r, c)
    if (v != null && v !== '') count++
    if (typeof v === 'number') {
      sum += v
      nums++
    }
  })
  if (!count) return
  return { sum: nums ? F_STATUS.format(sum) : undefined, avg: nums ? F_STATUS.format(sum / nums) : undefined, count }
})

const barValue = computed(() => (editing.value ? draft.value : raw(anchor.value.r, anchor.value.c)))
const activeLabel = computed(() => cellName(anchor.value))

function onRootFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  if (!editing.value || (to && (to === editEl.value || to === barEl.value))) return
  if (to && gridEl.value?.contains(to)) return
  if (!to && drag.value === 'point') return
  stopEdit(true, undefined, false)
}

onMounted(() => {
  measureCtx = document.createElement('canvas').getContext('2d')
  mounted.value = true
  document.addEventListener('copy', onClipboard)
  document.addEventListener('cut', onClipboard)
  document.addEventListener('paste', onClipboard)
})
onBeforeUnmount(() => {
  document.removeEventListener('copy', onClipboard)
  document.removeEventListener('cut', onClipboard)
  document.removeEventListener('paste', onClipboard)
  endDrag()
  clearTimeout(tipTimer)
})
</script>

<template>
  <div class="ass" @focusout="onRootFocusOut">
    <div ref="toolsEl" role="toolbar" aria-label="Sheet" class="ass-tools" @keydown="onToolKey" @pointerleave="hideTip">
      <span class="ass-group">
        <button
          type="button"
          data-tool
          class="ass-tool"
          aria-label="Undo"
          aria-keyshortcuts="Meta+Z"
          :aria-disabled="!undoStack.length || undefined"
          :tabindex="toolIndex === 0 ? 0 : -1"
          @pointerenter="showTip($event, 'Undo', '⌘Z')"
          @click="undo"
        >
          <UIcon name="i-hugeicons-undo-02" class="size-4" />
        </button>
        <button
          type="button"
          data-tool
          class="ass-tool"
          aria-label="Redo"
          aria-keyshortcuts="Shift+Meta+Z"
          :aria-disabled="!redoStack.length || undefined"
          :tabindex="toolIndex === 1 ? 0 : -1"
          @pointerenter="showTip($event, 'Redo', '⇧⌘Z')"
          @click="redo"
        >
          <UIcon name="i-hugeicons-redo-02" class="size-4" />
        </button>
      </span>
      <span class="ass-group">
        <button
          type="button"
          data-tool
          class="ass-tool"
          aria-label="Bold"
          aria-keyshortcuts="Meta+B"
          :aria-pressed="!!activeStyle?.bold"
          :tabindex="toolIndex === 2 ? 0 : -1"
          @pointerenter="showTip($event, 'Bold', '⌘B')"
          @click="toggleBold"
        >
          <UIcon name="i-hugeicons-text-bold" class="size-4" />
        </button>
        <UDropdownMenu :items="[formatItems]" :content="{ align: 'start' }" :ui="{ content: 'as-vars as-menu min-w-[168px]' }">
          <button
            type="button"
            data-tool
            class="ass-tool ass-tool-menu"
            aria-label="Number format"
            :tabindex="toolIndex === 3 ? 0 : -1"
            @pointerenter="showTip($event, 'Number format')"
            @pointerdown="hideTip"
          >
            <UIcon :name="FORMATS.find(f => f.value === activeFormat)!.icon" class="size-4" />
            <UIcon name="i-hugeicons-arrow-down-01" class="ass-chev size-3" />
          </button>
        </UDropdownMenu>
      </span>
      <span class="ass-group">
        <button
          type="button"
          data-tool
          class="ass-tool"
          :aria-label="`Sort A to Z by ${colLetter}`"
          :tabindex="toolIndex === 4 ? 0 : -1"
          @pointerenter="showTip($event, `Sort A to Z by ${colLetter}`)"
          @click="sort(1)"
        >
          <UIcon name="i-hugeicons-sorting-a-z-01" class="size-4" />
        </button>
        <button
          type="button"
          data-tool
          class="ass-tool"
          :aria-label="`Sort Z to A by ${colLetter}`"
          :tabindex="toolIndex === 5 ? 0 : -1"
          @pointerenter="showTip($event, `Sort Z to A by ${colLetter}`)"
          @click="sort(-1)"
        >
          <UIcon name="i-hugeicons-sorting-z-a-01" class="size-4" />
        </button>
      </span>
      <span class="ass-group">
        <UDropdownMenu :items="rowsColsItems" :content="{ align: 'start' }" :ui="{ content: 'as-vars as-menu min-w-[180px]' }">
          <button
            type="button"
            data-tool
            class="ass-tool ass-tool-menu"
            aria-label="Rows and columns"
            :tabindex="toolIndex === 6 ? 0 : -1"
            @pointerenter="showTip($event, 'Rows and columns')"
            @pointerdown="hideTip"
          >
            <UIcon name="i-hugeicons-grid-table" class="size-4" />
            <UIcon name="i-hugeicons-arrow-down-01" class="ass-chev size-3" />
          </button>
        </UDropdownMenu>
      </span>
      <span v-if="tip" class="ass-tip" aria-hidden="true" :style="{ left: `${tip.x}px` }">{{ tip.text }}<kbd v-if="tip.keys">{{ tip.keys }}</kbd></span>
    </div>

    <div class="ass-bar">
      <input
        class="ass-ref"
        aria-label="Cell reference – type one to go there"
        spellcheck="false"
        :value="refDraft ?? rectName(sel)"
        @focus="($event.target as HTMLInputElement).select()"
        @input="refDraft = ($event.target as HTMLInputElement).value"
        @blur="refDraft = undefined"
        @keydown="onRefKey"
      >
      <span class="ass-fx" aria-hidden="true">fx</span>
      <input
        ref="barEl"
        class="ass-formula"
        :aria-label="`Contents of ${activeLabel}`"
        spellcheck="false"
        :value="barValue"
        @focus="onBarFocus"
        @input="onEditInput"
        @keydown="onEditKey"
      >
    </div>

    <UContextMenu :items="contextItems" :ui="{ content: 'as-vars as-menu min-w-[200px]', itemTrailingKbds: 'ass-kbds' }" @update:open="onMenuOpen">
      <div ref="wrapEl" class="ass-wrap" :data-focus="(focused || editing) && !menuOpen ? '' : undefined">
        <table
          ref="gridEl"
          role="grid"
          tabindex="0"
          class="ass-grid"
          :style="{ width: `${lefts[nCols]}px` }"
          :aria-label="`${name}, sheet`"
          aria-multiselectable="true"
          :aria-rowcount="nRows + 1"
          :aria-colcount="nCols + 1"
          :aria-activedescendant="cellId(anchor.r, anchor.c)"
          @keydown="onGridKey"
          @focus="focused = true"
          @blur="focused = false"
        >
          <colgroup>
            <col :style="{ width: '30px' }">
            <col v-for="(w, c) in widths" :key="c" :style="{ width: `${w}px` }">
            <col>
          </colgroup>
          <thead>
            <tr role="row" aria-rowindex="1">
              <th role="columnheader" class="ass-corner" aria-label="Select all" @mousedown="onHeadDown($event, 'all')" />
              <th
                v-for="(_, c) in widths"
                :key="c"
                role="columnheader"
                class="ass-col"
                :aria-label="`Column ${colName(c)}`"
                :data-on="c >= sel.c1 && c <= sel.c2 ? '' : undefined"
                @mousedown="onHeadDown($event, 'col', c)"
              >
                {{ colName(c) }}
                <span class="ass-resize" aria-hidden="true" @pointerdown="onResizeDown($event, c)" @mousedown.stop />
              </th>
              <th class="ass-pad" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, r) in view" :key="r" role="row" :aria-rowindex="r + 2">
              <th
                role="rowheader"
                class="ass-row"
                :aria-label="`Row ${r + 1}`"
                :data-on="r >= sel.r1 && r <= sel.r2 ? '' : undefined"
                @mousedown="onHeadDown($event, 'row', r)"
              >
                {{ r + 1 }}
              </th>
              <td
                v-for="(cell, c) in row"
                :id="cellId(r, c)"
                :key="c"
                role="gridcell"
                class="ass-cell"
                :data-r="r"
                :data-c="c"
                :aria-selected="inRect(sel, r, c)"
                :aria-label="`${cell.text || 'Empty'}, ${colName(c)}${r + 1}`"
                :data-sel="!single && inRect(sel, r, c) && !(r === anchor.r && c === anchor.c) ? '' : undefined"
                :data-num="cell.num || undefined"
                :data-err="cell.err || undefined"
                :data-bold="cell.bold || undefined"
                @mousedown="onCellDown($event, r, c)"
                @dblclick="startEdit(raw(r, c), 'edit')"
              >
                {{ cell.text }}
              </td>
              <td class="ass-pad" aria-hidden="true" />
            </tr>
          </tbody>
        </table>

        <div v-if="clip?.cut" class="ass-ring ass-ring-cut" aria-hidden="true" :style="box(clip.origin)" />
        <div v-if="pointRect" class="ass-ring ass-ring-cut" aria-hidden="true" :style="box(pointRect)" />
        <div v-if="fillRect" class="ass-ring ass-ring-fill" aria-hidden="true" :style="box(fillRect)" />
        <div class="ass-ring ass-ring-cell" aria-hidden="true" :style="box(activeRect)">
          <span v-if="single && !editing" class="ass-handle" @mousedown.stop.prevent="startDrag('fill')" />
        </div>
        <div v-if="!single" class="ass-ring ass-ring-range" aria-hidden="true" :style="box(sel)">
          <span v-if="!editing" class="ass-handle" @mousedown.stop.prevent="startDrag('fill')" />
        </div>
        <input
          v-if="editing"
          ref="editEl"
          class="ass-input"
          :aria-label="`Edit ${activeLabel}`"
          spellcheck="false"
          :value="draft"
          :style="{ ...box(activeRect), width: `${editorWidth}px` }"
          @focus="lastInput = editEl"
          @input="onEditInput"
          @keydown="onEditKey"
        >
      </div>
    </UContextMenu>

    <div class="ass-status" aria-hidden="true">
      <template v-if="status">
        <span v-if="status.sum != null">Sum <b>{{ status.sum }}</b></span>
        <span v-if="status.avg != null">Average <b>{{ status.avg }}</b></span>
        <span>Count <b>{{ status.count }}</b></span>
      </template>
    </div>
    <span role="status" aria-live="polite" class="sr-only">{{ live }}</span>
  </div>
</template>

<style>
.ass {
  --ass-line: rgba(0, 0, 0, 0.08);
  --ass-head: rgba(0, 0, 0, 0.024);
  --ass-on: rgba(0, 96, 226, 0.1);
  --ass-sel: rgba(0, 96, 226, 0.07);
  --ass-err: rgb(196, 50, 10);
  font-size: 13px;
}
:where(.dark, [data-theme="dark"]) .ass {
  --ass-line: rgba(255, 255, 255, 0.09);
  --ass-head: rgba(255, 255, 255, 0.03);
  --ass-on: color-mix(in srgb, var(--as-accent) 20%, transparent);
  --ass-sel: color-mix(in srgb, var(--as-accent) 13%, transparent);
  --ass-err: rgb(255, 107, 95);
}

.ass-tools {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 -18px;
  padding: 0 12px 8px;
  box-shadow: inset 0 -0.5px 0 0 var(--as-line);
}
.ass-group {
  display: flex;
  gap: 2px;
}
.ass-tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-muted);
  transition: background-color 0.12s, color 0.12s;
}
.ass-tool-menu {
  width: 40px;
}
.ass-chev {
  color: var(--as-faint);
}
.ass-tool:hover:not([aria-disabled]),
.ass-tool[data-state="open"] {
  background: var(--as-hover);
  color: var(--as-ink);
}
.ass-tool[aria-pressed="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.ass-tool[aria-disabled] {
  opacity: 0.5;
  cursor: default;
}
.ass-tool:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -1px;
}
.ass-tip {
  position: absolute;
  top: 34px;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--as-ink);
  color: var(--as-card);
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
  transform: translateX(-50%);
  animation: ass-tip-in 0.12s var(--as-ease);
}
.ass-tip kbd {
  font-family: inherit;
  opacity: 0.6;
}
@keyframes ass-tip-in {
  from {
    opacity: 0;
    transform: translate(-50%, -2px);
  }
}

.ass-bar {
  display: flex;
  align-items: center;
  height: 28px;
  margin: 10px 0;
  border-radius: 6px;
  font-size: 12px;
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
  transition: box-shadow 0.12s;
}
.ass-bar:focus-within {
  box-shadow: inset 0 0 0 1px var(--as-accent);
}
.ass-ref {
  width: 64px;
  height: 28px;
  padding: 0 8px;
  text-align: center;
  color: var(--as-ink);
  font-variant-numeric: tabular-nums;
  background: none;
  outline: none;
  box-shadow: inset -0.5px 0 0 0 var(--as-line-strong);
}
.ass-fx {
  width: 22px;
  text-align: center;
  font-style: italic;
  color: var(--as-faint);
}
.ass-formula {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 8px 0 2px;
  color: var(--as-ink);
  background: none;
  outline: none;
}

.ass-wrap {
  position: relative;
  margin: 0 -18px;
  overflow: auto hidden;
  background: var(--as-card);
  --ass-ring: var(--as-muted);
}
.ass-wrap[data-focus] {
  --ass-ring: var(--as-accent);
}
.ass-grid,
.ass-grid:focus-visible {
  outline: none;
}
.ass-grid {
  table-layout: fixed;
  min-width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  outline: none;
  user-select: none;
}
.ass-grid th {
  height: 26px;
  padding: 0;
  font-size: 11px;
  font-weight: 400;
  text-align: center;
  white-space: nowrap;
  color: var(--as-faint);
  transition: background-color 0.08s, color 0.08s;
}
.ass-corner,
.ass-row {
  position: sticky;
  left: 0;
  z-index: 2;
  background: linear-gradient(var(--ass-head), var(--ass-head)), var(--as-card);
}
.ass-corner {
  box-shadow: inset -0.5px -0.5px 0 0 var(--ass-line), inset 0 0.5px 0 0 var(--ass-line);
}
.ass-col {
  position: relative;
  background: var(--ass-head);
  box-shadow: inset -0.5px -0.5px 0 0 var(--ass-line), inset 0 0.5px 0 0 var(--ass-line);
}
.ass-row {
  overflow: hidden;
  box-shadow: inset -0.5px -0.5px 0 0 var(--ass-line);
}
.ass-grid th.ass-col[data-on] {
  background: var(--ass-on);
  color: var(--as-ink);
}
.ass-grid th.ass-row[data-on] {
  background: linear-gradient(var(--ass-on), var(--ass-on)), var(--as-card);
  color: var(--as-ink);
}
.ass-grid th.ass-pad {
  background: var(--ass-head);
  box-shadow: inset 0 -0.5px 0 0 var(--ass-line), inset 0 0.5px 0 0 var(--ass-line);
}
.ass-resize {
  position: absolute;
  top: 0;
  right: -4px;
  z-index: 1;
  width: 8px;
  height: 26px;
  cursor: col-resize;
}
.ass-cell {
  position: relative;
  height: 26px;
  padding: 0 8px;
  overflow: hidden;
  white-space: nowrap;
  text-align: left;
  color: var(--as-ink);
  box-shadow: inset -0.5px -0.5px 0 0 var(--ass-line);
  cursor: cell;
}
.ass-cell[data-num] {
  text-align: right;
}
.ass-cell[data-err] {
  text-align: center;
  color: var(--ass-err);
}
.ass-cell[data-bold] {
  font-weight: 500;
}
.ass-cell[data-sel] {
  background: var(--ass-sel);
}
.ass-ring {
  position: absolute;
  z-index: 1;
  pointer-events: none;
}
.ass-ring-cell {
  box-shadow: inset 0 0 0 2px var(--ass-ring);
}
.ass-ring-range {
  box-shadow: inset 0 0 0 1px var(--ass-ring);
}
.ass-ring-cut,
.ass-ring-fill {
  outline: 1px dashed var(--ass-ring);
  outline-offset: -1px;
}
.ass-handle {
  position: absolute;
  right: -3px;
  bottom: -3px;
  width: 6px;
  height: 6px;
  background: var(--ass-ring);
  box-shadow: 0 0 0 1px var(--as-card);
  pointer-events: auto;
  cursor: crosshair;
}
.ass-input {
  position: absolute;
  z-index: 3;
  padding: 0 7px;
  font-size: 12px;
  color: var(--as-ink);
  background: var(--as-card);
  outline: none;
  box-shadow: inset 0 0 0 1.5px var(--as-accent), 0 4px 12px -4px rgba(0, 0, 0, 0.16);
}
.ass-kbds {
  gap: 0;
}
.ass-kbds > kbd {
  min-width: 0;
  height: auto;
  padding: 0;
  font-family: inherit;
  font-size: 12px;
  color: var(--as-faint);
  background: none;
  box-shadow: none;
}
.ass-status {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  height: 28px;
  margin: 0 -18px;
  padding: 0 18px;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
  color: var(--as-muted);
  box-shadow: inset 0 0.5px 0 0 var(--ass-line);
}
.ass-status b {
  font-weight: 500;
  color: var(--as-ink);
}
</style>
