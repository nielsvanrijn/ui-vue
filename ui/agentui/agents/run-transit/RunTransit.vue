<script lang="ts">
export type TransitStatus = 'running' | 'paused' | 'done' | 'failed'
export interface TransitPlace { code: string, label?: string }
export interface TransitAgent { id: string, name: string }

/** ms → "14m 06s", "57s", "1h 02m" */
export function formatSpan(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

const clamp01 = (n: number | undefined) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n!)) : 0)
const safeMs = (n: number | undefined) => (Number.isFinite(n) && n! > 0 ? n! : undefined)
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'

export interface RunTransitProps {
  from: TransitPlace
  to: TransitPlace
  /** 0 to 1 */
  progress: number
  /** Time left in ms – shown in the pill while it runs */
  eta?: number
  /** How long it took in ms – shown in the pill once it's done */
  took?: number
  status?: TransitStatus
  /** Its id picks the pixel mark that rides at the head of the bar */
  agent?: TransitAgent
  title?: string
  /** Iconify name of the mark before the title */
  icon?: string
  actionLabel?: string
  /** Shows the button on the top right */
  onAction?: () => void
}

const props = withDefaults(defineProps<RunTransitProps>(), {
  eta: undefined,
  took: undefined,
  status: 'running',
  agent: undefined,
  title: 'Run Transit',
  icon: undefined,
  actionLabel: 'Open',
  onAction: undefined,
})
defineSlots<{ icon?: () => unknown }>()

const uid = useId()
const p = computed(() => (props.status === 'done' ? 1 : clamp01(props.progress)))
// Never less than the round head, yet different at every step: the scale must restart its glide whenever the slide does
const scale = computed(() => Math.max(p.value, 0.05 + p.value / 1000))
const pct = computed(() => Math.round(p.value * 100))

const pill = computed(() => {
  const eta = safeMs(props.eta)
  switch (props.status) {
    case 'done': return { word: 'Done', value: props.took !== undefined ? formatSpan(safeMs(props.took) ?? 0) : '' }
    case 'failed': return { word: 'Failed', value: `${pct.value}%` }
    case 'paused': return { word: 'Paused', value: eta !== undefined ? formatSpan(eta) : `${pct.value}%` }
    default: return { word: 'ETA', value: eta !== undefined ? formatSpan(eta) : `${pct.value}%` }
  }
})

const label = computed(() => {
  const who = props.agent ? `${props.agent.name}: ` : ''
  const route = `${props.from.code} to ${props.to.code}`
  const eta = safeMs(props.eta)
  if (props.status === 'done') return `${who}${route}, done${props.took !== undefined ? ` in ${formatSpan(safeMs(props.took) ?? 0)}` : ''}`
  if (props.status === 'failed') return `${who}${route}, failed at ${pct.value}%`
  const left = eta !== undefined ? `, ${formatSpan(eta)} left` : ''
  return `${who}${route}, ${pct.value}%${props.status === 'paused' ? ', paused' : ''}${left}`
})
</script>

<template>
  <section class="rtx @container w-full min-w-0 rounded-xl p-0.5" :data-status="status" :aria-labelledby="`${uid}-t`">
    <header class="flex h-12 items-center gap-2.5 ps-3 pe-2.5">
      <span class="rtx-raised grid size-7 shrink-0 place-items-center rounded-lg rtx-icon">
        <slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-4" />
          <svg v-else class="size-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M5.5 12.5H10a2.25 2.25 0 0 0 0-4.5H6a2.25 2.25 0 0 1 0-4.5h4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".55" />
            <circle cx="3.5" cy="12.5" r="2" fill="currentColor" />
            <circle cx="12.5" cy="3.5" r="2" fill="currentColor" />
          </svg>
        </slot>
      </span>
      <h3 :id="`${uid}-t`" class="rtx-strong m-0 min-w-0 flex-1 truncate text-[14px] leading-5 font-medium" :title="title">{{ title }}</h3>
      <button
        v-if="onAction"
        type="button"
        class="rtx-raised rtx-btn rtx-strong inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md ps-2.5 pe-2 text-[13px] font-medium"
        @click="onAction()"
      >
        {{ actionLabel }}
        <svg class="rtx-arrow rtx-muted size-3.5 rtl:-scale-x-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M15 7l5 5-5 5" /></svg>
      </button>
    </header>

    <div class="rtx-panel rounded-[10px]">
      <div class="flex items-center gap-3.5">
        <span class="flex min-w-0 flex-col">
          <span class="rtx-name rtx-strong truncate font-medium" :title="from.code">{{ from.code }}</span>
          <span v-if="from.label" class="rtx-muted truncate text-[12px] leading-4" :title="from.label">{{ from.label }}</span>
        </span>
        <span class="rtx-route relative flex h-6 min-w-12 flex-1 shrink-0 items-center justify-center px-3.5" aria-hidden="true">
          <span :key="status" class="rtx-pill rtx-raised relative z-1 inline-flex h-[22px] items-center gap-1 rounded-md px-2 text-[10px] leading-4 font-medium whitespace-nowrap uppercase">
            {{ pill.word }}<template v-if="pill.value"><span class="rtx-dot">·</span><b class="rtx-value font-medium tabular-nums">{{ pill.value }}</b></template>
          </span>
        </span>
        <span class="flex min-w-0 flex-col items-end text-end">
          <span class="rtx-name rtx-strong max-w-full truncate font-medium" :title="to.code">{{ to.code }}</span>
          <span v-if="to.label" class="rtx-muted max-w-full truncate text-[12px] leading-4" :title="to.label">{{ to.label }}</span>
        </span>
      </div>

      <div
        class="rtx-track relative mt-[18px] h-[22px] rounded-full"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="pct"
        :aria-valuetext="`${pct}%`"
        :aria-label="label"
      >
        <!-- Track-wide layers that slide and scale to the fill's width, so the glide needs no layout -->
        <span class="rtx-fill absolute inset-0" :style="{ '--rtx-w': `max(22px, ${p * 100}%)`, '--rtx-p': scale }">
          <span class="rtx-glow-start absolute" />
          <span class="rtx-glow-end absolute"><span class="rtx-slide absolute rounded-full" /></span>
          <span class="rtx-cut absolute inset-0 overflow-hidden rounded-full">
            <span class="rtx-slide rtx-body absolute inset-0 overflow-hidden rounded-full">
              <span class="rtx-stay absolute inset-0"><span class="rtx-scale absolute inset-0 overflow-hidden"><span class="rtx-paint absolute inset-y-0 left-0" /></span></span>
              <span class="rtx-head absolute inset-y-0 end-0 grid w-[22px] place-items-center text-white">
                <PixelMark :cells="rolledPattern(agent?.id || 'agent', true)" :size="12" :cell="2.5" :gap="1" :radius="0.6" :twinkle="status === 'running'" :dim="0.25" transition="opacity 240ms ease" class="relative" />
              </span>
            </span>
          </span>
        </span>
      </div>
    </div>
  </section>
</template>

<style>
.rtx {
  --ui-rtx-from: #14b3f0;
  --ui-rtx-to: #0190fe;
  --ui-rtx-end: #a651f0;
  --ui-rtx-pink: #ee3e9e;
  --ui-rtx-green: rgb(0 125 46 / 0.88);
  --ui-rtx-icon: #14b3f0;
  --ui-rtx-glow: rgb(1 144 254 / 0.55);
  --ui-rtx-fg: #000;
  --ui-rtx-dim: rgb(0 0 0 / 0.45);
  --ui-rtx-pill: rgb(0 0 0 / 0.88);
  --ui-rtx-faint: rgb(0 0 0 / 0.27);
  --ui-rtx-line: rgb(0 0 0 / 0.06);
  --ui-rtx-raised: #fff;
  --ui-rtx-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-rtx-hover: #f5f5f5;
  --ui-rtx-ring: rgb(0 96 226 / 0.7);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: rgb(0 0 0 / 0.61);
  background: rgb(0 0 0 / 0.02);
  box-shadow: inset 0 0 0 0.5px var(--ui-rtx-line);
}
.dark .rtx, [data-theme="dark"] .rtx {
  --ui-rtx-from: #2a9fd0;
  --ui-rtx-to: #2f9bff;
  --ui-rtx-end: #b77cf5;
  --ui-rtx-pink: #f45cae;
  --ui-rtx-green: #5fc88a;
  --ui-rtx-icon: #3cc2f4;
  --ui-rtx-glow: rgb(47 155 255 / 0.55);
  --ui-rtx-fg: #fff;
  --ui-rtx-dim: rgb(255 255 255 / 0.45);
  --ui-rtx-pill: rgb(255 255 255 / 0.9);
  --ui-rtx-faint: rgb(255 255 255 / 0.28);
  --ui-rtx-line: rgb(255 255 255 / 0.08);
  --ui-rtx-raised: #1c1c1f;
  --ui-rtx-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-rtx-hover: #252528;
  --ui-rtx-ring: rgb(77 141 255 / 0.8);
  color: rgb(255 255 255 / 0.62);
  background: rgb(255 255 255 / 0.024);
}
.rtx-strong { color: var(--ui-rtx-fg); }
.rtx-muted { color: var(--ui-rtx-dim); }
.rtx-icon { color: var(--ui-rtx-icon); }
.rtx-raised, .rtx-panel { background: var(--ui-rtx-raised); box-shadow: var(--ui-rtx-raise); }
.rtx-panel { padding: 35px 18px; }
.rtx-name { font-size: 18px; line-height: 24px; letter-spacing: -0.2px; }
.rtx-btn { cursor: pointer; transition: background-color 160ms; }
.rtx-arrow { transition: transform 200ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.rtx-btn:hover .rtx-arrow { transform: translateX(2px); }
.rtx-btn:hover { background: var(--ui-rtx-hover); }
.rtx-btn:focus-visible { outline: 2px solid var(--ui-rtx-ring); outline-offset: 2px; }

.rtx-route::before {
  content: "";
  position: absolute;
  inset-inline: 0;
  top: 50%;
  height: 0.5px;
  background: linear-gradient(90deg, transparent, var(--ui-rtx-faint) 30%, var(--ui-rtx-faint) 70%, transparent);
}
.rtx-pill { color: var(--ui-rtx-pill); letter-spacing: 0.5px; animation: rtx-in 260ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.rtx-dot { color: var(--ui-rtx-faint); }
.rtx-value { color: var(--ui-rtx-pink); }
.rtx[data-status="done"] .rtx-value { color: var(--ui-rtx-green); }
.rtx[data-status="paused"] .rtx-value { color: var(--ui-rtx-dim); }
@keyframes rtx-in { from { opacity: 0; transform: translateY(4px); } }

.rtx-track {
  background: color-mix(in oklab, var(--ui-rtx-fg) 3.5%, transparent);
  box-shadow: inset 0 0 0 0.5px var(--ui-rtx-line);
}
.dark .rtx-track, [data-theme="dark"] .rtx-track { background: rgb(255 255 255 / 0.05); }
.rtx-fill { --rtx-from: var(--ui-rtx-from); transition: filter 300ms ease; }
.rtx-slide { transform: translateX(calc(var(--rtx-w) - 100%)); }
.rtx-stay { transform: translateX(calc(100% - var(--rtx-w))); }
.rtx-scale { transform: scaleX(var(--rtx-p)); transform-origin: 0 50%; }
.rtx-slide, .rtx-stay, .rtx-scale { transition: transform 900ms cubic-bezier(0.32, 0.72, 0.24, 1); }
[dir="rtl"] .rtx-slide { transform: translateX(calc(100% - var(--rtx-w))); }
[dir="rtl"] .rtx-stay { transform: none; }
.rtx-body { background: var(--rtx-from); }
.rtx-paint {
  /* The size follows the target progress, so the gradient ends at the track's end */
  width: calc(100% / var(--rtx-p));
  background: linear-gradient(90deg, var(--rtx-from), var(--ui-rtx-to) 55%, var(--ui-rtx-end));
}
.rtx-body::after, .rtx-cut::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.06);
}
.rtx-cut::after { clip-path: inset(0 calc(100% - 11px) 0 0); }
[dir="rtl"] .rtx-cut::after { clip-path: inset(0 0 0 calc(100% - 11px)); }
/* The glow in two parts: the round start stays, the rest slides along */
.rtx-glow-start {
  inset-block: 0;
  inset-inline-start: 0;
  width: min(44px, var(--rtx-w));
  border-radius: 11px;
  clip-path: inset(-14px calc(100% - 11px) -14px -14px);
}
.rtx-glow-end { inset: -14px; overflow: hidden; clip-path: inset(0 0 0 25px); }
.rtx-glow-end > .rtx-slide { inset: 14px; }
[dir="rtl"] .rtx-glow-start { clip-path: inset(-14px -14px -14px calc(100% - 11px)); }
[dir="rtl"] .rtx-glow-end { clip-path: inset(0 25px 0 0); }
.rtx-glow-start, .rtx-glow-end > .rtx-slide { box-shadow: 0 0 12px -2px var(--ui-rtx-glow); }
.rtx-glow-start { transition: box-shadow 300ms ease; }
.rtx-glow-end > .rtx-slide { transition: transform 900ms cubic-bezier(0.32, 0.72, 0.24, 1), box-shadow 300ms ease; }
.rtx-scale::before {
  content: "";
  position: absolute;
  inset-block: 0;
  left: 0;
  z-index: 1;
  width: 220%;
  background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.45) 50%, transparent 70%);
  animation: rtx-sweep 2.2s linear infinite;
}
.rtx:not([data-status="running"]) .rtx-scale::before { display: none; }
@keyframes rtx-sweep { from { transform: translateX(-65.4545%); } to { transform: translateX(65.4545%); } }
.rtx[data-status="failed"] .rtx-fill { --rtx-from: #f06bb3; --ui-rtx-glow: color-mix(in oklab, var(--ui-rtx-pink) 55%, transparent); }
.rtx[data-status="failed"] .rtx-paint { background-image: linear-gradient(90deg, #f06bb3, var(--ui-rtx-pink)); }
.rtx[data-status="paused"] .rtx-fill { --ui-rtx-glow: transparent; filter: saturate(0.55); }
.rtx-head::before {
  content: "";
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.22);
  animation: rtx-glow 1.6s ease-in-out infinite;
}
.rtx:not([data-status="running"]) .rtx-head::before { animation: none; opacity: 0; }
@keyframes rtx-glow { 0%, 100% { opacity: 0.4; transform: scale(0.85); } 50% { opacity: 1; transform: scale(1.1); } }

@container (max-width: 360px) {
  .rtx-panel { padding: 24px 14px; }
  .rtx-name { font-size: 15px; line-height: 20px; }
  .rtx-route { padding-inline: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .rtx-pill, .rtx-scale::before, .rtx-head::before { animation: none; }
  .rtx-fill, .rtx-slide, .rtx-stay, .rtx-scale, .rtx-glow-start, .rtx-glow-end > .rtx-slide { transition: none; }
}
</style>
