<script lang="ts">
export type { DiffSegment } from './diff-words'
export { diffWords } from './diff-words'

export type Decision = 'pending' | 'accepted' | 'rejected'

export interface InlineDiffHandle {
  highlight: (index: number | null) => void
  accept: (index: number) => void
  reject: (index: number) => void
  acceptAll: () => void
  rejectAll: () => void
  undo: () => void
  reset: () => void
}

const quote = (s: string) => `“${s}”`

function describe(remove: string, insert: string) {
  if (!remove) return `insert ${quote(insert)}`
  if (!insert) return `remove ${quote(remove)}`
  return `replace ${quote(remove)} with ${quote(insert)}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { diffWords } from './diff-words'
import type { DiffSegment } from './diff-words'

const props = withDefaults(defineProps<{
  /** The text as it is now */
  original?: string
  /** The text the AI suggests – diffed word by word against original */
  suggested?: string
  /** Pre-computed segments instead of original and suggested */
  changes?: DiffSegment[]
  /** Small line at the top of the card, e.g. "Suggested by AI · Make it shorter" */
  label?: string
}>(), { original: '', suggested: '' })

const emit = defineEmits<{
  /** Every decision and undo, with the text so far – pending changes keep the original words */
  change: [text: string]
  /** The last pending change was decided, with the final text */
  done: [text: string]
}>()

const uid = useId()
const segments = computed<DiffSegment[]>(() => props.changes ?? diffWords(props.original, props.suggested))
/** Segment index of each change, in reading order */
const changeAt = computed(() => segments.value.flatMap((s, i) => (s.type === 'change' ? [i] : [])))
const total = computed(() => changeAt.value.length)

const decisions = ref<Decision[]>([])
// Before mounting, every change is pending
const stateOf = (i: number): Decision => decisions.value[i] ?? 'pending'
/** Each step: the changes one decision, Accept all or Reject all decided */
const history = ref<number[][]>([])
const reset = () => {
  decisions.value = changeAt.value.map(() => 'pending')
  history.value = []
  highlighted.value = null
  announce.value = ''
}
watch(segments, reset)

const highlighted = ref<number | null>(null)
const focused = ref<number | null>(null)
const announce = ref('')

const pending = computed(() => changeAt.value.flatMap((_, i) => (stateOf(i) === 'pending' ? [i] : [])))
const left = computed(() => pending.value.length)
const allDone = computed(() => total.value > 0 && left.value === 0)

function textSoFar() {
  return segments.value
    .map((s) => {
      if (s.type === 'equal') return s.text
      const d = decisions.value[changeAt.value.indexOf(segments.value.indexOf(s))]
      return d === 'accepted' ? s.insert : s.remove
    })
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1')
}

const changeEls = ref<(HTMLElement | null)[]>([])
const undoBtn = ref<HTMLButtonElement>()
const card = ref<HTMLElement>()
const body = ref<HTMLElement>()

function leftLabel(n: number) {
  return n === 0 ? 'All changes reviewed' : `${n} ${n === 1 ? 'suggestion' : 'suggestions'} left`
}

/** The next pending change after `from`, wrapping around */
function nextPending(from: number, dir = 1) {
  const list = pending.value
  if (!list.length) return null
  if (dir > 0) return list.find(i => i > from) ?? list[0]!
  return [...list].reverse().find(i => i < from) ?? list[list.length - 1]!
}

function decide(index: number, d: 'accepted' | 'rejected', move = true) {
  if (decisions.value[index] !== 'pending') return
  const hadFocus = focused.value === index
  decisions.value[index] = d
  history.value.push([index])
  announce.value = `${d === 'accepted' ? 'Accepted' : 'Rejected'}. ${leftLabel(left.value)}`
  const text = textSoFar()
  emit('change', text)
  if (!left.value) {
    highlighted.value = null
    emit('done', text)
    if (hadFocus) nextTick(() => undoBtn.value?.focus())
    return
  }
  const next = move ? nextPending(index) : null
  if (hadFocus && next !== null) nextTick(() => changeEls.value[next]?.focus())
  else if (highlighted.value === index) highlighted.value = null
}

function all(d: 'accepted' | 'rejected') {
  const list = pending.value
  if (!list.length) return
  for (const i of list) decisions.value[i] = d
  history.value.push(list)
  highlighted.value = null
  announce.value = `${d === 'accepted' ? 'Accepted' : 'Rejected'} all. ${leftLabel(0)}`
  const text = textSoFar()
  emit('change', text)
  emit('done', text)
  nextTick(() => undoBtn.value?.focus())
}

function undo() {
  const last = history.value.pop()
  if (!last) return
  for (const i of last) decisions.value[i] = 'pending'
  announce.value = `Undone. ${leftLabel(left.value)}`
  emit('change', textSoFar())
  nextTick(() => changeEls.value[last[0]!]?.focus())
}

function step(dir: number) {
  const from = focused.value ?? highlighted.value ?? (dir > 0 ? -1 : total.value)
  const next = nextPending(from, dir)
  if (next === null) return
  if (focused.value !== null) changeEls.value[next]?.focus()
  else {
    highlighted.value = next
    nextTick(() => scrollIntoView(next))
  }
}

function scrollIntoView(i: number) {
  const el = changeEls.value[i]
  if (!el) return
  const r = el.getBoundingClientRect()
  if (r.top >= 0 && r.bottom <= window.innerHeight) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
}

function onChangeKey(e: KeyboardEvent, i: number) {
  const k = e.key.toLowerCase()
  if (k === 'y' || e.key === 'Enter') {
    e.preventDefault()
    decide(i, 'accepted')
  }
  else if (k === 'n' || e.key === 'Backspace') {
    e.preventDefault()
    decide(i, 'rejected')
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).blur()
    highlighted.value = null
  }
}

function onCardKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && highlighted.value !== null) highlighted.value = null
}

// The popover sits above the change it reviews, inside the card
const active = computed(() => focused.value ?? highlighted.value)
const pop = ref<{ left: number, top: number, below: boolean } | null>(null)
// Hidden, the popover keeps its last place so it fades out where it was
const shown = ref(false)
const popEl = ref<HTMLElement>()

function place() {
  const i = active.value
  if (i === null || decisions.value[i] !== 'pending' || !card.value) {
    shown.value = false
    return
  }
  const el = changeEls.value[i]
  if (!el) return
  const c = card.value.getBoundingClientRect()
  // Client rects include any CSS zoom or scale on an ancestor; offsets do not
  const k = c.width / card.value.offsetWidth || 1
  const r = el.getClientRects()[0] ?? el.getBoundingClientRect()
  const w = popEl.value?.offsetWidth || 211
  const h = popEl.value?.offsetHeight || 36
  const center = (r.left - c.left + r.width / 2) / k
  const left = Math.max(8, Math.min(c.width / k - w - 8, center - w / 2))
  let top = (r.top - c.top) / k - h - 6
  const below = top < 8
  if (below) top = (r.bottom - c.top) / k + 6
  pop.value = { left, top, below }
  shown.value = true
}

watch([active, decisions], () => nextTick(place), { deep: true })
let ro: ResizeObserver | undefined
onMounted(() => {
  reset()
  ro = new ResizeObserver(() => place())
  if (card.value) ro.observe(card.value)
})
onBeforeUnmount(() => ro?.disconnect())

function onPopAccept() {
  if (active.value !== null) decide(active.value, 'accepted')
}
function onPopReject() {
  if (active.value !== null) decide(active.value, 'rejected')
}

function aria(i: number, remove: string, insert: string) {
  return `Suggestion ${i + 1} of ${total.value}: ${describe(remove, insert)}. Press Y to accept, N to reject`
}

defineExpose<InlineDiffHandle>({
  highlight: (i) => {
    highlighted.value = i !== null && decisions.value[i] === 'pending' ? i : null
  },
  accept: i => decide(i, 'accepted'),
  reject: i => decide(i, 'rejected'),
  acceptAll: () => all('accepted'),
  rejectAll: () => all('rejected'),
  undo,
  reset,
})

</script>

<template>
  <div
    ref="card"
    class="idf @container relative min-w-0 rounded-[10px] bg-default text-[13px] leading-5 text-default"
    @keydown="onCardKey"
  >
    <div class="px-4 pt-4 pb-[18px] @max-[360px]:px-3.5 @max-[360px]:pt-3.5 @max-[360px]:pb-4">
      <div v-if="label" class="mb-2 flex h-4 min-w-0 items-center gap-1.5 text-xs leading-4 text-muted">
        <svg class="size-4 shrink-0" viewBox="0 0 16 16" aria-hidden="true">
          <path class="idf-spark" d="M8.61 1.74c.33 2.8 1.46 3.94 4.26 4.26-2.8.33-3.94 1.46-4.26 4.26-.33-2.8-1.46-3.94-4.26-4.26 2.8-.33 3.94-1.46 4.26-4.26Z" />
          <path class="idf-spark" d="M13.05 10.4c.13 1.05.7 1.62 1.75 1.75-1.05.13-1.62.7-1.75 1.75-.13-1.05-.7-1.62-1.75-1.75 1.05-.13 1.62-.7 1.75-1.75Z" />
        </svg>
        <span class="truncate" :title="label">{{ label }}</span>
      </div>
      <p ref="body" class="m-0 text-(length:--idf-text-size,13px) leading-(--idf-text-leading,22px) break-words whitespace-pre-line">
        <template v-for="(s, si) in segments" :key="si">
          <span v-if="s.type === 'equal'">{{ s.text }}</span>
          <template v-else>
            <template v-for="ci in [changeAt.indexOf(si)]" :key="ci">
              <span
                :ref="(el) => (changeEls[ci] = el as HTMLElement | null)"
                class="idf-change rounded"
                :data-state="stateOf(ci)"
                :data-active="active === ci && stateOf(ci) === 'pending' || undefined"
                :role="stateOf(ci) === 'pending' ? 'button' : undefined"
                :tabindex="stateOf(ci) === 'pending' ? 0 : undefined"
                :aria-label="stateOf(ci) === 'pending' ? aria(ci, s.remove, s.insert) : undefined"
                @focus="focused = ci"
                @blur="focused = focused === ci ? null : focused"
                @keydown="onChangeKey($event, ci)"
                @click="highlighted = ci"
              ><del
                v-if="s.remove"
                class="idf-del rounded"
                :aria-hidden="stateOf(ci) === 'accepted' || undefined"
              >{{ s.remove }}</del><ins
                v-if="s.insert"
                class="idf-ins rounded"
                :class="s.remove && 'ml-[3px]'"
                :aria-hidden="stateOf(ci) === 'rejected' || undefined"
              >{{ s.insert }}</ins></span>
            </template>
          </template>
        </template>
      </p>
    </div>

    <div class="idf-bar relative py-2 pr-2 pl-4 @max-[360px]:pl-3.5">
      <div class="idf-tools flex h-7 items-center gap-2" :data-hidden="allDone || undefined" :inert="allDone || undefined">
        <span class="flex min-w-0 items-center gap-2 text-muted">
          <span class="idf-count flex h-5 min-w-5 items-center justify-center rounded-[5px] px-1.5 text-xs/5 font-medium text-default tabular-nums">{{ left }}</span>
          <span class="truncate @max-[400px]:sr-only">{{ left === 1 ? 'suggestion' : 'suggestions' }}</span>
        </span>
        <span class="ml-auto flex shrink-0 items-center gap-2">
          <span class="flex items-center gap-0.5 @max-[360px]:hidden">
            <button type="button" class="idf-icon idf-focus flex size-7 items-center justify-center rounded-md" :disabled="allDone" aria-label="Previous suggestion" @mousedown.prevent @click="step(-1)">
              <UIcon name="i-lucide-chevron-left" class="size-[18px]" />
            </button>
            <button type="button" class="idf-icon idf-focus flex size-7 items-center justify-center rounded-md" :disabled="allDone" aria-label="Next suggestion" @mousedown.prevent @click="step(1)">
              <UIcon name="i-lucide-chevron-right" class="size-[18px]" />
            </button>
          </span>
          <button type="button" class="idf-btn idf-focus h-(--idf-button-height,28px) shrink-0 rounded-md px-2.5 text-(length:--idf-action-size,13px) font-medium" :disabled="allDone" @click="all('rejected')">
            Reject all
          </button>
          <button type="button" class="idf-primary idf-focus h-(--idf-button-height,28px) shrink-0 rounded-md px-2.5 text-(length:--idf-action-size,13px) font-medium" :disabled="allDone" @click="all('accepted')">
            Accept all
          </button>
        </span>
      </div>
      <div class="idf-done absolute top-2 right-2 left-4 flex @max-[360px]:left-3.5 h-7 items-center gap-2" :data-shown="allDone || undefined" :aria-hidden="!allDone || undefined" :inert="!allDone || undefined">
        <span class="flex flex-1 items-center gap-1.5 font-medium">
          <svg class="size-4" viewBox="0 0 16 16" aria-hidden="true"><path class="idf-check" d="M4.35 8.1 6.9 10.45 12.85 4.35" pathLength="1" /></svg>
          All changes reviewed
        </span>
        <button ref="undoBtn" type="button" class="idf-btn idf-focus flex h-(--idf-button-height,28px) items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" :disabled="!history.length" @click="undo">
          <UIcon name="i-lucide-undo-2" class="idf-dim size-4" />
          Undo
        </button>
      </div>
    </div>

    <div
      ref="popEl"
      role="group"
      aria-label="Review suggestion"
      class="idf-pop absolute top-0 left-0 z-10 flex gap-1 rounded-[10px] p-1"
      :data-shown="shown || undefined"
      :data-below="pop?.below || undefined"
      :aria-hidden="!shown || undefined"
      :style="pop ? { left: `${pop.left}px`, top: `${pop.top}px` } : undefined"
    >
      <button type="button" tabindex="-1" class="idf-primary idf-pb flex h-7 items-center gap-1.5 rounded-md pr-1.5 pl-2 font-medium" aria-label="Accept suggestion" @mousedown.prevent @click="onPopAccept">
        <UIcon name="i-lucide-check" class="m-[1.625px] size-[12.75px]" />
        Accept
        <kbd class="idf-kbd idf-kbd--on ml-auto">Y</kbd>
      </button>
      <button type="button" tabindex="-1" class="idf-btn idf-pb flex h-7 items-center gap-1.5 rounded-md pr-1.5 pl-2 font-medium" aria-label="Reject suggestion" @mousedown.prevent @click="onPopReject">
        <UIcon name="i-lucide-x" class="idf-dim m-px size-[14px]" />
        Reject
        <kbd class="idf-kbd ml-auto">N</kbd>
      </button>
    </div>

    <span :id="`${uid}-live`" class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
  </div>
</template>

<style>
.idf {
  --ui-idf-del: rgb(240 68 56);
  --ui-idf-ins: rgb(95 200 138);
  --ui-idf-spark: rgb(0 96 226 / 0.765);
  --ui-idf-check: #1e8a4f;
  --ui-idf-focus: rgb(0 96 226 / 0.7);
  --ui-text-highlighted: #000;
  --ui-text: rgb(0 0 0 / 0.88);
  --ui-text-muted: rgb(0 0 0 / 0.61);
  --ui-text-dimmed: rgb(0 0 0 / 0.45);
  --ui-bg: #fff;
  --idf-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 2px 4px rgb(0 0 0 / 0.05);
  --idf-out: cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow: var(--idf-ring);
}
.dark .idf {
  --ui-idf-del: rgb(255 107 95);
  --ui-idf-ins: rgb(125 207 159);
  --ui-idf-spark: #4fb0fe;
  --ui-idf-check: #5fd08f;
  --ui-idf-focus: rgb(77 141 255 / 0.8);
  --ui-text-highlighted: #fff;
  --ui-text: rgb(255 255 255 / 0.9);
  --ui-text-muted: rgb(255 255 255 / 0.62);
  --ui-text-dimmed: rgb(255 255 255 / 0.46);
  --ui-bg: #1c1c1e;
  --idf-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  -webkit-font-smoothing: antialiased;
}
.idf-spark { fill: var(--ui-idf-spark); }
.idf-focus:focus { outline: none; }
.idf-focus:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.idf-change:focus-visible { outline: 2px solid var(--ui-idf-focus); outline-offset: 2px; }
.idf-change { outline: none; cursor: pointer; }
.idf-change[data-state="accepted"], .idf-change[data-state="rejected"] { cursor: auto; }

.idf-del, .idf-ins {
  text-decoration: none;
  padding: 1px 2px;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  transition: background-color 360ms ease, color 360ms ease, text-decoration-color 300ms ease, font-size 460ms var(--idf-out), opacity 300ms ease, padding 460ms var(--idf-out), margin 460ms var(--idf-out);
}
.idf-del {
  color: var(--ui-text-dimmed);
  background: color-mix(in srgb, var(--ui-idf-del) 8%, transparent);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--ui-idf-del) 70%, transparent);
}
.idf-ins { color: var(--ui-text); background: color-mix(in srgb, var(--ui-idf-ins) 10%, transparent); }
.dark .idf-del { background: color-mix(in srgb, var(--ui-idf-del) 14%, transparent); }
.dark .idf-ins { background: color-mix(in srgb, var(--ui-idf-ins) 14%, transparent); }
.idf-change[data-active] .idf-del { background: color-mix(in srgb, var(--ui-idf-del) 12%, transparent); }
.idf-change[data-active] .idf-ins { background: color-mix(in srgb, var(--ui-idf-ins) 14%, transparent); }
.dark .idf-change[data-active] .idf-del { background: color-mix(in srgb, var(--ui-idf-del) 22%, transparent); }
.dark .idf-change[data-active] .idf-ins { background: color-mix(in srgb, var(--ui-idf-ins) 22%, transparent); }

/* The dropped side shrinks to nothing, the kept side loses its tint */
.idf-change[data-state="accepted"] .idf-del,
.idf-change[data-state="rejected"] .idf-ins { font-size: 0; opacity: 0; padding: 0; margin: 0; }
.idf-change[data-state="accepted"] .idf-ins { background: transparent; padding: 0; margin: 0; }
.idf-change[data-state="rejected"] .idf-del { background: transparent; color: var(--ui-text); text-decoration-color: transparent; padding: 0; }

.idf-bar { border-top: 0.87px solid rgb(0 0 0 / 0.06); }
.dark .idf-bar { border-top-color: rgb(255 255 255 / 0.08); }
.idf-count { background: rgb(0 0 0 / 0.06); }
.dark .idf-count { background: rgb(255 255 255 / 0.08); }
.idf-icon { color: rgb(0 0 0 / 0.447); }
.idf-icon:hover { background: rgb(0 0 0 / 0.04); color: var(--ui-text); }
.dark .idf-icon { color: rgb(255 255 255 / 0.5); }
.dark .idf-icon:hover { background: rgb(255 255 255 / 0.06); }
.idf-dim { color: rgb(0 0 0 / 0.447); }
.dark .idf-dim { color: rgb(255 255 255 / 0.5); }
.idf-btn { background: var(--ui-bg); color: var(--ui-text-highlighted); box-shadow: var(--idf-ring); }
.idf-btn:hover { background: color-mix(in srgb, var(--ui-text) 4%, var(--ui-bg)); }
.idf-primary { background: rgb(0 0 0 / 0.88); color: #fcfcfc; }
.idf-primary:hover { background: #000; }
.dark .idf-primary { background: rgb(255 255 255 / 0.9); color: #1c1c1e; }
.dark .idf-primary:hover { background: #fff; }

.idf-tools, .idf-done { transition: opacity 320ms ease 80ms, filter 320ms ease 80ms, transform 460ms var(--idf-out) 80ms; }
.idf-tools[data-hidden], .idf-done:not([data-shown]) {
  opacity: 0;
  filter: blur(2px);
  transform: translateY(4px);
  pointer-events: none;
  transition: opacity 260ms ease, filter 260ms ease, transform 420ms var(--idf-out);
}
.idf-bar button { transition: opacity 160ms ease; }
.idf-bar button:disabled { opacity: 0.4; }
.idf-check { fill: none; stroke: var(--ui-idf-check); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; }
.idf-done[data-shown] .idf-check { animation: idf-draw 420ms var(--idf-out) 220ms forwards; }
@keyframes idf-draw { to { stroke-dashoffset: 0; } }

.idf-pop {
  background: var(--ui-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 2px 6px rgb(0 0 0 / 0.05);
  opacity: 0;
  transform: translateY(4px) scale(0.96);
  visibility: hidden;
  pointer-events: none;
  transition: opacity 160ms ease, transform 240ms var(--idf-out), visibility 0s 240ms;
}
.idf-pop[data-below] { transform: translateY(-4px) scale(0.96); }
.dark .idf-pop { background: #232326; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6); }
.dark .idf-pop .idf-btn { background: #232326; }
.idf-pop[data-shown] {
  opacity: 1;
  visibility: visible;
  transform: none;
  pointer-events: auto;
  transition: opacity 160ms ease, transform 280ms var(--idf-out), visibility 0s;
}
.idf-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  background: rgb(0 0 0 / 0.06);
  color: rgb(0 0 0 / 0.45);
}
.idf-kbd--on { background: rgb(255 255 255 / 0.16); color: rgb(255 255 255 / 0.66); }
.dark .idf-kbd { background: rgb(255 255 255 / 0.08); color: rgb(255 255 255 / 0.46); }
.dark .idf-kbd--on { background: rgb(0 0 0 / 0.08); color: rgb(28 28 30 / 0.6); }
@media (pointer: coarse) {
  .idf-pb { height: 40px; padding-inline: 14px; }
  .idf-pb .idf-kbd { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .idf-del, .idf-ins, .idf-tools, .idf-done, .idf-tools[data-hidden], .idf-done:not([data-shown]), .idf-pop, .idf-pop[data-shown], .idf-bar button { transition: none; animation: none; }
  .idf-done[data-shown] .idf-check { animation: none; stroke-dashoffset: 0; }
}
</style>
