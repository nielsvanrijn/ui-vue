<script lang="ts">
export type { CascadeItem, CascadeTier, CascadeTone } from './cascade'

/** Milliseconds: the wire to the first tier, one tier reading, the last tier until the answer */
const WIRE = 420
const READ = 780
const SETTLE = 900
/** Space around the squares in a strip, and between them */
const PAD = 10
const SPACE = 2
const STRIP_H = 52
const SIZES = [7, 6, 5, 4, 3]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import RollingText from '../cache-flow/RollingText.vue'
import { TONES, formatMoney, formatTime, sumUp } from './cascade'
import type { CascadeItem, CascadeTier } from './cascade'

export interface ModelCascadeProps {
  /** The latest requests, oldest first – the last one is shown in the input card */
  items: CascadeItem[]
  /** In the order a request goes through them, cheapest first */
  tiers: CascadeTier[]
  /** The tier the sum compares against – the last model by default */
  baseline?: string
  /** How many of the latest requests are shown and counted */
  window?: number
}

const props = withDefaults(defineProps<ModelCascadeProps>(), {
  baseline: undefined,
  window: 120,
})
defineSlots<{
  /** A tier's own logo instead of its mark */
  logo?: (props: { tier: CascadeTier }) => unknown
  /** The logo of where a request came from */
  source?: (props: { item: CascadeItem }) => unknown
}>()

const uid = useId()
const toneOf = (t: CascadeTier) => t.tone ?? TONES[props.tiers.indexOf(t) % TONES.length]!
const cellsOf = (t: CascadeTier) => (t.kind === 'person' ? '111111111' : rolledPattern(t.id))
const latest = computed(() => props.items.slice(-Math.max(1, props.window)))

// ---- One request on its way ----------------------------------------------
/** What the strips and the sum count; the newest joins once it is settled */
const settled = ref<CascadeItem[]>(latest.value)
const current = ref<CascadeItem | undefined>(latest.value.at(-1))
/** The tier that is reading, or null at rest */
const reading = ref<number | null>(null)
/** The tiers the light has gone round so far, and the wires it has run along */
const lit = ref(-1)
const wired = ref(-1)
const run = ref(0)
const live = ref('')

const goalOf = (item?: CascadeItem) => props.tiers.findIndex(t => t.id === item?.tier)
let timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
let motion: MediaQueryList | undefined

function finish() {
  timers.forEach(clearTimeout)
  timers = []
  settled.value = latest.value
  current.value = latest.value.at(-1)
  reading.value = null
}
function say(item?: CascadeItem) {
  const t = props.tiers[goalOf(item)]
  if (!item || !t) return
  live.value = `${item.title ?? item.source?.name ?? 'Request'}: answered by ${t.name}${item.output ? `, ${item.output.name} ${item.output.value}` : ''}`
}
function start(item: CascadeItem, before: CascadeItem[]) {
  timers.forEach(clearTimeout)
  timers = []
  settled.value = before
  current.value = item
  const goal = goalOf(item)
  run.value++
  lit.value = -1
  wired.value = 0
  reading.value = 0
  for (let i = 0; i <= goal; i++) {
    const at = WIRE + i * READ
    later(at, () => { lit.value = i; reading.value = i })
    if (i < goal) later(at + READ - 260, () => { wired.value = i + 1 })
  }
  later(WIRE + goal * READ + SETTLE, () => {
    finish()
    say(item)
  })
}
watch(() => [latest.value, props.tiers] as const, ([now], [old]) => {
  const item = now.at(-1)
  if (now === old || !item || item.id === current.value?.id || motion?.matches || goalOf(item) < 0) {
    if (item?.id === current.value?.id && timers.length) return
    const fresh = item && item.id !== current.value?.id
    finish()
    if (fresh) say(item)
    return
  }
  // Still busy with the one before: that one is simply in
  start(item, now.slice(0, -1))
})

const sum = computed(() => sumUp(settled.value, props.tiers, props.baseline))
const status = computed(() => {
  const i = reading.value
  const t = i === null ? undefined : props.tiers[i]
  if (t) return { key: `${run.value}:${i}`, tier: t, text: t.kind === 'person' ? `Waiting for ${t.name}` : `${t.name} is reading` }
  const by = props.tiers[goalOf(current.value)]
  return { key: `${current.value?.id}:done`, tier: by, text: '' }
})
const share = (i: number) => (sum.value.n ? Math.round((sum.value.counts[i]! / sum.value.n) * 100) : 0)
const costOf = (t: CascadeTier) => (t.kind === 'person' ? `${formatMoney((t.costPer1k ?? 0) / 1000)} each` : `${formatMoney(t.costPer1k ?? 0)} / 1k`)
const costSaid = (t: CascadeTier) => (t.kind === 'person' ? `${formatMoney((t.costPer1k ?? 0) / 1000)} per request` : `${formatMoney(t.costPer1k ?? 0)} per 1,000 requests`)

// ---- Squares --------------------------------------------------------------
const squares = computed(() => props.tiers.map((t) => {
  const mine = settled.value.filter(i => i.tier === t.id)
  return mine.map((item, k) => ({ id: item.id, o: mine.length > 1 ? 0.3 + (0.7 * k) / (mine.length - 1) : 1 }))
}))
const stripW = ref(434)
const size = computed(() => {
  const most = Math.max(1, ...squares.value.map(s => s.length))
  return SIZES.find((s) => {
    const cols = Math.floor((stripW.value - 2 * PAD + SPACE) / (s + SPACE))
    const rows = Math.floor((STRIP_H - 2 * 8 + SPACE) / (s + SPACE))
    return cols * rows >= most
  }) ?? SIZES.at(-1)!
})

// ---- Wires ----------------------------------------------------------------
const root = ref<HTMLElement>()
const inputEl = ref<HTMLElement>()
const tierEls = ref<HTMLElement[]>([])
const box = ref({ w: 0, h: 0 })
interface Wire { d: string, dashed: boolean, ports: [number, number][] }
const wires = ref<Wire[]>([])

function measure() {
  const el = root.value
  const from = inputEl.value
  const cards = tierEls.value
  if (!el || !from || !cards.length) return
  box.value = { w: el.offsetWidth, h: el.offsetHeight }
  // The tiers sit in a positioned column of their own; layout offsets leave a scaled preview out of it
  const place = (c: HTMLElement) => {
    let x = 0
    let y = 0
    for (let p: HTMLElement | null = c; p && p !== el; p = p.offsetParent as HTMLElement | null) {
      x += p.offsetLeft
      y += p.offsetTop
    }
    return { left: x, top: y, right: x + c.offsetWidth, bottom: y + c.offsetHeight }
  }
  const rtl = getComputedStyle(el).direction === 'rtl'
  const strip = cards[0]!.querySelector<HTMLElement>('.mcsc-strip')
  if (strip) stripW.value = strip.offsetWidth
  const source = place(from)
  const spots = cards.map(place)
  const top = spots[0]!
  const down = (a: typeof top, b: typeof top, dashed: boolean): Wire => {
    const x = rtl ? b.right - 26 : b.left + 26
    return { d: `M${x} ${a.bottom}V${b.top}`, dashed, ports: [[x, a.bottom], [x, b.top]] }
  }
  const list: Wire[] = []
  if (top.top < source.bottom) {
    const x0 = rtl ? source.left : source.right
    const x1 = rtl ? top.right : top.left
    const y0 = (source.top + source.bottom) / 2
    const y1 = top.top + 26
    const mid = (x0 + x1) / 2
    const r = Math.min(10, Math.abs(y0 - y1) / 2, Math.abs(x1 - x0) / 2)
    const sx = rtl ? -r : r
    const sy = y1 < y0 ? -r : r
    list.push({
      d: Math.abs(y0 - y1) < 1 ? `M${x0} ${y0}H${x1}` : `M${x0} ${y0}H${mid - sx}Q${mid} ${y0} ${mid} ${y0 + sy}V${y1 - sy}Q${mid} ${y1} ${mid + sx} ${y1}H${x1}`,
      dashed: false,
      ports: [[x0, y0], [x1, y1]],
    })
  }
  else { list.push(down(source, top, false)) }
  spots.slice(1).forEach((c, i) => list.push(down(spots[i]!, c, true)))
  wires.value = list
}
/** Half of the box's outline, from the middle of the top to the middle of the bottom */
const half = (side: 1 | -1) => {
  const w = stripW.value
  const h = STRIP_H
  const r = 7.5
  const m = w / 2
  const x = side > 0 ? w - 0.5 : 0.5
  const c = x - side * r
  return `M${m} 0.5H${c}Q${x} 0.5 ${x} ${0.5 + r}V${h - 0.5 - r}Q${x} ${h - 0.5} ${c} ${h - 0.5}H${m}`
}

let ro: ResizeObserver | undefined
onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  measure()
  ro = new ResizeObserver(measure)
  if (root.value) ro.observe(root.value)
  if (inputEl.value) ro.observe(inputEl.value)
})
watch(() => props.tiers.length, () => nextTick(measure))
onBeforeUnmount(() => {
  ro?.disconnect()
  timers.forEach(clearTimeout)
})

const stats = computed(() => {
  const s = sum.value
  const b = s.baseline
  const saved = s.saved === null ? null : Math.round(s.saved * 100)
  return {
    cost: formatMoney(s.per1k),
    costVs: b?.costPer1k !== undefined ? formatMoney(b.costPer1k) : '',
    time: formatTime(s.median),
    timeVs: b?.latencyMs !== undefined ? formatTime(b.latencyMs) : '',
    saved: saved === null ? '–' : `${saved < 0 ? '−' : ''}${Math.abs(saved)}%`,
    good: (saved ?? 0) > 0,
    alone: Math.round(s.alone * 100),
    name: b?.name ?? '',
  }
})
</script>

<template>
  <div class="mcsc w-full min-w-0">
    <span class="sr-only" aria-live="polite">{{ live }}</span>
    <div ref="root" class="mcsc-grid relative">
      <svg v-if="wires.length" class="pointer-events-none absolute inset-0 z-0" :width="box.w" :height="box.h" fill="none" aria-hidden="true">
        <g v-for="(w, i) in wires" :key="i" :data-tone="tiers[i] && toneOf(tiers[i]!)">
          <path :d="w.d" class="mcsc-wire" :data-dashed="w.dashed || undefined" />
          <path v-if="reading !== null && wired >= i" :key="run" :d="w.d" class="mcsc-spark" :data-short="w.dashed || undefined" pathLength="100" />
        </g>
      </svg>
      <svg v-if="wires.length" class="pointer-events-none absolute inset-0 z-[2] overflow-visible" :width="box.w" :height="box.h" fill="none" aria-hidden="true">
        <g v-for="(w, i) in wires" :key="i" :data-tone="tiers[i] && toneOf(tiers[i]!)">
          <circle v-for="(p, k) in w.ports" :key="k" class="mcsc-port" :cx="p[0]" :cy="p[1]" r="3.5" :data-on="(reading !== null && wired >= i && reading <= i) || undefined" />
        </g>
      </svg>

      <section ref="inputEl" class="mcsc-card mcsc-input relative z-[1] min-w-0 self-center rounded-[12px] px-1.5 pb-1.5" aria-label="Newest request">
        <Transition name="mcsc-swap" mode="out-in">
          <div :key="current?.id" class="flex h-[54px] items-center gap-2.5 ps-1.5 pe-1.5">
            <span class="mcsc-card grid size-7 shrink-0 place-items-center rounded-[8px]" aria-hidden="true">
              <slot v-if="current" name="source" :item="current"><UIcon :name="current.source?.logo ?? 'i-hugeicons-inbox'" class="size-4" /></slot>
              <UIcon v-else name="i-hugeicons-inbox" class="mcsc-muted size-4" />
            </span>
            <span class="min-w-0 flex-1">
              <b class="mcsc-title block truncate rtl:text-right text-[13px] leading-4 font-medium" dir="auto">{{ current?.source?.name ?? 'Request' }}</b>
              <span class="mcsc-muted block truncate text-xs leading-4">{{ current ? 'Just came in' : 'Waiting for the first' }}</span>
            </span>
          </div>
        </Transition>
        <div class="mcsc-box h-24 overflow-hidden rounded-[8px] px-3 py-2.5 text-xs leading-[18px]">
          <Transition name="mcsc-swap" mode="out-in">
            <p :key="current?.id" class="mcsc-strong m-0 truncate font-medium rtl:text-right" style="--d: 50ms" dir="auto" :title="current?.title">
              {{ current?.title }}
            </p>
          </Transition>
          <Transition name="mcsc-swap" mode="out-in">
            <p :key="current?.id" class="m-0 mt-1 line-clamp-3 rtl:text-right" style="--d: 100ms" dir="auto">
              {{ current?.text }}
            </p>
          </Transition>
        </div>
        <div class="mcsc-raised mt-2 h-9 rounded-[8px] px-3">
          <Transition name="mcsc-swap" mode="out-in">
            <div :key="status.key" class="flex h-9 items-center gap-2.5" style="--d: 120ms" :data-tone="status.tier && toneOf(status.tier)">
              <PixelMark v-if="status.tier" class="mcsc-ink -ms-0.5" :cells="cellsOf(status.tier)" :size="16" :twinkle="!!status.text" />
              <span v-if="status.text" class="truncate text-xs leading-5">{{ status.text }}</span>
              <template v-else-if="current">
                <code class="mcsc-strong min-w-0 flex-1 truncate font-mono text-[11px] leading-5" dir="ltr"><template v-if="current.output"><span class="mcsc-muted">{{ current.output.name }}:</span> {{ current.output.value }}</template></code>
                <span v-if="status.tier" class="mcsc-by max-w-[45%] shrink-0 truncate rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium"><span class="sr-only">Answered by </span>{{ status.tier.name }}</span>
              </template>
            </div>
          </Transition>
        </div>
      </section>

      <div class="mcsc-tiers relative z-[1] grid min-w-0 gap-[22px]">
        <section v-for="(t, i) in tiers" :key="t.id" ref="tierEls" class="mcsc-card min-w-0 rounded-[12px] px-1.5 pb-1.5" :data-tone="toneOf(t)" :aria-labelledby="`${uid}-${i}`">
          <header class="mcsc-head flex items-start gap-2.5 ps-1.5 pe-1.5 pt-3">
            <span class="mcsc-mark mt-0.5 grid size-7 shrink-0 place-items-center rounded-[8px]" aria-hidden="true">
              <slot name="logo" :tier="t">
                <UIcon v-if="t.logo" :name="t.logo" class="size-4" />
                <PixelMark v-else class="mcsc-ink" :cells="cellsOf(t)" :size="16" :twinkle="reading === i && lit >= i" />
              </slot>
            </span>
            <div class="mcsc-meta flex min-w-0 flex-1 gap-2.5">
              <span class="min-w-0 flex-1">
                <b :id="`${uid}-${i}`" class="mcsc-title block truncate text-[13px] leading-4 font-medium rtl:text-right" dir="auto" :title="t.name">{{ t.name }}</b>
                <span class="mcsc-muted block min-h-4 truncate rtl:text-right text-xs leading-4" dir="auto">{{ t.subtitle }}</span>
              </span>
              <span class="mcsc-pills flex shrink-0 gap-1 self-center">
                <span v-if="t.latencyMs !== undefined" class="mcsc-pill inline-flex h-5 items-center gap-1 rounded-[6px] px-1.5 text-[11px] leading-5 whitespace-nowrap tabular-nums"><UIcon name="i-hugeicons-clock-01" class="mcsc-muted size-3 shrink-0" /><span class="sr-only">Takes </span><bdi dir="ltr">{{ formatTime(t.latencyMs) }}</bdi></span>
                <span v-if="t.costPer1k !== undefined" class="mcsc-pill inline-flex h-5 items-center gap-1 rounded-[6px] px-1.5 text-[11px] leading-5 whitespace-nowrap tabular-nums"><UIcon name="i-hugeicons-dollar-circle" class="mcsc-muted size-3 shrink-0" /><span class="sr-only">Costs {{ costSaid(t) }}</span><bdi dir="ltr" aria-hidden="true">{{ costOf(t) }}</bdi></span>
              </span>
            </div>
            <span class="mcsc-strong mcsc-share mt-[7px] flex w-11 shrink-0 justify-end text-[15px] leading-[18px] font-medium">
              <RollingText :text="`${share(i)}%`" />
              <span class="sr-only">{{ share(i) }}% of requests, {{ sum.counts[i] }} in all</span>
            </span>
          </header>
          <div class="mcsc-box mcsc-strip relative mt-2.5 overflow-hidden rounded-[8px]" :style="{ height: `${STRIP_H}px` }" aria-hidden="true">
            <template v-if="reading !== null && lit >= i">
              <span :key="run" class="mcsc-tint absolute inset-0" />
              <svg :key="`${run}l`" class="absolute inset-0 z-[1]" :width="stripW" :height="STRIP_H" fill="none">
                <path :d="half(1)" class="mcsc-round" pathLength="100" />
                <path :d="half(-1)" class="mcsc-round" pathLength="100" />
              </svg>
            </template>
            <div class="mcsc-squares relative flex flex-wrap content-start" :style="{ '--s': `${size}px`, 'gap': `${SPACE}px` }">
              <i v-for="s in squares[i]" :key="s.id" :style="{ '--o': s.o }" />
            </div>
          </div>
        </section>

        <dl class="mcsc-stats m-0 -mt-1 grid grid-cols-3 gap-1.5">
          <div class="mcsc-raised mcsc-stat min-w-0 rounded-[8px] px-3 py-2">
            <dt class="mcsc-muted truncate text-[11px] leading-4">
              Cost per 1k
            </dt>
            <dd class="mcsc-strong m-0 mt-0.5 flex items-baseline overflow-hidden text-[15px] leading-[22px] font-medium whitespace-nowrap">
              <RollingText :text="stats.cost" /><span v-if="stats.costVs" class="mcsc-muted ms-1 text-xs font-normal" aria-hidden="true">vs {{ stats.costVs }}</span>
              <span class="sr-only">{{ stats.cost }}<template v-if="stats.costVs">, against {{ stats.costVs }} with {{ stats.name }} alone</template></span>
            </dd>
          </div>
          <div class="mcsc-raised mcsc-stat min-w-0 rounded-[8px] px-3 py-2">
            <dt class="mcsc-muted truncate text-[11px] leading-4">
              Median time
            </dt>
            <dd class="mcsc-strong m-0 mt-0.5 flex items-baseline overflow-hidden text-[15px] leading-[22px] font-medium whitespace-nowrap tabular-nums">
              <bdi dir="ltr">{{ stats.time }}</bdi><span v-if="stats.timeVs" class="mcsc-muted ms-1 text-xs font-normal"><span aria-hidden="true">vs </span><span class="sr-only">, against </span><bdi dir="ltr">{{ stats.timeVs }}</bdi></span>
            </dd>
          </div>
          <div class="mcsc-raised mcsc-stat min-w-0 rounded-[8px] px-3 py-2">
            <dt class="mcsc-muted truncate text-[11px] leading-4">
              Saved
            </dt>
            <dd class="mcsc-strong m-0 mt-0.5 flex text-[15px] leading-[22px] font-medium" :class="{ 'mcsc-good': stats.good }">
              <RollingText :text="stats.saved" />
              <span class="sr-only">{{ stats.saved }} saved, {{ stats.alone }}% without a person</span>
            </dd>
          </div>
        </dl>
      </div>
    </div>
  </div>
</template>

<style>
.mcsc {
  --mcsc-card: #fff;
  --mcsc-strong: rgb(0 0 0 / 0.88);
  --mcsc-text: rgb(0 0 0 / 0.61);
  --mcsc-muted: rgb(0 0 0 / 0.45);
  --mcsc-wash: rgb(0 0 0 / 0.05);
  --mcsc-box: rgb(0 0 0 / 0.03);
  --mcsc-box-ring: rgb(0 0 0 / 0.08);
  --mcsc-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --mcsc-inset: inset 0 0 0 1px rgb(0 0 0 / 0.035), 0 1px 1px rgb(0 0 0 / 0.035);
  --mcsc-good: #17803f;
  --mcsc-blue: #0190fe;
  --mcsc-purple: #a651f0;
  --mcsc-pink: #ec3f75;
  --mcsc-teal: #0d9f94;
  --mcsc-orange: #e8730c;
  --mcsc-green: #12a150;
  container-type: inline-size;
  color: var(--mcsc-text);
}
.dark .mcsc {
  --mcsc-card: #1c1c1e;
  --mcsc-strong: rgb(255 255 255 / 0.9);
  --mcsc-text: rgb(255 255 255 / 0.62);
  --mcsc-muted: rgb(255 255 255 / 0.46);
  --mcsc-wash: rgb(255 255 255 / 0.07);
  --mcsc-box: rgb(255 255 255 / 0.04);
  --mcsc-box-ring: rgb(255 255 255 / 0.14);
  --mcsc-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --mcsc-inset: inset 0 0 0 1px rgb(255 255 255 / 0.07), 0 1px 1px rgb(0 0 0 / 0.3);
  --mcsc-good: #6ee7a0;
  --mcsc-blue: #4fb0fe;
  --mcsc-purple: #c08cff;
  --mcsc-pink: #ff6b98;
  --mcsc-teal: #45d0c4;
  --mcsc-orange: #ffa04d;
  --mcsc-green: #4ade80;
}
.mcsc [data-tone="blue"] { --mcsc-t: var(--mcsc-blue); }
.mcsc [data-tone="purple"] { --mcsc-t: var(--mcsc-purple); }
.mcsc [data-tone="pink"] { --mcsc-t: var(--mcsc-pink); }
.mcsc [data-tone="teal"] { --mcsc-t: var(--mcsc-teal); }
.mcsc [data-tone="orange"] { --mcsc-t: var(--mcsc-orange); }
.mcsc [data-tone="green"] { --mcsc-t: var(--mcsc-green); }

.mcsc-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
.mcsc-title { color: var(--ui-text-highlighted); }
.mcsc-strong { color: var(--mcsc-strong); }
.mcsc-muted { color: var(--mcsc-muted); }
.mcsc-good { color: var(--mcsc-good); }
.mcsc-ink { color: var(--mcsc-t); }
.mcsc-card { background: var(--mcsc-card); box-shadow: var(--mcsc-ring); }
.mcsc-box { background: var(--mcsc-box); box-shadow: inset 0 0 0 0.5px var(--mcsc-box-ring); }
.mcsc-raised { background: var(--mcsc-card); box-shadow: var(--mcsc-inset); }
.mcsc-pill { background: var(--mcsc-wash); --icon-stroke: 1.8; }
.mcsc-mark, .mcsc-by { background: color-mix(in srgb, var(--mcsc-t) 11%, transparent); }
.mcsc-by { color: var(--mcsc-t); }

.mcsc-wire { stroke: color-mix(in srgb, var(--mcsc-t) 28%, transparent); stroke-width: 1.25; }
.mcsc-wire[data-dashed] { stroke-dasharray: 4 4; stroke-dashoffset: -3; }
.mcsc-port { fill: var(--mcsc-card); stroke: color-mix(in srgb, var(--mcsc-t) 42%, var(--mcsc-card)); stroke-width: 1.5; transition: stroke 260ms; }
.mcsc-port[data-on] { stroke: var(--mcsc-t); }
.mcsc-spark { stroke: var(--mcsc-t); stroke-width: 2; stroke-linecap: round; stroke-dasharray: 36 200; stroke-dashoffset: 36; filter: drop-shadow(0 0 3px var(--mcsc-t)); animation: mcsc-run 560ms cubic-bezier(0.45, 0, 0.4, 1) forwards; }
.mcsc-spark[data-short] { stroke-dasharray: 100 200; stroke-dashoffset: 100; animation-name: mcsc-hop; animation-duration: 420ms; }
@keyframes mcsc-run { to { stroke-dashoffset: -101; } }
@keyframes mcsc-hop { 45% { stroke-dashoffset: 0; } to { stroke-dashoffset: -101; } }

.mcsc-round { stroke: var(--mcsc-t); stroke-width: 1.25; stroke-dasharray: 22 200; stroke-dashoffset: 22; filter: drop-shadow(0 0 2px var(--mcsc-t)); animation: mcsc-round 900ms cubic-bezier(0.4, 0, 0.35, 1) forwards; }
@keyframes mcsc-round { from { stroke-dashoffset: 22; } to { stroke-dashoffset: -101; } }
.mcsc-tint { background: radial-gradient(closest-side, color-mix(in srgb, var(--mcsc-t) 22%, transparent), transparent); animation: mcsc-tint 1300ms ease-out both; }
@keyframes mcsc-tint {
  0% { opacity: 0; transform: translateY(-50%) scale(0.2, 0.8); }
  35% { opacity: 1; }
  65% { opacity: 1; transform: translateY(20%) scale(1.5, 2.6); }
  100% { opacity: 0; transform: translateY(40%) scale(1.7, 2.6); }
}

.mcsc-squares { padding: 8px 10px; }
.mcsc-squares i { width: var(--s); height: var(--s); background: var(--mcsc-t); opacity: var(--o); transition: opacity 300ms, width 300ms, height 300ms; animation: mcsc-land 520ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes mcsc-land { from { opacity: 0; transform: translateX(28px); } }

.mcsc-swap-enter-active { transition: opacity 260ms ease-out var(--d, 0ms), filter 260ms ease-out var(--d, 0ms), translate 260ms ease-out var(--d, 0ms); }
.mcsc-swap-leave-active { transition: opacity 160ms ease-in, filter 160ms ease-in, translate 160ms ease-in; }
.mcsc-swap-enter-from { opacity: 0; filter: blur(5px); translate: 0 4px; }
.mcsc-swap-leave-to { opacity: 0; filter: blur(5px); translate: 0 -4px; }

@container (min-width: 640px) {
  .mcsc-grid { grid-template-columns: minmax(0, 0.621fr) minmax(0, 1fr); column-gap: 48px; }
  .mcsc-input { margin-bottom: 75px; }
}
@container (max-width: 519px) {
  .mcsc-meta { flex-direction: column; gap: 4px; }
  .mcsc-pills { align-self: flex-start; }
}
@container (max-width: 419px) {
  .mcsc-stats { grid-template-columns: minmax(0, 1fr); }
  .mcsc-stat { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .mcsc-stat dd { margin: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .mcsc * { transition: none !important; animation: none !important; }
}
</style>
