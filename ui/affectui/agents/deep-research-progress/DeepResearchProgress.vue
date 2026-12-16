<script lang="ts">
import type { Component } from 'vue'

export type ResearchSourceStatus = 'queued' | 'reading' | 'read' | 'skipped'
export type ResearchSectionStatus = 'queued' | 'writing' | 'done'
export interface ResearchSource {
  id: string
  title: string
  domain: string
  /** A small mark drawn on a white tile: an Iconify name or a component */
  logo?: Component | string
  /** The logo is a whole app icon with its own background – it fills the tile */
  full?: boolean
  /** Without a logo: the domain's first letter, white on this color; with an Iconify logo: its color */
  color?: string
  status: ResearchSourceStatus
  quote?: string
  /** Part of the quote to highlight */
  mark?: string
  /** Ids of the sections it feeds */
  sections?: string[]
}
export interface ResearchSection {
  id: string
  title: string
  status: ResearchSectionStatus
  summary?: string
  words?: number
  /** Source ids */
  cites?: string[]
  /** Shows the Deeper tag */
  deeper?: boolean
}
export interface ResearchAgent { id: string, name: string, model?: string, logo?: Component | string }

function clock(s: number) {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
const num = (n: number) => Math.round(n).toLocaleString('en-US')
const ROW = 36
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import AgentMark from './AgentMark.vue'

export interface DeepResearchProgressProps {
  /** What the agent was asked – names the region for screen readers */
  question: string
  sources: ResearchSource[]
  sections: ResearchSection[]
  agent: ResearchAgent
  /** Seconds since it started – shown as a clock while it runs */
  elapsed?: number
  status?: 'running' | 'done' | 'stopped'
  /** Shows Stop while it runs */
  onStop?: () => void
  /** Shows Dig deeper on every section that isn't done */
  onDeeper?: (sectionId: string) => void
  /** Shows Open report in the footer when it's done */
  onOpen?: () => void
  /** The source list never shows fewer rows than this (or than it has) */
  rows?: number
}

const props = withDefaults(defineProps<DeepResearchProgressProps>(), {
  elapsed: undefined,
  status: 'running',
  rows: 4,
})

const uid = useId()
const running = computed(() => props.status === 'running')
const srcById = computed(() => new Map(props.sources.map(s => [s.id, s])))
const reading = computed(() => (running.value ? props.sources.find(s => s.status === 'reading') ?? null : null))
const writing = computed(() => props.sections.find(s => s.status === 'writing') ?? null)
const target = computed(() => {
  const r = reading.value
  if (!r) return null
  const ids = r.sections ?? []
  return props.sections.find(s => ids.includes(s.id) && s.status !== 'done') ?? null
})

// Totals, rolled up
const found = computed(() => props.sources.filter(s => s.status !== 'skipped').length)
const readCount = computed(() => props.sources.filter(s => s.status === 'read').length)
const citeCount = computed(() => props.sections.reduce((n, s) => n + (s.cites?.length ?? 0), 0))
const wordCount = computed(() => props.sections.reduce((n, s) => n + (s.words ?? 0), 0))
const doneCount = computed(() => props.sections.filter(s => s.status === 'done').length)

const reduced = ref(false)
const shown = reactive({ read: readCount.value, cites: citeCount.value, words: wordCount.value })
const sectionWords = reactive<Record<string, number>>(Object.fromEntries(props.sections.map(s => [s.id, s.words ?? 0])))
const frames = new Map<string, number>()
function roll(key: string, from: number, to: number, set: (v: number) => void) {
  cancelAnimationFrame(frames.get(key) ?? 0)
  if (reduced.value || typeof window === 'undefined' || from === to) return set(to)
  const t0 = performance.now()
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / 600)
    set(from + (to - from) * (1 - (1 - k) ** 3))
    if (k < 1) frames.set(key, requestAnimationFrame(step))
  }
  frames.set(key, requestAnimationFrame(step))
}
watch(readCount, (v, o) => roll('read', o, v, x => (shown.read = x)))
watch(citeCount, (v, o) => roll('cites', o, v, x => (shown.cites = x)))
watch(wordCount, (v, o) => roll('words', o, v, x => (shown.words = x)))
watch(() => props.sections.map(s => [s.id, s.words ?? 0] as const), (list) => {
  for (const [id, w] of list) roll(`w-${id}`, sectionWords[id] ?? 0, w, x => (sectionWords[id] = x))
}, { deep: true })

// Source list – as tall as the report, scrolls inside, keeps the reading source in view
const body = ref<HTMLElement>()
const list = ref<HTMLElement>()
const more = ref(false)
const listMin = computed(() => Math.min(props.rows, props.sources.length) * ROW)
function onScroll() {
  const el = list.value
  if (!el) return
  more.value = el.scrollTop + el.clientHeight < el.scrollHeight - 2
  measure()
}
watch(() => reading.value?.id, async (id) => {
  await nextTick()
  const el = list.value
  const row = id ? el?.querySelector<HTMLElement>(`[data-src="${id}"]`) : null
  if (!el || !row) return
  const top = row.offsetTop
  if (top < el.scrollTop + ROW * 0.5 || top + ROW > el.scrollTop + el.clientHeight - ROW) {
    el.scrollTo({ top: top + ROW / 2 - el.clientHeight / 2, behavior: reduced.value ? 'auto' : 'smooth' })
  }
})

// The line from the reading source to the section it feeds
const line = ref<{ d: string, sx: number, sy: number, ex: number, ey: number } | null>(null)
function measure() {
  const b = body.value
  const l = list.value
  const r = reading.value
  const t = target.value
  if (!b || !l || !r || !t) {
    line.value = null
    return
  }
  const row = l.querySelector<HTMLElement>(`[data-src="${r.id}"]`)
  const card = b.querySelector<HTMLElement>(`[data-sec="${t.id}"]`)
  if (!row || !card) {
    line.value = null
    return
  }
  const br = b.getBoundingClientRect()
  const lr = l.getBoundingClientRect()
  const rr = row.getBoundingClientRect()
  const cr = card.getBoundingClientRect()
  if (cr.left < lr.right + 12) {
    line.value = null
    return
  }
  const sy = Math.min(Math.max(rr.top + rr.height / 2, lr.top + 6), lr.bottom - 6) - br.top
  const sx = lr.right - br.left + 8
  const ex = cr.left - br.left
  const ey = cr.top + 21 - br.top
  const xm = Math.round((sx + ex) / 2)
  const dy = ey - sy
  const rad = Math.min(6, Math.abs(dy) / 2)
  const s = Math.sign(dy)
  const d = rad < 0.5
    ? `M${sx},${sy} H${ex}`
    : `M${sx},${sy} H${xm - rad} Q${xm},${sy} ${xm},${sy + s * rad} V${ey - s * rad} Q${xm},${ey} ${xm + rad},${ey} H${ex}`
  line.value = { d, sx, sy, ex, ey }
}
watch(() => [reading.value?.id, target.value?.id, props.sections.length, props.sources.length], () => nextTick(measure))
let ro: ResizeObserver | undefined
let raf = 0
// The list may still glide after a scroll request – follow it for a moment
function follow(ms = 700) {
  const until = performance.now() + ms
  cancelAnimationFrame(raf)
  const step = () => {
    measure()
    if (performance.now() < until) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}
watch(() => reading.value?.id, () => nextTick(() => follow()))

// The source card – hover, or the keyboard
const active = ref<number | null>(null)
const pinned = ref(false)
const hovered = ref<number | null>(null)
const cardIndex = computed(() => hovered.value ?? (pinned.value || listFocused.value ? active.value : null))
const cardSource = computed(() => (cardIndex.value == null ? null : props.sources[cardIndex.value] ?? null))
const cardTop = ref(0)
const listFocused = ref(false)
watch(cardIndex, () => nextTick(() => {
  const b = body.value
  const s = cardSource.value
  const row = s ? list.value?.querySelector<HTMLElement>(`[data-src="${s.id}"]`) : null
  if (!b || !row) return
  const top = row.getBoundingClientRect().top - b.getBoundingClientRect().top
  cardTop.value = Math.max(0, Math.min(top - 4, b.clientHeight - 150))
}))
function onListKey(e: KeyboardEvent) {
  const n = props.sources.length
  if (!n) return
  const k = active.value ?? -1
  let next = k
  if (e.key === 'ArrowDown') next = Math.min(n - 1, k + 1)
  else if (e.key === 'ArrowUp') next = Math.max(0, k < 0 ? 0 : k - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (active.value == null) active.value = 0
    pinned.value = !pinned.value
    return
  }
  else if (e.key === 'Escape') {
    if (pinned.value || active.value != null) e.preventDefault()
    pinned.value = false
    active.value = null
    return
  }
  else return
  e.preventDefault()
  active.value = next
  nextTick(() => list.value?.querySelector(`#${CSS.escape(`${uid}-o-${next}`)}`)?.scrollIntoView({ block: 'nearest' }))
}
function quoteParts(s: ResearchSource) {
  const q = s.quote ?? ''
  const i = s.mark ? q.indexOf(s.mark) : -1
  return i < 0 ? [q, '', ''] : [q.slice(0, i), s.mark!, q.slice(i + s.mark!.length)]
}
const sectionTitle = (id: string) => {
  const i = props.sections.findIndex(s => s.id === id)
  return i < 0 ? id : `${i + 1} · ${props.sections[i]!.title}`
}

// Clock and live text
const announce = computed(() => {
  if (props.status === 'done') return 'The report is ready'
  if (props.status === 'stopped') return 'Research stopped'
  if (reading.value) return `Reading ${reading.value.title}`
  if (writing.value) return `Writing ${writing.value.title}`
  return ''
})
const statusLabel = (s: ResearchSource) => ({ queued: 'queued', reading: 'reading now', read: 'read', skipped: 'skipped' })[s.status]

// Cite stacks – the newest three, older ones counted
function stack(sec: ResearchSection) {
  const ids = (sec.cites ?? []).filter(id => srcById.value.has(id))
  return { shown: ids.slice(-3).map(id => srcById.value.get(id)!), rest: Math.max(0, ids.length - 3), total: ids.length }
}

// Footer ring
const ringC = 2 * Math.PI * 7
const ringDash = computed(() => `${(props.sections.length ? doneCount.value / props.sections.length : 0) * ringC} ${ringC}`)

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  onScroll()
  measure()
  if (body.value) {
    ro = new ResizeObserver(() => {
      onScroll()
      measure()
    })
    ro.observe(body.value)
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
  frames.forEach(f => cancelAnimationFrame(f))
})
</script>

<template>
  <section
    class="drp @container w-full min-w-0 rounded-[14px] bg-default text-[13px] text-default ring ring-default"
    :data-status="status"
    role="region"
    :aria-label="`Deep research: ${question}`"
  >
    <!-- Header -->
    <header class="flex h-[42px] items-end gap-2.5 ps-5 pe-3.5">
      <div class="flex h-7 min-w-0 flex-1 items-center gap-2.5">
        <AgentMark :id="agent.id" :size="12" :full="running" :working="running" />
        <span class="truncate text-[13px] leading-5 font-medium text-highlighted">{{ agent.name }}</span>
        <span v-if="agent.model" class="drp-model">
          <UIcon v-if="typeof agent.logo === 'string'" :name="agent.logo" class="size-3 shrink-0" />
          <component :is="agent.logo" v-else-if="agent.logo" class="size-3 shrink-0" />
          <span class="truncate">{{ agent.model }}</span>
        </span>
      </div>
      <div class="flex h-7 shrink-0 items-center gap-2.5">
        <span v-if="status === 'done'" class="drp-ready">Ready</span>
        <span v-else-if="status === 'stopped'" class="text-[12px] text-muted">Stopped</span>
        <span v-else-if="elapsed != null" class="text-[12px] text-muted tabular-nums" :aria-label="`Elapsed ${clock(elapsed)}`">{{ clock(elapsed) }}</span>
        <button v-if="onStop && running" type="button" class="drp-stop" @click="onStop()">
          <span class="drp-stop-sq" aria-hidden="true" />Stop
        </button>
      </div>
    </header>

    <!-- Sources and report -->
    <div ref="body" class="drp-body relative grid ps-3.5 pe-3.5 pt-[13px] pb-2.5">
      <div class="drp-src flex min-w-0 flex-col">
        <div class="flex h-5 items-center justify-between ps-1.5 pe-[5px]">
          <span :id="`${uid}-s`" class="text-[12px] text-muted">Sources</span>
          <span v-if="reading" class="drp-reading">Reading</span>
        </div>
        <div class="relative mt-px flex-1" :style="{ minHeight: `${listMin}px` }">
          <ul
            ref="list"
            role="listbox"
            tabindex="0"
            class="drp-list absolute inset-0 m-0 list-none overflow-y-auto p-0"
            :data-more="more || undefined"
            :aria-labelledby="`${uid}-s`"
            :aria-activedescendant="active != null ? `${uid}-o-${active}` : undefined"
            @scroll.passive="onScroll"
            @keydown="onListKey"
            @focus="listFocused = true"
            @blur="listFocused = false; pinned = false"
            @pointerleave="hovered = null"
          >
            <li
              v-for="(s, i) in sources"
              :id="`${uid}-o-${i}`"
              :key="s.id"
              role="option"
              class="drp-row"
              :data-src="s.id"
              :data-status="s.status"
              :data-active="active === i && listFocused ? '' : undefined"
              :aria-selected="active === i"
              :aria-label="`${s.title}, ${s.domain}, ${statusLabel(s)}`"
              @pointerenter="hovered = i"
            >
              <span class="drp-tile" :data-full="s.full || undefined" :style="!s.logo && s.color ? { background: s.color, color: '#fff' } : undefined">
                <UIcon v-if="typeof s.logo === 'string'" :name="s.logo" :class="s.full ? 'size-full' : 'size-3.5'" :style="s.color ? { color: s.color } : undefined" />
                <component :is="s.logo" v-else-if="s.logo" :class="s.full ? 'size-full' : 'size-3.5'" />
                <span v-else class="text-xs font-semibold uppercase">{{ s.domain.slice(0, 1) }}</span>
              </span>
              <span class="drp-row-text grid min-w-0 flex-1">
                <span class="truncate leading-[15px] text-highlighted" :class="s.status === 'skipped' && 'line-through'">{{ s.title }}</span>
                <span class="truncate text-[11.5px] leading-[15px] text-muted">{{ s.domain }}</span>
              </span>
              <span class="flex w-14 shrink-0 justify-end" aria-hidden="true">
                <UIcon v-if="s.status === 'read'" name="i-lucide-check" class="drp-check size-3" />
                <span v-else-if="s.status === 'reading'" class="drp-spin" />
                <span v-else-if="s.status === 'skipped'" class="text-[12px] text-dimmed">Skipped</span>
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div class="min-w-0">
        <div class="flex h-5 items-center gap-1.5 ps-2 text-[12px] text-muted">
          <UIcon name="i-lucide-file-text" class="size-3.5" />
          <span>Report</span>
        </div>
        <ol class="m-0 mt-[7px] grid list-none gap-1.5 p-0">
          <li
            v-for="(sec, i) in sections"
            :key="sec.id"
            class="drp-sec"
            :data-sec="sec.id"
            :data-status="sec.status"
          >
            <span class="drp-sec-icon" aria-hidden="true">
              <span v-if="sec.status === 'done'" class="drp-done"><UIcon name="i-lucide-check" class="size-3" /></span>
              <span v-else-if="sec.status === 'writing'" class="drp-spin" />
              <svg v-else viewBox="0 0 14 14" class="size-3.5 text-dimmed"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.4 2.3" /></svg>
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <p class="m-0 flex min-w-0 flex-1 items-center gap-1.5 text-[13px] leading-5">
                  <span class="text-dimmed tabular-nums">{{ i + 1 }}</span>
                  <span class="truncate font-medium text-highlighted">{{ sec.title }}</span>
                  <span v-if="sec.deeper" class="drp-deeper">Deeper</span>
                </p>
                <span v-if="sec.words" class="drp-words shrink-0 text-[12px] leading-5 text-muted tabular-nums">{{ num(sectionWords[sec.id] ?? sec.words) }} words</span>
                <button v-if="onDeeper && sec.status !== 'done'" type="button" class="drp-dig" @click="onDeeper(sec.id)">
                  <UIcon name="i-lucide-telescope" class="size-3.5" />Dig deeper
                </button>
              </div>
              <div class="mt-px flex h-5 items-center gap-2">
                <p class="m-0 min-w-0 flex-1 truncate text-[12px] leading-[18px]" :class="sec.status === 'queued' && !sec.summary ? 'text-dimmed' : 'text-muted'">
                  {{ sec.status === 'done' ? sec.summary : sec.status === 'writing' ? 'Writing…' : 'Waiting for sources' }}
                </p>
                <span v-if="stack(sec).total" class="flex shrink-0 items-center" :aria-label="`${stack(sec).total} citation${stack(sec).total === 1 ? '' : 's'}`" role="img">
                  <span class="flex">
                    <span v-for="c in stack(sec).shown" :key="c.id" class="drp-tile drp-cite" :data-full="c.full || undefined" :style="!c.logo && c.color ? { background: c.color, color: '#fff' } : undefined">
                      <UIcon v-if="typeof c.logo === 'string'" :name="c.logo" :class="c.full ? 'size-full' : 'size-[11px]'" :style="c.color ? { color: c.color } : undefined" />
                      <component :is="c.logo" v-else-if="c.logo" :class="c.full ? 'size-full' : 'size-[11px]'" />
                      <span v-else class="text-[9px] font-semibold uppercase">{{ c.domain.slice(0, 1) }}</span>
                    </span>
                  </span>
                  <span v-if="stack(sec).rest" class="ms-1.5 text-[11.5px] text-muted tabular-nums">+{{ stack(sec).rest }}</span>
                </span>
              </div>
            </div>
          </li>
        </ol>
      </div>

      <!-- The line -->
      <svg v-if="line && running" class="drp-line pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <path :d="line.d" class="drp-path" />
        <path :d="line.d" class="drp-glow" pathLength="100" />
        <circle :cx="line.sx" :cy="line.sy" r="3.5" class="drp-end" />
        <circle :cx="line.ex" :cy="line.ey" r="3.5" class="drp-end" />
      </svg>

      <!-- The source card -->
      <Transition name="drp-card">
        <div
          v-if="cardSource"
          class="drp-card pointer-events-none absolute z-10 w-[268px] rounded-xl bg-default p-3 ring ring-default"
          :style="{ top: `${cardTop}px` }"
        >
          <div class="flex items-center gap-2">
            <span class="drp-tile drp-cite" :data-full="cardSource.full || undefined" :style="!cardSource.logo && cardSource.color ? { background: cardSource.color, color: '#fff' } : undefined">
              <UIcon v-if="typeof cardSource.logo === 'string'" :name="cardSource.logo" :class="cardSource.full ? 'size-full' : 'size-[11px]'" :style="cardSource.color ? { color: cardSource.color } : undefined" />
              <component :is="cardSource.logo" v-else-if="cardSource.logo" :class="cardSource.full ? 'size-full' : 'size-[11px]'" />
              <span v-else class="text-[9px] font-semibold uppercase">{{ cardSource.domain.slice(0, 1) }}</span>
            </span>
            <span class="min-w-0 flex-1 truncate text-[12px] text-muted">{{ cardSource.domain }}</span>
            <span class="shrink-0 text-xs text-dimmed">{{ statusLabel(cardSource) }}</span>
          </div>
          <p class="m-0 mt-1.5 font-medium text-highlighted">
            {{ cardSource.title }}
          </p>
          <blockquote v-if="cardSource.quote" class="m-0 mt-1.5 border-s-2 border-default ps-2.5 text-[12px] text-toned">
            {{ quoteParts(cardSource)[0] }}<mark class="drp-mark">{{ quoteParts(cardSource)[1] }}</mark>{{ quoteParts(cardSource)[2] }}
          </blockquote>
          <p v-if="cardSource.sections?.length" class="m-0 mt-2 text-xs text-muted">
            Feeds {{ cardSource.sections.map(sectionTitle).join(', ') }}
          </p>
        </div>
      </Transition>
    </div>

    <!-- Footer -->
    <footer class="drp-foot flex h-14 items-center gap-6 border-t text-[12px] leading-5 border-default ps-5 pe-3.5">
      <span class="flex items-center gap-2">
        <UIcon name="i-lucide-globe" class="size-4 shrink-0 text-muted" />
        <span class="drp-foot-word text-muted">Sources</span>
        <span class="text-[13px] tabular-nums"><span class="font-medium text-highlighted">{{ num(shown.read) }}</span><span class="text-muted"> / {{ found }}</span></span>
      </span>
      <span class="flex items-center gap-2">
        <UIcon name="i-lucide-quote" class="size-4 shrink-0 text-muted" />
        <span class="drp-foot-word text-muted">Citations</span>
        <span class="text-[13px] font-medium text-highlighted tabular-nums">{{ num(shown.cites) }}</span>
      </span>
      <span class="flex items-center gap-2">
        <UIcon name="i-lucide-text" class="size-4 shrink-0 text-muted" />
        <span class="drp-foot-word text-muted">Words</span>
        <span class="text-[13px] font-medium text-highlighted tabular-nums">{{ num(shown.words) }}</span>
      </span>
      <span class="ms-auto flex shrink-0 items-center gap-2">
        <UButton v-if="status === 'done' && onOpen" label="Open report" trailing-icon="i-lucide-arrow-right" color="neutral" variant="outline" size="sm" @click="onOpen()" />
        <template v-else>
          <svg viewBox="0 0 18 18" class="drp-ring size-[18px]" role="img" :aria-label="`${doneCount} of ${sections.length} sections written`">
            <circle cx="9" cy="9" r="7" fill="none" stroke="var(--ui-border)" stroke-width="2" />
            <circle cx="9" cy="9" r="7" fill="none" stroke="var(--drp-blue)" stroke-width="2" stroke-linecap="round" :stroke-dasharray="ringDash" transform="rotate(-90 9 9)" class="drp-ring-arc" />
          </svg>
          <span aria-hidden="true"><span class="text-[13px] font-medium text-highlighted tabular-nums">{{ doneCount }}/{{ sections.length }}</span> <span class="text-muted">sections</span></span>
        </template>
      </span>
    </footer>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </section>
</template>

<style>
.drp {
  --drp-blue: #3581e8;
  --drp-blue-text: #0060e2;
  --drp-blue-soft: #f0f6fd;
  --drp-writing: #f7fafe;
  --drp-writing-ring: #c0d8f8;
  --drp-green: #346e4c;
  --drp-green-soft: #e5f6ec;
}
.dark .drp {
  --drp-blue: #467dde;
  --drp-blue-text: #8ab4ff;
  --drp-blue-soft: #222a39;
  --drp-writing: #1e2025;
  --drp-writing-ring: #283a5b;
  --drp-green: #77d09c;
  --drp-green-soft: #283b32;
}
.drp-body { grid-template-columns: minmax(0, 300fr) minmax(0, 391fr); column-gap: 37px; }
.drp-model {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 21px;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-toned);
  font-size: 12px;
}
.drp-ready { color: var(--drp-green); }
.drp-stop {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  height: 28px;
  padding: 0 11px 0 13px;
  border-radius: 8px;
  color: var(--ui-text-highlighted);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.05);
  cursor: pointer;
  transition: background-color 150ms ease, transform 150ms ease;
}
.drp-stop:hover { background: var(--ui-bg-elevated); }
.drp-stop:active { transform: scale(0.97); }
.drp-stop-sq { width: 7px; height: 7px; border-radius: 1.5px; background: currentColor; }
.drp-reading {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 5px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  color: var(--drp-blue-text);
  background: var(--drp-blue-soft);
}

.drp-list { outline: none; scrollbar-width: none; }
.drp-list::-webkit-scrollbar { display: none; }
.drp-list[data-more] { mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent); }
.drp-list:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; border-radius: 8px; }
.drp-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 8px 0 6px;
  border-radius: 8px;
  overflow: hidden;
}
.drp-row[data-status='queued'] .drp-row-text,
.drp-row[data-status='queued'] .drp-tile,
.drp-row[data-status='skipped'] .drp-row-text,
.drp-row[data-status='skipped'] .drp-tile { opacity: 0.5; }
.drp-row[data-status='reading'] { background: var(--drp-blue-soft); }
.drp-row[data-active] { box-shadow: inset 0 0 0 1.5px var(--drp-writing-ring); }
.drp-row[data-status='reading']::after,
.drp-sec[data-status='writing']::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.55) 50%, transparent 70%);
  transform: translateX(-100%);
  animation: drp-shimmer 1.8s ease-in-out infinite;
  pointer-events: none;
}
.dark .drp-row[data-status='reading']::after,
.dark .drp-sec[data-status='writing']::after { background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.05) 50%, transparent 70%); }

.drp-tile {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  overflow: hidden;
  background: #fff;
  color: #555;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06);
}
.drp-tile[data-full] { box-shadow: none; background: transparent; }
.drp-check { color: var(--drp-green); }
.drp-spin {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 1.5px solid color-mix(in srgb, var(--drp-blue) 22%, transparent);
  border-top-color: var(--drp-blue);
  animation: drp-spin 1s linear infinite;
}

.drp-sec {
  position: relative;
  display: flex;
  gap: 6px;
  padding: 10px 10px 10px 14px;
  border-radius: 12px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  overflow: hidden;
  transition: background-color 240ms ease, box-shadow 240ms ease;
}
.drp-sec[data-status='writing'] { background: var(--drp-writing); box-shadow: 0 0 0 1px var(--drp-writing-ring); }
.drp-sec-icon { display: grid; place-items: center; width: 18px; height: 20px; flex: none; }
.drp-done {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: var(--drp-green-soft);
  color: var(--drp-green);
  animation: drp-pop 280ms cubic-bezier(0.22, 1, 0.36, 1);
}
.drp-deeper {
  flex: none;
  padding: 0 5px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 18px;
  color: var(--drp-blue-text);
  background: var(--drp-blue-soft);
}
.drp-dig {
  display: none;
  flex: none;
  align-items: center;
  gap: 5px;
  height: 22px;
  margin: -1px 0;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--ui-text-highlighted);
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  cursor: pointer;
}
.drp-dig:hover { background: var(--ui-bg-elevated); }
.drp-sec:hover .drp-dig, .drp-sec:focus-within .drp-dig { display: inline-flex; }
.drp-sec:hover:has(.drp-dig) .drp-words, .drp-sec:focus-within:has(.drp-dig) .drp-words { display: none; }
.drp-dig:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.drp-cite {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  margin-left: -4px;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.1), 0 0 0 2px var(--ui-bg);
  animation: drp-drop 460ms cubic-bezier(0.22, 1, 0.36, 1);
}
.drp-cite:first-child { margin-left: 0; }
.drp-cite[data-full] { box-shadow: 0 0 0 2px var(--ui-bg); }
.drp-sec[data-status='writing'] .drp-cite { box-shadow: 0 0 0 1px rgb(0 0 0 / 0.1), 0 0 0 2px var(--drp-writing); }

.drp-path { fill: none; stroke: var(--drp-blue); stroke-width: 1.5; }
.drp-glow {
  fill: none;
  stroke: #fff;
  stroke-opacity: 0.85;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-dasharray: 10 100;
  animation: drp-run 1.4s linear infinite;
}
.dark .drp-glow { stroke: #bcd5ff; }
.drp-end { fill: var(--ui-bg); stroke: var(--drp-blue); stroke-width: 1.5; }

.drp-card { box-shadow: 0 12px 32px -12px rgb(0 0 0 / 0.25); left: calc((100% - 28px - 37px) * 300 / 691 + 14px + 8px); }
.drp-mark { background: var(--drp-blue-soft); color: var(--drp-blue-text); border-radius: 3px; padding: 0 2px; }
.drp-card-enter-active, .drp-card-leave-active { transition: opacity 140ms ease, transform 140ms ease; }
.drp-card-enter-from, .drp-card-leave-to { opacity: 0; transform: translateX(-4px); }
.drp-ring-arc { transition: stroke-dasharray 500ms cubic-bezier(0.22, 1, 0.36, 1); }

@container (max-width: 600px) {
  .drp-foot-word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .drp-foot { gap: 14px; }
}
@container (max-width: 560px) {
  .drp-body { grid-template-columns: minmax(0, 1fr); row-gap: 14px; }
  .drp-dig { display: inline-flex; }
  .drp-words { display: none; }
  .drp-card { left: 22px; }
}

.drp[data-status='stopped'] *, .drp[data-status='stopped'] *::after { animation: none !important; }
@keyframes drp-spin { to { transform: rotate(360deg); } }
@keyframes drp-shimmer { to { transform: translateX(100%); } }
@keyframes drp-run { from { stroke-dashoffset: 110; } to { stroke-dashoffset: 0; } }
@keyframes drp-drop { from { opacity: 0; transform: translateY(-10px) scale(0.6); } }
@keyframes drp-pop { from { opacity: 0; transform: scale(0.4); } }
@media (prefers-reduced-motion: reduce) {
  .drp *, .drp *::after { animation: none !important; transition: none !important; }
}
</style>
