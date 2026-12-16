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
const COL_GAP = 29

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
  judging: boolean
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
    const k = key(c, m)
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
        judging: props.judging === k && !!who,
        champion: c === rounds.value - 1 && !!v && v.winner === who?.id,
      } satisfies Slot
    }) as [Slot, Slot]
    const name = roundName(c, rounds.value)
    out.push({
      r: c,
      m,
      key: k,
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

// The champion's way back through the bracket, as "column:slot"
const path = computed(() => {
  const set = new Set<string>()
  const id = champion.value?.id
  if (!id) return set
  for (const col of matches.value) {
    for (const mt of col) for (const s of mt.slots) if (s.who?.id === id) set.add(`${s.c}:${s.i}`)
  }
  return set
})
const onPath = (s: Slot) => path.value.has(`${s.c}:${s.i}`)

function armState(s: Slot) {
  if (onPath(s)) return 'path'
  return s.state === 'win' ? 'win' : s.state === 'lose' ? 'lose' : 'idle'
}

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
  const col = matches.value[r]
  if (!col?.[m]) return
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

// The answers ease to their new height
const bodyInner = ref<HTMLElement>()
const bodyH = ref<number | null>(null)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!bodyInner.value) return
  ro = new ResizeObserver(() => { bodyH.value = bodyInner.value?.offsetHeight ?? null })
  ro.observe(bodyInner.value)
})
onBeforeUnmount(() => ro?.disconnect())

// Each new result slides in once; a reset (fewer verdicts) shows the bracket as it is
const fresh = ref(new Set<string>())
watch(() => ({ ...props.verdicts }), (now, before) => {
  const added = Object.keys(now).filter(k => !before?.[k])
  fresh.value = new Set(added)
}, { deep: true })
const isFresh = (s: Slot) => s.c > 0 && fresh.value.has(key(s.c - 1, s.i))

const colStyle = (c: number) => ({
  left: `calc(${c} * (100% + ${COL_GAP}px) / ${rounds.value})`,
  width: `calc((100% - ${(rounds.value - 1) * COL_GAP}px) / ${rounds.value})`,
})
const gapLeft = (c: number) => `calc(${c} * (100% + ${COL_GAP}px) / ${rounds.value} + (100% - ${(rounds.value - 1) * COL_GAP}px) / ${rounds.value})`

watch(() => props.contenders, () => (pinned.value = null))
</script>

<template>
  <section class="jbc @container w-full min-w-0 text-default" :style="{ '--jbc-rounds': rounds }" :aria-labelledby="`${uid}-t`" @keydown="onRootKey">
    <!-- Bar -->
    <header class="flex h-9 items-center gap-2 ps-0.5 text-[13px] leading-5">
      <UIcon name="i-lucide-git-merge" class="size-4 shrink-0 rotate-90 text-dimmed" aria-hidden="true" />
      <h3 :id="`${uid}-t`" class="m-0 shrink-0 text-[13px] font-medium text-highlighted">
        {{ title }}
      </h3>
      <span v-if="task" class="min-w-0 truncate text-muted">{{ task }}</span>
      <span class="ms-auto flex shrink-0 items-center gap-3" aria-live="polite">
        <span v-if="judgingMatch && !champion" class="jbc-chip">
          <UIcon name="i-lucide-loader-circle" class="size-3 animate-spin" aria-hidden="true" />Judging
        </span>
        <span class="text-xs text-muted tabular-nums">{{ barText }}</span>
      </span>
    </header>

    <!-- Bracket -->
    <div class="jbc-bracket">
      <div class="jbc-labels relative mt-1 h-6" aria-hidden="true">
        <span v-for="c in rounds" :key="c" class="jbc-label absolute top-0" :style="colStyle(c - 1)">{{ roundName(c - 1, rounds) }}</span>
      </div>

      <div class="jbc-grid relative" :style="{ height: `${height}px` }" :data-pinned="pinned ? '' : undefined">
        <!-- Lines between the rounds -->
        <template v-for="col in matches.slice(0, -1)" :key="`l${col[0]?.r}`">
          <div
            v-for="mt in col"
            :key="`l${mt.key}`"
            class="jbc-link pointer-events-none absolute"
            :style="{ left: gapLeft(mt.r), top: `${mt.top + SLOT / 2}px`, height: `${mt.height - SLOT}px` }"
            :data-round="mt.r"
            aria-hidden="true"
          >
            <span class="jbc-arm jbc-arm--top" :data-state="armState(mt.slots[0])" />
            <span class="jbc-arm jbc-arm--bottom" :data-state="armState(mt.slots[1])" />
            <span class="jbc-arm jbc-arm--out" :data-state="mt.slots.some(s => onPath(s)) ? 'path' : verdicts[mt.key] ? 'win' : 'idle'" />
          </div>
        </template>

        <!-- Matches -->
        <div v-for="(col, c) in matches" :key="c" class="absolute inset-y-0" :style="colStyle(c)">
          <button
            v-for="mt in col"
            :key="mt.key"
            :ref="el => setButton(mt.key, el)"
            type="button"
            class="jbc-match absolute inset-x-0"
            :style="{ top: `${mt.top}px`, height: `${mt.height}px` }"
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
              :class="k === 0 ? 'top-0' : 'bottom-0'"
              :data-state="s.state"
              :data-judging="s.judging || undefined"
            >
              <span v-if="s.who" :key="s.who.id" class="jbc-slot-in" :data-fresh="isFresh(s) || undefined">
                <span class="jbc-icon" :style="{ color: s.who.color }">
                  <slot name="icon" :contender="s.who"><UIcon :name="s.who.icon ?? 'i-lucide-bot'" class="size-3" /></slot>
                </span>
                <span class="jbc-name min-w-0 flex-1 truncate">{{ s.who.name }}</span>
                <span v-if="s.champion" class="jbc-cup" aria-label="Winner"><UIcon name="i-lucide-trophy" class="size-3" /></span>
                <span v-if="s.score !== undefined" class="jbc-score">{{ s.score.toFixed(1) }}</span>
                <UIcon v-else-if="s.state === 'win'" name="i-lucide-check" class="size-3.5 shrink-0 text-muted" />
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>

    <!-- The match below -->
    <div :id="`${uid}-panel`" class="jbc-panel mt-4" aria-live="polite">
      <div class="jbc-panel-size" :style="bodyH !== null ? { height: `${bodyH}px` } : undefined">
        <div ref="bodyInner" class="p-3.5 pt-3">
          <template v-if="shown">
            <div class="flex h-6 items-center gap-3">
              <span class="min-w-0 flex-1 truncate text-[13px] leading-5 font-medium text-highlighted">{{ shown.label }}</span>
              <span class="shrink-0 truncate text-xs text-dimmed">{{ shownStatus }}</span>
            </div>
            <div class="jbc-answers mt-2.5 grid gap-2">
              <div v-for="(s, k) in shown.slots" :key="k" class="jbc-answer" :data-state="s.state">
                <template v-if="s.who">
                  <div class="flex h-5 items-center gap-2">
                    <span class="jbc-icon" :style="{ color: s.who.color }">
                      <slot name="icon" :contender="s.who"><UIcon :name="s.who.icon ?? 'i-lucide-bot'" class="size-3" /></slot>
                    </span>
                    <span class="jbc-answer-name min-w-0 flex-1 truncate text-[12.5px] leading-[18px] font-medium">{{ s.who.name }}</span>
                    <span v-if="s.state === 'win'" class="jbc-badge">Winner</span>
                    <span v-if="s.score !== undefined" class="jbc-answer-score text-[11.5px] leading-4 tabular-nums">{{ s.score.toFixed(1) }}</span>
                  </div>
                  <p v-if="s.who.meta" class="m-0 mt-1 truncate text-[11px] leading-4 text-dimmed">
                    {{ s.who.meta }}
                  </p>
                  <p v-if="s.who.output" class="jbc-output m-0 mt-1.5 text-xs leading-[18px]">
                    {{ s.who.output }}
                  </p>
                </template>
                <p v-else class="m-0 flex h-full min-h-12 items-center justify-center text-[12.5px] text-dimmed">
                  To be decided
                </p>
              </div>
            </div>
            <p v-if="shownVerdict?.reason" class="m-0 mt-2.5 text-[12.5px] leading-[18px] text-default">
              {{ shownVerdict.reason }}
            </p>
            <div v-if="isFinalShown && champion && onPick" class="mt-2.5 flex justify-end">
              <button type="button" class="jbc-use" @click="onPick(champion)">
                Use {{ champion.name }}
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.jbc {
  --ui-jbc-path: #83c7fe;
  --ui-jbc-dim: 0.55;
  --ui-jbc-slot: #fff;
  --ui-jbc-slot-line: #eaeaea;
  --ui-jbc-flat-line: #e1e1e1;
  --ui-jbc-empty-line: #dedede;
  --ui-jbc-line: #d7d7da;
  --ui-jbc-line-win: #a3a3a6;
  --ui-jbc-card: #f9f9f9;
  --ui-jbc-card-line: #eaeaea;
  --ui-jbc-accent: #1f7ae0;
  --ui-jbc-accent-bg: #e8f3ff;
  --ui-jbc-text: #1f1f1f;
  --ui-jbc-flat-text: #8a8a8a;
  --ui-text-toned: #3f3f3f;
  --jbc-ease: cubic-bezier(0.22, 1, 0.36, 1);
}
.dark .jbc,
[data-theme='dark'] .jbc {
  --ui-jbc-path: #4d9be0;
  --ui-jbc-slot: #1c1c1f;
  --ui-jbc-slot-line: #353536;
  --ui-jbc-flat-line: #3a3a3c;
  --ui-jbc-empty-line: #3a3a3d;
  --ui-jbc-line: #3c3c40;
  --ui-jbc-line-win: #6e6e72;
  --ui-jbc-card: #232326;
  --ui-jbc-card-line: #2e2e31;
  --ui-jbc-accent: #5aaeff;
  --ui-jbc-accent-bg: #1d3550;
  --ui-jbc-text: #e9e9e9;
  --ui-jbc-flat-text: #848485;
  --ui-text-toned: #c9c9cb;
  --ui-text-highlighted: #e9e9e9;
  --ui-text-muted: #9f9fa0;
  --ui-text-dimmed: #77777a;
  -webkit-font-smoothing: antialiased;
}
.jbc-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  height: 1.375rem;
  padding: 0 0.4375rem;
  border-radius: 0.3125rem;
  background: var(--ui-jbc-accent-bg);
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-jbc-accent);
}
.jbc-label { font-size: 10px; line-height: 14px; font-weight: 500; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ui-text-dimmed); }

.jbc-match { border-radius: 10px; cursor: pointer; outline: none; }
.jbc-match:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.jbc-grid[data-pinned] .jbc-match:not([data-open]) .jbc-slot { opacity: var(--ui-jbc-dim); }
.jbc-slot {
  position: absolute;
  inset-inline: 0;
  display: flex;
  height: 40px;
  border-radius: 10px;
  background: var(--ui-jbc-slot);
  box-shadow: 0 0 0 1px var(--ui-jbc-slot-line), 0 1px 3px rgb(0 0 0 / 0.06);
  transition: background-color 260ms ease, box-shadow 260ms ease, opacity 200ms ease;
}
.dark .jbc-slot { box-shadow: 0 0 0 1px var(--ui-jbc-slot-line), 0 1px 3px rgb(0 0 0 / 0.3); }
.jbc-slot[data-state='empty'] { background: transparent; box-shadow: none; border: 1px dashed var(--ui-jbc-empty-line); }
.jbc-slot[data-state='lose'] { background: transparent; box-shadow: inset 0 0 0 1px var(--ui-jbc-flat-line); }
.jbc-match:hover .jbc-slot:not([data-state='empty']) { box-shadow: 0 0 0 1px var(--ui-border-accented), 0 1px 3px rgb(0 0 0 / 0.06); }
.jbc-slot-in { display: flex; flex: 1; align-items: center; gap: 0.625rem; min-width: 0; padding: 0 0.75rem 0 0.625rem; text-align: start; }
.jbc-slot-in[data-fresh] { animation: jbc-slide 420ms var(--jbc-ease) both; }
@keyframes jbc-slide { from { opacity: 0; transform: translateX(-14px); } }
.jbc-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  background: var(--ui-jbc-slot);
  box-shadow: inset 0 0 0 1px var(--ui-jbc-slot-line);
  color: var(--ui-jbc-text);
}
.jbc-name { font-size: 12.5px; line-height: 18px; font-weight: 500; color: var(--ui-jbc-text); transition: color 260ms ease; }
.jbc-score { flex-shrink: 0; font-size: 11.5px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--ui-jbc-text); }
.jbc-slot[data-state='win'] .jbc-score { font-weight: 500; }
.jbc-slot[data-state='lose'] :is(.jbc-name, .jbc-score) { color: var(--ui-jbc-flat-text); }
.jbc-slot[data-state='lose'] .jbc-icon { color: var(--ui-jbc-flat-text) !important; background: transparent; filter: grayscale(1); opacity: 0.8; }
/* Both names shimmer while the judge compares them */
.jbc-slot[data-judging] .jbc-name {
  background: linear-gradient(90deg, var(--ui-jbc-text) 0%, var(--ui-jbc-text) 35%, color-mix(in oklab, var(--ui-jbc-text) 30%, transparent) 50%, var(--ui-jbc-text) 65%, var(--ui-jbc-text) 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: jbc-shimmer 1.4s linear infinite;
}
@keyframes jbc-shimmer { from { background-position: 100% 0; } to { background-position: -150% 0; } }
.jbc-cup {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  background: var(--ui-jbc-accent-bg);
  color: var(--ui-jbc-accent);
  animation: jbc-pop 360ms var(--jbc-ease) calc((var(--jbc-rounds, 3) - 1) * 260ms + 300ms) both;
}
@keyframes jbc-pop { from { opacity: 0; transform: scale(0.4); } }

/* Lines: each arm runs half the gap, then turns to the middle */
.jbc-link { width: 29px; }
.jbc-arm { position: absolute; border-color: var(--ui-jbc-line); border-style: solid; border-width: 0; transition: border-color 260ms ease; }
.jbc-arm--top { left: 0; top: 0; width: 15px; height: 50%; border-top-width: 1px; border-right-width: 1px; border-top-right-radius: 6px; }
.jbc-arm--bottom { left: 0; bottom: 0; width: 15px; height: 50%; border-bottom-width: 1px; border-right-width: 1px; border-bottom-right-radius: 6px; }
.jbc-arm--out { left: 14px; top: 50%; width: 15px; border-top-width: 1px; }
.jbc-arm--top { height: calc(50% + 0.5px); }
.jbc-arm[data-state='win'] { border-color: var(--ui-jbc-line-win); }
.jbc-arm[data-state='lose'] { border-style: dashed; border-color: var(--ui-jbc-line); }
.jbc-arm[data-state='path'] { border-color: var(--ui-jbc-path); animation: jbc-draw 300ms var(--jbc-ease) both; }
.jbc-link[data-round='1'] .jbc-arm[data-state='path'] { animation-delay: 260ms; }
.jbc-link[data-round='2'] .jbc-arm[data-state='path'] { animation-delay: 520ms; }
.jbc-link[data-round='3'] .jbc-arm[data-state='path'] { animation-delay: 780ms; }
.jbc-arm--out[data-state='path'] { animation-delay: 150ms; }
.jbc-link[data-round='1'] .jbc-arm--out[data-state='path'] { animation-delay: 410ms; }
.jbc-link[data-round='2'] .jbc-arm--out[data-state='path'] { animation-delay: 670ms; }
@keyframes jbc-draw { from { clip-path: inset(-2px 100% -2px -2px); } to { clip-path: inset(-2px -2px -2px -2px); } }

.jbc-panel {
  border-radius: 12px;
  background: var(--ui-jbc-slot);
  box-shadow: 0 0 0 1px var(--ui-jbc-slot-line), 0 1px 3px rgb(0 0 0 / 0.05);
}
.jbc-panel-size { overflow: hidden; transition: height 300ms var(--jbc-ease); }
.jbc-answers { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.jbc-answer { min-width: 0; padding: 0.4375rem 0.625rem 0.625rem; border-radius: 8px; background: var(--ui-jbc-card); box-shadow: inset 0 0 0 1px var(--ui-jbc-card-line); transition: opacity 260ms ease; }
.jbc-answer .jbc-icon { background: var(--ui-jbc-slot); }
.jbc-answer-name, .jbc-answer-score { color: var(--ui-jbc-text); }
.jbc-output { white-space: pre-line; overflow-wrap: anywhere; color: var(--ui-text-toned); }
.jbc-answer[data-state='lose'] :is(.jbc-answer-name, .jbc-answer-score, .jbc-output) { color: var(--ui-jbc-flat-text); opacity: 0.85; }
.jbc-answer[data-state='lose'] .jbc-icon { filter: grayscale(1); opacity: 0.6; }
.jbc-badge {
  display: inline-flex;
  align-items: center;
  height: 1.0625rem;
  padding: 0 0.3125rem;
  border-radius: 0.25rem;
  background: var(--ui-jbc-accent-bg);
  font-size: 10.5px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-jbc-accent);
}
.jbc-use {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 0.625rem;
  border-radius: 6px;
  background: var(--ui-jbc-text);
  font-size: 12px;
  line-height: 20px;
  font-weight: 500;
  color: var(--ui-jbc-slot);
  cursor: pointer;
}
.jbc-use:hover { opacity: 0.88; }
.jbc-use:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

/* Too narrow for the rounds side by side: a list per round */
@container (max-width: 559px) {
  .jbc-labels, .jbc-link { display: none; }
  .jbc-grid { height: auto !important; display: grid; gap: 1rem; }
  .jbc-grid > div { position: static !important; width: auto !important; display: grid; gap: 0.375rem; }
  .jbc-grid > div:nth-child(n) .jbc-match { position: relative; top: auto !important; height: 40px !important; display: grid; grid-template-columns: 1fr 1fr; gap: 0.375rem; }
  .jbc-match .jbc-slot { position: relative; inset: auto; }
  .jbc-answers { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .jbc *, .jbc *::before { transition: none !important; animation: none !important; }
}
</style>
