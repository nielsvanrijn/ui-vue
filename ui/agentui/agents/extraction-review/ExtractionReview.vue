<script lang="ts">
// Field timing in ms: the wait before reading starts, how long the first field is read, then one field per step
const START_MS = 650
const READ_MS = 670
const STEP_MS = 660
// Container widths where the card moves under the map, and where the map stacks
const WIDE = 1060
const NARROW = 640

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mx = (x1 + x2) / 2
  return `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, useSlots, watch } from 'vue'
import ExtractionCard from './ExtractionCard.vue'
import ExtractionMap from './ExtractionMap.vue'
import FailureCases from './FailureCases.vue'
import SourceLogo from './SourceLogo.vue'
import {
  DEFAULT_REASONS, FIELD_COLORS, LOGO_SLOT, display, kindOf,
  type FailureCase, type FailureReason, type ReviewDoc, type ReviewField, type ReviewModel,
} from './extraction'

export interface ExtractionReviewProps {
  docs: ReviewDoc[]
  /** The agent that reads them – its pixel mark comes from id */
  model: ReviewModel
  /** Failure cases saved before */
  cases?: FailureCase[]
  /** What can go wrong */
  reasons?: FailureReason[]
  /** The document open at first */
  initialDoc?: string
  /** The field open at first – by default the selection follows the fields as they fill */
  initialField?: string
}

const props = withDefaults(defineProps<ExtractionReviewProps>(), {
  cases: () => [],
  reasons: () => DEFAULT_REASONS,
})
const emit = defineEmits<{ saveCase: [failure: FailureCase, doc: ReviewDoc] }>()
defineSlots<{ logo?: (props: { name: string, size: number }) => unknown }>()
provide(LOGO_SLOT, useSlots().logo)

const root = ref<HTMLElement>()
const docIndex = ref(Math.max(0, props.docs.findIndex(d => d.id === props.initialDoc)))
const doc = computed(() => props.docs[docIndex.value] ?? props.docs[0]!)

// Filling, per document
const filled = reactive<Record<string, number>>({})
const reading = reactive<Record<string, number | null>>({})
const picked = reactive<Record<string, string | null>>({})
if (props.initialField) picked[doc.value.id] = props.initialField
const announce = ref('')

let token = 0
let timer: ReturnType<typeof setTimeout> | undefined
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
function fill(d: ReviewDoc) {
  const run = ++token
  clearTimeout(timer)
  const total = d.fields.length
  if (reduced()) {
    filled[d.id] = total
    reading[d.id] = null
    return
  }
  const step = () => {
    if (run !== token) return
    const at = (filled[d.id] ?? 0) + 1
    filled[d.id] = at
    reading[d.id] = null
    if (at < total) {
      timer = setTimeout(step, STEP_MS)
      return
    }
    const found = d.fields.filter(f => kindOf(f, d.text) === 'input').length
    announce.value = `${d.title}: ${found} of ${total} fields found in the input`
  }
  if ((filled[d.id] ?? 0) >= total) return
  if (filled[d.id]) {
    timer = setTimeout(step, STEP_MS)
    return
  }
  timer = setTimeout(() => {
    if (run !== token) return
    reading[d.id] = 0
    timer = setTimeout(step, READ_MS)
  }, START_MS)
}
onMounted(() => fill(doc.value))
watch(() => doc.value.id, () => {
  pointed.value = null
  fill(doc.value)
})
onBeforeUnmount(() => {
  token++
  clearTimeout(timer)
})

const filledCount = computed(() => filled[doc.value.id] ?? 0)
const readingIndex = computed(() => reading[doc.value.id] ?? null)
const selectedId = computed(() => {
  const own = picked[doc.value.id]
  if (own) return own
  const f = doc.value.fields
  if (readingIndex.value != null) return f[readingIndex.value]?.id ?? null
  return f[Math.min(filledCount.value, f.length) - 1]?.id ?? f[0]?.id ?? null
})
const selectedIndex = computed(() => doc.value.fields.findIndex(f => f.id === selectedId.value))
const selected = computed<ReviewField | null>(() => doc.value.fields[selectedIndex.value] ?? null)

function select(field: ReviewField) {
  picked[doc.value.id] = field.id
}

// Marks and checks, per document and field
const flags = reactive<Record<string, { right?: string }>>({})
const confirmed = reactive<Record<string, true>>({})
const docFlags = computed(() => {
  const out: Record<string, { right?: string }> = {}
  for (const f of doc.value.fields) {
    const flag = flags[`${doc.value.id}:${f.id}`]
    if (flag) out[f.id] = flag
  }
  return out
})
const key = (f: ReviewField | null) => `${doc.value.id}:${f?.id}`

const caseList = ref<FailureCase[]>([...props.cases])
watch(() => props.cases, c => (caseList.value = [...c]))
const fresh = ref<string[]>([])

function save(o: { right: string, reason: FailureReason, lesson: string }) {
  const field = selected.value
  if (!field) return
  const lookup = kindOf(field, doc.value.text) === 'lookup'
  const origin = lookup ? field.from! : doc.value.source
  const failure: FailureCase = {
    id: `case-${doc.value.id}-${field.id}-${caseList.value.length}`,
    field: field.label,
    source: (lookup ? field.from!.source : doc.value.source?.name) ?? 'Input',
    wrong: display(field.value),
    right: o.right || undefined,
    reason: o.reason.label,
    lesson: o.lesson,
    logo: origin ? { icon: origin.icon, color: origin.color, solid: origin.solid } : undefined,
    avoided: 0,
  }
  caseList.value = [failure, ...caseList.value]
  fresh.value = [...fresh.value, failure.id]
  flags[key(field)] = { right: o.right || undefined }
  announce.value = `Saved ${field.label} as a failure case`
  emit('saveCase', failure, doc.value)
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-erv-field="${field.id}"]`)?.focus())
}

// Pointing at a field or its words fades the rest
const pointed = ref<string | null>(null)

// Lines: words → fields, and the picked field → its card
interface Line { id: string, d: string, color: string, a: [number, number], b: [number, number], field: string }
const lines = ref<Line[]>([])
const cardLine = ref<Line | null>(null)
function measure() {
  const r = root.value
  if (!r) return
  const box = r.getBoundingClientRect()
  const s = box.width / (r.offsetWidth || 1) || 1
  const rel = (el: Element) => {
    const b = el.getBoundingClientRect()
    return { l: (b.left - box.left) / s, t: (b.top - box.top) / s, r: (b.right - box.left) / s, b: (b.bottom - box.top) / s }
  }
  const width = r.offsetWidth
  const input = r.querySelector('[data-erv-input]')
  const out = r.querySelector('[data-erv-out]')
  const next: Line[] = []
  if (width >= NARROW && input && out) {
    const ib = rel(input)
    // Words on the same line start their wires a little apart
    const taken: number[] = []
    doc.value.fields.forEach((f, i) => {
      if (i >= filledCount.value || kindOf(f, doc.value.text) !== 'input') return
      const mark = r.querySelector(`[data-erv-mark="${CSS.escape(f.id)}"]`)
      const row = r.querySelector(`[data-erv-field="${CSS.escape(f.id)}"]`)
      if (!mark || !row) return
      const mb = rel(mark)
      const rb = rel(row)
      let y1 = (mb.t + mb.b) / 2
      const same = taken.filter(y => Math.abs(y - y1) < 4).length
      taken.push(y1)
      y1 = Math.min(ib.b - 8, Math.max(ib.t + 8, y1 + same * 8))
      const y2 = (rb.t + rb.b) / 2
      next.push({ id: `${doc.value.id}-${f.id}`, field: f.id, color: FIELD_COLORS[i % FIELD_COLORS.length]!, d: curve(ib.r, y1, rb.l, y2), a: [ib.r, y1], b: [rb.l, y2] })
    })
  }
  lines.value = next
  const card = r.querySelector('[data-erv-card]')
  const row = selected.value && r.querySelector(`[data-erv-field="${CSS.escape(selected.value.id)}"]`)
  if (width >= WIDE && out && card && row) {
    const ob = rel(out)
    const cb = rel(card)
    const rb = rel(row)
    const y1 = (rb.t + rb.b) / 2
    const y2 = cb.t + 24
    const i = selectedIndex.value
    cardLine.value = { id: `${doc.value.id}-${selected.value!.id}`, field: selected.value!.id, color: FIELD_COLORS[i % FIELD_COLORS.length]!, d: curve(ob.r, y1, cb.l, y2), a: [ob.r, y1], b: [cb.l, y2] }
  }
  else cardLine.value = null
}

// Measures every frame for a moment after a change, so lines follow the card's morph
let raf = 0
let until = 0
function schedule() {
  until = performance.now() + 520
  if (raf) return
  const loop = () => {
    measure()
    raf = performance.now() < until ? requestAnimationFrame(loop) : 0
  }
  raf = requestAnimationFrame(loop)
}
watch([() => doc.value.id, filledCount, selectedId, docFlags, caseList], () => nextTick(schedule), { deep: true })

// The card glides to its new height
const cardInner = ref<HTMLElement>()
const cardHeight = ref<number>()
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    cardHeight.value = cardInner.value?.offsetHeight
    schedule()
  })
  if (root.value) ro.observe(root.value)
  if (cardInner.value) ro.observe(cardInner.value)
  schedule()
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
})

// Tabs
const tabEls = ref<HTMLButtonElement[]>([])
function openDoc(i: number) {
  docIndex.value = i
  nextTick(() => tabEls.value[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
}
</script>

<template>
  <div ref="root" class="erv @container relative w-full min-w-0">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <ul class="erv-tabs" aria-label="Documents">
      <li v-for="(d, i) in docs" :key="d.id" class="shrink-0">
        <button
          ref="tabEls"
          type="button"
          class="erv-tab"
          :aria-current="i === docIndex ? 'true' : undefined"
          @click="openDoc(i)"
        >
          <span class="erv-tile erv-tile--tab">
            <SourceLogo v-if="d.source" v-bind="d.source" :size="14" />
            <UIcon v-else name="i-lucide-file-text" class="size-3.5" />
          </span>
          {{ d.short ?? d.title }}
        </button>
      </li>
    </ul>

    <div class="mt-3.5 flex items-center gap-12 @max-[1059px]:flex-col @max-[1059px]:items-stretch @max-[1059px]:gap-6">
      <ExtractionMap
        :key="doc.id"
        class="erv-in min-w-0 flex-1 pt-1"
        :doc="doc"
        :model="model"
        :filled="filledCount"
        :reading="readingIndex"
        :selected="selectedId"
        :pointed="pointed"
        :flags="docFlags"
        @select="select"
        @point="pointed = $event"
      />
      <div
        data-erv-card
        class="erv-card mt-1 w-[320px] shrink-0 overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] @max-[1059px]:mt-0 @max-[1059px]:w-full @max-[1059px]:max-w-[420px] @max-[1059px]:self-center"
        :style="cardHeight ? { height: `${cardHeight}px` } : undefined"
      >
        <div ref="cardInner">
          <ExtractionCard
            :doc="doc"
            :field="selected"
            :model="model"
            :reasons="reasons"
            :flagged="!!flags[key(selected)]"
            :confirmed="!!confirmed[key(selected)]"
            @save="save"
            @confirm="confirmed[key(selected)] = true"
          />
        </div>
      </div>
    </div>

    <div class="mt-6 flex justify-center">
      <FailureCases :cases="caseList" :model="model" :fresh="fresh" />
    </div>

    <!-- Wires run under the cards, their ends sit on top -->
    <svg v-for="layer in ['wires', 'ports']" :key="layer" class="erv-svg pointer-events-none absolute inset-0 size-full overflow-visible" :class="layer === 'ports' ? 'z-2' : 'z-0'" aria-hidden="true">
      <g
        v-for="l in lines"
        :key="l.id"
        class="erv-line"
        :class="{ 'erv-line--on': selectedId === l.field && !pointed }"
        :style="{ '--c': l.color, 'opacity': pointed && pointed !== l.field ? 0.2 : 1 }"
      >
        <path v-if="layer === 'wires'" :d="l.d" pathLength="1" fill="none" class="erv-wire erv-draw" />
        <template v-else>
          <circle :cx="l.a[0]" :cy="l.a[1]" r="3.25" class="erv-port" />
          <circle :cx="l.b[0]" :cy="l.b[1]" r="3.25" class="erv-port" />
        </template>
      </g>
      <g v-if="cardLine" :key="cardLine.id" class="erv-line erv-line--card" :style="{ '--c': cardLine.color }">
        <path v-if="layer === 'wires'" :d="cardLine.d" pathLength="1" fill="none" class="erv-wire erv-draw" />
        <template v-else>
          <circle :cx="cardLine.a[0]" :cy="cardLine.a[1]" r="3.25" class="erv-port" />
          <circle :cx="cardLine.b[0]" :cy="cardLine.b[1]" r="3.25" class="erv-port" />
        </template>
      </g>
    </svg>
  </div>
</template>

<style>
/* Neutrals measured from the original; dark values follow the .dark class */
.erv {
  --erv-card: #fff;
  --erv-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --erv-paper: rgb(0 0 0 / 0.03);
  --erv-paper-ring: inset 0 0 0 0.5px rgb(0 0 0 / 0.08);
  --erv-fill: rgb(0 0 0 / 0.05);
  --erv-hi: #000;
  --erv-t1: rgb(0 0 0 / 0.88);
  --erv-t2: rgb(0 0 0 / 0.61);
  --erv-t3: rgb(0 0 0 / 0.45);
  --erv-t4: rgb(0 0 0 / 0.3);
  --erv-pill-ring: inset 0 0 0 1px rgb(0 0 0 / 0.08);
  --erv-dash: rgb(0 0 0 / 0.2);
  --erv-ring-strong: rgb(0 0 0 / 0.33);
  --erv-strike: rgb(229 72 77 / 0.7);
  --erv-blue: rgb(0 112 214);
  --erv-blue-bg: rgb(1 144 254 / 0.1);
  --erv-red: rgb(206 44 49);
  --erv-red-bg: rgb(229 72 77 / 0.1);
  --erv-green: rgb(21 128 61);
  --erv-green-bg: rgb(34 197 94 / 0.1);
  --erv-pixel: rgb(0 96 226 / 0.78);
  --erv-tint: #fff;
  --erv-ink: #000;
  --erv-tint-mix: 12%;
  --erv-ink-mix: 75%;
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--erv-t2);
}
.dark .erv {
  --erv-card: #1c1c1e;
  --erv-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --erv-paper: rgb(255 255 255 / 0.04);
  --erv-paper-ring: inset 0 0 0 0.5px rgb(255 255 255 / 0.14);
  --erv-fill: rgb(255 255 255 / 0.07);
  --erv-hi: #fff;
  --erv-t1: rgb(255 255 255 / 0.9);
  --erv-t2: rgb(255 255 255 / 0.62);
  --erv-t3: rgb(255 255 255 / 0.46);
  --erv-t4: rgb(255 255 255 / 0.3);
  --erv-pill-ring: inset 0 0 0 1px rgb(255 255 255 / 0.14);
  --erv-dash: rgb(255 255 255 / 0.21);
  --erv-ring-strong: rgb(255 255 255 / 0.34);
  --erv-strike: rgb(255 99 105 / 0.7);
  --erv-blue: rgb(79 176 254);
  --erv-blue-bg: rgb(79 176 254 / 0.14);
  --erv-red: rgb(255 120 124);
  --erv-red-bg: rgb(255 99 105 / 0.14);
  --erv-green: rgb(74 222 128);
  --erv-green-bg: rgb(74 222 128 / 0.12);
  --erv-pixel: rgb(77 141 255 / 0.85);
  --erv-tint: #1c1c1e;
  --erv-ink: #fff;
  --erv-tint-mix: 18%;
  --erv-ink-mix: 70%;
}
.erv-card { position: relative; z-index: 1; background: var(--erv-card); border-radius: 12px; box-shadow: var(--erv-shadow); }
.erv-paper { background: var(--erv-paper); border-radius: 8px; box-shadow: var(--erv-paper-ring); }
.erv-tile {
  position: relative; z-index: 1;
  display: grid; place-items: center; flex-shrink: 0;
  width: 20px; height: 20px; border-radius: 6px;
  background: var(--erv-card); box-shadow: var(--erv-shadow); color: var(--erv-t3);
}
.erv-tile--tab { width: 24px; height: 24px; border-radius: 7px; }
.erv-tile--head { width: 28px; height: 28px; border-radius: 8px; }
.erv-tag {
  display: inline-flex; align-items: center; flex-shrink: 0;
  height: 18px; padding: 0 6px; border-radius: 5px;
  font-size: 11px; line-height: 18px; font-weight: 500;
  color: var(--erv-t2); background: var(--erv-fill);
}
.erv-tag--blue { color: var(--erv-blue); background: var(--erv-blue-bg); }
.erv-tag--red { color: var(--erv-red); background: var(--erv-red-bg); }
.erv-key {
  display: inline-block; flex-shrink: 0; max-width: 144px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  height: 20px; padding: 0 6px; border-radius: 5px;
  font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 11px; line-height: 20px;
  color: var(--erv-t3); background: var(--erv-fill);
  transition: color 220ms ease-out, background-color 220ms ease-out;
}
.erv-key--on {
  color: color-mix(in srgb, var(--c) var(--erv-ink-mix), var(--erv-ink));
  background: color-mix(in srgb, var(--c) var(--erv-tint-mix), var(--erv-tint));
}
.erv-mono { font-family: ui-monospace, 'SF Mono', Menlo, monospace; }
.erv-type { flex-shrink: 0; font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 10.5px; line-height: 20px; color: var(--erv-t4); }
.erv-tabs {
  display: flex; justify-content: safe center; gap: 6px;
  margin: -2px; padding: 2px; list-style: none;
  overflow-x: auto; scrollbar-width: none;
}
.erv-tab {
  display: flex; align-items: center; gap: 8px;
  height: 40px; padding: 0 12px 0 8px; border-radius: 10px;
  font-size: 12.5px; line-height: 20px; font-weight: 500;
  color: var(--erv-t2); background: var(--erv-fill);
  outline: none; transition: color 150ms, background-color 150ms, box-shadow 150ms;
}
.erv-tab:hover { color: var(--erv-t1); }
.erv-tab[aria-current] { color: var(--erv-hi); background: var(--erv-card); box-shadow: var(--erv-shadow); }
.erv-tab:focus-visible { box-shadow: 0 0 0 2px color-mix(in oklab, #3b82f6 50%, transparent); }
.erv-line { transition: opacity 200ms ease; }
.erv-wire { stroke: var(--c); stroke-linecap: round; stroke-opacity: 0.45; stroke-width: 1.25; transition: stroke-opacity 220ms ease-out, stroke-width 220ms ease-out; }
.erv-port { fill: var(--erv-card); stroke: var(--c); stroke-opacity: 0.6; stroke-width: 1.5; animation: erv-port 200ms 220ms ease-out backwards; }
.erv-line--on .erv-wire { stroke-opacity: 1; stroke-width: 1.75; }
.erv-line--card .erv-wire { stroke-opacity: 0.55; }
.erv-line--card .erv-port { stroke-opacity: 0.7; }
.erv-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: erv-draw 650ms cubic-bezier(0.33, 1, 0.68, 1) forwards; }
.erv-line--card .erv-draw { animation-duration: 520ms; }
.erv-line--card .erv-port { animation: none; }
.erv-in { animation: erv-in 360ms ease-out; }
@keyframes erv-draw { to { stroke-dashoffset: 0; } }
@keyframes erv-port { from { opacity: 0; } }
@keyframes erv-in { from { opacity: 0; filter: blur(6px); } }
@media (prefers-reduced-motion: reduce) {
  .erv-draw { animation: none; stroke-dashoffset: 0; }
  .erv-in, .erv-port { animation: none; }
  .erv [class*='transition'] { transition: none !important; }
}
</style>
