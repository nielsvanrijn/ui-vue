<script lang="ts">
import { fmtCost, fmtShare, fmtTokens, fmtTokensShort, type OutcomeTone, type SourceKind, type TokenLink, type TokenModel, type TokenOutcome, type TokenSource, type TokenUnit } from './model'
import type { Glyph } from './TokenFlowGlyph.vue'

export type { OutcomeTone, SourceKind, TokenApp, TokenLink, TokenModel, TokenOutcome, TokenSource, TokenUnit } from './model'

const KIND_ICON: Record<SourceKind, string> = {
  system: 'i-hugeicons-settings-02',
  user: 'i-hugeicons-user',
  agent: '',
  tool: 'i-hugeicons-wrench-01',
  file: 'i-hugeicons-file-01',
  memory: 'i-hugeicons-brain',
}
const TONE_ICON: Record<OutcomeTone, string> = {
  delivered: 'i-hugeicons-checkmark-circle-02',
  retried: 'i-hugeicons-repeat',
  wasted: 'i-hugeicons-cancel-circle',
}
const SRC_W = 164
const SRC_H = 64
const MOD_W = 188
const MOD_H = 72
const LINE_H = 36
const GAP = 8
const INSET = 10
/** A card's band stack keeps this much room above and below */
const PAD = 6
/** Pixels the whole run's flow spans */
const FLOW = 114
const DIALOG_W = 256
/** Seconds the shown numbers need to catch up about two thirds of the way */
const TAU = 0.35
/** The band scale settles more slowly */
const SCALE_TAU = 1
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import { useKeepInside } from '../_shared/keep-inside'
import TokenFlowGlyph from './TokenFlowGlyph.vue'

export interface TokenFlowProps {
  sources: TokenSource[]
  models: TokenModel[]
  outcomes: TokenOutcome[]
  links: TokenLink[]
  /** The last run's totals – a badge compares once the run is done */
  previous?: { tokens?: number, cost?: number }
  /** Controlled, for v-model:unit */
  unit?: TokenUnit
  defaultUnit?: TokenUnit
  /** The run is still going */
  streaming?: boolean
  title?: string
  /** Diagram height in px; grows when a column needs more */
  height?: number
}

const props = withDefaults(defineProps<TokenFlowProps>(), {
  previous: undefined,
  unit: undefined,
  defaultUnit: 'tokens',
  streaming: false,
  title: 'Token flow',
  height: 436,
})
const emit = defineEmits<{ 'update:unit': [unit: TokenUnit] }>()

const uid = useId()
const unitState = ref<TokenUnit>(props.defaultUnit)
const unit = computed(() => props.unit ?? unitState.value)
function setUnit(u: TokenUnit) {
  if (u === unit.value) return
  unitState.value = u
  emit('update:unit', u)
}
function onSwitchKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  const u = unit.value === 'tokens' ? 'cost' : 'tokens'
  setUnit(u)
  nextTick(() => (e.currentTarget as HTMLElement)?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}

// ---- Data ---------------------------------------------------------------
const srcIds = computed(() => new Set(props.sources.map(s => s.id)))
const modIds = computed(() => new Map(props.models.map(m => [m.id, m])))
const outIds = computed(() => new Set(props.outcomes.map(o => o.id)))

// Only neighbouring columns; the same pair twice is added up
const targets = computed(() => {
  const map = new Map<string, { from: string, to: string, tokens: number, cost: number }>()
  for (const l of props.links) {
    if (!Number.isFinite(l.tokens) || l.tokens < 0) continue
    const toModel = srcIds.value.has(l.from) && modIds.value.has(l.to)
    const fromModel = modIds.value.has(l.from) && outIds.value.has(l.to)
    if (!toModel && !fromModel) continue
    const price = modIds.value.get(toModel ? l.to : l.from)?.price ?? 0
    const cost = l.cost ?? (l.tokens * price) / 1e6
    const key = `${l.from}>${l.to}`
    const prev = map.get(key)
    map.set(key, { from: l.from, to: l.to, tokens: (prev?.tokens ?? 0) + l.tokens, cost: (prev?.cost ?? 0) + cost })
  }
  return map
})

// What's drawn eases toward the targets, smoothed by the clock
const shown = reactive(new Map<string, { tokens: number, cost: number }>())
for (const [k, t] of targets.value) shown.set(k, { tokens: t.tokens, cost: t.cost })
const mix = ref(unit.value === 'cost' ? 1 : 0)

// Px per token (and per dollar): the whole run, or the last one while this one streams, spans FLOW
const scaleTarget = computed(() => {
  let tok = 0
  let cost = 0
  for (const t of targets.value.values()) if (srcIds.value.has(t.from)) { tok += t.tokens; cost += t.cost }
  const p = props.streaming ? props.previous : undefined
  return { tokens: FLOW / Math.max(1, tok, p?.tokens ?? 0), cost: FLOW / Math.max(1e-6, cost, p?.cost ?? 0) }
})
const scale = reactive({ ...scaleTarget.value })
const flowing = ref(false)
let reduced = false
function frame(ms: number) {
  const dt = Math.min(0.1, ms / 1000)
  const a = 1 - Math.exp(-dt / TAU)
  let moving = false
  for (const [k, t] of targets.value) {
    const s = shown.get(k)
    if (!s) { shown.set(k, { tokens: 0, cost: 0 }); moving = true; continue }
    const dTok = t.tokens - s.tokens
    const dCost = t.cost - s.cost
    if (Math.abs(dTok) > 0.5 || Math.abs(dCost) > 1e-6) {
      s.tokens = Math.abs(dTok) < 1 ? t.tokens : s.tokens + dTok * a
      s.cost = Math.abs(dCost) < 1e-5 ? t.cost : s.cost + dCost * a
      moving = true
    }
  }
  for (const k of [...shown.keys()]) if (!targets.value.has(k)) shown.delete(k)
  const b = 1 - Math.exp(-dt / SCALE_TAU)
  for (const k of ['tokens', 'cost'] as const) {
    const d = scaleTarget.value[k] - scale[k]
    if (Math.abs(d) > scale[k] * 1e-4) { scale[k] += d * b; moving = true }
    else scale[k] = scaleTarget.value[k]
  }
  const m = unit.value === 'cost' ? 1 : 0
  if (Math.abs(m - mix.value) > 0.002) { mix.value += (m - mix.value) * (1 - Math.exp(-dt / 0.12)); moving = true }
  else mix.value = m
  flowing.value = moving
}
function kick() {
  if (reduced) {
    shown.clear()
    for (const [k, t] of targets.value) shown.set(k, { tokens: t.tokens, cost: t.cost })
    mix.value = unit.value === 'cost' ? 1 : 0
    Object.assign(scale, scaleTarget.value)
    return
  }
  flowing.value = true
}
watch([targets, unit, scaleTarget], kick)

const val = (k: string) => shown.get(k) ?? { tokens: 0, cost: 0 }
// Numbers count up with the bands but drop at once, e.g. when a new run starts
const textVal = (k: string) => {
  const v = val(k)
  const t = targets.value.get(k)
  return t ? { tokens: Math.min(v.tokens, t.tokens), cost: Math.min(v.cost, t.cost) } : v
}
const sum = (keys: string[]) => keys.reduce((a, k) => ({ tokens: a.tokens + textVal(k).tokens, cost: a.cost + textVal(k).cost }), { tokens: 0, cost: 0 })
const keysOf = (id: string, side: 'from' | 'to') => [...targets.value.values()].filter(t => t[side] === id).map(t => `${t.from}>${t.to}`)

interface NodeNums { tokens: number, cost: number }
const nums = computed(() => {
  const map = new Map<string, NodeNums>()
  for (const s of props.sources) map.set(s.id, sum(keysOf(s.id, 'from')))
  for (const m of props.models) {
    const i = sum(keysOf(m.id, 'to'))
    const o = sum(keysOf(m.id, 'from'))
    map.set(m.id, { tokens: Math.max(i.tokens, o.tokens), cost: Math.max(i.cost, o.cost) })
  }
  for (const o of props.outcomes) map.set(o.id, sum(keysOf(o.id, 'to')))
  return map
})
const total = computed(() => props.sources.reduce((a, s) => ({ tokens: a.tokens + nums.value.get(s.id)!.tokens, cost: a.cost + nums.value.get(s.id)!.cost }), { tokens: 0, cost: 0 }))
const amount = (n: NodeNums) => (unit.value === 'cost' ? n.cost : n.tokens)

// ---- Colors and glyphs --------------------------------------------------
const kindColor = (k?: SourceKind) => `var(--ui-tflc-k-${k ?? 'system'})`
const toneColor = (t?: OutcomeTone) => `var(--ui-tflc-${t ?? 'delivered'})`
const colorOf = (id: string) => {
  const s = props.sources.find(x => x.id === id)
  if (s) return s.color ?? kindColor(s.kind)
  const o = props.outcomes.find(x => x.id === id)
  if (o) return o.color ?? toneColor(o.tone)
  return modIds.value.get(id)?.color ?? 'var(--ui-tflc-hub)'
}
function glyphOf(id: string): Glyph {
  const s = props.sources.find(x => x.id === id)
  if (s) {
    const color = s.color ?? kindColor(s.kind)
    if (s.avatar) return { type: 'avatar', src: s.avatar }
    if (s.kind === 'agent') return { type: 'mark', color }
    if (s.kind === 'file' || s.file) return { type: 'file', ext: s.file ?? 'doc', color: s.color ?? (s.file === 'pdf' ? 'var(--tflc-doc-ink)' : color) }
    return { type: 'icon', name: KIND_ICON[s.kind ?? 'system'], color }
  }
  const o = props.outcomes.find(x => x.id === id)
  if (o) return { type: 'icon', name: TONE_ICON[o.tone ?? 'delivered'], color: o.color ?? toneColor(o.tone) }
  const m = modIds.value.get(id)
  return { type: 'logo', name: m?.logo, letter: (m?.label ?? '?').charAt(0), color: m?.logoColor }
}
const labelOf = (id: string) => props.sources.find(x => x.id === id)?.label ?? modIds.value.get(id)?.label ?? props.outcomes.find(x => x.id === id)?.label ?? id

// ---- Layout -------------------------------------------------------------
const root = ref<HTMLElement | null>(null)
// The bands swell slowly; only the switch between units needs every frame
useTicker(root, frame, { active: flowing, fps: () => (mix.value === (unit.value === 'cost' ? 1 : 0) ? 15 : 60) })
const width = ref(724)
const compact = computed(() => width.value < 600)
const oneLine = (n: number) => n > 7
const colSpec = computed(() => {
  const sw = compact.value ? 72 : SRC_W
  const mw = compact.value ? Math.min(MOD_W, Math.max(120, width.value - 2 * sw - 64)) : MOD_W
  return [
    { ids: props.sources.map(s => s.id), w: sw, h: oneLine(props.sources.length) ? LINE_H : SRC_H, x: 0 },
    { ids: props.models.map(m => m.id), w: mw, h: oneLine(props.models.length) ? LINE_H : MOD_H, x: (width.value - mw) / 2 },
    { ids: props.outcomes.map(o => o.id), w: sw, h: oneLine(props.outcomes.length) ? LINE_H : SRC_H, x: width.value - sw },
  ]
})
// A card grows when its band stack would not fit
const cardH = (id: string, base: number) => {
  const side = (s: 'from' | 'to') => keysOf(id, s).reduce((a, k) => a + bandW(k), 0)
  return Math.max(base, side('from') + 2 * PAD, side('to') + 2 * PAD)
}
const colHeights = computed(() => colSpec.value.map(c => c.ids.map(id => (c.h === LINE_H ? c.h : cardH(id, c.h)))))
const H = computed(() => Math.max(props.height, ...colHeights.value.map(hs => hs.reduce((a, h) => a + h + GAP, -GAP) + 2 * PAD)))
// Finer steps than a screen shows would only cost work
const tenth = (v: number) => Math.round(v * 10) / 10
interface Card { id: string, col: 0 | 1 | 2, x: number, y: number, w: number, h: number, i: number, line: boolean }
const cards = computed(() => {
  const list: Card[] = []
  colSpec.value.forEach((c, col) => {
    const hs = colHeights.value[col]!
    let y = (H.value - hs.reduce((a, h) => a + h + GAP, -GAP)) / 2
    c.ids.forEach((id, i) => {
      list.push({ id, col: col as 0 | 1 | 2, x: c.x, y: tenth(y), w: c.w, h: tenth(hs[i]!), i, line: c.h === LINE_H })
      y += hs[i]! + GAP
    })
  })
  return list
})
const cardById = computed(() => new Map(cards.value.map(c => [c.id, c])))
// The waves are as wide as this and half a lap apart
const waveW = computed(() => Math.round(width.value * 0.42))
const waveGap = computed(() => (width.value + waveW.value) / 2)

const bandW = (k: string) => {
  const v = val(k)
  return v.tokens * scale.tokens * (1 - mix.value) + v.cost * scale.cost * mix.value
}

interface Band { key: string, from: string, to: string, d: string, x0: number, x1: number, c0: string, c1: string, o0: number, o1: number }
const bands = computed<Band[]>(() => {
  const order = new Map(cards.value.map(c => [c.id, c.col * 1000 + c.i]))
  const all = [...targets.value.values()].map(t => ({ ...t, key: `${t.from}>${t.to}`, w: bandW(`${t.from}>${t.to}`) }))
  const offOut = new Map<string, number>()
  const offIn = new Map<string, number>()
  const stack = (id: string, side: 'from' | 'to') => {
    const mine = all.filter(b => b[side] === id).sort((a, b) => order.get(side === 'from' ? a.to : a.from)! - order.get(side === 'from' ? b.to : b.from)!)
    const tall = mine.reduce((a, b) => a + b.w, 0)
    const c = cardById.value.get(id)!
    let y = c.y + c.h / 2 - tall / 2
    const at = new Map<string, number>()
    for (const b of mine) { at.set(b.key, y); y += b.w }
    return at
  }
  for (const c of cards.value) {
    for (const [k, y] of stack(c.id, 'from')) offOut.set(k, y)
    for (const [k, y] of stack(c.id, 'to')) offIn.set(k, y)
  }
  return all.filter(b => b.w > 0.05).map((b) => {
    const a = cardById.value.get(b.from)!
    const z = cardById.value.get(b.to)!
    const x0 = a.x + a.w - INSET
    const x1 = z.x + INSET
    const y0 = tenth(offOut.get(b.key)!)
    const y1 = tenth(offIn.get(b.key)!)
    const e0 = tenth(offOut.get(b.key)! + b.w)
    const e1 = tenth(offIn.get(b.key)! + b.w)
    const xm = (x0 + x1) / 2
    const d = `M${x0} ${y0}C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}L${x1} ${e1}C${xm} ${e1} ${xm} ${e0} ${x0} ${e0}Z`
    const intoModel = modIds.value.has(b.to)
    const model = modIds.value.get(intoModel ? b.to : b.from)!
    const side = colorOf(intoModel ? b.from : b.to)
    // A band keeps its source's or outcome's colour and thins out toward the model
    const hub = model.color ?? side
    return intoModel
      ? { key: b.key, from: b.from, to: b.to, d, x0, x1, c0: side, c1: hub, o0: 1, o1: 0.6 }
      : { key: b.key, from: b.from, to: b.to, d, x0, x1, c0: hub, c1: side, o0: 0.6, o1: 1 }
  })
})

// ---- Lit path -----------------------------------------------------------
const active = ref<string | null>(null)
const lit = computed(() => {
  const id = active.value
  if (!id) return null
  const keys = new Set<string>()
  const nodes = new Set<string>([id])
  const all = [...targets.value.values()]
  const add = (t: { from: string, to: string }) => { keys.add(`${t.from}>${t.to}`); nodes.add(t.from); nodes.add(t.to) }
  if (modIds.value.has(id)) all.filter(t => t.from === id || t.to === id).forEach(add)
  else if (srcIds.value.has(id)) {
    const ms = new Set(all.filter(t => t.from === id).map(t => t.to))
    all.filter(t => t.from === id || ms.has(t.from)).forEach(add)
  }
  else {
    const ms = new Set(all.filter(t => t.to === id).map(t => t.from))
    all.filter(t => t.to === id || ms.has(t.to)).forEach(add)
  }
  return { keys, nodes }
})

// ---- Card text ----------------------------------------------------------
const shareOf = (id: string) => fmtShare(amount(nums.value.get(id)!), amount(total.value))
const shareNum = (id: string) => (amount(total.value) ? amount(nums.value.get(id)!) / amount(total.value) : 0)
const priceOf = (id: string) => (modIds.value.get(id)?.price !== undefined ? `$${(modIds.value.get(id)!.price! / 1000).toFixed(4)}` : undefined)
const primary = (id: string) => (unit.value === 'cost' ? fmtCost(nums.value.get(id)!.cost) : fmtTokens(nums.value.get(id)!.tokens))
const secondary = (id: string) => (unit.value === 'cost' ? `${fmtTokens(nums.value.get(id)!.tokens)} tokens` : fmtCost(nums.value.get(id)!.cost))
const modelSplit = (id: string) => {
  const outs = keysOf(id, 'from')
  const all = outs.reduce((x, k) => x + amount(val(k)), 0) || 1
  return outs.map(k => ({ k, color: colorOf(targets.value.get(k)!.to), w: (amount(val(k)) / all) * 100 }))
}
const labelFor = (c: Card) => {
  const n = nums.value.get(c.id)!
  const outs = c.col === 2 ? keysOf(c.id, 'to') : keysOf(c.id, 'from')
  const parts = outs.map(k => `${labelOf(c.col === 2 ? targets.value.get(k)!.from : targets.value.get(k)!.to)} ${fmtTokens(val(k).tokens)}`)
  const price = priceOf(c.id)
  return `${labelOf(c.id)}, ${fmtTokens(n.tokens)} tokens, ${fmtCost(n.cost, '$0')}, ${fmtShare(n.tokens, total.value.tokens)} of all${price ? `, ${price} per 1K tokens` : ''}${parts.length ? ` – ${c.col === 2 ? 'from' : 'to'} ${parts.join(', ')}` : ''}`
}

// Counting numbers would rename every card many times a second
const names = shallowRef(new Map<string, string>())
const rename = () => (names.value = new Map(cards.value.map(c => [c.id, labelFor(c)])))
rename()
watch(flowing, (on) => { if (!on) rename() })
watch(cards, (now, old) => { if (now.map(c => c.id).join() !== old.map(c => c.id).join()) rename() })
useTicker(root, rename, { active: flowing, fps: 1 })

// ---- Head ---------------------------------------------------------------
const badge = computed(() => {
  const p = props.previous
  const prev = unit.value === 'cost' ? p?.cost : p?.tokens
  if (prev === undefined) return null
  if (props.streaming) return { text: `Last run ${unit.value === 'cost' ? fmtCost(prev) : fmtTokensShort(prev)}`, tone: 'quiet' }
  const now = amount(total.value)
  const pct = prev ? Math.round(((now - prev) / prev) * 100) : 0
  return { text: `${pct < 0 ? '−' : '+'}${Math.abs(pct)}% vs last run`, tone: pct <= 0 ? 'good' : 'bad' }
})

// ---- Details ------------------------------------------------------------
const openId = ref<string | null>(null)
const dialogEl = ref<HTMLElement | null>(null)
const cardEls = new Map<string, HTMLElement>()
function toggle(id: string) {
  openId.value = openId.value === id ? null : id
  active.value = openId.value ?? active.value
}
const openCard = computed(() => (openId.value ? cardById.value.get(openId.value) : undefined))
const dialogStyle = computed(() => {
  const c = openCard.value
  if (!c) return {}
  const leftSide = c.col === 2 || (c.col === 1 && c.x - DIALOG_W - 12 >= 0)
  const x = leftSide ? Math.max(0, c.x - DIALOG_W - 12) : Math.min(width.value - DIALOG_W, c.x + c.w + 12)
  return { left: `${x}px`, top: `${c.y + c.h / 2}px`, width: `${DIALOG_W}px` }
})
const rowsOf = (id: string, side: 'from' | 'to') => {
  const keys = keysOf(id, side === 'from' ? 'to' : 'from')
  const node = amount(nums.value.get(id)!) || 1
  const rows = keys.map((k) => {
    const other = side === 'from' ? targets.value.get(k)!.from : targets.value.get(k)!.to
    const v = val(k)
    return { id: other, v: amount(v), text: unit.value === 'cost' ? fmtCost(v.cost, '$0') : fmtTokens(v.tokens), w: (amount(v) / node) * 100, color: colorOf(other) }
  }).sort((a, b) => b.v - a.v)
  return { rows: rows.slice(0, 3), more: Math.max(0, rows.length - 3) }
}

// ---- Keyboard -----------------------------------------------------------
function focusCard(id?: string) {
  if (id) cardEls.get(id)?.focus()
}
function onCardKey(e: KeyboardEvent, c: Card) {
  const col = cards.value.filter(x => x.col === c.col)
  let next: Card | undefined
  if (e.key === 'ArrowDown') next = col[c.i + 1]
  else if (e.key === 'ArrowUp') next = col[c.i - 1]
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const to = c.col + (e.key === 'ArrowRight' ? 1 : -1)
    const cy = c.y + c.h / 2
    next = cards.value.filter(x => x.col === to).sort((a, b) => Math.abs(a.y + a.h / 2 - cy) - Math.abs(b.y + b.h / 2 - cy))[0]
  }
  else if (e.key === 'Home') next = cards.value.find(x => x.col === 0)
  else if (e.key === 'End') next = cards.value.filter(x => x.col === 2).pop()
  else return
  e.preventDefault()
  if (next) { openId.value = null; focusCard(next.id) }
}
function onRootKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  const had = openId.value
  openId.value = null
  active.value = null
  if (had) focusCard(had)
}
function onDocPointer(e: PointerEvent) {
  const t = e.target as Element
  if (openId.value && !dialogEl.value?.contains(t) && !t.closest?.('.tflc-card')) { openId.value = null; active.value = null }
}

// Hover tooltip, for the pointer only
const tip = ref<string | null>(null)
const tipStyle = computed(() => {
  const c = tip.value ? cardById.value.get(tip.value) : undefined
  if (!c) return {}
  return c.col === 2
    ? { right: `${width.value - c.x + 8}px`, top: `${c.y + c.h / 2}px` }
    : { left: `${c.x + c.w + 8}px`, top: `${c.y + c.h / 2}px` }
})

const tipEl = ref<HTMLElement>()
useKeepInside(tipEl, tipStyle)

let ro: ResizeObserver | undefined
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ro = new ResizeObserver(() => { if (root.value) width.value = root.value.clientWidth })
  if (root.value) { ro.observe(root.value); width.value = root.value.clientWidth }
  document.addEventListener('pointerdown', onDocPointer)
  kick()
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocPointer)
})
</script>

<template>
  <section
    class="tflc w-full min-w-0"
    :data-streaming="streaming || undefined"
    :data-compact="compact || undefined"
    :aria-labelledby="`${uid}-t`"
    @keydown="onRootKey"
  >
    <header class="flex h-7 items-center gap-2">
      <TokenFlowGlyph :glyph="{ type: 'mark', color: 'var(--tflc-head-mark)' }" :twinkle="streaming" />
      <h3 :id="`${uid}-t`" class="tflc-head-ink m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium">
        {{ title }}
      </h3>
      <span class="tflc-switch flex" role="radiogroup" aria-label="Show" @keydown="onSwitchKey">
        <button
          v-for="u in (['tokens', 'cost'] as const)"
          :key="u"
          type="button"
          role="radio"
          :aria-checked="unit === u"
          :aria-label="u === 'tokens' ? 'Tokens' : 'Cost in dollars'"
          :tabindex="unit === u ? 0 : -1"
          class="tflc-seg"
          @click="setUnit(u)"
        >
          {{ u === 'tokens' ? 'Tokens' : '$' }}
        </button>
      </span>
    </header>

    <div class="mt-1.5 flex h-[30px] items-baseline gap-2">
      <b class="tflc-head-ink text-[22px] leading-[30px] font-medium tracking-[-0.44px] tabular-nums">{{ unit === 'cost' ? fmtCost(total.cost) : fmtTokensShort(total.tokens) }}</b>
      <span class="tflc-dim -ms-1 text-[12px] leading-5">{{ unit === 'cost' ? 'spent' : 'tokens' }}</span>
      <i class="tflc-sep h-3 translate-y-0.5 self-center" aria-hidden="true" />
      <span class="tflc-dim text-[12px] leading-5 tabular-nums">{{ unit === 'cost' ? `${fmtTokensShort(total.tokens)} tokens` : fmtCost(total.cost) }}</span>
      <span v-if="badge" class="tflc-badge self-center" :data-tone="badge.tone">{{ badge.text }}</span>
    </div>

    <div
      ref="root"
      class="tflc-diagram relative mt-3"
      role="group"
      :aria-label="`${title}: sources, models and outcomes`"
      :style="{ height: `${H}px` }"
      :data-lit="lit ? '' : undefined"
    >
      <svg class="tflc-bands pointer-events-none absolute inset-0" :width="width" :height="H" aria-hidden="true">
        <defs>
          <linearGradient v-for="(b, i) in bands" :id="`${uid}-g-${i}`" :key="b.key" gradientUnits="userSpaceOnUse" :x1="b.x0" :x2="b.x1" y1="0" y2="0">
            <stop offset="0" :stop-color="b.c0" :stop-opacity="b.o0" />
            <stop offset="1" :stop-color="b.c1" :stop-opacity="b.o1" />
          </linearGradient>
        </defs>
        <g v-for="(b, i) in bands" :key="b.key" class="tflc-lane" :data-on="lit?.keys.has(b.key) || undefined">
          <path class="tflc-band" :d="b.d" :fill="`url(#${uid}-g-${i})`" :stroke="`url(#${uid}-g-${i})`" />
        </g>
      </svg>
      <!-- Two soft fronts sweep across the bands, half a lap apart: a mask slides one way, the bright bands in it the other -->
      <div class="tflc-waves pointer-events-none absolute inset-0 overflow-hidden" :style="`--tflc-ww:${waveW}px;--tflc-gap:${waveGap}px`" aria-hidden="true">
        <div class="tflc-wave">
          <svg class="tflc-still" :width="width" :height="H">
            <g v-for="(b, i) in bands" :key="b.key" class="tflc-lane" :data-on="lit?.keys.has(b.key) || undefined">
              <path class="tflc-swell" :d="b.d" :fill="`url(#${uid}-g-${i})`" />
            </g>
          </svg>
        </div>
      </div>

      <button
        v-for="c in cards"
        :key="c.id"
        :ref="(el) => el ? cardEls.set(c.id, el as HTMLElement) : cardEls.delete(c.id)"
        type="button"
        class="tflc-card absolute text-start"
        :data-col="c.col"
        :data-line="c.line || undefined"
        :data-dim="lit && !lit.nodes.has(c.id) || undefined"
        :aria-label="names.get(c.id)"
        :aria-expanded="openId === c.id"
        :aria-haspopup="'dialog'"
        :style="`left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px`"
        @click="toggle(c.id)"
        @focus="active = c.id"
        @blur="active = openId"
        @mouseenter="active = c.id; tip = c.id"
        @mouseleave="active = openId; tip = null"
        @keydown="onCardKey($event, c)"
      >
        <!-- One line: glyph, name, number -->
        <template v-if="c.line">
          <span class="flex h-full items-center gap-2 px-2.5">
            <TokenFlowGlyph :glyph="glyphOf(c.id)" :size="c.col === 1 ? 12 : 14" :twinkle="streaming" />
            <span class="tflc-ink min-w-0 flex-1 truncate text-[12px]">{{ labelOf(c.id) }}</span>
            <span class="tflc-dim text-[11px] tabular-nums">{{ primary(c.id) }}</span>
          </span>
        </template>
        <!-- Compact: sources and outcomes show their icon and number -->
        <template v-else-if="compact && c.col !== 1">
          <span class="flex h-full flex-col items-center justify-center gap-1.5">
            <TokenFlowGlyph :glyph="glyphOf(c.id)" :twinkle="streaming" />
            <span class="tflc-sub text-[11px] tabular-nums">{{ primary(c.id) }}</span>
          </span>
        </template>
        <!-- The content stays centred while the card grows -->
        <span v-else class="tflc-body absolute inset-x-0 flex items-center" :class="c.col === 1 ? 'gap-2 px-3' : 'gap-2 px-2.5'">
          <span v-if="c.col === 1" class="grid shrink-0 place-items-center"><TokenFlowGlyph :glyph="glyphOf(c.id)" :size="14" /></span>
          <span v-else class="grid h-5 w-[18px] shrink-0 place-items-center"><TokenFlowGlyph :glyph="glyphOf(c.id)" :twinkle="streaming" /></span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="tflc-ink truncate text-[13px] leading-[18px]" :class="c.col === 1 && 'font-medium'">{{ labelOf(c.id) }}</span>
            <span class="flex h-4 items-center gap-1.5 text-[11px] leading-4 tabular-nums">
              <span class="tflc-dim flex items-center gap-1.5">
                {{ primary(c.id) }}<template v-if="c.col === 1 ? !compact : !sources.find(s => s.id === c.id)?.apps?.length"><i class="tflc-sep" />{{ secondary(c.id) }}</template>
              </span>
              <template v-if="c.col === 0 && sources.find(s => s.id === c.id)?.apps?.length">
                <span class="ms-auto flex items-center">
                  <span v-for="a in sources.find(s => s.id === c.id)!.apps!.slice(0, 3)" :key="a.name" class="tflc-app" :style="a.tile ? `background:${a.tile}` : undefined" :title="a.name">
                    <svg v-if="a.path" viewBox="0 0 24 24" width="10" height="10" :fill="a.color ?? 'currentColor'" aria-hidden="true"><path :d="a.path" /></svg>
                    <UIcon v-else-if="a.icon" :name="a.icon" class="size-2.5" :style="a.color ? `color:${a.color}` : undefined" />
                  </span>
                </span>
                <span v-if="(sources.find(s => s.id === c.id)!.total ?? 0) > 3" class="tflc-dim -ms-[3px] font-medium">+{{ sources.find(s => s.id === c.id)!.total! - 3 }}</span>
              </template>
            </span>
            <span v-if="c.col !== 1" class="mt-[5px] flex h-4 items-center gap-2">
              <span class="tflc-track flex-1"><i :style="`width:${tenth(shareNum(c.id) * 100)}%;background:${colorOf(c.id)}`" /></span>
              <span class="tflc-dim text-[11px] leading-4 tabular-nums">{{ shareOf(c.id) }} of all</span>
            </span>
            <span v-else-if="!compact" class="mt-[5px] flex h-4 items-center gap-2">
              <span class="tflc-track tflc-split flex w-[54px] shrink-0">
                <i v-for="sp in modelSplit(c.id)" :key="sp.k" :style="`width:${tenth(sp.w)}%;background:${sp.color}`" />
              </span>
              <span v-if="priceOf(c.id)" class="tflc-dim ms-auto text-[11px] leading-4 whitespace-nowrap tabular-nums">{{ priceOf(c.id) }} / 1K</span>
            </span>
          </span>
        </span>
      </button>

      <div v-if="tip && !openId" ref="tipEl" class="tflc-tip pointer-events-none absolute z-10" :style="tipStyle" aria-hidden="true">
        <div class="tflc-ink text-[12px] leading-4 font-medium whitespace-nowrap">{{ labelOf(tip) }}</div>
        <div class="tflc-dim text-[11px] leading-4 whitespace-nowrap tabular-nums">
          {{ fmtTokens(nums.get(tip)!.tokens) }} tokens · {{ fmtCost(nums.get(tip)!.cost, '$0') }} · {{ fmtShare(nums.get(tip)!.tokens, total.tokens) }}
        </div>
      </div>

      <div
        v-if="openCard"
        ref="dialogEl"
        class="tflc-dialog absolute z-20"
        role="dialog"
        :aria-label="`${labelOf(openCard.id)} details`"
        :style="dialogStyle"
      >
        <div class="flex items-center gap-2.5 px-3 pt-3">
          <TokenFlowGlyph :glyph="glyphOf(openCard.id)" :size="openCard.col === 1 ? 14 : 16" />
          <span class="tflc-ink min-w-0 truncate text-[13px] leading-5 font-medium">{{ labelOf(openCard.id) }}</span>
        </div>
        <dl class="tflc-stats m-0 grid px-3 pt-4" :class="priceOf(openCard.id) ? 'grid-cols-4' : 'grid-cols-3'">
          <div><dt>Tokens</dt><dd>{{ fmtTokens(nums.get(openCard.id)!.tokens) }}</dd></div>
          <div><dt>Cost</dt><dd>{{ fmtCost(nums.get(openCard.id)!.cost, '$0') }}</dd></div>
          <div><dt>Share</dt><dd>{{ fmtShare(nums.get(openCard.id)!.tokens, total.tokens) }}</dd></div>
          <div v-if="priceOf(openCard.id)"><dt>$ / 1K</dt><dd>{{ priceOf(openCard.id) }}</dd></div>
        </dl>
        <template v-for="side in (openCard.col === 0 ? ['to'] : openCard.col === 2 ? ['from'] : ['from', 'to']) as ('from' | 'to')[]" :key="side">
          <div class="tflc-dim px-3 pt-4 pb-1 text-[10px] leading-4 font-medium tracking-[0.06em] uppercase">
            {{ side === 'from' ? 'From' : 'To' }}
          </div>
          <ul class="m-0 list-none px-3 p-0">
            <li v-for="r in rowsOf(openCard.id, side).rows" :key="r.id" class="flex h-[26px] items-center gap-2.5 text-[12px]">
              <span class="grid w-4 place-items-center"><TokenFlowGlyph :glyph="glyphOf(r.id)" :size="r.id && modIds.has(r.id) ? 10 : 14" /></span>
              <span class="tflc-ink min-w-0 flex-1 truncate">{{ labelOf(r.id) }}</span>
              <span class="tflc-track w-10 shrink-0"><i :style="{ width: `${r.w}%`, background: r.color }" /></span>
              <span class="tflc-dim w-[42px] shrink-0 text-end tabular-nums">{{ r.text }}</span>
            </li>
          </ul>
          <div v-if="rowsOf(openCard.id, side).more" class="tflc-dim px-3 pt-0.5 text-[12px] leading-4">
            and {{ rowsOf(openCard.id, side).more }} more
          </div>
        </template>
        <div class="h-3" />
      </div>
    </div>
  </section>
</template>

<style>
.tflc {
  --tflc-focus: rgb(0 96 226 / 0.7);
  --ui-tflc-k-system: #a651f0;
  --ui-tflc-k-user: #ee3e9e;
  --ui-tflc-k-agent: #0190fe;
  --ui-tflc-k-tool: #13b3a0;
  --ui-tflc-k-file: #e8b000;
  --ui-tflc-k-memory: #14b3f0;
  --ui-tflc-delivered: #5fc88a;
  --ui-tflc-retried: #f28a2e;
  --ui-tflc-wasted: #f04438;
  --ui-tflc-hub: #9ca3af;
  --tflc-surface: #fff;
  --tflc-ink: rgb(0 0 0 / 0.88);
  --tflc-sub: rgb(0 0 0 / 0.61);
  --tflc-dim: rgb(0 0 0 / 0.45);
  --tflc-sep: rgb(0 0 0 / 0.18);
  --tflc-track: rgb(0 0 0 / 0.05);
  --tflc-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --tflc-head-ink: #000;
  --tflc-head-mark: rgb(0 96 226 / 0.78);
  --tflc-seg-on: rgb(0 0 0 / 0.06);
  --tflc-band-fill: 0.24;
  --tflc-band-line: 0.6;
  --tflc-swell: 0.42;
  --tflc-ring: #fff;
  --tflc-doc: #fff;
  --tflc-doc-fold: rgb(236 236 239);
  --tflc-doc-line: rgb(0 0 0 / 0.2);
  --tflc-doc-ink: rgb(196 50 10);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .tflc, [data-theme="dark"] .tflc {
  --tflc-focus: rgb(77 141 255 / 0.8);
  --ui-tflc-k-system: #b98af0;
  --ui-tflc-k-user: #f06db5;
  --ui-tflc-k-agent: #4fb0fe;
  --ui-tflc-k-tool: #4fc3b4;
  --ui-tflc-k-file: #e6c24d;
  --ui-tflc-k-memory: #5cc6ee;
  --ui-tflc-delivered: #7dcf9f;
  --ui-tflc-retried: #f2a15c;
  --ui-tflc-wasted: #ff8a7a;
  --ui-tflc-hub: #6b7280;
  --tflc-surface: rgb(46 46 48);
  --tflc-ink: rgb(255 255 255 / 0.9);
  --tflc-sub: rgb(255 255 255 / 0.62);
  --tflc-dim: rgb(255 255 255 / 0.46);
  --tflc-sep: rgb(255 255 255 / 0.2);
  --tflc-track: rgb(255 255 255 / 0.08);
  --tflc-raise: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --tflc-head-ink: #fff;
  --tflc-head-mark: rgb(77 141 255 / 0.85);
  --tflc-seg-on: rgb(255 255 255 / 0.08);
  --tflc-band-fill: 0.26;
  --tflc-band-line: 0.62;
  --tflc-swell: 0.4;
  --tflc-ring: rgb(28 28 30);
  --tflc-doc: rgb(58 58 62);
  --tflc-doc-fold: rgb(74 74 80);
  --tflc-doc-line: rgb(255 255 255 / 0.16);
  --tflc-doc-ink: #ff8a7a;
}
.tflc-ink { color: var(--tflc-ink); }
.tflc-sub { color: var(--tflc-sub); }
.tflc-dim { color: var(--tflc-dim); }
.tflc-head-ink { color: var(--tflc-head-ink); }
.tflc-body { top: 50%; translate: 0 -50%; }
.tflc-sep { display: inline-block; width: 1px; height: 10px; flex-shrink: 0; background: var(--tflc-sep); }
.tflc-switch { gap: 2px; }
.tflc-seg {
  height: 24px;
  min-width: 28px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--tflc-sub);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.tflc-seg[aria-checked="true"] { color: var(--tflc-ink); background: var(--tflc-seg-on); }
.tflc-seg:focus-visible, .tflc-card:focus-visible { outline: 2px solid var(--tflc-focus); outline-offset: 2px; }
.tflc-badge { height: 20px; padding: 0 7.5px; border-radius: 5px; font-size: 12px; line-height: 20px; font-weight: 500; color: var(--tflc-sub); background: color-mix(in srgb, var(--tflc-ink) 6%, transparent); white-space: nowrap; }
.tflc-badge[data-tone="good"] { color: rgb(30 138 79); background: color-mix(in srgb, var(--ui-tflc-delivered) 14%, transparent); }
.tflc-badge[data-tone="bad"] { color: rgb(196 50 10); background: color-mix(in srgb, var(--ui-tflc-wasted) 12%, transparent); }
.dark .tflc-badge[data-tone="good"] { color: #7dcf9f; }
.dark .tflc-badge[data-tone="bad"] { color: #ff8a7a; }
.tflc-card {
  border-radius: 8px;
  background: var(--tflc-surface);
  box-shadow: var(--tflc-raise);
  cursor: pointer;
  outline: none;
  transition: opacity 250ms ease;
}
.tflc-card[data-col="1"] { border-radius: 10px; }
.tflc-card[data-dim] { opacity: 0.45; }
.tflc-track { position: relative; height: 4px; overflow: hidden; border-radius: 2px; background: var(--tflc-track); }
.tflc-track > i { display: block; height: 100%; flex-shrink: 0; border-radius: 2px; opacity: 0.75; }
.tflc-split { gap: 1px; }
.tflc-split > i { flex-shrink: 1; min-width: 0; border-radius: 0; }
.tflc-app {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  margin-inline-start: -4px;
  border-radius: 4.5px;
  color: #000;
  background: #fff;
  box-shadow: 0 0 0 1.5px var(--tflc-ring), inset 0 0 0 0.5px rgb(0 0 0 / 0.12);
}
.tflc-app:first-child { margin-inline-start: 0; }
.tfl-mark { display: grid; grid-template-columns: repeat(3, var(--d)); gap: calc(var(--d) * 0.5); place-content: center; }
.tfl-mark i { width: var(--d); height: var(--d); border-radius: 0.75px; background: var(--tfl-mark); }
.tfl-mark[data-twinkle] i { animation: tflc-twinkle 1230ms ease-in-out infinite; }
.tfl-mark[data-twinkle] i[data-on="1"], .tfl-mark[data-twinkle] i[data-on="3"] { animation-delay: -280ms; }
.tfl-mark[data-twinkle] i[data-on="6"] { animation-delay: -150ms; }
.tfl-mark[data-twinkle] i[data-on="8"] { animation-delay: -1130ms; }
@keyframes tflc-twinkle { 50% { opacity: 0.2; } }
.tfl-avatar { box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.12); }
.tfl-logo { border-radius: 6px; background: #fff; box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 1px rgb(0 0 0 / 0.04); }
.tfl-file path { fill: var(--tflc-doc); stroke: var(--tflc-doc-line); stroke-width: 0.75; stroke-linejoin: round; }
.tfl-file path.tfl-fold { fill: var(--tflc-doc-fold); }
.tfl-file text { font-size: 4.4px; font-weight: 700; letter-spacing: 0.02em; font-family: inherit; }
.tflc-lane { transition: opacity 250ms ease; animation: tflc-in 700ms ease-out backwards; }
.tflc-diagram[data-lit] .tflc-lane:not([data-on]) { opacity: 0.12; }
.tflc-band { fill-opacity: var(--tflc-band-fill); stroke-opacity: var(--tflc-band-line); stroke-width: 0.75; }
.tflc-swell { fill-opacity: var(--tflc-swell); }
.tflc-wave {
  position: absolute;
  inset: 0 0 0 calc(var(--tflc-gap) * -1);
  mask: linear-gradient(90deg, transparent, #000 calc(var(--tflc-ww) * 0.55), transparent var(--tflc-ww)) calc(var(--tflc-ww) * -1) 0 / var(--tflc-gap) 100% repeat-x;
  animation: tflc-wave 3.5s linear infinite;
}
.tflc-still { position: absolute; top: 0; left: var(--tflc-gap); max-width: none; animation: tflc-still 3.5s linear infinite; }
.tflc[data-streaming] :is(.tflc-wave, .tflc-still) { animation-duration: 1.9s; }
@keyframes tflc-wave { to { transform: translateX(var(--tflc-gap)); } }
@keyframes tflc-still { to { transform: translateX(calc(var(--tflc-gap) * -1)); } }
@keyframes tflc-in { from { opacity: 0; } }
.tflc-tip {
  translate: 0 -50%;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--tflc-surface);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 8px 24px -8px rgb(0 0 0 / 0.18);
  animation: tflc-pop 150ms ease backwards;
}
.tflc-dialog {
  translate: 0 -50%;
  border-radius: 12px;
  background: var(--tflc-surface);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 18px 40px -12px rgb(0 0 0 / 0.22), 0 4px 10px -4px rgb(0 0 0 / 0.08);
  animation: tflc-lift 200ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.dark .tflc-tip, .dark .tflc-dialog { background: rgb(44 44 46); box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 18px 40px -12px rgb(0 0 0 / 0.6); }
@keyframes tflc-pop { from { opacity: 0; } }
@keyframes tflc-lift { from { opacity: 0; transform: translateY(6px); } }
.tflc-stats dt { font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tflc-dim); }
.tflc-stats dd { margin: 0; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--tflc-ink); font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  .tflc *, .tflc-card { animation: none !important; transition: none !important; }
  .tflc-swell { display: none; }
}
</style>
