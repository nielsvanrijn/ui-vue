<script lang="ts">
export interface RerankSource {
  name: string
  /** Iconify name of the glyph on its tile */
  icon?: string
  /** Tile color */
  color?: string
}

export interface RerankChunk {
  id: string
  title: string
  snippet?: string
  source?: RerankSource
  /** The vector search's score, 0–1 – sets the order they come in */
  similarity: number
  /** The reranker's score, 0–1 – sets the order they end in */
  relevance: number
}

export interface RerankQuery {
  id: string
  query: string
  chunks: RerankChunk[]
  topK?: number
}

export interface RerankModel {
  id: string
  name: string
  subtitle?: string
}

type Phase = 'found' | 'scoring' | 'sorted'

const ROW = 44
const GAP = 2
const LINE = 32
const VISIBLE = 10
// Beats of one question, in ms
const FOUND = 900
const SCORE = 298
const SETTLE = 417
const HOLD = 3605

const score = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)
const ranked = (chunks: RerankChunk[], key: 'similarity' | 'relevance') =>
  chunks.map((c, i) => ({ c, i })).sort((a, b) => score(b.c[key]) - score(a.c[key]) || a.i - b.i).map(x => x.c.id)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import RerankMark from './RerankMark.vue'

export interface RerankListProps {
  queries: RerankQuery[]
  model?: RerankModel
  /** How many chunks go into the prompt */
  topK?: number
  /** Scores the chunks one by one and moves on to the next question */
  autoPlay?: boolean
}

const props = withDefaults(defineProps<RerankListProps>(), {
  model: () => ({ id: 'reranker', name: 'Reranker' }),
  topK: 3,
  autoPlay: true,
})

/* ---------- Run ---------- */

const qIndex = ref(0)
const phase = ref<Phase>(props.autoPlay ? 'found' : 'sorted')
const scored = ref(0)
const paused = ref(!props.autoPlay)
const held = ref(false)
const still = ref(false)

const query = computed(() => props.queries[Math.min(qIndex.value, props.queries.length - 1)])
const chunks = computed(() => query.value?.chunks ?? [])
const n = computed(() => chunks.value.length)
const k = computed(() => Math.max(0, Math.min(query.value?.topK ?? props.topK, n.value)))
const simOrder = computed(() => ranked(chunks.value, 'similarity'))
const relOrder = computed(() => ranked(chunks.value, 'relevance'))

let timer: ReturnType<typeof setTimeout> | undefined
const running = computed(() => props.autoPlay && !paused.value && !held.value && !still.value)

function nextDelay() {
  if (phase.value === 'found') return FOUND
  if (phase.value === 'scoring') return scored.value < n.value ? SCORE : SETTLE
  return HOLD
}
function step() {
  if (phase.value === 'found') {
    phase.value = 'scoring'
    scored.value = 1
  }
  else if (phase.value === 'scoring' && scored.value < n.value) scored.value++
  else if (phase.value === 'scoring') phase.value = 'sorted'
  else goTo(qIndex.value + 1, true)
  schedule()
}
function schedule() {
  clearTimeout(timer)
  if (running.value) timer = setTimeout(step, nextDelay())
}
function goTo(i: number, play: boolean) {
  const count = props.queries.length
  if (!count) return
  qIndex.value = ((i % count) + count) % count
  scored.value = 0
  phase.value = play && !still.value ? 'found' : 'sorted'
}
watch(running, schedule)

function togglePlay() {
  paused.value = !paused.value
  // Play after the result starts the next question from the top
  if (!paused.value && phase.value === 'sorted') goTo(qIndex.value + 1, true)
  schedule()
}
function stepQuery(d: number) {
  goTo(qIndex.value + d, false)
}

/* ---------- Rows ---------- */

const sorted = computed(() => phase.value === 'sorted')
const line = computed(() => sorted.value && k.value < n.value)
const yOf = (slot: number) => slot * (ROW + GAP) + (line.value && slot >= k.value ? LINE - GAP : 0)
// Room for the line stays reserved, so the card never jumps when it draws
const height = computed(() => Math.max(0, n.value * (ROW + GAP) - GAP + (k.value < n.value ? LINE - GAP : 0)))
const lineY = computed(() => k.value * (ROW + GAP) - GAP)

const rows = computed(() => chunks.value.map((c) => {
  const sim = simOrder.value.indexOf(c.id)
  const rel = relOrder.value.indexOf(c.id)
  const isScored = sorted.value || (phase.value === 'scoring' && sim < scored.value)
  const slot = sorted.value ? rel : sim
  return {
    ...c,
    slot,
    rank: slot + 1,
    kept: sorted.value && rel < k.value,
    faded: sorted.value && rel >= k.value,
    // The row being read next: the first one while found, then one ahead of the scored count
    reading: (phase.value === 'found' && sim === 0) || (phase.value === 'scoring' && sim === scored.value),
    scored: isScored,
    value: isScored ? score(c.relevance) : score(c.similarity),
    moved: sorted.value ? sim - rel : 0,
  }
}))
const bySlot = computed(() => [...rows.value].sort((a, b) => a.slot - b.slot))

const pill = computed(() => {
  if (phase.value === 'found') return { text: `${n.value} found`, tone: 'gray' }
  if (phase.value === 'scoring') return { text: `Reranking ${scored.value}/${n.value}`, tone: 'gray' }
  return { text: `Top ${k.value} → prompt`, tone: 'blue' }
})
const announce = computed(() => {
  if (!sorted.value || !n.value) return ''
  const kept = bySlot.value.slice(0, k.value).map(r => r.title)
  return kept.length ? `Into the prompt: ${kept.join(', ')}` : 'Nothing goes into the prompt'
})

function labelOf(r: (typeof rows.value)[number]) {
  return `${r.title}${r.source ? `, ${r.source.name}` : ''}: ${r.scored ? 'relevance' : 'similarity'} ${r.value.toFixed(2)}, rank ${r.rank}${r.kept ? ', in the prompt' : ''}`
}

/* ---------- Keyboard ---------- */

const list = ref<HTMLElement>()
const focusSlot = ref(0)
function onListKey(e: KeyboardEvent) {
  const last = n.value - 1
  const to = { ArrowUp: focusSlot.value - 1, ArrowDown: focusSlot.value + 1, Home: 0, End: last }[e.key]
  if (to == null) return
  e.preventDefault()
  focusSlot.value = Math.max(0, Math.min(last, to))
  list.value?.querySelector<HTMLElement>(`[data-slot="${focusSlot.value}"]`)?.focus()
}
// A row keeps focus as it glides – the roving stop follows its new place
watch(() => rows.value.map(r => r.slot).join(), () => {
  const id = (document.activeElement as HTMLElement | null)?.dataset?.chunk
  const r = id && rows.value.find(x => x.id === id)
  if (r) focusSlot.value = r.slot
})

/* ---------- Scroll fade ---------- */

const scroller = ref<HTMLElement>()
const fadeBottom = ref(false)
function onScroll() {
  const s = scroller.value
  if (s) fadeBottom.value = s.scrollHeight - s.scrollTop - s.clientHeight > 2
}
watch(height, () => requestAnimationFrame(onScroll))

onMounted(() => {
  still.value = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still.value) {
    phase.value = 'sorted'
    paused.value = true
  }
  onScroll()
  schedule()
})
onBeforeUnmount(() => clearTimeout(timer))
watch(() => props.queries.length, (len) => {
  if (qIndex.value >= len) goTo(0, running.value)
})
</script>

<template>
  <section class="rkl @container min-w-0 text-[13px] leading-5 text-(--rkl-muted)" :aria-label="`${model.name} – rerank list`">
    <div class="rkl-card rounded-xl p-1.5">
      <div class="flex h-10 items-center gap-2.5 pt-1 pr-1.5 pl-1.5">
        <span class="rkl-raised grid size-7 shrink-0 place-items-center rounded-lg">
          <RerankMark :id="model.id" color="var(--rkl-agent)" :working="phase === 'scoring'" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col">
          <b class="truncate leading-4 font-medium text-(--rkl-strong)" :title="model.name">{{ model.name }}</b>
          <span class="truncate text-xs leading-4 text-(--rkl-dimmed)">{{ model.subtitle ?? 'Reranker' }}</span>
        </span>
        <span v-if="n" class="rkl-pill shrink-0 rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium whitespace-nowrap tabular-nums" :data-tone="pill.tone">{{ pill.text }}</span>
        <button
          v-if="autoPlay && !still"
          type="button"
          class="rkl-icon grid size-6 shrink-0 place-items-center rounded-md"
          :aria-label="paused ? 'Play' : 'Pause'"
          @click="togglePlay"
        >
          <svg v-if="!paused" viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="2" height="7" rx="0.6" /><rect x="7" y="2.5" width="2" height="7" rx="0.6" /></svg>
          <svg v-else viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true"><path d="M3.5 2.6v6.8a.5.5 0 0 0 .76.43l5.6-3.4a.5.5 0 0 0 0-.86l-5.6-3.4a.5.5 0 0 0-.76.43Z" /></svg>
        </button>
      </div>

      <div class="rkl-raised relative mt-2 flex h-9 items-center gap-2 overflow-hidden rounded-lg pr-3 pl-3 text-(--rkl-dimmed)">
        <svg viewBox="0 0 14 14" class="size-3.5 shrink-0 text-(--rkl-dimmed)" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="6.3" cy="6.3" r="3.8" /><path d="m9.2 9.2 2.3 2.3" stroke-linecap="round" /></svg>
        <div class="relative h-5 min-w-0 flex-1">
          <Transition name="rkl-q">
            <p :key="query?.id" class="absolute inset-0 m-0 truncate text-(--rkl-text)" dir="auto" :title="query?.query">
              {{ query?.query }}
            </p>
          </Transition>
        </div>
      </div>

      <div class="rkl-tray mt-2 flex flex-col gap-0.5 rounded-lg p-0.5">
        <div class="flex items-center justify-between px-2.5 pt-1.5 pb-1 text-[11px] leading-4 text-(--rkl-dimmed)" aria-hidden="true">
          <span class="tabular-nums">{{ n }} {{ n === 1 ? 'chunk' : 'chunks' }}</span>
          <span>{{ phase === 'found' ? 'Similarity' : 'Relevance' }}</span>
        </div>
        <div
          ref="scroller"
          class="rkl-scroll relative -m-0.5 overflow-y-auto overscroll-contain rounded-lg p-0.5"
          :style="{ maxHeight: n > VISIBLE ? `${VISIBLE * (ROW + GAP) + 4}px` : undefined }"
          :data-fade="fadeBottom || undefined"
          @scroll.passive="onScroll"
        >
          <Transition name="rkl-list">
            <ol
              :key="query?.id"
              ref="list"
              class="rkl-list relative m-0 list-none p-0"
              :style="{ height: `${height}px` }"
              aria-label="Chunks"
              @keydown="onListKey"
              @pointerenter="held = true"
              @pointerleave="held = false"
              @focusin="held = true"
              @focusout="held = false"
            >
              <li
                v-for="r in rows"
                :key="r.id"
                class="rkl-row absolute inset-x-0 top-0 flex h-11 items-center rounded-md pr-2.5 pl-2.5 tabular-nums"
                :data-kept="r.kept || undefined"
                :data-faded="r.faded || undefined"
                :data-reading="r.reading || undefined"
                :data-slot="r.slot"
                :data-chunk="r.id"
                :style="{ transform: `translateY(${yOf(r.slot)}px)` }"
                :aria-label="labelOf(r)"
                :aria-posinset="r.rank"
                :aria-setsize="n"
                :tabindex="r.slot === Math.min(focusSlot, n - 1) ? 0 : -1"
                :title="r.snippet ? `${r.title}\n${r.snippet}` : r.title"
                @focus="focusSlot = r.slot"
              >
                <span class="w-[18px] shrink-0 text-center text-[11px]" :class="r.kept ? 'font-medium text-(--rkl-text)' : 'text-(--rkl-faint)'" dir="ltr" aria-hidden="true">{{ r.rank }}</span>
                <span class="rkl-raised ml-2.5 grid size-6 shrink-0 place-items-center rounded-md" :title="r.source?.name" aria-hidden="true">
                  <span class="grid size-4 place-items-center rounded-[4px]" :style="{ background: r.source?.color ?? 'var(--rkl-source)' }">
                    <UIcon :name="r.source?.icon ?? 'i-lucide-file-text'" class="size-2.5 text-white" />
                  </span>
                </span>
                <span class="ml-2.5 flex min-w-0 flex-1 flex-col" aria-hidden="true">
                  <b class="truncate text-xs leading-4 font-medium text-(--rkl-text)" dir="auto">{{ r.title }}</b>
                  <span v-if="r.snippet" class="truncate text-[11px] leading-4 text-(--rkl-dimmed)" dir="auto">{{ r.snippet }}</span>
                </span>
                <span class="flex shrink-0 items-center @max-[440px]:hidden" dir="ltr" aria-hidden="true">
                  <span class="ml-2.5 flex w-[26px] justify-end">
                    <span
                      v-if="r.moved"
                      :key="`${query?.id}-${r.moved}`"
                      class="rkl-move flex items-center gap-0.5 text-[10.5px] tabular-nums"
                      :class="r.moved < 0 ? 'text-(--rkl-faint)' : 'text-(--rkl-muted)'"
                    >
                      <svg viewBox="0 0 8 8" class="size-2" :class="r.moved < 0 && 'rotate-180'" fill="currentColor"><path d="M4 1.6 7 6.2H1Z" /></svg>
                      {{ Math.abs(r.moved) }}
                    </span>
                  </span>
                  <span class="rkl-track ml-2.5 h-1.5 w-14 overflow-hidden rounded-[3px]">
                    <i class="rkl-bar block h-full rounded-[3px]" :data-tone="r.scored && !r.faded ? 'rel' : undefined" :style="{ width: `${r.value * 100}%` }" />
                  </span>
                </span>
                <span class="ml-2.5 w-8 shrink-0 text-right text-[11px]" :class="r.scored ? 'font-medium text-(--rkl-text)' : 'text-(--rkl-dimmed)'" dir="ltr" aria-hidden="true">
                  <Transition name="rkl-num" mode="out-in">
                    <span :key="r.value" class="inline-block">{{ r.value.toFixed(2) }}</span>
                  </Transition>
                </span>
              </li>

              <li
                v-if="line"
                class="rkl-line pointer-events-none absolute inset-x-2.5 flex h-8 items-center justify-center"
                :style="{ top: `${lineY}px` }"
                aria-hidden="true"
              >
                <span class="rkl-wire rkl-wire--l h-px flex-1" />
                <i class="rkl-end" />
                <span class="px-2 text-[11px] leading-4 font-medium whitespace-nowrap text-(--rkl-blue)">Into the prompt</span>
                <i class="rkl-end" />
                <span class="rkl-wire rkl-wire--r h-px flex-1" />
              </li>
            </ol>
          </Transition>
        </div>
      </div>

      <div v-if="queries.length > 1" class="rkl-pager grid" :data-open="paused || undefined" :inert="!paused || undefined">
        <div class="min-h-0 overflow-hidden">
          <div class="flex items-center justify-center gap-2 pt-1 pb-0.5 text-xs text-(--rkl-dimmed)">
            <button type="button" class="rkl-icon grid size-6 place-items-center rounded-md" aria-label="Previous question" @click="stepQuery(-1)">
              <UIcon name="i-lucide-chevron-left" class="size-3.5" />
            </button>
            <span class="tabular-nums">{{ qIndex + 1 }} / {{ queries.length }}</span>
            <button type="button" class="rkl-icon grid size-6 place-items-center rounded-md" aria-label="Next question" @click="stepQuery(1)">
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">
      {{ announce }}
    </p>
  </section>
</template>

<style>
.rkl {
  --rkl-focus: rgb(0 96 226 / 0.7);
  --rkl-bg: #fff;
  --rkl-tray: rgb(0 0 0 / 0.03);
  --rkl-tray-ring: rgb(0 0 0 / 0.08);
  --rkl-kept: #fff;
  --rkl-strong: #000;
  --rkl-text: rgb(0 0 0 / 0.88);
  --rkl-muted: rgb(0 0 0 / 0.61);
  --rkl-dimmed: rgb(0 0 0 / 0.45);
  --rkl-faint: rgb(0 0 0 / 0.3);
  --rkl-hover: rgb(0 0 0 / 0.04);
  --rkl-track-bg: rgb(0 0 0 / 0.05);
  --rkl-sim-bg: rgb(0 0 0 / 0.05);
  --rkl-sim-ring: rgb(0 0 0 / 0.1);
  --rkl-rel: rgb(1 144 254 / 0.12);
  --rkl-rel-ring: rgb(1 144 254 / 0.4);
  --rkl-blue: rgb(0 108 207);
  --rkl-blue-bg: rgb(1 140 247 / 0.098);
  --rkl-agent: rgb(0 96 226 / 0.78);
  --rkl-source: #8e8e93;
  --rkl-ring: rgb(1 144 254 / 0.7);
  --rkl-wire: rgb(0 108 207 / 0.55);
  --rkl-end-bg: #fff;
  --rkl-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  -webkit-font-smoothing: antialiased;
}
:where(.dark, [data-theme="dark"]) .rkl {
  --rkl-focus: rgb(77 141 255 / 0.8);
  --rkl-bg: #1c1c1e;
  --rkl-tray: rgb(255 255 255 / 0.04);
  --rkl-tray-ring: rgb(255 255 255 / 0.14);
  --rkl-kept: #1c1c1e;
  --rkl-end-bg: #252527;
  --rkl-strong: #fff;
  --rkl-text: rgb(255 255 255 / 0.9);
  --rkl-muted: rgb(255 255 255 / 0.62);
  --rkl-dimmed: rgb(255 255 255 / 0.46);
  --rkl-faint: rgb(255 255 255 / 0.3);
  --rkl-hover: rgb(255 255 255 / 0.04);
  --rkl-track-bg: rgb(255 255 255 / 0.07);
  --rkl-sim-bg: rgb(255 255 255 / 0.08);
  --rkl-sim-ring: rgb(255 255 255 / 0.16);
  --rkl-rel: rgb(79 176 254 / 0.2);
  --rkl-rel-ring: rgb(79 176 254 / 0.5);
  --rkl-blue: rgb(79 176 254);
  --rkl-blue-bg: rgb(79 176 254 / 0.14);
  --rkl-agent: rgb(77 141 255 / 0.85);
  --rkl-ring: rgb(79 176 254 / 0.8);
  --rkl-wire: rgb(79 176 254 / 0.55);
  --rkl-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
}

.rkl-card { background: var(--rkl-bg); box-shadow: var(--rkl-shadow); }
.rkl-raised { background: var(--rkl-bg); box-shadow: var(--rkl-shadow); }
.rkl-tray { background: var(--rkl-tray); box-shadow: inset 0 0 0 0.5px var(--rkl-tray-ring); }
.rkl-pill { transition: color 200ms ease, background-color 200ms ease; }
.rkl-pill[data-tone="blue"] { background: var(--rkl-blue-bg); color: var(--rkl-blue); }
.rkl-pill[data-tone="gray"] { background: var(--rkl-track-bg); color: var(--rkl-muted); }
.rkl-icon { color: var(--rkl-dimmed); outline: none; transition: background-color 150ms ease; }
.rkl-icon:hover { background: var(--rkl-hover); }
.rkl-icon:focus-visible { outline: 2px solid var(--rkl-focus); outline-offset: 2px; }

.rkl-scroll[data-fade] { mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent); }
.rkl-list { outline: none; }

/* Glide is a spring-like ease-out with a long tail; snap is a critically damped spring */
.rkl {
  --rkl-glide: cubic-bezier(0.3, 0.6, 0.35, 1);
  --rkl-snap: cubic-bezier(0.3, 0.4, 0.35, 1);
}
@supports (transition-timing-function: linear(0, 1)) {
  .rkl {
    --rkl-glide: linear(0, 0.08, 0.165, 0.251, 0.341, 0.432, 0.521, 0.603, 0.676, 0.737, 0.786, 0.827, 0.859, 0.886, 0.908, 0.926, 0.94, 0.952, 0.963, 0.971, 0.978, 0.984, 0.988, 0.992, 0.994, 0.997, 0.998, 1);
    --rkl-snap: linear(0, 0.065, 0.2, 0.35, 0.49, 0.61, 0.71, 0.78, 0.84, 0.885, 0.917, 0.941, 0.958, 0.97, 0.979, 0.985, 0.99, 0.994, 1);
  }
}
.rkl-row {
  outline: none;
  transition: transform 700ms var(--rkl-glide), opacity 320ms ease, background-color 320ms ease, box-shadow 320ms ease;
}
.rkl-row[data-reading] { background: color-mix(in srgb, var(--rkl-kept) 60%, transparent); }
.rkl-row[data-kept] { background: var(--rkl-kept); box-shadow: var(--rkl-shadow); }
.rkl-row[data-faded] { opacity: 0.55; }
.rkl-row:focus-visible { outline: 2px solid var(--rkl-focus); outline-offset: -2px; }

.rkl-track { background: var(--rkl-track-bg); }
.rkl-bar {
  background: var(--rkl-sim-bg);
  box-shadow: inset 0 0 0 0.5px var(--rkl-sim-ring);
  transition: width 450ms var(--rkl-snap), background-color 240ms ease, box-shadow 240ms ease;
}
.rkl-bar[data-tone="rel"] { background: var(--rkl-rel); box-shadow: inset 0 0 0 0.5px var(--rkl-rel-ring); }
.rkl-move { animation: rkl-rise 320ms ease-out 220ms backwards; }

.rkl-end {
  width: 5px;
  height: 5px;
  flex: none;
  border-radius: 1px;
  background: var(--rkl-end-bg);
  box-shadow: inset 0 0 0 1px var(--rkl-wire);
}
.rkl-wire--l { background: linear-gradient(to right, transparent, var(--rkl-wire)); }
.rkl-wire--r { background: linear-gradient(to right, var(--rkl-wire), transparent); }
.rkl-line { animation: rkl-fade 280ms cubic-bezier(0.5, 1, 0.89, 1) 385ms backwards; }

.rkl-pager {
  grid-template-rows: 0fr;
  margin-top: 0;
  opacity: 0;
  transition: grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), margin-top 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease 60ms;
}
.rkl-pager[data-open] { grid-template-rows: 1fr; margin-top: 4px; opacity: 1; }

.rkl-q-enter-active, .rkl-list-enter-active { transition: opacity 380ms ease 110ms, transform 380ms ease 110ms; }
.rkl-q-leave-active, .rkl-list-leave-active { transition: opacity 260ms ease, transform 260ms ease; }
.rkl-q-enter-from { opacity: 0; transform: translateY(6px); }
.rkl-q-leave-to { opacity: 0; transform: translateY(-6px); }
.rkl-list-leave-active { position: absolute; inset: 2px 2px auto; }
.rkl-list-enter-from { opacity: 0; transform: translateY(6px); }
.rkl-list-leave-to { opacity: 0; transform: translateY(-6px); }
.rkl-num-enter-active, .rkl-num-leave-active { transition: opacity 120ms ease, filter 120ms ease, transform 120ms ease; }
.rkl-num-enter-from { opacity: 0; filter: blur(4px); transform: translateY(4px); }
.rkl-num-leave-to { opacity: 0; filter: blur(4px); transform: translateY(-4px); }

@keyframes rkl-fade { from { opacity: 0; } }
@keyframes rkl-rise { from { opacity: 0; transform: translateY(6px); filter: blur(6px); } }
@media (prefers-reduced-motion: reduce) {
  .rkl-row, .rkl-bar { transition: none; }
  .rkl-line, .rkl-move { animation: none; }
  .rkl-pager { transition: none; }
  .rkl-q-enter-active, .rkl-q-leave-active, .rkl-list-enter-active, .rkl-list-leave-active, .rkl-num-enter-active, .rkl-num-leave-active { transition: none; }
}
</style>
