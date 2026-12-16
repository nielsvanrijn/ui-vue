<script lang="ts">
export interface ThinkingSource {
  label: string
  /** Opens in a new tab; its address shows in the tooltip */
  href?: string
  /** Iconify name, drawn on a 14px tile */
  icon?: string
  /** A dark tile behind a light logo, e.g. X */
  dark?: boolean
  /** Logo size in px, 10 by default */
  size?: number
}

export interface ThinkingStep {
  kind?: 'search' | 'step'
  label: string
  /** Shown while the step is the active one, e.g. "Searching" */
  activeLabel?: string
  /** Iconify name for a search step; a globe with a magnifier by default */
  icon?: string
  sources?: ThinkingSource[]
  /** Hidden behind a "+N more" chip */
  moreSources?: ThinkingSource[]
}

// Twinkle order – a diagonal wave from the top left
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]

function address(href: string) {
  return href.replace(/^[a-z]+:\/\//i, '').replace(/\/$/, '')
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface ThinkingStateProps {
  /** Searches and thinking steps, revealed in order */
  steps: ThinkingStep[]
  /** Label of the final row */
  doneLabel?: string
  /** Pause between two steps, in ms */
  stepMs?: number
  /** Starts over a few seconds after finishing */
  loop?: boolean
  /** Folds the steps away by themselves once it's finished – the header stays */
  collapseOnDone?: boolean
}

const props = withDefaults(defineProps<ThinkingStateProps>(), {
  doneLabel: 'Finished thinking',
  stepMs: 1300,
})
const emit = defineEmits<{ done: [seconds: number] }>()

const uid = useId()
const revealed = ref(0)
const done = ref(false)
const seconds = ref(0)
const open = ref(true)
const moreOpen = ref(new Set<number>())

let t0 = 0
let stepTimer: ReturnType<typeof setTimeout> | undefined
let clock: ReturnType<typeof setInterval> | undefined
let loopTimer: ReturnType<typeof setTimeout> | undefined
let foldTimer: ReturnType<typeof setTimeout> | undefined

function clear() {
  clearTimeout(stepTimer)
  clearInterval(clock)
  clearTimeout(loopTimer)
  clearTimeout(foldTimer)
}

function finish() {
  clearInterval(clock)
  seconds.value = Math.max(1, Math.round((performance.now() - t0) / 1000))
  done.value = true
  emit('done', seconds.value)
  if (props.collapseOnDone) foldTimer = setTimeout(() => (open.value = false), 900)
  if (props.loop) loopTimer = setTimeout(restart, 4000)
}

function next() {
  if (revealed.value < props.steps.length) {
    const step = props.steps[revealed.value++]!
    // A search stays active a little longer, so its sources finish popping in first
    stepTimer = setTimeout(next, props.stepMs + (step.kind === 'search' ? 350 : 0))
  }
  else finish()
}

function start() {
  clear()
  revealed.value = 0
  done.value = false
  seconds.value = 0
  open.value = true
  moreOpen.value = new Set()
  t0 = performance.now()
  clock = setInterval(() => (seconds.value = Math.floor((performance.now() - t0) / 1000)), 250)
  next()
}

// A loop starts on a fresh panel, so everything plays its entrance again
const run = ref(0)
function restart() {
  run.value++
  start()
}

onMounted(() => {
  start()
})
onBeforeUnmount(clear)
watch(() => props.steps, start)

const visible = computed(() => props.steps.slice(0, revealed.value))
const activeIndex = computed(() => (done.value ? -1 : revealed.value - 1))

function sourcesOf(step: ThinkingStep, i: number) {
  const base = step.sources ?? []
  return moreOpen.value.has(i) ? [...base, ...(step.moreSources ?? [])] : base
}
async function showMore(i: number, e: MouseEvent) {
  const list = (e.currentTarget as HTMLElement).parentElement!
  const at = props.steps[i]!.sources?.length ?? 0
  moreOpen.value = new Set([...moreOpen.value, i])
  await nextTick()
  ;(list.children[at] as HTMLElement | undefined)?.focus()
}
// Stagger chips that arrive with their step; ones revealed by "+N more" follow their own count
const chipDelay = (i: number, j: number, step: ThinkingStep) => {
  const base = step.sources?.length ?? 0
  return j < base ? 120 + j * 160 : (j - base) * 70
}
</script>

<template>
  <div :key="run" class="ths relative min-w-0 text-[13px] leading-5 text-[var(--ths-strong)]">
    <button
      type="button"
      class="ths-head group flex h-9 max-w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 outline-none pointer-coarse:h-11"
      :aria-expanded="open"
      :aria-controls="`${uid}-steps`"
      @click="open = !open"
    >
      <span class="ths-mark grid size-4 shrink-0 place-content-center" :data-done="done || undefined" aria-hidden="true">
        <i v-for="(d, i) in WAVE" :key="i" :style="{ animationDelay: `${d}ms` }" />
      </span>
      <span :key="done ? 'done' : 'live'" class="ths-in flex min-w-0 items-baseline gap-2 font-medium">
        <template v-if="done">
          <span class="ths-done-label truncate">Worked for {{ seconds }}s</span>
        </template>
        <template v-else>
          <span class="ths-shimmer truncate text-[var(--ths-dim)]" data-text="Thinking">Thinking</span>
          <span class="font-normal text-[var(--ths-faint)] tabular-nums">{{ seconds }}s</span>
        </template>
      </span>
      <span class="ths-chev -ml-1 size-4 shrink-0 text-[var(--ths-icon)]" aria-hidden="true">
        <svg viewBox="0 0 16 16" class="size-4" :class="!open && '-rotate-90'" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.25 8 9.75l3.5-3.5" /></svg>
      </span>
    </button>

    <div :id="`${uid}-steps`" class="ths-fold grid" :data-open="open || undefined" :inert="!open || undefined">
      <div class="min-h-0 overflow-hidden">
        <ol class="m-0 list-none px-2 pt-2 pb-0 max-sm:px-1" aria-live="polite">
          <li
            v-for="(step, i) in visible"
            :key="i"
            class="ths-row relative flex gap-2.5 pb-3"
            :data-line="i < visible.length - 1 || done || undefined"
          >
            <span class="flex h-5 w-4 shrink-0 items-center justify-center" aria-hidden="true">
              <template v-if="step.kind === 'search'">
                <UIcon v-if="step.icon" :name="step.icon" class="size-4 text-[var(--ths-icon)]" />
                <svg v-else class="size-4 text-[var(--ths-icon)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 12A10 10 0 1 0 12 22" /><path d="M10.2 2.1c-.3 2 1.9 2.6 2.4 4.4.5 1.7 1.2 2.7 2.4 2.7 1.8 0 2.9-2.7 4.6-3.6" /><path d="M2.1 11.3l4.4.9c1.2.2 1.9.9 2 2.1l.4 5.3" /><path d="M19.7 19.7l2 2M20.75 17a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
                </svg>
              </template>
              <span v-else class="ths-node" :data-active="i === activeIndex || undefined" />
            </span>
            <div class="min-w-0 flex-1">
              <span
                class="ths-label block transition-colors duration-300"
                :class="[i === activeIndex ? 'ths-shimmer text-[var(--ths-dim)]' : 'text-[var(--ths-muted)]']"
                :data-text="i === activeIndex ? (step.activeLabel ?? step.label) : undefined"
              >{{ i === activeIndex ? (step.activeLabel ?? step.label) : step.label }}</span>
              <div v-if="step.kind === 'search' && (step.sources?.length || step.moreSources?.length)" class="mt-2 flex flex-wrap gap-1.5 pt-px pb-0.5">
                <component
                  :is="s.href ? 'a' : 'span'"
                  v-for="(s, j) in sourcesOf(step, i)"
                  :key="`${j}-${s.label}`"
                  :href="s.href"
                  :target="s.href ? '_blank' : undefined"
                  :rel="s.href ? 'noopener noreferrer' : undefined"
                  :tabindex="s.href ? undefined : -1"
                  class="ths-chip relative inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-md pr-2 pl-1.5 text-xs leading-4 text-[var(--ths-strong)] outline-none pointer-coarse:h-8"
                  :style="{ animationDelay: `${chipDelay(i, j, step)}ms` }"
                >
                  <span v-if="s.icon" class="ths-tile grid size-3.5 shrink-0 place-items-center overflow-hidden rounded" :data-dark="s.dark || undefined">
                    <UIcon :name="s.icon" class="size-2.5" :style="s.size ? { width: `${s.size}px`, height: `${s.size}px` } : undefined" />
                  </span>
                  <span class="truncate">{{ s.label }}</span>
                  <span v-if="s.href" class="ths-tip pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 rounded-md px-2 py-1 whitespace-nowrap text-[var(--ths-muted)]" role="tooltip">{{ address(s.href) }}</span>
                </component>
                <button
                  v-if="step.moreSources?.length && !moreOpen.has(i)"
                  type="button"
                  class="ths-chip ths-more inline-flex h-[26px] cursor-pointer items-center rounded-md px-2 text-xs leading-4 font-medium text-[var(--ths-muted)] outline-none pointer-coarse:h-8"
                  :style="{ animationDelay: `${120 + (step.sources?.length ?? 0) * 160}ms` }"
                  aria-expanded="false"
                  @click="showMore(i, $event)"
                >
                  +{{ step.moreSources.length }} more
                </button>
              </div>
            </div>
          </li>
          <li v-if="done" class="ths-row relative flex gap-2.5 pb-3">
            <span class="flex h-5 w-4 shrink-0 items-center justify-center" aria-hidden="true">
              <svg class="ths-pop size-4" viewBox="0 0 16 16">
                <circle cx="8" cy="8" r="6.5" fill="var(--ths-blue)" />
                <path class="ths-tick" d="M5.4 8.3l1.75 1.75L10.7 6.4" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" pathLength="1" />
              </svg>
            </span>
            <span class="font-medium text-[var(--ths-strong)]">{{ doneLabel }}</span>
          </li>
        </ol>
      </div>
    </div>
  </div>
</template>

<style>
.ths {
  --ths-strong: rgba(0, 0, 0, 0.88);
  --ths-muted: rgba(0, 0, 0, 0.61);
  --ths-dim: rgba(0, 0, 0, 0.45);
  --ths-faint: rgba(0, 0, 0, 0.27);
  --ths-line: rgba(0, 0, 0, 0.1);
  --ths-blue: rgba(0, 96, 226, 0.765);
  --ths-pixel: rgba(0, 96, 226, 0.765);
  --ths-sheen: #fff;
  --ths-chip: #fff;
  --ths-chip-hover: #f7f7f7;
  --ths-chip-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --ths-tip-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px rgba(0, 0, 0, 0.05);
  --ths-ring: rgba(0, 0, 0, 0.06);
  --ths-icon: rgba(0, 0, 0, 0.447);
  --ths-tip: #fff;
  --ths-tile-ring: rgba(0, 0, 0, 0.1);
}
.dark .ths, [data-theme="dark"] .ths {
  --ths-strong: rgba(255, 255, 255, 0.9);
  --ths-muted: rgba(255, 255, 255, 0.62);
  --ths-dim: rgba(255, 255, 255, 0.46);
  --ths-faint: rgba(255, 255, 255, 0.3);
  --ths-icon: rgba(255, 255, 255, 0.5);
  --ths-line: rgba(255, 255, 255, 0.1);
  --ths-blue: #4fb0fe;
  --ths-pixel: #4fb0fe;
  --ths-sheen: rgba(255, 255, 255, 0.95);
  --ths-chip: #1c1c1e;
  --ths-chip-hover: #242427;
  --ths-chip-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --ths-tip-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6);
  --ths-ring: rgba(255, 255, 255, 0.08);
  --ths-tip: #232326;
  --ths-tile-ring: rgba(255, 255, 255, 0.14);
}

/* Header */
.ths-head:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.ths-done-label { transition: color 160ms ease; }
.ths-head:hover .ths-done-label { color: var(--ths-muted); }
.ths-chev { opacity: 0; transition: opacity 160ms ease; }
.ths-chev svg { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.ths-head:hover .ths-chev, .ths-head:focus-visible .ths-chev, .ths-head[aria-expanded="false"] .ths-chev { opacity: 1; }
.ths-in { animation: ths-in 420ms cubic-bezier(0.22, 1, 0.36, 1); }

/* 3×3 pixel mark */
.ths-mark { grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; }
.ths-mark i { border-radius: 0.75px; background: var(--ths-pixel); animation: ths-pixel 1.2s ease-in-out infinite both; }
.ths-mark[data-done] i { animation: ths-settle 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }

/* Shimmer: a light sweeps over the text */
.ths-shimmer { position: relative; }
.ths-shimmer::after {
  content: attr(data-text);
  position: absolute;
  inset: 0;
  overflow: hidden;
  white-space: nowrap;
  color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--ths-sheen) 50%, transparent 62%) 0 0 / 250% 100% no-repeat;
  -webkit-background-clip: text;
  background-clip: text;
  animation: ths-sweep 1.6s linear infinite;
  pointer-events: none;
}

/* Steps */
.ths-fold { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease; }
.ths-fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
.ths-row { animation: ths-in 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.ths-row[data-line]::before {
  content: "";
  position: absolute;
  top: 22px;
  bottom: 2px;
  left: 7.5px;
  width: 1px;
  background: var(--ths-line);
  transform-origin: top;
  animation: ths-line 520ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ths-node {
  display: block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--ths-faint);
  transition: background-color 300ms ease, border-radius 300ms ease, width 300ms ease, height 300ms ease;
}
.ths-node[data-active] {
  width: 6px;
  height: 6px;
  border-radius: 1.5px;
  background: var(--ths-pixel);
  animation: ths-pulse 1s ease-in-out infinite;
}

/* Sources */
.ths-chip { animation: ths-chip 420ms cubic-bezier(0.22, 1, 0.36, 1) both; transition: background-color 160ms ease, color 160ms ease; }
a.ths-chip, span.ths-chip { background: var(--ths-chip); box-shadow: var(--ths-chip-sh); }
a.ths-chip:hover { background: var(--ths-chip-hover); }
.ths-more { box-shadow: inset 0 0 0 0.5px var(--ths-ring); }
.ths-more:hover { color: var(--ths-strong); background: var(--ths-ring); }
.ths-chip:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.ths-tile { background: #fff; box-shadow: 0 0 0 0.5px var(--ths-tile-ring); color: #000; }
.ths-tile[data-dark] { background: #000; color: #fff; }
.ths-tip {
  background: var(--ths-tip);
  box-shadow: var(--ths-tip-sh);
  opacity: 0;
  transform: translate(-50%, 4px);
  transition: opacity 140ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ths-chip:hover .ths-tip, .ths-chip:focus-visible .ths-tip { opacity: 1; transform: translate(-50%, 0); }

/* Done */
.ths-pop { animation: ths-pop 460ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.ths-tick { stroke-dasharray: 1; animation: ths-draw 360ms cubic-bezier(0.22, 1, 0.36, 1) 180ms both; }

@keyframes ths-in { from { opacity: 0; transform: translateY(6px); filter: blur(3px); } }
@keyframes ths-chip { from { opacity: 0; transform: scale(0.92) translateY(2px); } }
@keyframes ths-line { from { transform: scaleY(0); } }
@keyframes ths-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@keyframes ths-settle { from { opacity: 0.3; transform: scale(0.6); } }
@keyframes ths-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.7); } }
@keyframes ths-sweep { from { background-position: 100% 0; } to { background-position: -50% 0; } }
@keyframes ths-pop { from { transform: scale(0.3); opacity: 0; } }
@keyframes ths-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .ths *, .ths *::before, .ths *::after { animation: none !important; transition: none !important; }
}
</style>
