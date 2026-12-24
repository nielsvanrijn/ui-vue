<script lang="ts">
const RUN_MS = 1500
const TRAVEL_MS = 525
const MIN_RUN_H = 160
// The card's outline from the middle of its bottom edge, for the run trace
const TRACE_D = 'M136,110 H10 A10,10 0 0 1 0,100 V10 A10,10 0 0 1 10,0 H262 A10,10 0 0 1 272,10 V100 A10,10 0 0 1 262,110 Z'
const PICKER_W = 240

const pad2 = (n: number) => String(n).padStart(2, '0')
const clock = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
const get = (o: unknown, path: string) => path.split('.').reduce<any>((v, k) => (v == null ? v : v[k]), o)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import WfMenu from './WfMenu.vue'
import WfNodeCard from './WfNodeCard.vue'
import WfRunPanel, { type WfIssue, type WfRun, type WfRunTab } from './WfRunPanel.vue'
import WfSettings from './WfSettings.vue'
import {
  DEFAULT_CONFIG, NODE_H, NODE_W, PALETTE, SAMPLE_PAYLOAD, cardFace, duration, edgePath, edgePoint, isConfigured, paletteItem, portX, portsOf,
  type WfComment, type WfEdge, type WfLabels, type WfNode, type WfPaletteGroup, type WfPaletteItem, type WfPort, type WfStepResult,
} from './workflow'

const props = withDefaults(defineProps<{
  workspace?: string
  project?: string
  branch?: string
  user?: { name: string, avatar?: string }
  nodes?: WfNode[]
  edges?: WfEdge[]
  comments?: WfComment[]
  stepResults?: Record<string, WfStepResult>
  palette?: WfPaletteGroup[]
  payload?: unknown
  labels?: WfLabels
  loading?: boolean
  empty?: boolean
}>(), {
  workspace: 'Acme',
  project: 'Customer onboarding',
  branch: 'Main',
  user: () => ({ name: 'Alex Morgan' }),
  nodes: () => [],
  edges: () => [],
  comments: () => [],
  stepResults: () => ({}),
  palette: () => PALETTE,
  payload: () => SAMPLE_PAYLOAD,
  labels: () => ({}),
})
const emit = defineEmits<{
  publish: [nodes: WfNode[], edges: WfEdge[]]
  menu: [label: string]
  change: [nodes: WfNode[], edges: WfEdge[]]
}>()

// ---------- Graph state: a local copy; new props replace it ----------
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const nodes = ref<WfNode[]>([])
const edges = ref<WfEdge[]>([])
const comments = ref<(WfComment & { open?: boolean })[]>([])
function reset() {
  nodes.value = props.empty ? [] : clone(props.nodes)
  edges.value = props.empty ? [] : clone(props.edges)
  comments.value = props.empty ? [] : clone(props.comments)
  selected.value = null
  settingsOpen.value = false
  stopRun()
  runs.value = []
  nextTick(() => fit(true))
}
let uid = 0
const newId = (p: string) => `${p}${Date.now().toString(36)}${uid++}`

const item = (type: string) => paletteItem(props.palette, type)
const icons = computed(() => Object.fromEntries(props.palette.flatMap(g => g.items.map(i => [i.type, i.icon]))))
const byId = computed(() => new Map(nodes.value.map(n => [n.id, n])))
const titleOf = (id: string) => byId.value.get(id)?.title ?? '—'
const faces = computed(() => new Map(nodes.value.map(n => [n.id, cardFace(n, titleOf, edges.value)])))
const isTrigger = (n: WfNode) => item(n.type).kind === 'trigger'

// Flow order: triggers first, then along the edges
const flow = computed(() => {
  const out: WfNode[] = []
  const seen = new Set<string>()
  const queue = nodes.value.filter(isTrigger).map(n => n.id)
  for (const n of nodes.value) if (!queue.includes(n.id) && !edges.value.some(e => e.to === n.id)) queue.push(n.id)
  while (queue.length) {
    const id = queue.shift()!
    if (seen.has(id)) continue
    seen.add(id)
    const n = byId.value.get(id)
    if (n) out.push(n)
    for (const e of edges.value.filter(x => x.from === id)) queue.push(e.to)
  }
  for (const n of nodes.value) if (!seen.has(n.id)) out.push(n)
  return out
})

// ---------- Undo ----------
const undoStack: { nodes: WfNode[], edges: WfEdge[] }[] = []
const snapshot = () => undoStack.push({ nodes: clone(nodes.value), edges: clone(edges.value) })
function undo() {
  const s = undoStack.pop()
  if (!s) return
  nodes.value = s.nodes
  edges.value = s.edges
  changed()
}
const changed = () => emit('change', nodes.value, edges.value)

// ---------- View ----------
const root = useTemplateRef<HTMLElement>('root')
const vp = useTemplateRef<HTMLElement>('vp')
const view = reactive({ x: 0, y: 0, z: 1 })
const glide = ref(false)
const vpSize = reactive({ w: 1158, h: 830 })
const paletteOpen = ref(true)
const tool = ref<'select' | 'comment'>('select')
const selected = ref<string | null>(null)
const selectedEdge = ref<string | null>(null)
const settingsOpen = ref(false)
const settingsByKey = ref(false)

// Phone widths: the palette starts closed and the toolbar slims down
const compact = computed(() => vpSize.w < 640)
watch(compact, (on) => { paletteOpen.value = !on })
// Until someone pans or zooms, the view refits when the canvas resizes
let viewTouched = false
const ready = ref(false)
const leftEdge = computed(() => (paletteOpen.value ? 226 : 0))
const rightEdge = computed(() => vpSize.w - (settingsOpen.value && selected.value ? 330 : 0))
const centerX = computed(() => (leftEdge.value + rightEdge.value) / 2)
const stageScale = () => { const el = vp.value; return el ? el.getBoundingClientRect().width / el.offsetWidth || 1 : 1 }
function toWorld(cx: number, cy: number) {
  const r = vp.value!.getBoundingClientRect()
  const s = stageScale()
  return { x: ((cx - r.left) / s - view.x) / view.z, y: ((cy - r.top) / s - view.y) / view.z }
}

function bbox(list = nodes.value) {
  if (!list.length) return null
  const xs = list.map(n => n.x)
  const ys = list.map(n => n.y)
  return { x: Math.min(...xs), y: Math.min(...ys) - 26, w: Math.max(...xs) + NODE_W - Math.min(...xs), h: Math.max(...ys) + NODE_H + 30 - Math.min(...ys) + 26 }
}
/** Fits the flow in view; on open it never goes below 90% on a desktop canvas (60% on a phone), and never past 100% */
function fit(initial = false) {
  const b = props.loading ? bbox(props.nodes) : bbox()
  // Phones keep a 40px margin each side; a flow that overflows starts near the left edge, not centred
  const m = compact.value ? 40 : 0
  const left = leftEdge.value
  const top = compact.value ? 67 : 64
  const w = rightEdge.value - left - 2 * m
  const h = vpSize.h - 82 - top
  if (!b) { Object.assign(view, { x: centerX.value - NODE_W / 2, y: vpSize.h / 2 - 60, z: 1 }); return }
  let z = Math.min(1, w / b.w, h / b.h)
  if (initial) z = Math.max(compact.value ? 0.6 : 0.9, z)
  z = Math.max(0.25, z)
  glide.value = !initial
  view.z = z
  const spare = w - b.w * z
  view.x = left + (!compact.value ? Math.max(18, spare / 2) : spare >= 0 ? m + spare / 2 : 24) - b.x * z
  view.y = top + Math.max(0, (h - b.h * z) / 2) - b.y * z
}
function zoomTo(z: number, cx = centerX.value, cy = vpSize.h / 2) {
  viewTouched = true
  z = Math.min(2, Math.max(0.25, z))
  view.x = cx - ((cx - view.x) / view.z) * z
  view.y = cy - ((cy - view.y) / view.z) * z
  view.z = z
}
const zoomStep = (d: number) => { glide.value = true; zoomTo(Math.round((view.z + d) * 10) / 10) }
const gridStyle = computed(() => ({
  backgroundSize: `${20 * view.z}px ${20 * view.z}px`,
  backgroundPosition: `${view.x}px ${view.y}px`,
}))

/** Glides (never zooms) so a node is in sight, e.g. the running one */
function reveal(id: string) {
  const n = byId.value.get(id)
  if (!n) return
  let { x, y } = view
  const top = (n.y - 26) * view.z + y
  const bottom = (n.y + NODE_H) * view.z + y
  if (bottom > vpSize.h - 80) y = vpSize.h - 80 - (n.y + NODE_H) * view.z
  else if (top < 56) y = 56 - (n.y - 26) * view.z
  const l = n.x * view.z + x
  const r = (n.x + NODE_W) * view.z + x
  if (r > rightEdge.value - 24) x = rightEdge.value - 24 - (n.x + NODE_W) * view.z
  else if (l < leftEdge.value + 24) x = leftEdge.value + 24 - n.x * view.z
  if (x !== view.x || y !== view.y) { glide.value = true; view.x = x; view.y = y }
}

// ---------- Selection, focus ----------
const focusId = computed(() => selected.value ?? flow.value[0]?.id ?? null)
function nodeEl(id: string) { return root.value?.querySelector<HTMLElement>(`[data-node="${id}"]`) }
function focusNode(id: string) {
  reveal(id)
  nextTick(() => nodeEl(id)?.focus({ preventScroll: true }))
}
function select(id: string | null, open = false, byKey = false) {
  selected.value = id
  selectedEdge.value = null
  settingsOpen.value = !!id && open
  settingsByKey.value = byKey
}

// ---------- Editing ----------
function patchConfig(id: string, patch: Record<string, unknown>) {
  const n = byId.value.get(id)
  if (!n) return
  n.config = { ...n.config, ...patch }
  changed()
}
function rename(id: string, title: string) {
  const n = byId.value.get(id)
  if (n) { n.title = title; changed() }
}
function removeNode(id: string) {
  snapshot()
  const i = flow.value.findIndex(n => n.id === id)
  nodes.value = nodes.value.filter(n => n.id !== id)
  edges.value = edges.value.filter(e => e.from !== id && e.to !== id)
  select(null)
  changed()
  const next = flow.value[Math.max(0, i - 1)]
  if (next) { selected.value = next.id; focusNode(next.id) }
  else vp.value?.focus()
}
function removeEdge(id: string) {
  snapshot()
  edges.value = edges.value.filter(e => e.id !== id)
  if (selectedEdge.value === id) selectedEdge.value = null
  changed()
}
function connect(from: string, port: WfPort, to: string) {
  if (from === to || edges.value.some(e => e.from === from && e.port === port && e.to === to)) return
  snapshot()
  if (port !== 'out') edges.value = edges.value.filter(e => !(e.from === from && e.port === port))
  edges.value.push({ id: newId('e'), from, port, to })
  changed()
}
function freeSpot(x: number, y: number) {
  const hit = (px: number) => nodes.value.some(n => Math.abs(n.x - px) < NODE_W + 16 && Math.abs(n.y - y) < NODE_H + 20)
  let px = x
  for (let i = 1; hit(px) && i < 20; i++) px = x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (NODE_W + 40)
  return { x: px, y }
}
function addNode(it: WfPaletteItem, at?: { from: string, port: WfPort } | { x: number, y: number }) {
  snapshot()
  const base = { id: newId('n'), type: it.type, title: it.label, config: clone(DEFAULT_CONFIG[it.type] ?? {}) }
  let pos: { x: number, y: number }
  if (at && 'from' in at) {
    const src = byId.value.get(at.from)!
    pos = freeSpot(src.x + portX(at.port) - NODE_W / 2, src.y + NODE_H + 40)
  }
  else if (at) pos = { x: Math.round(at.x), y: Math.round(at.y) }
  else {
    const s = stageScale()
    const r = vp.value!.getBoundingClientRect()
    const c = toWorld(r.left + centerX.value * s, r.top + (vpSize.h / 2) * s)
    pos = freeSpot(Math.round(c.x - NODE_W / 2), Math.round(c.y - NODE_H / 2))
  }
  const n: WfNode = { ...base, ...pos }
  nodes.value.push(n)
  if (at && 'from' in at) edges.value.push({ id: newId('e'), from: at.from, port: at.port, to: n.id })
  changed()
  select(n.id)
  focusNode(n.id)
  return n
}
/** Palette click / Enter: under the selected node, else in the middle of the view */
function addFromPalette(it: WfPaletteItem) {
  const sel = selected.value ? byId.value.get(selected.value) : null
  const port = sel && it.kind !== 'trigger' ? portsOf(sel).find(p => !edges.value.some(e => e.from === sel.id && e.port === p)) ?? portsOf(sel)[0] : undefined
  addNode(it, sel && port ? { from: sel.id, port } : undefined)
}

// ---------- Node picker (the + buttons, A, Add trigger) ----------
const picker = ref<{ from?: string, port?: WfPort, x: number, y: number, up: boolean, triggers: boolean } | null>(null)
const pickerQuery = ref('')
const pickerActive = ref(0)
const pickerEl = useTemplateRef<HTMLElement>('pickerEl')
const pickerGroups = computed(() => {
  const q = pickerQuery.value.trim().toLowerCase()
  return props.palette
    .map(g => ({ ...g, items: g.items.filter(i => (picker.value?.triggers ? i.kind === 'trigger' : i.kind !== 'trigger') && (!q || `${i.label} ${i.description}`.toLowerCase().includes(q))) }))
    .filter(g => g.items.length)
})
const pickerFlat = computed(() => pickerGroups.value.flatMap(g => g.items))
function openPicker(from: string | undefined, port: WfPort | undefined, anchor?: { x: number, y: number }) {
  let x: number, y: number
  if (from && port) {
    const n = byId.value.get(from)!
    x = (n.x + portX(port)) * view.z + view.x
    y = (n.y + NODE_H + 22) * view.z + view.y
  }
  else { x = anchor?.x ?? centerX.value; y = anchor?.y ?? vpSize.h / 2 }
  const up = y > vpSize.h / 2
  picker.value = { from, port, x: Math.min(vpSize.w - PICKER_W - 10, Math.max(10, x - PICKER_W / 2)), y, up, triggers: !from }
  pickerQuery.value = ''
  pickerActive.value = 0
  nextTick(() => pickerEl.value?.querySelector('input')?.focus())
}
function closePicker(refocus = true) {
  const p = picker.value
  picker.value = null
  if (refocus && p?.from) focusNode(p.from)
}
function pickFromPicker(it: WfPaletteItem) {
  const p = picker.value
  picker.value = null
  if (p?.from && p.port) addNode(it, { from: p.from, port: p.port })
  else if (!nodes.value.length) { addNode(it, { x: 0, y: 0 }); nextTick(() => fit(true)) }
  else addNode(it)
}
function pickerKey(e: KeyboardEvent) {
  const n = pickerFlat.value.length
  if (e.key === 'ArrowDown') pickerActive.value = (pickerActive.value + 1) % Math.max(1, n)
  else if (e.key === 'ArrowUp') pickerActive.value = (pickerActive.value - 1 + n) % Math.max(1, n)
  else if (e.key === 'Enter') { const it = pickerFlat.value[pickerActive.value]; if (it) pickFromPicker(it) }
  else if (e.key === 'Escape') { e.stopPropagation(); closePicker() }
  else return
  e.preventDefault()
}
function pickerBlur(e: FocusEvent) {
  if (!pickerEl.value?.contains(e.relatedTarget as Node)) closePicker(false)
}
watch(pickerQuery, () => { pickerActive.value = 0 })

// ---------- Pointer: pan, drag nodes, connect, drop from the palette ----------
const space = ref(false)
const panning = ref(false)
const connecting = ref<{ from: string, port: WfPort, x: number, y: number, snap: string | null } | null>(null)
const ghost = shallowRef<{ item: WfPaletteItem, x: number, y: number, over: boolean } | null>(null)

function track(e: PointerEvent, move: (dx: number, dy: number, ev: PointerEvent) => void, up: (moved: boolean, ev: PointerEvent) => void) {
  const s = stageScale()
  const x0 = e.clientX
  const y0 = e.clientY
  let moved = false
  const onMove = (ev: PointerEvent) => {
    const dx = (ev.clientX - x0) / s
    const dy = (ev.clientY - y0) / s
    if (!moved && Math.hypot(dx, dy) < 4) return
    moved = true
    move(dx, dy, ev)
  }
  const onUp = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    up(moved, ev)
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}
function pan(e: PointerEvent, onClick?: () => void) {
  const vx = view.x
  const vy = view.y
  glide.value = false
  track(e, (dx, dy) => { panning.value = true; viewTouched = true; view.x = vx + dx; view.y = vy + dy }, (moved) => { panning.value = false; if (!moved) onClick?.() })
}
function onBackgroundDown(e: PointerEvent) {
  if (e.button !== 0 && e.button !== 1) return
  if (picker.value) closePicker(false)
  if (tool.value === 'comment' && !space.value && e.button === 0) { placeComment(e); return }
  pan(e, () => { select(null); comments.value.forEach(c => { c.open = false }) })
}
function onNodeDown(e: PointerEvent, n: WfNode) {
  if (e.button !== 0) return
  e.stopPropagation()
  if (space.value || tool.value === 'comment') { pan(e); return }
  const x0 = n.x
  const y0 = n.y
  let snapped = false
  track(e, (dx, dy) => {
    if (!snapped) { snapshot(); snapped = true }
    n.x = Math.round(x0 + dx / view.z)
    n.y = Math.round(y0 + dy / view.z)
  }, (moved) => {
    if (moved) changed()
    else select(n.id, true)
  })
}
const canTake = (id: string) => connecting.value && id !== connecting.value.from && !isTrigger(byId.value.get(id)!)
function onPortDown(e: PointerEvent, n: WfNode, port: WfPort) {
  if (e.button !== 0) return
  e.stopPropagation()
  e.preventDefault()
  const start = { x: n.x + portX(port), y: n.y + NODE_H }
  connecting.value = { from: n.id, port, ...start, snap: null }
  track(e, (_dx, _dy, ev) => {
    const w = toWorld(ev.clientX, ev.clientY)
    let snap: string | null = null
    let best = 32 / view.z
    for (const m of nodes.value) {
      if (!canTake(m.id)) continue
      const d = Math.hypot(m.x + NODE_W / 2 - w.x, m.y - w.y)
      const inside = w.x > m.x && w.x < m.x + NODE_W && w.y > m.y && w.y < m.y + NODE_H
      if (d < best || inside) { best = inside ? 0 : d; snap = m.id }
    }
    connecting.value = { from: n.id, port, x: w.x, y: w.y, snap }
  }, () => {
    const c = connecting.value
    connecting.value = null
    if (c?.snap) connect(c.from, c.port, c.snap)
  })
}
function onPaletteDown(e: PointerEvent, it: WfPaletteItem) {
  if (e.button !== 0) return
  const rr = root.value!.getBoundingClientRect()
  const s = stageScale()
  track(e, (_dx, _dy, ev) => {
    const r = vp.value!.getBoundingClientRect()
    const over = ev.clientX > r.left + 226 * s && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom
    ghost.value = { item: it, x: (ev.clientX - rr.left) / s, y: (ev.clientY - rr.top) / s, over }
  }, (moved, ev) => {
    const g = ghost.value
    ghost.value = null
    if (!moved) { addFromPalette(it); return }
    if (g?.over) {
      const w = toWorld(ev.clientX, ev.clientY)
      addNode(it, { x: w.x - NODE_W / 2, y: w.y - 20 })
    }
  })
}
function onWheel(e: WheelEvent) {
  e.preventDefault()
  glide.value = false
  if (e.ctrlKey || e.metaKey) {
    const r = vp.value!.getBoundingClientRect()
    const s = stageScale()
    zoomTo(view.z * Math.exp(-e.deltaY * 0.01), (e.clientX - r.left) / s, (e.clientY - r.top) / s)
  }
  else { view.x -= e.deltaX; view.y -= e.deltaY }
}

// ---------- Comments ----------
const draftText = ref('')
const commentInput = useTemplateRef<HTMLTextAreaElement[]>('commentInput')
const initials = computed(() => props.user.name.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase())
function placeComment(e: PointerEvent) {
  e.preventDefault()
  const w = toWorld(e.clientX, e.clientY)
  w.x = Math.min(w.x, (rightEdge.value - 10 - 216 * view.z - view.x) / view.z)
  w.y = Math.min(w.y, (vpSize.h - 10 - 110 * view.z - view.y) / view.z)
  comments.value = comments.value.filter(c => c.text)
  comments.value.forEach(c => { c.open = false })
  comments.value.push({ id: newId('c'), x: Math.round(w.x), y: Math.round(w.y), text: '', author: props.user.name, open: true })
  draftText.value = ''
  setTimeout(() => commentInput.value?.[0]?.focus())
}
function postComment(c: WfComment & { open?: boolean }) {
  if (!draftText.value.trim()) return
  c.text = draftText.value.trim()
  c.open = false
  draftText.value = ''
  tool.value = 'select'
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-pin="${c.id}"]`)?.focus())
}
function closeComment(c: WfComment & { open?: boolean }) {
  if (!c.text) comments.value = comments.value.filter(x => x !== c)
  else c.open = false
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-pin="${c.id}"]`)?.focus())
}
function commentKey(e: KeyboardEvent, c: WfComment & { open?: boolean }) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); postComment(c) }
  else if (e.key === 'Escape') { e.stopPropagation(); closeComment(c) }
}
function pinKey(e: KeyboardEvent, c: WfComment & { open?: boolean }) {
  const step = e.shiftKey ? 50 : 10
  if (e.key === 'ArrowLeft') c.x -= step
  else if (e.key === 'ArrowRight') c.x += step
  else if (e.key === 'ArrowUp') c.y -= step
  else if (e.key === 'ArrowDown') c.y += step
  else return
  e.preventDefault()
}
const openComment = (c: WfComment & { open?: boolean }) => { comments.value.forEach(x => { x.open = x === c }) }

// ---------- Test run ----------
const runs = ref<WfRun[]>([])
const runState = reactive<Record<string, 'running' | 'done' | 'failed'>>({})
const runText = reactive<Record<string, string>>({})
const litEdges = reactive<Record<string, string>>({})
const arrived = ref<string | null>(null)
const arrivedFrom = ref('trigger')
const running = ref(false)
const runOpen = ref(false)
const runTab = ref<WfRunTab>('runs')
const runH = ref(280)
const announce = ref('')
let timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
function stopRun() {
  timers.forEach(clearTimeout)
  timers = []
  running.value = false
  for (const k of Object.keys(runState)) delete runState[k]
  for (const k of Object.keys(litEdges)) delete litEdges[k]
  arrived.value = null
}
/** Steps of a run: configured, active triggers, then along the edges; a branch takes one side */
function plan() {
  const steps: { id: string, via?: WfEdge }[] = []
  const seen = new Set<string>()
  const queue: { id: string, via?: WfEdge }[] = nodes.value.filter(n => isTrigger(n) && isConfigured(n) && n.config?.active !== false).map(n => ({ id: n.id }))
  while (queue.length) {
    const s = queue.shift()!
    if (seen.has(s.id)) continue
    seen.add(s.id)
    steps.push(s)
    const n = byId.value.get(s.id)!
    let out = edges.value.filter(e => e.from === s.id)
    if (n.type === 'branch') {
      const c = n.config ?? {}
      const v = String(get(props.payload, c.field ?? '') ?? '')
      const match = c.op === 'not equals' ? v !== String(c.value) : c.op === 'contains' ? v.includes(String(c.value)) : v === String(c.value)
      out = out.filter(e => e.port === (match ? 'yes' : 'no'))
    }
    for (const e of out) queue.push({ id: e.to, via: e })
  }
  return steps
}
const kindOf = (id: string) => item(byId.value.get(id)?.type ?? '').kind
function run() {
  if (running.value || props.loading) return
  stopRun()
  runOpen.value = true
  const steps = plan()
  if (!steps.length) { runTab.value = 'triggers'; announce.value = 'No trigger is set up, so there is nothing to run.'; return }
  runTab.value = 'runs'
  running.value = true
  const record: WfRun = reactive({ n: runs.value.length + 1, at: clock(new Date()), planned: steps.length, state: 'running', steps: [] })
  runs.value.unshift(record)
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const step = (i: number) => {
    const s = steps[i]
    if (!s) {
      running.value = false
      record.state = 'done'
      announce.value = `Test run finished: ${record.steps.length} steps.`
      return
    }
    const n = byId.value.get(s.id)
    if (!n) return step(i + 1)
    const res = props.stepResults[n.id] ?? { ms: 120, credits: 0.1 }
    runState[n.id] = 'running'
    arrived.value = null
    reveal(n.id)
    record.steps.push({ node: n.id, title: n.title, kind: item(n.type).kind, state: 'running', ms: 0, credits: 0 })
    const row = record.steps[record.steps.length - 1]!
    later(RUN_MS, () => {
      if (res.error) {
        runState[n.id] = 'failed'
        Object.assign(row, { state: 'failed', error: res.error, ms: res.ms ?? 0 })
        record.state = 'failed'
        running.value = false
        announce.value = `${n.title} failed: ${res.error}. The run stopped.`
        return
      }
      runState[n.id] = 'done'
      runText[n.id] = duration(res.ms ?? 0)
      Object.assign(row, { state: 'done', ms: res.ms ?? 0, credits: res.credits ?? 0 })
      announce.value = `${n.title} done in ${duration(res.ms ?? 0)}.`
      const next = steps[i + 1]
      // The curve draws as the next step starts
      later(next?.via && !reduce ? TRAVEL_MS : 120, () => {
        step(i + 1)
        if (!next?.via) return
        litEdges[next.via.id] = kindOf(next.via.from)
        arrivedFrom.value = kindOf(next.via.from)
        arrived.value = next.id
      })
    })
  }
  step(0)
}
const triggerRows = computed<WfIssue[]>(() => nodes.value.filter(isTrigger).map(n => ({
  node: n.id,
  title: n.title,
  icon: item(n.type).icon,
  meta: n.config?.source || 'No source',
  tag: !isConfigured(n) ? 'Not configured' : n.config?.active === false ? 'Paused' : 'Active',
  tone: isConfigured(n) && n.config?.active !== false ? 'ok' : 'warn',
})))
const errorRows = computed<WfIssue[]>(() => [
  ...nodes.value.filter(n => !isConfigured(n)).map(n => ({ node: n.id, title: n.title, icon: 'i-hugeicons-alert-02', meta: 'Has no source yet – runs skip it', tag: 'Not configured', tone: 'warn' as const })),
  ...(runs.value[0]?.steps ?? []).filter(s => s.state === 'failed').map(s => ({ node: s.node, title: s.title, icon: 'i-hugeicons-alert-02', meta: s.error ?? '', tag: 'Failed', tone: 'warn' as const })),
])
function closeRun() {
  runOpen.value = false
  nextTick(() => root.value?.querySelector<HTMLElement>('.wfb-tb__run')?.focus())
}
function fromPanel(id: string) {
  select(id, true)
  reveal(id)
}

// ---------- Keyboard ----------
const edgeFocus = ref<{ node: string, i: number } | null>(null)
function nodeConns(id: string) { return edges.value.filter(e => e.from === id || e.to === id) }
function focusEdge(id: string) { nextTick(() => root.value?.querySelector<SVGElement>(`[data-edge="${id}"]`)?.focus()) }
function onNodeKey(e: KeyboardEvent, n: WfNode) {
  const order = flow.value
  const i = order.findIndex(x => x.id === n.id)
  const go = (m?: WfNode) => { if (m) { e.preventDefault(); selected.value = m.id; settingsOpen.value = false; focusNode(m.id) } }
  if (e.altKey && e.key.startsWith('Arrow')) {
    e.preventDefault()
    const d = e.shiftKey ? 50 : 10
    snapshot()
    if (e.key === 'ArrowLeft') n.x -= d
    if (e.key === 'ArrowRight') n.x += d
    if (e.key === 'ArrowUp') n.y -= d
    if (e.key === 'ArrowDown') n.y += d
    changed()
    return
  }
  switch (e.key) {
    case 'ArrowDown': go(byId.value.get(edges.value.find(x => x.from === n.id)?.to ?? '') ?? order[i + 1]); break
    case 'ArrowUp': go(byId.value.get(edges.value.find(x => x.to === n.id)?.from ?? '') ?? order[i - 1]); break
    case 'ArrowLeft':
    case 'ArrowRight': {
      const dir = e.key === 'ArrowLeft' ? -1 : 1
      const row = nodes.value.filter(m => m.id !== n.id && Math.abs(m.y - n.y) < NODE_H && Math.sign(m.x - n.x) === dir).sort((a, b) => Math.abs(a.x - n.x) - Math.abs(b.x - n.x))
      go(row[0] ?? order[i + dir])
      break
    }
    case 'Home': go(order[0]); break
    case 'End': go(order[order.length - 1]); break
    case 'Enter':
    case ' ': e.preventDefault(); select(n.id, true, true); break
    case 'Delete':
    case 'Backspace': e.preventDefault(); removeNode(n.id); break
    case 'a':
    case 'A': {
      if (e.metaKey || e.ctrlKey) return
      const p = portsOf(n).find(q => !edges.value.some(x => x.from === n.id && x.port === q))
      if (p) { e.preventDefault(); openPicker(n.id, p) }
      break
    }
    case 'e':
    case 'E': {
      const list = nodeConns(n.id)
      if (list.length) { e.preventDefault(); edgeFocus.value = { node: n.id, i: 0 }; selectedEdge.value = list[0]!.id; focusEdge(list[0]!.id) }
      break
    }
  }
}
function onEdgeKey(e: KeyboardEvent, edge: WfEdge) {
  const f = edgeFocus.value
  const list = f ? nodeConns(f.node) : [edge]
  const i = Math.max(0, list.findIndex(x => x.id === edge.id))
  const back = (id: string) => { edgeFocus.value = null; selectedEdge.value = null; selected.value = id; focusNode(id) }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const next = list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length]!
    selectedEdge.value = next.id
    focusEdge(next.id)
  }
  else if (e.key === 'ArrowUp') back(edge.from)
  else if (e.key === 'ArrowDown') back(edge.to)
  else if (e.key === 'Delete' || e.key === 'Backspace') { const owner = f?.node ?? edge.from; removeEdge(edge.id); back(owner) }
  else if (e.key === 'Escape') { e.stopPropagation(); back(f?.node ?? edge.from) }
  else return
  e.preventDefault()
}
function onRootKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  const typing = t.matches('input, textarea, [contenteditable]')
  if (e.key === ' ' && !typing && !t.matches('button, [role=button], [role=tab]')) { e.preventDefault(); space.value = true; return }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); return }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) {
    if (e.key === 'Escape' && typing) escape(e)
    return
  }
  if (e.key === 'v' || e.key === 'V') tool.value = 'select'
  else if (e.key === 'c' || e.key === 'C') tool.value = 'comment'
  else if (e.key === '+' || e.key === '=') zoomStep(0.1)
  else if (e.key === '-' || e.key === '_') zoomStep(-0.1)
  else if (e.key === '!' && e.shiftKey) fit()
  else if (e.key === 'Escape') { escape(e); return }
  else return
  e.preventDefault()
}
function onRootKeyUp(e: KeyboardEvent) { if (e.key === ' ') space.value = false }
/** Esc: a dragged connection, the picker, a comment, the settings, the palette, the run panel, the comment tool, the selection */
function escape(e: KeyboardEvent) {
  e.preventDefault()
  if (connecting.value) connecting.value = null
  else if (picker.value) closePicker()
  else if (comments.value.some(c => c.open)) { const c = comments.value.find(x => x.open)!; closeComment(c) }
  else if (settingsOpen.value && selected.value) { settingsOpen.value = false; focusNode(selected.value) }
  else if (paletteOpen.value && root.value?.querySelector('.wfb-pal')?.contains(e.target as Node)) { paletteOpen.value = false; nextTick(() => root.value?.querySelector<HTMLElement>('.wfb-tb__add')?.focus()) }
  else if (runOpen.value) closeRun()
  else if (tool.value === 'comment') tool.value = 'select'
  else if (selected.value) select(null)
}

// Palette: one Tab stop, arrows move
const palActive = ref(0)
const palFlat = computed(() => props.palette.flatMap(g => g.items))
function palKey(e: KeyboardEvent) {
  const n = palFlat.value.length
  let i = palActive.value
  if (e.key === 'ArrowDown') i = (i + 1) % n
  else if (e.key === 'ArrowUp') i = (i - 1 + n) % n
  else if (e.key === 'Home') i = 0
  else if (e.key === 'End') i = n - 1
  else if (e.key === 'Enter') { e.preventDefault(); const it = palFlat.value[i]; if (it) addFromPalette(it); return }
  else return
  e.preventDefault()
  palActive.value = i
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-pal="${i}"]`)?.focus())
}

// ---------- Path bar ----------
const orgItems = computed(() => [
  { value: 'org', label: props.workspace, sub: 'Team · 12 members', icon: 'i-hugeicons-building-03', checked: true },
  { value: 'Personal', label: 'Personal', sub: 'Free', icon: 'i-hugeicons-user' },
  { value: 'Organisation settings', label: 'Organisation settings', icon: 'i-hugeicons-settings-01', divide: true },
  { value: 'Members', label: 'Members', icon: 'i-hugeicons-user-multiple' },
  { value: 'New organisation', label: 'New organisation', icon: 'i-hugeicons-building-06', divide: true },
])
const projectItems = computed(() => [
  { value: props.project, label: props.project, sub: `${nodes.value.length} nodes`, icon: 'i-hugeicons-workflow-square-01', checked: true },
  { value: 'Invoice intake', label: 'Invoice intake', sub: '9 nodes', icon: 'i-hugeicons-workflow-square-01' },
  { value: 'Lead routing', label: 'Lead routing', sub: '6 nodes', icon: 'i-hugeicons-workflow-square-01' },
  { value: 'New workflow', label: 'New workflow', icon: 'i-hugeicons-plus-sign', divide: true },
])
const branchItems = computed(() => [
  { value: 'Main', label: 'Main', sub: 'Production', icon: 'i-hugeicons-git-branch', checked: props.branch === 'Main' },
  { value: 'Staging', label: 'Staging', sub: 'Preview', icon: 'i-hugeicons-git-branch', checked: props.branch === 'Staging' },
  { value: 'enrich-v2', label: 'enrich-v2', sub: 'Draft · 2 changes', icon: 'i-hugeicons-git-branch', checked: props.branch === 'enrich-v2' },
  { value: 'New branch', label: 'New branch', icon: 'i-hugeicons-plus-sign', divide: true },
  { value: 'Compare changes', label: 'Compare changes', icon: 'i-hugeicons-git-compare' },
])
const env = computed(() => (props.branch === 'Main' ? 'Production' : props.branch === 'Staging' ? 'Preview' : 'Draft'))

// ---------- Lifecycle ----------
let ro: ResizeObserver | undefined
onMounted(() => {
  const el = vp.value!
  vpSize.w = el.offsetWidth
  vpSize.h = el.offsetHeight
  paletteOpen.value = !compact.value
  ready.value = true
  reset()
  ro = new ResizeObserver(() => {
    vpSize.w = el.offsetWidth
    vpSize.h = el.offsetHeight
    if (!viewTouched) nextTick(() => fit(true))
  })
  ro.observe(el)
  el.addEventListener('wheel', onWheel, { passive: false })
})
onBeforeUnmount(() => {
  ro?.disconnect()
  vp.value?.removeEventListener('wheel', onWheel)
  timers.forEach(clearTimeout)
})
watch(() => [props.nodes, props.edges, props.empty, props.loading], reset)
watch(selected, (id) => { if (!id) settingsOpen.value = false })

const selNode = computed(() => (selected.value ? byId.value.get(selected.value) ?? null : null))
const maxRunH = computed(() => Math.max(MIN_RUN_H, (root.value?.offsetHeight ?? 830) - 200))
const skeletonNodes = computed(() => props.nodes)
const canRun = computed(() => !props.loading)
</script>

<template>
  <div
    ref="root"
    :data-ready="ready || undefined"
    class="wfb relative flex h-full w-full flex-col overflow-hidden bg-(--as-main) text-[13px] text-(--as-text)"
    :class="[panning && 'cursor-grabbing', space && !panning && 'cursor-grab']"
    @keydown="onRootKey"
    @keyup="onRootKeyUp"
  >
    <div class="relative min-h-0 flex-1 overflow-hidden">
      <!-- Canvas -->
      <div
        ref="vp"
        class="wfb-vp absolute inset-0 overflow-hidden outline-none"
        :class="tool === 'comment' && 'cursor-crosshair'"
        :style="gridStyle"
        role="group"
        aria-label="Workflow canvas"
        aria-roledescription="canvas"
        tabindex="-1"
        @pointerdown="onBackgroundDown"
      >
        <div class="wfb-world absolute top-0 left-0" :class="glide && 'wfb-glide'" :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }" @transitionend="glide = false">
          <!-- Loading: grey cards and neutral curves -->
          <template v-if="loading">
            <svg class="wfb-edges" aria-hidden="true">
              <template v-for="e in edges.length ? edges : props.edges" :key="e.id">
                <path v-if="skeletonNodes.find(n => n.id === e.from) && skeletonNodes.find(n => n.id === e.to)" class="wfb-edge" :d="edgePath(skeletonNodes.find(n => n.id === e.from)!.x + portX(e.port), skeletonNodes.find(n => n.id === e.from)!.y + NODE_H, skeletonNodes.find(n => n.id === e.to)!.x + NODE_W / 2, skeletonNodes.find(n => n.id === e.to)!.y)" />
              </template>
            </svg>
            <div v-for="n in skeletonNodes" :key="n.id" class="wfb-node pointer-events-none" :style="{ left: `${n.x}px`, top: `${n.y}px` }" aria-hidden="true">
              <span class="absolute -top-[22px] left-0"><Skeleton :width="44" :height="8" :radius="4" /></span>
              <span class="wfb-node__head"><Skeleton :width="22" :height="22" :radius="7" /><Skeleton :width="96" :height="9" /><span class="flex-1" /><Skeleton :width="40" :height="18" :radius="5" /></span>
              <span class="pl-8"><Skeleton :width="130" :height="8" /></span>
              <span class="wfb-well"><Skeleton :width="150" :height="8" /></span>
            </div>
          </template>

          <template v-else>
            <svg class="wfb-edges">
              <g v-for="e in edges" :key="e.id">
                <template v-if="byId.get(e.from) && byId.get(e.to)">
                  <path
                    class="wfb-edge-hit"
                    :d="edgePath(byId.get(e.from)!.x + portX(e.port), byId.get(e.from)!.y + NODE_H, byId.get(e.to)!.x + NODE_W / 2, byId.get(e.to)!.y)"
                    :data-edge="e.id"
                    tabindex="-1"
                    role="button"
                    :aria-label="`Connection from ${titleOf(e.from)}${e.port !== 'out' ? ` (${e.port === 'yes' ? 'Yes' : 'No'})` : ''} to ${titleOf(e.to)}`"
                    aria-keyshortcuts="Delete ArrowUp ArrowDown ArrowLeft ArrowRight"
                    @pointerdown.stop="selectedEdge = e.id; selected = null"
                    @keydown="onEdgeKey($event, e)"
                    @blur="edgeFocus && !($event.relatedTarget as Element | null)?.matches?.('.wfb-edge-hit') && (edgeFocus = null)"
                  />
                  <path class="wfb-edge" :data-selected="selectedEdge === e.id || undefined" :d="edgePath(byId.get(e.from)!.x + portX(e.port), byId.get(e.from)!.y + NODE_H, byId.get(e.to)!.x + NODE_W / 2, byId.get(e.to)!.y)" aria-hidden="true" />
                  <path v-if="litEdges[e.id]" class="wfb-edge wfb-edge--lit" :style="{ '--c': `var(--wfb-k-${litEdges[e.id]})` }" :d="edgePath(byId.get(e.from)!.x + portX(e.port), byId.get(e.from)!.y + NODE_H, byId.get(e.to)!.x + NODE_W / 2, byId.get(e.to)!.y)" pathLength="1" aria-hidden="true" />
                </template>
              </g>
              <path v-if="connecting" class="wfb-edge wfb-edge--drag" :d="edgePath(byId.get(connecting.from)!.x + portX(connecting.port), byId.get(connecting.from)!.y + NODE_H, connecting.snap ? byId.get(connecting.snap)!.x + NODE_W / 2 : connecting.x, connecting.snap ? byId.get(connecting.snap)!.y : connecting.y)" />
            </svg>
            <template v-for="e in edges" :key="`t${e.id}`">
              <span
                v-if="e.port !== 'out' && byId.get(e.from) && byId.get(e.to)"
                class="wfb-edge-tag"
                :style="(() => { const p = edgePoint(byId.get(e.from)!.x + portX(e.port), byId.get(e.from)!.y + NODE_H, byId.get(e.to)!.x + NODE_W / 2, byId.get(e.to)!.y, 0.42); return { left: `${p.x}px`, top: `${p.y}px` } })()"
                aria-hidden="true"
              >{{ e.port === 'yes' ? 'Yes' : 'No' }}</span>
            </template>

            <div
              v-for="n in nodes"
              :key="n.id"
              class="wfb-node"
              :data-node="n.id"
              :data-kind="item(n.type).kind"
              :data-run="runState[n.id]"
              :tabindex="focusId === n.id ? 0 : -1"
              role="button"
              :aria-pressed="selected === n.id"
              :aria-label="`${n.title}, ${item(n.type).kind === 'agent' ? 'Agent' : item(n.type).kind[0]!.toUpperCase() + item(n.type).kind.slice(1)}, ${runState[n.id] === 'running' ? 'Running' : runState[n.id] === 'done' ? `done in ${runText[n.id]}` : runState[n.id] === 'failed' ? 'Failed' : faces.get(n.id)!.chip.tone === 'warn' ? 'Not configured' : 'Ready'}`"
              aria-keyshortcuts="Enter Delete A E Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
              :style="{ left: `${n.x}px`, top: `${n.y}px` }"
              @pointerdown="onNodeDown($event, n)"
              @keydown.self="onNodeKey($event, n)"
              @focus="selected !== n.id && (selected = n.id)"
            >
              <WfNodeCard :kind="item(n.type).kind" :icon="isConfigured(n) ? item(n.type).icon : 'i-hugeicons-alert-02'" :title="n.title" :face="faces.get(n.id)!" :run="runState[n.id]" :run-text="runText[n.id]" />
              <svg v-if="runState[n.id] === 'running'" class="wfb-trace" :viewBox="`0 0 ${NODE_W} ${NODE_H}`" aria-hidden="true">
                <g class="wfb-trace__glow"><path v-for="k in 3" :key="k" :class="`wfb-trace__seg wfb-trace__seg--${k}`" :d="TRACE_D" pathLength="1" /></g>
                <path v-for="k in 3" :key="k" :class="`wfb-trace__seg wfb-trace__seg--${k}`" :d="TRACE_D" pathLength="1" />
              </svg>
              <span v-if="arrived === n.id" class="wfb-arrive" :data-from="arrivedFrom" aria-hidden="true" />
              <span v-if="!isTrigger(n)" class="wfb-port wfb-port--in" :data-take="connecting ? (connecting.snap === n.id ? 'snap' : canTake(n.id) ? 'yes' : undefined) : undefined" :data-arrived="arrived === n.id || undefined" aria-hidden="true" />
              <template v-for="p in portsOf(n)" :key="p">
                <span class="wfb-port wfb-port--out" :style="{ left: `${portX(p)}px` }" title="Drag to connect" aria-hidden="true" @pointerdown="onPortDown($event, n, p)" />
                <template v-if="!edges.some(e => e.from === n.id && e.port === p)">
                  <span class="wfb-stem" :style="{ left: `${portX(p)}px` }" aria-hidden="true" />
                  <UTooltip text="Add node" :content="{ side: 'bottom' }" :portal="false">
                    <button
                      type="button"
                      class="wfb-add"
                      :style="{ left: `${portX(p)}px` }"
                      tabindex="-1"
                      :aria-label="`Add node after ${n.title}${p !== 'out' ? ` (${p === 'yes' ? 'Yes' : 'No'})` : ''}`"
                      aria-haspopup="dialog"
                      :aria-expanded="picker?.from === n.id && picker?.port === p"
                      @pointerdown.stop
                      @click.stop="openPicker(n.id, p)"
                    >
                      <UIcon name="i-hugeicons-plus-sign" class="size-2.5" />
                    </button>
                  </UTooltip>
                </template>
              </template>
            </div>

            <!-- Comments -->
            <template v-for="c in comments" :key="c.id">
              <div v-if="c.open" class="wfb-comment" :style="{ left: `${c.x}px`, top: `${c.y}px` }" role="group" :aria-label="`Comment by ${c.author ?? user.name}`" @pointerdown.stop>
                <div class="flex items-center gap-1.5 px-2.5 pt-2">
                  <span class="wfb-avatar">{{ initials }}</span>
                  <b class="truncate text-xs font-medium text-(--as-ink)">{{ c.author ?? user.name }}</b>
                  <small class="text-xs text-(--as-muted)">now</small>
                  <span class="flex-1" />
                  <template v-if="c.text">
                    <button type="button" class="as-icon-btn size-6!" aria-label="Close comment" @click="closeComment(c)"><UIcon name="i-hugeicons-cancel-01" class="size-3.5" /></button>
                  </template>
                  <button v-else type="button" class="as-icon-btn size-6!" aria-label="Post comment" :disabled="!draftText.trim()" :class="!draftText.trim() && 'opacity-40'" @click="postComment(c)"><UIcon name="i-hugeicons-tick-02" class="size-3.5" /></button>
                </div>
                <template v-if="c.text">
                  <p class="px-2.5 pt-1.5 pb-2 text-[13px]/5 whitespace-pre-wrap text-(--as-ink)">{{ c.text }}</p>
                  <div class="flex justify-end gap-1 px-2 pb-2">
                    <button type="button" class="wfb-btn h-6! text-xs!" @click="comments = comments.filter(x => x !== c)">Delete</button>
                    <button type="button" class="wfb-btn h-6! text-xs!" @click="comments = comments.filter(x => x !== c)">Resolve</button>
                  </div>
                </template>
                <textarea
                  v-else
                  ref="commentInput"
                  v-model="draftText"
                  rows="3"
                  class="block w-full resize-none bg-transparent px-2.5 pt-1.5 pb-2 text-[13px]/5 text-(--as-ink) outline-none placeholder:text-(--as-faint)"
                  aria-label="Comment"
                  aria-description="Enter posts, Shift+Enter starts a new line"
                  placeholder="Add a comment…"
                  @keydown="commentKey($event, c)"
                />
              </div>
              <button
                v-else
                type="button"
                class="wfb-pin"
                :data-pin="c.id"
                :style="{ left: `${c.x}px`, top: `${c.y}px` }"
                :aria-label="`Comment by ${c.author ?? user.name}: ${c.text}`"
                @pointerdown.stop
                @click="openComment(c)"
                @keydown.enter.prevent="openComment(c)"
                @keydown="pinKey($event, c)"
              >{{ (c.author ?? user.name).split(/\s+/).map(p => p[0]).join('').slice(0, 2) }}</button>
            </template>
          </template>
        </div>

        <!-- Empty: one centred prompt -->
        <div v-if="!loading && !nodes.length" class="pointer-events-none absolute inset-0 grid place-items-center">
          <div class="pointer-events-auto flex flex-col items-center text-center" @pointerdown.stop>
            <span class="mb-3 grid size-[42px] place-items-center rounded-[10px] bg-(--as-chip) text-(--as-muted)"><UIcon name="i-hugeicons-flash" class="size-[18px]" /></span>
            <p class="text-sm/5 font-medium text-(--as-strong)">Add a trigger</p>
            <p class="mt-1 max-w-[270px] text-[13px]/5 text-(--as-muted)">Every workflow starts with a trigger – drag one in from the palette, or add it here.</p>
            <button type="button" class="wfb-btn mt-4" aria-haspopup="dialog" :aria-expanded="!!picker && !picker.from" @click="(e) => { const b = (e.currentTarget as HTMLElement); openPicker(undefined, undefined, { x: b.offsetLeft + centerX, y: vpSize.h / 2 + 60 }) }">
              <UIcon name="i-hugeicons-plus-sign" class="size-3.5 text-(--as-muted)" />Add trigger
            </button>
          </div>
        </div>
      </div>

      <!-- Path bar -->
      <div class="wfb-path absolute top-1.5 left-2.5 z-20 flex h-9 items-center gap-2" @pointerdown.stop>
        <nav class="wfb-panel flex h-9 items-center gap-0.5 rounded-[10px]! px-1" aria-label="Workflow path">
          <WfMenu :items="orgItems" label="Organisation" trigger-class="wfb-crumb wfb-crumb--org" @select="emit('menu', $event)">
            <span class="grid size-[18px] place-items-center rounded-[5px] bg-(--as-ink) text-[10px] font-medium text-(--as-main)" aria-hidden="true">{{ workspace[0] }}</span>
            <span class="max-w-40 truncate" dir="auto">{{ workspace }}</span>
            <span class="wfb-pill" data-tone="accent">Team</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 text-(--as-muted)" />
          </WfMenu>
          <span class="wfb-sep--org px-1 text-(--as-faint)" aria-hidden="true">/</span>
          <WfMenu :items="projectItems" label="Workflow" trigger-class="wfb-crumb wfb-crumb--project" @select="emit('menu', $event)">
            <span class="max-w-48 truncate" dir="auto" :title="project">{{ project }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 text-(--as-muted)" />
          </WfMenu>
          <span class="wfb-sep--project px-1 text-(--as-faint)" aria-hidden="true">/</span>
          <WfMenu :items="branchItems" label="Branch" trigger-class="wfb-crumb" @select="emit('menu', $event)">
            <span class="max-w-32 truncate" dir="auto">{{ branch }}</span>
            <span class="wfb-pill wfb-env">{{ env }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 text-(--as-muted)" />
          </WfMenu>
        </nav>
        <button type="button" class="wfb-btn wfb-btn--primary wfb-publish" :title="labels.publish ?? 'Publish'" :aria-label="labels.publish ?? 'Publish'" @click="emit('publish', nodes, edges)">
          <UIcon name="i-hugeicons-rocket-01" class="size-3.5" /><span class="wfb-publish__label">{{ labels.publish ?? 'Publish' }}</span>
        </button>
      </div>

      <!-- Palette -->
      <aside v-if="paletteOpen" class="wfb-panel wfb-pal wfb-in-left absolute top-14 bottom-2.5 left-2.5 z-10 flex w-[216px] flex-col rounded-xl!" aria-label="Add nodes" @pointerdown.stop>
          <header class="flex h-10 shrink-0 items-center justify-between pr-1.5 pl-3.5 font-medium text-(--as-strong)">
            Nodes
            <button type="button" class="as-icon-btn" aria-label="Close nodes" @click="paletteOpen = false"><UIcon name="i-hugeicons-cancel-01" class="size-3.5" /></button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto px-1.5 pb-1.5" @keydown="palKey">
            <section v-for="(g, gi) in palette" :key="g.id" :aria-label="g.label" :class="gi > 0 && 'mt-1.5 pt-1.5 shadow-[inset_0_0.5px_0_var(--as-line)]'">
              <h3 class="wfb-group flex h-7 items-center gap-1.5 px-2">{{ g.label }}<span class="font-normal text-(--as-faint)">{{ g.items.length }}</span></h3>
              <button
                v-for="it in g.items"
                :key="it.type"
                type="button"
                class="wfb-pal__item"
                :data-pal="palFlat.indexOf(it)"
                :tabindex="palFlat.indexOf(it) === palActive ? 0 : -1"
                :aria-description="it.description"
                @pointerdown="onPaletteDown($event, it)"
                @focus="palActive = palFlat.indexOf(it)"
              >
                <span class="grid w-[18px] shrink-0 place-items-center"><UIcon :name="it.icon" class="size-[15px] text-(--as-muted)" /></span>
                <span class="truncate">{{ it.label }}</span>
              </button>
            </section>
          </div>
        </aside>

      <!-- Settings -->
        <WfSettings
          v-if="settingsOpen && selNode"
          :key="selNode.id"
          class="wfb-in-right absolute top-2.5 right-2.5 bottom-2.5 z-10"
          :node="selNode"
          :item="item(selNode.type)"
          :nodes="nodes"
          :edges="edges"
          :icons="icons"
          :autofocus="settingsByKey"
          @pointerdown.stop
          @config="patchConfig(selNode.id, $event)"
          @rename="rename(selNode.id, $event)"
          @remove="removeNode(selNode.id)"
          @close="settingsOpen = false; focusNode(selNode.id)"
          @connect="(p, to) => connect(selNode!.id, p, to)"
          @disconnect="removeEdge"
        />

      <!-- Node picker -->
      <div
        v-if="picker"
        ref="pickerEl"
        class="wfb-panel wfb-picker-in absolute z-30 flex max-h-[340px] w-[240px] flex-col overflow-hidden rounded-xl!"
        :style="{ left: `${picker.x}px`, ...(picker.up ? { bottom: `${vpSize.h - picker.y + 14}px` } : { top: `${picker.y + 14}px` }) }"
        role="dialog"
        aria-label="Add a node here"
        @pointerdown.stop
        @focusout="pickerBlur"
        @keydown="pickerKey"
      >
        <label class="flex h-10 shrink-0 items-center gap-2 px-3 shadow-[inset_0_-0.5px_0_var(--as-line)]">
          <UIcon name="i-hugeicons-search-01" class="size-3.5 text-(--as-muted)" />
          <input v-model="pickerQuery" class="min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)" placeholder="Search nodes…" aria-label="Search nodes" :aria-activedescendant="pickerFlat[pickerActive] ? `wfb-pk-${pickerFlat[pickerActive]!.type}` : undefined">
        </label>
        <div class="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" aria-label="Nodes" @pointerdown.prevent @mousedown.prevent>
          <section v-for="(g, gi) in pickerGroups" :key="g.id" :aria-label="g.label" :class="gi > 0 && 'mt-1.5 pt-1.5 shadow-[inset_0_0.5px_0_var(--as-line)]'">
            <h3 class="wfb-group flex h-7 items-center gap-1.5 px-2">{{ g.label }}<span class="font-normal text-(--as-faint)">{{ g.items.length }}</span></h3>
            <div
              v-for="it in g.items"
              :id="`wfb-pk-${it.type}`"
              :key="it.type"
              role="option"
              :aria-selected="pickerFlat[pickerActive] === it"
              :title="it.description"
              class="wfb-pal__item cursor-default"
              :class="pickerFlat[pickerActive] === it && 'bg-(--as-chip)'"
              @pointerenter="pickerActive = pickerFlat.indexOf(it)"
              @click="pickFromPicker(it)"
            >
              <UIcon :name="it.icon" class="size-[15px] shrink-0 text-(--as-muted)" />
              <span class="truncate">{{ it.label }}</span>
            </div>
          </section>
          <p v-if="!pickerFlat.length" class="px-2 py-3 text-center text-xs text-(--as-muted)">No nodes match</p>
        </div>
      </div>

      <!-- Toolbar -->
      <div class="wfb-panel wfb-tb absolute bottom-3.5 z-20 flex h-9 -translate-x-1/2 items-center gap-0.5 rounded-[10px]! p-1" :style="{ left: `${centerX}px` }" role="toolbar" aria-label="Canvas" @pointerdown.stop>
        <UTooltip text="Add node" :portal="false"><button type="button" class="wfb-tb__btn wfb-tb__add" aria-label="Add node" :aria-pressed="paletteOpen" @click="paletteOpen = !paletteOpen"><UIcon name="i-hugeicons-plus-sign" class="size-4" /></button></UTooltip>
        <span class="wfb-tb__sep" aria-hidden="true" />
        <UTooltip text="Select  V" :portal="false"><button type="button" class="wfb-tb__btn" aria-label="Select" aria-keyshortcuts="V" :aria-pressed="tool === 'select'" @click="tool = 'select'"><UIcon name="i-hugeicons-cursor-01" class="size-4" /></button></UTooltip>
        <UTooltip text="Comment  C" :portal="false"><button type="button" class="wfb-tb__btn wfb-tb__comment" aria-label="Comment" aria-keyshortcuts="C" :aria-pressed="tool === 'comment'" @click="tool = tool === 'comment' ? 'select' : 'comment'"><UIcon name="i-hugeicons-comment-01" class="size-4" /></button></UTooltip>
        <span class="wfb-tb__sep" aria-hidden="true" />
        <UTooltip text="Fit to view  ⇧1" :portal="false"><button type="button" class="wfb-tb__btn" aria-label="Fit to view" aria-keyshortcuts="Shift+1" @click="fit()"><UIcon name="i-hugeicons-fit-to-screen" class="size-4" /></button></UTooltip>
        <UTooltip text="Zoom out  −" :portal="false"><button type="button" class="wfb-tb__btn" aria-label="Zoom out" aria-keyshortcuts="-" @click="zoomStep(-0.1)"><UIcon name="i-hugeicons-minus-sign" class="size-4" /></button></UTooltip>
        <UTooltip text="Reset to 100%" :portal="false"><button type="button" class="wfb-tb__zoom h-7 w-11 rounded-md text-xs text-(--as-muted) hover:bg-(--as-chip)" :aria-label="`Zoom ${Math.round(view.z * 100)}%, reset to 100%`" @click="glide = true; zoomTo(1)">{{ Math.round(view.z * 100) }}%</button></UTooltip>
        <UTooltip text="Zoom in  +" :portal="false"><button type="button" class="wfb-tb__btn" aria-label="Zoom in" aria-keyshortcuts="+" @click="zoomStep(0.1)"><UIcon name="i-hugeicons-plus-sign" class="size-4" /></button></UTooltip>
        <span class="wfb-tb__sep" aria-hidden="true" />
        <UTooltip :text="running ? 'Running…' : 'Run test'" :portal="false">
          <button type="button" class="wfb-tb__btn wfb-tb__run" :aria-label="running ? 'Running…' : 'Run workflow'" :disabled="!canRun" @click="run">
            <span v-if="running" class="wfb-spin size-3.5! border-white/40! border-t-white!" aria-hidden="true" />
            <UIcon v-else name="i-hugeicons-play" class="size-4" />
          </button>
        </UTooltip>
      </div>

      <!-- Palette item being dragged: the card itself, at the canvas's zoom -->
      <div v-if="ghost" class="wfb-node wfb-ghost pointer-events-none absolute z-40" :data-kind="ghost.item.kind" :style="{ left: `${ghost.x}px`, top: `${ghost.y}px`, transform: `translate(${-NODE_W / 2 * view.z}px, ${-20 * view.z}px) scale(${view.z})` }" aria-hidden="true">
        <WfNodeCard :kind="ghost.item.kind" :icon="ghost.item.icon" :title="ghost.item.label" :face="cardFace({ id: 'ghost', type: ghost.item.type, title: ghost.item.label, x: 0, y: 0, config: DEFAULT_CONFIG[ghost.item.type] }, titleOf, [])" />
      </div>
    </div>

    <Transition name="wfb-up">
      <WfRunPanel
        v-if="runOpen"
        v-model:tab="runTab"
        v-model:height="runH"
        :runs="runs"
        :payload="payload"
        :triggers="triggerRows"
        :errors="errorRows"
        :running="running"
        :disabled="!canRun"
        :empty="!nodes.length"
        :min-height="MIN_RUN_H"
        :max-height="maxRunH"
        @run="run"
        @close="closeRun"
        @focus-node="fromPanel"
      />
    </Transition>
    <span class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announce }}</span>
  </div>
</template>

<style>
.wfb {
  container: wfb / inline-size;
  --wfb-edge: rgba(0, 0, 0, 0.2);
  --wfb-port: rgba(0, 0, 0, 0.22);
  --wfb-dot: rgba(0, 0, 0, 0.16);
  --wfb-well: rgba(0, 0, 0, 0.027);
  --wfb-field: rgba(0, 0, 0, 0.02);
  --wfb-float: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 4px 16px -4px rgba(0, 0, 0, 0.08);
  --wfb-warn: rgb(196, 50, 10);
  --wfb-warn-soft: rgba(240, 68, 56, 0.1);
  --wfb-ok: rgb(30, 138, 79);
  --wfb-ok-soft: rgba(95, 200, 138, 0.1);
  --wfb-k-trigger: #0070d6;
  --wfb-ks-trigger: rgba(0, 96, 226, 0.08);
  --wfb-k-agent: rgb(166, 81, 240);
  --wfb-ks-agent: rgba(166, 81, 240, 0.1);
  --wfb-k-tool: rgba(0, 0, 0, 0.5);
  --wfb-ks-tool: rgba(0, 0, 0, 0.04);
  --wfb-k-logic: rgb(178, 94, 0);
  --wfb-ks-logic: rgba(242, 138, 46, 0.1);
  --wfb-k-action: rgb(30, 138, 79);
  --wfb-ks-action: rgba(95, 200, 138, 0.1);
  --wfb-primary: rgba(0, 0, 0, 0.88);
  --wfb-on-primary: #fcfcfc;
}
:where(.dark, [data-theme="dark"]) .wfb {
  --wfb-edge: rgba(255, 255, 255, 0.22);
  --wfb-port: rgba(255, 255, 255, 0.26);
  --wfb-dot: rgba(255, 255, 255, 0.12);
  --wfb-well: rgba(255, 255, 255, 0.04);
  --wfb-field: rgba(255, 255, 255, 0.04);
  --wfb-float: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 4px 16px -4px rgba(0, 0, 0, 0.5);
  --wfb-warn: rgb(255, 107, 95);
  --wfb-warn-soft: rgba(255, 107, 95, 0.16);
  --wfb-ok: rgb(95, 200, 138);
  --wfb-ok-soft: rgba(125, 207, 159, 0.14);
  --wfb-k-trigger: #4fb0fe;
  --wfb-ks-trigger: rgba(79, 176, 254, 0.16);
  --wfb-k-agent: rgb(185, 138, 240);
  --wfb-ks-agent: rgba(185, 138, 240, 0.16);
  --wfb-k-tool: rgba(255, 255, 255, 0.55);
  --wfb-ks-tool: rgba(255, 255, 255, 0.06);
  --wfb-k-logic: rgb(242, 161, 92);
  --wfb-ks-logic: rgba(242, 161, 92, 0.14);
  --wfb-k-action: rgb(95, 200, 138);
  --wfb-ks-action: rgba(125, 207, 159, 0.14);
  --wfb-primary: #f4f4f5;
  --wfb-on-primary: #111113;
}
.wfb :focus-visible:not(input, textarea) { outline: 2px solid var(--as-focus); outline-offset: 1px; }
.wfb-vp { background-image: radial-gradient(circle at 1px 1px, var(--wfb-dot) 0.7px, transparent 1.05px); }
.wfb-glide { transition: transform 0.6s cubic-bezier(0.23, 1, 0.32, 1); }
.wfb-panel { background: var(--as-card); box-shadow: var(--wfb-float); }

/* Path bar, buttons */
.wfb-crumb { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 6px 0 8px; border-radius: 6px; color: var(--as-ink); font-weight: 500; }
.wfb-crumb:hover, .wfb-crumb[aria-expanded="true"] { background: var(--as-chip); }
.wfb-pill { padding: 0 5px; border-radius: 4px; background: var(--as-chip); color: var(--as-muted); font-size: 10px; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; }
.wfb-pill[data-tone="accent"] { background: var(--wfb-ks-trigger); color: var(--wfb-k-trigger); }
.wfb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 6px; background: var(--as-card); box-shadow: var(--as-shadow-card); color: var(--as-ink); font-size: 13px; font-weight: 500; }
.wfb-btn:hover:not(:disabled) { background: var(--as-chip-hover); }
.wfb-btn:disabled { cursor: default; }
.wfb-btn--primary { background: var(--wfb-primary); color: var(--wfb-on-primary); box-shadow: none; }
.wfb-btn--primary:hover:not(:disabled) { background: var(--wfb-primary); opacity: 0.9; }

/* Palette */
.wfb-group { color: var(--as-muted); font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; }
.wfb-pal__item { display: flex; align-items: center; gap: 8px; width: 100%; height: 30px; padding: 0 8px; border-radius: 6px; color: var(--as-ink); text-align: left; cursor: grab; touch-action: none; }
.wfb-pal__item:hover { background: var(--as-chip); }

/* Toolbar */
.wfb-tb__btn { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; color: var(--as-muted); transition: background-color 0.14s ease, color 0.14s ease; }
.wfb-tb__btn:hover:not(:disabled) { background: var(--as-chip); color: var(--as-ink); }
.wfb-tb__btn[aria-pressed="true"] { background: var(--as-chip); color: var(--as-ink); }
.wfb-tb__add[aria-pressed="true"], .wfb-tb__add[aria-pressed="true"]:hover { background: var(--wfb-ks-trigger); color: var(--wfb-k-trigger); }
.wfb-tb__run, .wfb-tb__run:hover:not(:disabled) { background: var(--wfb-k-trigger); color: #fff; }
.wfb-tb__run:disabled { opacity: 0.55; }
.wfb-tb__sep { width: 0.5px; height: 16px; margin: 0 4px; background: var(--as-line-strong); }

/* Nodes */
.wfb-node { position: absolute; display: flex; flex-direction: column; gap: 8px; width: 272px; height: 110px; padding: 12px 12px 4px; border-radius: 10px; background: var(--as-card); box-shadow: var(--as-shadow-card); cursor: default; touch-action: none; transition: box-shadow 0.16s; }
.wfb-node[aria-pressed="true"] { box-shadow: 0 0 0 1px var(--wfb-k-trigger), 0 1px 2px rgba(0, 0, 0, 0.05); }
.wfb-node:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--as-focus); }
.wfb-kind { position: absolute; top: -26px; left: 0; padding: 2px 6px; border-radius: 5px; font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--wfb-k-tool); background: var(--wfb-ks-tool); }
.wfb-tile { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 7px; background: var(--as-chip); color: var(--as-text); }
.wfb-node__head { display: flex; align-items: center; gap: 8px; height: 24px; }
.wfb-node__title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--as-ink); font-weight: 500; }
.wfb-chip { display: flex; align-items: center; gap: 4px; flex: none; height: 20px; padding: 0 6px; border-radius: 5px; background: var(--as-chip); color: var(--as-muted); font-size: 11px; font-weight: 500; line-height: 16px; }
.wfb-chip[data-tone="warn"] { background: var(--wfb-warn-soft); color: var(--wfb-warn); }
.wfb-chip[data-tone="ok"] { background: var(--wfb-ok-soft); color: var(--wfb-ok); }
.wfb-chip[data-tone="accent"] { background: var(--wfb-ks-trigger); color: var(--wfb-k-trigger); }
.wfb-chip--pop { animation: wfb-swap 0.42s cubic-bezier(0.23, 1, 0.32, 1) both; }
.wfb-node__line { height: 18px; padding-left: 32px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; line-height: 18px; }
.wfb-node__line[data-warn] { color: var(--wfb-warn); }
.wfb-well { display: flex; align-items: center; height: 36px; margin: 0 -8px; padding: 6px 8px; border-radius: 7px; background: var(--wfb-well); overflow: hidden; }
.wfb-well__row { display: flex; gap: 4px; min-width: 0; margin: -3px; padding: 3px; overflow: hidden; }
.wfb-mono { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--as-muted); font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 16px; }
.wfb-tag, .wfb-file { display: flex; align-items: center; flex: none; gap: 3px; height: 24px; padding: 0 7px; border-radius: 7px; background: var(--as-card); box-shadow: var(--as-shadow-card); font-size: 12px; line-height: 18px; white-space: nowrap; }
.wfb-file { gap: 5px; padding: 0 8px 0 7px; }
.wfb-tag[data-model] { color: var(--wfb-k-agent); background-image: linear-gradient(var(--wfb-ks-agent), var(--wfb-ks-agent)); }
.wfb-node[data-kind="trigger"] .wfb-kind { color: var(--wfb-k-trigger); background: var(--wfb-ks-trigger); }
.wfb-node[data-kind="agent"] .wfb-kind { color: var(--wfb-k-agent); background: var(--wfb-ks-agent); }
.wfb-node[data-kind="logic"] .wfb-kind { color: var(--wfb-k-logic); background: var(--wfb-ks-logic); }
.wfb-node[data-kind="action"] .wfb-kind { color: var(--wfb-k-action); background: var(--wfb-ks-action); }
.wfb-ghost { opacity: 0.92; transform-origin: 0 0; box-shadow: var(--wfb-float); }

/* Ports, + buttons */
.wfb-port { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--as-card); box-shadow: 0 0 0 1px var(--wfb-port); transition: box-shadow 0.16s, background-color 0.16s; }
.wfb-port--in { top: 0; left: 136px; }
.wfb-port--out { top: 110px; cursor: crosshair; }
.wfb-port--out::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; }
.wfb-port--out:hover { box-shadow: 0 0 0 1px var(--wfb-k-trigger); }
.wfb-port[data-take="yes"] { box-shadow: 0 0 0 1.5px var(--wfb-k-trigger); }
.wfb-port[data-take="snap"] { background: var(--wfb-k-trigger); box-shadow: 0 0 0 1.5px var(--wfb-k-trigger), 0 0 0 4px var(--wfb-ks-trigger); }
.wfb-port[data-arrived] { animation: wfb-port-glow 0.7s cubic-bezier(0.23, 1, 0.32, 1) both; }
.wfb-stem { position: absolute; top: 114px; width: 1px; height: 6px; margin-left: -0.5px; background: var(--wfb-edge); }
.wfb-add { position: absolute; top: 120px; display: grid; place-items: center; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%; background: var(--wfb-k-trigger); color: #fff; }
.wfb-add::after { content: ""; position: absolute; inset: -6px; }
.wfb-add[aria-expanded="true"] { box-shadow: 0 0 0 3px var(--wfb-ks-trigger); }

/* Edges */
.wfb-edges { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: visible; }
.wfb-edge { fill: none; stroke: var(--wfb-edge); stroke-width: 1.25; pointer-events: none; }
.wfb-edge[data-selected] { stroke: var(--wfb-k-trigger); stroke-width: 2; }
.wfb-edge-hit { fill: none; stroke: transparent; stroke-width: 12; cursor: pointer; outline: none; }
.wfb-edge-hit:focus-visible + .wfb-edge { stroke: var(--wfb-k-trigger); stroke-width: 2.5; filter: drop-shadow(0 0 3px var(--wfb-ks-trigger)); }
.wfb-edge--lit { stroke: var(--wfb-k-trigger); stroke-width: 1.6; stroke-dasharray: 1; animation: wfb-draw 0.52s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.wfb-edge--drag { stroke: var(--wfb-k-trigger); stroke-width: 1.5; stroke-dasharray: 4 4; }
.wfb-edge-tag { position: absolute; translate: -50% -50%; padding: 1px 5px; border-radius: 4px; background: var(--as-card); box-shadow: var(--as-shadow-card); color: var(--as-muted); font-size: 10px; font-weight: 500; line-height: 14px; letter-spacing: 0.5px; text-transform: uppercase; pointer-events: none; }

/* Run */
.wfb-trace { position: absolute; inset: 0; width: 272px; height: 110px; overflow: visible; pointer-events: none; --tc: var(--wfb-k-trigger); }
.wfb-node[data-kind="agent"] .wfb-trace, .wfb-arrive[data-from="agent"] { --tc: var(--wfb-k-agent); }
.wfb-node[data-kind="logic"] .wfb-trace, .wfb-arrive[data-from="logic"] { --tc: var(--wfb-k-logic); }
.wfb-node[data-kind="action"] .wfb-trace, .wfb-arrive[data-from="action"] { --tc: var(--wfb-k-action); }
.wfb-node[data-kind="tool"] .wfb-trace, .wfb-arrive[data-from="tool"] { --tc: var(--wfb-k-tool); }
.wfb-trace__seg { fill: none; stroke: var(--tc); stroke-width: 1; stroke-linecap: round; opacity: 0; animation: 1.5s linear forwards; }
.wfb-trace__glow { filter: blur(4px); }
.wfb-trace__glow .wfb-trace__seg { stroke-width: 3.5; }
.wfb-trace__seg--1 { stroke-dasharray: 0.22 0.78; animation-name: wfb-trace1; }
.wfb-trace__seg--2 { stroke-dasharray: 0.14 0.86; animation-name: wfb-trace2; }
.wfb-trace__seg--3 { stroke-dasharray: 0.06 0.94; animation-name: wfb-trace3; }
.wfb-arrive { position: absolute; inset: 0; border-radius: 10px; pointer-events: none; opacity: 0; animation: wfb-arrive 0.7s cubic-bezier(0.2, 0, 0.25, 1) forwards; --tc: var(--wfb-k-trigger); }
.wfb-arrive::before { content: ""; position: absolute; top: -48px; left: 88px; width: 96px; height: 96px; border-radius: 50%; background: radial-gradient(circle, var(--tc) 0%, transparent 66%); opacity: 0.22; }
.wfb-spin { display: inline-block; flex: none; width: 10px; height: 10px; border: 1.5px solid var(--wfb-ks-trigger); border-top-color: var(--wfb-k-trigger); border-radius: 50%; animation: wfb-turn 0.8s linear infinite; }
.wfb-run { position: relative; display: flex; flex: none; flex-direction: column; background: var(--as-main); box-shadow: inset 0 0.5px 0 var(--as-line-strong); }
.wfb-row { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 10px 0 8px; border-radius: 6px; text-align: left; }
.wfb-row:hover { background: var(--as-hover); }
.wfb-row__name { flex: none; max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--as-ink); }
.wfb-mark { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; background: var(--wfb-ok-soft); color: var(--wfb-ok); }
.wfb-mark[data-tone="warn"] { background: var(--wfb-warn-soft); color: var(--wfb-warn); }
.wfb-tagx { flex: none; padding: 0 6px; border-radius: 4px; font-size: 11px; line-height: 16px; background: var(--wfb-ok-soft); color: var(--wfb-ok); }
.wfb-tagx[data-tone="warn"] { background: var(--wfb-warn-soft); color: var(--wfb-warn); }
.wfb-step-in { animation: wfb-rise 0.32s cubic-bezier(0.22, 1, 0.36, 1) both; }
.wfb-step-in .wfb-mark { animation: wfb-mark-pop 0.26s cubic-bezier(0.22, 1, 0.36, 1) both; }
.wfb-in-left { animation: wfb-in-left 0.26s cubic-bezier(0.22, 1, 0.36, 1) both; }
.wfb-in-right { animation: wfb-in-right 0.26s cubic-bezier(0.22, 1, 0.36, 1) both; }
.wfb-picker-in { transform-origin: top center; animation: wfb-picker-pop 0.2s cubic-bezier(0.22, 1, 0.36, 1) both; }
.wfb-add { transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1); }
.wfb-add:hover, .wfb-add[aria-expanded="true"] { transform: scale(1.12); }
.wfb-bar-run { animation: wfb-breathe 1s ease-in-out infinite alternate; }

/* Settings */
.wfb-set { display: flex; flex-direction: column; width: 320px; border-radius: 12px; }
.wfb-field { display: flex; flex-direction: column; gap: 6px; }
.wfb-label { color: var(--as-text); font-size: 12px; font-weight: 500; line-height: 16px; }
.wfb-input { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 8px 0 10px; border-radius: 7px; background: var(--wfb-field); box-shadow: var(--as-shadow-field); color: var(--as-ink); font-size: 13px; line-height: 20px; outline: none; }
.wfb-input:focus { box-shadow: inset 0 0 0 1px var(--as-focus); }
.wfb-select { cursor: default; }
.wfb-textarea { display: block; height: auto; min-height: 94px; padding: 7px 10px; border-radius: 8px; resize: none; }
.wfb-pick { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border-radius: 6px; color: var(--as-text); font-size: 12px; box-shadow: inset 0 0 0 0.5px var(--as-line-strong); transition: background-color 0.14s, color 0.14s, box-shadow 0.14s; }
.wfb-pick[aria-pressed="true"] { padding-right: 6px; background: var(--wfb-ks-trigger); color: var(--wfb-k-trigger); box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--wfb-k-trigger) 34%, transparent); }
.wfb-code { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--wfb-well); box-shadow: inset 0 0 0 0.5px var(--as-line); color: var(--as-text); font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace; font-size: 11.5px; line-height: 18px; white-space: pre-wrap; word-break: break-all; }
.wfb-radio { appearance: none; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--as-line-strong); }
.wfb-radio:checked { box-shadow: inset 0 0 0 4px var(--wfb-k-trigger); }
.wfb-switch { appearance: none; position: relative; width: 26px; height: 16px; border-radius: 8px; background: var(--as-line-strong); transition: background-color 0.16s; }
.wfb-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #fff; transition: translate 0.16s; }
.wfb-switch:checked { background: var(--as-ink); }
.wfb-switch:checked::after { translate: 10px 0; background: var(--as-main); }

/* Menus, comments */
.wfb-pop { border-radius: 10px; background: var(--as-card); box-shadow: var(--wfb-float); }
.wfb-comment { position: absolute; z-index: 5; width: 216px; border-radius: 10px; background: var(--as-card); box-shadow: var(--wfb-float); }
.wfb-avatar, .wfb-pin { display: grid; place-items: center; flex: none; border-radius: 50%; background: var(--wfb-ks-trigger); color: var(--wfb-k-trigger); font-size: 8px; font-weight: 500; }
.wfb-avatar { width: 16px; height: 16px; }
.wfb-pin { position: absolute; z-index: 5; width: 26px; height: 26px; border-radius: 50% 50% 50% 4px; font-size: 10px; box-shadow: 0 0 0 1.5px var(--as-card), var(--wfb-float); translate: 0 -100%; }

/* Panels slide and fade in */
.wfb-up-enter-active { overflow: hidden; transition: height 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease; }
.wfb-up-enter-from { height: 0 !important; opacity: 0; }
@keyframes wfb-swap { from { opacity: 0; transform: translateY(3px); } }
@keyframes wfb-mark-pop { from { opacity: 0; transform: scale(0.6); } }
@keyframes wfb-in-left { from { opacity: 0; transform: translateX(-8px); } }
@keyframes wfb-in-right { from { opacity: 0; transform: translateX(8px); } }
@keyframes wfb-picker-pop { from { opacity: 0; transform: scale(0.97) translateY(-4px); } }
@keyframes wfb-trace1 { 0% { stroke-dashoffset: 0.11; opacity: 0; } 18%, 80% { opacity: 1; } 100% { stroke-dashoffset: -0.89; opacity: 0; } }
@keyframes wfb-trace2 { 0% { stroke-dashoffset: 0.07; opacity: 0; } 18%, 80% { opacity: 1; } 100% { stroke-dashoffset: -0.93; opacity: 0; } }
@keyframes wfb-trace3 { 0% { stroke-dashoffset: 0.03; opacity: 0; } 18%, 80% { opacity: 1; } 100% { stroke-dashoffset: -0.97; opacity: 0; } }
@keyframes wfb-arrive { 22% { opacity: 1; } }
@keyframes wfb-port-glow { from { scale: 1.4; background: var(--wfb-k-trigger); box-shadow: 0 0 0 1.5px var(--wfb-k-trigger), 0 0 8px var(--wfb-k-trigger); } }
@keyframes wfb-draw { from { stroke-dashoffset: 1; } }
@keyframes wfb-turn { to { rotate: 360deg; } }
@keyframes wfb-rise { from { opacity: 0; translate: 0 4px; } }
@keyframes wfb-breathe { to { opacity: 0.5; } }

@media (prefers-reduced-motion: reduce) {
  .wfb-glide { transition: none; }
  .wfb-edge--lit, .wfb-step-in, .wfb-step-in .wfb-mark, .wfb-chip--pop, .wfb-in-left, .wfb-in-right, .wfb-picker-in, .wfb-port[data-arrived] { animation: none; }
  .wfb-trace__seg { stroke-dasharray: none; opacity: 1; animation: none; }
  .wfb-trace__glow, .wfb-arrive { display: none; }
  .wfb-up-enter-active { transition: opacity 0.16s; }
  .wfb-up-enter-from { height: auto !important; }
}
.as-root[data-narrow] .wfb-path { left: 52px; }
@container wfb (max-width: 703px) {
  .wfb-crumb--org, .wfb-sep--org, .wfb-env { display: none; }
}
@container wfb (max-width: 639px) {
  .wfb:not([data-ready]) .wfb-pal { display: none; }
  .wfb-publish { width: 28px; padding: 0; }
  .wfb-publish__label, .wfb-tb__comment, .wfb-tb__zoom { display: none; }
}
@container wfb (max-width: 467px) {
  .wfb-crumb--project, .wfb-sep--project { display: none; }
}
</style>
