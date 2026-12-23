<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import RevenueChatChart from './RevenueChatChart.vue'
import { sampleAnswer, sampleTurns, startQuestions, type ChartFocus, type ChatTurn, type RevenueAnswer, type RevenueKpi } from './revenue-chat'

const props = withDefaults(defineProps<{
  /** How questions are answered; without it the sample answers its own questions */
  onAsk?: (question: string, focus?: ChartFocus) => RevenueAnswer | Promise<RevenueAnswer>
  /** The conversation so far */
  turns?: ChatTurn[]
  /** Gray lines, cards and chart in place of the conversation */
  loading?: boolean
  /** A new chat – a short note and questions to start with */
  empty?: boolean
  /** Heading for screen readers */
  title?: string
  placeholder?: string
}>(), {
  title: 'Q3 revenue review',
  placeholder: 'Ask about revenue, customers or plans...',
})

const turns = ref<ChatTurn[]>(props.empty ? [] : [...(props.turns ?? sampleTurns)])
const working = ref(false)
const reading = ref('Stripe and HubSpot')
// The answer whose words are still arriving, and how many have
const streaming = ref<number | null>(null)
const words = ref(0)
const announce = ref('')
const liked = ref(new Set<number>())

const thread = ref<HTMLElement>()
let timers: ReturnType<typeof setTimeout>[] = []
let reduced = false
const wait = (ms: number) => new Promise<void>(r => timers.push(setTimeout(r, reduced ? 0 : ms)))

function toBottom() {
  nextTick(() => thread.value?.scrollTo({ top: thread.value.scrollHeight, behavior: reduced ? 'auto' : 'smooth' }))
}

const lastQuestion = (before: number) => {
  for (let i = before - 1; i >= 0; i--) if (turns.value[i]!.role === 'user') return turns.value[i] as Extract<ChatTurn, { role: 'user' }>
  return null
}

async function ask(question: string, focus?: ChartFocus) {
  if (working.value || streaming.value != null) return
  turns.value.push({ role: 'user', text: question, quote: focus ? { label: focus.label, detail: focus.detail } : undefined })
  working.value = true
  announce.value = 'Working on it'
  toBottom()
  let answer: RevenueAnswer
  try {
    answer = props.onAsk
      ? await props.onAsk(question, focus)
      : (await Promise.all([sampleAnswer(question, focus), wait(1400)]))[0]
  }
  catch {
    answer = { role: 'assistant', text: 'Something went wrong while answering – try again.' }
  }
  working.value = false
  turns.value.push(answer)
  await stream(turns.value.length - 1)
}

async function stream(i: number) {
  const total = (turns.value[i] as RevenueAnswer).text.split(' ').length
  streaming.value = i
  words.value = 0
  toBottom()
  while (words.value < total) {
    await wait(32)
    words.value += 1
  }
  streaming.value = null
  announce.value = 'Answer ready'
  toBottom()
}

function textOf(t: RevenueAnswer, i: number) {
  return streaming.value === i ? t.text.split(' ').slice(0, words.value).join(' ') : t.text
}

async function copy(t: RevenueAnswer) {
  await navigator.clipboard?.writeText(t.text).catch(() => {})
  announce.value = 'Copied'
}
function download(t: RevenueAnswer) {
  const c = t.chart
  if (!c) return
  const rows = c.kind === 'split'
    ? [['Group', 'Part', 'Value'], ...c.groups.flatMap(g => g.parts.map(p => [g.name, p.name, String(p.value)]))]
    : c.kind === 'trend'
      ? [['Label', 'This year', 'Last year'], ...c.labels.map((l, i) => [l, String(c.current[i] ?? ''), String(c.previous[i] ?? '')])]
      : [['Label', 'Actual', 'Forecast'], ...c.labels.map((l, i) => [l, String(c.actual[i] ?? ''), String(c.forecast[i] ?? '')])]
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' }))
  a.download = 'chart.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}
function toggleLike(i: number) {
  const next = new Set(liked.value)
  if (!next.delete(i)) next.add(i)
  liked.value = next
}
async function retry(i: number) {
  const q = lastQuestion(i)
  if (!q || working.value || streaming.value != null) return
  turns.value.splice(i - 1, 2)
  await ask(q.text)
}

// The pixels twinkle along the diagonal
const pixelDelay = (d: number) => `${(Math.floor((d - 1) / 3) + ((d - 1) % 3)) * 120}ms`
const kpiTone = (k: RevenueKpi) => (k.good ?? !/^[-−]/.test(k.change ?? '')) ? 'good' : 'bad'
const busy = computed(() => working.value || streaming.value != null)

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => timers.forEach(clearTimeout))

defineExpose({ ask })
</script>

<template>
  <div class="rc flex h-full min-h-0 flex-col">
    <h2 class="sr-only">{{ title }}</h2>
    <div ref="thread" class="rc-thread min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto w-full max-w-[760px] pt-8 pb-6">
        <!-- Loading -->
        <div v-if="loading" class="flex flex-col gap-4" aria-busy="true" aria-label="Loading the conversation">
          <div class="flex justify-end"><Skeleton :width="240" :height="38" :radius="16" /></div>
          <div class="flex flex-col gap-2 ps-7">
            <Skeleton line width="92%" />
            <Skeleton line width="64%" />
          </div>
          <div class="rc-kpis">
            <Skeleton v-for="k in 3" :key="k" :height="85" :radius="12" />
          </div>
          <Skeleton :height="284" :radius="14" />
        </div>

        <!-- A new chat -->
        <div v-else-if="!turns.length && !working" class="flex flex-col items-center gap-4 pt-16">
          <EmptyState bare icon="i-hugeicons-chart-line-data-01" title="Ask about your revenue" text="Answers come with KPI cards and a chart – drag across a line or click a bar to ask about that part." />
          <div class="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Start with">
            <button v-for="q in startQuestions" :key="q" type="button" class="rc-next" @click="ask(q)">
              {{ q }}
              <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5 text-(--rc-faint)" />
            </button>
          </div>
        </div>

        <!-- The conversation -->
        <div v-else class="flex flex-col gap-7">
          <template v-for="(t, i) in turns" :key="i">
            <div v-if="t.role === 'user'" class="flex flex-col items-end gap-1.5">
              <p v-if="t.quote" class="rc-quote m-0 max-w-[80%]">
                <UIcon name="i-hugeicons-chart-line-data-01" class="size-3 shrink-0 text-(--rc-accent)" />
                <span class="truncate">{{ t.quote.label }} · {{ t.quote.detail }}</span>
              </p>
              <p class="rc-user rc-rise m-0 max-w-[80%]" style="--rc-dur: 320ms">{{ t.text }}</p>
            </div>

            <article v-else class="flex min-w-0 gap-3" :aria-busy="streaming === i || undefined">
              <span class="rc-mark mt-[3px]" :data-working="streaming === i || undefined" aria-hidden="true"><i v-for="d in 9" :key="d" :style="{ animationDelay: pixelDelay(d) }" /></span>
              <div class="flex min-w-0 flex-1 flex-col gap-4">
                <p class="m-0 text-sm leading-[22px] text-(--rc-text)">
                  {{ textOf(t, i) }}<span v-if="streaming === i" class="rc-caret" aria-hidden="true" />
                </p>
                <div v-if="streaming !== i" class="rc-out -ms-7 flex flex-col gap-4">
                  <div v-if="t.kpis?.length" class="rc-kpis">
                    <div v-for="(k, ki) in t.kpis" :key="k.label" :style="{ '--rc-delay': `${ki * 70}ms` }" class="rc-panel rc-rise flex min-w-0 flex-col gap-0.5 rounded-xl px-3.5 py-3">
                      <span class="truncate text-xs leading-4 text-(--rc-muted)">{{ k.label }}</span>
                      <span class="truncate text-xl leading-7 font-medium text-(--rc-text) tabular-nums" :title="k.value">{{ k.value }}</span>
                      <span v-if="k.change" class="truncate text-xs leading-4 tabular-nums" :data-tone="kpiTone(k)">{{ k.change }}</span>
                    </div>
                  </div>
                  <RevenueChatChart v-if="t.chart" class="rc-rise" style="--rc-delay: 120ms" :chart="t.chart" :caption="t.caption" @ask="ask" />
                  <div class="flex min-w-0 items-center justify-between gap-2">
                    <span v-if="t.sources?.length" class="flex min-w-0 items-center gap-1.5 text-xs text-(--rc-muted)">
                      From
                      <span v-for="s in t.sources" :key="s" class="rc-source">{{ s }}</span>
                    </span>
                    <span v-else />
                    <span class="flex shrink-0 items-center gap-0.5">
                      <button type="button" class="rc-icon" aria-label="Copy answer" @click="copy(t)"><UIcon name="i-hugeicons-copy-01" class="size-4" /></button>
                      <button v-if="t.chart" type="button" class="rc-icon" aria-label="Download chart" @click="download(t)"><UIcon name="i-hugeicons-download-04" class="size-4" /></button>
                      <button type="button" class="rc-icon" aria-label="Good answer" :aria-pressed="liked.has(i)" @click="toggleLike(i)"><UIcon name="i-hugeicons-thumbs-up" class="size-4" /></button>
                      <button type="button" class="rc-icon" aria-label="Try again" :disabled="busy" @click="retry(i)"><UIcon name="i-hugeicons-reload" class="size-4" /></button>
                    </span>
                  </div>
                  <div v-if="t.next?.length" class="flex flex-wrap gap-1.5" role="group" aria-label="Ask next">
                    <button v-for="q in t.next" :key="q" type="button" class="rc-next rc-rise" style="--rc-dur: 360ms; --rc-delay: 300ms" @click="ask(q)">
                      {{ q }}
                      <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5 text-(--rc-faint)" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </template>

          <div v-if="working" class="flex items-center gap-3">
            <span class="rc-mark" data-working aria-hidden="true"><i v-for="d in 9" :key="d" :style="{ animationDelay: pixelDelay(d) }" /></span>
            <span class="rc-reading text-sm text-(--rc-muted)">Reading {{ reading }}…</span>
          </div>
        </div>
      </div>
    </div>

    <div class="mx-auto w-full max-w-[760px] shrink-0 pb-5">
      <ChatComposer plus-menu="full" class="max-w-none!" :tray="false" :placeholder="placeholder" @send="(m: string) => ask(m)" />
    </div>
    <span class="sr-only" aria-live="polite">{{ announce }}</span>
  </div>
</template>

<style>
.rc {
  --rc-text: rgba(0, 0, 0, 0.88);
  --rc-muted: rgba(0, 0, 0, 0.52);
  --rc-chip: rgba(0, 0, 0, 0.7);
  --rc-faint: rgba(0, 0, 0, 0.36);
  --rc-panel: #fff;
  --rc-hair: inset 0 0 0 0.5px rgba(0, 0, 0, 0.09);
  --rc-fill: rgba(0, 0, 0, 0.05);
  --rc-hover: rgba(0, 0, 0, 0.05);
  --rc-accent: #0190fe;
  --rc-prev: rgba(0, 0, 0, 0.3);
  --rc-mark: rgba(0, 96, 226, 0.78);
  --rc-good: #1e7a47;
  --rc-bad: #c4320a;
  --rc-band: rgba(1, 144, 254, 0.1);
  --rc-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.09), 0 12px 32px -10px rgba(0, 0, 0, 0.25);
  --rc-next-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.09), 0 1px 2px rgba(0, 0, 0, 0.05);
  font-size: 13px;
  color: var(--rc-text);
}
.dark .rc, [data-theme="dark"] .rc {
  --rc-text: rgba(255, 255, 255, 0.9);
  --rc-muted: rgba(255, 255, 255, 0.56);
  --rc-chip: rgba(255, 255, 255, 0.74);
  --rc-faint: rgba(255, 255, 255, 0.38);
  --rc-panel: #1a1a1d;
  --rc-hair: inset 0 0 0 0.5px rgba(255, 255, 255, 0.09);
  --rc-fill: rgba(255, 255, 255, 0.07);
  --rc-hover: rgba(255, 255, 255, 0.07);
  --rc-accent: #4fb0fe;
  --rc-prev: rgba(255, 255, 255, 0.36);
  --rc-mark: rgba(77, 141, 255, 0.85);
  --rc-good: #7dcf9f;
  --rc-bad: #ff8a7a;
  --rc-band: rgba(79, 176, 254, 0.14);
  --rc-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.09), 0 12px 32px -10px rgba(0, 0, 0, 0.25);
  --rc-next-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.09), 0 1px 2px rgba(0, 0, 0, 0.05);
}
.rc-thread { scrollbar-width: thin; }
.rc-user { padding: 9px 14px; border-radius: 16px; background: var(--rc-fill); font-size: 14px; line-height: 21px; overflow-wrap: anywhere; }
.rc-quote { display: flex; align-items: center; gap: 6px; padding: 3px 10px 3px 8px; border-radius: 8px; background: color-mix(in srgb, var(--rc-accent) 7%, transparent); box-shadow: inset 2px 0 0 var(--rc-accent); color: var(--rc-chip); font-size: 12.5px; line-height: 18px; }
.rc-panel { background: var(--rc-panel); box-shadow: var(--rc-hair); }
.rc-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.rc-kpis [data-tone="good"] { color: var(--rc-good); }
.rc-kpis [data-tone="bad"] { color: var(--rc-bad); }
.rc-source { padding: 0 7px; border-radius: 6px; background: var(--rc-fill); color: var(--rc-chip); line-height: 20px; }
.rc-icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; color: var(--rc-muted); cursor: pointer; transition: background-color 140ms, color 140ms; }
.rc-icon:hover { background: var(--rc-hover); color: var(--rc-text); }
.rc-icon[aria-pressed="true"] { color: var(--rc-accent); }
.rc-icon:disabled { opacity: 0.4; cursor: default; }
.rc-next {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px 5px 12px;
  border-radius: 9px;
  background: var(--rc-panel);
  box-shadow: var(--rc-next-sh);
  color: var(--rc-chip);
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
  transition: color 140ms;
}
.rc-next:hover { color: var(--rc-text); }
.rc-icon:focus-visible, .rc-next:focus-visible { outline: 2px solid var(--rc-accent); outline-offset: 2px; }

.rc-mark { display: grid; flex-shrink: 0; grid-template-columns: repeat(3, 3px); gap: 1.5px; width: 16px; height: 16px; padding: 2px; }
.rc-mark > i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--rc-mark); }
.rc-mark > i:nth-child(2), .rc-mark > i:nth-child(8) { opacity: 0; }
.rc-mark[data-working] > i { animation: rc-twinkle 1.2s ease-in-out infinite; }
@keyframes rc-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
.rc-reading {
  background: linear-gradient(90deg, var(--rc-muted) 0% 40%, var(--rc-text) 50%, var(--rc-muted) 60% 100%) 0 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: rc-shine 1.6s linear infinite;
}
@keyframes rc-shine { from { background-position-x: 100%; } to { background-position-x: 0; } }
.rc-caret { display: inline-block; width: 7px; height: 14px; margin-inline-start: 2px; vertical-align: -2px; border-radius: 2px; background: var(--rc-accent); animation: rc-blink 0.9s steps(2) infinite; }
@keyframes rc-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
.rc-rise { animation: rc-rise var(--rc-dur, 420ms) cubic-bezier(0.23, 1, 0.32, 1) var(--rc-delay, 0ms) backwards; }
@keyframes rc-rise { from { opacity: 0; transform: translateY(6px); } }

.rc-swatch { width: 10px; height: 3px; border-radius: 2px; background: var(--rc-accent); }
.rc-swatch[data-dashed] { height: 0; border-radius: 0; background: none; border-top: 2px dotted var(--rc-prev); }
.rc-askable { touch-action: pan-y; }
.rc-askable .trc { --trc-bg: var(--rc-panel); }
.rc-band { position: absolute; pointer-events: none; background: var(--rc-band); border-inline: 1px solid var(--rc-accent); }
.rc-field {
  position: absolute;
  z-index: 20;
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 14px;
  border-radius: 12px;
  background: var(--rc-panel);
  box-shadow: var(--rc-pop);
  transform: translate(-50%, calc(-100% - 10px));
  animation: rc-pop 200ms cubic-bezier(0.23, 1, 0.32, 1);
}
@keyframes rc-pop { from { opacity: 0; transform: translate(-50%, calc(-100% - 4px)) scale(0.97); } }
.rc-input { width: 100%; padding: 1px 2px; background: none; color: var(--rc-text); font-size: 13px; outline: none; }
.rc-input::placeholder { color: var(--rc-faint); }
.rc-hint-touch, .rc-hint-keys { display: none; }
.rc-askable:has(.trc-plot:focus-visible) ~ .rc-hint .rc-hint-keys { display: inline; }
@media (pointer: coarse) {
  .rc-hint-mouse { display: none; }
  .rc-hint-touch { display: inline; }
  .rc-input { font-size: 16px; }
}
.rc-usage.mus { border-radius: 14px; background: var(--rc-panel); box-shadow: var(--rc-hair); --mus-bg: var(--rc-panel); --mus-accent: var(--rc-accent); }

@container (max-width: 520px) {
  .rc-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.rc { container-type: inline-size; }
@media (max-width: 640px) {
  .rc-mark:not([data-working]) { display: none; }
  .rc-out { margin-inline-start: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .rc-rise, .rc-field, .rc-mark > i, .rc-reading, .rc-caret { animation: none !important; }
}
</style>
