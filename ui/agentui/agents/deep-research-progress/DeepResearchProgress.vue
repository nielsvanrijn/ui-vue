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
import { computed, h, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import { addTicker } from '../../../motion'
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
const rolls = new Map<string, () => void>()
// Draws a rolling number by itself, so the card around it stays as it is
const Count = (p: { of: () => number }) => h('span', num(p.of()))
Count.props = ['of']
function roll(key: string, from: number, to: number, set: (v: number) => void) {
  rolls.get(key)?.()
  if (reduced.value || typeof window === 'undefined' || from === to) return set(to)
  const t0 = performance.now()
  const stop = addTicker((_, t) => {
    const k = Math.min(1, Math.max(0, t - t0) / 600)
    set(Math.round(from + (to - from) * (1 - (1 - k) ** 3)))
    if (k === 1) stop()
  }, 30)
  rolls.set(key, stop)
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
  // Only once the row is (nearly) out of view, then bring it just above the middle
  if (top < el.scrollTop || top > el.scrollTop + el.clientHeight - ROW / 4) {
    el.scrollTo({ top: Math.floor(top - el.clientHeight / 2 - ROW / 4), behavior: reduced.value ? 'auto' : 'smooth' })
  }
})

// The line from the reading source to the section it feeds
interface Line { d: string, sx: number, sy: number, ex: number, ey: number }
const line = shallowRef<Line | null>(null)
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
  const ey = cr.top + 22 - br.top
  const xm = (sx + ex) / 2
  const dy = ey - sy
  const rad = Math.min(6, Math.abs(dy) / 2, xm - sx)
  const s = Math.sign(dy)
  const a = dy > 0 ? 1 : 0
  const d = rad < 0.5
    ? `M${sx},${sy} H${ex}`
    : `M${sx},${sy} H${xm - rad} A${rad},${rad} 0 0 ${a} ${xm},${sy + s * rad} V${ey - s * rad} A${rad},${rad} 0 0 ${1 - a} ${xm + rad},${ey} H${ex}`
  const l0 = line.value
  if (l0?.d !== d || l0.sx !== sx || l0.sy !== sy || l0.ex !== ex || l0.ey !== ey) line.value = { d, sx, sy, ex, ey }
}
watch(() => [reading.value?.id, target.value?.id, props.sections.length, props.sources.length], () => nextTick(measure))
let ro: ResizeObserver | undefined
let settled: ReturnType<typeof setTimeout> | undefined
// While the list glides its scroll events keep the line in place; this is for whatever else still moved
watch(() => reading.value?.id, () => nextTick(() => {
  measure()
  clearTimeout(settled)
  settled = setTimeout(measure, 700)
}))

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
const ringDash = computed(() => `${(props.sections.length ? doneCount.value / props.sections.length : 0) * 100} 100`)
const COMET = [1, 2, 3, 4, 5, 6, 7, 8]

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
  clearTimeout(settled)
  rolls.forEach(stop => stop())
})
</script>


<template>
  <section
    class="drp @container w-full min-w-0 rounded-2xl text-[13px] leading-5"
    :data-status="status"
    role="region"
    :aria-label="`Deep research: ${question}`"
  >
    <!-- Header -->
    <header class="flex items-center gap-2.5 ps-[18px] pe-3.5 pt-3.5">
      <div class="flex h-[22px] min-w-0 flex-1 items-center gap-2">
        <span class="grid size-4 shrink-0 place-items-center">
          <AgentMark :id="agent.id" :size="12" :full="running" :working="running" color="var(--drp-blue)" />
        </span>
        <span class="max-w-full shrink-0 truncate font-medium text-highlighted">{{ agent.name }}</span>
        <span v-if="agent.model" class="drp-model">
          <UIcon v-if="typeof agent.logo === 'string'" :name="agent.logo" class="size-3 shrink-0" />
          <component :is="agent.logo" v-else-if="agent.logo" class="size-3 shrink-0" />
          <span class="truncate">{{ agent.model }}</span>
        </span>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <span v-if="status === 'done'" class="drp-ready">Ready</span>
        <span v-else-if="status === 'stopped'" class="drp-t3 text-[12px]">Stopped</span>
        <span v-else-if="elapsed != null" class="drp-t3 text-[12px] tabular-nums" :aria-label="`Elapsed ${clock(elapsed)}`">{{ clock(elapsed) }}</span>
        <button v-if="onStop && running" type="button" class="drp-btn drp-stop" @click="onStop()">
          <span class="grid size-3 place-items-center" aria-hidden="true"><span class="drp-stop-sq" /></span>Stop
        </button>
      </div>
    </header>

    <!-- Sources and report -->
    <div ref="body" class="drp-body relative grid px-3.5 pt-3 pb-3.5">
      <div class="drp-src flex min-w-0 flex-col">
        <div class="flex h-6 items-center justify-between px-1.5">
          <span :id="`${uid}-s`" class="drp-t3 text-[12px]">Sources</span>
          <span v-if="reading" class="drp-reading">Reading</span>
        </div>
        <div class="relative mt-1 flex-1" :style="{ minHeight: `${listMin}px` }">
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
                <span v-else class="drp-letter">{{ s.domain.slice(0, 1) }}</span>
              </span>
              <span class="grid min-w-0 flex-1">
                <span class="drp-t1 truncate leading-[15px]" :class="{ 'drp-shine': s.status === 'reading', 'line-through': s.status === 'skipped' }"><span class="drp-band"><span class="drp-title">{{ s.title }}</span></span></span>
                <span class="drp-t3 truncate text-[11.5px] leading-[15px]">{{ s.domain }}</span>
              </span>
              <span v-if="s.status === 'skipped'" class="drp-t3 shrink-0 text-[11px] leading-[14px]" aria-hidden="true">Skipped</span>
              <span v-else class="grid size-3.5 shrink-0 place-items-center" aria-hidden="true">
                <UIcon v-if="s.status === 'read'" name="i-lucide-check" class="drp-check size-2.5" />
                <span v-else-if="s.status === 'reading'" class="drp-spin" />
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div class="flex min-w-0 flex-col">
        <div class="drp-t3 flex h-6 items-center gap-1.5 px-1.5 text-[12px]">
          <UIcon name="i-lucide-file-text" class="size-3.5" />
          <span>Report</span>
        </div>
        <ol class="m-0 mt-1 grid list-none grid-cols-1 gap-1.5 p-0">
          <li
            v-for="(sec, i) in sections"
            :key="sec.id"
            class="drp-sec"
            :data-sec="sec.id"
            :data-status="sec.status"
          >
            <span class="grid h-5 w-4 shrink-0 place-items-center" aria-hidden="true">
              <span v-if="sec.status === 'done'" class="drp-done"><UIcon name="i-lucide-check" class="size-2.5" /></span>
              <span v-else-if="sec.status === 'writing'" class="drp-spin" />
              <span v-else class="drp-wait" />
            </span>
            <div class="drp-sec-body min-w-0 flex-1">
              <div class="flex h-5 items-center">
                <p class="m-0 flex min-w-0 flex-1 items-center gap-1.5">
                  <span class="drp-t3 tabular-nums">{{ i + 1 }}</span>
                  <span class="drp-t1 truncate font-medium" :class="sec.status === 'writing' && 'drp-shine'"><span class="drp-band"><span class="drp-title">{{ sec.title }}</span></span></span>
                  <span v-if="sec.deeper" class="drp-deeper">Deeper</span>
                </p>
                <span v-if="sec.words" class="drp-words drp-t3 shrink-0 ps-1.5 text-[12px] tabular-nums"><Count :of="() => sectionWords[sec.id] ?? sec.words!" /> words</span>
                <button v-if="onDeeper && sec.status !== 'done'" type="button" class="drp-dig" aria-label="Dig deeper" title="Dig deeper" @click="onDeeper(sec.id)">
                  <UIcon name="i-lucide-telescope" class="size-2.5" />
                </button>
              </div>
              <div class="mt-px flex h-5 items-center gap-2.5">
                <p class="drp-t3 m-0 min-w-0 flex-1 truncate text-[12px] leading-[18px]">
                  {{ sec.status === 'done' ? sec.summary : sec.status === 'writing' ? 'Writing…' : 'Waiting for sources' }}
                </p>
                <span v-if="stack(sec).total" class="flex shrink-0 items-center" :aria-label="`${stack(sec).total} citation${stack(sec).total === 1 ? '' : 's'}`" role="img">
                  <span v-for="c in stack(sec).shown" :key="c.id" class="drp-cite">
                    <span class="drp-tile" :data-full="c.full || undefined" :style="!c.logo && c.color ? { background: c.color, color: '#fff' } : undefined">
                      <UIcon v-if="typeof c.logo === 'string'" :name="c.logo" :class="c.full ? 'size-full' : 'size-[11px]'" :style="c.color ? { color: c.color } : undefined" />
                      <component :is="c.logo" v-else-if="c.logo" :class="c.full ? 'size-full' : 'size-[11px]'" />
                      <span v-else class="drp-letter text-[9px]">{{ c.domain.slice(0, 1) }}</span>
                    </span>
                  </span>
                  <span v-if="stack(sec).rest" class="drp-t3 ms-1 text-[11.5px] tabular-nums">+{{ stack(sec).rest }}</span>
                </span>
              </div>
            </div>
          </li>
        </ol>
      </div>

      <!-- The line -->
      <svg v-if="line && running" class="pointer-events-none absolute z-[1] inset-0 size-full overflow-visible" aria-hidden="true">
        <path :d="line.d" class="drp-path" />
        <g class="drp-comet">
          <path v-for="k in COMET" :key="k" :d="line.d" pathLength="100" :style="{ '--drp-k': k * 7.5 }" />
        </g>
        <circle :cx="line.sx" :cy="line.sy" r="3.25" class="drp-end" />
        <circle :cx="line.ex" :cy="line.ey" r="3.25" class="drp-end" />
      </svg>

      <!-- The source card -->
      <Transition name="drp-card">
        <div
          v-if="cardSource"
          class="drp-card pointer-events-none absolute z-10 w-[268px] rounded-xl p-3"
          :style="{ top: `${cardTop}px` }"
        >
          <div class="flex items-center gap-2">
            <span class="drp-cite">
              <span class="drp-tile" :data-full="cardSource.full || undefined" :style="!cardSource.logo && cardSource.color ? { background: cardSource.color, color: '#fff' } : undefined">
                <UIcon v-if="typeof cardSource.logo === 'string'" :name="cardSource.logo" :class="cardSource.full ? 'size-full' : 'size-[11px]'" :style="cardSource.color ? { color: cardSource.color } : undefined" />
                <component :is="cardSource.logo" v-else-if="cardSource.logo" :class="cardSource.full ? 'size-full' : 'size-[11px]'" />
                <span v-else class="drp-letter text-[9px]">{{ cardSource.domain.slice(0, 1) }}</span>
              </span>
            </span>
            <span class="drp-t3 min-w-0 flex-1 truncate text-[12px]">{{ cardSource.domain }}</span>
            <span class="drp-t3 shrink-0 text-xs">{{ statusLabel(cardSource) }}</span>
          </div>
          <p class="drp-t1 m-0 mt-1.5 font-medium">
            {{ cardSource.title }}
          </p>
          <blockquote v-if="cardSource.quote" class="m-0 mt-1.5 border-s-2 ps-2.5 text-[12px]" style="border-color: var(--drp-line)">
            {{ quoteParts(cardSource)[0] }}<mark class="drp-hl">{{ quoteParts(cardSource)[1] }}</mark>{{ quoteParts(cardSource)[2] }}
          </blockquote>
          <p v-if="cardSource.sections?.length" class="drp-t3 m-0 mt-2 text-xs">
            Feeds {{ cardSource.sections.map(sectionTitle).join(', ') }}
          </p>
        </div>
      </Transition>
    </div>

    <!-- Footer -->
    <footer class="drp-foot flex h-[52px] items-center justify-between gap-4 ps-[18px] pe-3.5 py-2">
      <div class="flex min-w-0 items-center gap-[18px]">
        <span class="flex items-center gap-1.5">
          <UIcon name="i-hugeicons-globe-02" class="drp-t3 size-3.5 shrink-0" />
          <span class="drp-foot-word text-[12px]">Sources</span>
          <b class="text-[13px] font-medium text-highlighted tabular-nums"><Count :of="() => shown.read" /><span class="drp-t3 font-normal"> / {{ found }}</span></b>
        </span>
        <span class="flex items-center gap-1.5">
          <UIcon name="i-hugeicons-quote-up" class="drp-t3 size-3.5 shrink-0" />
          <span class="drp-foot-word text-[12px]">Citations</span>
          <b class="text-[13px] font-medium text-highlighted tabular-nums"><Count :of="() => shown.cites" /></b>
        </span>
        <span class="flex items-center gap-1.5">
          <UIcon name="i-lucide-text" class="drp-t3 size-3.5 shrink-0" />
          <span class="drp-foot-word text-[12px]">Words</span>
          <b class="text-[13px] font-medium text-highlighted tabular-nums"><Count :of="() => shown.words" /></b>
        </span>
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        <button v-if="status === 'done' && onOpen" type="button" class="drp-btn drp-open" @click="onOpen()">
          Open report
        </button>
        <template v-else>
          <svg viewBox="0 0 16 16" class="size-4" role="img" :aria-label="`${doneCount} of ${sections.length} sections written`">
            <circle cx="8" cy="8" r="6" fill="none" stroke="var(--drp-line)" stroke-width="2" />
            <circle cx="8" cy="8" r="6" fill="none" stroke="var(--drp-blue)" stroke-width="2" stroke-linecap="round" pathLength="100" :stroke-dasharray="ringDash" transform="rotate(-90 8 8)" class="drp-ring-arc" />
          </svg>
          <b class="text-[13px] font-medium text-highlighted tabular-nums" aria-hidden="true">{{ doneCount }}/{{ sections.length }}</b>
          <span class="text-[12px]" aria-hidden="true">sections</span>
        </template>
      </div>
    </footer>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </section>
</template>

<style>
.drp {
  --drp-t1: rgb(0 0 0 / 0.88);
  --drp-t2: rgb(0 0 0 / 0.61);
  --drp-t3: rgb(0 0 0 / 0.45);
  --drp-line: rgb(0 0 0 / 0.06);
  --drp-card: var(--ui-bg);
  --drp-blue: rgb(0 96 226 / 0.78);
  --drp-blue-line: rgb(0 96 226 / 0.3);
  --drp-blue-text: #0060e2;
  --drp-badge: rgb(0 96 226 / 0.06);
  --drp-row: rgb(0 96 226 / 0.08);
  --drp-writing: #f7fafe;
  --drp-writing-ring: rgb(0 96 226 / 0.25);
  --drp-writing-glow: rgb(0 96 226 / 0.15);
  --drp-green: #346e4c;
  --drp-green-soft: rgb(95 200 138 / 0.16);
  --drp-wait: rgb(0 0 0 / 0.25);
  --drp-pill: rgb(0 0 0 / 0.05);
  --drp-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --drp-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px -1px rgb(0 0 0 / 0.06), 0 6px 20px -6px rgb(0 0 0 / 0.08);
  --drp-ink: #000;
  --drp-rest: 0.88;
  --drp-peak: 0.35;
  background: var(--drp-card);
  color: var(--drp-t2);
  box-shadow: var(--drp-shadow);
}
.dark .drp {
  --drp-t1: rgb(255 255 255 / 0.9);
  --drp-t2: rgb(255 255 255 / 0.62);
  --drp-t3: rgb(255 255 255 / 0.46);
  --drp-line: rgb(255 255 255 / 0.08);
  --drp-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --drp-blue: rgb(77 141 255 / 0.85);
  --drp-blue-line: rgb(77 141 255 / 0.34);
  --drp-blue-text: #8ab4ff;
  --drp-badge: rgb(77 141 255 / 0.12);
  --drp-row: rgb(77 141 255 / 0.12);
  --drp-writing: #1e2026;
  --drp-writing-ring: rgb(77 141 255 / 0.25);
  --drp-writing-glow: rgb(77 141 255 / 0.15);
  --drp-green: #77d09c;
  --drp-green-soft: rgb(95 200 138 / 0.18);
  --drp-wait: rgb(255 255 255 / 0.3);
  --drp-pill: rgb(255 255 255 / 0.07);
  --drp-raise: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --drp-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 8px 24px -8px rgb(0 0 0 / 0.6);
  --drp-ink: #fff;
  --drp-rest: 0.9;
  --drp-peak: 1;
}
.drp-t1 { color: var(--drp-t1); }
.drp-t3 { color: var(--drp-t3); }
.drp-body { grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); column-gap: 36px; }
.drp-model {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  height: 22px;
  padding: 0 7px 0 6px;
  border-radius: 6px;
  background: var(--drp-pill);
  font-size: 12px;
}
.drp-ready {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--drp-green);
  background: var(--drp-green-soft);
}
.drp-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--drp-t1);
  background: var(--drp-card);
  box-shadow: var(--drp-raise);
  cursor: pointer;
  transition: background-color 150ms ease, transform 150ms ease;
}
.drp-btn:hover { background: color-mix(in srgb, var(--drp-card), var(--drp-t1) 5%); }
.drp-btn:active { transform: scale(0.97); }
.drp-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.drp-open { color: var(--drp-card); background: var(--ui-text-highlighted); box-shadow: none; animation: drp-in 380ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.drp-open:hover { background: color-mix(in srgb, var(--ui-text-highlighted) 88%, var(--drp-card)); }
.drp-stop-sq { width: 7px; height: 7px; border-radius: 1.5px; background: currentColor; }
.drp-reading {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  color: var(--drp-blue-text);
  background: var(--drp-badge);
}

.drp-list { outline: none; scrollbar-width: none; }
.drp-list::-webkit-scrollbar { display: none; }
.drp-list[data-more] { mask-image: linear-gradient(to bottom, #000 calc(100% - 22px), transparent); }
.drp-list:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; border-radius: 8px; }
.drp-row {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 8px 0 6px;
  border-radius: 8px;
  transition: background-color 240ms ease, opacity 240ms ease;
  animation: drp-in 380ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.drp-row[data-status='queued'] { opacity: 0.5; }
.drp-row[data-status='skipped'] { opacity: 0.45; }
.drp-row[data-status='reading'] { background: var(--drp-row); }
.drp-row[data-active] { box-shadow: inset 0 0 0 1.5px var(--drp-writing-ring); }

.drp-tile {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  overflow: hidden;
  background: #fff;
  color: #555;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06);
}
.drp-tile[data-full] { box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.12), 0 1px 2px rgb(0 0 0 / 0.06); }
.drp-letter { font-family: Georgia, 'Times New Roman', serif; font-size: 13px; font-weight: 700; text-transform: uppercase; }
.drp-check { color: var(--drp-green); }
.drp-spin {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--drp-blue) 22%, transparent);
  border-top-color: var(--drp-blue);
  animation: drp-spin 0.8s linear infinite;
}
.drp-shine {
  color: transparent;
}
/* A mask with one band slides over the words, which slide back as much and so stand still */
.drp-shine .drp-band {
  display: block;
  width: 300%;
  color: var(--drp-ink);
  mask-image: linear-gradient(90deg, rgb(0 0 0 / var(--drp-rest)) 40%, rgb(0 0 0 / var(--drp-peak)) 50%, rgb(0 0 0 / var(--drp-rest)) 60%);
  animation: drp-shine 2s linear infinite;
}
.drp-shine .drp-title { display: block; width: calc(100% / 3); overflow: hidden; text-overflow: ellipsis; animation: drp-hold 2s linear infinite; }

.drp-sec {
  position: relative;
  display: flex;
  gap: 10px;
  height: 61px;
  padding: 10px 10px 10px 12px;
  border-radius: 10px;
  box-shadow: inset 0 0 0 1px var(--drp-line);
  --drp-under: var(--drp-card);
  transition: background-color 240ms ease, box-shadow 240ms ease;
}
.drp-sec[data-status='queued'] .drp-sec-body { opacity: 0.6; }
.drp-sec[data-status='done'] { background: var(--drp-card); box-shadow: var(--drp-raise); }
.drp-sec[data-status='writing'] {
  background: var(--drp-writing);
  box-shadow: 0 0 0 0.5px var(--drp-writing-ring), 0 2px 8px -2px var(--drp-writing-glow);
  --drp-under: var(--drp-writing);
}
.drp-done {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: var(--drp-green-soft);
  color: var(--drp-green);
  animation: drp-pop 280ms cubic-bezier(0.22, 1, 0.36, 1);
}
.drp-wait { width: 12px; height: 12px; border-radius: 999px; border: 1px dashed var(--drp-wait); }
.drp-deeper {
  flex: none;
  padding: 0 5px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  color: var(--drp-blue-text);
  background: var(--drp-badge);
}
.drp-dig {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  margin: -1px -2px -1px 0;
  border-radius: 6px;
  color: var(--drp-t3);
  opacity: 0;
  cursor: pointer;
  transition: opacity 150ms ease, background-color 150ms ease;
}
.drp-dig:hover { background: var(--drp-pill); color: var(--drp-t1); }
.drp-sec:hover .drp-dig, .drp-dig:focus-visible { opacity: 1; }
.drp-sec:hover:has(.drp-dig) .drp-words { display: none; }
.drp-sec:not(:hover):not(:focus-within) .drp-dig { position: absolute; pointer-events: none; }
.drp-dig:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.drp-cite {
  display: grid;
  width: 18px;
  height: 18px;
  margin-left: -5px;
  border-radius: 6px;
  box-shadow: 0 0 0 1.5px var(--drp-under);
  animation: drp-drop 520ms cubic-bezier(0.22, 1, 0.36, 1);
}
.drp-cite:first-child { margin-left: 0; }
.drp-cite .drp-tile { width: 18px; height: 18px; border-radius: 5px; }

.drp-path { fill: none; stroke: var(--drp-blue-line); stroke-width: 1.25; stroke-linecap: round; }
.drp-comet { filter: drop-shadow(0 0 3px var(--drp-blue)); }
.drp-comet path {
  fill: none;
  stroke: var(--drp-blue);
  stroke-width: 2;
  stroke-opacity: 0.3;
  stroke-dasharray: calc(var(--drp-k) * 1px) 300px;
  animation: drp-comet 0.93s ease-in-out infinite;
}
.drp-end { fill: var(--drp-card); stroke: var(--drp-blue); stroke-width: 1.5; }

.drp-foot { border-top: 1px solid var(--drp-line); }
.drp-card { left: calc((100% - 28px - 36px) / 2.3 + 14px + 8px); background: var(--drp-card); box-shadow: var(--drp-shadow); }
.drp-hl { background: var(--drp-badge); color: var(--drp-blue-text); border-radius: 3px; padding: 0 2px; }
.drp-card-enter-active, .drp-card-leave-active { transition: opacity 140ms ease, transform 140ms ease; }
.drp-card-enter-from, .drp-card-leave-to { opacity: 0; transform: translateX(-4px); }
.drp-ring-arc { transition: stroke-dasharray 500ms cubic-bezier(0.22, 1, 0.36, 1); }

@container (max-width: 600px) {
  .drp-foot-word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
@container (max-width: 560px) {
  .drp-body { grid-template-columns: minmax(0, 1fr); row-gap: 14px; }
  .drp-dig { opacity: 1; }
  .drp-sec .drp-dig, .drp-sec:not(:hover):not(:focus-within) .drp-dig { position: static; pointer-events: auto; }
  .drp-words { display: none; }
  .drp-card { left: 22px; }
}

.drp[data-status='stopped'] * { animation: none !important; }
@keyframes drp-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes drp-spin { to { transform: rotate(360deg); } }
@keyframes drp-shine { from { transform: translateX(-66.6667%); } to { transform: none; } }
@keyframes drp-hold { from { transform: translateX(200%); } to { transform: none; } }
@keyframes drp-comet {
  from { stroke-dashoffset: calc(var(--drp-k) * 1px); }
  to { stroke-dashoffset: calc(var(--drp-k) * 1px - 160px); }
}
@keyframes drp-drop { from { opacity: 0; transform: translateY(-10px) scale(0.6); } }
@keyframes drp-pop { from { opacity: 0; transform: scale(0.4); } }
@media (prefers-reduced-motion: reduce) {
  .drp * { animation: none !important; transition: none !important; }
  .drp-comet { display: none; }
}
</style>
