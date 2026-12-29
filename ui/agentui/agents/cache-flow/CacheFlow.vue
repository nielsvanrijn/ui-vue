<script lang="ts">
import type { SwitchRange } from './RangeSwitch.vue'
import type { CacheModel, CacheSource, FlowBand, FlowBar } from './flow'

export type { CacheModel, CacheSource } from './flow'
export type CacheRange = SwitchRange

const PITCH = 6
const ROW = 6.65
/** Pixels a packet moves in a second */
const SPEED = 26
/** Room for one packet on a row, in blocks */
const SLOT = 13

/** Same number for the same place, 0–1 */
function rand(a: number, b: number) {
  let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x7F4A7C15, 0xC2B2AE35)
  h = Math.imul(h ^ (h >>> 13), 0x27D4EB2F)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
const ease = (t: number) => t * t * (3 - 2 * t)

const perSecond = (n: number) => (n >= 9.95 ? Math.round(n).toLocaleString('en-US') : n >= 0.05 || n === 0 ? n.toFixed(1).replace(/\.0$/, '') : '<0.1')
const percent = (n: number, digits = 1) => `${(n * 100).toFixed(digits)}%`
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import RangeSwitch, { DEFAULT_RANGES, firstRange } from './RangeSwitch.vue'
import RollingText from './RollingText.vue'
import { FLOW_H, groupModels, groupSources, layoutFlow, totalsOf } from './flow'

export interface CacheFlowProps {
  /** Where requests come from – each its own band and chip */
  sources: CacheSource[]
  /** The models that take what the cache can't answer */
  models: CacheModel[]
  title?: string
  /** Whose traffic it is */
  subtitle?: string
  /** The assistant's id – its pixel mark sits next to the title */
  agent?: string
  /** The hit rate of the period before, 0–1 */
  previousHitRate?: number
  ranges?: CacheRange[]
  /** Controlled, for v-model:range */
  range?: string
  defaultRange?: string
}

const props = withDefaults(defineProps<CacheFlowProps>(), {
  title: 'Semantic cache',
  subtitle: undefined,
  agent: undefined,
  previousHitRate: undefined,
  ranges: () => DEFAULT_RANGES,
  range: undefined,
  defaultRange: undefined,
})
const emit = defineEmits<{ 'update:range': [id: string] }>()
defineSlots<{
  /** The logo of a source, on its tag and chip */
  logo?: (props: { source: CacheSource }) => unknown
}>()

const uid = useId()
const rangeState = ref(props.defaultRange ?? firstRange(props.ranges))
const range = computed(() => props.range ?? rangeState.value)
function setRange(id: string) {
  rangeState.value = id
  emit('update:range', id)
}
const period = computed(() => {
  const r = props.ranges.find(x => x.id === range.value)
  return r?.long ?? r?.label ?? ''
})

// ---- Numbers -------------------------------------------------------------
const nodes = computed(() => groupSources(props.sources))
const models = computed(() => groupModels(props.models))
const followed = ref<string | null>(null)
watch(nodes, (list) => {
  if (followed.value && !list.some(s => s.id === followed.value)) followed.value = null
})
const all = computed(() => totalsOf(nodes.value, models.value))
const sum = computed(() => totalsOf(nodes.value, models.value, followed.value))
const hitRate = computed(() => (all.value.rate ? all.value.hits / all.value.rate : 0))
const failRate = computed(() => (sum.value.rate ? sum.value.failed / sum.value.rate : 0))
const change = computed(() => {
  if (props.previousHitRate === undefined || !all.value.rate) return null
  const pts = Math.round((hitRate.value - props.previousHitRate) * 1000) / 10
  if (!pts) return { tone: 'same', text: 'No change', say: 'no change' }
  return { tone: pts > 0 ? 'up' : 'down', text: `${Math.abs(pts).toFixed(1)} pts`, say: `${pts > 0 ? 'up' : 'down'} ${Math.abs(pts).toFixed(1)} points` }
})
const stats = computed(() => [
  { id: 'requests', label: 'Requests', value: perSecond(sum.value.rate), unit: '/s', say: `${perSecond(sum.value.rate)} a second` },
  { id: 'model', label: 'To a model', value: perSecond(sum.value.misses), unit: '/s', say: `${perSecond(sum.value.misses)} a second` },
  { id: 'errors', label: 'Errors', value: percent(failRate.value, 2), unit: '', say: percent(failRate.value, 2) },
])
const sentence = computed(() => [
  `${percent(hitRate.value)} answered from cache.`,
  ...nodes.value.map(s => `${s.name}: ${perSecond(s.rate)} requests a second.`),
  `${perSecond(all.value.misses)} a second go to a model, ${perSecond(all.value.failed)} a second fail.`,
].join(' '))

// ---- Drawing: what is shown eases to the numbers --------------------------
const box = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const width = ref(740)
const narrow = computed(() => width.value < 560)

const flat = () => {
  const m = new Map<string, number>()
  for (const s of nodes.value) { m.set(`r:${s.id}`, s.rate); m.set(`h:${s.id}`, s.hitRate) }
  for (const x of models.value) { m.set(`s:${x.id}`, x.share); m.set(`e:${x.id}`, x.errorRate) }
  return m
}
const shown = reactive(flat())
const geo = computed(() => layoutFlow(
  nodes.value.map(s => ({ ...s, rate: shown.get(`r:${s.id}`) ?? s.rate, hitRate: shown.get(`h:${s.id}`) ?? s.hitRate })),
  models.value.map(m => ({ ...m, share: shown.get(`s:${m.id}`) ?? m.share, errorRate: shown.get(`e:${m.id}`) ?? m.errorRate })),
  width.value,
  narrow.value,
))

const hovered = ref<FlowBand | null>(null)
const pointer = ref({ x: 0, y: 0 })
/** The source whose way is lit: the one under the pointer, else the one followed */
const lit = computed(() => hovered.value?.source ?? followed.value)
const light = new Map<string, number>()

const nameOf = (list: { id: string, name: string }[], id?: string) => list.find(x => x.id === id)?.name ?? ''
const card = computed(() => {
  const b = hovered.value
  if (!b) return null
  const s = nodes.value.find(x => x.id === b.source)
  const m = models.value.find(x => x.id === b.model)
  if (!s) return null
  const of = percent(s.rate ? b.rate / s.rate : 0)
  const [what, note] = {
    hit: ['answered from cache', 'No model call'],
    cached: ['answered from cache', 'No model call'],
    miss: ['not in the cache', `${of} of its requests`],
    call: [`sent to ${m?.name}`, `${percent(m?.share ?? 0)} of its misses`],
    answer: [`answered by ${m?.name}`, `${of} of its requests`],
    error: [`failed at ${m?.name}`, `${percent(m?.errorRate ?? 0)} of its calls`],
  }[b.stage] as [string, string]
  return { head: `${s.name}, ${what}`, rate: `${perSecond(b.rate)} requests a second`, note }
})
const cardStyle = computed(() => {
  const { x, y } = pointer.value
  const w = Math.min(230, width.value - 8)
  return {
    maxWidth: `${w}px`,
    ...(x > width.value / 2 ? { right: `${Math.max(0, Math.min(width.value - w, width.value - x + 14))}px` } : { left: `${Math.max(0, Math.min(width.value - w, x + 14))}px` }),
    top: `${Math.min(FLOW_H - 72, y + 14)}px`,
  }
})
function onMove(e: PointerEvent, b: FlowBand) {
  const r = box.value?.getBoundingClientRect()
  if (!r) return
  const k = width.value / r.width
  pointer.value = { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }
  hovered.value = b
}
const wire = (b: FlowBand) => {
  const m = (b.x0 + b.x1) / 2
  return `M${b.x0 + 3} ${b.y0}C${m} ${b.y0} ${m} ${b.y1} ${b.x1 - 3} ${b.y1}`
}
// Thin paths get a wider hit area, and lie on top
const wires = computed(() => [...geo.value.bands].sort((a, b) => b.h - a.h))

interface Tag { key: string, kind: FlowBar['kind'], name: string, icon: string, source?: CacheSource, style: Record<string, string>, dim: boolean }
const ICONS = { source: 'i-hugeicons-code', hit: 'i-hugeicons-database', miss: 'i-hugeicons-search-01', model: 'i-hugeicons-ai-brain-01', answered: 'i-hugeicons-checkmark-circle-02', errors: 'i-hugeicons-alert-circle' }
const tags = computed<Tag[]>(() => geo.value.bars.map((b) => {
  const source = b.kind === 'source' ? nodes.value.find(s => s.id === b.id) : undefined
  const mid = `${b.y + b.h / 2 - 12}px`
  const style: Record<string, string> = b.kind === 'source'
    ? { right: `${width.value - b.x + 10}px`, top: mid, maxWidth: `${b.x - 10}px` }
    : b.kind === 'answered' || b.kind === 'errors'
      ? { left: `${b.x + 10}px`, top: mid, maxWidth: `${width.value - b.x - 10}px` }
      : { left: `${b.x}px`, top: `${b.y - 32}px`, maxWidth: narrow.value ? '110px' : '150px', translate: '-50%' }
  return {
    key: b.key,
    kind: b.kind,
    source,
    icon: ICONS[b.kind],
    name: source?.name ?? { hit: 'Cache hit', miss: 'Miss', model: nameOf(models.value, b.id), answered: 'Answered', errors: 'Errors', source: '' }[b.kind],
    style,
    dim: !!lit.value && b.kind === 'source' && b.id !== lit.value,
  }
}))

// ---- Canvas --------------------------------------------------------------
interface Inks { quiet: string, tail: string, body: string, head: string, errQuiet: string, errBody: string, errHead: string }
let inks: Inks | undefined
function readInks() {
  if (!box.value) return
  const s = getComputedStyle(box.value)
  const v = (n: string) => s.getPropertyValue(`--cfl-${n}`).trim()
  inks = { quiet: v('quiet'), tail: v('tail'), body: v('body'), head: v('head'), errQuiet: v('err-quiet'), errBody: v('err-body'), errHead: v('err-head') }
}

let clock = 40
function draw() {
  const c = canvas.value
  const g = c?.getContext('2d')
  if (!c || !g || !inks) return
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const w = Math.round(width.value * dpr)
  const h = FLOW_H * dpr
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, width.value, FLOW_H)
  const moved = (clock * SPEED) / PITCH

  geo.value.bands.forEach((b, bi) => {
    const alpha = light.get(b.source) ?? 1
    const red = b.stage === 'error'
    const x0 = b.x0 + (b.stage === 'hit' || b.stage === 'miss' ? 7.5 : 4.5)
    const span = b.x1 - 4 - x0
    const count = Math.floor((span + 3) / PITCH)
    if (count < 1) return
    const pitch = (span - 3) / Math.max(1, count - 1)
    const rows = Math.max(1, Math.round(b.h / ROW))
    const step = b.h / rows
    const tall = Math.max(1.2, Math.min(4, step * 0.62))
    const busy = 0.4 + 0.32 * Math.min(1, b.h / 40)
    const yAt = (x: number, r: number) => {
      const t = Math.min(1, Math.max(0, (x - b.x0) / (b.x1 - b.x0)))
      return b.y0 + (b.y1 - b.y0) * ease(t) - b.h / 2 + step * (r + 0.5) - tall / 2
    }
    for (let r = 0; r < rows; r++) {
      g.globalAlpha = alpha
      g.fillStyle = red ? inks!.errQuiet : inks!.quiet
      for (let i = 0; i < count; i++) {
        const x = x0 + i * pitch
        g.fillRect(x, yAt(x + 1.5, r), 3, tall)
      }
      const seed = bi * 97 + r * 13 + 1
      const at = moved + rand(seed, 0) * SLOT
      const firstSlot = Math.floor((-at) / SLOT) - 1
      const lastSlot = Math.floor((count + 8 - at) / SLOT)
      for (let s = firstSlot; s <= lastSlot; s++) {
        const roll = rand(seed, s + 5000)
        if (roll > busy + 0.28) continue
        const lone = roll > busy
        const head = s * SLOT + at + rand(seed, s + 9000) * 5
        const len = lone ? 1 : 2 + Math.floor(rand(seed, s + 13000) * 5)
        const white = !lone && rand(seed, s + 17000) < 0.8
        for (let j = 0; j < len; j++) {
          const i = head - j
          if (i < 0 || i > count - 1) continue
          const x = x0 + i * pitch
          // Blocks fade in after a bar and out before the next
          g.globalAlpha = alpha * Math.min(1, i + 0.3, count - 1 - i + 0.3)
          g.fillStyle = red
            ? (j === 0 && white ? inks!.errHead : inks!.errBody)
            : lone || (j === len - 1 && len > 2) ? inks!.tail : j === 0 && white ? inks!.head : inks!.body
          g.fillRect(x, yAt(x + 1.5, r), 3, tall)
        }
      }
    }
  })
  g.globalAlpha = 1
}

let raf = 0
let last = 0
let visible = false
let motion: MediaQueryList | undefined
/** Moves everything that is shown toward its number; true while something still moves */
function settle(dt: number) {
  let busy = false
  const goal = flat()
  const a = dt === Infinity ? 1 : 1 - Math.exp(-dt / 0.16)
  for (const key of [...shown.keys()]) if (!goal.has(key)) shown.delete(key)
  for (const [key, to] of goal) {
    const now = shown.get(key)
    if (now === to) continue
    if (now === undefined || a === 1 || Math.abs(to - now) <= Math.abs(to) * 0.001) shown.set(key, to)
    else { shown.set(key, now + (to - now) * a); busy = true }
  }
  for (const s of nodes.value) {
    const to = !lit.value || lit.value === s.id ? 1 : 0.32
    const now = light.get(s.id) ?? 1
    if (Math.abs(to - now) < 0.01 || a === 1) light.set(s.id, to)
    else { light.set(s.id, now + (to - now) * a); busy = true }
  }
  return busy
}
function frame(now: number) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016
  last = now
  clock += dt
  settle(dt)
  draw()
  raf = requestAnimationFrame(frame)
}
function wake() {
  const run = visible && !document.hidden && !motion?.matches
  if (run && !raf) { last = 0; raf = requestAnimationFrame(frame) }
  if (!run) {
    cancelAnimationFrame(raf)
    raf = 0
    settle(Infinity)
    draw()
  }
}
function still() {
  if (raf) return
  settle(Infinity)
  draw()
}

let ro: ResizeObserver | undefined
let io: IntersectionObserver | undefined
let mo: MutationObserver | undefined
function onTheme() {
  readInks()
  still()
}
onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', wake)
  document.addEventListener('visibilitychange', wake)
  readInks()
  if (box.value) {
    width.value = box.value.clientWidth || width.value
    ro = new ResizeObserver(([e]) => {
      if (e && e.contentRect.width > 0) width.value = e.contentRect.width
    })
    ro.observe(box.value)
    io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting
      wake()
    })
    io.observe(box.value)
  }
  mo = new MutationObserver(onTheme)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  still()
})
watch([nodes, models, width, lit], still, { flush: 'post' })
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  io?.disconnect()
  mo?.disconnect()
  motion?.removeEventListener('change', wake)
  document.removeEventListener('visibilitychange', wake)
})
</script>

<template>
  <section class="cfl w-full min-w-0 rounded-[12px]" :aria-labelledby="`${uid}-t`">
    <div class="cfl-in p-4">
      <header class="flex h-6 items-center gap-2">
        <PixelMark v-if="agent" class="cfl-mark" :cells="rolledPattern(agent)" :size="16" />
        <h3 :id="`${uid}-t`" class="cfl-strong m-0 min-w-0 truncate text-[13px] leading-5 font-medium">
          {{ title }}
        </h3>
        <span v-if="subtitle" class="cfl-sub cfl-muted flex min-w-0 items-center gap-2 text-xs leading-5"><i class="cfl-rule h-3 w-px shrink-0" /><span class="truncate">{{ subtitle }}</span></span>
        <RangeSwitch v-if="ranges.length" class="ms-auto" :ranges="ranges" :model-value="range" @update:model-value="setRange" />
      </header>

      <p class="cfl-big m-0 mt-3.5 flex h-[30px] items-baseline text-[22px] leading-[30px] font-medium tracking-[-0.02em]">
        <span class="sr-only">{{ percent(hitRate) }}</span>
        <span class="flex items-baseline" dir="ltr" aria-hidden="true"><RollingText :text="(hitRate * 100).toFixed(1)" /><span class="cfl-muted ms-0.5 text-xs leading-[30px] tracking-normal">%</span></span>
        <span v-if="change" class="cfl-change relative -top-0.5 ms-2 inline-flex h-5 items-center gap-0.5 rounded-[5px] pe-1.5 text-xs leading-5 tracking-normal" :class="change.tone === 'same' ? 'ps-1.5' : 'ps-1'" :data-tone="change.tone">
          <UIcon v-if="change.tone !== 'same'" name="i-hugeicons-arrow-up-right-01" class="size-3 shrink-0" :class="{ 'rotate-90': change.tone === 'down' }" />
          <span dir="ltr" aria-hidden="true">{{ change.text }}</span><span class="sr-only">{{ change.say }} from the period before</span>
        </span>
      </p>
      <p class="cfl-muted m-0 mt-1 text-xs leading-4">
        Answered from cache<template v-if="period">, {{ period }}</template>
      </p>

      <div ref="box" class="relative mt-[18px]" :style="{ height: `${FLOW_H}px` }" dir="ltr" role="img" :aria-label="sentence" @pointerleave="hovered = null">
        <canvas ref="canvas" class="absolute inset-0 size-full" />
        <svg class="absolute inset-0 block size-full" :viewBox="`0 0 ${width} ${FLOW_H}`" fill="none">
          <rect
            v-for="b in geo.bars"
            :key="b.key"
            class="cfl-bar"
            :data-red="b.kind === 'errors' || undefined"
            :data-dim="(lit && b.kind === 'source' && b.id !== lit) || undefined"
            :x="b.x - 1.5"
            :y="b.h < 3 ? b.y + b.h / 2 - 1.5 : b.y"
            width="3"
            :height="Math.max(3, b.h)"
            rx="1.5"
          />
          <path
            v-for="b in wires"
            :key="b.key"
            class="cfl-wire"
            :d="wire(b)"
            :stroke-width="Math.max(8, b.h)"
            @pointerenter="onMove($event, b)"
            @pointermove="onMove($event, b)"
            @pointerleave="hovered = null"
          />
        </svg>
        <span
          v-for="t in tags"
          :key="t.key"
          class="cfl-tag pointer-events-none absolute flex h-6 items-center gap-[5px] rounded-[7px] text-xs leading-6 font-medium"
          :class="narrow && t.kind !== 'hit' ? 'w-6 justify-center' : 'ps-1.5 pe-2'"
          :data-kind="t.kind"
          :data-dim="t.dim || undefined"
          :style="t.style"
        >
          <slot v-if="t.source" name="logo" :source="t.source"><UIcon :name="t.source.logo ?? t.icon" class="cfl-logo size-3.5 shrink-0" /></slot>
          <UIcon v-else :name="t.icon" class="cfl-icon size-[13px] shrink-0" />
          <span v-if="!narrow || t.kind === 'hit'" class="truncate">{{ t.name }}</span>
        </span>
        <div v-if="card" class="cfl-card pointer-events-none absolute z-10 rounded-[10px] px-3 py-2 text-xs" :style="cardStyle">
          <span class="cfl-muted block truncate leading-[18px]">{{ card.head }}</span>
          <span class="cfl-strong block truncate text-[13px] leading-[18px] font-medium">{{ card.rate }}</span>
          <span class="block truncate leading-[18px]">{{ card.note }}</span>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Follow a source">
        <button
          v-for="s in nodes"
          :key="s.id"
          type="button"
          class="cfl-chip flex h-[26px] max-w-[180px] min-w-0 items-center gap-1.5 rounded-[6px] px-2 text-xs leading-5 font-medium"
          :aria-pressed="followed === s.id"
          :title="s.name"
          @click="followed = followed === s.id ? null : s.id"
        >
          <slot name="logo" :source="s"><UIcon :name="s.logo ?? ICONS.source" class="cfl-logo size-3.5 shrink-0" /></slot>
          <span class="truncate" dir="auto">{{ s.name }}</span>
        </button>
      </div>

      <dl class="cfl-stats m-0 mt-3 grid grid-cols-3 gap-1.5">
        <div v-for="s in stats" :key="s.id" class="cfl-stat min-w-0 rounded-[8px] px-3 py-2">
          <dt class="cfl-muted truncate text-[11px] leading-4">
            {{ s.label }}
          </dt>
          <dd class="cfl-strong m-0 mt-0.5 flex items-baseline text-[15px] leading-[22px] font-medium">
            <span class="sr-only">{{ s.say }}</span>
            <span class="flex items-baseline" dir="ltr" aria-hidden="true"><RollingText :text="s.value" /><span v-if="s.unit" class="cfl-muted ms-1 text-xs leading-[22px] font-normal">{{ s.unit }}</span></span>
          </dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style>
.cfl {
  --cfl-card: #fff;
  --cfl-strong: rgb(0 0 0 / 0.88);
  --cfl-text: rgb(0 0 0 / 0.61);
  --cfl-muted: rgb(0 0 0 / 0.45);
  --cfl-wash: rgb(0 0 0 / 0.05);
  --cfl-blue: #0190fe;
  --cfl-blue-text: #0070d6;
  --cfl-green: #17803f;
  --cfl-red: #e5484d;
  --cfl-red-text: #c4314b;
  --cfl-agent: rgb(0 96 226 / 0.78);
  --cfl-tag: #fff;
  --cfl-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cfl-inset: inset 0 0 0 1px rgb(0 0 0 / 0.035), 0 1px 1px rgb(0 0 0 / 0.035);
  --cfl-quiet: rgb(0 0 0 / 0.065);
  --cfl-tail: rgb(1 144 254 / 0.32);
  --cfl-body: rgb(1 144 254 / 0.58);
  --cfl-head: rgb(0 96 204);
  --cfl-err-quiet: rgb(229 72 77 / 0.36);
  --cfl-err-body: rgb(229 72 77 / 0.75);
  --cfl-err-head: rgb(196 49 75);
  container-type: inline-size;
  color: var(--cfl-text);
  background: var(--cfl-card);
  box-shadow: var(--cfl-ring);
}
.dark .cfl {
  --cfl-card: #1c1c1e;
  --cfl-strong: rgb(255 255 255 / 0.9);
  --cfl-text: rgb(255 255 255 / 0.62);
  --cfl-muted: rgb(255 255 255 / 0.46);
  --cfl-wash: rgb(255 255 255 / 0.07);
  --cfl-blue: #4fb0fe;
  --cfl-blue-text: #4fb0fe;
  --cfl-green: #6ee7a0;
  --cfl-red: #ff6369;
  --cfl-red-text: #ff8a8f;
  --cfl-agent: rgb(77 141 255 / 0.85);
  --cfl-tag: #2a2a2d;
  --cfl-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --cfl-inset: inset 0 0 0 1px rgb(255 255 255 / 0.07), 0 1px 1px rgb(0 0 0 / 0.3);
  --cfl-quiet: rgb(255 255 255 / 0.085);
  --cfl-tail: rgb(79 176 254 / 0.36);
  --cfl-body: rgb(79 176 254 / 0.7);
  --cfl-head: rgb(200 236 255);
  --cfl-err-quiet: rgb(255 99 105 / 0.34);
  --cfl-err-body: rgb(255 99 105 / 0.6);
  --cfl-err-head: rgb(255 180 183);
}
.cfl-strong { color: var(--cfl-strong); }
.cfl-muted { color: var(--cfl-muted); }
.cfl-big { color: var(--ui-text-highlighted); }
.cfl-mark { color: var(--cfl-agent); }
.cfl-rule { background: color-mix(in srgb, currentColor 35%, transparent); }
.cfl-change { color: var(--cfl-text); background: var(--cfl-wash); }
.cfl-change[data-tone="up"] { color: var(--cfl-green); background: color-mix(in srgb, var(--cfl-green) 12%, transparent); }
.cfl-change[data-tone="down"] { color: var(--cfl-red-text); background: color-mix(in srgb, var(--cfl-red) 11%, transparent); }
.cfl-bar { fill: var(--cfl-blue); transition: opacity 240ms; }
.cfl-bar[data-red] { fill: var(--cfl-red); }
.cfl-bar[data-dim] { opacity: 0.35; }
.cfl-wire { stroke: transparent; pointer-events: stroke; }
.cfl-tag { color: var(--cfl-strong); background: var(--cfl-tag); box-shadow: var(--cfl-ring); transition: opacity 240ms; }
.cfl-tag[data-dim] { opacity: 0.4; }
.cfl-tag[data-kind="errors"] { color: var(--cfl-red-text); background: color-mix(in srgb, var(--cfl-red) 10%, var(--cfl-card)); box-shadow: none; }
.cfl-logo { color: var(--cfl-text); }
.cfl-icon { color: var(--cfl-muted); }
.cfl-tag[data-kind="hit"] .cfl-icon { color: var(--cfl-blue-text); }
.cfl-tag[data-kind="answered"] .cfl-icon { color: var(--cfl-green); }
.cfl-tag[data-kind="errors"] .cfl-icon { color: inherit; }
.cfl-card { background: var(--cfl-tag); box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 8px 24px -6px rgb(0 0 0 / 0.2), 0 2px 6px rgb(0 0 0 / 0.06); animation: cfl-in 140ms ease-out; }
.dark .cfl-card { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 10px 28px -6px rgb(0 0 0 / 0.6), 0 2px 6px rgb(0 0 0 / 0.3); }
@keyframes cfl-in { from { opacity: 0; } }
.cfl-chip { cursor: pointer; color: var(--cfl-strong); background: var(--cfl-wash); transition: color 160ms, background-color 160ms; }
.cfl-chip:hover { background: color-mix(in srgb, var(--cfl-strong) 9%, transparent); }
.cfl-chip[aria-pressed="true"] { color: var(--cfl-blue-text); background: color-mix(in srgb, var(--cfl-blue) 14%, transparent); }
.cfl-chip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cfl-stat { background: var(--cfl-card); box-shadow: var(--cfl-inset); }
@container (max-width: 419px) {
  .cfl-sub { display: none; }
  .cfl-stats { grid-template-columns: minmax(0, 1fr); }
  .cfl-stat { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .cfl-stat dd { margin: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .cfl * { transition: none !important; animation: none !important; }
}
</style>
