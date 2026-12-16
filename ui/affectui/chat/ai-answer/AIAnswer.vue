<script lang="ts">
const DEFAULT_REASONS = ['Not accurate', 'Wrong source', 'Too long', 'Out of date']
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AnswerLine from './AnswerLine.vue'
import { copyText, parseAnswer, plainAnswer, type AnswerSource } from './answer'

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
  /** Its own white card; off, it takes on the surface it sits in */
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
const cardsShown = ref(props.animate ? 0 : 99)
const stopped = ref(false)
const tookMs = ref<number | null>(null)
const announce = ref('')
const reduced = ref(false)
let startedAt = 0
let timer: ReturnType<typeof setTimeout> | undefined

// Up to three cards fit the row, two below 480px – the rest is a "+N" tile
const root = ref<HTMLElement>()
const narrow = ref(false)
const slots = computed(() => (narrow.value ? 2 : 3))
const cardCount = computed(() => (props.sources.length > slots.value ? slots.value - 1 : props.sources.length))
const extra = computed(() => props.sources.length - cardCount.value)

function finish() {
  phase.value = 'done'
  tookMs.value = startedAt ? Date.now() - startedAt : null
}

function step() {
  clearTimeout(timer)
  if (phase.value === 'reading') {
    const tiles = cardCount.value + (extra.value ? 1 : 0)
    if (cardsShown.value < tiles) {
      cardsShown.value++
      timer = setTimeout(step, 140)
    }
    else {
      phase.value = 'writing'
      timer = setTimeout(step, 420)
    }
    return
  }
  if (phase.value !== 'writing') return
  if (shown.value < parsed.value.total) {
    shown.value = reduced.value ? parsed.value.total : shown.value + 1
    timer = setTimeout(step, 1000 / Math.max(1, props.speed))
  }
  else if (!props.streaming) finish()
  // Still streaming and caught up: wait for more text (the answer watcher restarts the loop)
}

function start(withReading: boolean) {
  clearTimeout(timer)
  stopped.value = false
  tookMs.value = null
  startedAt = Date.now()
  if (!props.animate) {
    shown.value = Number.MAX_SAFE_INTEGER
    cardsShown.value = 99
    if (props.streaming) phase.value = 'writing'
    else finish()
    return
  }
  shown.value = 0
  if (withReading && !reduced.value) {
    cardsShown.value = 0
    phase.value = 'reading'
  }
  else {
    cardsShown.value = 99
    phase.value = 'writing'
  }
  step()
}

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  start(true)
})
onBeforeUnmount(() => clearTimeout(timer))

watch(() => props.answer, (next, prev) => {
  if (stopped.value) return
  if (prev && next.startsWith(prev)) {
    if (phase.value === 'done') phase.value = 'writing'
    if (phase.value === 'writing') step()
  }
  else start(false)
})
watch(() => props.streaming, (s) => {
  if (!s && phase.value === 'writing') step()
})
watch(phase, (p, before) => {
  if (p === 'done' && before !== 'done') announce.value = stopped.value ? 'Answer stopped' : 'Answer complete'
})

function stop() {
  props.onStop?.()
  clearTimeout(timer)
  stopped.value = true
  cardsShown.value = 99
  finish()
}

function regenerate() {
  props.onRegenerate?.()
  feedback.value = null
  reasonsOpen.value = false
  start(false)
}

const visibleShown = computed(() => (phase.value === 'done' && !stopped.value ? Number.MAX_SAFE_INTEGER : shown.value))
const cursor = computed(() => (phase.value === 'writing' ? Math.min(shown.value, parsed.value.total) - 1 : -2))

// Hovering a chip lights its source cards, hovering a card lights its chips
const hotFromChip = ref<number[]>([])
const hotFromCard = ref<number[]>([])
function cardLit(i: number) {
  return hotFromChip.value.includes(i)
}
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
  if (feedback.value === 'up') {
    emit('feedback', 'up')
    announce.value = 'Thanks for the feedback'
  }
}
function thumbsDown() {
  if (feedback.value === 'down') {
    feedback.value = null
    reasonsOpen.value = false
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
    class="aia w-full max-w-[640px] min-w-0 text-[13px] leading-5 text-default"
    :class="framed && 'overflow-hidden rounded-xl bg-default shadow-xs ring ring-default'"
    :aria-labelledby="question ? `${id}-q` : undefined"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div class="overflow-hidden transition-[height] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" :style="height ? { height: `${height}px` } : undefined">
      <div ref="inner">
        <div :class="framed ? 'px-5 pt-5 pb-4' : 'pb-3'">
          <h3 v-if="question" :id="`${id}-q`" class="m-0 mb-3.5 text-[15px] leading-6 font-medium text-highlighted">
            {{ question }}
          </h3>

          <!-- Sources -->
          <div v-if="sources.length" class="mb-4 flex gap-2">
            <component
              :is="s.href ? 'a' : 'div'"
              v-for="(s, i) in sources.slice(0, cardCount)"
              :key="i"
              :href="s.href"
              target="_blank"
              rel="noopener noreferrer"
              class="grid min-w-0 basis-[calc((100%-1rem)/3)] gap-1 rounded-lg bg-default px-2.5 py-2 ring transition-[opacity,transform,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-primary"
              :class="[
                i < cardsShown ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
                cardLit(i) ? 'bg-elevated/60 ring-accented' : 'ring-default hover:ring-accented',
                narrow && 'basis-[calc((100%-0.5rem)/2)]',
              ]"
              @mouseenter="hotFromCard = [i]"
              @mouseleave="hotFromCard = []"
            >
              <span class="flex items-center gap-1.5 text-xs text-muted">
                <UIcon :name="s.icon ?? 'i-lucide-file-text'" class="size-3.5 shrink-0" />
                <span class="truncate">{{ s.name }}</span>
                <span class="ml-auto text-[10px] leading-4 font-medium tracking-[0.05em] text-dimmed tabular-nums">{{ i + 1 }}</span>
              </span>
              <span class="line-clamp-2 text-[13px] leading-5 font-medium text-highlighted">{{ s.title }}</span>
            </component>
            <div
              v-if="extra"
              class="ml-auto flex w-14 shrink-0 flex-col justify-between rounded-lg px-2.5 py-2 ring transition-[opacity,transform,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              :class="[cardCount < cardsShown ? 'scale-100 opacity-100' : 'scale-95 opacity-0', tileLit ? 'bg-elevated/60 ring-accented' : 'ring-default']"
              :title="sources.slice(cardCount).map(s => s.name).join(', ')"
              @mouseenter="hotFromCard = sources.slice(cardCount).map((_, k) => cardCount + k)"
              @mouseleave="hotFromCard = []"
            >
              <span class="text-[13px] font-medium text-highlighted">+{{ extra }}</span>
              <span class="text-xs text-muted">more</span>
            </div>
          </div>

          <!-- Answer -->
          <p class="m-0 mb-2 flex items-center gap-2 text-xs">
            <svg viewBox="0 0 16 16" class="size-4 text-primary" fill="currentColor" aria-hidden="true">
              <path d="M7 1.5c.4 3 1.6 4.6 4.6 5.1-3 .5-4.2 2.1-4.6 5.1-.4-3-1.6-4.6-4.6-5.1 3-.5 4.2-2.1 4.6-5.1Z" />
              <circle cx="12.6" cy="12.4" r="1.1" opacity=".7" />
            </svg>
            <span :key="label" :class="phase === 'done' ? 'text-muted' : 'aia-shimmer'">{{ label }}</span>
          </p>
          <div class="grid gap-2.5 text-[13px] leading-5 text-highlighted" :aria-busy="phase !== 'done'">
            <span v-if="phase === 'writing' && shown === 0" class="aia-cursor inline-block size-1.5 rounded-full bg-(--ui-text-dimmed)" aria-hidden="true" />
            <template v-for="(b, bi) in parsed.blocks" :key="bi">
              <p v-if="b.type === 'p' && (b.units[0]?.i ?? 0) < visibleShown" class="m-0">
                <AnswerLine :units="b.units" :shown="visibleShown" :cursor="cursor" :sources="sources" :lit="hotFromCard" :animate="animate && !reduced" @hover="r => (hotFromChip = r ?? [])" />
              </p>
              <ul v-else-if="b.type === 'ul' && (b.items[0]?.[0]?.i ?? 0) < visibleShown" class="m-0 grid list-none gap-1.5 p-0">
                <template v-for="(item, ii) in b.items" :key="ii">
                  <li v-if="(item[0]?.i ?? 0) < visibleShown" class="relative pl-4 before:absolute before:top-[0.7em] before:left-0.5 before:size-[5px] before:rounded-full before:bg-(--ui-text-dimmed)">
                    <AnswerLine :units="item" :shown="visibleShown" :cursor="cursor" :sources="sources" :lit="hotFromCard" :animate="animate && !reduced" @hover="r => (hotFromChip = r ?? [])" />
                  </li>
                </template>
              </ul>
            </template>
          </div>

          <!-- Follow-ups -->
          <div v-if="phase === 'done' && !stopped && followUps.length" class="aia-fade mt-5">
            <p class="m-0 mb-1 text-[10px] leading-4 font-medium tracking-[0.05em] text-dimmed uppercase">
              Related
            </p>
            <ul class="m-0 list-none p-0">
              <li v-for="q in followUps" :key="q" class="border-t border-default">
                <button
                  type="button"
                  class="group flex w-full cursor-pointer items-center gap-2 py-2.5 text-left text-[13px] text-default transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                  @click="emit('followUp', q)"
                >
                  <span class="min-w-0 flex-1 truncate">{{ q }}</span>
                  <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0 text-dimmed transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            </ul>
          </div>
        </div>

        <!-- Actions -->
        <div class="border-t border-default" :class="framed ? 'px-3 py-2' : 'py-2'">
          <div v-if="phase !== 'done'" class="flex items-center">
            <UButton label="Stop" color="neutral" variant="outline" size="sm" @click="stop">
              <template #leading>
                <span class="size-2.5 rounded-[3px] bg-current" aria-hidden="true" />
              </template>
            </UButton>
          </div>
          <div v-else class="aia-fade flex items-center gap-0.5">
            <UTooltip :text="copied ? 'Copied' : 'Copy'">
              <UButton :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" color="neutral" variant="ghost" size="sm" class="text-muted" aria-label="Copy answer" @click="copy" />
            </UTooltip>
            <UTooltip v-if="onRegenerate" text="Regenerate">
              <UButton icon="i-lucide-rotate-cw" color="neutral" variant="ghost" size="sm" class="text-muted" aria-label="Regenerate" @click="regenerate" />
            </UTooltip>
            <UButton
              icon="i-lucide-thumbs-up"
              color="neutral"
              variant="ghost"
              size="sm"
              :class="feedback === 'up' ? 'bg-elevated text-highlighted' : 'text-muted'"
              aria-label="Good answer"
              :aria-pressed="feedback === 'up'"
              @click="thumbsUp"
            />
            <UButton
              icon="i-lucide-thumbs-down"
              color="neutral"
              variant="ghost"
              size="sm"
              :class="feedback === 'down' ? 'bg-elevated text-highlighted' : 'text-muted'"
              aria-label="Bad answer"
              :aria-pressed="feedback === 'down'"
              :aria-expanded="reasonsOpen"
              @click="thumbsDown"
            />
            <span v-if="reason" class="ml-1.5 truncate text-xs text-dimmed">Thanks – {{ reason.toLowerCase() }}</span>
            <span v-if="reasonsOpen" class="ml-auto shrink-0 pr-1 text-xs text-dimmed">What went wrong?</span>
            <span v-else-if="took" class="ml-auto shrink-0 pr-1 text-xs text-dimmed tabular-nums">{{ stopped ? 'Stopped after' : 'Answered in' }} {{ took }}</span>
          </div>
          <div v-if="reasonsOpen" class="aia-fade flex flex-wrap items-center gap-2 pt-2 pb-1" role="group" aria-label="What went wrong?">
            <button
              v-for="r in feedbackReasons"
              :key="r"
              type="button"
              class="h-7 cursor-pointer rounded-lg px-2.5 text-[13px] text-toned ring ring-default transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
              @click="pickReason(r)"
            >
              {{ r }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>

<style>
.aia-word { animation: aia-word 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-chip { animation: aia-pop 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-fade { animation: aia-fade 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aia-cursor { animation: aia-pulse 1s ease-in-out infinite; }
.aia-shimmer {
  background: linear-gradient(90deg, var(--ui-text-dimmed) 0%, var(--ui-text-dimmed) 35%, var(--ui-text-highlighted) 50%, var(--ui-text-dimmed) 65%, var(--ui-text-dimmed) 100%);
  background-size: 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: aia-shimmer 1.8s linear infinite;
}
@keyframes aia-word { from { opacity: 0; filter: blur(4px); } }
@keyframes aia-pop { from { opacity: 0; transform: scale(0.8); } }
@keyframes aia-fade { from { opacity: 0; transform: translateY(3px); } }
@keyframes aia-pulse { 50% { opacity: 0.25; transform: scale(0.8); } }
@keyframes aia-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .aia-word, .aia-chip, .aia-fade, .aia-shimmer { animation: none; }
  .aia-shimmer { color: var(--ui-text-muted); background: none; }
  .aia-cursor { animation-duration: 2s; }
}
</style>
