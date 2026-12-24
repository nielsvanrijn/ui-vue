<script lang="ts">
export type UseStepKind = 'open' | 'click' | 'type' | 'select' | 'scroll' | 'wait' | 'check'
export interface UseStep {
  id: string
  label: string
  /** What it typed, picked or opened – left out in narrow cards */
  detail?: string
  kind?: UseStepKind
  /** Iconify name in place of the kind's glyph */
  icon?: string
}
export interface UseAgent { id?: string, name: string, color?: string }
export interface UseModel { name: string }
export interface UseCursor { x: number, y: number, click?: number }

// Step glyphs on a 16px grid, drawn with a 1.25 stroke
const KIND_GLYPH: Record<UseStepKind, string[]> = {
  open: ['M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z', 'M2 8h12', 'M8 2c1.6 1.7 2.5 3.7 2.5 6S9.6 12.3 8 14M8 2C6.4 3.7 5.5 5.7 5.5 8s.9 4.3 2.5 6'],
  type: ['M3.5 4h9a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 'M4.5 7h.01M7 7h.01M9.5 7h.01M12 7h.01M5.5 9.5h5'],
  select: ['M4 3h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', 'M5 6.5h4M5 9.5h3M11 7l1 1 1-1'],
  click: ['M3.5 2.5 12 6.5l-3.7 1.1L7 11.5Z', 'M8.5 8.5 12 12'],
  scroll: ['M8 2.5A3.5 3.5 0 0 1 11.5 6v4a3.5 3.5 0 0 1-7 0V6A3.5 3.5 0 0 1 8 2.5Z', 'M8 5v2'],
  wait: ['M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z', 'M8 5v3l2 1.5'],
  check: ['M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z', 'M5.5 8.2 7.2 10l3.3-3.7'],
}
const RING = 2 * Math.PI * 5.5

/** A 3×3 pixel mark from the agent's id, mirrored, never fewer than five squares */
function pattern(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [0, 1, 0, 1, 1, 1, 0, 1, 0]
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'

export interface ComputerUseProps {
  agent?: UseAgent
  /** The model it runs on – its logo goes in the model-logo slot */
  model?: UseModel
  url?: string
  steps: UseStep[]
  /** Index of the step running now – steps.length when all are done */
  current: number
  status?: 'running' | 'done' | 'failed'
  /** Pointer position in % of the page; a new click number presses it in */
  cursor?: UseCursor
  control?: 'agent' | 'you'
  /** Shows Take over while the agent works */
  onTakeOver?: () => void
  /** Shows Hand back while you have the screen */
  onHandBack?: () => void
  /** Read to screen readers as the section's name */
  title?: string
}

const props = withDefaults(defineProps<ComputerUseProps>(), {
  agent: () => ({ name: 'Browser agent' }),
  status: 'running',
  control: 'agent',
  title: 'Computer use',
})
defineSlots<{ 'default'?: () => unknown, 'model-logo'?: () => unknown }>()

const uid = useId()

// Duplicate ids show once; current is clamped to the steps
const steps = computed(() => props.steps.filter((s, i, all) => all.findIndex(x => x.id === s.id) === i))
const at = computed(() => clamp(Math.floor(props.current), 0, steps.value.length))
const step = computed(() => steps.value[at.value])
const finished = computed(() => props.status === 'done' || at.value >= steps.value.length)
const working = computed(() => props.status === 'running' && !finished.value && props.control === 'agent')
const state = computed(() => {
  if (props.status === 'failed') return 'failed'
  if (finished.value) return 'done'
  if (props.control === 'you') return 'you'
  return 'working'
})
const BADGE = {
  working: { label: 'Working', icon: '' },
  you: { label: 'You\'re in control', icon: 'i-lucide-hand' },
  done: { label: 'Done', icon: 'i-lucide-check' },
  failed: { label: 'Stopped', icon: 'i-lucide-x' },
} as const

const cells = computed(() => pattern(props.agent.id ?? props.agent.name))
const x = computed(() => clamp(props.cursor?.x ?? 50, 0, 100))
const y = computed(() => clamp(props.cursor?.y ?? 50, 0, 100))
const done = computed(() => (finished.value ? steps.value.length : at.value))
const progress = computed(() => (steps.value.length ? done.value / steps.value.length : 0))

function stepState(i: number) {
  if (i < at.value || (finished.value && props.status !== 'failed')) return 'done'
  if (i === at.value) return props.status === 'failed' ? 'stopped' : props.control === 'you' ? 'paused' : 'in progress'
  return 'to do'
}
</script>

<template>
  <section class="cuse @container w-full min-w-0 p-3.5" :aria-label="title" :data-state="state">
    <header class="flex h-5 items-center gap-2">
      <span class="grid h-5 w-[18px] shrink-0 place-items-center" aria-hidden="true">
        <span class="cuse-mark grid" :data-working="working || undefined" :style="agent.color ? { color: agent.color } : undefined">
          <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }" />
        </span>
      </span>
      <span class="flex min-w-0 flex-1 items-center gap-2">
        <span class="cuse-name min-w-0 truncate">{{ agent.name }}</span>
        <span v-if="model" class="cuse-model flex min-w-0 items-center gap-[5px]">
          <span v-if="$slots['model-logo']" class="grid size-3 shrink-0 place-items-center" aria-hidden="true"><slot name="model-logo" /></span>
          <span class="truncate">{{ model.name }}</span>
        </span>
      </span>
      <span class="cuse-badge" :data-tone="state" role="status" aria-live="polite">
        <svg v-if="state === 'working'" class="cuse-spin" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.75" opacity="0.2" />
          <path d="M8 2.5a5.5 5.5 0 0 1 5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
        </svg>
        <UIcon v-else :name="BADGE[state].icon" class="size-3 shrink-0" aria-hidden="true" />
        {{ BADGE[state].label }}
      </span>
    </header>

    <!-- The window -->
    <div class="cuse-window mt-3">
      <div class="cuse-titlebar flex h-[22px] items-center gap-2 px-2" aria-hidden="true">
        <span class="flex w-11 shrink-0 gap-1">
          <i class="cuse-light" /><i class="cuse-light cuse-more" /><i class="cuse-light cuse-more" />
        </span>
        <span class="cuse-url flex h-[15px] min-w-0 flex-1 items-center justify-center gap-[5px] px-2">
          <svg viewBox="0 0 16 16" class="size-[9px] shrink-0" fill="none" stroke="currentColor" stroke-width="1.3">
            <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
          </svg>
          <span class="truncate">{{ url }}</span>
        </span>
        <span class="cuse-more w-11 shrink-0" />
      </div>
      <div class="cuse-view relative">
        <div class="cuse-page absolute inset-0 overflow-hidden">
          <div class="absolute inset-0" :inert="control === 'agent' && !finished ? true : undefined">
            <slot />
          </div>
        </div>
        <div class="cuse-layer pointer-events-none absolute inset-0 z-10" aria-hidden="true">
          <div
            class="cuse-cursor absolute"
            :data-hidden="state === 'done' || state === 'failed' ? '' : undefined"
            :data-you="state === 'you' ? '' : undefined"
            :style="{ 'left': `${x}%`, 'top': `${y}%`, '--cuse-x': x }"
          >
            <svg :key="cursor?.click ?? 0" class="cuse-arrow" width="15" height="18" viewBox="0 0 15 18">
              <path d="M2.2 1.6Q8.9 3.1 13.1 10.3L7.2 11 2.6 15.6Q1.2 8.6 2.2 1.6Z" stroke-width="2.6" stroke-linejoin="round" />
            </svg>
            <span class="cuse-tag">{{ agent.name }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- The step it is on -->
    <div class="cuse-step mt-3 flex h-9 items-center gap-3 ps-2.5 pe-1">
      <span class="flex shrink-0 items-center gap-[7px]" aria-hidden="true">
        <svg viewBox="0 0 16 16" class="size-3.5">
          <circle cx="8" cy="8" r="5.5" fill="none" stroke="var(--cuse-ring)" stroke-width="2" stroke-opacity="0.16" />
          <circle
            class="cuse-progress"
            cx="8" cy="8" r="5.5" fill="none" stroke="var(--cuse-ring)" stroke-width="2" stroke-linecap="round" transform="rotate(-90 8 8)"
            :stroke-dasharray="`${progress * RING} ${RING}`"
          />
        </svg>
        <span class="cuse-count w-5 tabular-nums">{{ done }}/{{ steps.length }}</span>
      </span>
      <span :key="finished ? 'done' : step?.id" class="cuse-in flex min-w-0 flex-1 items-center gap-[7px]" aria-hidden="true">
        <template v-if="!finished && step">
          <UIcon v-if="step.icon" :name="step.icon" class="cuse-kind size-3.5 shrink-0" />
          <svg v-else viewBox="0 0 16 16" class="cuse-kind size-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
            <path v-for="d in KIND_GLYPH[step.kind ?? 'click']" :key="d" :d="d" />
          </svg>
          <span class="cuse-label truncate" :data-shimmer="working || undefined">{{ step.label }}</span>
          <span v-if="step.detail" class="cuse-detail truncate" :data-shimmer="working || undefined">{{ step.detail }}</span>
        </template>
        <span v-else class="cuse-end truncate">{{ state === 'failed' ? 'Stopped' : 'All steps done' }}</span>
      </span>
      <button v-if="state === 'working' && onTakeOver" type="button" class="cuse-btn" @click="onTakeOver()">
        <UIcon name="i-lucide-hand" class="size-[13px]" aria-hidden="true" />Take over
      </button>
      <button v-else-if="state === 'you' && onHandBack" type="button" class="cuse-btn" @click="onHandBack()">
        <UIcon name="i-lucide-undo-2" class="size-[13px]" aria-hidden="true" />Hand back
      </button>
    </div>

    <ol class="sr-only" :aria-labelledby="`${uid}-steps`">
      <li v-for="(s, i) in steps" :key="s.id">
        {{ s.label }}<template v-if="s.detail">, {{ s.detail }}</template>: {{ stepState(i) }}
      </li>
    </ol>
    <span :id="`${uid}-steps`" class="sr-only">Steps</span>
  </section>
</template>

<style>
.cuse {
  --cuse-card: var(--ui-bg);
  --cuse-fg: rgb(0 0 0 / 0.88);
  --cuse-strong: #000;
  --cuse-muted: rgb(0 0 0 / 0.45);
  --cuse-line: rgb(0 0 0 / 0.08);
  --cuse-bar: #f6f6f7;
  --cuse-light-dot: rgb(0 0 0 / 0.08);
  --cuse-step-bg: rgb(0 0 0 / 0.04);
  --cuse-mark: rgb(0 96 226 / 0.78);
  --cuse-ring: #0190fe;
  --cuse-work: #0067c9;
  --cuse-work-bg: rgb(1 144 254 / 0.12);
  --cuse-done: #1f8a52;
  --cuse-done-bg: rgb(31 160 90 / 0.12);
  --cuse-you: rgb(0 0 0 / 0.88);
  --cuse-you-icon: rgb(0 0 0 / 0.45);
  --cuse-you-bg: rgb(0 0 0 / 0.04);
  --cuse-fail: #d93036;
  --cuse-fail-bg: rgb(239 68 68 / 0.1);
  --cuse-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cuse-window-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.05), 0 4px 14px -6px rgb(0 0 0 / 0.1);
  --cuse-ink: #000;
  --cuse-ink-edge: #fff;
  --cuse-tag-bg: #141416;
  --cuse-tag-fg: #fff;
  border-radius: 14px;
  background: var(--cuse-card);
  box-shadow: var(--cuse-raise);
  color: var(--cuse-fg);
  font-size: 13px;
}
.dark .cuse,
[data-theme='dark'] .cuse {
  --cuse-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --cuse-fg: rgb(255 255 255 / 0.9);
  --cuse-strong: #fff;
  --cuse-muted: rgb(255 255 255 / 0.46);
  --cuse-line: rgb(255 255 255 / 0.1);
  --cuse-bar: #242427;
  --cuse-light-dot: rgb(255 255 255 / 0.1);
  --cuse-step-bg: rgb(255 255 255 / 0.06);
  --cuse-mark: rgb(77 141 255 / 0.85);
  --cuse-work: #6cbcff;
  --cuse-done: #7dcf9f;
  --cuse-done-bg: rgb(95 200 138 / 0.14);
  --cuse-you: rgb(255 255 255 / 0.9);
  --cuse-you-icon: rgb(255 255 255 / 0.46);
  --cuse-you-bg: rgb(255 255 255 / 0.06);
  --cuse-fail: #f87171;
  --cuse-fail-bg: rgb(248 113 113 / 0.13);
  --cuse-raise: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --cuse-window-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05), 0 4px 14px -6px rgb(0 0 0 / 0.1);
  --cuse-ink: #fff;
  --cuse-ink-edge: #fff;
  --cuse-tag-bg: #f4f4f5;
  --cuse-tag-fg: #141416;
}
.cuse-mark {
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
  color: var(--cuse-mark);
}
.cuse-mark i { border-radius: 0.75px; background: currentColor; opacity: 0; }
.cuse-mark i[data-on] { opacity: 1; }
.cuse-mark[data-working] i[data-on] { animation: cuse-pixel 1.2s ease-in-out infinite both; }
.cuse-name { font-size: 13px; line-height: 16px; font-weight: 500; color: var(--cuse-strong); }
.cuse-model { font-size: 12px; line-height: 16px; color: var(--cuse-muted); }
.cuse-badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px 0 6px;
  border-radius: 6px;
  font-size: 11.5px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 200ms ease, color 200ms ease;
}
.cuse-badge[data-tone='working'] { background: var(--cuse-work-bg); color: var(--cuse-work); }
.cuse-badge[data-tone='done'] { background: var(--cuse-done-bg); color: var(--cuse-done); }
.cuse-badge[data-tone='you'] { background: var(--cuse-you-bg); color: var(--cuse-you); }
.cuse-badge[data-tone='you'] > :first-child { color: var(--cuse-you-icon); }
.cuse-badge[data-tone='failed'] { background: var(--cuse-fail-bg); color: var(--cuse-fail); }
.cuse-spin { width: 12px; height: 12px; flex-shrink: 0; animation: cuse-spin 0.9s linear infinite; }
.cuse-window { position: relative; border-radius: 6px; background: var(--cuse-card); box-shadow: var(--cuse-window-shadow); }
.cuse-titlebar { border-radius: 6px 6px 0 0; border-bottom: 1px solid var(--cuse-line); background: var(--cuse-bar); }
.cuse-light { width: 6px; height: 6px; border-radius: 9999px; background: var(--cuse-light-dot); }
.cuse-url {
  border-radius: 4px;
  background: var(--cuse-card);
  box-shadow: 0 0 0 0.5px var(--cuse-line);
  color: var(--cuse-muted);
  font-size: 10px;
  line-height: 15px;
}
.cuse-view { aspect-ratio: var(--cuse-aspect, 2 / 1); }
.cuse-page { border-radius: 0 0 6px 6px; }
.cuse-layer { container-type: inline-size; }
.cuse-cursor { transition: left 720ms cubic-bezier(0.32, 0.72, 0.24, 1), top 720ms cubic-bezier(0.32, 0.72, 0.24, 1), opacity 300ms ease; }
.cuse-cursor[data-hidden] { opacity: 0; }
.cuse-cursor[data-you] { opacity: 0.5; }
.cuse-arrow {
  position: absolute;
  left: -1.9px;
  top: -0.5px;
  overflow: visible;
  fill: var(--cuse-ink);
  stroke: var(--cuse-ink-edge);
  filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.22));
  transform-origin: 2px 1px;
  animation: cuse-press 300ms ease;
}
.cuse-tag {
  position: absolute;
  left: 12px;
  top: 17px;
  display: block;
  max-width: min(200px, calc((100 - var(--cuse-x)) * 1cqw + 2px));
  overflow: hidden;
  padding: 4px 9px;
  border-bottom: 1px solid transparent;
  border-radius: 9px;
  background: linear-gradient(var(--cuse-tag-bg), var(--cuse-tag-bg)) padding-box, linear-gradient(90deg, #f06db5, #b98af0 55%, #4fb0fe) border-box;
  box-shadow: 0 8px 18px -8px rgb(238 62 158 / 0.5), 6px 8px 18px -8px rgb(1 144 254 / 0.5), 0 2px 6px -2px rgb(0 0 0 / 0.3);
  color: var(--cuse-tag-fg);
  font-size: 12px;
  line-height: 16px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cuse-step { border-radius: 8px; background: var(--cuse-step-bg); }
.cuse-progress { transition: stroke-dasharray 400ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.cuse-count { font-size: 12px; line-height: 16px; font-weight: 500; color: var(--cuse-fg); }
.cuse-in { animation: cuse-in 320ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.cuse-kind { color: var(--cuse-muted); }
.cuse-label { font-size: 12px; line-height: 16px; color: var(--cuse-fg); }
.cuse-detail { font-size: 11.5px; line-height: 16px; color: var(--cuse-muted); }
.cuse-end { font-size: 12px; line-height: 16px; color: var(--cuse-muted); }
.cuse-label[data-shimmer],
.cuse-detail[data-shimmer] {
  --cuse-c: var(--cuse-fg);
  background: linear-gradient(90deg, var(--cuse-c) 0%, var(--cuse-c) 40%, color-mix(in srgb, var(--cuse-c), transparent 64%) 50%, var(--cuse-c) 60%, var(--cuse-c) 100%) 100% 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: cuse-shimmer 2.2s linear infinite;
}
.cuse-detail[data-shimmer] { --cuse-c: var(--cuse-muted); }
.cuse-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  height: 28px;
  margin-inline-start: auto;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  background: var(--cuse-card);
  box-shadow: var(--cuse-raise);
  color: var(--cuse-fg);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  cursor: pointer;
  transition: transform 140ms ease;
}
.cuse-btn:active { transform: scale(0.97); }
.cuse-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
@keyframes cuse-pixel { 50% { opacity: 0.2; } }
@keyframes cuse-spin { to { transform: rotate(360deg); } }
@keyframes cuse-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes cuse-in { from { opacity: 0; transform: translateY(3px); } }
@keyframes cuse-press { 40% { transform: scale(0.84); } }
@container (max-width: 420px) {
  .cuse-detail, .cuse-more { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .cuse *, .cuse-in { animation: none !important; transition: none !important; }
  .cuse-label[data-shimmer], .cuse-detail[data-shimmer] { color: var(--cuse-c); background: none; }
}
</style>
