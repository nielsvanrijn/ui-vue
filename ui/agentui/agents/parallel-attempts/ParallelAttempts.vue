<script lang="ts">
export type AttemptStatus = 'running' | 'done' | 'failed'

export interface Attempt {
  id: string
  /** Usually the model, e.g. "Opus 5.5" */
  name: string
  /** How this attempt goes about it */
  approach: string
  /** The model behind it, when name is something else */
  model?: string
  /** Iconify name of its logo, on a small tile before the name */
  icon?: string
  status: AttemptStatus
  /** 0 to 1 – the bar's length while it runs, and where a failed one stopped */
  progress?: number
  /** What it does right now, while it runs */
  step?: string
  /** 0–100 once done – the highest is Best */
  score?: number
  /** One line about the outcome, or the error */
  note?: string
  /** How long it took, in ms */
  took?: number
  cost?: number
}

/** $0, $0.004, $0.27 */
export function dollars(amount: number) {
  if (amount === 0) return '$0'
  const cents = amount.toFixed(2)
  return `$${cents === '0.00' ? amount.toFixed(3) : cents}`
}

/** 42s, 2m 06s */
function span(ms: number) {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}
</script>

<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'

export interface ParallelAttemptsProps {
  /** One per attempt, in the order the rows should show – pass them all again on every change */
  attempts: Attempt[]
  /** What all of them try to do, next to the title */
  task?: string
  /** Controlled pick, for v-model:picked – leave it out and the best finished attempt is picked */
  picked?: string | null
  formatCost?: (amount: number) => string
  /** Defaults to "Best of N" */
  title?: string
}

const props = withDefaults(defineProps<ParallelAttemptsProps>(), {
  picked: undefined,
  formatCost: dollars,
})

const emit = defineEmits<{
  'update:picked': [id: string]
  /** Another attempt was picked with "Use this one" */
  'pick': [attempt: Attempt]
}>()

defineSlots<{
  /** Replaces the Iconify logo on an attempt's tile */
  icon?: (props: { attempt: Attempt }) => unknown
}>()

const uid = useId()

const heading = computed(() => props.title ?? `Best of ${props.attempts.length}`)
const doneCount = computed(() => props.attempts.filter(a => a.status !== 'running').length)
const total = computed(() => props.attempts.reduce((s, a) => s + (a.cost ?? 0), 0))
const settled = computed(() => props.attempts.length > 0 && doneCount.value === props.attempts.length)

const bestId = computed(() => {
  let best: Attempt | undefined
  for (const a of props.attempts) {
    if (a.status === 'done' && a.score != null && (!best || a.score > best.score!)) best = a
  }
  return best?.id
})

const ownPick = ref<string>()
const pickedId = computed(() => {
  if (!settled.value) return undefined
  if (props.picked !== undefined) return props.picked ?? undefined
  const own = props.attempts.find(a => a.id === ownPick.value && a.status === 'done')
  return own?.id ?? bestId.value
})

function pick(a: Attempt) {
  if (a.id === pickedId.value) return
  ownPick.value = a.id
  emit('update:picked', a.id)
  emit('pick', a)
}

const pct = (a: Attempt) => Math.round(Math.min(1, Math.max(0, a.progress ?? 0)) * 100)
const barWidth = (a: Attempt) => (a.status === 'done' ? 100 : pct(a))

// Rows rise in one after the other on the first paint only
const intro = ref(false)
onMounted(() => {
  intro.value = true
  setTimeout(() => (intro.value = false), 200 + props.attempts.length * 70 + 400)
})
</script>

<template>
  <section class="pac @container" :aria-labelledby="`${uid}-title`">
    <header class="pac-head">
      <span class="pac-mark" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="16" height="16">
          <rect x="1.5" y="2.5" width="9" height="2.4" rx="1.2" />
          <rect x="1.5" y="6.8" width="12" height="2.4" rx="1.2" opacity="0.55" />
          <rect x="1.5" y="11.1" width="6" height="2.4" rx="1.2" opacity="0.3" />
        </svg>
      </span>
      <span :id="`${uid}-title`" class="pac-title">{{ heading }}</span>
      <span v-if="task" class="pac-task" :title="task">{{ task }}</span>
      <span class="pac-sum">
        <span><b>{{ doneCount }}</b> of {{ attempts.length }} done</span>
        <span><b>{{ formatCost(total) }}</b></span>
      </span>
    </header>

    <div class="pac-rows" role="radiogroup" :aria-labelledby="`${uid}-title`" :data-intro="intro || undefined">
      <div
        v-for="(a, i) in attempts"
        :key="a.id"
        class="pac-row"
        :data-status="a.status"
        :data-picked="a.id === pickedId || undefined"
        :data-back="(settled && a.id !== pickedId) || undefined"
        :style="{ '--i': i }"
      >
        <span class="pac-tile" aria-hidden="true">
          <slot name="icon" :attempt="a">
            <UIcon v-if="a.icon" :name="a.icon" class="size-3.5" />
            <span v-else class="pac-initial">{{ a.name.charAt(0) }}</span>
          </slot>
        </span>

        <div class="pac-main">
          <span class="pac-name" :title="`${a.name}${a.model && a.model !== a.name ? ` (${a.model})` : ''} · ${a.approach}`">
            <span class="pac-model">{{ a.name }}</span>
            <span class="pac-approach"><span>{{ a.approach }}</span></span>
          </span>
          <span
            :key="a.status === 'running' ? 'step' : 'note'"
            class="pac-line"
            :data-kind="a.status"
            :title="(a.status === 'running' ? a.step : a.note) || undefined"
          >{{ (a.status === 'running' ? a.step : a.note) || ' ' }}</span>
        </div>

        <div class="pac-bar" aria-hidden="true">
          <span class="pac-fill" :style="{ width: `${barWidth(a)}%` }" />
        </div>

        <div class="pac-side">
          <span :key="a.status" class="pac-score">
            <template v-if="a.status === 'running'">
              <span class="pac-pct">{{ pct(a) }}%</span>
            </template>
            <template v-else-if="a.status === 'failed'">
              <span class="pac-failed">Failed</span>
            </template>
            <template v-else>
              <span v-if="settled && a.id === bestId" class="pac-best">Best</span>{{ a.score ?? '' }}
            </template>
          </span>
          <span class="pac-meta">
            <span class="pac-cost" :data-hide="(a.status === 'done' && settled) || undefined">
              <template v-if="a.status === 'running'">{{ formatCost(a.cost ?? 0) }}</template>
              <template v-else>{{ [a.took != null ? span(a.took) : '', a.cost != null ? formatCost(a.cost) : ''].filter(Boolean).join(' · ') }}</template>
            </span>
            <button
              v-if="a.status === 'done' && settled"
              type="button"
              role="radio"
              class="pac-use"
              :aria-checked="a.id === pickedId"
              :aria-label="a.id === pickedId ? `Using ${a.name}, score ${a.score}` : `Use ${a.name}, score ${a.score}`"
              @click="pick(a)"
            >
              <template v-if="a.id === pickedId">
                <!-- Tick: Hugeicons Free (MIT) -->
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" aria-hidden="true">
                  <path d="M5 14L8.5 17.5L19 6.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                In use
              </template>
              <template v-else>Use this one</template>
            </button>
          </span>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.pac {
  --ui-pac-ink: rgba(0, 0, 0, 0.88);
  --ui-pac-strong: #000;
  --ui-pac-text: rgba(0, 0, 0, 0.61);
  --ui-pac-muted: rgba(0, 0, 0, 0.45);
  --ui-pac-faint: rgba(0, 0, 0, 0.27);
  --ui-pac-card: #fff;
  --ui-pac-panel: #fff;
  --ui-pac-fill: rgba(0, 0, 0, 0.06);
  --ui-pac-track: rgba(0, 0, 0, 0.035);
  --ui-pac-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ui-pac-accent: rgba(0, 96, 226, 0.765);
  --ui-pac-focus: rgba(0, 96, 226, 0.7);
  --ui-pac-running-ink: #0070d6;
  --ui-pac-running-bg: rgba(0, 96, 226, 0.12);
  --ui-pac-running-edge: rgba(0, 96, 226, 0.34);
  --ui-pac-done-ink: #007d2ee0;
  --ui-pac-done-bg: color-mix(in srgb, #5fc88a 14%, transparent);
  --ui-pac-done-edge: color-mix(in srgb, #5fc88a 32%, transparent);
  --ui-pac-best-bg: color-mix(in srgb, #5fc88a 24%, transparent);
  --ui-pac-best-edge: color-mix(in srgb, #5fc88a 48%, transparent);
  --ui-pac-wash: color-mix(in srgb, #5fc88a 3.5%, transparent);
  --ui-pac-failed-ink: #d72400da;
  --ui-pac-failed-bg: #f52b0020;
  --ui-pac-failed-edge: color-mix(in srgb, #f04438 36%, transparent);
  --ui-pac-shine: rgba(255, 255, 255, 0.85);
  --ui-pac-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  display: grid;
  gap: 16px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--ui-pac-text);
}
.dark .pac, [data-theme='dark'] .pac {
  --ui-pac-ink: rgba(255, 255, 255, 0.9);
  --ui-pac-strong: #fff;
  --ui-pac-text: rgba(255, 255, 255, 0.62);
  --ui-pac-muted: rgba(255, 255, 255, 0.45);
  --ui-pac-faint: rgba(255, 255, 255, 0.28);
  --ui-pac-card: #1c1c1f;
  --ui-pac-panel: #232326;
  --ui-pac-fill: rgba(255, 255, 255, 0.08);
  --ui-pac-track: rgba(255, 255, 255, 0.05);
  --ui-pac-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --ui-pac-accent: #4fb0fe;
  --ui-pac-focus: rgba(77, 141, 255, 0.8);
  --ui-pac-running-ink: #8bcbfe;
  --ui-pac-running-bg: color-mix(in srgb, #4fb0fe 24%, transparent);
  --ui-pac-running-edge: color-mix(in srgb, #4fb0fe 50%, transparent);
  --ui-pac-done-ink: #5fc88a;
  --ui-pac-done-bg: color-mix(in srgb, #7dcf9f 20%, transparent);
  --ui-pac-done-edge: color-mix(in srgb, #7dcf9f 40%, transparent);
  --ui-pac-best-bg: color-mix(in srgb, #7dcf9f 32%, transparent);
  --ui-pac-best-edge: color-mix(in srgb, #7dcf9f 60%, transparent);
  --ui-pac-wash: color-mix(in srgb, #7dcf9f 6%, transparent);
  --ui-pac-failed-ink: #ff8a7a;
  --ui-pac-failed-bg: color-mix(in srgb, #ff6b5f 22%, transparent);
  --ui-pac-failed-edge: color-mix(in srgb, #ff6b5f 48%, transparent);
  --ui-pac-shine: rgba(255, 255, 255, 0.3);
}

.pac-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pac-mark { display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; color: var(--ui-pac-accent); }
.pac-mark svg { fill: currentColor; }
.pac-title { flex-shrink: 0; font-weight: 500; color: var(--ui-pac-strong); }
.pac-task { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ui-pac-muted); }
.pac-sum { display: flex; gap: 14px; margin-left: auto; padding-left: 8px; flex-shrink: 0; font-size: 12px; line-height: 16px; color: var(--ui-pac-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.pac-sum b { font-weight: 500; color: var(--ui-pac-ink); }

.pac-rows { display: grid; gap: 8px; }
.pac-row {
  position: relative;
  display: grid;
  grid-template-columns: 28px minmax(0, 277fr) minmax(0, 249fr) 96px;
  grid-template-areas: 'tile main bar side';
  align-items: center;
  column-gap: 14px;
  min-height: 62px;
  padding: 12px 16px 12px 12px;
  border-radius: 10px;
  background: var(--ui-pac-card);
  box-shadow: var(--ui-pac-shadow);
  transition: opacity 320ms ease, background-color 500ms ease, box-shadow 300ms ease;
}
.pac-row > .pac-bar { margin-left: 6px; }
.pac-row[data-back] { opacity: 0.5; }
.pac-row[data-back]:hover, .pac-row[data-back]:focus-within { opacity: 1; }
.pac-row[data-picked] {
  background-image: linear-gradient(var(--ui-pac-wash), var(--ui-pac-wash));
  box-shadow: var(--ui-pac-shadow), 0 0 0 0.5px var(--ui-pac-done-edge);
}
.pac-rows[data-intro] .pac-row { animation: pac-rise 420ms var(--ui-pac-ease) backwards; animation-delay: calc(var(--i) * 70ms); }

.pac-tile { grid-area: tile; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; background: var(--ui-pac-panel); box-shadow: var(--ui-pac-shadow); color: var(--ui-pac-strong); font-size: 12px; font-weight: 500; }
.pac-initial { line-height: 1; }

.pac-main { grid-area: main; display: grid; min-width: 0; }
.pac-name { display: flex; min-width: 0; white-space: nowrap; font-weight: 500; color: var(--ui-pac-ink); }
.pac-model, .pac-approach { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.pac-model { flex: 0 1 auto; }
.pac-approach { flex: 0 100 auto; display: flex; font-weight: 400; color: var(--ui-pac-muted); }
.pac-approach::before { content: '·'; flex-shrink: 0; margin: 0 6px; color: var(--ui-pac-faint); }
.pac-approach > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.pac-line { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 18px; color: var(--ui-pac-text); animation: pac-fade 320ms ease backwards; }
.pac-line[data-kind='running'] { color: var(--ui-pac-running-ink); animation: none; }
.pac-line[data-kind='failed'] { color: var(--ui-pac-failed-ink); }

.pac-bar { grid-area: bar; position: relative; height: 8px; border-radius: 4px; background: var(--ui-pac-track); }
.pac-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 4px;
  overflow: hidden;
  transition: width 600ms var(--ui-pac-ease), background-color 400ms ease, box-shadow 400ms ease;
}
.pac-row[data-status='running'] .pac-fill {
  background: var(--ui-pac-running-bg);
  box-shadow: inset 0 0 0 0.5px var(--ui-pac-running-edge);
}
/* Glow at the leading edge, and a shine sweeping over all bars at once */
.pac-row[data-status='running'] .pac-fill::after {
  content: '';
  position: absolute;
  inset: 0 0 0 auto;
  width: 24px;
  background: linear-gradient(90deg, transparent, var(--ui-pac-running-edge));
  animation: pac-glow 1.1s ease-in-out infinite alternate;
}
.pac-row[data-status='running'] .pac-fill::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 60px;
  background: linear-gradient(90deg, transparent, var(--ui-pac-shine), transparent);
  opacity: 0.8;
  animation: pac-sweep 1.5s linear infinite;
}
.pac-row[data-status='done'] .pac-fill { background: var(--ui-pac-done-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pac-done-edge); }
.pac-row[data-status='done'][data-picked] .pac-fill { background: var(--ui-pac-best-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pac-best-edge); }
.pac-row[data-status='failed'] .pac-fill { background: var(--ui-pac-failed-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pac-failed-edge); }

.pac-side { grid-area: side; display: grid; justify-items: end; min-width: 0; text-align: right; font-variant-numeric: tabular-nums; }
.pac-score { display: inline-flex; align-items: center; gap: 6px; font-weight: 500; color: var(--ui-pac-ink); white-space: nowrap; }
.pac-row:not([data-status='running']) .pac-score { animation: pac-fade 320ms ease backwards; }
.pac-pct { font-weight: 400; color: var(--ui-pac-muted); }
.pac-failed { color: var(--ui-pac-failed-ink); }
.pac-best { height: 18px; padding: 0 6px; border-radius: 4px; font-size: 11px; line-height: 18px; color: var(--ui-pac-done-ink); background: var(--ui-pac-done-bg); animation: pac-pop 420ms var(--ui-pac-ease) backwards; }
.pac-meta { position: relative; display: grid; justify-items: end; min-width: 0; }
.pac-cost { font-size: 12px; line-height: 18px; color: var(--ui-pac-muted); white-space: nowrap; transition: opacity 160ms ease; }
.pac-use {
  position: absolute;
  top: -3px;
  right: -6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 20px;
  font-weight: 500;
  color: var(--ui-pac-text);
  white-space: nowrap;
  cursor: pointer;
  opacity: 0;
  transition: opacity 160ms ease, background-color 160ms ease, color 160ms ease;
}
.pac-use:hover { background: var(--ui-pac-fill); }
.pac-use:focus-visible { outline: 2px solid var(--ui-pac-focus); outline-offset: 0; }
.pac-use[aria-checked='true'] { color: var(--ui-pac-done-ink); cursor: default; opacity: 1; }
.pac-use[aria-checked='true']:hover { background: none; }
.pac-row[data-picked] .pac-cost { opacity: 0; }
.pac-row:hover .pac-use, .pac-use:focus-visible { opacity: 1; }
.pac-row:hover .pac-cost[data-hide], .pac-row:focus-within .pac-cost[data-hide] { opacity: 0; }

/* Narrow: the bar moves under the name, the approach drops out and the score sits beside the name */
@container (max-width: 559px) {
  .pac-row {
    grid-template-columns: 28px minmax(0, 1fr) auto;
    grid-template-areas: 'tile main side' 'tile bar bar';
    row-gap: 8px;
  }
  .pac-row > .pac-bar { margin-left: 0; }
  .pac-approach { display: none; }
  .pac-side { align-self: start; }
  .pac-sum { gap: 10px; }
}

@keyframes pac-rise { from { opacity: 0; transform: translateY(4px); } }
@keyframes pac-fade { from { opacity: 0; } }
@keyframes pac-pop { 0% { opacity: 0; transform: scale(0.8); } 60% { opacity: 1; transform: scale(1.06); } 100% { opacity: 1; transform: scale(1); } }
@keyframes pac-sweep { from { transform: translateX(-60px); } to { transform: translateX(940px); } }
@keyframes pac-glow { from { opacity: 0.45; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .pac *, .pac *::before, .pac *::after { animation: none !important; transition: none !important; }
}
</style>
