<script lang="ts">
import { basename, formatClock, type Cause, type CauseAction, type CauseNode, type Failure, type Standing } from './root-cause'

const GAP = 12
const ROW = 128
const CARD = 84
const MAX_W = 240
const LIST_INDENT = 18
const LIST_ROW = 60
const LIST_GAP = 6
const DEFAULT_W = 680
// Card chrome around the title: padding, icon tile and its gap.
const CHROME = 49
const STEP_MS = 400

const STATUS_WORD: Record<Standing, string> = {
  'open': 'not checked',
  'checking': 'checking',
  'ruled-out': 'ruled out',
  'confirmed': 'confirmed',
  'root': 'root cause',
}

function estimate(title: string) {
  return title.length * 7.1
}

export interface RootCauseTreeProps {
  failure: Failure
  onAction?: (cause: Cause, action: CauseAction) => void
  formatTime?: (ms: number) => string
  title?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { build, connector, gateMet, leafCount } from './root-cause'

const props = withDefaults(defineProps<RootCauseTreeProps>(), {
  formatTime: formatClock,
  title: 'Root cause',
})

defineSlots<{
  icon?: (p: { cause: Cause }) => unknown
}>()

const root = ref<HTMLElement>()
const width = ref(DEFAULT_W)
const measure = ref<((t: string) => number) | null>(null)

const nodes = computed(() => build(props.failure))
const top = computed(() => nodes.value[0]!)
const hypotheses = computed(() => nodes.value.slice(1))
const ruledOut = computed(() => hypotheses.value.filter(n => n.standing === 'ruled-out').length)
const checking = computed(() => nodes.value.some(n => n.standing === 'checking'))
const found = computed(() => gateMet(top.value))

const minW = computed(() => {
  const m = measure.value ?? estimate
  const longest = Math.max(0, ...hypotheses.value.map(n => m(n.cause.title)))
  return Math.max(132, Math.ceil(longest) + CHROME)
})

interface Box { x: number, y: number, w: number, h: number, cx: number }

const layout = computed(() => {
  const list = nodes.value
  const W = width.value
  const n = leafCount(top.value)
  const boxes = new Map<string, Box>()
  if (n * minW.value + (n - 1) * GAP <= W) {
    const w = Math.min(MAX_W, (W - (n - 1) * GAP) / n)
    let cursor = (W - (n * w + (n - 1) * GAP)) / 2
    const place = (node: CauseNode): [number, number] => {
      let l: number, r: number
      if (!node.kids.length) { l = cursor; r = cursor + w; cursor += w + GAP }
      else {
        const spans = node.kids.map(place)
        l = spans[0]![0]; r = spans[spans.length - 1]![1]
      }
      const cx = (l + r) / 2
      boxes.set(node.cause.id, { x: cx - w / 2, y: node.depth * ROW, w, h: CARD, cx })
      return [l, r]
    }
    place(top.value)
    const depth = Math.max(...list.map(x => x.depth))
    return { mode: 'tree' as const, boxes, height: depth * ROW + CARD }
  }
  let y = 0
  for (const node of list) {
    const x = node.depth * LIST_INDENT
    const h = node.depth ? LIST_ROW : CARD
    boxes.set(node.cause.id, { x, y, w: W - x, h, cx: x })
    y += h + LIST_GAP
  }
  return { mode: 'list' as const, boxes, height: Math.max(0, y - LIST_GAP) }
})

const isList = computed(() => layout.value.mode === 'list')
const box = (node: CauseNode) => layout.value.boxes.get(node.cause.id)!

const edges = computed(() => hypotheses.value.map((node) => {
  const b = box(node)
  const p = box(node.parent!)
  let d: string
  if (!isList.value) d = connector(b.cx, b.y, p.cx, p.y + p.h)
  else {
    // Elbow from the previous sibling (or the parent) down into the card's left edge.
    const sibs = node.parent!.kids
    const prev = sibs[sibs.indexOf(node) - 1]
    const from = prev ? box(prev).y + 30 : p.y + p.h
    const x = p.x + 8.5
    const y = b.y + 30
    d = `M${b.x} ${y}H${x + 8}Q${x} ${y} ${x} ${y - 8}V${from}`
  }
  return { id: node.cause.id, d, dashed: node.standing === 'ruled-out', lit: node.lit, delay: node.lit ? node.reach * STEP_MS : 0 }
}))

const gates = computed(() => isList.value
  ? []
  : nodes.value.filter(n => n.kids.length).map((n) => {
      const b = box(n)
      return { id: n.cause.id, x: b.cx, y: b.y + b.h + 6, label: n.cause.gate === 'and' ? 'AND' : 'OR', lit: n.lit }
    }))

/* ---------- focus, selection and evidence ---------- */

const active = ref<string>()
const selected = ref<string | null>(null)
const els = new Map<string, HTMLElement>()

const byId = computed(() => new Map(nodes.value.map(n => [n.cause.id, n])))
const tabStop = computed(() => (active.value && byId.value.has(active.value) ? active.value : top.value.cause.id))

const current = computed(() => {
  const list = nodes.value
  return list.find(n => n.depth > 0 && n.standing === 'checking')
    ?? list.find(n => n.standing === 'root')
    ?? top.value
})
const shown = computed(() => (selected.value && byId.value.get(selected.value)) || current.value)

function statusText(node: CauseNode) {
  const at = node.cause.at != null ? ` · ${props.formatTime(node.cause.at)}` : ''
  if (!node.depth) return ''
  switch (node.standing) {
    case 'open': return 'Not checked'
    case 'checking': return 'Checking'
    case 'ruled-out': return `Ruled out${at}`
    case 'confirmed': return `Confirmed${at}`
    case 'root': return `Root cause${at}`
  }
}

const evidence = computed(() => {
  const n = shown.value
  const c = n.cause
  const quiet = n.depth > 0 ? n.standing === 'open' || n.standing === 'checking' : !c.verdict
  let text = c.verdict
  if (n.depth && n.standing === 'checking') text = 'Checking this now…'
  else if (n.depth && n.standing === 'open') text = 'Not checked yet.'
  else if (!n.depth && !text) text = `${hypotheses.value.length} hypotheses to check.`
  return {
    node: n,
    status: statusText(n),
    text,
    muted: quiet,
    files: c.files ?? [],
    proof: quiet ? undefined : c.evidence,
    actions: n.standing === 'root' && !!props.onAction,
  }
})

const announce = computed(() => {
  const e = evidence.value
  return [e.node.cause.title, e.status, e.text].filter(Boolean).join('. ')
})

function label(node: CauseNode) {
  const parts = [node.cause.title]
  if (!node.depth) {
    parts.push('failed')
    if (found.value) parts.push('root cause found')
    else if (checking.value) parts.push('investigating')
  }
  else parts.push(STATUS_WORD[node.standing])
  if (node.depth && node.kids.length) parts.push(`${node.cause.gate === 'and' ? 'all' : 'any'} of ${node.kids.length} below`)
  return parts.join(', ')
}

function toggle(node: CauseNode) {
  active.value = node.cause.id
  selected.value = selected.value === node.cause.id ? null : node.cause.id
}

function go(node: CauseNode | undefined) {
  if (!node) return
  active.value = node.cause.id
  els.get(node.cause.id)?.focus()
}

function onKey(e: KeyboardEvent) {
  const list = nodes.value
  const node = byId.value.get(tabStop.value)!
  const along = (dir: 1 | -1) => {
    const row = list.filter(n => n.depth === node.depth).sort((a, b) => box(a).x - box(b).x)
    return row[row.indexOf(node) + dir]
  }
  const step = (dir: 1 | -1) => list[node.order + dir]
  const map: Record<string, () => CauseNode | undefined> = isList.value
    ? { ArrowUp: () => step(-1), ArrowDown: () => step(1), ArrowLeft: () => node.parent ?? undefined, ArrowRight: () => node.kids[0] }
    : { ArrowUp: () => node.parent ?? undefined, ArrowDown: () => node.kids[0], ArrowLeft: () => along(-1), ArrowRight: () => along(1) }
  map.Home = () => list[0]
  map.End = () => list[list.length - 1]
  if (map[e.key]) {
    e.preventDefault()
    go(map[e.key]!())
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    toggle(node)
  }
  else if (e.key === 'Escape' && selected.value) {
    e.preventDefault()
    selected.value = null
  }
}

function setEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) els.set(id, el)
  else els.delete(id)
}

/* ---------- evidence height ---------- */

const inner = ref<HTMLElement>()
const evHeight = ref<number | null>(null)
const evReady = ref(false)

/* ---------- lifecycle ---------- */

let ro: ResizeObserver | undefined
let canvas: CanvasRenderingContext2D | null = null

function setMeasure() {
  if (!root.value) return
  canvas ??= document.createElement('canvas').getContext('2d')
  if (!canvas) return
  const family = getComputedStyle(root.value).fontFamily
  const ctx = canvas
  ctx.font = `500 13px ${family}`
  measure.value = (t: string) => ctx.measureText(t).width
}

onMounted(() => {
  setMeasure()
  document.fonts?.ready.then(setMeasure)
  ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      if (e.target === root.value) width.value = Math.round(e.contentRect.width) || DEFAULT_W
      else evHeight.value = (e.target as HTMLElement).offsetHeight
    }
  })
  if (root.value) ro.observe(root.value)
  if (inner.value) ro.observe(inner.value)
  nextTick(() => requestAnimationFrame(() => { evReady.value = true }))
})

onBeforeUnmount(() => ro?.disconnect())

watch(() => byId.value, (map) => {
  if (selected.value && !map.has(selected.value)) selected.value = null
})
</script>

<template>
  <div
    ref="root"
    :class="['rct relative w-full font-sans text-(--rct-soft)', isList && 'rct-list']"
  >
    <header class="flex items-center gap-2 px-0.5 pb-3.5">
      <svg class="size-4 shrink-0 text-(--rct-muted)" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 5.2v2.3M4 10.5V8.6h8v1.9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".45" />
        <rect x="5.4" y="1.6" width="5.2" height="3.6" rx="1.2" fill="currentColor" />
        <circle cx="4" cy="12.4" r="1.9" fill="currentColor" />
        <circle cx="12" cy="12.4" r="1.9" fill="currentColor" />
      </svg>
      <span class="text-[13px]/5 font-medium text-(--rct-fg)">{{ title }}</span>
      <span class="rct-pill rct-blue rct-busy ml-auto" :data-on="checking || undefined" aria-hidden="true">
        <svg class="rct-spin size-2.5" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="3" stroke-opacity=".25" /><path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>
        Investigating
      </span>
      <span v-if="isList" class="text-right text-xs/4 text-(--rct-muted) tabular-nums">{{ ruledOut }}/{{ hypotheses.length }} ruled out</span>
      <span v-else class="min-w-[156px] text-right text-xs/4 text-(--rct-muted) tabular-nums">
        {{ hypotheses.length }} {{ hypotheses.length === 1 ? 'hypothesis' : 'hypotheses' }} · {{ ruledOut }} ruled out
      </span>
    </header>

    <div
      class="relative"
      role="tree"
      :aria-label="`Why ${failure.title}`"
      :style="{ height: `${layout.height}px` }"
      @keydown="onKey"
    >
      <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <path
          v-for="e in edges" :key="e.id" :d="e.d"
          class="rct-edge" :data-dashed="e.dashed || undefined"
          fill="none" stroke-width="1.5"
        />
        <path
          v-for="e in edges" :key="`${e.id}-lit`" :d="e.d"
          class="rct-lit" :data-lit="e.lit || undefined" :style="{ transitionDelay: e.lit ? `${e.delay}ms` : '0ms' }"
          pathLength="1" fill="none" stroke-width="1.5"
        />
      </svg>

      <span
        v-for="g in gates" :key="`g-${g.id}`"
        class="rct-gate absolute -translate-x-1/2" :data-lit="g.lit || undefined"
        :style="{ left: `${g.x}px`, top: `${g.y}px` }"
        aria-hidden="true"
      >{{ g.label }}</span>

      <div
        v-for="n in nodes" :key="n.cause.id"
        :ref="el => setEl(n.cause.id, el)"
        role="treeitem"
        :aria-level="n.depth + 1"
        :aria-setsize="n.parent ? n.parent.kids.length : 1"
        :aria-posinset="n.parent ? n.parent.kids.indexOf(n) + 1 : 1"
        :aria-expanded="n.kids.length ? true : undefined"
        :aria-selected="selected === n.cause.id"
        :aria-label="label(n)"
        :tabindex="tabStop === n.cause.id ? 0 : -1"
        class="rct-card absolute flex cursor-default flex-col outline-none"
        :class="!n.depth && !isList && 'rct-top'"
        :data-standing="n.depth ? n.standing : undefined"
        :data-shown="shown === n || undefined"
        :style="!n.depth && !isList
          ? { left: `${box(n).cx}px`, top: `${box(n).y}px`, height: `${box(n).h}px` }
          : { left: `${box(n).x}px`, top: `${box(n).y}px`, width: `${box(n).w}px`, height: `${box(n).h}px` }"
        @click="toggle(n)"
        @focus="active = n.cause.id"
      >
        <span class="flex h-[18px] min-w-0 shrink-0 items-center gap-[7px]">
          <span class="rct-tile">
            <slot name="icon" :cause="n.cause">
              <UIcon v-if="n.cause.icon" :name="n.cause.icon" class="size-[11px]" />
            </slot>
          </span>
          <span class="rct-title truncate text-[13px]/[18px] font-medium">{{ n.cause.title }}</span>
          <span v-if="isList && n.kids.length" class="rct-gate rct-gate-list ml-auto">{{ n.cause.gate === 'and' ? 'AND' : 'OR' }}</span>
        </span>

        <span v-if="!isList || n.depth === 0" class="flex h-[18px] min-w-0 items-center gap-1">
          <template v-if="n.cause.files?.length">
            <span class="rct-chip"><svg class="rct-file" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.4.9h3.4l2.8 2.8v6.4c0 .55-.45 1-1 1H3.4c-.55 0-1-.45-1-1V1.9c0-.55.45-1 1-1Z" fill="currentColor" opacity=".45" /><path d="M6.8.9v1.9c0 .5.4.9.9.9h1.9Z" fill="currentColor" /></svg><span class="truncate">{{ basename(n.cause.files[0]!) }}</span></span>
            <span v-if="n.cause.files.length > 1" class="text-[11px]/4 text-(--rct-muted) tabular-nums">+{{ n.cause.files.length - 1 }}</span>
          </template>
        </span>

        <span class="flex h-[18px] min-w-0 shrink-0 items-center gap-[5px]">
          <template v-if="isList && n.depth">
            <span v-if="n.cause.files?.length" class="rct-chip"><svg class="rct-file" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.4.9h3.4l2.8 2.8v6.4c0 .55-.45 1-1 1H3.4c-.55 0-1-.45-1-1V1.9c0-.55.45-1 1-1Z" fill="currentColor" opacity=".45" /><path d="M6.8.9v1.9c0 .5.4.9.9.9h1.9Z" fill="currentColor" /></svg><span class="truncate">{{ basename(n.cause.files[0]!) }}</span></span>
            <span v-if="(n.cause.files?.length ?? 0) > 1" class="text-[11px]/4 text-(--rct-muted) tabular-nums">+{{ n.cause.files!.length - 1 }}</span>
            <span class="ml-auto" />
          </template>

          <template v-if="!n.depth">
            <span class="h-4 w-2.5 shrink-0 text-(--rct-red)"><UIcon name="i-hugeicons-alert-02" class="mt-0.5 block size-3" /></span>
            <span class="rct-pill rct-red-pill">Failed</span>
            <span class="min-w-0 flex-1 truncate text-[11px]/4 text-(--rct-muted)">{{ failure.detail }}</span>
            <span v-if="found" class="rct-pill rct-blue rct-in rct-late">Cause found</span>
            <span v-else-if="checking" class="text-[11px]/4 text-(--rct-muted)">Investigating</span>
          </template>
          <template v-else-if="n.standing === 'root'">
            <svg class="size-2.5 shrink-0 text-(--rct-red)" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3" fill="currentColor" /></svg>
            <span class="rct-pill rct-red-pill rct-in">Root cause</span>
          </template>
          <template v-else>
            <svg v-if="n.standing === 'checking'" class="rct-spin size-[11px] shrink-0 text-(--rct-muted)" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="3" opacity=".25" /><path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>
            <svg v-else-if="n.standing === 'ruled-out'" class="size-2.5 shrink-0 text-(--rct-muted)" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" /></svg>
            <svg v-else-if="n.standing === 'confirmed'" class="size-2.5 shrink-0 text-(--rct-red)" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3" fill="currentColor" /></svg>
            <svg v-else class="size-2.5 shrink-0 text-(--rct-muted)" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="2.4" /></svg>
            <span class="truncate text-[11px]/4 tabular-nums" :class="n.standing === 'open' ? 'text-(--rct-dim)' : 'text-(--rct-muted)'">{{ statusText(n) }}</span>
          </template>
        </span>
      </div>
    </div>

    <section
      class="rct-ev mt-[18px] overflow-hidden rounded-xl"
      :class="evReady && 'rct-ev-anim'"
      aria-label="Evidence"
      :style="evHeight != null ? { height: `${evHeight}px` } : undefined"
    >
      <div ref="inner">
        <div :key="`${evidence.node.cause.id}:${evidence.node.standing}`" class="rct-in flex flex-col gap-2 px-3.5 py-3">
          <div class="flex min-w-0 items-start gap-1.5">
            <span class="rct-tile mt-px">
              <slot name="icon" :cause="evidence.node.cause">
                <UIcon v-if="evidence.node.cause.icon" :name="evidence.node.cause.icon" class="size-[11px]" />
              </slot>
            </span>
            <span class="min-w-0 text-[13px]/5 font-medium text-(--rct-fg)">{{ evidence.node.cause.title }}</span>
            <span v-if="evidence.status" class="ml-auto shrink-0 pt-0.5 text-xs/4 text-(--rct-muted) tabular-nums">{{ evidence.status }}</span>
          </div>
          <p v-if="evidence.text" class="text-[12.5px]/[18px]" :class="evidence.muted ? 'text-(--rct-muted)' : 'text-(--rct-soft)'">
            {{ evidence.text }}
          </p>
          <ul v-if="evidence.files.length" class="flex flex-wrap gap-1" aria-label="Files">
            <li v-for="f in evidence.files" :key="f" class="rct-chip">
              <svg class="rct-file" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.4.9h3.4l2.8 2.8v6.4c0 .55-.45 1-1 1H3.4c-.55 0-1-.45-1-1V1.9c0-.55.45-1 1-1Z" fill="currentColor" opacity=".45" /><path d="M6.8.9v1.9c0 .5.4.9.9.9h1.9Z" fill="currentColor" /></svg>
              <span class="truncate">{{ f }}</span>
            </li>
          </ul>
          <div v-if="evidence.proof" class="flex flex-col gap-1">
            <span class="flex min-w-0 items-center gap-1.5 text-[10px]/4 font-medium tracking-[.5px] text-(--rct-muted) uppercase">
              {{ evidence.proof.kind }}
              <span v-if="evidence.proof.source" class="truncate tracking-normal text-(--rct-dim) normal-case">{{ evidence.proof.source }}</span>
            </span>
            <pre class="rct-pre" tabindex="0" :aria-label="evidence.proof.kind">{{ evidence.proof.content }}</pre>
          </div>
          <div v-if="evidence.actions" class="flex justify-end gap-1.5 pt-0.5">
            <button type="button" class="rct-btn" @click="onAction?.(evidence.node.cause, 'retry')">Retry from here</button>
            <button type="button" class="rct-btn rct-btn-main" @click="onAction?.(evidence.node.cause, 'fix')">Fix it</button>
          </div>
        </div>
      </div>
    </section>

    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </div>
</template>

<style>
.rct {
  --rct-focus: rgb(0 96 226 / 0.7);
  --rct-fg: #000;
  --rct-fg2: rgb(0 0 0 / .88);
  --rct-soft: rgb(0 0 0 / .61);
  --rct-muted: rgb(0 0 0 / .45);
  --rct-dim: rgb(0 0 0 / .27);
  --rct-card: #fff;
  --rct-chip: rgb(0 0 0 / .05);
  --rct-line: rgb(217 217 220);
  --rct-red: rgb(215 36 0 / .855);
  --rct-red-bg: rgb(245 43 0 / .094);
  --rct-blue: rgb(0 109 203 / .95);
  --rct-blue-bg: rgb(0 143 245 / .098);
  --rct-shadow: 0 0 0 .5px rgb(0 0 0 / .06), 0 1px 1px -1px rgb(0 0 0 / .1), 0 1px 2px 0 rgb(0 0 0 / .05);
  --rct-raised: 0 0 0 .5px rgb(0 0 0 / .1), 0 2px 6px -2px rgb(0 0 0 / .12);
  --rct-flat: 0 0 0 .5px rgb(0 0 0 / .12);
  --rct-code: rgb(0 0 0 / .024);
  --rct-code-edge: rgb(0 0 0 / .06);
  --rct-shine: rgb(0 0 0 / .22);
  --rct-main: rgb(0 0 0 / .88);
  --rct-on-main: rgb(252 252 252);
  --rct-path: var(--ui-rct-path, rgb(131 199 254));
  --rct-fade: var(--ui-rct-dim, .6);
}
.dark .rct, [data-theme="dark"] .rct {
  --rct-focus: rgb(77 141 255 / 0.8);
  --rct-fg: #fff;
  --rct-fg2: rgb(255 255 255 / .9);
  --rct-soft: rgb(255 255 255 / .62);
  --rct-muted: rgb(255 255 255 / .45);
  --rct-dim: rgb(255 255 255 / .28);
  --rct-card: rgb(28 28 31);
  --rct-chip: rgb(255 255 255 / .07);
  --rct-line: rgb(58 58 63);
  --rct-red: rgb(255 138 122);
  --rct-red-bg: rgb(255 53 35 / .17);
  --rct-blue: rgb(112 184 255);
  --rct-blue-bg: rgb(0 119 255 / .227);
  --rct-shadow: 0 0 0 .5px rgb(255 255 255 / .1), 0 1px 2px 0 rgb(0 0 0 / .4);
  --rct-raised: 0 0 0 .5px rgb(255 255 255 / .16), 0 2px 6px -2px rgb(0 0 0 / .5);
  --rct-flat: 0 0 0 .5px rgb(255 255 255 / .12);
  --rct-code: rgb(255 255 255 / .035);
  --rct-code-edge: rgb(255 255 255 / .08);
  --rct-shine: rgb(255 255 255 / .25);
  --rct-main: rgb(255 255 255 / .92);
  --rct-on-main: rgb(20 20 22);
  --rct-path: var(--ui-rct-path, rgb(79 176 254));
}

.rct-card {
  padding: 10px 10px 9px;
  gap: 6px;
  border-radius: 10px;
  background: var(--rct-card);
  box-shadow: var(--rct-shadow);
  transition: background-color .3s ease, box-shadow .3s ease;
}
.rct-list .rct-card { padding: 9px 10px 10px; gap: 5px; }
.rct-list .rct-card[data-standing] { gap: 6px; }
.rct-top { transform: translateX(-50%); width: max-content; min-width: 204px; }
.rct-card:focus-visible { outline: 2px solid var(--rct-focus); outline-offset: 2px; }
.rct-card[data-shown] { box-shadow: var(--rct-raised); }
.rct-card[data-standing="ruled-out"] { background: transparent; box-shadow: var(--rct-flat); }
.rct-title { color: var(--rct-fg2); transition: color .3s ease; }
.rct-top .rct-title, .rct-list .rct-card:not([data-standing]) .rct-title { color: var(--rct-fg); }
.rct-card[data-standing="ruled-out"] .rct-title { color: var(--rct-muted); }
.rct-card[data-standing="ruled-out"] .rct-tile { opacity: var(--rct-fade); filter: grayscale(1); }
.rct-card[data-standing="checking"] .rct-title {
  color: transparent;
  background: linear-gradient(90deg, var(--rct-fg2) 0, var(--rct-fg2) 40%, var(--rct-shine) 50%, var(--rct-fg2) 60%, var(--rct-fg2) 100%) 0 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: rct-shimmer 1.8s linear infinite;
}

.rct-tile {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--rct-card);
  box-shadow: var(--rct-shadow);
  color: var(--rct-fg);
  transition: opacity .3s ease, filter .3s ease;
}

.rct-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  height: 18px;
  padding: 0 6px 0 5px;
  border-radius: 5px;
  background: var(--rct-chip);
  color: var(--rct-soft);
  font-size: 11px;
  line-height: 16px;
}
.rct-file { width: 11px; height: 11px; flex-shrink: 0; color: var(--rct-muted); }

.rct-pill {
  display: inline-flex;
  align-items: center;
  height: 16px;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}
.rct-blue { color: var(--rct-blue); background: var(--rct-blue-bg); }
.rct-red-pill { color: var(--rct-red); background: var(--rct-red-bg); }
.rct-busy { gap: 4px; height: 18px; padding: 0 6px 0 4px; font-size: 11px; opacity: 0; transition: opacity .2s ease; }
.rct-busy[data-on] { opacity: 1; }

.rct-gate {
  height: 16px;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--rct-card);
  box-shadow: var(--rct-shadow);
  color: var(--rct-muted);
  font-size: 9.5px;
  font-weight: 600;
  line-height: 16px;
  letter-spacing: .5px;
  transition: color .3s ease;
}
.rct-gate[data-lit] { color: var(--rct-blue); }
.rct-gate-list { box-shadow: var(--rct-flat); background: transparent; }

.rct-edge { stroke: var(--rct-line); }
.rct-edge[data-dashed] { stroke-dasharray: 2 4; }
.rct-lit {
  stroke: var(--rct-path);
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
}
.rct-lit:not([data-lit]) { visibility: hidden; }
.rct-lit[data-lit] { stroke-dashoffset: 0; transition: stroke-dashoffset .4s ease; }

.rct-ev { background: var(--rct-card); box-shadow: var(--rct-shadow); }
.rct-ev-anim { transition: height .22s ease; }
.rct-in { animation: rct-in .2s ease backwards; }
/* The badge waits for the lit path to reach the top. */
.rct-late { animation-delay: .7s; }
.rct-pre {
  overflow-x: auto;
  padding: 8px 10px;
  border-radius: 7px;
  background: var(--rct-code);
  box-shadow: inset 0 0 0 .5px var(--rct-code-edge);
  color: var(--rct-fg2);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  line-height: 17px;
  outline: none;
}
.rct-pre:focus-visible { outline: 2px solid var(--rct-focus); outline-offset: 1px; }

.rct-btn {
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--rct-card);
  box-shadow: var(--rct-shadow);
  color: var(--rct-fg2);
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;
}
.rct-btn-main { background: var(--rct-main); color: var(--rct-on-main); box-shadow: none; }
.rct-btn:focus-visible { outline: 2px solid var(--rct-focus); outline-offset: 2px; }

.rct-spin { animation: rct-spin .9s linear infinite; }

@keyframes rct-spin { to { transform: rotate(360deg); } }
@keyframes rct-in { from { opacity: 0; } }
@keyframes rct-shimmer { from { background-position: 100% 0; } to { background-position: -50% 0; } }

@media (prefers-reduced-motion: reduce) {
  .rct *, .rct-ev-anim { transition: none !important; animation: none !important; }
  .rct-card[data-standing="checking"] .rct-title { color: var(--rct-fg2); background: none; }
}
</style>
