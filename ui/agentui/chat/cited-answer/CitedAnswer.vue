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

function segState(i: number) {
  const p = point.value
  const cite = parts.value[i]!.cite
  if (!p) return open.value && cite.includes(open.value) ? 'cta-tint' : ''
  if (p.kind === 'marker') return p.seg === i ? 'cta-tint' : ''
  return cite.includes(p.id) ? 'cta-tint' : 'cta-fade'
}
function markerState(i: number, id: string) {
  const p = point.value
  if (!p) return open.value === id ? 'cta-on' : ''
  const on = p.kind === 'marker' ? p.seg === i && p.id === id : p.id === id
  return on ? 'cta-on' : 'cta-dim'
}
function chipState(id: string) {
  if (open.value === id) return 'cta-open'
  const p = point.value
  if (!p) return ''
  return p.id === id ? 'cta-hot' : 'cta-dim'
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
  if (lastOpen.value && !known.value.has(lastOpen.value)) lastOpen.value = open.value
})

const openSource = computed(() => (open.value ? known.value.get(open.value) : undefined))
// The last opened source stays rendered while the preview folds shut
const lastOpen = ref(open.value)
const opens = ref(0)
watch(open, (id) => {
  if (!id) return
  lastOpen.value = id
  opens.value++
})
const shownSource = computed(() => (lastOpen.value ? known.value.get(lastOpen.value) : undefined))
const quoteParts = computed(() => {
  const o = shownSource.value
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
  <div ref="root" class="cta @container w-full max-w-[440px] min-w-[280px] overflow-hidden" @keydown="onEsc">
    <div class="px-5 py-4 @max-[400px]:px-4">
      <div class="flex h-4 items-center gap-2">
        <span class="flex shrink-0 -space-x-1" aria-hidden="true">
          <span v-for="(s, i) in sources" :key="s.id" class="cta-tile cta-stack">
            <slot name="source-icon" :source="s" :index="i">
              <UIcon v-if="s.icon" :name="s.icon" class="size-2.5" />
              <template v-else>{{ initial(s) }}</template>
            </slot>
          </span>
        </span>
        <p class="m-0 truncate text-xs text-(--cta-subtle) tabular-nums">
          {{ sources.length }} source{{ sources.length === 1 ? '' : 's' }}<template v-if="pagesRead != null"><span class="text-(--cta-faint)"> · </span>{{ pagesRead }} pages read</template>
        </p>
      </div>

      <div class="mt-3 text-[13px]/[22px]">
        <p v-for="(para, pi) in paragraphs" :key="pi" class="m-0 [&+p]:mt-2.5">
          <!-- Kept on one line: whitespace between these nodes would show in the text -->
          <template v-for="i in para" :key="i">{{ parts[i]!.lead }}<span class="cta-seg" :class="segState(i)">{{ parts[i]!.body }}<span v-if="parts[i]!.cite.length" class="whitespace-nowrap">{{ parts[i]!.tail }}<button v-for="id in parts[i]!.cite" :key="id" type="button" class="cta-mark" :class="markerState(i, id)" :aria-label="label(id)" :aria-expanded="open === id" :aria-controls="previewId" @mouseenter="point = { kind: 'marker', seg: i, id }" @mouseleave="point = null" @focus="point = { kind: 'marker', seg: i, id }" @blur="point = null" @click="toggle(id)">{{ known.get(id)!.n }}</button></span></span>{{ parts[i]!.trail }}</template>
        </p>
      </div>

      <div class="relative mt-4">
        <div ref="row" class="flex min-w-0 gap-1" :class="expanded ? 'flex-wrap' : 'flex-nowrap'" @keydown="chipKeys">
          <button
            v-for="s in shown"
            :key="s.id"
            type="button"
            class="cta-chip"
            :class="chipState(s.id)"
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
            <span class="-ml-px text-[11px] font-normal text-(--cta-faint) tabular-nums" aria-hidden="true">{{ known.get(s.id)!.n }}</span>
          </button>
          <button v-if="hidden" type="button" class="cta-chip px-2!" data-chip="+" :aria-label="`Show ${hidden} more sources`" @click="expanded = true">
            +{{ hidden }}
          </button>
        </div>
        <!-- Off-screen copy of the row, to know how many chips fit -->
        <div ref="measure" class="pointer-events-none invisible absolute top-0 left-0 flex gap-1 whitespace-nowrap" aria-hidden="true">
          <span v-for="s in sources" :key="s.id" class="cta-chip"><span class="cta-tile" /><span>{{ s.site }}</span><span class="-ml-px text-[11px] font-normal tabular-nums">{{ known.get(s.id)!.n }}</span></span>
          <span class="cta-chip px-2!">+{{ sources.length }}</span>
        </div>
      </div>

      <div
        :id="previewId"
        class="cta-fold grid"
        :class="openSource ? 'cta-fold-open grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
        role="region"
        :aria-label="shownSource ? `Preview of source ${shownSource.n}` : 'Source preview'"
        :inert="!openSource"
      >
        <div class="-mx-1 -mb-1 min-h-0 overflow-hidden px-1 pb-1">
          <div v-if="shownSource" :key="opens" class="cta-card cta-swap mt-3 rounded-lg px-3 pt-2.5 pb-3">
            <div class="flex h-6 items-center gap-2">
              <span class="cta-tile" aria-hidden="true">
                <slot name="source-icon" :source="shownSource.source" :index="shownSource.n - 1">
                  <UIcon v-if="shownSource.source.icon" :name="shownSource.source.icon" class="size-2.5" />
                  <template v-else>{{ initial(shownSource.source) }}</template>
                </slot>
              </span>
              <span class="min-w-0 flex-1 truncate text-xs text-(--cta-subtle)">
                <span class="text-(--cta-muted)">{{ shownSource.source.url ? shownSource.source.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : shownSource.source.site }}</span><template v-if="shownSource.source.date"><span class="text-(--cta-faint)"> · </span>{{ shownSource.source.date }}</template>
              </span>
              <span class="grid h-4 min-w-4 place-items-center rounded-[4px] bg-(--cta-fill) px-1 text-[10px]/4 font-medium text-(--cta-muted) tabular-nums @max-[360px]:hidden" aria-hidden="true">{{ shownSource.n }}</span>
              <button type="button" class="cta-x-btn -mr-1.5" aria-label="Close source" @click="toggle(shownSource.source.id)">
                <UIcon name="i-lucide-x" class="size-3" />
              </button>
            </div>
            <p class="m-0 mt-1.5 text-[13px]/5 font-medium text-(--cta-strong)">
              {{ shownSource.source.title }}
            </p>
            <blockquote v-if="quoteParts.length" class="m-0 mt-2 border-l-2 border-(--cta-line) pl-2.5 text-xs/5 text-(--cta-muted)">
              <template v-for="(q, qi) in quoteParts" :key="qi">
                <mark v-if="q.mark" class="cta-hl">{{ q.text }}</mark>
                <template v-else>{{ q.text }}</template>
              </template>
            </blockquote>
            <div class="mt-3 flex items-center gap-2">
              <component
                :is="onOpenSource || !shownSource.source.url ? 'button' : 'a'"
                v-bind="onOpenSource || !shownSource.source.url ? { type: 'button' } : { href: shownSource.source.url, target: '_blank', rel: 'noopener' }"
                class="cta-btn cta-card cta-nudge pr-2.5 pl-2 text-(--cta-strong)"
                @click="onOpenSource && ($event.preventDefault(), visit())"
              >
                <UIcon name="i-lucide-arrow-up-right" class="m-[1.5px] size-[13px] text-(--cta-icon)" />
                Open source
              </component>
              <button v-if="shownSource.source.quote" type="button" class="cta-btn cta-ghost pr-2.5 pl-2" aria-label="Copy quote" @click="copy">
                <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="m-[1.5px] size-[13px] text-(--cta-icon)" />
                <span class="@max-[280px]:hidden">Copy quote</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="flex h-11 items-center gap-3 border-t border-(--cta-line) pr-2 pl-5 @max-[400px]:pl-4">
      <div class="grid min-w-0 flex-1 text-xs text-(--cta-subtle) tabular-nums" aria-live="polite">
        <Transition name="cta-line">
          <span :key="status.key" class="col-start-1 row-start-1 truncate">
            {{ 'pre' in status ? status.pre : '' }}<b class="font-medium text-(--cta-text)">{{ status.strong }}</b>{{ status.rest }}
          </span>
        </Transition>
      </div>
      <button v-if="action" type="button" class="cta-btn cta-card cta-push shrink-0 pr-2 pl-2.5 text-(--cta-strong)" @click="action.onClick">
        {{ action.label }}
        <UIcon name="i-lucide-arrow-right" class="m-[1.5px] size-[13px] text-(--cta-icon)" />
      </button>
    </div>
  </div>
</template>

<style>
.cta {
  --cta-bg: var(--ui-bg);
  --cta-text: rgb(0 0 0 / 0.88);
  --cta-strong: #000;
  --cta-muted: rgb(0 0 0 / 0.61);
  --cta-subtle: rgb(0 0 0 / 0.45);
  --cta-faint: rgb(0 0 0 / 0.27);
  --cta-icon: rgb(0 0 0 / 0.447);
  --cta-tile-text: rgb(0 0 0 / 0.55);
  --cta-fill: rgb(0 0 0 / 0.06);
  --cta-fill-strong: rgb(0 0 0 / 0.1);
  --cta-hover: rgb(0 0 0 / 0.03);
  --cta-line: rgb(0 0 0 / 0.06);
  --cta-ring: rgb(0 0 0 / 0.06);
  --cta-drop: 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cta-tint-bg: rgb(0 96 226 / 0.07);
  --cta-mark-bg: rgb(0 96 226 / 0.1);
  --cta-focus: rgb(0 96 226 / 0.7);
  border-radius: 10px;
  background: var(--cta-bg);
  color: var(--cta-text);
  box-shadow: 0 0 0 0.5px var(--cta-ring), var(--cta-drop);
  font-size: 13px;
  line-height: 20px;
}
.dark .cta {
  --cta-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --cta-text: rgb(255 255 255 / 0.9);
  --cta-strong: #fff;
  --cta-muted: rgb(255 255 255 / 0.62);
  --cta-subtle: rgb(255 255 255 / 0.46);
  --cta-faint: rgb(255 255 255 / 0.3);
  --cta-icon: rgb(255 255 255 / 0.5);
  --cta-tile-text: rgb(255 255 255 / 0.62);
  --cta-fill: rgb(255 255 255 / 0.08);
  --cta-fill-strong: rgb(255 255 255 / 0.14);
  --cta-hover: rgb(255 255 255 / 0.04);
  --cta-line: rgb(255 255 255 / 0.08);
  --cta-ring: rgb(255 255 255 / 0.1);
  --cta-drop: 0 1px 2px rgb(0 0 0 / 0.4);
  --cta-tint-bg: rgb(77 141 255 / 0.14);
  --cta-mark-bg: rgb(77 141 255 / 0.24);
  --cta-focus: rgb(77 141 255 / 0.8);
}
.cta-card {
  background: var(--cta-bg);
  box-shadow: 0 0 0 0.5px var(--cta-ring), var(--cta-drop);
}
.cta-seg {
  margin: 0 -2px;
  padding: 2px;
  border-radius: 4px;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
  transition: background-color 200ms, color 200ms;
}
.cta-seg.cta-tint { background: var(--cta-tint-bg); color: var(--cta-strong); }
.cta-seg.cta-fade { color: var(--cta-faint); }
.cta-mark {
  position: relative;
  display: inline-grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  margin-left: 3px;
  padding: 0 4px;
  border-radius: 4px;
  vertical-align: text-top;
  background: var(--cta-fill);
  box-shadow: inset 0 0 0 0.5px var(--cta-line);
  color: var(--cta-muted);
  font-size: 10px;
  font-weight: 500;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background-color 160ms, color 160ms, opacity 200ms;
}
.cta-mark.cta-on { background: var(--cta-fill-strong); color: var(--cta-text); }
.cta-mark.cta-dim { opacity: 0.5; }
.cta-tile {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  border-radius: 4px;
  background: var(--cta-fill);
  color: var(--cta-tile-text);
  font-size: 9.5px;
  font-weight: 500;
  line-height: 1;
  overflow: hidden;
}
.cta-stack { box-shadow: 0 0 0 1.5px var(--cta-bg); }
.cta-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 28px;
  flex-shrink: 0;
  padding: 0 8px 0 6px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--cta-line);
  color: var(--cta-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms, color 140ms, opacity 200ms;
}
.cta-chip:hover, .cta-chip.cta-hot { background: var(--cta-hover); color: var(--cta-text); }
.cta-chip.cta-open { background: var(--cta-fill); color: var(--cta-text); }
.cta-chip.cta-dim { opacity: 0.5; }
.cta-mark:focus-visible, .cta-chip:focus-visible, .cta-btn:focus-visible, .cta-x-btn:focus-visible { outline: 2px solid var(--cta-focus); outline-offset: 2px; }
.cta-hl {
  margin: 0 -1px;
  border-radius: 3px;
  padding: 1px;
  background: var(--cta-mark-bg);
  color: var(--cta-text);
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.cta-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms, color 140ms;
}
.cta-btn svg, .cta-btn .iconify { transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms; }
.cta-btn.cta-card:hover { background: color-mix(in oklab, var(--cta-bg), var(--cta-strong) 3%); }
.cta-nudge:hover > :first-child { transform: translate(1px, -1px); }
.cta-push:hover > :last-child { transform: translateX(2px); }
.cta-ghost { color: var(--cta-muted); }
.cta-ghost:hover { background: var(--cta-fill); color: var(--cta-text); }
.cta-x-btn {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 6px;
  color: var(--cta-icon);
  cursor: pointer;
  transition: background-color 140ms, color 140ms;
}
.cta-x-btn:hover { background: var(--cta-fill); color: var(--cta-text); }
.cta-fold { transition: grid-template-rows 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms; }
.cta-fold-open { transition-delay: 0ms, 100ms; }
.cta-swap { animation: cta-in 320ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes cta-in {
  from { opacity: 0; filter: blur(2px); }
}
.cta-line-enter-active { transition: opacity 320ms cubic-bezier(0.22, 1, 0.36, 1), filter 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.cta-line-leave-active { transition: opacity 240ms, filter 240ms; }
.cta-line-enter-from, .cta-line-leave-to { opacity: 0; filter: blur(2px); }
@media (pointer: coarse) {
  .cta-mark::after { content: ''; position: absolute; inset: -8px -4px; }
  .cta-chip { height: 32px; }
  .cta-btn { height: 34px; }
}
@media (prefers-reduced-motion: reduce) {
  .cta *, .cta-fold { transition: none !important; animation: none !important; }
}
</style>
