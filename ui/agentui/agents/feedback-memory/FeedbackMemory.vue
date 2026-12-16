<script lang="ts">
// Card height, the gap between cards and the width of the lane the lines run through, in px
const CARD = 60
const GAP = 8
const LANE = 92
// Incoming lines on one rule fan out this far apart
const SPREAD = 6
const BARS = 5

function curve(y0: number, y1: number) {
  return `M0 ${y0}C${LANE / 2} ${y0} ${LANE / 2} ${y1} ${LANE} ${y1}`
}

/** Length of that S-curve, sampled – the draw-in dashes are set from it */
function curveLength(y0: number, y1: number) {
  let len = 0
  let px = 0
  let py = y0
  for (let k = 1; k <= 20; k++) {
    const t = k / 20
    const u = 1 - t
    const x = (3 * u * u * t + 3 * u * t * t) * (LANE / 2) + t * t * t * LANE
    const y = (u * u * u + 3 * u * u * t) * y0 + (3 * u * t * t + t * t * t) * y1
    len += Math.hypot(x - px, y - py)
    px = x
    py = y
  }
  return Math.ceil(len)
}

const colHeight = (n: number) => (n > 0 ? n * CARD + (n - 1) * GAP : 0)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId } from 'vue'
import PixelMark from './PixelMark.vue'
import { formatUses, PALETTE, type MemoryAgent, type MemoryFeedback, type MemoryRule, type MemoryRuleState } from './memory'

export interface FeedbackMemoryProps {
  /** Oldest first – pass all of it every time */
  feedback: MemoryFeedback[]
  rules: MemoryRule[]
  /** Called when a new rule is kept – without it the component keeps the rule itself */
  onKeep?: (rule: string) => void
  /** Called when a new rule is forgotten – without it the component lets the rule go itself */
  onForget?: (rule: string) => void
  agent?: MemoryAgent
  /** How many of the newest corrections show */
  limit?: number
  /** Read to screen readers – the component shows no title row */
  title?: string
}

const props = withDefaults(defineProps<FeedbackMemoryProps>(), {
  agent: () => ({ id: 'writer', name: 'Writer' }),
  limit: 8,
  title: 'Feedback memory',
})

defineSlots<{
  /** Replaces a source's Iconify icon */
  'source-icon'?: (props: { feedback: MemoryFeedback }) => unknown
}>()

const uid = useId()

/* ---------- Data ---------- */

// Decisions made here when no handler takes them
const local = reactive<Record<string, MemoryRuleState | 'forgotten'>>({})

const allFeedback = computed(() => {
  const seen = new Set<string>()
  return props.feedback.filter(f => !seen.has(f.id) && seen.add(f.id))
})

type Rule = MemoryRule & { tone: string, state: MemoryRuleState, corrections: number }
const rules = computed<Rule[]>(() => {
  const seen = new Set<string>()
  return props.rules
    .filter(r => !seen.has(r.id) && seen.add(r.id) && local[r.id] !== 'forgotten')
    .map((r, i) => ({
      ...r,
      tone: r.color ?? PALETTE[i % PALETTE.length]!,
      state: (local[r.id] as MemoryRuleState | undefined) ?? r.state ?? 'kept',
      corrections: allFeedback.value.filter(f => f.rule === r.id).length,
    }))
})
const ruleIndex = computed(() => new Map(rules.value.map((r, i) => [r.id, i])))

const shown = computed(() => allFeedback.value.slice(-props.limit))
const earlier = computed(() => allFeedback.value.length - shown.value.length)

type NoteState = 'linked' | 'learning' | 'gone'
const noteState = (f: MemoryFeedback): NoteState => !f.rule ? 'learning' : ruleIndex.value.has(f.rule) ? 'linked' : 'gone'

const learning = computed(() => shown.value.filter(f => noteState(f) === 'learning').length)
const kept = computed(() => rules.value.filter(r => r.state === 'kept').length)
const fresh = computed(() => rules.value.filter(r => r.state === 'new').length)

const status = computed(() => {
  const parts: string[] = []
  if (learning.value) parts.push(`Learning from ${learning.value} ${learning.value === 1 ? 'correction' : 'corrections'}`)
  else parts.push(`${kept.value} ${kept.value === 1 ? 'rule' : 'rules'} kept`)
  if (fresh.value) parts.push(`${fresh.value} new to review`)
  return parts.join(', ')
})

function keep(id: string) {
  if (props.onKeep) props.onKeep(id)
  else local[id] = 'kept'
}
function forget(id: string) {
  if (props.onForget) props.onForget(id)
  else local[id] = 'forgotten'
}

/* ---------- Layout ---------- */

const narrow = ref(false)
// Corrections per rule as first rendered – only changes after that pop and glow
const born = new Map<string, number>()
const ready = ref(false)
const root = ref<HTMLElement>()
let ro: ResizeObserver | undefined
let readyTimer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => { narrow.value = e!.contentRect.width < 560 })
  if (root.value) ro.observe(root.value)
  rules.value.forEach(r => born.set(r.id, r.corrections))
  readyTimer = setTimeout(() => { ready.value = true }, 60)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(readyTimer)
})

const fbH = computed(() => colHeight(shown.value.length))
const ruleH = computed(() => colHeight(rules.value.length))
const boardH = computed(() => Math.max(fbH.value, ruleH.value))
const fbPad = computed(() => narrow.value ? 0 : (boardH.value - fbH.value) / 2)
const rulePad = computed(() => narrow.value ? 0 : (boardH.value - ruleH.value) / 2)
const top = (i: number) => i * (CARD + GAP)

const lines = computed(() => {
  const incoming = new Map<string, string[]>()
  shown.value.forEach((f) => {
    if (noteState(f) === 'linked') incoming.set(f.rule!, [...(incoming.get(f.rule!) ?? []), f.id])
  })
  return shown.value.flatMap((f, i) => {
    if (noteState(f) !== 'linked') return []
    const j = ruleIndex.value.get(f.rule!)!
    const into = incoming.get(f.rule!)!
    const k = into.indexOf(f.id)
    const y0 = fbPad.value + top(i) + CARD / 2
    const y1 = rulePad.value + top(j) + CARD / 2 + (k - (into.length - 1) / 2) * SPREAD
    return [{ key: `${f.id}>${f.rule}`, d: curve(y0, y1), len: curveLength(y0, y1), tone: rules.value[j]!.tone }]
  })
})

function toneOf(f: MemoryFeedback) {
  if (noteState(f) !== 'linked') return undefined
  return rules.value[ruleIndex.value.get(f.rule!)!]!.tone
}

function srOf(f: MemoryFeedback) {
  const s = noteState(f)
  if (s === 'learning') return ', still learning from it'
  if (s === 'gone') return ', not kept'
  return `, became the rule: ${rules.value[ruleIndex.value.get(f.rule!)!]!.text}`
}
</script>

<template>
  <section
    ref="root"
    class="fbm"
   
    :data-narrow="narrow || undefined"
    :data-ready="ready || undefined"
    :aria-label="title"
  >
    <p class="sr-only" aria-live="polite">
      {{ status }}
    </p>
    <div class="fbm-board">
      <div class="fbm-label fbm-label--feedback">
        <span :id="`${uid}-fb`">Your feedback</span>
        <span v-if="earlier" class="fbm-earlier">+{{ earlier }} earlier</span>
      </div>
      <div class="fbm-label fbm-label--rules">
        <PixelMark :id="agent.id" :color="agent.color ?? 'var(--fbm-agent)'" :square="3" :gap="1.5" class="fbm-agent" :working="learning > 0" />
        <span :id="`${uid}-rules`" class="fbm-say" :data-learning="learning > 0 || undefined">
          {{ learning ? `${agent.name} is learning` : `What ${agent.name} learned` }}
        </span>
        <Transition name="fbm-pop">
          <span v-if="fresh" :key="fresh" class="fbm-badge">{{ fresh }} new</span>
        </Transition>
      </div>

      <TransitionGroup
        tag="ul"
        name="fbm-note"
        class="fbm-col fbm-col--feedback"
        :aria-labelledby="`${uid}-fb`"
        :style="{ height: `${narrow ? fbH : boardH}px` }"
      >
        <li
          v-for="(f, i) in shown"
          :key="f.id"
          class="fbm-note"
          :data-state="noteState(f)"
          :style="{ top: `${fbPad + top(i)}px`, '--fbm-tone': toneOf(f) }"
        >
          <div class="fbm-who">
            <PixelMark full :square="3" :gap="1" class="fbm-person" />
            <span v-if="f.author" class="fbm-author">{{ f.author }}</span>
            <span v-if="f.source" class="fbm-where">
              <span class="fbm-icon">
                <slot name="source-icon" :feedback="f">
                  <UIcon v-if="f.source.icon" :name="f.source.icon" class="size-3" :style="{ color: f.source.color }" />
                </slot>
              </span>
              <span class="truncate">{{ f.source.label }}</span>
            </span>
            <span v-if="f.at" class="fbm-at">{{ f.at }}</span>
          </div>
          <p class="fbm-quote">
            {{ f.text }}
          </p>
          <span class="sr-only">{{ srOf(f) }}</span>
          <span class="fbm-port" aria-hidden="true" />
        </li>
      </TransitionGroup>

      <svg v-if="!narrow" class="fbm-lines" :width="LANE" height="1" aria-hidden="true">
        <TransitionGroup tag="g" name="fbm-line">
          <g v-for="l in lines" :key="l.key" :style="{ '--fbm-len': `${l.len}px`, '--fbm-tone': l.tone }">
            <path class="fbm-line" :style="{ d: `path('${l.d}')` }" :d="l.d" />
            <path class="fbm-spark" :style="{ d: `path('${l.d}')` }" :d="l.d" />
          </g>
        </TransitionGroup>
      </svg>

      <TransitionGroup
        tag="ul"
        name="fbm-rule"
        class="fbm-col fbm-col--rules"
        :aria-labelledby="`${uid}-rules`"
        :style="{ height: `${narrow ? ruleH : boardH}px` }"
      >
        <li
          v-for="(r, j) in rules"
          :key="r.id"
          class="fbm-rule"
          :data-state="r.state"
          :style="{ top: `${rulePad + top(j)}px`, '--fbm-tone': r.tone }"
        >
          <span :key="r.corrections" class="fbm-glow" :data-pulse="(ready && born.get(r.id) !== r.corrections) || undefined" aria-hidden="true" />
          <span :key="`in-${r.corrections}`" class="fbm-inlet" :data-pulse="(ready && born.get(r.id) !== r.corrections) || undefined" aria-hidden="true" />
          <div class="fbm-text">
            <span class="truncate">{{ r.text }}</span>
            <span class="fbm-strength" aria-hidden="true">
              <i v-for="b in BARS" :key="b" :data-on="b <= r.corrections || undefined" :style="{ '--fbm-mix': `${60 + (b - 1) * 10}%` }" />
            </span>
          </div>
          <Transition name="fbm-swap" mode="out-in">
            <div v-if="r.state === 'new'" key="new" class="fbm-meta">
              <span v-if="r.topic" class="fbm-topic">{{ r.topic }}</span>
              <span class="fbm-new">New</span>
              <span class="sr-only">, from {{ r.corrections }} {{ r.corrections === 1 ? 'correction' : 'corrections' }}</span>
              <span class="fbm-actions">
                <button type="button" class="fbm-btn fbm-btn--keep" @click="keep(r.id)">Keep</button>
                <button type="button" class="fbm-btn" @click="forget(r.id)">Forget</button>
              </span>
            </div>
            <div v-else key="kept" class="fbm-meta">
              <span v-if="r.topic" class="fbm-topic">{{ r.topic }}</span>
              <span class="fbm-count"><span class="sr-only">from </span>{{ r.corrections }} {{ r.corrections === 1 ? 'correction' : 'corrections' }}</span>
              <span class="fbm-used">
                <svg viewBox="0 0 14 14" class="size-3.5" aria-hidden="true"><path d="M2.6 9.9A3.2 3.2 0 0 1 4.6 3.6H10L8.6 2.2" /><path d="M11.4 4.1A3.2 3.2 0 0 1 9.4 10.4H4L5.4 11.8" /></svg>
                {{ r.used ? `Used ${formatUses(r.used)}×` : 'Not used yet' }}
              </span>
            </div>
          </Transition>
        </li>
      </TransitionGroup>
    </div>
  </section>
</template>

<style>
.fbm {
  --fbm-bg: #fff;
  --fbm-ink: rgba(0, 0, 0, 0.88);
  --fbm-muted: rgba(0, 0, 0, 0.45);
  --fbm-faint: rgba(0, 0, 0, 0.27);
  --fbm-note: #f7f7f8;
  --fbm-card: #fff;
  --fbm-bar: rgba(0, 0, 0, 0.08);
  --fbm-agent: rgba(0, 96, 226, 0.78);
  --fbm-blue: #0070d6;
  --fbm-blue-soft: rgba(0, 112, 214, 0.11);
  --fbm-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --fbm-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.06), 0 4px 12px -4px rgba(0, 0, 0, 0.08);
  --fbm-topic-mix: black;
  --fbm-logo: #000;
  --fbm-keep-bg: #000;
  --fbm-keep-ink: #fff;
  position: relative;
  padding: 16px;
  border-radius: 12px;
  background: var(--fbm-bg);
  box-shadow: var(--fbm-ring);
  font-size: 12px;
  line-height: 16px;
}
.dark .fbm {
  --fbm-bg: #1c1c1f;
  --fbm-ink: rgba(255, 255, 255, 0.9);
  --fbm-muted: rgba(255, 255, 255, 0.45);
  --fbm-faint: rgba(255, 255, 255, 0.28);
  --fbm-note: rgba(255, 255, 255, 0.05);
  --fbm-card: #232327;
  --fbm-bar: rgba(255, 255, 255, 0.1);
  --fbm-agent: rgba(77, 141, 255, 0.85);
  --fbm-blue: #4d8dff;
  --fbm-blue-soft: rgba(77, 141, 255, 0.11);
  --fbm-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --fbm-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 1px 2px rgba(0, 0, 0, 0.4), 0 4px 12px -4px rgba(0, 0, 0, 0.5);
  --fbm-topic-mix: white;
  --fbm-logo: #fff;
  --fbm-keep-bg: #fff;
  --fbm-keep-ink: #1c1c1f;
}

.fbm-board { display: grid; grid-template-columns: minmax(0, 1fr) 92px minmax(0, 1fr); grid-template-rows: auto auto; row-gap: 10px; }
.fbm-label { display: flex; align-items: center; gap: 6px; height: 18px; font-weight: 500; color: var(--fbm-muted); min-width: 0; }
.fbm-label--feedback { grid-column: 1; grid-row: 1; justify-content: space-between; }
.fbm-label--rules { grid-column: 3; grid-row: 1; }
.fbm-earlier { font-weight: 400; color: var(--fbm-faint); }
.fbm-agent { padding: 2px; }
.fbm-say { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fbm-say[data-learning] {
  color: transparent;
  background: linear-gradient(90deg, var(--fbm-muted) 0, var(--fbm-muted) 40%, var(--fbm-faint) 50%, var(--fbm-muted) 60%, var(--fbm-muted) 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: fbm-shine 1.1s linear infinite;
}
.fbm-badge { flex-shrink: 0; height: 18px; padding: 0 6px; border-radius: 5px; font-size: 11.5px; line-height: 18px; color: var(--fbm-blue); background: var(--fbm-blue-soft); }

.fbm-col { position: relative; grid-row: 2; transition: height 400ms cubic-bezier(0.22, 1, 0.36, 1); }
.fbm-col--feedback { grid-column: 1; }
.fbm-col--rules { grid-column: 3; }
/* Drawn in px from the top so it never sizes the row: the columns animate its height */
.fbm-lines { grid-column: 2; grid-row: 2; align-self: start; overflow: visible; }

.fbm-note, .fbm-rule {
  position: absolute;
  left: 0;
  right: 0;
  height: 60px;
  border-radius: 10px;
  transition: top 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease;
}
.fbm-note { display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 0 12px; background: var(--fbm-note); }
.fbm-who { display: flex; align-items: center; gap: 6px; min-width: 0; height: 16px; }
.fbm-person { color: var(--fbm-ink); padding: 0.5px; }
.fbm-author { font-weight: 500; color: var(--fbm-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex-shrink: 1; }
.fbm-where { display: inline-flex; align-items: center; gap: 4px; min-width: 0; color: var(--fbm-muted); }
.fbm-icon { display: grid; place-items: center; width: 12px; height: 12px; flex-shrink: 0; color: var(--fbm-logo); }
.fbm-at { margin-left: auto; padding-left: 6px; color: var(--fbm-faint); white-space: nowrap; }
.fbm-quote { font-size: 13px; line-height: 20px; color: var(--fbm-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fbm-quote::before { content: '“'; }
.fbm-quote::after { content: '”'; }
.fbm-note[data-state='learning'] .fbm-quote {
  color: transparent;
  background: linear-gradient(90deg, var(--fbm-ink) 0, var(--fbm-ink) 40%, var(--fbm-faint) 50%, var(--fbm-ink) 60%, var(--fbm-ink) 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: fbm-shine 1.6s linear infinite;
}
.fbm-note[data-state='gone'] .fbm-quote { color: var(--fbm-muted); text-decoration: line-through; }
.fbm-port, .fbm-inlet {
  position: absolute;
  top: 27px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--fbm-tone, var(--fbm-faint));
  box-shadow: 0 0 0 1.5px var(--fbm-bg);
  transition: background-color 300ms ease;
}
.fbm-port { right: -3px; }
.fbm-note[data-state='learning'] .fbm-port { background: var(--fbm-blue); }
.fbm-note[data-state='learning'] .fbm-port::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--fbm-blue);
  animation: fbm-ring 1.6s ease-out infinite;
}
.fbm-note[data-state='gone'] .fbm-port { background: var(--fbm-faint); }

.fbm-line { fill: none; stroke: color-mix(in srgb, var(--fbm-tone) 60%, var(--fbm-bg)); stroke-width: 1.5; stroke-linecap: round; transition: d 400ms cubic-bezier(0.22, 1, 0.36, 1); }
.fbm-spark { fill: none; stroke: var(--fbm-tone); stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: 0 calc(var(--fbm-len) + 20px); transition: d 400ms cubic-bezier(0.22, 1, 0.36, 1); filter: drop-shadow(0 0 3px var(--fbm-tone)); }
.fbm-line-enter-active .fbm-line { animation: fbm-draw 400ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.fbm-line-enter-active .fbm-spark { animation: fbm-spark 420ms cubic-bezier(0.45, 0, 0.55, 1) backwards; }
.fbm-line-leave-active { transition: opacity 400ms ease; }
.fbm-line-leave-active .fbm-line { animation: fbm-pull 400ms ease forwards; }
.fbm-line-leave-to { opacity: 0; }

.fbm-rule { display: flex; flex-direction: column; justify-content: center; gap: 4px; padding: 0 12px 0 14px; background: var(--fbm-card); box-shadow: var(--fbm-ring); }
.fbm-rule[data-state='new'] { box-shadow: var(--fbm-lift); }
.fbm-inlet { left: -3px; }
.fbm-glow { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; background: color-mix(in srgb, var(--fbm-tone) 16%, transparent); }
.fbm-glow[data-pulse] { animation: fbm-glow 900ms ease-out 350ms backwards; }
.fbm-inlet[data-pulse] { animation: fbm-dot 500ms cubic-bezier(0.34, 1.56, 0.64, 1) 350ms backwards; }
.fbm-text { display: flex; align-items: center; gap: 10px; height: 20px; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--fbm-ink); }
.fbm-text > .truncate { flex: 1; min-width: 0; }
.fbm-strength { display: flex; gap: 2px; height: 14px; flex-shrink: 0; }
.fbm-strength i { width: 3px; border-radius: 1.5px; background: var(--fbm-bar); position: relative; overflow: hidden; }
.fbm-strength i::after { content: ''; position: absolute; inset: 0; background: color-mix(in srgb, var(--fbm-tone) var(--fbm-mix), var(--fbm-bg)); transform: scaleY(0); transform-origin: bottom; transition: transform 400ms cubic-bezier(0.34, 1.56, 0.64, 1) 350ms; }
.fbm-strength i[data-on]::after { transform: scaleY(1); }
.fbm-meta { display: flex; align-items: center; gap: 6px; min-height: 18px; min-width: 0; color: var(--fbm-muted); line-height: 18px; white-space: nowrap; }
.fbm-topic { flex-shrink: 0; height: 18px; padding: 0 6px; border-radius: 5px; font-size: 11.5px; font-weight: 500; color: color-mix(in srgb, var(--fbm-tone) 80%, var(--fbm-topic-mix)); background: color-mix(in srgb, var(--fbm-tone) 14%, transparent); }
.fbm-new { padding: 0 6px; }
.fbm-count { overflow: hidden; text-overflow: ellipsis; animation: fbm-late 150ms ease 450ms backwards; }
.fbm-used { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; padding-left: 8px; }
.fbm-used svg { fill: none; stroke: var(--fbm-faint); stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; }
.fbm-actions { display: flex; gap: 6px; margin-left: auto; }
.fbm-btn { height: 22px; padding: 0 8px; border-radius: 6px; font-size: 12px; line-height: 22px; font-weight: 500; color: var(--fbm-ink); background: var(--fbm-bg); box-shadow: var(--fbm-ring); cursor: pointer; transition: transform 120ms ease, opacity 160ms ease; }
.fbm-btn--keep { color: var(--fbm-keep-ink); background: var(--fbm-keep-bg); box-shadow: none; }
.fbm-btn:hover { opacity: 0.85; }
.fbm-btn:active { transform: scale(0.96); }
.fbm-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }

.fbm-note-enter-active { transition: opacity 200ms ease, filter 300ms ease, transform 400ms cubic-bezier(0.22, 1, 0.36, 1); }
.fbm-note-enter-from { opacity: 0; filter: blur(4px); transform: translateY(4px); }
.fbm-note-leave-active, .fbm-rule-leave-active { transition: opacity 320ms ease; }
.fbm-note-leave-to, .fbm-rule-leave-to { opacity: 0; }
.fbm-rule-enter-active { transition: opacity 250ms ease 250ms, filter 250ms ease 250ms, transform 400ms cubic-bezier(0.22, 1, 0.36, 1) 250ms; }
.fbm-rule-enter-from { opacity: 0; filter: blur(4px); transform: scale(0.98); }
.fbm-pop-enter-active { transition: opacity 200ms ease, transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.fbm-pop-enter-from { opacity: 0; transform: scale(0.8); }
.fbm-pop-leave-active { transition: opacity 200ms ease, filter 200ms ease; }
.fbm-pop-leave-to { opacity: 0; filter: blur(3px); }
.fbm-swap-leave-active { transition: opacity 120ms ease, filter 120ms ease; }
.fbm-swap-enter-active { transition: opacity 220ms ease, filter 220ms ease; }
.fbm-swap-enter-from, .fbm-swap-leave-to { opacity: 0; filter: blur(4px); }

/* Narrow: the rules on top, the feedback below, no lines */
.fbm[data-narrow] .fbm-board { grid-template-columns: minmax(0, 1fr); }
.fbm[data-narrow] .fbm-label--rules { grid-column: 1; grid-row: 1; }
.fbm[data-narrow] .fbm-col--rules { grid-column: 1; grid-row: 2; }
.fbm[data-narrow] .fbm-label--feedback { grid-column: 1; grid-row: 3; margin-top: 8px; }
.fbm[data-narrow] .fbm-col--feedback { grid-column: 1; grid-row: 4; }
.fbm[data-narrow] :is(.fbm-port, .fbm-inlet) { display: none; }

@keyframes fbm-shine { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes fbm-ring { from { transform: scale(1); opacity: 0.8; } to { transform: scale(3.2); opacity: 0; } }
@keyframes fbm-draw { from { stroke-dasharray: var(--fbm-len) var(--fbm-len); stroke-dashoffset: var(--fbm-len); } to { stroke-dasharray: var(--fbm-len) var(--fbm-len); stroke-dashoffset: 0; } }
@keyframes fbm-pull { from { stroke-dasharray: var(--fbm-len) var(--fbm-len); stroke-dashoffset: 0; } to { stroke-dasharray: var(--fbm-len) var(--fbm-len); stroke-dashoffset: calc(var(--fbm-len) * -1); } }
@keyframes fbm-spark { from { stroke-dasharray: 4px calc(var(--fbm-len) + 20px); stroke-dashoffset: 4px; } to { stroke-dasharray: 4px calc(var(--fbm-len) + 20px); stroke-dashoffset: calc(var(--fbm-len) * -1); } }
@keyframes fbm-glow { 0% { opacity: 1; } 100% { opacity: 0; } }
@keyframes fbm-late { from { opacity: 0; } }
@keyframes fbm-dot { 0% { transform: scale(1); } 50% { transform: scale(1.8); } 100% { transform: scale(1); } }
@media (prefers-reduced-motion: reduce) {
  .fbm *, .fbm *::before, .fbm *::after { animation: none !important; transition: none !important; }
}
</style>
