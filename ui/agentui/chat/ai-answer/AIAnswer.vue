<script lang="ts">
const DEFAULT_REASONS = ['Not accurate', 'Wrong source', 'Too long', 'Out of date']
// Cards pop in one after another, then writing starts
const CARD_DELAY = 120
const CARD_STAGGER = 90
const READ_HOLD = 580
const FIRST_WORD = 40
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import Gloss from '../../agents/_shared/Gloss.vue'
import AnswerLine from './AnswerLine.vue'
import { copyText, parseAnswer, plainAnswer, type AnswerSource, type AnswerUnit } from './answer'

export interface AIAnswerProps {
  /** Shown as the title above the sources */
  question?: string
  sources?: AnswerSource[]
  /** Blank lines: paragraphs · "- ": list · **bold** · [1] or [1,3]: citations. May grow while streaming; a different text starts over */
  answer: string
  /** More text is still coming – keeps the cursor going once it has caught up */
  streaming?: boolean
  /** Stream the text in; false shows it at once */
  animate?: boolean
  /** Words per second while streaming in */
  speed?: number
  /** Related questions below the finished answer */
  followUps?: string[]
  /** Shows a Regenerate button; the answer streams in again */
  onRegenerate?: () => void
  /** Called when Stop is clicked while writing – cancel your request here */
  onStop?: () => void
  feedbackReasons?: string[]
  /** Its own card with hairline shadows; off, it takes on the surface it sits in */
  framed?: boolean
}

const props = withDefaults(defineProps<AIAnswerProps>(), {
  sources: () => [],
  streaming: false,
  animate: true,
  speed: 38,
  followUps: () => [],
  feedbackReasons: () => DEFAULT_REASONS,
  framed: false,
})
const emit = defineEmits<{
  followUp: [question: string]
  feedback: [value: 'up' | 'down', reason?: string]
  copy: [text: string]
}>()

const id = useId()
const parsed = computed(() => parseAnswer(props.answer, props.sources.length))

type Phase = 'reading' | 'writing' | 'done'
const phase = ref<Phase>(props.animate ? 'reading' : 'done')
const shown = ref(props.animate ? 0 : Number.MAX_SAFE_INTEGER)
const cardsIn = ref(!props.animate)
const stopped = ref(false)
const tookMs = ref<number | null>(null)
const announce = ref('')
const reduced = ref(false)
let startedAt = 0
let timer: ReturnType<typeof setTimeout> | undefined

// Up to three cards fit the row, two below 480px – the rest is a "+N" tile
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
const narrow = ref(false)
const cardCount = computed(() => Math.min(props.sources.length, narrow.value ? 2 : 3))
const extra = computed(() => props.sources.length - cardCount.value)
const tiles = computed(() => cardCount.value + (extra.value ? 1 : 0))

function finish() {
  phase.value = 'done'
  tookMs.value = startedAt ? Date.now() - startedAt : null
}

// Units follow the clock, so a busy main thread doesn't stretch the stream
let writeAt = 0
let waiting = false
const interval = () => 1000 / Math.max(1, props.speed)

function step() {
  clearTimeout(timer)
  if (phase.value !== 'writing') return
  const total = parsed.value.total
  if (shown.value < total) {
    const due = Math.floor((performance.now() - writeAt) / interval()) + 1
    shown.value = reduced.value ? total : Math.min(total, Math.max(shown.value + 1, due))
    // Out of view a glance now and then keeps up with the clock
    const next = onScreen.value ? shown.value : Math.min(total, shown.value + Math.ceil(500 / interval()))
    timer = setTimeout(step, Math.max(0, writeAt + next * interval() - performance.now()))
  }
  else if (!props.streaming) finish()
  else waiting = true
}

watch(onScreen, on => on && shown.value > 0 && shown.value < parsed.value.total && step())

function resume() {
  waiting = false
  writeAt = performance.now() - shown.value * interval()
  step()
}

function write(delay: number) {
  clearTimeout(timer)
  phase.value = 'writing'
  writeAt = performance.now() + delay
  timer = setTimeout(step, delay)
}

function start(withReading: boolean) {
  clearTimeout(timer)
  waiting = false
  stopped.value = false
  tookMs.value = null
  startedAt = Date.now()
  if (!props.animate) {
    shown.value = Number.MAX_SAFE_INTEGER
    cardsIn.value = true
    if (props.streaming) phase.value = 'writing'
    else finish()
    return
  }
  shown.value = 0
  if (withReading && !reduced.value) {
    cardsIn.value = false
    phase.value = 'reading'
    // Let the hidden cards paint once so their entrance transitions run; writing waits for them
    nextTick(() => requestAnimationFrame(() => {
      if (phase.value !== 'reading') return
      cardsIn.value = true
      timer = setTimeout(() => write(FIRST_WORD), CARD_DELAY + tiles.value * CARD_STAGGER + READ_HOLD)
    }))
  }
  else {
    cardsIn.value = true
    write(FIRST_WORD)
  }
}

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  start(true)
})
onBeforeUnmount(() => clearTimeout(timer))

watch(() => props.answer, (next, prev) => {
  if (stopped.value) return
  if (prev && next.startsWith(prev)) {
    if (phase.value === 'done') {
      phase.value = 'writing'
      waiting = true
    }
    if (waiting) resume()
  }
  else start(false)
})
watch(() => props.streaming, (s) => {
  if (!s && waiting) resume()
})
watch(phase, (p, before) => {
  if (p === 'done' && before !== 'done') announce.value = stopped.value ? 'Answer stopped' : 'Answer complete'
})

function stop() {
  props.onStop?.()
  clearTimeout(timer)
  stopped.value = true
  cardsIn.value = true
  finish()
}

function regenerate() {
  props.onRegenerate?.()
  feedback.value = null
  reasonsOpen.value = false
  reason.value = null
  start(false)
}

const visibleShown = computed(() => (phase.value === 'done' && !stopped.value ? Number.MAX_SAFE_INTEGER : shown.value))
// A line only hears about its own words, so the lines before and after the one being written stay as they are
const shownIn = (units: AnswerUnit[]) => Math.max(units[0]?.i ?? 0, Math.min((units.at(-1)?.i ?? 0) + 1, visibleShown.value))
const cursorIn = (units: AnswerUnit[]) => (cursor.value >= (units[0]?.i ?? 0) && cursor.value <= (units.at(-1)?.i ?? -1) ? cursor.value : -1)
const cursor = computed(() => (phase.value === 'writing' ? Math.min(shown.value, parsed.value.total) - 1 : -2))

// Hovering a chip lights its source cards, hovering a card lights its chips
const hotFromChip = ref<number[]>([])
const hotFromCard = ref<number[]>([])
const tileLit = computed(() => hotFromChip.value.some(i => i >= cardCount.value))

// Copy and feedback
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  const text = plainAnswer(props.answer, props.sources)
  await copyText(text)
  emit('copy', text)
  copied.value = true
  announce.value = 'Answer copied'
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = false), 1600)
}
onBeforeUnmount(() => clearTimeout(copiedTimer))

const feedback = ref<'up' | 'down' | null>(null)
const reasonsOpen = ref(false)
const reason = ref<string | null>(null)
function thumbsUp() {
  feedback.value = feedback.value === 'up' ? null : 'up'
  reasonsOpen.value = false
  reason.value = null
  if (feedback.value === 'up') {
    emit('feedback', 'up')
    announce.value = 'Thanks for the feedback'
  }
}
function thumbsDown() {
  if (feedback.value === 'down') {
    feedback.value = null
    reasonsOpen.value = false
    reason.value = null
    return
  }
  feedback.value = 'down'
  reason.value = null
  reasonsOpen.value = true
}
function pickReason(r: string) {
  reason.value = r
  reasonsOpen.value = false
  emit('feedback', 'down', r)
  announce.value = `Thanks – noted: ${r}`
}

const took = computed(() => (tookMs.value == null ? '' : `${(Math.max(100, tookMs.value) / 1000).toFixed(1)}s`))
const label = computed(() => {
  if (phase.value === 'reading') return `Reading ${props.sources.length} ${props.sources.length === 1 ? 'source' : 'sources'}`
  if (phase.value === 'writing') return 'Writing'
  return stopped.value ? 'Stopped' : 'Answer'
})
const status = computed(() => {
  if (reasonsOpen.value) return 'What went wrong?'
  if (reason.value) return 'Thanks – noted'
  if (feedback.value === 'up') return 'Thanks for the feedback'
  return took.value ? `${stopped.value ? 'Stopped after' : 'Answered in'} ${took.value}` : ''
})

// Height glides as the answer grows
const inner = ref<HTMLElement>()
const height = ref<number>()
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    height.value = inner.value?.offsetHeight
    narrow.value = (root.value?.clientWidth ?? 640) < 480
  })
  if (inner.value) ro.observe(inner.value)
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <article
    ref="root"
    class="aia w-full max-w-[640px] min-w-0 text-[13px]/5 text-(--aia-fg)"
    :class="framed && 'aia-framed rounded-[10px]'"
    :aria-labelledby="question ? `${id}-q` : undefined"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div class="aia-glide overflow-hidden" :style="height ? { height: `${height}px` } : undefined">
      <div ref="inner" class="flow-root">
        <div :class="framed ? 'px-5 pt-5 pb-4' : 'pb-4'">
          <h3 v-if="question" :id="`${id}-q`" class="m-0 mb-3.5 text-[15px]/6 font-medium text-(--aia-strong)">
            {{ question }}
          </h3>

          <!-- Sources -->
          <div
            v-if="sources.length"
            class="grid gap-2"
            :style="{ gridTemplateColumns: `repeat(${cardCount}, minmax(0, 1fr))${extra ? ' 52px' : ''}` }"
          >
            <component
              :is="s.href ? 'a' : 'div'"
              v-for="(s, i) in sources.slice(0, cardCount)"
              :key="i"
              :href="s.href"
              target="_blank"
              rel="noopener noreferrer"
              class="aia-card flex min-w-0 flex-col gap-1 rounded-lg px-2.5 pt-2 pb-[9px]"
              :class="[cardsIn && 'aia-in', hotFromChip.includes(i) && 'aia-lit']"
              :style="{ '--aia-d': `${CARD_DELAY + i * CARD_STAGGER}ms` }"
              @mouseenter="hotFromCard = [i]"
              @mouseleave="hotFromCard = []"
            >
              <span class="flex items-center gap-1.5 text-xs/4 text-(--aia-muted)">
                <span class="aia-fav"><UIcon :name="s.icon ?? 'i-lucide-file-text'" class="size-[10.5px]" /></span>
                <span class="min-w-0 flex-1 truncate">{{ s.name }}</span>
                <span class="text-[10px]/4 font-medium tracking-[0.5px] text-(--aia-dim) tabular-nums">{{ i + 1 }}</span>
              </span>
              <span class="line-clamp-2 font-medium text-(--aia-strong)">{{ s.title }}</span>
            </component>
            <div
              v-if="extra"
              class="aia-card flex flex-col justify-between rounded-lg px-2.5 pt-2 pb-[9px]"
              :class="[cardsIn && 'aia-in', tileLit && 'aia-lit']"
              :style="{ '--aia-d': `${CARD_DELAY + cardCount * CARD_STAGGER}ms` }"
              :title="sources.slice(cardCount).map(s => s.title).join(', ')"
              @mouseenter="hotFromCard = sources.slice(cardCount).map((_, k) => cardCount + k)"
              @mouseleave="hotFromCard = []"
            >
              <span class="font-medium text-(--aia-strong)">+{{ extra }}</span>
              <span class="text-xs/4 text-(--aia-muted)">more</span>
            </div>
          </div>

          <!-- Answer -->
          <p class="m-0 mt-4 mb-1.5 flex items-center gap-1.5 text-xs/4 text-(--aia-muted)">
            <span class="aia-mark relative size-4 shrink-0" :class="phase !== 'done' && 'aia-busy'" aria-hidden="true">
              <span class="aia-mark-big absolute inset-0"><svg viewBox="0 0 16 16" class="block size-4"><path d="M6.55 2.2C7.2 4.9 8.6 6.3 11.3 6.95 8.6 7.6 7.2 9 6.55 11.7 5.9 9 4.5 7.6 1.8 6.95 4.5 6.3 5.9 4.9 6.55 2.2Z" /></svg></span>
              <span class="aia-mark-small absolute inset-0"><svg viewBox="0 0 16 16" class="block size-4"><path d="M12 9.6c.34 1.42.98 2.16 2.5 2.5-1.52.34-2.16 1.08-2.5 2.5-.34-1.42-.98-2.16-2.5-2.5 1.52-.34 2.16-1.08 2.5-2.5Z" /></svg></span>
            </span>
            <span :key="label" class="aia-label">{{ label }}<Gloss v-if="phase !== 'done'" class="aia-shimmer" :text="label" /></span>
          </p>
          <div class="aia-answer" :aria-busy="phase !== 'done'">
            <span v-if="phase === 'writing' && shown === 0" class="aia-caret ml-0!" aria-hidden="true" />
            <template v-for="(b, bi) in parsed.blocks" :key="bi">
              <p v-if="b.type === 'p' && (b.units[0]?.i ?? 0) < visibleShown" class="m-0 mb-2 last:mb-0">
                <AnswerLine :units="b.units" :shown="shownIn(b.units)" :cursor="cursorIn(b.units)" :sources="sources" :lit="hotFromCard" :animate="animate && !reduced" :boundary="root" @hover="r => (hotFromChip = r ?? [])" />
              </p>
              <ul v-else-if="b.type === 'ul' && (b.items[0]?.[0]?.i ?? 0) < visibleShown" class="m-0 mb-2 list-disc pl-[18px] last:mb-0">
                <template v-for="(item, ii) in b.items" :key="ii">
                  <li v-if="(item[0]?.i ?? 0) < visibleShown" class="mb-1 pl-0.5 last:mb-0">
                    <AnswerLine :units="item" :shown="shownIn(item)" :cursor="cursorIn(item)" :sources="sources" :lit="hotFromCard" :animate="animate && !reduced" :boundary="root" @hover="r => (hotFromChip = r ?? [])" />
                  </li>
                </template>
              </ul>
            </template>
          </div>

          <!-- Follow-ups -->
          <div v-if="phase === 'done' && !stopped && followUps.length" class="mt-4 grid">
            <span class="aia-rise pb-1 text-[10px]/4 font-medium tracking-[0.5px] text-(--aia-faint) uppercase">Related</span>
            <button
              v-for="(q, qi) in followUps"
              :key="q"
              type="button"
              class="aia-rise aia-follow flex w-full cursor-pointer items-center justify-between gap-3 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
              :style="{ animationDelay: `${85 + qi * 65}ms` }"
              @click="emit('followUp', q)"
            >
              <span class="min-w-0 truncate">{{ q }}</span>
              <UIcon name="i-lucide-chevron-right" mode="svg" class="aia-glyph aia-chev size-4 shrink-0 translate-x-[0.7px] text-(--aia-dim)" />
            </button>
          </div>
        </div>

        <!-- Actions -->
        <div class="aia-foot flex h-11 items-center justify-between gap-3 pr-3 pl-2" :class="!framed && 'pl-0'">
          <button v-if="phase !== 'done'" type="button" class="aia-stop aia-fade" @click="stop">
            <span class="size-2 rounded-[2px] bg-(--aia-fg)" aria-hidden="true" />
            Stop
          </button>
          <template v-else>
            <div class="aia-acts flex gap-0.5">
              <button type="button" class="aia-action" :aria-label="copied ? 'Copied' : 'Copy answer'" :title="copied ? 'Copied' : 'Copy'" @click="copy">
                <UIcon v-if="copied" name="i-lucide-check" mode="svg" class="aia-glyph size-[14.4px]" />
                <svg v-else viewBox="0 0 16 16" class="aia-copy size-4" aria-hidden="true">
                  <rect x="4" y="2" width="10" height="10" rx="2" />
                  <rect x="2" y="4" width="10" height="10" rx="2" />
                </svg>
              </button>
              <button v-if="onRegenerate" type="button" class="aia-action" aria-label="Regenerate" title="Regenerate" @click="regenerate">
                <UIcon name="i-lucide-rotate-cw" mode="svg" class="aia-glyph aia-redo size-[14px]" />
              </button>
              <button type="button" class="aia-action" :class="feedback === 'up' && 'aia-on'" aria-label="Good answer" :aria-pressed="feedback === 'up'" @click="thumbsUp">
                <UIcon name="i-lucide-thumbs-up" mode="svg" class="aia-glyph aia-solid size-[14px]" />
              </button>
              <button
                type="button"
                class="aia-action"
                :class="feedback === 'down' && 'aia-on'"
                aria-label="Bad answer"
                :aria-pressed="feedback === 'down'"
                :aria-expanded="reasonsOpen"
                @click="thumbsDown"
              >
                <UIcon name="i-lucide-thumbs-up" mode="svg" class="aia-glyph aia-solid size-[14px] -scale-y-100" />
              </button>
            </div>
            <span v-if="status" :key="status" class="aia-fade shrink-0 truncate text-xs/4 text-(--aia-faint) tabular-nums">{{ status }}</span>
          </template>
        </div>
        <div v-if="reasonsOpen" class="aia-fade flex flex-wrap gap-2 px-3 pt-1 pb-3" :class="!framed && 'px-0'" role="group" aria-label="What went wrong?">
          <button
            v-for="r in feedbackReasons"
            :key="r"
            type="button"
            class="aia-reason"
            @click="pickReason(r)"
          >
            {{ r }}
          </button>
        </div>
      </div>
    </div>
  </article>
</template>

<style>
/* The source preview is teleported, so it carries the colours too */
.aia, .aia-pop {
  --aia-bg: #fff;
  --aia-fg: rgb(0 0 0 / 0.88);
  --aia-strong: #000;
  --aia-muted: rgb(0 0 0 / 0.61);
  --aia-faint: rgb(0 0 0 / 0.45);
  --aia-icon-a: 0.447;
  --aia-dim: rgb(0 0 0 / 0.27);
  --aia-line: rgb(0 0 0 / 0.06);
  --aia-chip: rgb(0 0 0 / 0.06);
  --aia-chip-hover: rgb(0 0 0 / 0.1);
  --aia-tint: rgb(0 0 0 / 0.02);
  --aia-fav-ring: rgb(0 0 0 / 0.1);
  --aia-accent: rgb(0 96 226 / 0.765);
  --aia-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --aia-lit-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.14);
  --aia-pop-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.25);
}
.dark .aia, .dark .aia-pop {
  --aia-bg: #1c1c1e;
  --aia-fg: rgb(255 255 255 / 0.9);
  --aia-strong: #fff;
  --aia-muted: rgb(255 255 255 / 0.62);
  --aia-faint: rgb(255 255 255 / 0.46);
  --aia-icon-a: 0.5;
  --aia-dim: rgb(255 255 255 / 0.28);
  --aia-line: rgb(255 255 255 / 0.08);
  --aia-chip: rgb(255 255 255 / 0.08);
  --aia-chip-hover: rgb(255 255 255 / 0.13);
  --aia-tint: rgb(255 255 255 / 0.024);
  --aia-fav-ring: rgb(255 255 255 / 0.14);
  --aia-accent: rgb(79 176 254);
  --aia-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --aia-lit-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.16);
  --aia-pop-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
}
.aia-framed { background: var(--aia-bg); box-shadow: var(--aia-shadow); }
.aia-glide { transition: height 400ms cubic-bezier(0.22, 1, 0.36, 1); }

.aia-card {
  background: var(--aia-bg);
  box-shadow: var(--aia-shadow);
  opacity: 0;
  transform: translateY(4px) scale(0.97);
  transition: opacity 450ms cubic-bezier(0.22, 1, 0.36, 1) var(--aia-d, 0ms), transform 450ms cubic-bezier(0.22, 1, 0.36, 1) var(--aia-d, 0ms), box-shadow 150ms, background-color 150ms;
}
.aia-card.aia-in { opacity: 1; transform: translateY(0) scale(1); }
a.aia-card:hover, .aia-card.aia-lit { background: var(--aia-tint); box-shadow: var(--aia-lit-shadow); }
.aia-card:focus-visible, .aia-cite:focus-visible, .aia-action:focus-visible, .aia-stop:focus-visible, .aia-reason:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.aia-fav {
  display: grid;
  place-items: center;
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 4px;
  overflow: hidden;
  background: #fff;
  color: #000;
  box-shadow: 0 0 0 0.5px var(--aia-fav-ring);
  font-size: 10.5px;
}

.aia-mark { fill: var(--aia-accent); }
.aia-mark-big { transform-origin: 6.55px 6.95px; }
.aia-mark-small { transform-origin: 12px 12.1px; }
.aia-busy .aia-mark-big { animation: aia-breathe 1.4s ease-in-out infinite; }
.aia-busy .aia-mark-small { animation: aia-twinkle 1.4s ease-in-out infinite; }
.aia-label { position: relative; animation: aia-fade 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-shimmer { --gloss: var(--aia-strong); }

.aia-answer li::marker { color: var(--aia-dim); }
.aia-cite {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 18px;
  margin: 0 1px 0 3px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--aia-chip);
  box-shadow: inset 0 0 0 0.5px var(--aia-chip);
  color: var(--aia-muted);
  font-size: 11px;
  line-height: 11px;
  vertical-align: 1.1px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms, color 150ms;
}
.aia-cite:hover, .aia-cite-lit { background: var(--aia-chip-hover); color: var(--aia-fg); }
.aia-caret {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 4px;
  vertical-align: 1.3px;
  border-radius: 1.5px;
  background: var(--aia-accent);
  animation: aia-pulse 1s ease-in-out infinite;
}
.aia-pop { background: var(--aia-bg); box-shadow: var(--aia-pop-shadow); border-radius: 10px; color: var(--aia-fg); }
a.aia-pop-item:hover { background: var(--aia-tint); }

.aia-follow { border-top: 1px solid var(--aia-line); color: var(--aia-fg); }
.aia-follow:hover { color: var(--aia-strong); }
.aia-foot { border-top: 1px solid var(--aia-line); }
.aia-stop {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 10px 0 10px;
  border-radius: 6px;
  background: var(--aia-bg);
  box-shadow: var(--aia-shadow);
  color: var(--aia-strong);
  font-weight: 500;
  cursor: pointer;
}
.aia-action {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--aia-strong);
  cursor: pointer;
  transition: background-color 150ms;
}
/* Opacity on the whole glyph, so fill and stroke don't stack */
.aia-action svg { opacity: var(--aia-icon-a); transition: opacity 150ms; }
.aia-action:hover, .aia-action.aia-on { background: var(--aia-chip); }
.aia-action:hover svg, .aia-action.aia-on svg { opacity: 0.9; }
.aia-copy { fill: currentColor; }
.aia-copy rect + rect { stroke: var(--aia-bg); stroke-width: 1.2; }
.aia-glyph { --icon-stroke: 1.65; }
.aia-redo { --icon-stroke: 1.9; }
.aia-solid { --icon-stroke: 1; }
.aia-solid path, .aia-solid rect { fill: currentColor; }
.aia-chev { --icon-stroke: 1.6; }
.aia-reason {
  height: 28px;
  padding: 4px 10px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--aia-chip);
  color: var(--aia-muted);
  font-weight: 500;
  cursor: pointer;
  transition: background-color 150ms, color 150ms;
}
.aia-reason:hover { background: var(--aia-chip); color: var(--aia-fg); }

.aia-word { animation: aia-word 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-chip { animation: aia-pop 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-fade { animation: aia-fade 260ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-rise { animation: aia-rise 400ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-acts > * { animation: aia-fade 300ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-acts > :nth-child(2) { animation-delay: 45ms; }
.aia-acts > :nth-child(3) { animation-delay: 90ms; }
.aia-acts > :nth-child(4) { animation-delay: 130ms; }
@keyframes aia-word { from { opacity: 0; filter: blur(3px); } }
@keyframes aia-pop { from { opacity: 0; transform: scale(0.8); } }
@keyframes aia-fade { from { opacity: 0; transform: translateY(3px); } }
@keyframes aia-rise { from { opacity: 0; transform: translateY(3px); } }
@keyframes aia-pulse { 50% { opacity: 0.3; } }
@keyframes aia-breathe { 50% { transform: scale(0.85); } }
@keyframes aia-twinkle { 50% { opacity: 0.35; transform: rotate(45deg) scale(0.6); } }
@media (prefers-reduced-motion: reduce) {
  .aia-glide { transition: none; }
  .aia-card { transition: none; }
  .aia-word, .aia-chip, .aia-fade, .aia-rise, .aia-acts > *, .aia-label, .aia-busy .aia-mark-big, .aia-busy .aia-mark-small { animation: none; }
  .aia-caret { animation-duration: 2s; }
}
</style>
