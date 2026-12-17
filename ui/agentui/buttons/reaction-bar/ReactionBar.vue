<script lang="ts">
export type ReactionKey = 'like' | 'comment' | 'repost' | 'share'
export interface ReactionState { count: number, active?: boolean }

const LABELS: Record<ReactionKey, [string, string]> = {
  like: ['Like', 'likes'],
  comment: ['Comment', 'comments'],
  repost: ['Repost', 'reposts'],
  share: ['Share', 'shares'],
}
const KEYS = Object.keys(LABELS) as ReactionKey[]

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const exact = new Intl.NumberFormat('en')
/** 1234 → "1.2K"; rounded so 999,950 reads "1M", not "1000K" */
function short(n: number) {
  return n >= 10_000 && n < 1_000_000 ? compact.format(Math.round(n / 1000) * 1000) : compact.format(n)
}
function clean(n: unknown) {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}
</script>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import ReactionBarCount from './ReactionBarCount.vue'

export interface ReactionBarProps {
  /** Starting counts and whether each action is already taken */
  reactions?: Partial<Record<ReactionKey, ReactionState>>
  /** Which actions to show, in order */
  actions?: ReactionKey[]
}

const props = withDefaults(defineProps<ReactionBarProps>(), {
  reactions: () => ({}),
  actions: () => ['like', 'comment', 'repost', 'share'],
})
const emit = defineEmits<{ react: [key: ReactionKey, state: Required<ReactionState>] }>()

const list = computed(() => (Array.isArray(props.actions) ? props.actions : []).filter((k, i, all) => k in LABELS && all.indexOf(k) === i))
const state = reactive(Object.fromEntries(KEYS.map(k => [k, { count: clean(props.reactions?.[k]?.count), active: props.reactions?.[k]?.active === true }])) as Record<ReactionKey, Required<ReactionState>>)
const popped = reactive<Partial<Record<ReactionKey, number>>>({})

function toggle(key: ReactionKey) {
  const cur = state[key]
  const next = { active: !cur.active, count: Math.max(0, cur.count + (cur.active ? -1 : 1)) }
  state[key] = next
  popped[key] = (popped[key] ?? 0) + 1
  emit('react', key, next)
}

function label(key: ReactionKey) {
  const { count } = state[key]
  const [verb, noun] = LABELS[key]
  return `${verb}${count ? `, ${exact.format(count)} ${count === 1 ? noun.slice(0, -1) : noun}` : ''}`
}
</script>

<template>
  <div v-if="list.length" class="rbc" role="group" aria-label="Reactions">
    <button
      v-for="key in list"
      :key="key"
      type="button"
      class="rbc-btn"
      :data-kind="key"
      :aria-pressed="state[key].active"
      :aria-label="label(key)"
      :title="state[key].count >= 1000 ? `${exact.format(state[key].count)} ${LABELS[key][1]}` : undefined"
      @click="toggle(key)"
    >
      <span :key="popped[key] ?? 0" class="rbc-icon" :data-pop="popped[key] ? true : undefined">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path v-if="key === 'like'" class="rbc-fill" d="M19.46 4c-2.68-1.65-5.02-.99-6.43.07-.57.43-.86.65-1.03.65s-.46-.22-1.03-.65C9.56 3.01 7.22 2.35 4.54 4 1.02 6.15.22 13.27 8.34 19.28 9.89 20.43 10.66 21 12 21s2.11-.57 3.66-1.72C23.78 13.27 22.98 6.15 19.46 4Z" />
          <path v-else-if="key === 'comment'" class="rbc-fill" d="M12 21.5c5.52 0 10-4.25 10-9.5S17.52 2.5 12 2.5 2 6.75 2 12c0 1.36.3 2.65.84 3.82.15.31.2.66.1 1l-.6 2.23a1.08 1.08 0 0 0 1.6 1.59l2.22-.6c.34-.09.69-.04 1 .1 1.17.55 2.46.86 4.84.86Z" />
          <template v-else-if="key === 'repost'">
            <path d="M16.5 3.5 19 6l-2.5 2.5" />
            <path d="M19 6H8a4 4 0 0 0-4 4v1" />
            <path d="M7.5 20.5 5 18l2.5-2.5" />
            <path d="M5 18h11a4 4 0 0 0 4-4v-1" />
          </template>
          <template v-else>
            <path d="M21 3 10.5 13.5" />
            <path d="M21 3 14.6 20.6a.5.5 0 0 1-.93.05L10.5 13.5 3.35 10.33a.5.5 0 0 1 .05-.93Z" />
          </template>
        </svg>
      </span>
      <ReactionBarCount :text="state[key].count > 0 ? short(state[key].count) : ''" />
    </button>
  </div>
</template>

<style>
.rbc {
  --rbc-ink: rgba(0, 0, 0, 0.88);
  --rbc-text: rgba(0, 0, 0, 0.61);
  --rbc-icon: rgba(0, 0, 0, 0.447);
  --rbc-line: rgba(0, 0, 0, 0.06);
  --rbc-wash: rgba(0, 0, 0, 0.03);
  --rbc-accent: rgba(0, 96, 226, 0.765);
  --rbc-mine: rgba(0, 96, 226, 0.05);
  --rbc-mine-line: rgba(0, 96, 226, 0.35);
  --rbc-focus: rgba(0, 96, 226, 0.7);
  --rbc-ease: cubic-bezier(0.85, 0, 0.15, 1);
  --rbc-h: 28px;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  max-width: 100%;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--rbc-text);
  -webkit-font-smoothing: antialiased;
}
.dark .rbc {
  --rbc-ink: rgba(255, 255, 255, 0.9);
  --rbc-text: rgba(255, 255, 255, 0.62);
  --rbc-icon: rgba(255, 255, 255, 0.46);
  --rbc-line: rgba(255, 255, 255, 0.08);
  --rbc-wash: rgba(255, 255, 255, 0.04);
  --rbc-accent: #4fb0fe;
  --rbc-mine: rgba(77, 141, 255, 0.14);
  --rbc-mine-line: rgba(77, 141, 255, 0.4);
  --rbc-focus: rgba(77, 141, 255, 0.8);
}
.rbc *, .rbc *::before, .rbc *::after { box-sizing: border-box; }
.rbc svg { display: block; flex: none; }

/* A chip: inset hairline, radius 6 */
.rbc-btn {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  height: var(--rbc-h);
  margin: 0;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: none;
  box-shadow: inset 0 0 0 0.5px var(--rbc-line);
  font: inherit;
  color: var(--rbc-text);
  cursor: pointer;
  transition: background-color 90ms ease, box-shadow 160ms ease, color 160ms ease;
  -webkit-tap-highlight-color: transparent;
}
.rbc-btn:focus-visible { outline: 2px solid var(--rbc-focus); outline-offset: 2px; }
@media (hover: hover) {
  .rbc-btn:hover { background-color: var(--rbc-wash); color: var(--rbc-ink); }
  .rbc-btn:hover .rbc-icon { color: var(--rbc-ink); }
}
/* Your own reaction: a light blue tint and hairline */
.rbc-btn[aria-pressed="true"],
.rbc-btn[aria-pressed="true"]:hover {
  background-color: var(--rbc-mine);
  box-shadow: inset 0 0 0 0.5px var(--rbc-mine-line);
  color: var(--rbc-accent);
}

.rbc-icon { display: grid; place-items: center; flex: none; width: 16px; height: 16px; color: var(--rbc-icon); transition: color 160ms ease; }
.rbc-fill { fill: transparent; transition: fill 160ms ease; }
.rbc-btn[aria-pressed="true"] .rbc-icon { color: var(--rbc-accent); }
.rbc-btn[aria-pressed="true"] .rbc-fill { fill: currentColor; }
.rbc-icon[data-pop] { animation: rbc-pop 320ms cubic-bezier(0.65, 0, 0.35, 1); }

/* Count: the width glides, digits roll */
.rbc-count { display: inline-block; overflow: hidden; width: 0; height: 20px; }
.rbc-count[data-smooth] { transition: width 400ms var(--rbc-ease); }
.rbc-digits { display: inline-flex; padding: 0 2px 0 6px; line-height: 20px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rbc-digits:empty { padding: 0; }
.rbc-digit { display: inline-block; animation: rbc-roll 400ms var(--rbc-ease) backwards; }

@keyframes rbc-pop {
  0% { transform: scale(1); }
  35% { transform: scale(0.75); }
  70% { transform: scale(1.12); }
  100% { transform: scale(1); }
}
@keyframes rbc-roll { from { opacity: 0; transform: translateY(70%); } }

/* Touch: taller chips */
@media (hover: none) and (pointer: coarse) {
  .rbc { --rbc-h: 36px; gap: 6px; }
  .rbc-btn { padding: 0 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .rbc-icon[data-pop], .rbc-digit { animation: none; }
  .rbc-count[data-smooth] { transition: none; }
}
</style>
