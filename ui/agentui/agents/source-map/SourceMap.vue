<script lang="ts">
// Demo pace in ms: first field after the document lands, then one field each step; the hold once all are in
const FIRST = 700
const STEP = 650
const HOLD = 3250
const SWAP = 450
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import SourceMapLogo from './SourceMapLogo.vue'
import SourceMapMark from './SourceMapMark.vue'
import { formatValue, locate, segments, type SourceDoc, type SourceField, type SourceLogo, type SourceModel } from './source-map'

const props = withDefaults(defineProps<{
  /** Shown one after another */
  docs: SourceDoc[]
  /** The model that reads them – its pixel mark comes from id */
  model: SourceModel
  /** Fills the fields and moves on by itself; reduced motion shows them all */
  autoPlay?: boolean
  /** The field picked – it stays lit, and the document stays */
  selected?: string | null
  /** A click on a field – makes the fields buttons you can pick */
  onSelect?: (field: SourceField, doc: SourceDoc) => void
}>(), { autoPlay: true, selected: undefined })

const emit = defineEmits<{
  /** Each time a field fills – how many are there now */
  fill: [count: number, doc: SourceDoc]
}>()

defineSlots<{
  /** Replaces a source's or an origin's logo */
  logo?: (props: { logo: SourceLogo & { name?: string, source?: string } }) => unknown
}>()

const uid = useId()
const index = ref(0)
const doc = computed(() => props.docs[Math.min(index.value, props.docs.length - 1)])
const found = computed(() => (doc.value ? locate(doc.value) : new Map()))
const runs = computed(() => (doc.value ? segments(doc.value.text, found.value) : []))

const reduced = ref(false)
const still = computed(() => !props.autoPlay || reduced.value)
const filled = ref(props.autoPlay ? 0 : Infinity)
const count = computed(() => Math.min(filled.value, doc.value?.fields.length ?? 0))
const done = computed(() => !!doc.value && count.value >= doc.value.fields.length)
const fromInput = computed(() => doc.value?.fields.filter(f => found.value.has(f.id)).length ?? 0)
const isFilled = (f: SourceField) => doc.value!.fields.indexOf(f) < count.value

const paused = ref(false)
const hovering = ref(false)
const pointed = ref<string | null>(null)
const focused = ref<string | null>(null)
const active = computed(() => pointed.value ?? focused.value ?? props.selected ?? null)

const announce = computed(() => (done.value && doc.value ? `${doc.value.title}: ${fromInput.value} of ${doc.value.fields.length} fields found in the input` : ''))

function originLabel(f: SourceField) {
  if (found.value.has(f.id)) return 'from the input'
  if (f.from) return `looked up in ${f.from.source}`
  return null
}
function ariaLabel(f: SourceField) {
  if (!isFilled(f)) return `${f.label}: reading`
  const where = originLabel(f)
  if (!where) return `${f.label}: not in input`
  const flag = f.flag ? `, marked wrong${f.flag.fixed != null ? `, corrected to ${formatValue(f.flag.fixed, f.type)}` : ''}` : ''
  return `${f.label}: ${formatValue(f.value, f.type)}, ${where}${flag}`
}
const fieldTitle = (f: SourceField) => (found.value.has(f.id) ? `“${f.quote}”` : f.from ? [f.from.source, f.from.call, f.from.record].filter(Boolean).join(' · ') : '')
const colorOf = (id: string) => found.value.get(id)?.color
const chipLogo = (f: SourceField): SourceLogo & { name?: string, source?: string } => (found.value.has(f.id) ? (doc.value?.source ?? { name: 'Input' }) : (f.from ?? { source: '' }))

/* ---------- Playback ---------- */

let timer: ReturnType<typeof setTimeout> | undefined
const swapping = ref(false)
const held = computed(() => paused.value || hovering.value || props.selected != null)

function clear() {
  clearTimeout(timer)
  timer = undefined
}
function tick() {
  clear()
  if (still.value || !doc.value) return
  if (!done.value) {
    timer = setTimeout(() => {
      filled.value = count.value + 1
      emit('fill', filled.value, doc.value!)
      tick()
    }, count.value === 0 ? FIRST : STEP)
    return
  }
  if (props.docs.length < 2) return
  timer = setTimeout(() => {
    if (held.value) return
    go(index.value + 1, false)
  }, HOLD)
}

function go(i: number, all: boolean) {
  const n = props.docs.length
  if (!n) return
  index.value = ((i % n) + n) % n
  filled.value = all || still.value ? Infinity : 0
  swapping.value = true
  setTimeout(() => (swapping.value = false), SWAP)
  tick()
}

// Holding pauses the move to the next document, never the fields filling in
watch(held, (h) => {
  if (!h && done.value && !still.value) tick()
})
watch(() => props.docs, () => go(0, false))
watch(still, (s) => {
  if (s) {
    clear()
    filled.value = Infinity
  }
  else tick()
})

function togglePause() {
  paused.value = !paused.value
  if (paused.value) {
    clear()
    filled.value = Infinity
  }
  else tick()
}

/* ---------- Wires ---------- */

const stage = ref<HTMLElement>()
const textBox = ref<HTMLElement>()
const wires = ref<{ id: string, d: string, color: string, a: [number, number], b: [number, number] }[]>([])
const narrow = ref(false)
const fadeBelow = ref(false)

function measure() {
  const el = stage.value
  if (!el) return
  narrow.value = el.offsetWidth < 640
  const box = el.querySelector<HTMLElement>('.smp-doc:not(.smp-swap-leave-active) .smp-scroll') ?? textBox.value
  if (box) fadeBelow.value = box.scrollHeight - box.scrollTop - box.clientHeight > 2
  if (narrow.value || !doc.value) {
    wires.value = []
    return
  }
  const S = el.getBoundingClientRect()
  const card = el.querySelector<HTMLElement>('[data-card="input"]')?.getBoundingClientRect()
  const clip = box?.getBoundingClientRect()
  if (!card || !clip) return
  const used: number[] = []
  const out: typeof wires.value = []
  for (const f of doc.value.fields) {
    const c = found.value.get(f.id)
    if (!c || !isFilled(f)) continue
    const mark = box?.querySelector<HTMLElement>(`[data-mark="${uid}-${f.id}"]`)
    const row = el.querySelector<HTMLElement>(`[data-row="${uid}-${f.id}"]`)
    if (!mark || !row) continue
    // The line leaves from the rightmost piece of a quote that wraps
    const rects = [...mark.getClientRects()]
    const r = rects.reduce((m, x) => (x.right > m.right ? x : m), rects[0]!)
    let y1 = Math.min(Math.max(r.top + r.height / 2, clip.top + 4), clip.bottom - 4) - S.top
    while (used.some(u => Math.abs(u - y1) < 6)) y1 += 8
    used.push(y1)
    const rr = row.getBoundingClientRect()
    const x1 = card.right - S.left
    const x2 = rr.left - S.left
    const y2 = rr.top + rr.height / 2 - S.top
    const mx = (x1 + x2) / 2
    out.push({ id: f.id, color: c.color, a: [x1, y1], b: [x2, y2], d: `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}` })
  }
  wires.value = out
}

let ro: ResizeObserver | undefined
let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)

onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
  if (still.value) filled.value = Infinity
  ro = new ResizeObserver(() => measure())
  if (stage.value) ro.observe(stage.value)
  measure()
  tick()
})
onBeforeUnmount(() => {
  clear()
  ro?.disconnect()
  mq?.removeEventListener('change', onMq)
})

watch([count, index, swapping], () => nextTick(measure), { flush: 'post' })

// Pointing at a field scrolls its words into view in a long text
watch(focused, (id) => {
  if (!id || !textBox.value) return
  textBox.value.querySelector<HTMLElement>(`[data-mark="${uid}-${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: reduced.value ? 'auto' : 'smooth' })
})

function onField(f: SourceField) {
  if (props.onSelect && doc.value) props.onSelect(f, doc.value)
}
</script>

<template>
  <section
    class="smp"
    :aria-label="`${model.name} – source map`"
    @pointerenter="hovering = true"
    @pointerleave="hovering = false; pointed = null"
  >
    <div ref="stage" class="smp-stage" :data-narrow="narrow || undefined" :data-active="active ? '' : undefined">
      <svg v-if="!narrow" class="smp-wires" aria-hidden="true">
        <path
          v-for="w in wires"
          :key="`${doc?.id}-${w.id}`"
          :d="w.d"
          pathLength="1"
          class="smp-wire"
          :data-lit="active === w.id || undefined"
          :data-dim="active && active !== w.id ? '' : undefined"
          :style="{ '--smp-c': w.color }"
        />
      </svg>
      <svg v-if="!narrow" class="smp-wires smp-wires-top" aria-hidden="true">
        <template v-for="w in wires" :key="`${doc?.id}-${w.id}`">
          <circle :cx="w.a[0]" :cy="w.a[1]" r="3.25" class="smp-pin" :data-dim="active && active !== w.id ? '' : undefined" :style="{ '--smp-c': w.color }" />
          <circle :cx="w.b[0]" :cy="w.b[1]" r="3.25" class="smp-pin" :data-dim="active && active !== w.id ? '' : undefined" :style="{ '--smp-c': w.color }" />
        </template>
      </svg>

      <!-- Input -->
      <div data-card="input" class="smp-card smp-input relative flex min-h-0 flex-col p-1.5">
        <div class="smp-docs grid min-h-0">
          <Transition name="smp-swap" :duration="{ enter: 520, leave: 460 }">
            <div v-if="doc" :key="doc.id" class="smp-doc flex min-h-0 flex-col">
              <div class="flex items-start gap-2.5 px-1.5 pt-1.5 pb-0.5">
                <div class="flex min-w-0 flex-1 items-center gap-2.5">
                  <span class="smp-tile grid size-7 shrink-0 place-items-center rounded-lg">
                    <slot name="logo" :logo="doc.source ?? { name: 'Input' }">
                      <SourceMapLogo :logo="doc.source ?? {}" />
                    </slot>
                  </span>
                  <span class="min-w-0">
                    <b class="smp-strong block truncate text-[13px] leading-4 font-medium" :title="doc.source?.name">{{ doc.source?.name ?? 'Document' }}</b>
                    <span class="smp-muted block truncate text-xs leading-4">Input</span>
                  </span>
                </div>
                <button
                  v-if="!still"
                  type="button"
                  class="smp-btn mt-0.5 grid size-6 shrink-0 place-items-center rounded-md"
                  :aria-label="paused ? 'Play' : 'Pause'"
                  @click="togglePause"
                >
                  <svg v-if="!paused" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" /></svg>
                  <svg v-else viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z" fill="currentColor" /></svg>
                </button>
              </div>
              <div class="smp-tray relative mt-2 flex min-h-0 flex-col rounded-lg">
                <div
                  ref="textBox"
                  class="smp-scroll min-h-0 overflow-y-auto px-3.5 pt-3 pb-3.5"
                  :tabindex="fadeBelow ? 0 : undefined"
                  :aria-label="fadeBelow ? `${doc.title} – text` : undefined"
                  :role="fadeBelow ? 'region' : undefined"
                  @scroll="measure"
                >
                  <p class="smp-doc-title truncate text-xs leading-[18px] font-medium" :title="doc.title">{{ doc.title }}</p>
                  <p v-if="doc.meta" class="smp-muted truncate text-[11px] leading-4" :title="doc.meta">{{ doc.meta }}</p>
                  <p class="smp-body mt-2.5 text-xs leading-5 whitespace-pre-line">
                    <template v-for="(run, i) in runs" :key="i">
                      <mark
                        v-if="run.id"
                        :data-mark="`${uid}-${run.id}`"
                        class="smp-mark-text"
                        :data-lit="isFilled(doc.fields.find(f => f.id === run.id)!) || undefined"
                        :data-on="active === run.id || undefined"
                        :data-dim="active && active !== run.id ? '' : undefined"
                        :style="{ '--smp-c': colorOf(run.id) }"
                        @pointerenter="pointed = run.id!"
                        @pointerleave="pointed = null"
                      >{{ run.text }}</mark>
                      <template v-else>{{ run.text }}</template>
                    </template>
                  </p>
                </div>
                <span v-if="fadeBelow" class="smp-fade pointer-events-none absolute inset-x-0 bottom-0 h-8 rounded-b-lg" aria-hidden="true" />
              </div>
            </div>
          </Transition>
        </div>
        <div class="smp-foot grid" :data-open="(paused || still) && docs.length > 1 ? '' : undefined" :inert="!((paused || still) && docs.length > 1) || undefined">
          <div class="min-h-0 overflow-hidden">
            <div class="flex items-center justify-center gap-2 pt-1 pb-1.5">
              <button type="button" class="smp-btn grid size-6 place-items-center rounded-md" aria-label="Previous document" @click="go(index - 1, true)">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
              </button>
              <span class="smp-muted text-xs leading-5 tabular-nums">{{ index + 1 }} / {{ docs.length }}</span>
              <button type="button" class="smp-btn grid size-6 place-items-center rounded-md" aria-label="Next document" @click="go(index + 1, true)">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="smp-gap" aria-hidden="true" />

      <!-- Output -->
      <div class="smp-card smp-output relative flex flex-col p-1.5">
        <div class="flex items-center gap-2.5 px-1.5 pt-1.5 pb-0.5">
          <span class="smp-tile grid size-7 shrink-0 place-items-center rounded-lg">
            <SourceMapMark :id="model.id" color="var(--smp-model)" :working="!done && !still" />
          </span>
          <span class="min-w-0 flex-1">
            <b class="smp-strong block truncate text-[13px] leading-4 font-medium" :title="model.name">{{ model.name }}</b>
            <span class="smp-muted block truncate text-xs leading-4">{{ model.subtitle ?? 'Typed output' }}</span>
          </span>
          <span class="smp-badge shrink-0 rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium" :data-done="done || undefined">
            {{ done ? `${fromInput}/${doc?.fields.length ?? 0} from input` : 'Reading…' }}
          </span>
        </div>
        <ul v-if="doc" :key="doc.id" aria-label="Fields" class="smp-tray mt-2 flex flex-col gap-0.5 rounded-lg p-0.5">
            <li v-for="f in doc.fields" :key="f.id">
              <button
                type="button"
                :data-row="`${uid}-${f.id}`"
                class="smp-field flex h-[34px] w-full items-center rounded-md px-2.5 text-left"
                :disabled="!isFilled(f) || undefined"
                :aria-label="ariaLabel(f)"
                :aria-pressed="onSelect ? selected === f.id : undefined"
                :data-on="active === f.id || undefined"
                :data-dim="active && active !== f.id ? '' : undefined"
                :title="fieldTitle(f) || undefined"
                @pointerenter="pointed = isFilled(f) ? f.id : null"
                @pointerleave="pointed = null"
                @focus="focused = f.id"
                @blur="focused = null"
                @click="onField(f)"
              >
                <code
                  class="smp-key shrink truncate rounded-[5px] px-1.5 text-[11px] leading-5"
                  :data-lit="(isFilled(f) && colorOf(f.id)) ? '' : undefined"
                  :style="{ '--smp-c': colorOf(f.id) }"
                  :title="f.label"
                >{{ f.label }}</code>
                <span class="smp-type smp-type-label ml-1.5 shrink-0 text-[10.5px] leading-5">{{ f.type }}</span>
                <span class="smp-value ml-1.5 flex h-5 min-w-0 flex-1 items-center justify-end gap-1.5 text-xs leading-5 font-medium" :class="!(isFilled(f) && originLabel(f)) && 'mr-1.5'">
                  <template v-if="isFilled(f)">
                    <template v-if="originLabel(f)">
                      <span class="smp-in truncate tabular-nums" :data-flag="f.flag ? '' : undefined" :title="formatValue(f.value, f.type)">{{ formatValue(f.value, f.type) }}</span>
                      <span v-if="f.flag?.fixed != null" class="smp-in smp-fixed truncate tabular-nums">{{ formatValue(f.flag.fixed, f.type) }}</span>
                    </template>
                    <span v-else class="smp-in smp-none shrink-0 self-start rounded-[5px] px-1.5 text-[11px] leading-[18px] font-normal">Not in input</span>
                  </template>
                  <span v-else class="smp-skeleton block h-2 w-16 rounded-full" />
                </span>
                <span
                  v-if="isFilled(f) && originLabel(f)"
                  class="smp-chip smp-fade-in ml-1.5 flex h-5 w-[72px] shrink-0 items-center gap-1 rounded-[5px] pr-1.5 pl-1 text-[11px] leading-5"
                  :data-from="!found.has(f.id) || undefined"
                  aria-hidden="true"
                >
                  <slot name="logo" :logo="chipLogo(f)">
                    <SourceMapLogo :logo="chipLogo(f)" small />
                  </slot>
                  <span class="truncate">{{ found.has(f.id) ? 'Input' : f.from!.source }}</span>
                </span>
              </button>
            </li>
          </ul>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </section>
</template>

<style>
.smp {
  --smp-focus: rgb(0 96 226 / 0.7);
  --smp-bg: #fff;
  --smp-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --smp-strong: #000;
  --smp-text: rgba(0, 0, 0, 0.88);
  --smp-body: rgba(0, 0, 0, 0.61);
  --smp-muted: rgba(0, 0, 0, 0.45);
  --smp-faint: rgba(0, 0, 0, 0.3);
  --smp-tray: rgba(0, 0, 0, 0.03);
  --smp-tray-ring: inset 0 0 0 0.5px rgba(0, 0, 0, 0.08);
  --smp-chip-ring: inset 0 0 0 1px rgba(0, 0, 0, 0.08);
  --smp-dash: rgba(0, 0, 0, 0.2);
  --smp-gray: rgba(0, 0, 0, 0.05);
  --smp-hover: rgba(0, 0, 0, 0.05);
  --smp-model: rgba(0, 96, 226, 0.78);
  --smp-badge: rgb(0, 112, 214);
  --smp-badge-bg: rgba(1, 144, 254, 0.1);
  --smp-ok: rgb(31, 138, 59);
  --smp-ink: black;
  --smp-ink-mix: 75%;
  --smp-tint-mix: 12%;
  color: var(--smp-text);
  font-variant-numeric: tabular-nums;
}
.dark .smp, [data-theme='dark'] .smp {
  --smp-focus: rgb(77 141 255 / 0.8);
  --smp-bg: #1c1c1e;
  --smp-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --smp-strong: #fff;
  --smp-text: rgba(255, 255, 255, 0.9);
  --smp-body: rgba(255, 255, 255, 0.62);
  --smp-muted: rgba(255, 255, 255, 0.46);
  --smp-faint: rgba(255, 255, 255, 0.3);
  --smp-tray: rgba(255, 255, 255, 0.04);
  --smp-tray-ring: inset 0 0 0 0.5px rgba(255, 255, 255, 0.14);
  --smp-chip-ring: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
  --smp-dash: rgba(255, 255, 255, 0.21);
  --smp-gray: rgba(255, 255, 255, 0.07);
  --smp-hover: rgba(255, 255, 255, 0.06);
  --smp-model: rgba(77, 141, 255, 0.85);
  --smp-badge: rgb(79, 176, 254);
  --smp-badge-bg: rgba(79, 176, 254, 0.14);
  --smp-ok: rgb(74, 222, 128);
  --smp-ink: white;
  --smp-ink-mix: 70%;
  --smp-tint-mix: 18%;
}
.smp-strong { color: var(--smp-strong); }
.smp-muted { color: var(--smp-muted); }

.smp-stage {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) 72px minmax(0, 1fr);
  align-items: center;
}
.smp-stage[data-narrow] { grid-template-columns: minmax(0, 1fr); gap: 12px; }
.smp-stage[data-narrow] .smp-gap { display: none; }
.smp-wires { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; z-index: 0; }
.smp-wires-top { z-index: 2; }
.smp-card { z-index: 1; background: var(--smp-bg); box-shadow: var(--smp-ring); border-radius: 12px; }
.smp-input { max-height: 100%; }
.smp-stage:not([data-narrow]) .smp-input { align-self: center; }
.smp-tile { background: var(--smp-bg); box-shadow: var(--smp-ring); }
.smp-tray { background: var(--smp-tray); box-shadow: var(--smp-tray-ring); }
.smp-scroll { max-height: 236px; scrollbar-width: thin; }
.smp-scroll:focus-visible { outline: 2px solid var(--smp-focus); outline-offset: -2px; border-radius: 8px; }
.smp-fade { background: linear-gradient(to bottom, transparent, var(--smp-bg) 90%); opacity: 0.9; }
.smp-doc-title { color: var(--smp-text); }
.smp-body { color: var(--smp-body); }

.smp-btn { color: var(--smp-muted); transition: background-color 0.14s, color 0.14s; }
.smp-btn:hover { background: var(--smp-hover); color: var(--smp-strong); }
.smp-btn:focus-visible, .smp-field:focus-visible { outline: 2px solid var(--smp-focus); outline-offset: -2px; }
.smp-btn:focus-visible { outline-offset: 2px; }

.smp-foot { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 0.32s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.24s; }
.smp-foot[data-open] { grid-template-rows: 1fr; opacity: 1; }

.smp-mark-text {
  background: transparent;
  color: inherit;
  border-radius: 3px;
  padding: 1px 0;
  transition: background-color 0.36s, color 0.36s, box-shadow 0.36s;
}
.smp-mark-text[data-lit] { background: color-mix(in srgb, var(--smp-c) 13%, transparent); color: var(--smp-text); }
.smp-mark-text[data-lit][data-dim] { background: color-mix(in srgb, var(--smp-c) 6%, transparent); }
.smp-mark-text[data-lit][data-on] { background: color-mix(in srgb, var(--smp-c) 24%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--smp-c) 45%, transparent); }

.smp-wire {
  fill: none;
  stroke: color-mix(in srgb, var(--smp-c) 45%, transparent);
  stroke-width: 1.25;
  stroke-dasharray: 1 1;
  transition: stroke 0.2s, opacity 0.2s, stroke-width 0.2s;
  animation: smp-draw 0.62s cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.smp-wire[data-lit] { stroke: var(--smp-c); stroke-width: 1.75; }
.smp-wire[data-dim], .smp-pin[data-dim] { opacity: 0.2; }
@keyframes smp-draw { from { stroke-dashoffset: 1; } }
.smp-pin {
  fill: var(--smp-bg);
  stroke: color-mix(in srgb, var(--smp-c) 60%, transparent);
  stroke-width: 1.5;
  transition: opacity 0.2s;
  animation: smp-fade 0.3s ease backwards;
}
@keyframes smp-fade { from { opacity: 0; } }

.smp-badge { background: var(--smp-gray); color: var(--smp-body); transition: background-color 0.24s, color 0.24s; }
.smp-badge[data-done] { background: var(--smp-badge-bg); color: var(--smp-badge); }

.smp-field { transition: background-color 0.2s, opacity 0.2s, box-shadow 0.2s; }
.smp-field[data-dim] { opacity: 0.45; }
.smp-field[data-on] { background: var(--smp-bg); box-shadow: var(--smp-ring); }
.smp-field[aria-pressed='true'] { background: var(--smp-bg); box-shadow: var(--smp-ring), inset 0 0 0 1px var(--smp-badge); }
.smp-field:disabled { cursor: default; }
.smp-key, .smp-type-label { font-family: ui-monospace, 'SF Mono', Menlo, monospace; }
.smp-key {
  min-width: 0;
  background: var(--smp-gray);
  color: var(--smp-muted);
  transition: background-color 0.3s, color 0.3s;
}
.smp-key[data-lit] {
  background: color-mix(in srgb, var(--smp-c) var(--smp-tint-mix), var(--smp-bg));
  color: color-mix(in srgb, var(--smp-c) var(--smp-ink-mix), var(--smp-ink));
}
.smp-type { color: var(--smp-faint); }
.smp-value { color: var(--smp-text); }
.smp-value [data-flag] { color: var(--smp-muted); text-decoration: line-through; }
.smp-fixed { color: var(--smp-ok); }
.smp-none { color: var(--smp-muted); box-shadow: var(--smp-chip-ring); }
.smp-chip { color: var(--smp-muted); box-shadow: var(--smp-chip-ring); transition: background-color 0.2s, color 0.2s, box-shadow 0.2s; }
.smp-chip[data-from] { color: var(--smp-body); box-shadow: none; outline: 1px dashed var(--smp-dash); outline-offset: -1px; }
.smp-skeleton {
  background: linear-gradient(90deg, var(--smp-gray) 30%, color-mix(in srgb, var(--smp-gray) 40%, transparent) 50%, var(--smp-gray) 70%) 0 0 / 200% 100%;
  animation: smp-sheen 1.4s linear infinite;
}
@keyframes smp-sheen { from { background-position-x: 100%; } to { background-position-x: -100%; } }
.smp-in { animation: smp-blur-in 0.42s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
@keyframes smp-blur-in { from { opacity: 0; filter: blur(4px); transform: translateY(2px); } }
.smp-fade-in { animation: smp-fade 0.3s ease backwards; }

/* Old and new document share one grid cell; the old one is held until the new one has settled */
.smp-docs > * { grid-area: 1 / 1; }
.smp-swap-enter-active { transition: opacity 0.4s cubic-bezier(0.22, 0.61, 0.36, 1) 0.12s, filter 0.4s cubic-bezier(0.22, 0.61, 0.36, 1) 0.12s, transform 0.4s cubic-bezier(0.22, 0.61, 0.36, 1) 0.12s; }
.smp-swap-leave-active { transition: opacity 0.25s ease, filter 0.25s ease, transform 0.25s ease; pointer-events: none; }
.smp-swap-enter-from { opacity: 0; filter: blur(6px); transform: translateY(6px); }
.smp-swap-leave-to { opacity: 0; filter: blur(6px); transform: translateY(-6px); }

@media (prefers-reduced-motion: reduce) {
  .smp *, .smp *::before { animation: none !important; transition: none !important; }
}
</style>
