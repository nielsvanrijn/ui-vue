<script lang="ts">
const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US')
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { axisStep, duration, KIND_ICON, tick } from './inference-trace'
import type { TraceModel, TraceStep } from './inference-trace'

const props = withDefaults(defineProps<{
  model: TraceModel
  steps: TraceStep[]
  /** Ms since the request started – running steps reach up to it */
  now?: number
  /** Length of the time axis in ms – keeps the scale still while the request runs */
  span?: number
  /** When the first token came, in ms */
  firstToken?: number
  /** Tokens generated so far */
  tokens?: number
  /** Tokens per second */
  speed?: number
  /** Read to screen readers as the section's name */
  title?: string
}>(), { title: 'Inference trace' })

defineSlots<{
  /** Replaces the model's logo */
  icon?: () => unknown
}>()

// Duplicates are shown once; bad times are clamped
const clean = computed(() => {
  const seen = new Set<string>()
  return props.steps.filter((s) => {
    if (seen.has(s.id)) return false
    seen.add(s.id)
    return true
  }).map((s) => {
    const start = Number.isFinite(s.start) && s.start > 0 ? s.start : 0
    const end = s.end === undefined ? undefined : Math.max(start, s.end)
    return { ...s, start, end }
  })
})

const now = computed(() => props.now ?? Math.max(0, ...clean.value.map(s => s.end ?? s.start)))
const finished = computed(() => clean.value.length > 0 && clean.value.every(s => s.end !== undefined && s.end <= now.value))
const doneAt = computed(() => Math.max(0, ...clean.value.map(s => s.end ?? 0)))

// Steps that have not started yet don't stretch the axis
const span = computed(() => {
  const reach = Math.max(1, ...clean.value.filter(s => s.start <= now.value).map(s => s.end ?? now.value))
  return Math.max(props.span ?? 0, reach)
})
const step = computed(() => axisStep(span.value))
const ticks = computed(() => {
  const out: number[] = []
  for (let t = 0; t <= span.value + 0.5; t += step.value) out.push(t)
  return out
})
const x = (ms: number) => `${(Math.min(span.value, Math.max(0, ms)) / span.value) * 100}%`

const rows = computed(() => clean.value.map((s) => {
  const waiting = s.start > now.value
  const running = !waiting && (s.end === undefined || s.end > now.value)
  const end = s.end === undefined || running ? now.value : s.end
  const took = end - s.start
  const kind = s.kind ?? 'other'
  const state = waiting ? 'waiting' : running ? `running for ${duration(took)}` : `took ${duration(took)}`
  return {
    ...s,
    kind,
    waiting,
    running,
    left: x(s.start),
    width: `${((Math.min(span.value, end) - Math.min(span.value, s.start)) / span.value) * 100}%`,
    took: waiting ? '–' : duration(took),
    sr: `${s.detail ? `, ${s.detail}` : ''}, started at ${duration(s.start)}, ${state}`,
  }
}))

const badge = computed(() => (finished.value ? `Done in ${duration(doneAt.value)}` : `Generating ${duration(now.value)}`))
// Screen readers hear only the change of state, not every millisecond
const status = computed(() => (finished.value ? badge.value : 'Generating'))
const ftReached = computed(() => props.firstToken !== undefined && props.firstToken <= now.value)
</script>

<template>
  <section
    class="itr @container relative min-w-0 rounded-[14px] bg-default p-4 text-[13px] leading-5 text-muted"
    :aria-label="title"
  >
    <div class="flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-2">
      <span class="itr-tile flex size-[30px] shrink-0 items-center justify-center rounded-lg text-dimmed" aria-hidden="true">
        <slot name="icon">
          <UIcon :name="model.icon ?? 'i-lucide-box'" class="size-4" :style="{ color: model.iconColor }" />
        </slot>
      </span>
      <span class="flex min-w-0 flex-1 basis-40 flex-col">
        <span class="truncate leading-4 font-medium text-highlighted" :title="model.name">{{ model.name }}</span>
        <span v-if="model.detail" class="truncate text-xs leading-4 text-dimmed" :title="model.detail">{{ model.detail }}</span>
      </span>
      <span
        class="itr-badge ml-auto flex h-6 shrink-0 items-center gap-1.5 rounded-[7px] pr-[9px] pl-2 text-xs/5 font-medium tabular-nums"
        :data-done="finished || undefined"
      >
        <UIcon v-if="finished" name="i-lucide-check" class="itr-pop size-3" />
        <UIcon v-else name="i-lucide-loader-circle" class="itr-spin size-3" />
        <span aria-hidden="true">{{ badge }}</span>
        <span class="sr-only" role="status">{{ status }}</span>
      </span>
    </div>

    <div class="mt-5">
      <div class="itr-grid h-[18px]" aria-hidden="true">
        <span class="@max-[420px]:hidden" />
        <span class="relative">
          <span
            v-for="t in ticks"
            :key="t"
            class="itr-faint absolute top-0 text-[11px] leading-[18px] whitespace-nowrap"
            :style="{ left: x(t), transform: t === 0 ? 'translateX(-1px)' : 'translateX(-50%)' }"
          >{{ tick(t) }}</span>
        </span>
        <span class="@max-[420px]:hidden" />
      </div>
      <ul class="relative m-0 list-none p-0">
        <li
          v-for="(r, i) in rows"
          :key="r.id"
          class="itr-grid itr-row min-h-[34px] items-center"
          :data-waiting="r.waiting || undefined"
          :style="{ animationDelay: `${i * 50}ms` }"
        >
          <span class="itr-label flex min-w-0 items-center gap-2">
            <UIcon :name="KIND_ICON[r.kind]" class="itr-ico size-[15px] shrink-0" />
            <span class="truncate text-default" :title="r.label">{{ r.label }}</span>
            <span v-if="r.detail" class="itr-detail truncate text-xs/5 text-dimmed" :title="r.detail">{{ r.detail }}</span>
          </span>
          <span class="itr-track relative h-[34px]" aria-hidden="true">
            <i v-for="t in ticks.slice(1)" :key="t" class="itr-gridline absolute inset-y-0 w-px" :style="{ left: x(t) }" />
            <span
              v-if="!r.waiting"
              class="itr-bar absolute top-1/2 h-2.5 -translate-y-1/2 rounded-[3px]"
              :data-kind="r.kind"
              :data-running="r.running || undefined"
              :style="{ left: r.left, width: r.width, animationDelay: `${120 + i * 50}ms` }"
            />
          </span>
          <span class="itr-took text-right text-xs/5 tabular-nums" :class="r.waiting ? 'text-dimmed' : 'text-default'">{{ r.took }}</span>
          <span class="sr-only">{{ r.sr }}</span>
        </li>
        <li
          v-if="firstToken !== undefined && ftReached"
          class="itr-grid pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <span class="@max-[420px]:hidden" />
          <span class="relative">
            <i class="itr-ft absolute inset-y-0 w-0" :style="{ left: x(firstToken) }" />
          </span>
          <span />
        </li>
      </ul>
    </div>

    <div class="itr-foot mt-5 flex min-h-[42px] flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-3.5 py-[11px]">
      <span class="flex items-center gap-2.5">
        <i class="itr-ft-mark h-3 w-0" aria-hidden="true" />
        <span class="flex gap-1.5"><span class="text-dimmed">First token</span><b class="font-medium text-default tabular-nums">{{ ftReached ? duration(firstToken!) : '–' }}</b></span>
      </span>
      <span class="ml-auto flex items-center gap-4">
        <span class="flex items-center gap-1.5">
          <UIcon name="i-lucide-gauge" class="size-3.5 text-dimmed" />
          <span class="sr-only">Speed</span>
          <b class="font-medium text-default tabular-nums">{{ speed !== undefined && ftReached && tokens ? `${speed.toFixed(1)} tok/s` : '–' }}</b>
        </span>
        <span class="flex gap-1.5"><span class="text-dimmed">Tokens</span><b class="font-medium text-default tabular-nums">{{ fmtInt(tokens ?? 0) }}</b></span>
      </span>
    </div>
  </section>
</template>

<style>
.itr {
  --ui-itr-load: #e8b000;
  --ui-itr-prefill: #0190fe;
  --ui-itr-cache: #9ed5ff;
  --ui-itr-decode: #5fc88a;
  --ui-itr-decode-gap: #a7e1bf;
  --ui-itr-stream: #b7e6ca;
  --ui-itr-other: rgb(0 0 0 / 0.28);
  --ui-itr-first: #0190fe;
  --ui-itr-done: #1e8a4f;
  --ui-text-highlighted: #000;
  --ui-text: rgb(0 0 0 / 0.88);
  --ui-text-muted: rgb(0 0 0 / 0.61);
  --ui-text-dimmed: rgb(0 0 0 / 0.45);
  --ui-bg: #fff;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 2px 4px rgb(0 0 0 / 0.05);
}
.dark .itr {
  --ui-itr-load: #f0c43c;
  --ui-itr-prefill: #4fb0fe;
  --ui-itr-cache: #2563a8;
  --ui-itr-decode: #5fd08f;
  --ui-itr-decode-gap: #2c6a47;
  --ui-itr-stream: #3d6e52;
  --ui-itr-other: rgb(255 255 255 / 0.3);
  --ui-itr-first: #4fb0fe;
  --ui-itr-done: #5fd08f;
  --ui-text-highlighted: #fff;
  --ui-text: rgb(255 255 255 / 0.9);
  --ui-text-muted: rgb(255 255 255 / 0.62);
  --ui-text-dimmed: rgb(255 255 255 / 0.46);
  --ui-bg: #1c1c1e;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  -webkit-font-smoothing: antialiased;
}
.itr-grid { display: grid; grid-template-columns: 168px minmax(0, 1fr) 58px; column-gap: 12px; }
@container (max-width: 520px) {
  .itr-grid { grid-template-columns: 116px minmax(0, 1fr) 52px; }
  .itr-detail { display: none; }
}
@container (max-width: 420px) {
  .itr-grid { grid-template-columns: minmax(0, 1fr) auto; row-gap: 2px; }
  .itr-row { padding-block: 5px; }
  .itr-row .itr-track { grid-column: 1 / -1; grid-row: 2; height: 14px; }
  .itr-row .itr-label { grid-row: 1; }
  .itr-detail { display: inline; }
}
.itr-tile { background: var(--ui-bg); box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 2px 4px rgb(0 0 0 / 0.05); }
.dark .itr-tile { background: #232325; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08); }
.itr-badge { background: rgb(0 0 0 / 0.04); color: var(--ui-text); }
.dark .itr-badge { background: rgb(255 255 255 / 0.06); }
.itr-badge[data-done] { background: color-mix(in srgb, #5fc88a 16%, transparent); color: var(--ui-itr-done); }
.itr-spin { color: var(--ui-itr-first); animation: itr-spin 0.9s linear infinite; }
.itr-pop { animation: itr-pop 320ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.itr-faint { color: rgb(0 0 0 / 0.3); }
.dark .itr-faint { color: rgb(255 255 255 / 0.3); }
.itr-ico { color: var(--ui-text-dimmed); }
.itr-row { animation: itr-up 360ms ease-out backwards; }
.itr-row[data-waiting] .itr-label > * { color: rgb(0 0 0 / 0.3); }
.dark .itr-row[data-waiting] .itr-label > * { color: rgb(255 255 255 / 0.3); }
.itr-gridline { background: rgb(0 0 0 / 0.06); }
.dark .itr-gridline { background: rgb(255 255 255 / 0.07); }
.itr-bar {
  min-width: 2px;
  overflow: hidden;
  transform-origin: left center;
  animation: itr-grow 520ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.itr-bar[data-kind="load"] { background: var(--ui-itr-load); }
.itr-bar[data-kind="prefill"] { background: var(--ui-itr-prefill); }
.itr-bar[data-kind="cache"] { background: var(--ui-itr-cache); }
.itr-bar[data-kind="decode"] { background: repeating-linear-gradient(90deg, var(--ui-itr-decode) 0 3px, var(--ui-itr-decode-gap) 3px 5px); }
.itr-bar[data-kind="stream"] { background: var(--ui-itr-stream); }
.itr-bar[data-kind="tokenize"], .itr-bar[data-kind="other"] { background: var(--ui-itr-other); }
/* A running bar: a sheen runs along it and its leading edge blinks */
.itr-bar[data-running]::before {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.55) 50%, transparent) no-repeat;
  background-size: 60% 100%;
  animation: itr-sheen 1.4s ease-in-out infinite;
}
.itr-bar[data-running]::after {
  content: "";
  position: absolute;
  inset-block: 0;
  right: 0;
  width: 3px;
  background: rgb(255 255 255 / 0.7);
  animation: itr-blink 1s ease-in-out infinite;
}
.dark .itr-bar[data-running]::before { background-image: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.22) 50%, transparent); }
.dark .itr-bar[data-running]::after { background: rgb(255 255 255 / 0.35); }
.itr-ft { border-left: 1px dashed var(--ui-itr-first); transform: translateX(-0.5px); }
.itr-ft-mark { border-left: 1px dashed var(--ui-itr-first); }
.itr-foot { background: rgb(0 0 0 / 0.04); }
.dark .itr-foot { background: rgb(255 255 255 / 0.05); }

@keyframes itr-spin { to { transform: rotate(360deg); } }
@keyframes itr-pop { from { transform: scale(0); } }
@keyframes itr-up { from { opacity: 0; transform: translateY(4px); } }
@keyframes itr-grow { from { transform: scaleX(0); } }
@keyframes itr-sheen { from { background-position: -150% 0; } to { background-position: 250% 0; } }
@keyframes itr-blink { 50% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .itr-row, .itr-bar, .itr-pop, .itr-bar[data-running]::before, .itr-bar[data-running]::after { animation: none; }
  .itr-spin { animation-duration: 3s; }
}
</style>
