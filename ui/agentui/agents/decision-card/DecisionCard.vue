<script lang="ts">
export type PreviewBlocks = 'illustration' | 'checklist' | 'chart' | 'table'

export interface DecisionOption {
  id: string
  title: string
  summary?: string
  recommended?: boolean
  /** Image URL for the tile – or use the preview slot */
  preview?: string
  /** A gray sketch for the tile when there is no image */
  blocks?: PreviewBlocks
}

export interface DecisionFact { label: string, value: string }

export interface Decision {
  id: string
  question: string
  task?: string
  /** "decision" rows, "pick" tiles with previews, or "approval" with facts */
  kind?: 'decision' | 'pick' | 'approval'
  options?: DecisionOption[]
  facts?: DecisionFact[]
}

export type DecisionAnswer = { option: string } | { text: string } | 'approve' | 'decline'

export interface DecisionCardLabels {
  needsYou: string
  later: string
  show: string
  recommended: string
  approve: string
  decline: string
  own: string
  send: string
  previous: string
  next: string
  waiting: (n: number) => string
  of: (i: number, n: number) => string
}

const LABELS: DecisionCardLabels = {
  needsYou: 'Needs you',
  later: 'Later',
  show: 'Show',
  recommended: 'Recommended',
  approve: 'Approve',
  decline: 'Decline',
  own: 'Something else…',
  send: 'Send',
  previous: 'Previous decision',
  next: 'Next decision',
  waiting: n => `${n} ${n === 1 ? 'decision' : 'decisions'} waiting`,
  of: (i, n) => `${i} of ${n}`,
}

// Gray sketches for tiles without an image: [x, y, w, h, rx, tone] on a 120×80 board
type Sk = [number, number, number, number, number, 's' | 'm' | 'f']
const SKETCH: Record<PreviewBlocks, Sk[]> = {
  illustration: [[48, 16, 24, 20, 5, 'm'], [34, 44, 52, 4, 2, 'm'], [42, 52, 36, 3, 1.5, 'f'], [50, 61, 20, 7, 3.5, 's']],
  checklist: [
    [12, 12, 44, 5, 2.5, 'm'], [12, 22, 96, 3, 1.5, 'f'], [12, 22, 32, 3, 1.5, 's'],
    [12, 34, 8, 8, 4, 's'], [26, 36, 54, 4, 2, 'm'], [12, 48, 8, 8, 4, 'f'], [26, 50, 46, 4, 2, 'f'], [12, 62, 8, 8, 4, 'f'], [26, 64, 38, 4, 2, 'f'],
  ],
  chart: [...[22, 32, 18, 40, 28, 46].map((h, k): Sk => [14 + k * 16, 68 - h, 10, h, 2, 'f']), [34, 12, 52, 12, 6, 's']],
  table: [[12, 12, 96, 6, 3, 'm'], ...[0, 1, 2, 3, 4].map((k): Sk => [12, 26 + k * 10, 96, 4, 2, k ? 'f' : 's'])],
}

interface Row { id: string, title: string, summary?: string, recommended?: boolean, answer: DecisionAnswer, option?: DecisionOption }
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<{
  /** The open decisions, oldest first – drop the answered one in @decide */
  decisions: Decision[]
  /** Start folded to "2 decisions waiting · Show" */
  defaultFolded?: boolean
  /** Change it to bring the card up – it unfolds, pulses once and focuses the selected row */
  reveal?: number
  labels?: Partial<DecisionCardLabels>
}>(), { defaultFolded: false })

const emit = defineEmits<{
  decide: [id: string, answer: DecisionAnswer]
  later: [id: string]
}>()
defineSlots<{ preview?: (p: { option: DecisionOption, decision: Decision }) => unknown }>()

const L = computed(() => ({ ...LABELS, ...props.labels }))
const uid = useId()
const root = ref<HTMLElement>()

// Answered decisions leave at once, even before the parent drops them
const answered = ref(new Set<string>())
watch(() => props.decisions.map(d => d.id), (ids) => {
  const keep = new Set(ids)
  if ([...answered.value].some(id => !keep.has(id))) answered.value = new Set([...answered.value].filter(id => keep.has(id)))
})
const open = computed(() => props.decisions.filter(d => !answered.value.has(d.id)))

const currentId = ref<string | null>(null)
const index = computed(() => {
  const i = open.value.findIndex(d => d.id === currentId.value)
  return i < 0 ? 0 : i
})
const current = computed(() => open.value[index.value] ?? null)
watch(current, d => (currentId.value = d?.id ?? null), { immediate: true })

const folded = ref(props.defaultFolded)
const announce = ref('')
const pulse = ref(0)

const kind = computed(() => current.value?.kind ?? 'decision')
const rows = computed<Row[]>(() => {
  const d = current.value
  if (!d) return []
  if (kind.value === 'approval') {
    return [
      { id: 'approve', title: L.value.approve, answer: 'approve' },
      { id: 'decline', title: L.value.decline, answer: 'decline' },
    ]
  }
  return (d.options ?? []).slice(0, 5).map(o => ({ id: o.id, title: o.title, summary: o.summary, recommended: o.recommended, answer: { option: o.id }, option: o }))
})

// The selected row per decision; the recommended one first
const selected = ref<Record<string, number>>({})
const sel = computed(() => {
  const d = current.value
  if (!d) return 0
  const s = selected.value[d.id]
  if (s != null) return Math.min(s, rows.value.length - 1)
  return Math.max(0, rows.value.findIndex(r => r.recommended))
})
function setSel(i: number) {
  if (current.value) selected.value = { ...selected.value, [current.value.id]: i }
}

const text = ref('')
const field = ref<HTMLInputElement>()

function focusRow(i = sel.value) {
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-dc-row="${i}"]`)?.focus({ preventScroll: true }))
}
function focusSel(selector: string) {
  nextTick(() => root.value?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }))
}

function answer(a: DecisionAnswer, label: string) {
  const d = current.value
  if (!d) return
  const hadFocus = !!root.value?.contains(document.activeElement)
  answered.value = new Set([...answered.value, d.id])
  text.value = ''
  emit('decide', d.id, a)
  const left = open.value.length
  announce.value = `${label}. ${left ? L.value.waiting(left) : ''}`.trim()
  if (hadFocus && left) focusRow()
}
function pickRow(i: number) {
  const r = rows.value[i]
  if (r) answer(r.answer, r.title)
}
function sendText() {
  const t = text.value.trim()
  if (t) answer({ text: t }, t)
}

function later() {
  const d = current.value
  if (!d) return
  folded.value = true
  emit('later', d.id)
  announce.value = `${L.value.later}. ${L.value.waiting(open.value.length)}`
  focusSel('[data-dc-show]')
}
function show() {
  folded.value = false
  focusRow()
}
function page(step: number) {
  const n = open.value.length
  if (n < 2) return
  currentId.value = open.value[(index.value + step + n) % n]!.id
  text.value = ''
}

watch(() => props.reveal, () => {
  if (!open.value.length) return
  folded.value = false
  pulse.value++
  focusRow()
})

function onRowsKey(e: KeyboardEvent) {
  const n = rows.value.length
  const tiles = kind.value === 'pick'
  const prevKeys = tiles ? ['ArrowLeft', 'ArrowUp'] : ['ArrowUp']
  const nextKeys = tiles ? ['ArrowRight', 'ArrowDown'] : ['ArrowDown']
  if (nextKeys.includes(e.key)) {
    e.preventDefault()
    if (sel.value >= n - 1) return field.value?.focus()
    setSel(sel.value + 1)
    focusRow()
  }
  else if (prevKeys.includes(e.key)) {
    e.preventDefault()
    setSel(Math.max(0, sel.value - 1))
    focusRow()
  }
  else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    setSel(e.key === 'Home' ? 0 : n - 1)
    focusRow()
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    pickRow(sel.value)
  }
}

function onCardKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    return later()
  }
  if (e.target === field.value || e.metaKey || e.ctrlKey || e.altKey) return
  const k = Number(e.key)
  if (!Number.isInteger(k) || k < 1) return
  if (k <= rows.value.length) {
    e.preventDefault()
    pickRow(k - 1)
  }
  else if (k === rows.value.length + 1) {
    e.preventDefault()
    field.value?.focus()
  }
}

function onFieldKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    sendText()
  }
  else if (e.key === 'ArrowUp' && !text.value) {
    e.preventDefault()
    focusRow(rows.value.length - 1)
    setSel(rows.value.length - 1)
  }
}

// After the last answer the card folds away; its content is clipped ahead of the layout
function beforeLeave(el: Element) {
  const h = el as HTMLElement
  h.style.height = `${h.offsetHeight}px`
  h.style.overflow = 'hidden'
  const box = h.querySelector<HTMLElement>('.dc-box')
  if (box) box.style.clipPath = 'inset(-40px)'
  void h.offsetHeight
}
function leave(el: Element, done: () => void) {
  const h = el as HTMLElement
  const box = h.querySelector<HTMLElement>('.dc-box')
  requestAnimationFrame(() => {
    h.style.height = '0px'
    h.style.opacity = '0'
    if (box) {
      box.style.transition = 'clip-path 420ms cubic-bezier(0.15, 1, 0.03, 1)'
      box.style.clipPath = 'inset(-40px -40px 100% -40px)'
    }
  })
  const dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420
  setTimeout(done, dur)
}
</script>

<template>
  <Transition :css="false" @before-leave="beforeLeave" @leave="leave">
    <div v-if="current" ref="root" class="dc @container w-full min-w-0 text-[13px] leading-5">
      <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

      <div
        :key="`${current.id}-${pulse}-${folded}`"
        class="dc-box"
        :class="pulse ? 'dc-pulse' : undefined"
        role="group"
        :aria-labelledby="folded ? `${uid}-fold` : `${uid}-q`"
        @keydown="onCardKey"
      >
        <!-- Folded to one line -->
        <div v-if="folded" class="flex h-7 items-center gap-2 pr-0.5 pl-1.5">
          <span class="dc-badge">{{ L.needsYou }}</span>
          <span :id="`${uid}-fold`" class="dc-t3 min-w-0 flex-1 truncate text-[12px]">{{ L.waiting(open.length) }}</span>
          <button type="button" data-dc-show class="dc-link" @click="show">
            {{ L.show }}
          </button>
        </div>

        <template v-else>
          <!-- Head -->
          <div class="flex h-7 items-center gap-2 pr-0.5 pl-1.5">
            <span class="dc-badge">{{ L.needsYou }}</span>
            <span class="dc-t3 min-w-0 flex-1 truncate text-[12px]">{{ current.task }}</span>
            <span class="flex shrink-0 items-center gap-1">
              <span v-if="open.length > 1" class="dc-t3 flex items-center gap-0.5 text-[12px] tabular-nums">
                <button type="button" data-dc-prev class="dc-arrow" :aria-label="L.previous" @click="page(-1); focusSel('[data-dc-prev]')">
                  <svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6s-6 4.419-6 6s6 6 6 6" /></svg>
                </button>
                <span class="px-1.5">{{ L.of(index + 1, open.length) }}</span>
                <button type="button" data-dc-next class="dc-arrow" :aria-label="L.next" @click="page(1); focusSel('[data-dc-next]')">
                  <svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6s6 4.419 6 6s-6 6-6 6" /></svg>
                </button>
              </span>
              <button type="button" class="dc-link" aria-keyshortcuts="Escape" @click="later">
                {{ L.later }}
              </button>
            </span>
          </div>

          <div class="mt-0.5 flex flex-col gap-1">
            <p :id="`${uid}-q`" class="dc-clamp dc-t1 m-0 px-1.5 pt-1 pb-0.5 text-[14px] leading-5 font-medium">
              {{ current.question }}
            </p>

            <!-- Facts of an approval -->
            <dl v-if="kind === 'approval' && current.facts?.length" class="m-0 grid gap-0.5 px-1.5 pt-0.5 pb-1">
              <div v-for="f in current.facts.slice(0, 3)" :key="f.label" class="grid grid-cols-[56px_minmax(0,1fr)] gap-3">
                <dt class="dc-t3 truncate">
                  {{ f.label }}
                </dt>
                <dd class="dc-t1 m-0 truncate" :title="f.value">
                  {{ f.value }}
                </dd>
              </div>
            </dl>

            <!-- Options -->
            <div
              role="listbox"
              :aria-labelledby="`${uid}-q`"
              :aria-orientation="kind === 'pick' ? 'horizontal' : 'vertical'"
              :class="kind === 'pick' ? 'grid grid-cols-3 gap-1 @max-[420px]:grid-cols-1 @max-[420px]:gap-0' : 'flex flex-col'"
              @keydown="onRowsKey"
            >
              <template v-for="(r, i) in rows" :key="r.id">
                <!-- Tile -->
                <div
                  v-if="kind === 'pick'"
                  role="option"
                  :data-dc-row="i"
                  :tabindex="i === sel ? 0 : -1"
                  :aria-selected="i === sel"
                  :aria-keyshortcuts="String(i + 1)"
                  class="dc-tile min-w-0 cursor-pointer rounded-[10px] p-1 outline-none"
                  @click="pickRow(i)"
                  @focus="setSel(i)"
                >
                  <div class="dc-tile-box relative aspect-[3/2] rounded-[7px] p-1.5 @max-[420px]:hidden">
                    <slot v-if="r.option" name="preview" :option="r.option" :decision="current">
                      <img v-if="r.option.preview" :src="r.option.preview" alt="" class="size-full rounded-md object-cover">
                      <svg v-else-if="r.option.blocks" viewBox="0 0 120 80" class="block size-full" aria-hidden="true">
                        <rect x="0.5" y="0.5" width="119" height="79" rx="6" class="dc-sk-bg" />
                        <rect v-for="(b, k) in SKETCH[r.option.blocks]" :key="k" :x="b[0]" :y="b[1]" :width="b[2]" :height="b[3]" :rx="b[4]" :class="`dc-sk-${b[5]}`" />
                      </svg>
                    </slot>
                    <span v-if="r.recommended" class="dc-tag dc-tag-float absolute top-1.5 right-[5px]">{{ L.recommended }}</span>
                  </div>
                  <div class="mt-[6.5px] flex min-w-0 items-start gap-2 px-0.5 pb-0.5">
                    <span class="dc-num dc-num-sm">{{ i + 1 }}</span>
                    <span class="dc-t1 min-w-0 flex-1 truncate font-medium" :title="r.title">{{ r.title }}</span>
                    <span v-if="r.recommended" class="dc-tag dc-narrow">{{ L.recommended }}</span>
                  </div>
                </div>

                <!-- Row -->
                <div
                  v-else
                  role="option"
                  :data-dc-row="i"
                  :tabindex="i === sel ? 0 : -1"
                  :aria-selected="i === sel"
                  :aria-keyshortcuts="String(i + 1)"
                  class="dc-row flex cursor-pointer items-center gap-2.5 rounded-lg py-1 pr-2 pl-1.5 outline-none"
                  :class="r.summary ? 'min-h-11' : 'min-h-9'"
                  @click="pickRow(i)"
                  @focus="setSel(i)"
                >
                  <span class="dc-num">{{ i + 1 }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="dc-clamp dc-t1 block leading-5 font-medium" :title="r.title">{{ r.title }}</span>
                    <span v-if="r.summary" class="dc-t3 block truncate text-[12px] leading-4">{{ r.summary }}</span>
                  </span>
                  <span v-if="r.recommended" class="dc-tag shrink-0">{{ L.recommended }}</span>
                </div>
              </template>
            </div>

            <!-- Own words -->
            <label class="dc-own flex h-9 cursor-text items-center gap-2.5 rounded-lg px-1.5">
              <span class="dc-num" aria-hidden="true">{{ rows.length + 1 }}</span>
              <input
                ref="field"
                v-model="text"
                type="text"
                class="dc-t1 h-7 min-w-0 flex-1 bg-transparent outline-none"
                :placeholder="L.own"
                :aria-label="L.own"
                :aria-keyshortcuts="String(rows.length + 1)"
                enterkeyhint="send"
                @keydown="onFieldKey"
              >
              <button type="button" class="dc-send" :class="{ 'dc-send-on': text.trim() }" :tabindex="text.trim() ? 0 : -1" :aria-hidden="!text.trim()" :aria-label="L.send" @click="sendText">
                <svg class="size-[0.7rem]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5.5V19m6-8s-4.419-6-6-6s-6 6-6 6" /></svg>
              </button>
            </label>
          </div>
        </template>
      </div>
    </div>
  </Transition>
</template>

<style>
.dc {
  --dc-card: var(--ui-bg);
  --dc-t1: color-mix(in oklab, var(--ui-text-highlighted) 88%, transparent);
  --dc-t2: color-mix(in oklab, var(--ui-text-highlighted) 61%, transparent);
  --dc-t3: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  --dc-fill: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
  --dc-hover: color-mix(in oklab, var(--ui-text-highlighted) 4%, transparent);
  --dc-tile: color-mix(in oklab, var(--ui-text-highlighted) 2.4%, transparent);
  --dc-tile-ring: color-mix(in oklab, var(--ui-text-highlighted) 6%, transparent);
  --dc-sk-s: color-mix(in oklab, var(--ui-text-highlighted) 42%, transparent);
  --dc-sk-m: color-mix(in oklab, var(--ui-text-highlighted) 16%, transparent);
  --dc-sk-f: color-mix(in oklab, var(--ui-text-highlighted) 7%, transparent);
  --dc-ring: 0 0 0 0.5px rgb(0 0 0 / 0.07), 0 1px 2px rgb(0 0 0 / 0.05);
  --dc-shadow: var(--dc-ring), 0 10px 28px -12px rgb(0 0 0 / 0.16);
  --dc-tag-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dc-badge-bg: color-mix(in oklab, #ff9c00 16%, transparent);
  --dc-badge: #b25e00;
  --dc-ph: color-mix(in oklab, var(--ui-text-highlighted) 36%, transparent);
}
.dark .dc {
  --dc-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --dc-t1: color-mix(in oklab, var(--ui-text-highlighted) 90%, transparent);
  --dc-t2: color-mix(in oklab, var(--ui-text-highlighted) 62%, transparent);
  --dc-fill: color-mix(in oklab, var(--ui-text-highlighted) 7%, transparent);
  --dc-hover: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
  --dc-tile: color-mix(in oklab, var(--ui-text-highlighted) 3.5%, transparent);
  --dc-tile-ring: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
  --dc-sk-s: color-mix(in oklab, var(--ui-text-highlighted) 50%, transparent);
  --dc-sk-m: color-mix(in oklab, var(--ui-text-highlighted) 20%, transparent);
  --dc-sk-f: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
  --dc-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --dc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  --dc-tag-ring: var(--dc-ring);
  --dc-badge-bg: color-mix(in oklab, #fb6a00 14.5%, transparent);
  --dc-badge: #ffb35c;
  --dc-ph: color-mix(in oklab, var(--ui-text-highlighted) 32%, transparent);
}
.dc { transition: height 420ms cubic-bezier(0.23, 1, 0.32, 1), opacity 260ms ease; }
.dc-t1 { color: var(--dc-t1); }
.dc-t3 { color: var(--dc-t3); }
.dc-box {
  padding: 6px;
  border-radius: 14px;
  background: var(--dc-card);
  box-shadow: var(--dc-shadow);
  color: var(--dc-t2);
  animation: dc-in 260ms ease;
}
@keyframes dc-in { from { opacity: 0; } }
.dc-badge,
.dc-tag {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  white-space: nowrap;
}
.dc-badge { background: var(--dc-badge-bg); color: var(--dc-badge); }
.dc-tag { background: var(--dc-fill); color: var(--dc-t3); }
.dc-tag-float { background: var(--dc-card); box-shadow: var(--dc-tag-ring); }
.dc-narrow { display: none; }
@container (max-width: 420px) { .dc-narrow { display: inline-flex; } }
.dc-num {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--dc-fill);
  color: var(--dc-t3);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  transition: background-color 120ms ease;
}
.dc-num-sm { width: 20px; height: 20px; font-size: 11px; }
.dc-clamp {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.dc-row, .dc-tile, .dc-own { transition: background-color 120ms ease, box-shadow 120ms ease; }
.dc-row:hover, .dc-tile:hover { background: var(--dc-hover); }
.dc-row:hover .dc-num, .dc-tile:hover .dc-num { background: var(--ui-bg-accented); }
.dc-row:focus-visible,
.dc-tile:focus-visible { box-shadow: inset 0 0 0 2px var(--color-blue-500); }
.dc-tile-box { background: var(--dc-tile); box-shadow: inset 0 0 0 1px var(--dc-tile-ring); }
.dc-sk-bg { fill: var(--dc-card); }
.dc-sk-s { fill: var(--dc-sk-s); }
.dc-sk-m { fill: var(--dc-sk-m); }
.dc-sk-f { fill: var(--dc-sk-f); }
.dc-own:hover { background: var(--dc-hover); }
.dc-own:focus-within { background: var(--dc-hover); box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.dc-own input::placeholder { color: var(--dc-ph); }
.dc-link {
  flex-shrink: 0;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--dc-t2);
  transition: background-color 140ms ease, color 140ms ease;
}
.dc-link:hover { color: var(--dc-t1); background: var(--dc-hover); }
.dc-arrow {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--dc-t3);
  transition: background-color 140ms ease, color 140ms ease;
}
.dc-arrow:hover { background: var(--dc-hover); color: var(--dc-t1); }
.dc-send {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 1.2rem;
  height: 1.2rem;
  margin-left: 2px;
  border-radius: 999px;
  background: color-mix(in oklab, var(--ui-text-highlighted) 92%, transparent);
  color: var(--ui-bg);
  opacity: 0;
  transform: scale(0.8);
  pointer-events: none;
  transition: opacity 140ms ease, transform 180ms cubic-bezier(0.23, 1, 0.32, 1);
}
.dc-send-on { opacity: 1; transform: none; pointer-events: auto; }
.dc-link:focus-visible,
.dc-arrow:focus-visible,
.dc-send:focus-visible { outline: 2px solid var(--color-blue-500); outline-offset: 1px; }
.dc-pulse { animation: dc-pulse 900ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes dc-pulse {
  0% { background-color: var(--dc-card); }
  30% { background-color: var(--ui-bg-elevated); }
  100% { background-color: var(--dc-card); }
}
@media (pointer: coarse) {
  .dc-row { min-height: 2.75rem; }
  .dc-link, .dc-arrow { position: relative; height: 2rem; min-width: 2rem; }
  .dc-link::after, .dc-arrow::after { content: ''; position: absolute; inset: -4px; }
}
@media (prefers-reduced-motion: reduce) {
  .dc, .dc * { transition: none !important; animation: none !important; }
}
</style>
