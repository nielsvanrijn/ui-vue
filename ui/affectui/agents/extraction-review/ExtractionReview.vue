<script lang="ts">
// Field timing in ms: how long a field is read, then the pause before the next
const READ_MS = 380
const NEXT_MS = 270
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
    const at = filled[d.id] ?? 0
    if (at >= total) {
      reading[d.id] = null
      const found = d.fields.filter(f => kindOf(f, d.text) === 'input').length
      announce.value = `${d.title}: ${found} of ${total} fields found in the input`
      return
    }
    reading[d.id] = at
    timer = setTimeout(() => {
      if (run !== token) return
      filled[d.id] = at + 1
      reading[d.id] = null
      timer = setTimeout(step, NEXT_MS)
    }, READ_MS)
  }
  timer = setTimeout(step, (filled[d.id] ?? 0) ? 0 : 300)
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
const selectedReading = computed(() => selectedIndex.value < 0 || selectedIndex.value >= filledCount.value)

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
    const ob = rel(out)
    doc.value.fields.forEach((f, i) => {
      if (i >= filledCount.value || kindOf(f, doc.value.text) !== 'input') return
      const mark = r.querySelector(`[data-erv-mark="${CSS.escape(f.id)}"]`)
      const row = r.querySelector(`[data-erv-field="${CSS.escape(f.id)}"]`)
      if (!mark || !row) return
      const mb = rel(mark)
      const rb = rel(row)
      const y1 = Math.min(ib.b - 8, Math.max(ib.t + 8, (mb.t + mb.b) / 2))
      const y2 = (rb.t + rb.b) / 2
      next.push({ id: `${doc.value.id}-${f.id}`, field: f.id, color: FIELD_COLORS[i % FIELD_COLORS.length]!.stroke, d: curve(ib.r, y1, ob.l, y2), a: [ib.r, y1], b: [ob.l, y2] })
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
    const y2 = cb.t + 26
    const i = selectedIndex.value
    cardLine.value = { id: `${doc.value.id}-${selected.value!.id}`, field: selected.value!.id, color: FIELD_COLORS[i % FIELD_COLORS.length]!.stroke, d: curve(ob.r, y1, cb.l, y2), a: [ob.r, y1], b: [cb.l, y2] }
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
  <div ref="root" class="erv @container relative w-full min-w-0 text-[13px] text-default">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <ul class="erv-tabs m-0 flex list-none justify-center-safe gap-1.5 overflow-x-auto p-1" aria-label="Documents">
      <li v-for="(d, i) in docs" :key="d.id" class="shrink-0">
        <button
          ref="tabEls"
          type="button"
          class="flex h-10 items-center gap-2 rounded-[10px] pr-3 pl-2 text-[12.5px] leading-5 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-500/50"
          :class="i === docIndex ? 'bg-default text-highlighted shadow-xs ring ring-default' : 'bg-elevated text-muted hover:text-default'"
          :aria-current="i === docIndex ? 'true' : undefined"
          @click="openDoc(i)"
        >
          <span class="grid size-6 shrink-0 place-items-center rounded-md bg-default ring ring-default">
            <SourceLogo v-if="d.source" v-bind="d.source" :size="14" />
            <UIcon v-else name="i-lucide-file-text" class="size-3.5 text-muted" />
          </span>
          {{ d.short ?? d.title }}
        </button>
      </li>
    </ul>

    <div class="mt-5 flex items-center gap-12 @max-[1059px]:flex-col @max-[1059px]:items-stretch @max-[1059px]:gap-6">
      <ExtractionMap
        :key="doc.id"
        class="erv-in min-w-0 flex-1"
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
        class="w-[320px] shrink-0 overflow-hidden rounded-xl bg-default shadow-xs ring ring-default transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] @max-[1059px]:w-full @max-[1059px]:max-w-[420px] @max-[1059px]:self-center"
        :style="cardHeight ? { height: `${cardHeight}px` } : undefined"
      >
        <div ref="cardInner">
          <ExtractionCard
            :doc="doc"
            :field="selected"
            :reading="selectedReading"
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

    <svg class="pointer-events-none absolute inset-0 z-1 size-full overflow-visible" aria-hidden="true">
      <g v-for="l in lines" :key="l.id" class="erv-line" :style="{ opacity: pointed && pointed !== l.field ? 0.2 : 1 }">
        <path :d="l.d" pathLength="1" fill="none" :stroke="l.color" stroke-width="1.5" class="erv-draw" />
        <circle :cx="l.a[0]" :cy="l.a[1]" r="3" :stroke="l.color" stroke-width="1.5" class="fill-(--ui-bg)" />
        <circle :cx="l.b[0]" :cy="l.b[1]" r="3" :stroke="l.color" stroke-width="1.5" class="fill-(--ui-bg)" />
      </g>
      <g v-if="cardLine" :key="cardLine.id" class="erv-line">
        <path :d="cardLine.d" pathLength="1" fill="none" :stroke="cardLine.color" stroke-width="1.5" class="erv-draw" />
        <circle :cx="cardLine.a[0]" :cy="cardLine.a[1]" r="3" :stroke="cardLine.color" stroke-width="1.5" class="fill-(--ui-bg)" />
        <circle :cx="cardLine.b[0]" :cy="cardLine.b[1]" r="3" :stroke="cardLine.color" stroke-width="1.5" class="fill-(--ui-bg)" />
      </g>
    </svg>
  </div>
</template>

<style>
.erv-tabs { scrollbar-width: none; }
.erv-line { transition: opacity 200ms ease; }
.erv-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: erv-draw 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.erv-in { animation: erv-in 360ms ease-out; }
@keyframes erv-draw { to { stroke-dashoffset: 0; } }
@keyframes erv-in { from { opacity: 0; filter: blur(6px); } }
@media (prefers-reduced-motion: reduce) {
  .erv-draw { animation: none; stroke-dashoffset: 0; }
  .erv-in { animation: none; }
  .erv [class*='transition'] { transition: none !important; }
}
</style>
