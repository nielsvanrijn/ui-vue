<script setup lang="ts" generic="X extends CustomChart = never">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import AnalystChart from './AnalystChart.vue'
import { isBuiltIn, kpiTone, type AnalystAnswer, type AnalystTurn, type ChartFocus, type CustomChart, type DescribePick } from './analyst'

const props = withDefaults(defineProps<{
  /** How questions are answered; without it `sample` answers after a short pause */
  onAsk?: (question: string, focus?: ChartFocus) => AnalystAnswer<X> | Promise<AnalystAnswer<X>>
  /** The sample's answers, used when there is no onAsk */
  sample?: (question: string, focus?: ChartFocus) => AnalystAnswer<X>
  /** The conversation so far */
  turns?: AnalystTurn<X>[]
  /** Gray lines, cards and chart in place of the conversation */
  loading?: boolean
  /** A new chat – a short note and questions to start with */
  empty?: boolean
  /** Heading for screen readers */
  title?: string
  placeholder?: string
  /** What it reads while it works: "Reading {reading}…" */
  reading?: string
  emptyTitle?: string
  emptyText?: string
  /** Questions offered in a new chat */
  starters?: string[]
  /** How a picked part of a chart reads */
  describe?: DescribePick
  /** Rows for "Download chart" when the chart is one of the screen's own */
  rows?: (chart: X) => string[][] | null
}>(), {
  turns: () => [],
  title: 'Chat',
  placeholder: 'Ask a question...',
  reading: 'your data',
  emptyTitle: 'Ask a question',
  emptyText: undefined,
  starters: () => [],
})

defineSlots<{
  /** A chart kind of the screen's own */
  chart?: (props: { chart: X, answer: AnalystAnswer<X>, ask: (question: string, focus?: ChartFocus) => void }) => unknown
}>()

const turns = ref(props.empty ? [] : [...props.turns]) as Ref<AnalystTurn<X>[]>
const working = ref(false)
// The answer whose words are still arriving, and how many have
const streaming = ref<number | null>(null)
const words = ref(0)
const announce = ref('')
const liked = ref(new Set<number>())

const thread = ref<HTMLElement>()
let timers: ReturnType<typeof setTimeout>[] = []
let reduced = false
let alive = true
const wait = (ms: number) => new Promise<void>(r => timers.push(setTimeout(r, reduced ? 0 : ms)))

function toBottom(instant = false) {
  nextTick(() => thread.value?.scrollTo({ top: thread.value.scrollHeight, behavior: reduced || instant ? 'auto' : 'smooth' }))
}

const lastQuestion = (before: number) => {
  for (let i = before - 1; i >= 0; i--) if (turns.value[i]!.role === 'user') return turns.value[i] as Extract<AnalystTurn<X>, { role: 'user' }>
  return null
}

async function ask(question: string, focus?: ChartFocus) {
  if (working.value || streaming.value != null || props.loading) return
  turns.value.push({ role: 'user', text: question, quote: focus ? { label: focus.label, detail: focus.detail } : undefined })
  working.value = true
  announce.value = 'Working on it'
  toBottom()
  let answer: AnalystAnswer<X>
  try {
    if (props.onAsk) answer = await props.onAsk(question, focus)
    else if (props.sample) answer = (await Promise.all([props.sample(question, focus), wait(1400)]))[0]
    else answer = { role: 'assistant', text: 'There is nothing to answer with yet.' }
  }
  catch {
    answer = { role: 'assistant', text: 'Something went wrong while answering – try again.' }
  }
  if (!alive) return
  working.value = false
  turns.value.push(answer)
  await stream(turns.value.length - 1)
}

async function stream(i: number) {
  const total = (turns.value[i] as AnalystAnswer<X>).text.split(' ').length
  streaming.value = i
  words.value = 0
  toBottom()
  // One word, then two per tick
  while (words.value < total && alive) {
    words.value = Math.min(total, words.value + (words.value ? 2 : 1))
    await wait(65)
  }
  streaming.value = null
  announce.value = 'Answer ready'
  toBottom(true)
}

function textOf(t: AnalystAnswer<X>, i: number) {
  return streaming.value === i ? t.text.split(' ').slice(0, words.value).join(' ') : t.text
}

async function copy(t: AnalystAnswer<X>) {
  await navigator.clipboard?.writeText(t.text).catch(() => {})
  announce.value = 'Copied'
}
function rowsOf(t: AnalystAnswer<X>): string[][] | null {
  const c = t.chart
  if (!c) return null
  if (!isBuiltIn(c)) return props.rows?.(c as X) ?? null
  if (c.kind === 'split') return [['Group', 'Part', 'Value'], ...c.groups.flatMap(g => g.parts.map(p => [g.name, p.name, String(p.value)]))]
  if (c.kind === 'trend') return [['Label', ...(c.names ?? ['This year', 'Last year'])], ...c.labels.map((l, i) => [l, String(c.current[i] ?? ''), String(c.previous[i] ?? '')])]
  return [['Label', 'Actual', 'Forecast'], ...c.labels.map((l, i) => [l, String(c.actual[i] ?? ''), String(c.forecast[i] ?? '')])]
}
function download(t: AnalystAnswer<X>) {
  const rows = rowsOf(t)
  if (!rows) return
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
  if (!q || busy.value) return
  turns.value.splice(i - 1, 2)
  await ask(q.text)
}

const busy = computed(() => working.value || streaming.value != null)
const asAnswer = (t: AnalystTurn<X>) => t as AnalystAnswer<X>
const builtIn = (t: AnalystAnswer<X>) => (t.chart && isBuiltIn(t.chart) ? t.chart : null)
const custom = (t: AnalystAnswer<X>) => (t.chart && !isBuiltIn(t.chart) ? (t.chart as X) : null)
const askFromChart = (q: string, f?: ChartFocus) => void ask(q, f)

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => {
  alive = false
  timers.forEach(clearTimeout)
})

defineExpose({ ask })
</script>

<template>
  <div class="ac flex h-full min-h-0 flex-col">
    <h1 class="sr-only">{{ title }}</h1>
    <div ref="thread" class="ac-thread min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto w-full max-w-[792px] px-4 pt-8 pb-6">
        <!-- Loading -->
        <div v-if="loading" class="flex flex-col" aria-busy="true" aria-label="Loading the conversation">
          <div class="flex justify-end">
            <span class="ac-sk-bubble"><Skeleton line width="220px" /></span>
          </div>
          <div class="mt-[27px] flex gap-3">
            <Skeleton :width="16" :height="16" :radius="4" class="mt-0.5 shrink-0" />
            <div class="-mt-0.5 flex flex-1 flex-col gap-1.5">
              <Skeleton line width="96%" />
              <Skeleton line width="80%" />
            </div>
          </div>
          <div class="mt-3 flex flex-col gap-4 ps-7">
            <div class="ac-kpis">
              <Skeleton v-for="k in 3" :key="k" :height="84" :radius="12" />
            </div>
            <Skeleton :height="268" :radius="14" />
          </div>
        </div>

        <!-- A new chat -->
        <div v-else-if="!turns.length && !working" class="flex flex-col items-center gap-[22px] pt-[147px]">
          <EmptyState bare :title="emptyTitle" :text="emptyText" class="ac-empty" />
          <div class="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Start with">
            <button v-for="q in starters" :key="q" type="button" class="ac-next" @click="ask(q)">
              {{ q }}
              <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5 text-(--ac-faint)" />
            </button>
          </div>
        </div>

        <!-- The conversation -->
        <div v-else class="flex flex-col gap-7">
          <template v-for="(t, i) in turns" :key="i">
            <div v-if="t.role === 'user'" class="ac-rise ac-rise-user flex flex-col items-end gap-1">
              <p v-if="t.quote" class="ac-quote m-0 max-w-[80%] truncate text-xs leading-5 text-(--ac-muted)">
                <b class="font-medium text-(--ac-text)">{{ t.quote.label }}</b> · {{ t.quote.detail }}
              </p>
              <p class="ac-user m-0 max-w-[80%]" dir="auto">{{ t.text }}</p>
            </div>

            <article v-else class="flex min-w-0 gap-3" :aria-busy="streaming === i || undefined">
              <span class="ac-mark mt-[3px]" aria-hidden="true"><i v-for="d in 9" :key="d" /></span>
              <div class="flex min-w-0 flex-1 flex-col gap-4">
                <p class="m-0 text-sm leading-[22px] text-(--ac-text)">
                  {{ textOf(asAnswer(t), i) }}<span v-if="streaming === i" class="ac-caret" aria-hidden="true" />
                </p>
                <div v-if="streaming !== i" class="ac-out -ms-7 flex flex-col gap-4">
                  <div v-if="asAnswer(t).kpis?.length" class="ac-kpis">
                    <div v-for="(k, ki) in asAnswer(t).kpis" :key="k.label" class="ac-kpi ac-rise" :style="{ animationDelay: `${ki * 70}ms` }">
                      <span class="truncate text-xs leading-4 text-(--ac-muted)">{{ k.label }}</span>
                      <span class="truncate text-xl leading-7 font-medium text-(--ac-text) tabular-nums" :title="k.value">{{ k.value }}</span>
                      <span v-if="k.change" class="truncate text-xs leading-4 tabular-nums" :data-tone="kpiTone(k)">{{ k.change }}</span>
                      <span v-else-if="k.note" class="truncate text-xs leading-4 text-(--ac-faint)">{{ k.note }}</span>
                    </div>
                  </div>
                  <AnalystChart
                    v-if="builtIn(asAnswer(t))"
                    class="ac-rise ac-rise-chart"
                    :chart="builtIn(asAnswer(t))!"
                    :caption="asAnswer(t).caption"
                    :describe="describe"
                    @ask="askFromChart"
                  />
                  <div v-else-if="custom(asAnswer(t))" class="ac-rise ac-rise-chart">
                    <slot name="chart" :chart="custom(asAnswer(t))!" :answer="asAnswer(t)" :ask="askFromChart" />
                  </div>
                  <div class="flex min-w-0 items-center justify-between gap-2">
                    <span v-if="asAnswer(t).sources?.length" class="flex min-w-0 items-center gap-1.5 text-xs text-(--ac-muted)">
                      From
                      <span v-for="s in asAnswer(t).sources" :key="s" class="ac-source">{{ s }}</span>
                    </span>
                    <span v-else />
                    <span class="flex shrink-0 items-center gap-0.5">
                      <button type="button" class="ac-icon" aria-label="Copy answer" title="Copy" @click="copy(asAnswer(t))"><UIcon name="i-hugeicons-copy-01" class="size-4" /></button>
                      <button v-if="asAnswer(t).chart" type="button" class="ac-icon" aria-label="Download chart" title="Download" @click="download(asAnswer(t))"><UIcon name="i-hugeicons-download-04" class="size-4" /></button>
                      <button type="button" class="ac-icon" aria-label="Good answer" title="Good answer" :aria-pressed="liked.has(i)" @click="toggleLike(i)"><UIcon name="i-hugeicons-thumbs-up" class="size-4" /></button>
                      <button type="button" class="ac-icon" aria-label="Try again" title="Try again" :disabled="busy" @click="retry(i)"><UIcon name="i-hugeicons-reload" class="size-4" /></button>
                    </span>
                  </div>
                  <div v-if="asAnswer(t).next?.length" class="flex flex-wrap gap-1.5" role="group" aria-label="Ask next">
                    <button v-for="q in asAnswer(t).next" :key="q" type="button" class="ac-next ac-rise ac-rise-next" :disabled="busy" @click="ask(q)">
                      {{ q }}
                      <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5 text-(--ac-faint)" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </template>

          <div v-if="working" class="flex items-center gap-3">
            <span class="ac-mark" data-working aria-hidden="true"><i v-for="d in 9" :key="d" /></span>
            <span class="ac-reading text-sm">Reading {{ reading }}…</span>
          </div>
        </div>
      </div>
    </div>

    <div class="mx-auto w-full max-w-[792px] shrink-0 px-4 pb-5">
      <ChatComposer plus-menu="full" class="max-w-none!" :tray="false" :placeholder="placeholder" @send="(m: string) => ask(m)" />
    </div>
    <span class="sr-only" aria-live="polite">{{ announce }}</span>
  </div>
</template>

<style>
.ac {
  --ac-text: rgba(0, 0, 0, 0.88);
  --ac-muted: rgba(0, 0, 0, 0.52);
  --ac-chip: rgba(0, 0, 0, 0.7);
  --ac-faint: rgba(0, 0, 0, 0.36);
  --ac-panel: #fff;
  --ac-hair: inset 0 0 0 0.5px rgba(0, 0, 0, 0.09);
  --ac-fill: rgba(0, 0, 0, 0.05);
  --ac-hover: rgba(0, 0, 0, 0.05);
  --ac-accent: #0190fe;
  --ac-prev: rgba(0, 0, 0, 0.3);
  --ac-mark: rgba(0, 96, 226, 0.78);
  --ac-good: #1e7a47;
  --ac-bad: #c4320a;
  --ac-band: rgba(1, 144, 254, 0.1);
  --ac-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.18), 0 1px 2px rgba(0, 0, 0, 0.05);
  --ac-next-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.09), 0 1px 2px rgba(0, 0, 0, 0.05);
  font-size: 13px;
  color: var(--ac-text);
  container-type: inline-size;
}
.dark .ac, [data-theme="dark"] .ac {
  --ac-text: rgba(255, 255, 255, 0.9);
  --ac-muted: rgba(255, 255, 255, 0.45);
  --ac-chip: rgba(255, 255, 255, 0.74);
  --ac-faint: rgba(255, 255, 255, 0.3);
  --ac-panel: #1b1b1e;
  --ac-hair: inset 0 0 0 0.5px rgba(255, 255, 255, 0.09);
  --ac-fill: rgba(255, 255, 255, 0.06);
  --ac-hover: rgba(255, 255, 255, 0.07);
  --ac-accent: #4fb0fe;
  --ac-prev: rgba(255, 255, 255, 0.36);
  --ac-mark: rgba(77, 141, 255, 0.85);
  --ac-good: #7dcf9f;
  --ac-bad: #ff8a7a;
  --ac-band: rgba(79, 176, 254, 0.14);
  --ac-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6);
  --ac-next-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.09), 0 1px 2px rgba(0, 0, 0, 0.05);
}
.ac-thread { scrollbar-width: thin; }
.ac-user { padding: 9px 14px; border-radius: 16px; background: var(--ac-fill); font-size: 14px; line-height: 21px; overflow-wrap: anywhere; }
.ac-quote { padding: 0 4px; border-inline-end: 2px solid var(--ac-accent); padding-inline-end: 8px; }
.ac-panel, .ac-kpi { background: var(--ac-panel); box-shadow: var(--ac-hair); }
.ac-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.ac-kpi { display: flex; min-width: 0; flex-direction: column; gap: 2px; padding: 12px 14px; border-radius: 12px; }
.ac-kpis [data-tone="good"] { color: var(--ac-good); }
.ac-kpis [data-tone="bad"] { color: var(--ac-bad); }
.ac-source { padding: 0 7px; border-radius: 6px; background: var(--ac-fill); color: var(--ac-chip); line-height: 20px; }
.ac-icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; color: var(--ac-muted); cursor: pointer; transition: background-color 140ms, color 140ms; }
.ac-icon:hover { background: var(--ac-hover); color: var(--ac-text); }
.ac-icon[aria-pressed="true"] { color: var(--ac-accent); }
.ac-icon:disabled { opacity: 0.4; cursor: default; }
.ac-next {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px 5px 12px;
  border-radius: 9px;
  background: var(--ac-panel);
  box-shadow: var(--ac-next-sh);
  color: var(--ac-chip);
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
  transition: color 140ms;
}
.ac-next:hover { color: var(--ac-text); }
.ac-next:disabled { cursor: default; opacity: 0.6; }
.ac-icon:focus-visible, .ac-next:focus-visible { outline: 2px solid var(--ac-accent); outline-offset: 2px; }
.ac-sk-bubble { display: flex; align-items: center; height: 39px; padding: 0 14px; border-radius: 16px; background: var(--ac-fill); }
.ac-empty .est__title { color: var(--ac-text); }

.ac-mark { display: grid; flex-shrink: 0; grid-template-columns: repeat(3, 3px); gap: 1.5px; width: 16px; height: 16px; padding: 2px; }
.ac-mark > i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--ac-mark); }
.ac-mark > i:nth-child(2), .ac-mark > i:nth-child(8) { opacity: 0; }
.ac-mark[data-working] > i { animation: ac-twinkle 1.2s ease-in-out infinite both; }
/* A diagonal wave: each step along row + column starts 120ms later */
.ac-mark[data-working] > i:is(:nth-child(4)) { animation-delay: 120ms; }
.ac-mark[data-working] > i:is(:nth-child(3), :nth-child(5), :nth-child(7)) { animation-delay: 240ms; }
.ac-mark[data-working] > i:is(:nth-child(6)) { animation-delay: 360ms; }
.ac-mark[data-working] > i:is(:nth-child(9)) { animation-delay: 480ms; }
.ac-mark[data-working] > i:is(:nth-child(2), :nth-child(8)) { animation: none; }
@keyframes ac-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
.ac-reading { background: linear-gradient(90deg, var(--ac-muted) 40%, var(--ac-text) 50%, var(--ac-muted) 60%) 100% 0 / 300% 100%; background-clip: text; color: transparent; animation: ac-shine 1.6s linear infinite; }
@keyframes ac-shine { to { background-position: 0 0; } }
.ac-caret { display: inline-block; width: 2px; height: 1em; margin-inline-start: 2px; vertical-align: -2px; background: var(--ac-text); animation: ac-blink 0.9s steps(1) infinite; }
@keyframes ac-blink { 50% { opacity: 0; } }
.ac-rise { animation: ac-rise 420ms cubic-bezier(0.23, 1, 0.32, 1) backwards; }
@keyframes ac-rise { from { opacity: 0; transform: translateY(6px); } }
.ac-rise-user { animation-duration: 320ms; }
.ac-rise-chart { animation-delay: 120ms; }
.ac-rise-next { animation-duration: 360ms; animation-delay: 300ms; }

.ac-swatch { width: 10px; height: 3px; border-radius: 2px; background: var(--ac-accent); }
.ac-swatch[data-dashed] { height: 0; border-radius: 0; background: none; border-top: 2px dotted var(--ac-prev); }
.ac-askable { touch-action: pan-y; }
.ac-askable .trc, .ac-plan .trc { --trc-bg: var(--ac-panel); }
.ac-band { position: absolute; pointer-events: none; background: var(--ac-band); border-inline: 1px solid var(--ac-accent); }
.ac-field {
  position: absolute;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  border-radius: 12px;
  background: var(--ac-panel);
  box-shadow: var(--ac-pop);
  transform: translateY(-100%);
  animation: ac-pop 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
@keyframes ac-pop { from { opacity: 0; transform: translateY(calc(-100% + 4px)) scale(0.98); } }
.ac-input { height: 32px; padding: 0 10px; border-radius: 8px; background: var(--ac-fill); color: var(--ac-text); font-size: 13px; outline: none; }
.ac-input::placeholder { color: var(--ac-faint); }
.ac-hint-touch, .ac-hint-keys { display: none; }
.ac-askable:has(:focus-visible) ~ .ac-hint .ac-hint-keys { display: inline; }
@media (pointer: coarse) {
  .ac-hint-mouse { display: none; }
  .ac-hint-touch { display: inline; }
  .ac-input { font-size: 16px; }
}
.ac-usage.mus { border-radius: 14px; background: var(--ac-panel); box-shadow: var(--ac-hair); --mus-bg: var(--ac-panel); --mus-accent: var(--ac-accent); }

@container (max-width: 520px) {
  .ac-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .ac-mark:not([data-working]) { display: none; }
  .ac-out { margin-inline-start: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .ac-rise, .ac-field, .ac-mark > i, .ac-reading, .ac-caret { animation: none !important; }
}
</style>
