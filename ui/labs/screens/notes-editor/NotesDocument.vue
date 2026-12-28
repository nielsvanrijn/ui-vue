<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'
import NotesInkCover from './NotesInkCover.vue'
import NotesSection from './NotesSection.vue'
import type { NoteDoc, NoteInk, NoteSection } from './data'
import { scaleOf } from '../../effects/space'
import { calm, linesOf, PACE, pieces, wipe, type Box, type Point } from './veil'

const props = defineProps<{
  doc: NoteDoc
  inks: NoteInk[]
  /** Ids of private sections and documents that are shown for now */
  opened: Set<string>
  author: string
  from: () => Point | undefined
}>()

const emit = defineEmits<{
  /** Something a reader would see has changed */
  edit: [patch: Partial<NoteDoc>]
  section: [id: string, patch: Partial<NoteSection>]
  lock: [id: string, origin: Point]
  /** Shows or covers a private section, or the whole document by its own id */
  open: [id: string, origin: Point]
  add: [after: string | undefined]
  remove: [id: string]
  /** The paragraph the caret is in */
  caret: [text: string]
}>()

const closed = computed(() => !!props.doc.onlyMe && !props.opened.has(props.doc.id))
const veiled = (s: NoteSection) => closed.value || (!!s.private && !props.opened.has(s.id))
function noteFor(s: NoteSection, i: number) {
  if (closed.value) return i ? undefined : 'Only you can open this document'
  return s.private ? 'Readers will not see this section' : undefined
}

const words = computed(() => props.doc.sections
  .map(s => `${s.heading} ${s.html.replace(/<[^>]*>/g, ' ')}`).join(' ').split(/\s+/).filter(Boolean).length)

const root = useTemplateRef<HTMLElement>('root')
const scroller = useTemplateRef<HTMLElement>('scroller')
const column = useTemplateRef<HTMLElement>('column')
const cover = useTemplateRef<InstanceType<typeof NotesInkCover>>('cover')
const ink = useTemplateRef<InstanceType<typeof InkSmoke>>('ink')
const parts = useTemplateRef<InstanceType<typeof NotesSection>[]>('parts')
const title = useTemplateRef<HTMLElement>('title')
const firstTitle = props.doc.title

let timers: ReturnType<typeof setTimeout>[] = []
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))
let stop: (() => void) | undefined

/** Unseen boxes that together cover each line: they go up in smoke while the real text is wiped away */
const puffs = ref<(Box & { key: number })[]>([])
let count = 0

async function smoke(lines: Box[], from: Point) {
  const host = column.value
  const view = scroller.value?.getBoundingClientRect()
  if (!host || !view || calm()) return
  const area = host.getBoundingClientRect()
  const k = scaleOf(host)
  const mine = pieces(lines.filter(l => l.y + l.h > view.top && l.y < view.bottom), 210 * k)
    .map(l => ({ key: ++count, x: (l.x - area.left) / k, y: (l.y - area.top) / k, w: l.w / k, h: l.h / k }))
  if (!mine.length) return
  puffs.value.push(...mine)
  await nextTick()
  const els = new Map(mine.map(p => [p.key, host.querySelector<HTMLElement>(`[data-puff="${p.key}"]`)]))
  let last = 0
  for (const p of mine) {
    const el = els.get(p.key)
    if (!el) continue
    const wait = Math.hypot(area.left + (p.x + p.w / 2) * k - from.x, area.top + (p.y + p.h / 2) * k - from.y) / k * PACE
    last = Math.max(last, wait)
    later(() => ink.value?.trigger(from, { preset: 'vanish', target: el, intensity: 1.3 }), wait)
  }
  later(() => els.forEach(el => el && ink.value?.end(el)), last + 4200)
  later(() => (puffs.value = puffs.value.filter(p => !els.has(p.key))), last + 5200)
}

/** Brings the cover into view and pours it */
function pour() {
  const el = scroller.value
  const far = el?.scrollTop ?? 0
  el?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })
  later(() => cover.value?.pour(), far > 20 && !calm() ? 500 : 0)
}

function goTo(id: string) {
  const el = scroller.value
  const to = el?.querySelector<HTMLElement>(`#note-${id}`)
  if (!el || !to) return
  const k = scaleOf(el)
  el.scrollTo({ top: el.scrollTop + (to.getBoundingClientRect().top - el.getBoundingClientRect().top) / k - 24, behavior: calm() ? 'auto' : 'smooth' })
}

// The paragraph with the caret, and the formatting at that spot
const block = shallowRef<HTMLElement>()
const marks = ref({ bold: false, italic: false, quote: false, list: false })
function onSelection() {
  const at = document.getSelection()?.anchorNode
  const el = at instanceof HTMLElement ? at : at?.parentElement
  const field = el?.closest<HTMLElement>('.nes-body')
  if (!el || !field || !root.value?.contains(field)) return
  marks.value = {
    bold: document.queryCommandState('bold'),
    italic: document.queryCommandState('italic') && !el.closest('blockquote'),
    quote: !!el.closest('blockquote'),
    list: document.queryCommandState('insertUnorderedList'),
  }
  const found = el.closest<HTMLElement>('p, li, blockquote')
  if (!found || busy) return
  block.value = found
  emit('caret', found.textContent?.trim() ?? '')
}
onMounted(() => {
  document.execCommand('defaultParagraphSeparator', false, 'p')
  document.addEventListener('selectionchange', onSelection)
})
onBeforeUnmount(() => {
  document.removeEventListener('selectionchange', onSelection)
  timers.forEach(clearTimeout)
  timers = []
  stop?.()
})

function partOf(node?: Node | null) {
  return parts.value?.find(p => node && p.el?.contains(node))
}

function format(kind: 'bold' | 'italic' | 'quote' | 'list') {
  if (!partOf(document.getSelection()?.anchorNode)) {
    const i = props.doc.sections.findIndex(s => !veiled(s))
    const id = props.doc.sections[i]?.id
    if (!id) return
    scroller.value?.querySelector<HTMLElement>(`#note-${id} .nes-body`)?.focus()
  }
  if (kind === 'quote') document.execCommand('formatBlock', false, marks.value.quote ? 'p' : 'blockquote')
  else document.execCommand(kind === 'list' ? 'insertUnorderedList' : kind)
  onSelection()
}

function add() {
  const at = document.getSelection()?.anchorNode
  const el = at instanceof HTMLElement ? at : at?.parentElement
  const host = root.value?.contains(at ?? null) ? el?.closest<HTMLElement>('.nes') : null
  emit('add', host?.id.replace('note-', ''))
}
async function focusSection(id: string) {
  await nextTick()
  const field = scroller.value?.querySelector<HTMLElement>(`#note-${id} .nes-head`)
  field?.focus({ preventScroll: true })
  goTo(id)
}
async function focusTitle() {
  await nextTick()
  title.value?.focus()
}

/** The asked paragraph is tinted; without a text the tint goes */
function ask(on: boolean) {
  root.value?.querySelectorAll('[data-asked]').forEach(el => el.removeAttribute('data-asked'))
  if (on) block.value?.setAttribute('data-asked', '')
}

let busy = false
/** The caret's paragraph goes up in smoke and the new words settle in its place */
function replace(text: string, from: Point) {
  const el = block.value
  if (!el?.isConnected || busy || el.closest('[inert]')) return false
  const field = el.closest<HTMLElement>('.nes-body')
  const swap = () => {
    ask(false)
    const old = el.offsetHeight
    field?.focus({ preventScroll: true })
    const range = document.createRange()
    range.selectNodeContents(el)
    const picked = document.getSelection()
    picked?.removeAllRanges()
    picked?.addRange(range)
    document.execCommand('insertText', false, text)
    busy = false
    onSelection()
    const now = block.value
    if (!now || calm()) return
    now.animate([{ height: `${old}px` }, { height: `${now.offsetHeight}px` }], { duration: 420, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' })
    now.animate([{ opacity: 0, filter: 'blur(7px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 750, easing: 'cubic-bezier(0.2, 0.6, 0.2, 1)' })
  }
  busy = true
  if (calm()) {
    swap()
    return true
  }
  // Start at the paragraph's own edge, so the wait does not grow with the distance to the button
  const r = el.getBoundingClientRect()
  const start = { x: Math.min(from.x, r.right), y: Math.min(Math.max(from.y, r.top), r.bottom) }
  smoke(linesOf(el), start)
  stop = wipe(el, start, false, swap)
  return true
}

defineExpose({ pour, goTo, replace, ask, focusSection, focusTitle })

const tools = [
  { kind: 'bold', label: 'Bold', icon: 'i-lucide-bold' },
  { kind: 'italic', label: 'Italic', icon: 'i-lucide-italic' },
  { kind: 'quote', label: 'Quote', icon: 'i-lucide-quote' },
  { kind: 'list', label: 'Bulleted list', icon: 'i-lucide-list' },
] as const
</script>

<template>
  <div ref="root" class="relative min-h-0 flex-1">
    <div ref="scroller" class="ned-scroll absolute inset-0 bottom-0.5 overflow-x-hidden overflow-y-auto">
      <div ref="column" class="relative mx-auto max-w-190 px-5 pt-5 pb-28">
        <NotesInkCover
          ref="cover"
          :inks="inks"
          :published="!!doc.published"
          :ink="doc.ink"
          :print="doc.print"
          @update:ink="emit('edit', { ink: $event })"
          @update:print="emit('edit', { print: $event })"
        />

        <div class="mx-auto max-w-160 pt-8">
          <h1
            ref="title"
            class="ned-title"
            contenteditable="plaintext-only"
            role="textbox"
            aria-label="Title"
            data-empty="Untitled"
            spellcheck="false"
            @input="emit('edit', { title: title?.textContent ?? '' })"
            @keydown.enter.prevent="parts?.[0]?.focus()"
            v-text="firstTitle"
          />
          <p class="mt-2.5 mb-7 text-[13px]/5 text-muted">
            {{ author }}<span class="mx-1.5" aria-hidden="true">·</span>{{ doc.updated }}<span class="mx-1.5" aria-hidden="true">·</span>{{ Math.max(1, Math.round(words / 200)) }} min read
          </p>

          <NotesSection
            v-for="(s, i) in doc.sections"
            :key="s.id"
            ref="parts"
            :section="s"
            :veiled="veiled(s)"
            :shown="!closed && !!s.private && opened.has(s.id)"
            :note="noteFor(s, i)"
            :open-label="closed ? 'Open' : undefined"
            :smoke="smoke"
            :from="from"
            @heading="emit('section', s.id, { heading: $event })"
            @body="emit('section', s.id, { html: $event })"
            @lock="emit('lock', s.id, $event)"
            @open="emit('open', closed ? doc.id : s.id, $event)"
            @remove="emit('remove', s.id)"
          />
        </div>

        <span
          v-for="p in puffs"
          :key="p.key"
          :data-puff="p.key"
          class="pointer-events-none absolute rounded-full"
          :style="{ left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px` }"
          aria-hidden="true"
        />
      </div>
    </div>

    <!-- One body of smoke over the page, so plumes from different lines run into each other -->
    <InkSmoke ref="ink" color="var(--ned-wet)" :spread="0" class="pointer-events-none absolute! inset-0 z-10 flex!">
      <span class="block size-full" />
    </InkSmoke>

    <div class="ned-foot pointer-events-none absolute inset-x-0 -bottom-2 z-20 flex justify-center pt-14 pb-7">
      <div role="toolbar" aria-label="Formatting" class="ned-tools pointer-events-auto flex h-11 items-center gap-0.5 rounded-full bg-default px-1.5">
        <button
          v-for="t in tools"
          :key="t.kind"
          type="button"
          class="ned-tool grid size-8 cursor-pointer place-items-center rounded-full"
          :aria-label="t.label"
          :title="t.label"
          :aria-pressed="marks[t.kind]"
          :disabled="closed"
          @mousedown.prevent
          @click="format(t.kind)"
        >
          <UIcon :name="t.icon" class="size-4" />
        </button>
        <span class="mx-1.5 h-4 w-px bg-accented" aria-hidden="true" />
        <button type="button" class="ned-tool flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px]/5 font-medium" :disabled="closed" @mousedown.prevent @click="add">
          <UIcon name="i-lucide-plus" class="size-4" />Section
        </button>
        <span class="mx-1.5 h-4 w-px bg-accented" aria-hidden="true" />
        <span class="pr-3 pl-1 text-[13px]/5 text-muted tabular-nums">{{ words }} words</span>
      </div>
    </div>
  </div>
</template>

<style>
.ned-scroll {
  scrollbar-width: thin;
  scrollbar-color: var(--ui-bg-accented) transparent;
}

.ned-title {
  font: 600 38px/44px var(--ned-serif);
  letter-spacing: -0.022em;
  color: var(--ui-text-highlighted);
  outline: none;
  text-wrap: balance;
  overflow-wrap: break-word;
}

.ned-title:empty::before {
  content: attr(data-empty);
  color: var(--ui-text-dimmed);
}

.ned-foot {
  background: linear-gradient(transparent, var(--ui-bg) 60%) no-repeat;
}

.ned-tools {
  box-shadow: 0 0 0 1px var(--ui-border), 0 10px 28px -12px rgb(0 0 0 / 0.32);
}

.dark .ned-tools {
  background: var(--ui-bg-elevated);
}

.ned-tool {
  color: var(--ui-text-toned);
  transition: background-color 0.15s, color 0.15s;
}

.ned-tool:hover:enabled {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-accented);
}

.ned-tool[aria-pressed='true'] {
  color: var(--ned-text);
  background: color-mix(in oklab, var(--ned-ink) 16%, transparent);
}

.ned-tool:disabled {
  cursor: default;
  opacity: 0.4;
}
</style>
