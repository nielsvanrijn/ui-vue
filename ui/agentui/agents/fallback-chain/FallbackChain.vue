<script lang="ts">
// Model card height and the gap between cards, in px – the branches are drawn from them
const CARD = 60
const GAP = 10
const LINK_W = 48
const BLOCKS = 39
const GLOW = LINK_W * 0.7

const STATE_LABEL: Record<FallbackStatus, string> = {
  waiting: 'Waiting',
  trying: 'Trying',
  failed: 'Failed',
  answered: 'Answered',
  skipped: 'Not needed',
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import { formatCost, formatDuration, type ChainEnd, type FallbackAttempt, type FallbackStatus } from './fallback-chain'

export interface FallbackChainProps {
  /** In the order they're tried */
  attempts: FallbackAttempt[]
  title?: string
  /** The route on the request node – "openrouter/auto" */
  route?: string
  request?: ChainEnd
  response?: ChainEnd
  /** A clock you control, in ms – without it the timer follows real time */
  now?: number
  /** Shows a Retry button once every model failed */
  onRetry?: () => void
}

const props = withDefaults(defineProps<FallbackChainProps>(), {
  title: 'Request',
})

defineSlots<{
  /** Replaces a model's logo */
  'logo'?: (props: { attempt: FallbackAttempt }) => unknown
  /** Replaces the provider's logo in a model's hover card */
  'provider-logo'?: (props: { attempt: FallbackAttempt }) => unknown
  /** Replaces the logo of the request or the response in their hover cards */
  'end-logo'?: (props: { end: ChainEnd, side: 'request' | 'response' }) => unknown
}>()

const uid = useId()

// Width breakpoints from a ResizeObserver: a CSS container would stop Chrome repainting the animated branches
const root = ref<HTMLElement>()
const size = ref<'wide' | 'narrow' | 'tree'>('wide')
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    const w = e!.contentRect.width
    size.value = w < 520 ? 'tree' : w < 680 ? 'narrow' : 'wide'
  })
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())

/* ---------- Clock ---------- */

const tick = ref(0)
const clock = computed(() => props.now ?? tick.value)
const live = computed(() => props.attempts.some(a => a.status === 'trying'))
onMounted(() => (tick.value = Date.now()))
const onScreen = useTicker(root, () => (tick.value = Date.now()), { fps: 10, active: () => live.value && props.now == null })
// The highlight on the branch is an SVG animation, which CSS can't pause
const branches = ref<SVGSVGElement>()
watch(onScreen, on => (on ? branches.value?.unpauseAnimations() : branches.value?.pauseAnimations()))

/* ---------- State ---------- */

const durationOf = (a: FallbackAttempt) => {
  if (a.status === 'trying' && a.startedAt != null) return Math.max(0, clock.value - a.startedAt)
  return a.duration
}

const answered = computed(() => props.attempts.find(a => a.status === 'answered'))
const tryingIndex = computed(() => props.attempts.findIndex(a => a.status === 'trying'))
const started = computed(() => props.attempts.some(a => a.status !== 'waiting'))
const allFailed = computed(() => props.attempts.length > 0 && props.attempts.every(a => a.status === 'failed' || a.status === 'skipped') && props.attempts.some(a => a.status === 'failed'))
const triedCount = computed(() => props.attempts.filter(a => a.status === 'trying' || a.status === 'failed' || a.status === 'answered').length)
const upNext = computed(() => {
  const from = tryingIndex.value
  if (from < 0) return -1
  return props.attempts.findIndex((a, i) => i > from && a.status === 'waiting')
})

const total = computed(() => {
  let ms = 0
  let cost = 0
  for (const a of props.attempts) {
    if (a.status === 'waiting' || a.status === 'skipped') continue
    ms += durationOf(a) ?? 0
    cost += a.cost ?? 0
  }
  return { ms, cost }
})

const summary = computed(() => {
  if (answered.value) return { tone: 'answered', text: 'Answered', sr: `Answered in ${formatDuration(total.value.ms)}` }
  if (allFailed.value) return { tone: 'failed', text: 'All failed', sr: `All ${props.attempts.length} models failed` }
  if (tryingIndex.value >= 0) return { tone: 'trying', text: '', sr: `Attempt ${tryingIndex.value + 1} of ${props.attempts.length}` }
  return { tone: 'waiting', text: 'Waiting', sr: 'Waiting' }
})

function statusText(a: FallbackAttempt, i: number) {
  switch (a.status) {
    case 'trying': return 'Trying…'
    case 'failed': return a.reason ?? 'Failed'
    case 'answered': return a.note ? `Answered · ${a.note}` : 'Answered'
    case 'skipped': return 'Not needed'
    default: return i === upNext.value ? 'Up next' : 'Waiting'
  }
}

function filled(a: FallbackAttempt) {
  const d = durationOf(a)
  if (a.status === 'waiting' || a.status === 'skipped' || d == null) return 0
  if (a.status === 'failed' && !a.timeout) return BLOCKS
  const share = a.timeout ? d / a.timeout : 1
  return Math.max(a.status === 'trying' ? 1 : 0, Math.min(BLOCKS, Math.round(share * BLOCKS)))
}

function timeRow(a: FallbackAttempt) {
  const d = durationOf(a)
  const of = a.timeout ? ` of ${formatDuration(a.timeout)}` : ''
  if (a.status === 'waiting' || a.status === 'skipped' || d == null) return a.timeout ? `up to ${formatDuration(a.timeout)}` : '–'
  return `${formatDuration(d)}${of}`
}

/* ---------- Branches ---------- */

const height = computed(() => Math.max(CARD, props.attempts.length * CARD + (props.attempts.length - 1) * GAP))
const yOf = (i: number) => i * (CARD + GAP) + CARD / 2
const branch = (y0: number, y1: number) => `M0 ${y0} C${LINK_W * 0.55} ${y0} ${LINK_W * 0.45} ${y1} ${LINK_W} ${y1}`

const links = computed(() => props.attempts.map((a, i) => ({
  key: a.id,
  status: a.status,
  inD: branch(height.value / 2, yOf(i)),
  outD: branch(yOf(i), height.value / 2),
})))

const responseState = computed(() => answered.value ? 'answered' : allFailed.value ? 'failed' : 'waiting')
const responseSub = computed(() => {
  if (answered.value) return answered.value.note ?? 'Delivered'
  if (allFailed.value) return 'No answer'
  return 'Waiting…'
})
</script>

<template>
  <div ref="root" class="fbc" :data-size="size">
    <div class="fbc-bar">
      <p class="fbc-title truncate">
        {{ title }}
      </p>
      <div class="fbc-summary">
        <span class="fbc-state" :data-tone="summary.tone" role="status" aria-live="polite">
          <span class="sr-only">{{ summary.sr }}</span>
          <span aria-hidden="true" class="fbc-state-dot" />
          <span v-if="summary.tone === 'trying'" :key="tryingIndex" aria-hidden="true" class="fbc-state-words fbc-swap"><span>Attempt</span><b>{{ tryingIndex + 1 }}</b><span>of {{ attempts.length }}</span></span>
          <span v-else :key="summary.text" aria-hidden="true" class="fbc-swap">{{ summary.text }}</span>
        </span>
        <span class="fbc-total" :data-live="live || undefined">
          <svg viewBox="0 0 12 12" class="size-3" aria-hidden="true"><circle cx="6" cy="6" r="4.6" /><path d="M6 3.6V6l1.6 1" /></svg>
          <span class="sr-only">Total time</span>{{ formatDuration(total.ms) }}
        </span>
        <span class="fbc-total" :data-live="live || undefined"><span class="sr-only">Total cost</span>{{ formatCost(total.cost) }}</span>
      </div>
    </div>

    <div class="fbc-card">
      <div class="fbc-flow">
        <!-- Request -->
        <div class="fbc-hov fbc-node fbc-node--from" tabindex="0" :aria-describedby="`${uid}-from`">
          <span class="fbc-node-icon" data-tone="trying">
            <svg viewBox="0 0 16 16" class="size-4" aria-hidden="true">
              <circle cx="3.5" cy="3.5" r="1.75" opacity="0.45" fill="currentColor" />
              <circle cx="12.5" cy="8" r="1.75" opacity="0.45" fill="currentColor" />
              <circle cx="3.5" cy="12.5" r="2.25" fill="currentColor" />
              <path d="M5.2 3.5h4.3a3 3 0 0 1 0 6H6.3a1.5 1.5 0 0 0 0 3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.7" />
            </svg>
          </span>
          <span class="min-w-0">
            <span class="fbc-node-title">Request</span>
            <span v-if="route" class="fbc-node-sub fbc-mono">{{ route }}</span>
          </span>
          <div :id="`${uid}-from`" role="tooltip" class="fbc-pop" data-side="below" data-align="start">
            <div class="fbc-pop-head">
              <span class="fbc-pop-logo">
                <slot v-if="request" name="end-logo" :end="request" side="request">
                  <UIcon v-if="request.logo" :name="request.logo" class="size-4" :style="{ color: request.logoColor }" />
                </slot>
              </span>
              <span class="min-w-0 flex-1">
                <span class="fbc-pop-title">{{ request?.name ?? 'Request' }}</span>
                <span v-if="route" class="fbc-pop-sub">{{ route }}</span>
              </span>
            </div>
            <p v-if="request?.text" class="fbc-pop-quote">
              {{ request.text }}
            </p>
            <dl v-if="request?.details?.length || started" class="fbc-pop-rows">
              <div v-for="row in request?.details" :key="row.label" class="fbc-pop-row">
                <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
              </div>
              <div v-if="started" class="fbc-pop-row">
                <dt>Tried so far</dt><dd>{{ triedCount }} of {{ attempts.length }}</dd>
              </div>
            </dl>
          </div>
        </div>

        <svg ref="branches" class="fbc-links" :width="LINK_W" :height="height" :viewBox="`0 0 ${LINK_W} ${height}`" aria-hidden="true">
          <g v-for="l in links" :key="`${l.key}-${l.status}`" class="fbc-branch" :data-status="l.status">
            <path class="fbc-link" :data-status="l.status" :d="l.inD" pathLength="1" />
            <template v-if="l.status === 'trying'">
              <!-- A soft highlight sweeps left to right along the branch -->
              <linearGradient :id="`${uid}-glow`" gradientUnits="userSpaceOnUse" x1="0" y1="0" :x2="GLOW" y2="0">
                <stop offset="0" stop-color="var(--fbc-blue)" stop-opacity="0" />
                <stop offset="0.5" stop-color="var(--fbc-blue)" />
                <stop offset="1" stop-color="var(--fbc-blue)" stop-opacity="0" />
                <animateTransform attributeName="gradientTransform" type="translate" :from="`${-GLOW} 0`" :to="`${LINK_W} 0`" dur="1.4s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.55 1" />
              </linearGradient>
              <path class="fbc-light" :d="l.inD" :stroke="`url(#${uid}-glow)`" />
            </template>
          </g>
        </svg>

        <ol class="fbc-models" aria-label="Models, in fallback order">
          <li
            v-for="(a, i) in attempts"
            :key="a.id"
            class="fbc-hov fbc-model"
            :data-status="a.status"
            tabindex="0"
            :aria-describedby="`${uid}-m${i}`"
          >
            <span class="fbc-logo">
              <span class="fbc-mark">
                <slot name="logo" :attempt="a">
                  <UIcon v-if="a.logo" :name="a.logo" class="size-3.5" :style="{ color: a.logoColor }" />
                </slot>
              </span>
              <span class="fbc-n" aria-hidden="true">{{ i + 1 }}</span>
            </span>
            <span class="fbc-who">
              <span class="fbc-top">
                <span class="fbc-name">{{ a.model }}</span>
                <span v-if="a.provider" class="fbc-provider">{{ a.provider }}</span>
              </span>
              <span :key="statusText(a, i)" class="fbc-status fbc-swap">{{ statusText(a, i) }}</span>
            </span>
            <span class="fbc-meta">
              <template v-if="durationOf(a) != null && a.status !== 'waiting' && a.status !== 'skipped'">
                <span class="fbc-time">{{ formatDuration(durationOf(a)!) }}</span>
                <span class="fbc-cost">{{ formatCost(a.cost ?? 0) }}</span>
              </template>
              <span v-else class="fbc-none">–</span>
            </span>
            <span class="fbc-blocks" aria-hidden="true">
              <i v-for="b in BLOCKS" :key="b" :data-on="b <= filled(a) || undefined" />
            </span>

            <div :id="`${uid}-m${i}`" role="tooltip" class="fbc-pop" :data-side="i >= Math.ceil(attempts.length / 2) && attempts.length > 2 ? 'above' : 'below'" data-align="center">
              <div class="fbc-pop-head">
                <span class="fbc-pop-logo">
                  <slot name="provider-logo" :attempt="a">
                    <UIcon v-if="a.providerLogo ?? a.logo" :name="(a.providerLogo ?? a.logo)!" class="size-4" :style="{ color: a.providerLogo ? a.providerLogoColor : a.logoColor }" />
                  </slot>
                </span>
                <span class="min-w-0 flex-1">
                  <span class="fbc-pop-title">{{ a.provider ?? a.model }}</span>
                  <span v-if="a.region" class="fbc-pop-sub">{{ a.region }}</span>
                </span>
                <span class="fbc-pop-badge" :data-status="a.status">{{ STATE_LABEL[a.status] }}</span>
              </div>
              <dl class="fbc-pop-rows">
                <div class="fbc-pop-row">
                  <dt>Model</dt><dd>{{ a.model }}</dd>
                </div>
                <div class="fbc-pop-row">
                  <dt>Time</dt><dd>{{ timeRow(a) }}</dd>
                </div>
                <div v-if="a.status !== 'waiting' && a.status !== 'skipped'" class="fbc-pop-row">
                  <dt>Cost</dt><dd>{{ formatCost(a.cost ?? 0) }}</dd>
                </div>
                <div v-for="row in a.details" :key="row.label" class="fbc-pop-row">
                  <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
                </div>
                <div v-if="a.status === 'failed' && a.reason" class="fbc-pop-row">
                  <dt>Why</dt><dd><span class="fbc-pop-err">{{ a.reason }}</span></dd>
                </div>
              </dl>
            </div>
          </li>
        </ol>

        <svg class="fbc-links fbc-links--out" :width="LINK_W" :height="height" :viewBox="`0 0 ${LINK_W} ${height}`" aria-hidden="true">
          <path
            v-for="l in links"
            :key="`${l.key}-${l.status === 'answered'}`"
            class="fbc-link fbc-link--out"
            :data-status="l.status === 'answered' ? 'answered' : 'waiting'"
            :d="l.outD"
            pathLength="1"
          />
        </svg>

        <!-- Response -->
        <div class="fbc-node-wrap">
          <div class="fbc-hov fbc-node fbc-node--to" :data-status="responseState" tabindex="0" :aria-describedby="`${uid}-to`">
            <span class="fbc-node-icon" :data-tone="responseState">
              <svg viewBox="0 0 16 16" class="size-4" aria-hidden="true">
                <path d="M4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11h-.5A1.5 1.5 0 0 1 3 9.5v-5A1.5 1.5 0 0 1 4.5 3Z" :fill="responseState === 'answered' ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" />
                <path d="M5.75 6.25h4.5M5.75 8.25h2.75" fill="none" :class="responseState === 'answered' ? 'fbc-cut' : ''" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
              </svg>
            </span>
            <span class="min-w-0">
              <span class="fbc-node-title">Response</span>
              <span :key="responseSub" class="fbc-node-sub fbc-swap" :data-tone="responseState">{{ responseSub }}</span>
            </span>
            <div :id="`${uid}-to`" role="tooltip" class="fbc-pop" data-side="below" data-align="end">
              <div class="fbc-pop-head">
                <span class="fbc-pop-logo">
                  <slot v-if="response" name="end-logo" :end="response" side="response">
                    <UIcon v-if="response.logo" :name="response.logo" class="size-4" :style="{ color: response.logoColor }" />
                  </slot>
                </span>
                <span class="min-w-0 flex-1">
                  <span class="fbc-pop-title">{{ response?.name ?? 'Response' }}</span>
                  <span class="fbc-pop-sub">{{ answered ? `from ${answered.model}` : allFailed ? 'No model answered' : 'Waiting for an answer' }}</span>
                </span>
                <span class="fbc-pop-badge" :data-status="responseState === 'answered' ? 'answered' : responseState === 'failed' ? 'failed' : 'waiting'">
                  {{ responseState === 'answered' ? 'Delivered' : responseState === 'failed' ? 'No answer' : 'Pending' }}
                </span>
              </div>
              <p v-if="answered && response?.text" class="fbc-pop-quote">
                {{ response.text }}
              </p>
              <dl v-if="started || response?.details?.length" class="fbc-pop-rows">
                <template v-if="started">
                  <div class="fbc-pop-row">
                    <dt>Total time</dt><dd>{{ formatDuration(total.ms) }}</dd>
                  </div>
                  <div class="fbc-pop-row">
                    <dt>Total cost</dt><dd>{{ formatCost(total.cost) }}</dd>
                  </div>
                  <div class="fbc-pop-row">
                    <dt>Attempts</dt><dd>{{ triedCount }} of {{ attempts.length }}</dd>
                  </div>
                  <div v-if="answered?.note" class="fbc-pop-row">
                    <dt>Output</dt><dd>{{ answered.note }}</dd>
                  </div>
                </template>
                <div v-for="row in response?.details" :key="row.label" class="fbc-pop-row">
                  <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
                </div>
              </dl>
            </div>
          </div>
          <button v-if="allFailed && onRetry" type="button" class="fbc-retry" @click="onRetry()">
            <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
            Retry
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.fbc {
  --fbc-ink: rgba(0, 0, 0, 0.88);
  --fbc-ink-strong: #000;
  --fbc-muted: rgba(0, 0, 0, 0.45);
  --fbc-faint: rgba(0, 0, 0, 0.27);
  --fbc-soft: rgba(0, 0, 0, 0.61);
  --fbc-line: rgba(0, 0, 0, 0.14);
  --fbc-block: rgba(0, 0, 0, 0.05);
  --fbc-card: #fbfbfb;
  --fbc-node: #fff;
  --fbc-pop: #fff;
  --fbc-quote: #f4f4f5;
  --fbc-idle: #f9f9fa;
  --fbc-pop-logo: #fff;
  --fbc-n-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.08);
  --fbc-rule: rgba(0, 0, 0, 0.06);
  --fbc-dot: rgba(0, 0, 0, 0.05);
  --fbc-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --fbc-pop-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 4px 12px -4px rgba(0, 0, 0, 0.12), 0 16px 32px -12px rgba(0, 0, 0, 0.16);
  --fbc-blue: #0070d6;
  --fbc-blue-soft: rgba(0, 96, 226, 0.07);
  --fbc-blue-ring: rgba(0, 96, 226, 0.3);
  --fbc-blue-halo: rgba(0, 96, 226, 0.07);
  --fbc-red: #c4320a;
  --fbc-red-line: rgba(240, 68, 56, 0.38);
  --fbc-red-soft: rgba(240, 68, 56, 0.07);
  --fbc-green: #1e8a4f;
  --fbc-green-line: rgba(95, 200, 138, 0.34);
  --fbc-green-soft: rgba(95, 200, 138, 0.07);
  --fbc-green-block: rgba(95, 200, 138, 0.34);
  --fbc-badge-ink: #fff;
  font-size: 12px;
  line-height: 16px;
}
.dark .fbc {
  --fbc-ink: rgba(255, 255, 255, 0.9);
  --fbc-ink-strong: #fff;
  --fbc-muted: rgba(255, 255, 255, 0.45);
  --fbc-faint: rgba(255, 255, 255, 0.28);
  --fbc-soft: rgba(255, 255, 255, 0.62);
  --fbc-line: rgba(255, 255, 255, 0.2);
  --fbc-block: rgba(255, 255, 255, 0.08);
  --fbc-card: #19191b;
  --fbc-node: #232327;
  --fbc-pop: #2a2a2f;
  --fbc-quote: #1f1f22;
  --fbc-idle: #1f1f22;
  --fbc-pop-logo: #333338;
  --fbc-n-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.08);
  --fbc-rule: rgba(255, 255, 255, 0.08);
  --fbc-dot: rgba(255, 255, 255, 0.06);
  --fbc-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --fbc-pop-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 16px 32px -12px rgba(0, 0, 0, 0.6);
  --fbc-blue: #4fb0fe;
  --fbc-blue-soft: rgba(79, 176, 254, 0.1);
  --fbc-blue-ring: rgba(79, 176, 254, 0.5);
  --fbc-blue-halo: rgba(79, 176, 254, 0.1);
  --fbc-red: #ff8a7a;
  --fbc-red-line: rgba(255, 107, 95, 0.5);
  --fbc-red-soft: rgba(255, 107, 95, 0.12);
  --fbc-green: #5fc88a;
  --fbc-green-line: rgba(125, 207, 159, 0.45);
  --fbc-green-soft: rgba(125, 207, 159, 0.1);
  --fbc-green-block: rgba(125, 207, 159, 0.45);
  --fbc-badge-ink: #232327;
}

.fbc-bar { display: flex; align-items: center; gap: 12px; height: 28px; padding: 0 2px; margin-bottom: 10px; }
.fbc-title { flex: 1; min-width: 0; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--fbc-ink-strong); }
.fbc-summary { display: flex; align-items: center; gap: 12px; white-space: nowrap; }
.fbc-state { display: inline-flex; align-items: center; gap: 6px; color: var(--fbc-muted); }
.fbc-state-words { display: flex; gap: 6px; }
.fbc-state b { font-weight: 500; color: var(--fbc-ink); }
.fbc-state-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--fbc-faint); }
.fbc-state[data-tone='trying'] .fbc-state-dot { background: var(--fbc-blue); opacity: 0.6; animation: fbc-pulse 1.4s ease-in-out infinite; }
.fbc-state[data-tone='answered'] { color: var(--fbc-green); }
.fbc-state[data-tone='answered'] .fbc-state-dot { background: var(--fbc-green); }
.fbc-state[data-tone='failed'] { color: var(--fbc-red); }
.fbc-state[data-tone='failed'] .fbc-state-dot { background: var(--fbc-red); }
.fbc-total { display: inline-flex; align-items: center; gap: 4px; padding-left: 12px; box-shadow: inset 0.5px 0 0 var(--fbc-line); color: var(--fbc-ink); font-variant-numeric: tabular-nums; }
.fbc-total svg { fill: none; stroke: var(--fbc-faint); stroke-width: 1.2; stroke-linecap: round; }
.fbc-total[data-live] {
  color: transparent;
  background: linear-gradient(100deg, var(--fbc-ink) 0, var(--fbc-ink) 40%, var(--fbc-faint) 50%, var(--fbc-ink) 60%, var(--fbc-ink) 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: fbc-shine 2s linear infinite;
}
.fbc-total[data-live] svg { stroke: var(--fbc-faint); }

.fbc-card { border-radius: 12px; background: var(--fbc-card); box-shadow: var(--fbc-ring); }
.fbc-flow {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 22px 16px;
  border-radius: 12px;
  background-image: radial-gradient(circle, var(--fbc-dot) 0.9px, transparent 1.1px);
  background-size: 12px 12px;
  background-position: 6px 6px;
}

.fbc-node, .fbc-model { position: relative; background: var(--fbc-node); box-shadow: var(--fbc-ring); outline: none; transition: box-shadow 300ms ease, opacity 240ms ease; }
.fbc-model :is(.fbc-logo, .fbc-name, .fbc-who, .fbc-meta, .fbc-blocks, .fbc-blocks i) { transition: opacity 300ms ease, background 200ms ease; }
.fbc-node { display: flex; align-items: center; gap: 8px; width: 140px; height: 52px; padding: 0 8px; border-radius: 10px; flex-shrink: 0; }
.fbc-node-wrap { position: relative; flex-shrink: 0; }
.fbc-node-icon { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 7px; flex-shrink: 0; color: var(--fbc-faint); background: var(--fbc-block); }
.fbc-node-icon[data-tone='trying'] { color: var(--fbc-blue); background: var(--fbc-blue-soft); }
.fbc-node-icon[data-tone='answered'] { color: var(--fbc-green); background: var(--fbc-green-soft); }
.fbc-node-icon[data-tone='failed'] { color: var(--fbc-red); background: var(--fbc-red-soft); }
.fbc-cut { stroke: var(--fbc-node); }
.fbc-node-title { display: block; font-size: 12.5px; line-height: 17px; font-weight: 500; color: var(--fbc-ink); }
.fbc-node-sub { display: block; font-size: 11px; line-height: 15px; color: var(--fbc-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fbc-node-sub[data-tone='answered'] { color: var(--fbc-green); }
.fbc-node-sub[data-tone='failed'] { color: var(--fbc-red); }
.fbc-mono { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 10px; letter-spacing: -0.1px; }
.fbc-node--to:not([data-status='answered']) { background: var(--fbc-idle); }
.fbc-node--to:not([data-status='answered']) .fbc-node-title { color: var(--fbc-muted); }
.fbc-node--to .fbc-node-icon[data-tone='waiting'] { background: var(--fbc-node); box-shadow: var(--fbc-ring); }
/* The response lights up once its branch has drawn in */
.fbc-node--to, .fbc-node--to .fbc-node-icon { transition: box-shadow 300ms ease, background 300ms ease, color 300ms ease; }
.fbc-node--to[data-status='answered'], .fbc-node--to[data-status='answered'] .fbc-node-icon { transition-delay: 500ms; }
.fbc-swap { animation: fbc-swap 220ms ease-out backwards; }
.fbc-node--to[data-status='answered'] { box-shadow: 0 0 0 1px var(--fbc-green-line), 0 0 0 4px var(--fbc-green-soft), var(--fbc-ring); }

.fbc-links { flex-shrink: 0; overflow: visible; }
.fbc-link { fill: none; stroke: var(--fbc-line); stroke-width: 1.25; stroke-dasharray: 0.012 0.03; stroke-linecap: round; transition: opacity 300ms ease; }
.fbc-link[data-status='skipped'] { opacity: 0.5; }
.fbc-link[data-status='failed'] { stroke: var(--fbc-red-line); stroke-dasharray: 0.035 0.035; animation: fbc-fade 500ms ease backwards; }
.fbc-link[data-status='trying'] { stroke: color-mix(in srgb, var(--fbc-blue) 50%, transparent); stroke-dasharray: 1 1; animation: fbc-draw 600ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.fbc-link[data-status='answered'] { stroke: var(--fbc-green); stroke-width: 1.5; stroke-dasharray: 1 1; animation: fbc-draw 500ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.fbc-link--out[data-status='answered'] { animation-delay: 300ms; }
.fbc-light { fill: none; stroke-width: 2.5; stroke-linecap: round; animation: fbc-fade 400ms ease 300ms backwards; }

.fbc-models { display: flex; flex-direction: column; gap: 10px; flex: 1; min-width: 0; max-width: 332px; }
.fbc-model {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) auto;
  grid-template-rows: auto auto;
  column-gap: 10px;
  row-gap: 7px;
  align-items: center;
  align-content: center;
  height: 60px;
  padding: 0 12px 0 10px;
  border-radius: 10px;
}
.fbc-model[data-status='trying'] { box-shadow: 0 0 0 1px var(--fbc-blue-ring), 0 0 0 4px var(--fbc-blue-halo), var(--fbc-ring); }
.fbc-model[data-status='answered'] { box-shadow: 0 0 0 1px var(--fbc-green-line), 0 0 0 4px var(--fbc-green-soft), var(--fbc-ring); }
.fbc-logo { position: relative; grid-row: 1 / 3; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 7px; background: var(--fbc-node); box-shadow: var(--fbc-ring); color: var(--fbc-ink-strong); }
.fbc-mark { display: grid; place-items: center; width: 14px; height: 14px; }
.fbc-n {
  position: absolute; right: -6px; bottom: -4px;
  min-width: 13px; height: 13px; padding: 0 3px; border-radius: 7px;
  font-size: 8.5px; line-height: 13px; font-weight: 500; letter-spacing: 0.3px; text-align: center;
  color: var(--fbc-muted); background: var(--fbc-node);
  box-shadow: var(--fbc-n-ring);
  transition: background 240ms ease, color 240ms ease;
}
.fbc-model[data-status='trying'] .fbc-n { background: var(--fbc-blue); color: var(--fbc-badge-ink); box-shadow: none; }
.fbc-model[data-status='failed'] .fbc-n { background: var(--fbc-red); color: var(--fbc-badge-ink); box-shadow: none; }
.fbc-model[data-status='answered'] .fbc-n { background: var(--fbc-green); color: var(--fbc-badge-ink); box-shadow: none; }
.fbc-who { min-width: 0; }
.fbc-top { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.fbc-name { font-size: 12.5px; line-height: 17px; font-weight: 500; color: var(--fbc-ink); white-space: nowrap; }
.fbc-provider { font-size: 11px; line-height: 16px; color: var(--fbc-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fbc-status { display: block; font-size: 11.5px; line-height: 16px; color: var(--fbc-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fbc-model[data-status='trying'] .fbc-status { color: var(--fbc-blue); }
.fbc-model[data-status='failed'] .fbc-status { color: var(--fbc-red); }
.fbc-model[data-status='answered'] .fbc-status { color: var(--fbc-green); }
.fbc-meta { display: flex; flex-direction: column; align-items: flex-end; font-size: 11.5px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fbc-time { line-height: 17px; color: var(--fbc-ink); }
.fbc-cost { line-height: 16px; color: var(--fbc-muted); }
.fbc-none { line-height: 17px; color: var(--fbc-faint); align-self: flex-end; margin-bottom: 16px; }
.fbc-blocks { grid-column: 2 / 4; display: flex; gap: 2px; height: 5px; }
.fbc-blocks i { flex: 1 1 0; min-width: 0; border-radius: 1.25px; background: var(--fbc-block); }
.fbc-model[data-status='trying'] .fbc-blocks i[data-on] { background: var(--fbc-blue); opacity: 0.7; }
.fbc-model[data-status='failed'] .fbc-blocks i[data-on] { background: var(--fbc-red-line); }
.fbc-model[data-status='answered'] .fbc-blocks i[data-on] { background: var(--fbc-green-block); }
.fbc-model[data-status='waiting'] :is(.fbc-logo, .fbc-name) { opacity: 0.6; }
.fbc-model:is([data-status='waiting'], [data-status='skipped']) .fbc-blocks i { opacity: 0.55; }
.fbc-model[data-status='skipped'] :is(.fbc-logo, .fbc-who, .fbc-meta, .fbc-blocks) { opacity: 0.5; }

/* Hover cards */
.fbc-pop {
  position: absolute;
  z-index: 20;
  width: 280px;
  display: grid;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: var(--fbc-pop);
  box-shadow: var(--fbc-pop-shadow);
  text-align: left;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(-4px) scale(0.98);
  transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 200ms;
}
.fbc-pop[data-side='below'] { top: calc(100% + 4px); }
.fbc-pop[data-side='above'] { bottom: calc(100% + 4px); transform: translateY(4px) scale(0.98); }
.fbc-pop[data-align='start'] { left: 0; transform-origin: top left; }
.fbc-pop[data-align='end'] { right: 0; transform-origin: top right; }
.fbc-pop[data-align='center'] { left: calc(50% - 140px); }
.fbc-hov:hover > .fbc-pop, .fbc-hov:focus-visible > .fbc-pop { opacity: 1; visibility: visible; transform: none; transition-delay: 0s; }
.fbc-hov:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.fbc-pop-head { display: flex; align-items: center; gap: 9px; }
.fbc-pop-logo { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0; background: var(--fbc-pop-logo); box-shadow: var(--fbc-ring); color: var(--fbc-ink-strong); }
.fbc-pop-title { display: block; font-size: 12.5px; line-height: 17px; font-weight: 500; color: var(--fbc-ink-strong); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fbc-pop-sub { display: block; font-size: 11.5px; line-height: 16px; color: var(--fbc-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fbc-pop-badge { flex-shrink: 0; height: 20px; padding: 0 7px; border-radius: 6px; font-size: 11px; line-height: 20px; font-weight: 500; color: var(--fbc-soft); background: var(--fbc-block); }
.fbc-pop-badge[data-status='trying'] { color: var(--fbc-blue); background: var(--fbc-blue-soft); }
.fbc-pop-badge[data-status='failed'] { color: var(--fbc-red); background: var(--fbc-red-soft); }
.fbc-pop-badge[data-status='answered'] { color: var(--fbc-green); background: var(--fbc-green-soft); }
.fbc-pop-quote {
  padding: 8px 10px; border-radius: 8px; background: var(--fbc-quote);
  font-size: 12px; line-height: 17px; color: var(--fbc-soft);
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.fbc-pop-rows { display: grid; gap: 5px; padding-top: 10px; border-top: 1px solid var(--fbc-rule); }
.fbc-pop-row { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; line-height: 16px; }
.fbc-pop-row dt { color: var(--fbc-muted); white-space: nowrap; }
.fbc-pop-row dd { color: var(--fbc-ink); text-align: right; min-width: 0; font-variant-numeric: tabular-nums; }
.fbc-pop-err { color: var(--fbc-red); }

.fbc-retry {
  position: absolute; top: calc(100% + 8px); left: 50%; translate: -50% 0;
  display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px; border-radius: 8px;
  font-size: 12px; font-weight: 500; color: var(--fbc-ink); background: var(--fbc-node); box-shadow: var(--fbc-ring); cursor: pointer;
}
.fbc-retry:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }

/* Narrow: the provider goes into the hover card */
.fbc:not([data-size='wide']) .fbc-provider { display: none; }
/* Narrower: a tree – the request on top, the models off one line, the result stays in the bar */
.fbc[data-size='tree'] .fbc-flow { flex-direction: column; align-items: stretch; gap: 10px; padding: 16px; }
.fbc[data-size='tree'] :is(.fbc-links, .fbc-node-wrap) { display: none; }
.fbc[data-size='tree'] .fbc-node--from { width: 100%; }
.fbc[data-size='tree'] .fbc-models { max-width: none; margin-left: 12px; padding-left: 14px; border-left: 1.25px dashed var(--fbc-line); }
.fbc[data-size='tree'] .fbc-pop { left: 0; max-width: 100%; }

@keyframes fbc-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes fbc-fade { from { opacity: 0; } }
@keyframes fbc-swap { from { opacity: 0; filter: blur(3px); } }
@keyframes fbc-pulse { 50% { opacity: 0.25; } }
@keyframes fbc-shine { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .fbc-link, .fbc-light, .fbc-state-dot, .fbc-total[data-live], .fbc-swap { animation: none !important; }
  .fbc-light { display: none; }
}
</style>
