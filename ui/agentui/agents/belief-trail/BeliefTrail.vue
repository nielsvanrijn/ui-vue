<script lang="ts">
export interface BeliefSource {
  id: string
  title: string
  /** Where it lives – "Notion"; shows on hover */
  domain?: string
  /** Iconify name for the source's logo */
  icon?: string
  /** CSS color for the icon */
  color?: string
  /** Makes the chip a link */
  href?: string
  /** 0–100: how sure the agent is afterwards that the answer is yes – leave out while it reads */
  belief?: number
  /** Why it moved; shows on hover */
  note?: string
}

export interface BeliefAgent { id: string, name: string, color?: string }

const ROW = 36
const PAD = 9
const MAX_PENDING = 40
// Skeleton widths per slot, so the rows to come don't look like a barcode
const SKELETON = [60.4, 46.7, 68.2, 42.9, 54.5, 64.3]
// A short comet that runs along a freshly drawn segment
const SPARK = Array.from({ length: 10 }, (_, i) => ({ opacity: 1 - i / 10, from: 0.035 * (i + 1) }))

const clamp = (n: number) => Math.min(100, Math.max(0, n))
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

function fmtShift(d: number) {
  const r = Math.round(d)
  return r > 0 ? `+${r}` : r < 0 ? `−${Math.abs(r)}` : '0'
}

function curve(x0: number, y0: number, x1: number, y1: number) {
  const a = y0 + 6
  const e = Math.min(y0 + 20, y1)
  return `M${x0} ${y0}V${a}C${x0} ${a + 7.7} ${x1} ${e - 7} ${x1} ${e}V${y1}`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import BeliefTrailMark from './BeliefTrailMark.vue'

export interface BeliefTrailProps {
  /** In reading order – the last one without a belief is the one being read */
  sources: BeliefSource[]
  /** How many sources the agent plans to read – the rest wait as loading rows */
  expected?: number
  /** Where the trail starts, 0–100 */
  prior?: number
  labels?: { no: string, yes: string }
  agent?: BeliefAgent
  /** What the agent answers, next to the title */
  question?: string
  title?: string
}

const props = withDefaults(defineProps<BeliefTrailProps>(), {
  prior: 50,
  labels: () => ({ no: 'No', yes: 'Yes' }),
  agent: () => ({ id: 'researcher', name: 'Researcher' }),
  title: 'Belief trail',
})
defineSlots<{ icon?: (p: { source: BeliefSource }) => unknown }>()

const uid = useId()

interface Row { source: BeliefSource, belief: number, before: number, shift: number }

// Dedupe, fill gaps with the belief before, and split off the source being read
const model = computed(() => {
  const seen = new Set<string>()
  const list = props.sources.filter(s => s && !seen.has(s.id) && seen.add(s.id))
  const rows: Row[] = []
  let reading: BeliefSource | null = null
  let last = clamp(isNum(props.prior) ? props.prior : 50)
  list.forEach((s, i) => {
    if (!isNum(s.belief) && i === list.length - 1) {
      reading = s
      return
    }
    const b = isNum(s.belief) ? clamp(s.belief) : last
    rows.push({ source: s, belief: b, before: last, shift: b - last })
    last = b
  })
  const total = list.length
  const pending = props.expected ? Math.min(MAX_PENDING, Math.max(0, props.expected - total)) : 0
  const done = !reading && rows.length > 0 && (props.expected ? total >= props.expected : true)
  return { rows, reading: reading as BeliefSource | null, total, pending, done, final: last }
})

const verdict = computed(() => {
  const b = model.value.final
  const yes = b >= 50
  return { yes, label: yes ? props.labels.yes : props.labels.no, pct: Math.round(yes ? b : 100 - b) }
})

const status = computed(() => {
  const m = model.value
  if (m.done) return `${verdict.value.label} · ${verdict.value.pct}%`
  if (!m.total) return 'Waiting for sources'
  // Between reads the count already points at the next source
  const n = m.reading ? m.total : m.rows.length + 1
  return props.expected ? `Reading ${Math.min(n, props.expected)}/${props.expected}` : `Reading ${n}`
})
const progress = computed(() => (props.expected ? Math.min(1, model.value.rows.length / props.expected) : 0))

// Narrow containers get a narrower scale
const root = ref<HTMLElement>()
const narrow = ref(false)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!root.value) return
  ro = new ResizeObserver(([e]) => (narrow.value = (e?.contentRect.width ?? 600) < 480))
  ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())

const W = computed(() => (narrow.value ? 76 : 112))
const x = (b: number) => PAD + (b / 100) * (W.value - PAD * 2)
const cy = (i: number) => ROW / 2 + i * ROW

const showVerdictRow = computed(() => model.value.done || !!props.expected)
const rowCount = computed(() => {
  const m = model.value
  return m.rows.length + (m.reading ? 1 : 0) + m.pending + (showVerdictRow.value ? 1 : 0)
})
const height = computed(() => Math.max(rowCount.value, 1) * ROW)

const segments = computed(() => model.value.rows.map((r, i) => ({
  id: r.source.id,
  d: curve(x(r.before), i === 0 ? 0 : cy(i - 1), x(r.belief), cy(i)),
  dir: r.shift > 0.5 ? 'yes' : r.shift < -0.5 ? 'no' : 'flat',
  cx: x(r.belief),
  cy: cy(i),
})))

const lastPoint = computed(() => {
  const n = model.value.rows.length
  return { x: x(model.value.final), y: n ? cy(n - 1) : 0 }
})

// Only what turns up after mount animates
const mounted = ref(false)
const initial = new Set<string>()
// A source that was shown as being read turns into its read row in place
const wasReading = new Set<string>()
onMounted(() => {
  for (const r of model.value.rows) initial.add(`s:${r.source.id}`)
  if (model.value.reading) initial.add(`r:${model.value.reading.id}`)
  if (model.value.done) initial.add('verdict')
  mounted.value = true
})
watch(() => props.sources, () => {
  const ids = new Set(props.sources.map(s => s?.id))
  const live = new Set([...model.value.rows.map(r => `s:${r.source.id}`), model.value.reading ? `r:${model.value.reading.id}` : '', model.value.done ? 'verdict' : ''])
  for (const k of [...initial]) if (!live.has(k)) initial.delete(k)
  for (const id of [...wasReading]) if (!ids.has(id)) wasReading.delete(id)
})
watch(() => model.value.reading?.id, id => id && wasReading.add(id), { immediate: true })
const anim = (key: string) => mounted.value && !initial.has(key)

function dirWord(shift: number) {
  if (Math.abs(shift) < 0.5) return 'did not move it'
  return `moved it ${fmtShift(shift)} toward ${shift > 0 ? props.labels.yes.toLowerCase() : props.labels.no.toLowerCase()}`
}
const agentStyle = computed(() => (props.agent.color ? { '--btr-agent': props.agent.color, '--btr-mark': props.agent.color } : undefined))
</script>

<template>
  <section
    ref="root"
    class="btr @container w-full min-w-0 rounded-xl text-[13px] leading-6"
    :style="agentStyle"
    :data-narrow="narrow || undefined"
    :aria-labelledby="`${uid}-t`"
  >
    <header class="flex min-w-0 items-center gap-2 px-4 pt-3">
      <h3 :id="`${uid}-t`" class="m-0 shrink-0 text-[13px] leading-6 font-medium text-highlighted">
        {{ title }}
      </h3>
      <span v-if="question" class="btr-q btr-dim min-w-0 flex-1 truncate">{{ question }}</span>
      <span class="ms-auto flex shrink-0 items-center" role="status" aria-live="polite">
        <span v-if="model.done" :key="status" class="btr-badge" :data-dir="verdict.yes ? 'yes' : 'no'" :data-anim="anim('verdict') || undefined">{{ status }}</span>
        <span v-else class="btr-dim inline-flex items-center gap-1.5 text-[12px] leading-5 tabular-nums">
          <svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="currentColor" aria-hidden="true">
            <circle cx="6" cy="6" r="5.25" stroke-width="1.25" />
            <circle class="btr-pie" cx="6" cy="6" r="1.75" stroke-width="3.5" pathLength="100" :stroke-dasharray="`${progress * 100} 100`" transform="rotate(-90 6 6)" />
          </svg>
          {{ status }}
        </span>
      </span>
    </header>

    <div class="px-4 py-3">
      <div class="btr-dim mb-0.5 flex justify-between px-0.5 text-[11px] leading-[18px]" :style="{ width: `${W}px` }" aria-hidden="true">
        <span>{{ labels.no }}</span>
        <span>{{ labels.yes }}</span>
      </div>

      <div class="relative" :style="{ height: `${height}px` }">
        <svg class="btr-svg absolute inset-y-0 start-0 overflow-visible" :width="W" :height="height" aria-hidden="true">
          <defs v-if="model.reading">
            <clipPath :id="`${uid}-lead`">
              <rect class="btr-reveal" :data-anim="anim(`r:${model.reading.id}`) || undefined" x="-8" :y="lastPoint.y" :width="W + 16" :height="cy(model.rows.length) - lastPoint.y" />
            </clipPath>
          </defs>

          <line class="btr-axis" :x1="x(prior)" :x2="x(prior)" y1="0" :y2="Math.max(cy(rowCount - 1), 0)" />

          <!-- Rungs -->
          <line
            v-for="s in segments"
            :key="`rung-${s.id}`"
            class="btr-rung"
            :data-anim="(anim(`s:${s.id}`) && !wasReading.has(s.id)) || undefined"
            x1="0"
            :x2="W"
            :y1="s.cy"
            :y2="s.cy"
            :style="{ transformOrigin: `${s.cx}px ${s.cy}px` }"
          />
          <line v-if="model.reading" :key="`rung-${model.reading.id}`" class="btr-rung" :data-anim="anim(`r:${model.reading.id}`) || undefined" x1="0" :x2="W" :y1="cy(model.rows.length)" :y2="cy(model.rows.length)" :style="{ transformOrigin: `${lastPoint.x}px ${cy(model.rows.length)}px` }" />
          <line v-if="model.done" key="rung-verdict" class="btr-rung" :data-anim="anim('verdict') || undefined" x1="0" :x2="W" :y1="cy(model.rows.length)" :y2="cy(model.rows.length)" :style="{ transformOrigin: `${lastPoint.x}px ${cy(model.rows.length)}px` }" />

          <!-- Trail -->
          <g v-for="s in segments" :key="`seg-${s.id}`" :data-dir="s.dir" :data-anim="anim(`s:${s.id}`) || undefined" class="btr-seg">
            <path class="btr-line" :d="s.d" pathLength="1" />
            <g v-if="anim(`s:${s.id}`)" class="btr-spark">
              <path v-for="(k, i) in SPARK" :key="i" :d="s.d" pathLength="1" :style="{ strokeOpacity: k.opacity, '--btr-from': k.from, '--btr-to': k.from - 1.35 }" />
            </g>
            <g class="btr-pt"><circle class="btr-dot" :cx="s.cx" :cy="s.cy" r="3" /></g>
          </g>

          <!-- Lead down to the source being read -->
          <g v-if="model.reading" :key="`lead-${model.reading.id}`" class="btr-lead" :data-anim="anim(`r:${model.reading.id}`) || undefined">
            <line :x1="lastPoint.x" :x2="lastPoint.x" :y1="lastPoint.y" :y2="cy(model.rows.length)" :clip-path="`url(#${uid}-lead)`" />
            <g class="btr-pt">
              <circle class="btr-pulse" :cx="lastPoint.x" :cy="cy(model.rows.length)" r="3" />
              <circle class="btr-dot" :cx="lastPoint.x" :cy="cy(model.rows.length)" r="3" />
            </g>
          </g>

          <!-- Down to the verdict -->
          <g v-if="model.done" class="btr-seg btr-final" :data-dir="verdict.yes ? 'yes' : 'no'" :data-anim="anim('verdict') || undefined">
            <path class="btr-line" :d="`M${lastPoint.x} ${lastPoint.y}V${cy(model.rows.length)}`" pathLength="1" />
            <g class="btr-pt"><circle class="btr-dot" :cx="lastPoint.x" :cy="cy(model.rows.length)" r="3" /></g>
          </g>
        </svg>

        <ul class="m-0 list-none p-0" :style="{ paddingInlineStart: `${W + 14}px` }" :aria-label="`Sources ${agent.name} read`">
          <li v-for="r in model.rows" :key="`src-${r.source.id}`" class="btr-row" :data-anim="(anim(`s:${r.source.id}`) && !wasReading.has(r.source.id)) || undefined">
            <span class="flex min-w-0 items-center gap-1.5">
              <BeliefTrailMark :id="agent.id" color="var(--btr-mark)" :size="12" class="p-0.5" />
              <span class="shrink-0" aria-hidden="true">read</span>
              <component
                :is="r.source.href ? 'a' : 'span'"
                class="btr-chip group"
                :href="r.source.href"
                :target="r.source.href ? '_blank' : undefined"
                :rel="r.source.href ? 'noopener noreferrer' : undefined"
                :tabindex="r.source.href || r.source.domain || r.source.note ? 0 : undefined"
              >
                <slot name="icon" :source="r.source">
                  <UIcon v-if="r.source.icon" :name="r.source.icon" class="size-3.5 shrink-0" :style="r.source.color ? { color: r.source.color } : undefined" aria-hidden="true" />
                </slot>
                <span class="truncate">{{ r.source.title }}</span>
                <span class="sr-only">, {{ labels.yes }} {{ Math.round(r.belief) }}% after it, {{ dirWord(r.shift) }}{{ r.source.note ? `: ${r.source.note}` : '' }}</span>
                <span v-if="r.source.domain || r.source.note" class="btr-tip" aria-hidden="true">
                  <span v-if="r.source.domain" class="block font-medium text-highlighted">{{ r.source.domain }}</span>
                  <span v-if="r.source.note" class="block text-muted">{{ r.source.note }}</span>
                </span>
              </component>
            </span>
            <span class="btr-shift" :data-dir="r.shift > 0.5 ? 'yes' : r.shift < -0.5 ? 'no' : 'flat'" aria-hidden="true">{{ fmtShift(r.shift) }}</span>
          </li>

          <li v-if="model.reading" :key="`src-${model.reading.id}`" class="btr-row btr-reading" :data-anim="anim(`r:${model.reading.id}`) || undefined">
            <span class="flex min-w-0 items-center gap-1.5">
              <BeliefTrailMark :id="agent.id" color="var(--btr-mark)" :size="12" working class="p-0.5" />
              <span class="shrink-0" aria-hidden="true">is reading</span>
              <component
                :is="model.reading.href ? 'a' : 'span'"
                class="btr-chip"
                :href="model.reading.href"
                :target="model.reading.href ? '_blank' : undefined"
                :rel="model.reading.href ? 'noopener noreferrer' : undefined"
              >
                <slot name="icon" :source="model.reading">
                  <UIcon v-if="model.reading.icon" :name="model.reading.icon" class="size-3.5 shrink-0" :style="model.reading.color ? { color: model.reading.color } : undefined" aria-hidden="true" />
                </slot>
                <span class="truncate">{{ model.reading.title }}</span>
                <span class="sr-only">, {{ agent.name }} is reading it</span>
              </component>
            </span>
          </li>

          <li v-for="k in model.pending" :key="`p-${k}`" class="btr-row" aria-hidden="true">
            <span class="btr-skel" :style="{ width: `${SKELETON[(model.rows.length + (model.reading ? 1 : 0) + k - 1) % SKELETON.length]}%` }" />
          </li>

          <li v-if="model.done" key="verdict" class="btr-row" :data-anim="anim('verdict') || undefined">
            <span class="flex min-w-0 items-center gap-1.5">
              <BeliefTrailMark :id="agent.id" color="var(--btr-mark)" :size="12" class="p-0.5" />
              <span class="shrink-0" aria-hidden="true">concluded</span>
              <span class="btr-badge" :data-dir="verdict.yes ? 'yes' : 'no'">
                <span class="sr-only">{{ agent.name }} concluded: </span>{{ verdict.label }} · {{ verdict.pct }}%
              </span>
            </span>
          </li>
          <li v-else-if="expected" key="verdict-wait" class="btr-row" aria-hidden="true">
            <span class="btr-skel" data-last style="width: 33.1%" />
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style>
.btr {
  --btr-ink: var(--ui-text-highlighted);
  --btr-card: var(--ui-bg);
  --btr-yes: var(--ui-btr-yes, #1f7fe8);
  --btr-no: var(--ui-btr-no, #ee3e9e);
  --btr-flat: var(--ui-btr-flat, color-mix(in srgb, var(--btr-ink) 45%, transparent));
  --btr-agent: #0070d6;
  --btr-mark: rgb(0 96 226 / 0.78);
  --btr-text: color-mix(in srgb, var(--btr-ink) 61%, transparent);
  --btr-chip: color-mix(in srgb, var(--btr-ink) 5%, transparent);
  --btr-chip-text: color-mix(in srgb, var(--btr-ink) 88%, transparent);
  --btr-axis: color-mix(in srgb, var(--btr-ink) 8%, transparent);
  --btr-rung-c: color-mix(in srgb, var(--btr-ink) 12%, transparent);
  --btr-shine: rgb(255 255 255 / 0.9);
  --btr-line-mix: 55%;
  background: var(--btr-card);
  color: var(--btr-text);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .btr,
[data-theme='dark'] .btr {
  --btr-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --btr-yes: var(--ui-btr-yes, #4d8dff);
  --btr-no: var(--ui-btr-no, #f45fab);
  --btr-agent: #4d8dff;
  --btr-mark: color-mix(in srgb, var(--btr-agent) 85%, transparent);
  --btr-text: color-mix(in srgb, var(--btr-ink) 62%, transparent);
  --btr-chip: color-mix(in srgb, var(--btr-ink) 7%, transparent);
  --btr-chip-text: color-mix(in srgb, var(--btr-ink) 90%, transparent);
  --btr-axis: color-mix(in srgb, var(--btr-ink) 12%, transparent);
  --btr-rung-c: color-mix(in srgb, var(--btr-ink) 13%, transparent);
  --btr-shine: rgb(255 255 255 / 0.08);
  --btr-line-mix: 62%;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.btr [data-dir='yes'] { --btr-c: var(--btr-yes); }
.btr [data-dir='no'] { --btr-c: var(--btr-no); }
.btr [data-dir='flat'] { --btr-c: var(--btr-flat); }
.btr-dim { color: color-mix(in srgb, var(--btr-ink) 45%, transparent); }

.btr-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  height: 36px;
  min-width: 0;
  margin-inline-start: -6px;
  padding: 0 6px;
  border-radius: 8px;
  white-space: nowrap;
}
.btr-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 22px;
  padding: 0 7px 0 5px;
  border-radius: 6px;
  background: var(--btr-chip);
  color: var(--btr-chip-text);
  font-size: 12.5px;
  outline: none;
}
a.btr-chip:hover { background: color-mix(in srgb, var(--btr-ink) 11%, transparent); }
.btr-chip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.btr-tip {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 10;
  width: max-content;
  max-width: 260px;
  padding: 0.375rem 0.5rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.08), 0 0 0 1px var(--ui-border);
  font-size: 12px;
  line-height: 1.35;
  white-space: normal;
  opacity: 0;
  transform: translateY(2px);
  pointer-events: none;
  transition: opacity 140ms ease, transform 140ms ease;
}
.btr-chip:hover .btr-tip,
.btr-chip:focus-visible .btr-tip { opacity: 1; transform: none; }
.btr-shift { flex: none; min-width: 2.4em; color: var(--btr-c); font-size: 12px; text-align: end; font-variant-numeric: tabular-nums; }
.btr-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--btr-c) 12%, transparent);
  color: color-mix(in srgb, var(--btr-c) 80%, var(--btr-ink));
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.btr-skel {
  position: relative;
  display: block;
  height: 7px;
  overflow: hidden;
  border-radius: 4px;
  background: color-mix(in srgb, var(--btr-ink) 6%, transparent);
}
.btr-skel::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, var(--btr-shine), transparent);
  transform: translateX(-100%);
  animation: btr-bar 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}
.btr-skel[data-last]::after { animation: none; }
.btr-reading {
  -webkit-mask: linear-gradient(90deg, #000 0, #000 40%, rgb(0 0 0 / 0.3) 50%, #000 60%, #000 100%) 100% 0 / 250% 100%;
  mask: linear-gradient(90deg, #000 0, #000 40%, rgb(0 0 0 / 0.3) 50%, #000 60%, #000 100%) 100% 0 / 250% 100%;
  animation: btr-sweep 0.7s cubic-bezier(0.4, 0, 0.6, 1) 40ms infinite;
}
.btr-pie { transition: stroke-dasharray 0.4s ease; }

.btr-svg line { stroke-width: 1; }
.btr-axis { stroke: var(--btr-axis); }
.btr-rung { stroke: var(--btr-rung-c); stroke-dasharray: 2 3; transform-box: view-box; }
.btr-line {
  fill: none;
  stroke: color-mix(in srgb, var(--btr-c) var(--btr-line-mix), var(--btr-card));
  stroke-width: 1.5;
  stroke-linecap: round;
}
.btr-dot { fill: var(--btr-c); stroke: var(--btr-card); stroke-width: 1.5; }
.btr-pt { transform-box: fill-box; transform-origin: center; }
.btr-spark { filter: blur(0.4px) drop-shadow(0 0 2.5px var(--btr-c)); }
.btr-spark path {
  fill: none;
  stroke: var(--btr-c);
  stroke-width: 1.5;
  stroke-dasharray: 0.035 3;
  stroke-dashoffset: -2;
  animation: btr-spark 567ms cubic-bezier(0.45, 0, 0.25, 1) both;
}
.btr-lead { --btr-c: var(--btr-agent); }
.btr-svg .btr-lead line { stroke: var(--btr-agent); stroke-width: 1.5; stroke-opacity: 0.6; stroke-dasharray: 1.5 3.5; animation: btr-flow 0.9s linear infinite; }
.btr-pulse { fill: var(--btr-agent); opacity: 0; transform-box: fill-box; transform-origin: center; animation: btr-pulse 1.4s ease-out infinite; }

/* Entrances – only for what is new */
.btr-row[data-anim],
.btr-badge[data-anim] { animation: btr-in 240ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.btr-badge[data-anim] { animation-duration: 220ms; }
.btr-reading[data-anim] { animation: btr-in 240ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards, btr-sweep 0.7s cubic-bezier(0.4, 0, 0.6, 1) 40ms infinite; }
.btr-rung[data-anim] { animation: btr-rung 300ms cubic-bezier(0.32, 0.72, 0.24, 1) 220ms backwards; }
.btr-seg[data-anim] .btr-line { stroke-dasharray: 1 2; animation: btr-draw 420ms cubic-bezier(0.45, 0, 0.25, 1) both; }
.btr-seg[data-anim] .btr-pt { animation: btr-pop 140ms cubic-bezier(0.32, 0.72, 0.24, 1) 336ms backwards; }
.btr-final[data-anim] .btr-line { animation: btr-draw 260ms ease-out both; }
.btr-final[data-anim] .btr-pt { animation-delay: 220ms; }
.btr-lead[data-anim] .btr-pt { animation: btr-pop 140ms cubic-bezier(0.32, 0.72, 0.24, 1) 220ms backwards; }
.btr-reveal[data-anim] { animation: btr-reveal 280ms cubic-bezier(0.45, 0, 0.25, 1) backwards; }

@keyframes btr-in { from { opacity: 0; filter: blur(4px); transform: translateY(4px); } }
@keyframes btr-rung { from { opacity: 0; transform: scaleX(0); } }
@keyframes btr-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes btr-spark { from { stroke-dashoffset: calc(var(--btr-from) * 1px); } to { stroke-dashoffset: calc(var(--btr-to) * 1px); } }
@keyframes btr-pop { from { opacity: 0; transform: scale(0.3); } }
@keyframes btr-reveal { from { height: 0; } }
@keyframes btr-flow { to { stroke-dashoffset: -10; } }
@keyframes btr-pulse { 0% { opacity: 0.35; transform: scale(1); } 100% { opacity: 0; transform: scale(2.6); } }
@keyframes btr-bar { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes btr-sweep { from { -webkit-mask-position: 100% 0; mask-position: 100% 0; } to { -webkit-mask-position: 0 0; mask-position: 0 0; } }

@container (max-width: 480px) {
  .btr-q, .btr-shift { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .btr *, .btr *::after { animation: none !important; transition: none !important; }
  .btr-spark { display: none; }
}
</style>
