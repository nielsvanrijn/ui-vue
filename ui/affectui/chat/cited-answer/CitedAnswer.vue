<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { type CitedSegment, type CitedSource, markQuote, splitSegment } from './cited'

export interface CitedAnswerProps {
  segments: CitedSegment[]
  sources: CitedSource[]
  /** Pages read while searching – "3 sources · 12 pages read" */
  pagesRead?: number
  /** Id of the source whose preview is open at first */
  defaultOpen?: string
  /** With it, Open source calls this instead of opening the url in a new tab */
  onOpenSource?: (source: CitedSource) => void
  /** A button in the last row, e.g. Follow up */
  action?: { label: string, onClick: () => void }
}

const props = defineProps<CitedAnswerProps>()
const emit = defineEmits<{ 'preview-change': [id: string | null] }>()
defineSlots<{ 'source-icon'?: (p: { source: CitedSource, index: number }) => unknown }>()

const uid = useId()
const previewId = `${uid}-preview`

const known = computed(() => new Map(props.sources.map((s, i) => [s.id, { source: s, n: i + 1 }])))
const parts = computed(() => props.segments.map(s => splitSegment(s.text, (s.cite ?? []).filter(id => known.value.has(id)))))
const paragraphs = computed(() => {
  const out: number[][] = []
  props.segments.forEach((s, i) => {
    if (!out.length || (s.paragraph && out.at(-1)!.length)) out.push([])
    out.at(-1)!.push(i)
  })
  return out
})
const backed = computed(() => parts.value.filter(p => p.cite.length).length)

// What the pointer or focus is on
type Point = { kind: 'marker', seg: number, id: string } | { kind: 'chip', id: string } | null
const point = ref<Point>(null)
const open = ref<string | null>(props.defaultOpen && known.value.has(props.defaultOpen) ? props.defaultOpen : null)
const copied = ref(false)

const lit = computed(() => point.value?.id ?? open.value)
function segState(i: number) {
  const p = point.value
  if (!p) return open.value && parts.value[i]!.cite.includes(open.value) ? 'cta-tint' : ''
  if (p.kind === 'marker') return p.seg === i ? 'cta-tint' : ''
  return parts.value[i]!.cite.includes(p.id) ? '' : 'cta-fade'
}
function markerOn(i: number, id: string) {
  const p = point.value
  return p?.kind === 'marker' ? p.seg === i && p.id === id : lit.value === id
}
function citedIn(id: string) {
  return parts.value.filter(p => p.cite.includes(id)).length
}

const status = computed(() => {
  if (copied.value) return { key: 'copied', strong: '', rest: 'Quote copied' }
  const p = point.value
  if (p) {
    const s = known.value.get(p.id)!.source
    if (p.kind === 'marker') return { key: `m${p.id}`, strong: s.site, rest: ` · ${s.title}` }
    const n = citedIn(p.id)
    return { key: `c${p.id}`, strong: s.site, rest: ` · cited in ${n} sentence${n === 1 ? '' : 's'}` }
  }
  if (open.value) return { key: `q${open.value}`, pre: 'Quote from ', strong: known.value.get(open.value)!.source.site, rest: '' }
  return { key: 'sum', strong: String(backed.value), rest: ` of ${parts.value.length} sentence${parts.value.length === 1 ? '' : 's'} backed by a source` }
})

function toggle(id: string) {
  open.value = open.value === id ? null : id
  copied.value = false
  emit('preview-change', open.value)
}
watch(() => props.sources, () => {
  if (open.value && !known.value.has(open.value)) open.value = null
})

const openSource = computed(() => (open.value ? known.value.get(open.value) : undefined))
const quoteParts = computed(() => {
  const o = openSource.value
  if (!o?.source.quote) return []
  const citing = parts.value.filter(p => p.cite.includes(o.source.id)).map(p => p.body + p.tail).join(' ')
  return markQuote(o.source.quote, o.source.highlight, citing)
})

function label(id: string) {
  const o = known.value.get(id)!
  return `Source ${o.n}: ${o.source.site} – ${o.source.title}`
}

// Chips that fit on one line; the rest go into "+N"
const row = ref<HTMLElement>()
const measure = ref<HTMLElement>()
const fit = ref(Infinity)
const expanded = ref(false)
let ro: ResizeObserver | undefined
function remeasure() {
  const r = row.value
  const m = measure.value
  if (!r || !m) return
  const kids = [...m.children] as HTMLElement[]
  const plus = kids.pop()!
  const gap = 4
  const avail = r.clientWidth
  let used = 0
  let n = 0
  for (const k of kids) {
    const w = k.offsetWidth + (n ? gap : 0)
    if (used + w > avail) break
    used += w
    n++
  }
  if (n === kids.length) return (fit.value = Infinity)
  while (n > 0) {
    const widths = kids.slice(0, n).reduce((a, k) => a + k.offsetWidth + gap, 0)
    if (widths + plus.offsetWidth <= avail) break
    n--
  }
  fit.value = n
}
onMounted(() => {
  remeasure()
  ro = new ResizeObserver(remeasure)
  if (row.value) ro.observe(row.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => props.sources, () => nextTick(remeasure), { deep: true })
const shown = computed(() => (expanded.value ? props.sources : props.sources.slice(0, fit.value)))
const hidden = computed(() => (expanded.value ? 0 : Math.max(0, props.sources.length - fit.value)))

function chipKeys(e: KeyboardEvent) {
  const list = [...(row.value?.querySelectorAll<HTMLElement>('[data-chip]') ?? [])]
  const i = list.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null
  if (next == null) return
  e.preventDefault()
  list[(next + list.length) % list.length]?.focus()
}

const root = ref<HTMLElement>()
function onEsc(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !open.value) return
  e.preventDefault()
  const id = open.value
  toggle(id)
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(id)}"]`)?.focus())
}

function visit() {
  const s = openSource.value?.source
  if (!s) return
  if (props.onOpenSource) props.onOpenSource(s)
  else if (s.url) window.open(s.url, '_blank', 'noopener')
}
let copyTimer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  const q = openSource.value?.source.quote
  if (!q) return
  try {
    await navigator.clipboard.writeText(q)
  }
  catch {}
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = false), 1800)
}
onBeforeUnmount(() => clearTimeout(copyTimer))

function initial(s: CitedSource) {
  return [...s.site.trim()][0]?.toUpperCase() ?? '?'
}

defineExpose({
  /** Light up a marker or chip, as hovering does – null lets go */
  point: (p: Point) => (point.value = p),
  /** Open, switch or close the preview */
  preview: (id: string | null) => {
    if (id !== open.value) toggle(id ?? open.value!)
  },
})
</script>

<template>
  <div ref="root" class="cta @container w-full max-w-[460px] min-w-[280px] overflow-hidden rounded-2xl bg-default text-default ring ring-default" @keydown="onEsc">
    <div class="flex items-center gap-2.5 px-5 pt-4 @max-[400px]:px-4">
      <span class="flex shrink-0 -space-x-1" aria-hidden="true">
        <span v-for="(s, i) in sources" :key="s.id" class="cta-tile rounded-[4px] ring-2 ring-(--ui-bg)">
          <slot name="source-icon" :source="s" :index="i">
            <UIcon v-if="s.icon" :name="s.icon" class="size-2.5" />
            <template v-else>{{ initial(s) }}</template>
          </slot>
        </span>
      </span>
      <p class="m-0 truncate text-xs text-muted">
        {{ sources.length }} source{{ sources.length === 1 ? '' : 's' }}<template v-if="pagesRead != null"> · {{ pagesRead }} pages read</template>
      </p>
    </div>

    <div class="px-5 pt-2.5 text-[13px]/[22px] text-highlighted @max-[400px]:px-4">
      <p v-for="(para, pi) in paragraphs" :key="pi" class="m-0 [&+p]:mt-3">
        <!-- Kept on one line: whitespace between these nodes would show in the text -->
        <template v-for="i in para" :key="i">{{ parts[i]!.lead }}<span class="cta-seg" :class="segState(i)">{{ parts[i]!.body }}<span v-if="parts[i]!.cite.length" class="whitespace-nowrap">{{ parts[i]!.tail }}<button v-for="id in parts[i]!.cite" :key="id" type="button" class="cta-mark" :class="markerOn(i, id) && 'cta-on'" :aria-label="label(id)" :aria-expanded="open === id" :aria-controls="previewId" @mouseenter="point = { kind: 'marker', seg: i, id }" @mouseleave="point = null" @focus="point = { kind: 'marker', seg: i, id }" @blur="point = null" @click="toggle(id)">{{ known.get(id)!.n }}</button></span></span>{{ parts[i]!.trail }}</template>
      </p>
    </div>

    <div class="relative px-5 pt-4 @max-[400px]:px-4">
      <div ref="row" class="flex min-w-0 gap-1" :class="expanded ? 'flex-wrap' : 'flex-nowrap'" @keydown="chipKeys">
        <button
          v-for="s in shown"
          :key="s.id"
          type="button"
          class="cta-chip"
          :class="(lit === s.id || open === s.id) && 'cta-on'"
          :data-chip="s.id"
          :aria-label="label(s.id)"
          :aria-expanded="open === s.id"
          :aria-controls="previewId"
          @mouseenter="point = { kind: 'chip', id: s.id }"
          @mouseleave="point = null"
          @focus="point = { kind: 'chip', id: s.id }"
          @blur="point = null"
          @click="toggle(s.id)"
        >
          <span class="cta-tile" aria-hidden="true">
            <slot name="source-icon" :source="s" :index="known.get(s.id)!.n - 1">
              <UIcon v-if="s.icon" :name="s.icon" class="size-2.5" />
              <template v-else>{{ initial(s) }}</template>
            </slot>
          </span>
          <span class="truncate">{{ s.site }}</span>
          <span class="text-[11px] font-normal text-dimmed tabular-nums" aria-hidden="true">{{ known.get(s.id)!.n }}</span>
        </button>
        <button v-if="hidden" type="button" class="cta-chip px-2!" data-chip="+" :aria-label="`Show ${hidden} more sources`" @click="expanded = true">
          +{{ hidden }}
        </button>
      </div>
      <!-- Off-screen copy of the row, to know how many chips fit -->
      <div ref="measure" class="pointer-events-none invisible absolute top-0 left-0 flex gap-1 whitespace-nowrap" aria-hidden="true">
        <span v-for="s in sources" :key="s.id" class="cta-chip"><span class="cta-tile" /><span>{{ s.site }}</span><span class="text-[11px]">{{ known.get(s.id)!.n }}</span></span>
        <span class="cta-chip px-2!">+{{ sources.length }}</span>
      </div>
    </div>

    <div
      :id="previewId"
      class="cta-fold grid px-5 @max-[400px]:px-4"
      :class="openSource ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
      role="region"
      :aria-label="openSource ? `Preview of source ${openSource.n}` : 'Source preview'"
      :inert="!openSource"
    >
      <div class="min-h-0 overflow-hidden">
        <div class="pt-3">
          <Transition name="cta-x" mode="out-in">
            <div v-if="openSource" :key="openSource.source.id" class="rounded-xl border border-default p-3">
              <div class="flex items-center gap-2">
                <span class="cta-tile" aria-hidden="true">
                  <slot name="source-icon" :source="openSource.source" :index="openSource.n - 1">
                    <UIcon v-if="openSource.source.icon" :name="openSource.source.icon" class="size-2.5" />
                    <template v-else>{{ initial(openSource.source) }}</template>
                  </slot>
                </span>
                <span class="min-w-0 flex-1 truncate text-xs text-muted">
                  {{ openSource.source.url ? openSource.source.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : openSource.source.site }}<span v-if="openSource.source.date" class="text-dimmed"> · {{ openSource.source.date }}</span>
                </span>
                <span class="grid h-[18px] min-w-[18px] place-items-center rounded-[5px] bg-elevated px-1 text-[10px] font-medium text-muted tabular-nums @max-[360px]:hidden" aria-hidden="true">{{ openSource.n }}</span>
                <button type="button" class="cta-x-btn" aria-label="Close preview" @click="toggle(openSource.source.id)">
                  <UIcon name="i-lucide-x" class="size-3.5" />
                </button>
              </div>
              <p class="m-0 mt-2 text-[13px] font-medium text-highlighted">
                {{ openSource.source.title }}
              </p>
              <blockquote v-if="quoteParts.length" class="m-0 mt-2 border-l-2 border-default pl-[11px] text-xs/5 text-muted">
                <template v-for="(q, qi) in quoteParts" :key="qi">
                  <mark v-if="q.mark" class="cta-hl">{{ q.text }}</mark>
                  <template v-else>{{ q.text }}</template>
                </template>
              </blockquote>
              <div class="mt-3 flex items-center gap-1">
                <component
                  :is="onOpenSource || !openSource.source.url ? 'button' : 'a'"
                  v-bind="onOpenSource || !openSource.source.url ? { type: 'button' } : { href: openSource.source.url, target: '_blank', rel: 'noopener' }"
                  class="cta-btn ring ring-default"
                  @click="onOpenSource && ($event.preventDefault(), visit())"
                >
                  <UIcon name="i-lucide-arrow-up-right" class="size-3.5 text-muted" />
                  <span class="text-highlighted">Open source</span>
                </component>
                <button v-if="openSource.source.quote" type="button" class="cta-btn text-muted hover:text-highlighted" aria-label="Copy quote" @click="copy">
                  <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-3.5" />
                  <span class="@max-[280px]:hidden">Copy quote</span>
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </div>

    <div class="mt-4 flex min-h-11 items-center gap-3 border-t border-default py-2 pr-2 pl-5 @max-[400px]:pl-4">
      <div class="relative grid min-w-0 flex-1 text-xs text-muted" aria-live="polite">
        <Transition name="cta-line">
          <span :key="status.key" class="col-start-1 row-start-1 truncate">
            {{ 'pre' in status ? status.pre : '' }}<span class="font-medium text-highlighted">{{ status.strong }}</span>{{ status.rest }}
          </span>
        </Transition>
      </div>
      <button v-if="action" type="button" class="cta-btn h-7! shrink-0 ring ring-default" @click="action.onClick">
        <span class="text-[13px] text-highlighted">{{ action.label }}</span>
        <UIcon name="i-lucide-arrow-right" class="size-3.5 text-muted" />
      </button>
    </div>
  </div>
</template>

<style>
.cta {
  --ui-cta-tint: color-mix(in oklab, var(--color-blue-500) 9%, transparent);
  --ui-cta-mark: color-mix(in oklab, var(--color-blue-500) 14%, transparent);
}
.dark .cta {
  --ui-cta-tint: color-mix(in oklab, var(--color-blue-400) 11%, transparent);
  --ui-cta-mark: color-mix(in oklab, var(--color-blue-400) 28%, transparent);
}
.cta-seg {
  border-radius: 4px;
  padding: 2px 0;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
  transition: background-color 180ms, color 180ms;
}
.cta-seg.cta-tint { background: var(--ui-cta-tint); }
.cta-seg.cta-fade { color: var(--ui-text-dimmed); }
.cta-mark {
  position: relative;
  display: inline-grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  margin-left: 4px;
  padding: 0 4px;
  border-radius: 5px;
  vertical-align: 1px;
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  color: var(--ui-text-dimmed);
  font-size: 10px;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background-color 160ms, color 160ms;
}
.cta-mark.cta-on { background: var(--ui-bg-accented); color: var(--ui-text-highlighted); }
.cta-mark:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cta-tile {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  border-radius: 4px;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
  font-size: 9.5px;
  font-weight: 500;
  line-height: 1;
  overflow: hidden;
}
.cta-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 27px;
  flex-shrink: 0;
  padding: 0 8px 0 5px;
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px var(--ui-border);
  color: var(--ui-text-toned);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 160ms, color 160ms;
}
.cta-chip:hover, .cta-chip.cta-on { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.cta-chip:focus-visible, .cta-btn:focus-visible, .cta-x-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cta-hl {
  border-radius: 3px;
  padding: 1px 0;
  background: var(--ui-cta-mark);
  color: var(--ui-text-highlighted);
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.cta-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms, color 160ms;
}
.cta-btn:hover { background: var(--ui-bg-elevated); }
.cta-x-btn {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.cta-x-btn:hover { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.cta-fold { transition: grid-template-rows 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms; }
.cta-x-enter-active, .cta-x-leave-active { transition: opacity 140ms; }
.cta-x-enter-from, .cta-x-leave-to { opacity: 0; }
.cta-line-enter-active, .cta-line-leave-active { transition: opacity 200ms; }
.cta-line-enter-from, .cta-line-leave-to { opacity: 0; }
@media (pointer: coarse) {
  .cta-mark::after { content: ''; position: absolute; inset: -8px -4px; }
  .cta-chip { height: 32px; }
  .cta-btn { height: 34px; }
}
@media (prefers-reduced-motion: reduce) {
  .cta *, .cta-fold { transition: none !important; }
}
</style>
