<script lang="ts">
export type ContextKind = 'system' | 'tools' | 'user' | 'assistant' | 'tool' | 'file' | 'summary'

export interface ContextApp {
  name: string
  /** A one-color logo as an SVG path on a 24 grid */
  path?: string
  /** Iconify name – for multi-color logos or glyphs */
  icon?: string
  /** Logo color */
  color?: string
  /** Tile background behind the logo */
  tile?: string
}

export interface ContextEntry {
  id: string
  kind: ContextKind
  label: string
  tokens: number
  /** Iconify name that replaces the kind's icon, e.g. i-hugeicons-search-01 for a search tool */
  icon?: string
  /** Summary only: ids of the entries it folded */
  replaces?: string[]
  /** Summary only: tokens of the entries before they were folded */
  before?: number
  /** Summary only: how many entries it holds */
  count?: number
  /** Up to three logo tiles show, then +N for the rest of total */
  apps?: ContextApp[]
  total?: number
}

export const KIND_LABEL: Record<ContextKind, string> = {
  system: 'System prompt',
  tools: 'Tool definitions',
  user: 'You',
  assistant: 'Agent',
  tool: 'Tool call',
  file: 'File',
  summary: 'Summary',
}
const KIND_ICON: Partial<Record<ContextKind, string>> = {
  system: 'i-hugeicons-settings-02',
  tools: 'i-hugeicons-wrench-01',
  tool: 'i-hugeicons-computer-terminal-01',
  summary: 'i-hugeicons-layers-01',
}
const LEGEND: { kind: ContextKind, label: string }[] = [
  { kind: 'user', label: 'You' },
  { kind: 'assistant', label: 'Agent' },
  { kind: 'tool', label: 'Tools' },
  { kind: 'file', label: 'Files' },
  { kind: 'summary', label: 'Summary' },
]
const AGENT_DOTS = [0, 1, 0, 1, 0, 1, 1, 0, 1]
const USER_DOTS = [1, 1, 1, 1, 1, 1, 1, 1, 1]
const FOLD_MS = 900
const ROW = 32

export function tokens(n: number) {
  if (n < 1000) return String(Math.round(n))
  if (n >= 100_000) return `${Math.round(n / 1000)}K`
  return `${(n / 1000).toFixed(1)}K`
}
const ease = (t: number) => 1 - (1 - t) ** 3
const fileExt = (label: string) => (/\.([a-z0-9]{1,4})$/i.exec(label)?.[1] ?? 'txt').toUpperCase()
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'

export interface ContextCompactionProps {
  entries: ContextEntry[]
  /** The window's size in tokens */
  limit: number
  /** Share of the limit where it compacts on its own */
  threshold?: number
  /** Ids being compacted right now – they shimmer */
  compacting?: string[]
  title?: string
  /** A small tag beside the title, e.g. the model */
  model?: string
  /** Shows the legend row with a Compact now button */
  onCompact?: () => void
  /** Rows before the list scrolls */
  rows?: number
}

const props = withDefaults(defineProps<ContextCompactionProps>(), {
  threshold: 0.8,
  compacting: () => [],
  title: 'Context',
  rows: 7,
})

const uid = useId()
const reduced = ref(false)

// Every entry ever shown – a summary's card lists the ones it folded
const seen = new Map<string, ContextEntry>()
const remember = (list: ContextEntry[]) => list.forEach(e => e.kind !== 'summary' && seen.set(e.id, e))
remember(props.entries)

// Folding: replaced rows stay as ghosts that shrink into the summary, driven by the clock
interface Fold { summaryId: string, ghosts: ContextEntry[], from: number, start: number }
const fold = ref<Fold | null>(null)
const p = ref(1)
let raf = 0
const announce = ref('')
watch(() => props.entries, (next, prev) => {
  const before = new Map((prev ?? []).map(e => [e.id, e]))
  const summary = next.find(e => e.kind === 'summary' && !before.has(e.id) && e.replaces?.some(id => before.has(id)))
  remember(next)
  if (!summary) return
  const ghosts = summary.replaces!.map(id => before.get(id)).filter((e): e is ContextEntry => !!e && !next.some(n => n.id === e.id))
  const from = ghosts.reduce((n, e) => n + e.tokens, 0)
  announce.value = `Compacted ${ghosts.length} entries from ${tokens(from)} to ${tokens(summary.tokens)} tokens`
  if (reduced.value || !ghosts.length) return
  cancelAnimationFrame(raf)
  fold.value = { summaryId: summary.id, ghosts, from, start: performance.now() }
  p.value = 0
  const step = (now: number) => {
    const t = Math.min(1, (now - fold.value!.start) / FOLD_MS)
    p.value = ease(t)
    if (t < 1) raf = requestAnimationFrame(step)
    else fold.value = null
  }
  raf = requestAnimationFrame(step)
})

interface Row { entry: ContextEntry, ghost: boolean, scale: number }
const shown = computed<Row[]>(() => {
  const out: Row[] = []
  for (const e of props.entries) {
    out.push({ entry: e, ghost: false, scale: 1 })
    if (fold.value?.summaryId === e.id) for (const g of fold.value.ghosts) out.push({ entry: g, ghost: true, scale: 1 - p.value })
  }
  return out
})
const share = computed(() => (props.limit ? used.value / props.limit : 0))
const hot = computed(() => share.value >= props.threshold)
const isCompacting = computed(() => props.compacting.length > 0)
const compactSet = computed(() => new Set(props.compacting))

// While folding, the summary's slice and count shrink from what it folded to its own size
const sizeOf = (e: ContextEntry) => fold.value?.summaryId === e.id ? e.tokens + (fold.value.from - e.tokens) * (1 - p.value) : e.tokens
const slices = computed(() => props.entries.map((e) => {
  const n = sizeOf(e)
  return { id: e.id, kind: e.kind, n, width: (n / props.limit) * 100 }
}))
const used = computed(() => slices.value.reduce((sum, s) => sum + s.n, 0))

// One tab stop; arrows walk the entries
const active = ref<string | null>(null)
const pinned = ref(false)
const list = ref<HTMLElement>()
const activeIndex = computed(() => props.entries.findIndex(e => e.id === active.value))
const cardEntry = computed(() => {
  const e = props.entries.find(x => x.id === active.value)
  return e && (e.apps?.length || e.kind === 'summary') ? e : null
})
const held = computed(() => (cardEntry.value?.replaces ?? []).map(id => seen.get(id)).filter((e): e is ContextEntry => !!e))
function setActive(id: string | null, scroll = false) {
  active.value = id
  if (scroll && id) nextTick(() => document.getElementById(`${uid}-e-${id}`)?.scrollIntoView({ block: 'nearest' }))
}
function onListKey(e: KeyboardEvent) {
  const n = props.entries.length
  if (!n) return
  let i = activeIndex.value
  if (e.key === 'ArrowDown') i = i < 0 ? 0 : Math.min(n - 1, i + 1)
  else if (e.key === 'ArrowUp') i = i < 0 ? n - 1 : Math.max(0, i - 1)
  else if (e.key === 'Home') i = 0
  else if (e.key === 'End') i = n - 1
  else if (e.key === 'Enter' || e.key === ' ') {
    if (cardEntry.value) pinned.value = !pinned.value
    e.preventDefault()
    return
  }
  else if (e.key === 'Escape') {
    if (!pinned.value && !active.value) return
    pinned.value = false
    active.value = null
    e.preventDefault()
    return
  }
  else return
  e.preventDefault()
  pinned.value = false
  setActive(props.entries[i]!.id, true)
}
function onRowEnter(id: string) {
  if (!pinned.value) active.value = id
}
function onRowClick(id: string) {
  if (pinned.value && active.value === id) pinned.value = false
  else {
    active.value = id
    pinned.value = !!cardEntry.value
  }
}
watch(() => props.entries.map(e => e.id).join('|'), () => {
  if (active.value && !props.entries.some(e => e.id === active.value)) {
    active.value = null
    pinned.value = false
  }
})

// New entries scroll the list to the bottom; compaction brings the folded rows into view
watch(() => props.entries.length, (n, o) => {
  if (n > o && !isCompacting.value && !fold.value) nextTick(() => list.value?.scrollTo({ top: list.value.scrollHeight, behavior: reduced.value ? 'auto' : 'smooth' }))
})
watch(isCompacting, (on) => {
  if (!on) return
  const i = props.entries.findIndex(e => compactSet.value.has(e.id))
  nextTick(() => list.value?.scrollTo({ top: Math.max(0, (i - 2) * ROW), behavior: reduced.value ? 'auto' : 'smooth' }))
})
watch(fold, (f) => {
  if (f) return
  nextTick(() => list.value?.scrollTo({ top: list.value.scrollHeight, behavior: reduced.value ? 'auto' : 'smooth' }))
})

// Close a pinned card from outside
function onDocDown(e: PointerEvent) {
  if (!pinned.value) return
  if (!(e.target as HTMLElement).closest(`[data-cpxc='${uid}']`)) {
    pinned.value = false
    active.value = null
  }
}
onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('pointerdown', onDocDown)
  list.value?.scrollTo({ top: list.value.scrollHeight })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  document.removeEventListener('pointerdown', onDocDown)
})

const rowLabel = (e: ContextEntry) => `${KIND_LABEL[e.kind]}: ${e.label}, ${tokens(e.tokens)} tokens${e.kind === 'summary' && e.before ? `, was ${tokens(e.before)}` : ''}${compactSet.value.has(e.id) ? ', compacting' : ''}`
const scrollTick = ref(0)
const cardTop = computed(() => {
  void scrollTick.value
  const i = shown.value.findIndex(r => r.entry.id === cardEntry.value?.id)
  return (i + 1) * ROW - (list.value?.scrollTop ?? 0)
})
const cardEl = ref<HTMLElement>()
useKeepInside(cardEl, [cardEntry, cardTop], { anchor: () => cardEntry.value && document.getElementById(`${uid}-e-${cardEntry.value.id}`), gap: 4 })
</script>

<template>
  <section
    class="cpxc @container relative w-full min-w-0 rounded-[10px] pb-1.5 text-[13px] leading-5"
    :data-cpxc="uid"
    :aria-labelledby="`${uid}-t`"
  >
    <div class="px-4 pt-3.5">
      <header class="flex h-5 items-center gap-2">
        <h3 :id="`${uid}-t`" class="m-0 truncate text-[13px] leading-5 font-medium text-highlighted">
          {{ title }}
        </h3>
        <span v-if="model" class="cpxc-tag inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[12px] leading-5 font-medium">{{ model }}</span>
        <span class="ms-auto" />
        <Transition name="cpxc-pop">
          <span v-if="isCompacting" key="c" class="cpxc-pill inline-flex h-5 shrink-0 items-center gap-1 rounded-md ps-[5px] pe-1.5 text-[12px] leading-5 font-medium" data-tone="info">
            <span class="cpxc-dots cpxc-twinkle" aria-hidden="true"><i v-for="(on, i) in AGENT_DOTS" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${i * 130}ms` }" /></span>
            Compacting {{ compacting.length }}
          </span>
          <span v-else-if="hot" key="h" class="cpxc-pill inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[12px] leading-5 font-medium" data-tone="warn">Near the limit</span>
        </Transition>
        <span class="cpxc-pct min-w-[34px] shrink-0 text-right text-[12px] leading-4 font-medium tabular-nums" :data-hot="hot ? '' : undefined">{{ Math.round(share * 100) }}%</span>
      </header>

      <div
        class="relative mt-3 flex h-4 items-center"
        role="meter"
        :aria-valuenow="Math.round(used)"
        aria-valuemin="0"
        :aria-valuemax="limit"
        :aria-valuetext="`${tokens(used)} of ${tokens(limit)} tokens`"
        :aria-label="`${title} context`"
      >
        <div class="cpxc-track flex h-2 w-full gap-px overflow-hidden rounded-[3px]">
          <span
            v-for="s in slices"
            :key="s.id"
            class="cpxc-slice h-full"
            :data-kind="s.kind"
            :data-dim="active && active !== s.id ? '' : undefined"
            :data-shimmer="compactSet.has(s.id) ? '' : undefined"
            :style="{ width: `${s.width}%` }"
          />
        </div>
        <span class="cpxc-mark" :style="{ left: `${threshold * 100}%` }" aria-hidden="true" />
      </div>
      <div class="cpxc-t46 mt-1 flex items-baseline gap-3 text-[12px] leading-4 tabular-nums">
        <span><b class="cpxc-t90 font-medium">{{ tokens(used) }}</b> of {{ tokens(limit) }}</span>
        <span class="ms-auto truncate">{{ tokens(Math.max(0, limit - used)) }} left · compacts at {{ tokens(limit * threshold) }}</span>
      </div>
    </div>

    <div class="relative">
      <ul
        ref="list"
        role="listbox"
        tabindex="0"
        class="cpxc-list m-0 mx-2 mt-2.5 list-none overflow-y-auto p-0 outline-none"
        :style="{ height: `${rows * ROW}px` }"
        :aria-label="`What fills ${title}`"
        :aria-activedescendant="active ? `${uid}-e-${active}` : undefined"
        @keydown="onListKey"
        @scroll="scrollTick++"
        @mouseleave="!pinned && (active = null)"
      >
        <TransitionGroup name="cpxc-row">
          <li
            v-for="r in shown"
            :id="r.ghost ? undefined : `${uid}-e-${r.entry.id}`"
            :key="r.entry.id"
            :role="r.ghost ? 'presentation' : 'option'"
            :aria-selected="r.ghost ? undefined : active === r.entry.id"
            :aria-label="r.ghost ? undefined : rowLabel(r.entry)"
            :aria-hidden="r.ghost || undefined"
            class="cpxc-row relative overflow-hidden rounded-md"
            :data-kind="r.entry.kind"
            :data-on="active === r.entry.id ? '' : undefined"
            :data-shimmer="compactSet.has(r.entry.id) ? '' : undefined"
            :style="r.ghost ? { height: `${ROW * r.scale}px`, opacity: Math.min(1, Math.max(0, (r.scale - 0.22) * 3)) } : undefined"
            @mouseenter="onRowEnter(r.entry.id)"
            @click="onRowClick(r.entry.id)"
          >
            <span class="flex h-8 items-center gap-2 px-2" :style="r.ghost ? { transform: `translateY(${-(1 - r.scale) * ROW / 2}px)` } : undefined">
              <span class="cpxc-ic flex h-5 w-4 shrink-0 items-center justify-center" aria-hidden="true">
                <span v-if="r.entry.kind === 'user' || r.entry.kind === 'assistant'" class="cpxc-dots">
                  <i v-for="(on, i) in (r.entry.kind === 'user' ? USER_DOTS : AGENT_DOTS)" :key="i" :data-on="on ? '' : undefined" />
                </span>
                <svg v-else-if="r.entry.kind === 'file' && !r.entry.icon" class="cpxc-file h-5 w-4" viewBox="0 0 16 20">
                  <path class="cpxc-file-page" d="M3.3 1.2h6.5l4.2 4.2v11.8a1.5 1.5 0 0 1-1.5 1.5H3.3a1.5 1.5 0 0 1-1.5-1.5V2.7a1.5 1.5 0 0 1 1.5-1.5Z" />
                  <path class="cpxc-file-fold" d="M9.8 1.2v2.7a1.5 1.5 0 0 0 1.5 1.5H14Z" />
                  <text x="7.8" y="16.1" text-anchor="middle">{{ fileExt(r.entry.label) }}</text>
                </svg>
                <UIcon v-else :name="r.entry.icon ?? KIND_ICON[r.entry.kind]!" class="size-4" />
              </span>
              <span class="cpxc-label min-w-0 truncate" :class="{ 'min-w-16': r.entry.apps?.length, 'font-medium': r.entry.kind === 'summary' }">{{ r.entry.label }}</span>
              <span v-if="r.entry.apps?.length" class="-ms-[5px] flex shrink-0 items-center" aria-hidden="true">
                <span
                  v-for="(a, i) in r.entry.apps.slice(0, 3)"
                  :key="a.name"
                  class="cpxc-app -ms-1 grid size-[18px] place-items-center rounded-[5px] first:ms-0"
                  :style="{ background: a.tile, zIndex: i + 1 }"
                >
                  <svg v-if="a.path" viewBox="0 0 24 24" class="size-[11px]"><path :d="a.path" :fill="a.color ?? 'currentColor'" /></svg>
                  <UIcon v-else-if="a.icon" :name="a.icon" class="size-[11px]" :style="{ color: a.color }" />
                </span>
                <span v-if="(r.entry.total ?? r.entry.apps.length) > 3" class="cpxc-t46 ms-1 text-[12px] leading-[18px] font-medium">+{{ (r.entry.total ?? r.entry.apps.length) - 3 }}</span>
              </span>
              <span v-if="r.entry.kind === 'summary' && (r.entry.count || r.entry.before)" class="cpxc-before cpxc-t46 ms-auto shrink-0 text-[12px] leading-4 tabular-nums">
                <template v-if="r.entry.count">{{ r.entry.count }} entries</template><template v-if="r.entry.count && r.entry.before"> · </template><s v-if="r.entry.before">{{ tokens(r.entry.before) }}</s>
              </span>
              <span class="cpxc-t46 w-10 shrink-0 text-right text-[12px] leading-4 tabular-nums" :class="r.entry.kind === 'summary' && (r.entry.count || r.entry.before) ? '' : 'ms-auto'">{{ tokens(sizeOf(r.entry)) }}</span>
            </span>
          </li>
        </TransitionGroup>
      </ul>

      <!-- Card: the apps an entry brings in, or what a summary holds -->
      <Transition name="cpxc-card">
        <div
          v-if="cardEntry"
          :key="cardEntry.id"
          ref="cardEl"
          class="cpxc-card absolute start-4 z-20 w-[300px] max-w-[calc(100%-2rem)] rounded-[10px] p-3"
          :style="{ top: `${cardTop + 12}px` }"
          role="dialog"
          :aria-label="cardEntry.label"
          @mouseenter="active = cardEntry.id"
        >
          <div class="flex items-baseline gap-3 px-0.5">
            <span class="min-w-0 truncate text-[13px] font-medium text-highlighted">{{ cardEntry.kind === 'summary' ? 'Summary' : cardEntry.label }}</span>
            <span class="cpxc-t46 ms-auto shrink-0 text-[12px] tabular-nums">{{ tokens(cardEntry.tokens) }} tokens</span>
          </div>
          <ul v-if="cardEntry.apps?.length" class="m-0 mt-2 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0">
            <li v-for="a in cardEntry.apps" :key="a.name" class="cpxc-t90 flex h-7 min-w-0 items-center gap-2.5 text-[13px]">
              <span class="cpxc-app grid size-5.5 shrink-0 place-items-center rounded-md" :style="{ background: a.tile }" aria-hidden="true">
                <svg v-if="a.path" viewBox="0 0 24 24" class="size-3.5"><path :d="a.path" :fill="a.color ?? 'currentColor'" /></svg>
                <UIcon v-else-if="a.icon" :name="a.icon" class="size-3.5" :style="{ color: a.color }" />
              </span>
              <span class="truncate">{{ a.name }}</span>
            </li>
          </ul>
          <template v-else>
            <p class="cpxc-t62 m-0 mt-1 px-0.5 text-[12px]">
              {{ cardEntry.label }}
            </p>
            <ul class="m-0 mt-2 grid list-none gap-0.5 p-0">
              <li v-for="h in held" :key="h.id" class="flex h-6 min-w-0 items-center gap-2 px-0.5 text-[12px]">
                <i class="cpxc-sw size-2 shrink-0 rounded-[2px]" :data-kind="h.kind" aria-hidden="true" />
                <span class="cpxc-t90 min-w-0 truncate">{{ h.label }}</span>
                <span class="cpxc-t46 ms-auto shrink-0 tabular-nums">{{ tokens(h.tokens) }}</span>
              </li>
            </ul>
          </template>
        </div>
      </Transition>
    </div>

    <footer v-if="onCompact" class="cpxc-foot mx-4 mt-1.5 flex items-center gap-3 pt-2 pb-1">
      <ul class="cpxc-legend cpxc-t46 m-0 flex min-w-0 list-none flex-wrap gap-x-3 p-0 text-[12px] leading-4" aria-hidden="true">
        <li v-for="l in LEGEND" :key="l.kind" class="inline-flex items-center">
          <i class="cpxc-sw ms-[3px] me-[5px] size-2 rounded-[2px]" :data-kind="l.kind" />{{ l.label }}
        </li>
      </ul>
      <button type="button" class="cpxc-btn ms-auto" :disabled="isCompacting" @click="onCompact()">
        Compact now
      </button>
    </footer>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </section>
</template>

<style>
.cpxc {
  --cpxc-ink: var(--ui-text-highlighted);
  --cpxc-t90: color-mix(in srgb, var(--cpxc-ink) 90%, transparent);
  --cpxc-t62: color-mix(in srgb, var(--cpxc-ink) 62%, transparent);
  --cpxc-t46: color-mix(in srgb, var(--cpxc-ink) 46%, transparent);
  --cpxc-t40: color-mix(in srgb, var(--cpxc-ink) 40%, transparent);
  --cpxc-line: color-mix(in srgb, var(--cpxc-ink) 6%, transparent);
  --cpxc-fill: color-mix(in srgb, var(--cpxc-ink) 4%, transparent);
  --cpxc-card: var(--ui-bg);
  --ui-cpxc-k-system: var(--cpxc-t40);
  --ui-cpxc-k-tools: #e8b000;
  --ui-cpxc-k-user: #ee3e9e;
  --ui-cpxc-k-assistant: #0190fe;
  --ui-cpxc-k-tool: #13b3a0;
  --ui-cpxc-k-file: #a651f0;
  --ui-cpxc-k-summary: #5fc88a;
  --cpxc-warn: #d97706;
  --cpxc-info: #2a6fe8;
  --cpxc-file-page: #fafafa;
  --cpxc-file-fold: #e4e4e7;
  background: var(--cpxc-card);
  color: var(--cpxc-t62);
  box-shadow: 0 0 0 0.5px var(--cpxc-line), 0 1px 2px rgb(0 0 0 / 0.06);
}
.dark .cpxc,
[data-theme='dark'] .cpxc {
  --cpxc-line: color-mix(in srgb, var(--cpxc-ink) 8%, transparent);
  --cpxc-fill: color-mix(in srgb, var(--cpxc-ink) 6%, transparent);
  --cpxc-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --ui-cpxc-k-tools: #e6c24d;
  --ui-cpxc-k-user: #f06db5;
  --ui-cpxc-k-assistant: #4fb0fe;
  --ui-cpxc-k-tool: #4fc3b4;
  --ui-cpxc-k-file: #b98af0;
  --ui-cpxc-k-summary: #7dcf9f;
  --cpxc-warn: #ffb35c;
  --cpxc-info: #4d8dff;
  --cpxc-file-page: #3a3a3e;
  --cpxc-file-fold: #4a4a50;
  box-shadow: 0 0 0 0.5px var(--cpxc-line), 0 1px 2px rgb(0 0 0 / 0.4);
}
.cpxc [data-kind='system'] { --k: var(--ui-cpxc-k-system); }
.cpxc [data-kind='tools'] { --k: var(--ui-cpxc-k-tools); }
.cpxc [data-kind='user'] { --k: var(--cpxc-t90); }
.cpxc [data-kind='assistant'] { --k: var(--ui-cpxc-k-assistant); }
.cpxc [data-kind='tool'] { --k: var(--ui-cpxc-k-tool); }
.cpxc [data-kind='file'] { --k: var(--ui-cpxc-k-file); }
.cpxc [data-kind='summary'] { --k: var(--ui-cpxc-k-summary); }
.cpxc .cpxc-slice[data-kind='user'], .cpxc .cpxc-sw[data-kind='user'] { --k: var(--ui-cpxc-k-user); }
.cpxc-t90 { color: var(--cpxc-t90); }
.cpxc-t62 { color: var(--cpxc-t62); }
.cpxc-t46 { color: var(--cpxc-t46); }
.cpxc-tag { background: var(--cpxc-fill); color: var(--cpxc-t62); }
.cpxc-pct { color: var(--cpxc-t90); }
.cpxc-pct[data-hot] { color: var(--cpxc-warn); }
.cpxc-track { background: var(--cpxc-fill); }
.cpxc-slice {
  position: relative;
  flex: none;
  background: var(--k);
  transition: opacity 160ms ease;
  animation: cpxc-grow 700ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.cpxc-slice[data-dim] { opacity: 0.4; }
.cpxc-slice[data-shimmer]::after,
.cpxc-row[data-shimmer]::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-size: 250% 100%;
  animation: cpxc-sheen 1.3s ease-in-out infinite;
}
.cpxc-slice[data-shimmer]::after { background-image: linear-gradient(100deg, transparent 20%, rgb(255 255 255 / 0.14) 50%, transparent 80%); }
.cpxc-row[data-shimmer]::after { background-image: linear-gradient(100deg, transparent 25%, color-mix(in srgb, var(--cpxc-info) 7.7%, transparent) 50%, transparent 75%); }
.cpxc-mark {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  border-left: 1px dashed var(--cpxc-warn);
  opacity: 0.8;
}
.cpxc-pill[data-tone='warn'] { background: color-mix(in srgb, var(--cpxc-warn) 14%, transparent); color: var(--cpxc-warn); }
.cpxc-pill[data-tone='info'] { background: color-mix(in srgb, var(--cpxc-info) 9.4%, transparent); color: color-mix(in srgb, var(--cpxc-info) 87%, transparent); }
.cpxc-row { height: 2rem; cursor: default; transition: background-color 140ms ease; }
.cpxc-row[data-on] { background: var(--cpxc-fill); }
.cpxc-label { color: var(--cpxc-t90); transition: color 200ms ease; }
.cpxc-row[data-kind='system'] .cpxc-label, .cpxc-row[data-kind='tools'] .cpxc-label { color: var(--cpxc-t62); }
.cpxc-row[data-shimmer] .cpxc-label { color: var(--cpxc-t46); }
.cpxc-list:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; border-radius: 0.375rem; }
.cpxc-ic { color: var(--k); }
.cpxc-file-page { fill: var(--cpxc-file-page); stroke: color-mix(in srgb, var(--cpxc-ink) 20%, transparent); stroke-width: 0.75; }
.dark .cpxc-file-page, .dark .cpxc-file-fold { stroke: color-mix(in srgb, var(--cpxc-ink) 16%, transparent); }
.cpxc-file-fold { fill: var(--cpxc-file-fold); stroke: color-mix(in srgb, var(--cpxc-ink) 20%, transparent); stroke-width: 0.75; stroke-linejoin: round; }
.cpxc-file text { fill: var(--ui-cpxc-k-assistant); font-size: 4.4px; font-weight: 700; }
.cpxc-dots {
  display: inline-grid;
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
  padding: 2px;
}
.cpxc-dots i { border-radius: 0.75px; background: currentColor; opacity: 0; }
.cpxc-dots i[data-on] { opacity: 1; }
.cpxc-pill .cpxc-dots i { background: color-mix(in srgb, var(--cpxc-info) 85%, transparent); }
.cpxc-twinkle i[data-on] { animation: cpxc-twinkle 1.2s ease-in-out infinite both; }
.cpxc-app { background: var(--cpxc-card); box-shadow: 0 0 0 1.5px var(--cpxc-card), inset 0 0 0 0.5px color-mix(in srgb, var(--cpxc-ink) 14%, transparent); color: var(--cpxc-t90); }
.cpxc-sw { background: var(--k); }
.cpxc-foot { border-top: 1px solid var(--cpxc-line); }
.cpxc-card { background: var(--cpxc-card); box-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.16), 0 0 0 0.5px var(--cpxc-line); }
.dark .cpxc-card { background: var(--ui-bg-elevated); box-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.5), 0 0 0 0.5px var(--cpxc-line); }
.cpxc-btn {
  display: inline-flex;
  align-items: center;
  height: 1.75rem;
  padding: 0 0.75rem;
  flex-shrink: 0;
  border-radius: 0.375rem;
  background: var(--cpxc-card);
  box-shadow: 0 0 0 0.5px var(--cpxc-line), 0 1px 2px rgb(0 0 0 / 0.06);
  color: var(--ui-text-highlighted);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;
  transition: background-color 140ms ease, opacity 200ms ease, transform 140ms ease;
}
.dark .cpxc-btn { box-shadow: 0 0 0 0.5px var(--cpxc-line), 0 1px 2px rgb(0 0 0 / 0.4); }
.cpxc-btn:hover:not(:disabled) { background: var(--cpxc-fill); }
.cpxc-btn:active:not(:disabled) { transform: scale(0.97); }
.cpxc-btn:disabled { opacity: 0.45; cursor: default; }
.cpxc-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.cpxc-row-enter-active { animation: cpxc-in 320ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.cpxc-row-leave-active { transition: opacity 200ms ease, height 260ms ease; }
.cpxc-row-leave-to { opacity: 0; height: 0; }
.cpxc-pop-enter-active { animation: cpxc-fade 240ms ease; }
.cpxc-card-enter-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.cpxc-card-leave-active { transition: opacity 100ms ease; }
.cpxc-card-enter-from { opacity: 0; transform: translateY(-4px); }
.cpxc-card-leave-to { opacity: 0; }
@keyframes cpxc-grow { from { width: 0; } }
@keyframes cpxc-in { from { opacity: 0; transform: translateY(6px); } }
@keyframes cpxc-fade { from { opacity: 0; } }
@keyframes cpxc-sheen { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes cpxc-twinkle { 50% { opacity: 0.25; } }
@container (max-width: 400px) {
  .cpxc-legend, .cpxc-before { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .cpxc *, .cpxc *::after, .cpxc-row-enter-active, .cpxc-row-leave-active, .cpxc-card-enter-active { animation: none !important; transition: none !important; }
}
</style>
