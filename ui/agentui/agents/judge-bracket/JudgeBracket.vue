<script lang="ts">
export interface Contender {
  id: string
  /** What makes this attempt different, e.g. "Sonnet · warm" */
  name: string
  /** Iconify name, e.g. a stand-in for the model maker's logo */
  icon?: string
  /** CSS color of the icon */
  color?: string
  /** A quiet line like "118 words · 2.1s" */
  meta?: string
  /** What it produced; line breaks are kept */
  output?: string
}

export interface Verdict {
  /** Id of the preferred contender */
  winner: string
  reason?: string
  /** For the upper and the lower contender */
  scores?: [number, number]
}

const SLOT = 40
const PAIR_GAP = 4
const MATCH_GAP = 16
const COL_GAP = 28
const RADIUS = 6

export function roundName(round: number, rounds: number) {
  const left = rounds - round
  if (left === 1) return 'Final'
  if (left === 2) return 'Semifinal'
  if (left === 3) return 'Quarterfinal'
  return `Round of ${2 ** left}`
}

/** Top of every slot, per column: the first column in pairs, later ones centered on what feeds them */
function slotTops(n: number, rounds: number) {
  const cols: number[][] = []
  cols.push(Array.from({ length: n }, (_, i) => Math.floor(i / 2) * (2 * SLOT + PAIR_GAP + MATCH_GAP) + (i % 2) * (SLOT + PAIR_GAP)))
  for (let c = 1; c < rounds; c++) {
    const prev = cols[c - 1]!
    cols.push(Array.from({ length: prev.length / 2 }, (_, j) => (prev[2 * j]! + prev[2 * j + 1]!) / 2))
  }
  return cols
}

/** An arm from a slot's right edge at y0, round the corner, into the next slot at y1 */
function armPath(x: number, y0: number, y1: number) {
  const mid = x + COL_GAP / 2
  const d = Math.sign(y1 - y0) * RADIUS
  return `M${x} ${y0}H${mid - RADIUS}Q${mid} ${y0} ${mid} ${y0 + d}V${y1 - d}Q${mid} ${y1} ${mid + RADIUS} ${y1}H${x + COL_GAP}`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface JudgeBracketProps {
  /** Every attempt, in seed order – 2, 4, 8 or 16; neighbours meet in the first round */
  contenders: Contender[]
  /** What the judge decided, by match "round:match" from 0 */
  verdicts?: Record<string, Verdict>
  /** The match the judge works on right now, same key */
  judging?: string
  /** Who judges, e.g. "Claude Opus" */
  judge?: string
  /** What the attempts are for – shown muted next to the title */
  task?: string
  /** Use the winner – without it, the final has no button */
  onPick?: (winner: Contender) => void
  title?: string
}

const props = withDefaults(defineProps<JudgeBracketProps>(), {
  verdicts: () => ({}),
  judge: 'The judge',
  title: 'Judge',
})
defineSlots<{
  /** Replaces a contender's icon */
  icon?: (props: { contender: Contender }) => unknown
}>()

const uid = useId()
const n = computed(() => props.contenders.length)
const rounds = computed(() => Math.max(1, Math.round(Math.log2(Math.max(2, n.value)))))
const tops = computed(() => slotTops(n.value, rounds.value))
const height = computed(() => (tops.value[0]?.at(-1) ?? 0) + SLOT)
const byId = computed(() => new Map(props.contenders.map(c => [c.id, c])))

const key = (r: number, m: number) => `${r}:${m}`
const verdict = (r: number, m: number) => props.verdicts[key(r, m)]

/** Who sits in slot i of column c – known once the match feeding it is decided */
function occupant(c: number, i: number): Contender | undefined {
  if (c === 0) return props.contenders[i]
  const v = verdict(c - 1, i)
  return v ? byId.value.get(v.winner) : undefined
}

interface Slot {
  c: number
  i: number
  top: number
  who?: Contender
  score?: number
  state: 'empty' | 'idle' | 'win' | 'lose'
  champion: boolean
}
interface Match { r: number, m: number, key: string, top: number, height: number, slots: [Slot, Slot], label: string }

const champion = computed(() => {
  const v = verdict(rounds.value - 1, 0)
  return v ? byId.value.get(v.winner) : undefined
})

const matches = computed<Match[][]>(() => tops.value.map((col, c) => {
  const out: Match[] = []
  for (let m = 0; m < col.length / 2; m++) {
    const v = verdict(c, m)
    const slots = [0, 1].map((s) => {
      const i = 2 * m + s
      const who = occupant(c, i)
      return {
        c,
        i,
        top: col[i]!,
        who,
        score: v?.scores?.[s],
        state: !who ? 'empty' : !v ? 'idle' : v.winner === who.id ? 'win' : 'lose',
        champion: c === rounds.value - 1 && !!v && v.winner === who?.id,
      } satisfies Slot
    }) as [Slot, Slot]
    const name = roundName(c, rounds.value)
    out.push({
      r: c,
      m,
      key: key(c, m),
      top: slots[0].top,
      height: slots[1].top + SLOT - slots[0].top,
      slots,
      label: name === 'Final' ? name : `${name} ${m + 1}`,
    })
  }
  return out
}))
const allMatches = computed(() => matches.value.flat())
const totalMatches = computed(() => n.value - 1)
const decided = computed(() => allMatches.value.filter(x => props.verdicts[x.key]).length)

// Which match the answers show: a pinned one, else what the judge works on
const pinned = ref<string | null>(null)
const following = computed(() => {
  if (props.judging && allMatches.value.some(x => x.key === props.judging)) return props.judging
  if (champion.value) return key(rounds.value - 1, 0)
  const next = allMatches.value.find(x => !props.verdicts[x.key] && x.slots.every(s => s.who))
  return next?.key ?? allMatches.value[0]?.key ?? '0:0'
})
const shownKey = computed(() => pinned.value ?? following.value)
const shown = computed(() => allMatches.value.find(x => x.key === shownKey.value))
const shownVerdict = computed(() => (shown.value ? props.verdicts[shown.value.key] : undefined))
const shownStatus = computed(() => {
  if (!shown.value) return ''
  if (shownVerdict.value) return `Judged by ${props.judge}`
  if (props.judging === shown.value.key) return `${props.judge} is comparing…`
  if (shown.value.slots.some(s => !s.who)) return 'Waiting for the earlier rounds'
  return 'Not judged yet'
})
const isFinalShown = computed(() => shown.value?.r === rounds.value - 1)

// Bar on the right: what the judge works on, or who won
const judgingMatch = computed(() => allMatches.value.find(x => x.key === props.judging))
const barText = computed(() => {
  if (champion.value) return `${champion.value.name} wins`
  const cur = judgingMatch.value ?? allMatches.value.find(x => !props.verdicts[x.key])
  return cur ? `${roundName(cur.r, rounds.value)} · ${decided.value}/${totalMatches.value}` : ''
})
const liveRound = computed(() => (champion.value ? -1 : (judgingMatch.value ?? allMatches.value.find(x => !props.verdicts[x.key]))?.r ?? -1))

function matchLabel(mt: Match) {
  const [a, b] = mt.slots
  const names = `${a.who?.name ?? 'to be decided'} against ${b.who?.name ?? 'to be decided'}`
  const v = props.verdicts[mt.key]
  const status = v ? `, ${byId.value.get(v.winner)?.name} won` : props.judging === mt.key ? ', being judged' : ''
  return `${mt.label}: ${names}${status}`
}

// Keyboard between matches
const buttons = ref<Record<string, HTMLButtonElement>>({})
function setButton(k: string, el: unknown) {
  if (el) buttons.value[k] = el as HTMLButtonElement
}
function focusMatch(r: number, m: number) {
  if (!matches.value[r]?.[m]) return
  buttons.value[key(r, m)]?.focus()
}
function onMatchKey(e: KeyboardEvent, mt: Match) {
  if (e.key === 'ArrowRight') focusMatch(mt.r + 1, Math.floor(mt.m / 2))
  else if (e.key === 'ArrowLeft') focusMatch(mt.r - 1, mt.m * 2)
  else if (e.key === 'ArrowDown') focusMatch(mt.r, mt.m + 1)
  else if (e.key === 'ArrowUp') focusMatch(mt.r, mt.m - 1)
  else if (e.key === 'Escape') pinned.value = null
  else return
  e.preventDefault()
}
function toggle(mt: Match) {
  pinned.value = pinned.value === mt.key ? null : mt.key
}
function onRootKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && pinned.value) pinned.value = null
}

// Column geometry follows the bracket's width; the panel eases to its new height
const bracket = ref<HTMLElement>()
const width = ref(680)
const bodyInner = ref<HTMLElement>()
const bodyH = ref<number | null>(null)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    if (bracket.value) width.value = bracket.value.offsetWidth
    if (bodyInner.value) bodyH.value = bodyInner.value.offsetHeight
  })
  if (bracket.value) ro.observe(bracket.value)
  if (bodyInner.value) ro.observe(bodyInner.value)
})
onBeforeUnmount(() => ro?.disconnect())

const colW = computed(() => (width.value - (rounds.value - 1) * COL_GAP) / rounds.value)
const colX = (c: number) => c * (colW.value + COL_GAP)

const lines = computed(() => matches.value.slice(0, -1).flatMap(col => col.flatMap((mt) => {
  const x = colX(mt.r) + colW.value
  const to = tops.value[mt.r + 1]![mt.m]! + SLOT / 2
  return mt.slots.map(s => ({
    key: `${s.c}:${s.i}`,
    d: armPath(x, s.top + SLOT / 2, to),
    state: s.state === 'win' ? 'won' : s.state === 'lose' ? 'lost' : 'open',
    path: !!champion.value && s.who?.id === champion.value.id,
    step: s.c,
  }))
})))

// Each new result slides in once; a reset (fewer verdicts) shows the bracket as it is
const fresh = ref(new Set<string>())
watch(() => ({ ...props.verdicts }), (now, before) => {
  fresh.value = new Set(Object.keys(now).filter(k => !before?.[k]))
}, { deep: true })
const isFresh = (s: Slot) => s.c > 0 && fresh.value.has(key(s.c - 1, s.i))

watch(() => props.contenders, () => (pinned.value = null))
</script>

<template>
  <section class="jbc @container w-full min-w-0" :aria-labelledby="`${uid}-t`" @keydown="onRootKey">
    <!-- Bar -->
    <header class="jbc-head">
      <svg class="jbc-mark" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2 3.5h3.5v9H2m3.5-4.5H9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" />
        <rect x="9.5" y="5.6" width="5" height="4.8" rx="1.4" fill="currentColor" />
      </svg>
      <h3 :id="`${uid}-t`" class="jbc-title">{{ title }}</h3>
      <span v-if="task" class="jbc-task">{{ task }}</span>
      <span class="jbc-live" :data-on="(judgingMatch && !champion) || undefined" aria-hidden="true">
        <svg class="jbc-spin" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-opacity="0.25" stroke-width="3" />
          <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" stroke-linecap="round" stroke-width="3" />
        </svg>Judging
      </span>
      <span class="jbc-sum" aria-live="polite">{{ barText }}</span>
    </header>

    <!-- Bracket -->
    <div ref="bracket" class="jbc-bracket" :style="{ height: `${height}px` }" :data-pinned="pinned ? '' : undefined">
      <div class="jbc-rounds" aria-hidden="true">
        <span v-for="c in rounds" :key="c" class="jbc-round" :data-on="liveRound === c - 1 || undefined" :style="{ left: `${colX(c - 1)}px`, width: `${colW}px` }">{{ roundName(c - 1, rounds) }}</span>
      </div>

      <svg class="jbc-lines" :width="width" :height="height" aria-hidden="true">
        <path v-for="l in lines" :key="l.key" class="jbc-line" :d="l.d" :data-state="l.state" />
        <path v-for="l in lines.filter(x => x.path)" :key="`p${l.key}`" class="jbc-line jbc-line--path" :d="l.d" pathLength="1" :style="{ '--jbc-step': l.step }" />
      </svg>

      <button
        v-for="mt in allMatches"
        :key="mt.key"
        :ref="el => setButton(mt.key, el)"
        type="button"
        class="jbc-match"
        :style="{ left: `${colX(mt.r)}px`, width: `${colW}px`, top: `${mt.top}px`, height: `${mt.height}px` }"
        :aria-label="matchLabel(mt)"
        :aria-pressed="pinned === mt.key"
        :aria-controls="`${uid}-panel`"
        :data-open="shownKey === mt.key || undefined"
        @click="toggle(mt)"
        @keydown="onMatchKey($event, mt)"
      >
        <span
          v-for="(s, k) in mt.slots"
          :key="k"
          class="jbc-slot"
          :style="{ top: `${s.top - mt.top}px` }"
          :data-state="s.state"
          :data-live="(judging === mt.key && !!s.who) || undefined"
          :data-champ="s.champion || undefined"
        >
          <span v-if="s.who" :key="s.who.id" class="jbc-slot-in" :data-fresh="isFresh(s) || undefined">
            <span class="jbc-tile" :style="{ color: s.who.color }">
              <slot name="icon" :contender="s.who"><UIcon :name="s.who.icon ?? 'i-lucide-bot'" class="jbc-logo" /></slot>
            </span>
            <span class="jbc-name">{{ s.who.name }}</span>
            <span v-if="s.champion" class="jbc-cup" aria-label="Winner">
              <!-- Lucide trophy with a filled cup -->
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M10 14.66V17a1 1 0 0 1-1 1a2 2 0 0 0-2 2v2m7-7.34V17a1 1 0 0 0 1 1a2 2 0 0 1 2 2v2m.916-12H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16" />
                <path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" fill="currentColor" />
                <path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" />
              </svg>
            </span>
            <span v-if="s.score !== undefined" class="jbc-score">{{ s.score.toFixed(1) }}</span>
          </span>
        </span>
      </button>
    </div>

    <!-- The match below -->
    <section :id="`${uid}-panel`" class="jbc-panel" aria-label="Match" aria-live="polite" :style="bodyH !== null ? { height: `${bodyH}px` } : undefined">
      <div ref="bodyInner">
        <div v-if="shown" :key="shown.key" class="jbc-panel-in">
          <div class="jbc-panel-head">
            <span class="jbc-panel-name">{{ shown.label }}</span>
            <span class="jbc-panel-meta">{{ shownStatus }}</span>
          </div>
          <div class="jbc-versus">
            <div v-for="(s, k) in shown.slots" :key="k" class="jbc-answer" :data-state="s.state">
              <template v-if="s.who">
                <div class="jbc-answer-head">
                  <span class="jbc-tile" :style="{ color: s.who.color }">
                    <slot name="icon" :contender="s.who"><UIcon :name="s.who.icon ?? 'i-lucide-bot'" class="jbc-logo" /></slot>
                  </span>
                  <span class="jbc-answer-name">{{ s.who.name }}</span>
                  <span v-if="s.state === 'win'" class="jbc-badge">Winner</span>
                  <span v-if="s.score !== undefined" class="jbc-score">{{ s.score.toFixed(1) }}</span>
                </div>
                <span v-if="s.who.meta" class="jbc-answer-meta">{{ s.who.meta }}</span>
                <p v-if="s.who.output" class="jbc-output" tabindex="0" :aria-label="`Answer of ${s.who.name}`">{{ s.who.output }}</p>
              </template>
              <p v-else class="jbc-tbd">To be decided</p>
            </div>
          </div>
          <p v-if="shownVerdict?.reason" class="jbc-reason">{{ shownVerdict.reason }}</p>
          <div v-if="isFinalShown && champion && onPick" class="jbc-actions">
            <button type="button" class="jbc-use" @click="onPick(champion)">Use {{ champion.name }}</button>
          </div>
        </div>
      </div>
    </section>
  </section>
</template>

<style>
.jbc {
  --jbc-hi: #000;
  --jbc-name-c: rgb(0 0 0 / 0.88);
  --jbc-text: rgb(0 0 0 / 0.61);
  --jbc-dim: rgb(0 0 0 / 0.45);
  --jbc-faint: rgb(0 0 0 / 0.27);
  --jbc-card: #fff;
  --jbc-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --jbc-ring-lost: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 1px -1px transparent, 0 1px 2px 0 transparent;
  --jbc-ring-open: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 2px 6px -2px rgb(0 0 0 / 0.12), 0 0 0 0 transparent;
  --jbc-empty-bg: rgb(0 0 0 / 0.01);
  --jbc-empty-line: rgb(0 0 0 / 0.12);
  --jbc-line: #e2e2e5;
  --jbc-line-won: #b4b4ba;
  --jbc-path: #83c7fe;
  --jbc-accent: rgb(0 109 203 / 0.95);
  --jbc-accent-bg: rgb(0 143 245 / 0.098);
  --jbc-answer-bg: rgb(0 0 0 / 0.024);
  --jbc-answer-line: rgb(0 0 0 / 0.06);
  --jbc-btn-bg: rgb(0 0 0 / 0.88);
  --jbc-btn-fg: #fcfcfc;
  --jbc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  font-size: 13px;
  line-height: 20px;
  color: var(--jbc-text);
}
.dark .jbc,
[data-theme='dark'] .jbc {
  --jbc-hi: #fff;
  --jbc-name-c: rgb(255 255 255 / 0.9);
  --jbc-text: rgb(255 255 255 / 0.62);
  --jbc-dim: rgb(255 255 255 / 0.45);
  --jbc-faint: rgb(255 255 255 / 0.28);
  --jbc-card: #1c1c1f;
  --jbc-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
  --jbc-ring-lost: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 1px 2px 0 transparent;
  --jbc-ring-open: 0 0 0 0.5px rgb(255 255 255 / 0.16), 0 2px 6px -2px rgb(0 0 0 / 0.5);
  --jbc-empty-bg: rgb(255 255 255 / 0.016);
  --jbc-empty-line: rgb(255 255 255 / 0.14);
  --jbc-line: #333338;
  --jbc-line-won: #5a5a61;
  --jbc-path: #4fb0fe;
  --jbc-accent: #70b8ff;
  --jbc-accent-bg: rgb(0 119 255 / 0.227);
  --jbc-answer-bg: rgb(255 255 255 / 0.035);
  --jbc-answer-line: rgb(255 255 255 / 0.08);
  --jbc-btn-bg: rgb(255 255 255 / 0.92);
  --jbc-btn-fg: #141416;
  -webkit-font-smoothing: antialiased;
}

.jbc-head { display: flex; align-items: center; gap: 8px; padding: 0 2px 12px; }
.jbc-mark { width: 16px; height: 16px; flex-shrink: 0; color: var(--jbc-dim); }
.jbc-title { margin: 0; flex-shrink: 0; font-size: 13px; font-weight: 500; color: var(--jbc-hi); white-space: nowrap; }
.jbc-task { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--jbc-dim); }
.jbc-live {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 18px;
  margin-inline-start: auto;
  padding: 0 6px 0 4px;
  border-radius: 4px;
  background: var(--jbc-accent-bg);
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--jbc-accent);
  opacity: 0;
  transition: opacity 0.2s ease;
}
.jbc-live[data-on] { opacity: 1; }
.jbc-spin { width: 10px; height: 10px; animation: jbc-spin 0.9s linear infinite; }
@keyframes jbc-spin { to { transform: rotate(360deg); } }
.jbc-sum { flex-shrink: 0; min-width: 120px; text-align: end; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--jbc-dim); }

.jbc-bracket { position: relative; margin-top: 22px; }
.jbc-round {
  position: absolute;
  top: -22px;
  overflow: hidden;
  font-size: 10px;
  line-height: 14px;
  font-weight: 500;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--jbc-faint);
  transition: color 0.3s ease;
}
.jbc-round[data-on] { color: var(--jbc-dim); }
.jbc-lines { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
.jbc-line { fill: none; stroke: var(--jbc-line); stroke-width: 1.5; transition: stroke 0.3s ease; }
.jbc-line[data-state='won'] { stroke: var(--jbc-line-won); }
.jbc-line[data-state='lost'] { stroke-dasharray: 2 4; }
.jbc-line--path {
  stroke: var(--jbc-path);
  stroke-dasharray: 1;
  animation: jbc-draw 0.42s var(--jbc-ease) calc(var(--jbc-step, 0) * 0.32s) both;
}
@keyframes jbc-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }

.jbc-match { position: absolute; padding: 0; border-radius: 11px; text-align: start; cursor: pointer; outline: none; transition: opacity 0.2s ease; }
.jbc-match:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.jbc-bracket[data-pinned] .jbc-match:not([data-open]) { opacity: 0.45; }
.jbc-slot {
  position: absolute;
  inset-inline: 0;
  display: flex;
  align-items: center;
  height: 40px;
  border-radius: 10px;
  background: var(--jbc-card);
  box-shadow: var(--jbc-ring);
  transition: box-shadow 0.3s ease, background-color 0.3s ease;
}
.jbc-match[data-open] .jbc-slot:not([data-state='empty']) { box-shadow: var(--jbc-ring-open); }
.jbc-slot[data-state='lose'] { background-color: transparent; }
.jbc-match:not([data-open]) .jbc-slot[data-state='lose'] { box-shadow: var(--jbc-ring-lost); }
.jbc-slot[data-state='empty'] { background: var(--jbc-empty-bg); box-shadow: none; border: 1px dashed var(--jbc-empty-line); }
.jbc-slot[data-champ] { transition-delay: 0s, 0.64s; }
.jbc-slot-in { display: flex; flex: 1; align-items: center; gap: 7px; min-width: 0; padding: 0 9px 0 10px; }
.jbc-slot-in[data-fresh] { animation: jbc-arrive 0.42s var(--jbc-ease) backwards; }
@keyframes jbc-arrive { from { opacity: 0; transform: translateX(-28px); filter: blur(2px); } }
.jbc-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--jbc-card);
  box-shadow: var(--jbc-ring);
  color: var(--jbc-hi);
  transition: filter 0.3s ease, opacity 0.3s ease;
}
.jbc-logo { width: 11px; height: 11px; }
.jbc-name { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; line-height: 18px; font-weight: 500; color: var(--jbc-name-c); transition: color 0.3s ease; }
.jbc-score { flex-shrink: 0; font-size: 11.5px; line-height: 16px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--jbc-name-c); }
.jbc-slot[data-state='lose'] :is(.jbc-name, .jbc-score) { color: var(--jbc-dim); }
.jbc-slot[data-state='lose'] .jbc-score { font-weight: 400; }
.jbc-slot[data-state='lose'] .jbc-tile { opacity: 0.6; filter: grayscale(1); }
/* Both names shine while the judge compares them */
.jbc-slot[data-live] .jbc-name {
  background: linear-gradient(90deg, var(--jbc-name-c) 0, var(--jbc-name-c) 40%, var(--jbc-shine) 50%, var(--jbc-name-c) 60%, var(--jbc-name-c) 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: jbc-shine 0.9s linear infinite;
  --jbc-shine: rgb(0 0 0 / 0.22);
}
.dark .jbc-slot[data-live] .jbc-name { --jbc-shine: rgb(255 255 255 / 0.35); }
@keyframes jbc-shine { from { background-position: 100% 0; } to { background-position: 0 0; } }
.jbc-cup {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--jbc-accent-bg);
  color: var(--jbc-accent);
  animation: jbc-pop 0.3s var(--jbc-ease) 0.76s backwards;
}
.jbc-cup svg { width: 12px; height: 12px; }
@keyframes jbc-pop { from { opacity: 0; transform: scale(0.5); } }

.jbc-panel {
  margin-top: 18px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--jbc-card);
  box-shadow: var(--jbc-ring);
  transition: height 0.28s var(--jbc-ease);
}
.jbc-panel-in { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; animation: jbc-fade 0.22s ease; }
@keyframes jbc-fade { from { opacity: 0; } }
.jbc-panel-head { display: flex; align-items: center; gap: 8px; }
.jbc-panel-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; color: var(--jbc-hi); }
.jbc-panel-meta { flex-shrink: 0; margin-inline-start: auto; overflow: hidden; font-size: 12px; line-height: 16px; white-space: nowrap; color: var(--jbc-dim); }
.jbc-versus { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.jbc-answer {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
  padding: 9px 10px 10px;
  border-radius: 9px;
  background: var(--jbc-answer-bg);
  box-shadow: inset 0 0 0 0.5px var(--jbc-answer-line);
  transition: opacity 0.3s ease;
}
.jbc-answer[data-state='lose'] { opacity: 0.6; }
.jbc-answer[data-state='lose'] .jbc-score { font-weight: 400; color: var(--jbc-dim); }
.jbc-answer-head { display: flex; align-items: center; gap: 7px; }
.jbc-answer-name { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; line-height: 18px; font-weight: 500; color: var(--jbc-name-c); }
.jbc-badge {
  flex-shrink: 0;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--jbc-accent-bg);
  font-size: 10.5px;
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--jbc-accent);
  animation: jbc-pop 0.26s var(--jbc-ease) backwards;
}
.jbc-answer-meta { font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--jbc-faint); }
.jbc-output { max-height: 72px; margin: 0; overflow: auto; border-radius: 4px; font-size: 12px; line-height: 18px; white-space: pre-line; overflow-wrap: anywhere; outline: none; }
.jbc-output:focus-visible { outline: 2px solid var(--ui-primary); }
.jbc-tbd { display: flex; flex: 1; align-items: center; justify-content: center; min-height: 48px; margin: 0; font-size: 12.5px; color: var(--jbc-faint); }
.jbc-reason { margin: 0; font-size: 12.5px; line-height: 18px; }
.jbc-actions { display: flex; justify-content: flex-end; }
.jbc-use {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  background: var(--jbc-btn-bg);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--jbc-btn-fg);
  cursor: pointer;
  transition: opacity 0.16s ease;
}
.jbc-use:hover { opacity: 0.88; }
.jbc-use:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

/* Too narrow for the rounds side by side: a list per round */
@container (max-width: 559px) {
  .jbc-rounds, .jbc-lines { display: none; }
  .jbc-bracket { height: auto !important; display: grid; gap: 0.375rem; margin-top: 0; }
  .jbc-match { position: relative; inset: auto !important; width: auto !important; height: 40px !important; display: grid; grid-template-columns: 1fr 1fr; gap: 0.375rem; }
  .jbc-match .jbc-slot { position: relative; top: auto !important; }
  .jbc-versus { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .jbc *, .jbc *::before { transition: none !important; animation: none !important; }
}
</style>
