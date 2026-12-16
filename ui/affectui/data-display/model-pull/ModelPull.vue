<script lang="ts">
export type PullPhase = 'pulling' | 'verifying' | 'loading' | 'ready' | 'failed'
/** Left out while pulling, it follows from done: nothing yet is queued, part is pulling, all is done */
export type PullLayerStatus = 'queued' | 'pulling' | 'done' | 'checking' | 'verified' | 'failed'
export type PullLayerKind = 'weights' | 'tokenizer' | 'template' | 'license' | 'config'

export interface PullLayer {
  id: string
  label: string
  /** A tag like "1 of 3" */
  part?: string
  kind?: PullLayerKind | string
  digest?: string
  /** Bytes */
  size: number
  /** Bytes in so far */
  done: number
  status?: PullLayerStatus
}

export interface PullModel {
  name: string
  /** Shown before the size – a tag or quantization */
  detail?: string
  /** Iconify name for the maker's logo – or use the logo slot */
  icon?: string
  /** Color of the icon */
  color?: string
}

const KIND_ICON: Record<string, string> = {
  weights: 'i-lucide-layers',
  tokenizer: 'i-lucide-type',
  template: 'i-lucide-braces',
  license: 'i-lucide-file-text',
  config: 'i-lucide-settings-2',
}
const STEPS: { phase: PullPhase, label: string }[] = [
  { phase: 'pulling', label: 'Pull' },
  { phase: 'verifying', label: 'Verify' },
  { phase: 'loading', label: 'Load' },
  { phase: 'ready', label: 'Ready' },
]
const BADGE: Record<PullPhase, string> = { pulling: 'Pulling', verifying: 'Verifying', loading: 'Loading', ready: 'Ready', failed: 'Failed' }

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']
function unitOf(n: number) {
  let u = 0
  while (n >= 1000 && u < UNITS.length - 1) {
    n /= 1000
    u++
  }
  return u
}
function num(v: number, keepDecimal = false) {
  if (v >= 100) return String(Math.round(v))
  const r = Math.round(v * 10) / 10
  return keepDecimal || !Number.isInteger(r) ? r.toFixed(1) : String(r)
}
function bytes(n: number) {
  const u = unitOf(n)
  return `${num(n / 1000 ** u)} ${UNITS[u]}`
}
/** "1.2 / 1.6 GB" in one unit, "872 MB / 1.6 GB" across two */
function progress(done: number, size: number) {
  const u = unitOf(size)
  const du = unitOf(done)
  if (u === du) return `${num(done / 1000 ** u, size / 1000 ** u < 100)} / ${bytes(size)}`
  return `${bytes(done)} / ${bytes(size)}`
}
function clock(s: number) {
  const t = Math.max(0, Math.round(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'

export interface ModelPullProps {
  model: PullModel
  layers: PullLayer[]
  phase: PullPhase
  /** Bytes per second, shown while pulling */
  speed?: number
  /** Seconds left, shown while pulling */
  eta?: number
  /** 0–1, while loading */
  loaded?: number
  error?: string
  /** Shows a Run button once the model is ready */
  onRun?: () => void
  /** Shows a Retry button when the pull failed */
  onRetry?: () => void
  /** Read to screen readers as the section's name */
  title?: string
}

const props = withDefaults(defineProps<ModelPullProps>(), { error: 'Download stopped', title: 'Model pull' })
defineSlots<{
  /** The maker's logo */
  logo?: () => unknown
}>()

const uid = useId()

const rows = computed(() => {
  const seen = new Set<string>()
  return props.layers.filter((l) => {
    if (seen.has(l.id)) return false
    seen.add(l.id)
    return true
  }).map((l) => {
    const size = Math.max(0, Number(l.size) || 0)
    const done = Math.min(size, Math.max(0, Number(l.done) || 0))
    const status: PullLayerStatus = l.status ?? (done >= size && size > 0 ? 'done' : done > 0 ? 'pulling' : 'queued')
    const kind = l.kind ?? 'weights'
    return { ...l, size, done, status, kind, pct: size ? done / size : 0 }
  })
})

const total = computed(() => rows.value.reduce((n, r) => n + r.size, 0))
const got = computed(() => rows.value.reduce((n, r) => n + r.done, 0))
const pct = computed(() => (total.value ? Math.floor((got.value / total.value) * 100) : 0))
const checked = computed(() => rows.value.filter(r => r.status === 'verified').length)
const loadedPct = computed(() => Math.round(Math.min(1, Math.max(0, props.loaded ?? 0)) * 100))

const badge = computed(() => {
  if (props.phase === 'pulling') return `Pulling ${pct.value}%`
  if (props.phase === 'loading') return `Loading ${loadedPct.value}%`
  return BADGE[props.phase]
})
// The live region hears the phase, not every percent
const spoken = computed(() => BADGE[props.phase])

const stepIndex = computed(() => (props.phase === 'failed' ? -1 : STEPS.findIndex(s => s.phase === props.phase)))

function layerLabel(r: (typeof rows.value)[number]) {
  const name = [r.label, r.part].filter(Boolean).join(' ')
  const state = r.status === 'verified'
    ? 'checked'
    : r.status === 'checking'
      ? 'checking'
      : r.status === 'failed'
        ? 'failed'
        : r.status === 'done'
          ? `done, ${bytes(r.size)}`
          : r.status === 'queued' ? `queued, ${bytes(r.size)}` : `${progress(r.done, r.size)}, ${Math.round(r.pct * 100)}%`
  return `${name}: ${state}`
}
const isWeights = (k: string) => k === 'weights'
</script>

<template>
  <section class="mpl @container w-full min-w-0 rounded-xl bg-default p-5 text-[13px]/5 text-default ring ring-default" :aria-labelledby="`${uid}-t`">
    <h3 :id="`${uid}-t`" class="sr-only">
      {{ title }}
    </h3>

    <header class="flex items-center gap-3">
      <span class="mpl-logo" aria-hidden="true">
        <slot name="logo">
          <UIcon v-if="model.icon" :name="model.icon" class="size-4" :style="{ color: model.color }" />
          <span v-else class="text-xs font-medium text-highlighted">{{ model.name.charAt(0) }}</span>
        </slot>
      </span>
      <div class="min-w-0 flex-1">
        <p class="m-0 truncate text-[13px] leading-4 font-medium text-highlighted" :title="model.name">
          {{ model.name }}
        </p>
        <p class="m-0 truncate text-xs text-muted">
          {{ [model.detail, bytes(total)].filter(Boolean).join(' · ') }}
        </p>
      </div>
      <span :key="phase" class="mpl-badge" :data-phase="phase">
        <span v-if="phase === 'ready'" class="mpl-pop inline-flex"><UIcon name="i-lucide-check" class="size-3.5" aria-hidden="true" /></span>
        <UIcon v-else-if="phase === 'failed'" name="i-lucide-circle-alert" class="size-3.5" aria-hidden="true" />
        <span v-else class="mpl-spin" aria-hidden="true" />
        <span class="tabular-nums" aria-hidden="true">{{ badge }}</span>
        <span class="sr-only" role="status" aria-live="polite">{{ spoken }}</span>
      </span>
    </header>

    <ul class="mpl-layers m-0 mt-4 list-none p-0">
      <li
        v-for="(r, i) in rows"
        :key="r.id"
        class="mpl-layer"
        :data-status="r.status"
        :data-dim="(phase === 'verifying' && r.status === 'done') || r.status === 'queued' || undefined"
        :style="{ animationDelay: `${i * 45}ms` }"
        :aria-label="layerLabel(r)"
      >
        <span class="mpl-name" aria-hidden="true">
          <UIcon :name="KIND_ICON[r.kind] ?? 'i-lucide-file'" class="size-3.5 shrink-0 text-muted" />
          <span class="truncate" :title="r.label">{{ r.label }}</span>
          <span v-if="r.part" class="mpl-part">{{ r.part }}</span>
          <span v-if="r.digest" class="mpl-digest truncate">{{ r.digest }}</span>
        </span>
        <span class="mpl-track" :data-kind="r.status === 'failed' ? 'failed' : isWeights(r.kind) ? 'weights' : 'other'" aria-hidden="true">
          <span class="mpl-fill" :style="{ width: `${r.pct * 100}%` }" />
        </span>
        <span class="mpl-size tabular-nums" aria-hidden="true">
          {{ r.status === 'pulling' ? progress(r.done, r.size) : bytes(r.size) }}
        </span>
        <span class="mpl-mark" aria-hidden="true">
          <span v-if="r.status === 'checking'" class="mpl-spin" />
          <UIcon v-else-if="r.status === 'failed'" name="i-lucide-x" class="mpl-pop size-3.5 text-error" />
          <UIcon v-else-if="r.status === 'verified' || (r.status === 'done' && phase === 'pulling')" name="i-lucide-check" class="mpl-pop mpl-ok size-3.5" />
        </span>
      </li>
    </ul>

    <footer class="mpl-foot">
      <ol class="mpl-steps" aria-label="Steps">
        <li
          v-for="(s, i) in STEPS"
          :key="s.phase"
          :aria-current="i === stepIndex ? 'step' : undefined"
          :data-state="i < stepIndex || (phase === 'ready' && i === stepIndex) ? 'done' : i === stepIndex ? 'now' : 'next'"
        >
          <UIcon v-if="i < stepIndex || (phase === 'ready' && i === stepIndex)" name="i-lucide-check" class="size-3 shrink-0" aria-hidden="true" />
          <span v-else-if="i === stepIndex" class="mpl-spin" aria-hidden="true" />
          <span class="mpl-step-label">{{ s.label }}</span>
        </li>
      </ol>
      <div class="ms-auto flex min-w-0 items-center gap-2.5">
        <template v-if="phase === 'pulling'">
          <span v-if="speed != null" class="text-highlighted tabular-nums">{{ bytes(speed) }}/s</span>
          <span v-if="eta != null" class="text-muted tabular-nums">{{ clock(eta) }} left</span>
        </template>
        <span v-else-if="phase === 'verifying'" class="truncate text-muted tabular-nums">Checked {{ checked }} of {{ rows.length }}…</span>
        <template v-else-if="phase === 'loading'">
          <span class="truncate text-muted">Into memory</span>
          <span class="mpl-load" role="progressbar" aria-label="Loaded into memory" :aria-valuenow="loadedPct" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${loadedPct}%` }" /></span>
        </template>
        <UButton v-else-if="phase === 'ready' && onRun" class="mpl-pop" label="Run" icon="i-lucide-play" color="neutral" size="xs" @click="onRun" />
        <template v-else-if="phase === 'failed'">
          <span class="truncate text-error">{{ error }}</span>
          <UButton v-if="onRetry" label="Retry" icon="i-lucide-rotate-ccw" color="neutral" variant="outline" size="xs" @click="onRetry" />
        </template>
      </div>
    </footer>
  </section>
</template>

<style>
.mpl {
  --mpl-weights: #0a8cff;
  --mpl-weights-sheen: #9dd0ff;
  --mpl-other: #5ec88a;
  --mpl-failed: #ef4444;
  --mpl-ok: #16a34a;
  --mpl-track: #f1f1f1;
}
.dark .mpl,
[data-theme='dark'] .mpl {
  --mpl-weights: #0a8cff;
  --mpl-weights-sheen: #8cc6ff;
  --mpl-other: #74d39b;
  --mpl-ok: #74d39b;
  --mpl-track: #2a2a2d;
}
.mpl-logo {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 1.875rem;
  height: 1.875rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}
.dark .mpl-logo { background: var(--ui-bg-muted); }
.mpl-badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
  height: 1.5rem;
  padding: 0 0.5625rem;
  border-radius: 0.5rem;
  background: var(--ui-bg-elevated);
  font-size: 12px;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.mpl-badge[data-phase='ready'] {
  gap: 0.3125rem;
  background: color-mix(in oklab, #22c55e 14%, transparent);
  color: #15803d;
  animation: mpl-pop 320ms cubic-bezier(0.22, 1.4, 0.36, 1);
}
.dark .mpl-badge[data-phase='ready'] { color: #6fd398; }
.mpl-badge[data-phase='failed'] { background: color-mix(in oklab, var(--ui-error) 12%, transparent); color: var(--ui-error); }

.mpl-spin {
  display: inline-block;
  flex-shrink: 0;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 999px;
  border: 1.5px solid color-mix(in oklab, var(--mpl-weights) 22%, transparent);
  border-top-color: var(--mpl-weights);
  animation: mpl-spin 800ms linear infinite;
}

.mpl-layer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 9.5rem 6.5rem 1rem;
  align-items: center;
  gap: 0 0.5rem;
  height: 2rem;
  animation: mpl-up 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
  transition: opacity 200ms ease;
}
.mpl-name {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.625rem;
  color: var(--ui-text-highlighted);
  font-size: 13px;
}
.mpl-layer[data-dim] .mpl-name,
.mpl-layer[data-dim] .mpl-size { color: var(--ui-text-dimmed); }
.mpl-layer[data-dim] .mpl-name .iconify { opacity: 0.6; }
.mpl-part {
  flex-shrink: 0;
  margin-inline-start: -0.25rem;
  padding: 0 0.3125rem;
  border-radius: 0.3125rem;
  background: var(--ui-bg-elevated);
  font-size: 11.5px;
  line-height: 1.125rem;
  color: var(--ui-text-muted);
}
.mpl-digest { display: none; font-family: var(--font-mono, ui-monospace, monospace); font-size: 11.5px; color: var(--ui-text-dimmed); }
.mpl-track {
  position: relative;
  height: 5px;
  border-radius: 999px;
  background: var(--mpl-track);
  overflow: hidden;
}
.mpl-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: inherit;
  background: var(--mpl-other);
  transition: width 500ms linear;
}
.mpl-track[data-kind='weights'] .mpl-fill { background: var(--mpl-weights); }
.mpl-track[data-kind='failed'] .mpl-fill { background: var(--mpl-failed); }
/* A sheen runs along a bar while it downloads */
.mpl-layer[data-status='pulling'] .mpl-fill {
  background-image: linear-gradient(90deg, transparent 0%, var(--mpl-weights-sheen) 50%, transparent 100%);
  background-size: 60px 100%;
  background-repeat: no-repeat;
  animation: mpl-sheen 1.4s linear infinite;
}
.mpl-layer[data-status='checking'] .mpl-track::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.75), transparent);
  background-size: 40% 100%;
  background-repeat: no-repeat;
  animation: mpl-pass 700ms ease-in-out infinite;
}
.mpl-size {
  text-align: end;
  white-space: nowrap;
  font-size: 12px;
  color: var(--ui-text-muted);
}
.mpl-layer[data-status='pulling'] .mpl-size { color: var(--ui-text-highlighted); }
.mpl-mark { display: grid; place-items: center; }
.mpl-ok { color: var(--mpl-ok); }

.mpl-foot {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-height: 2.625rem;
  margin-top: 1.25rem;
  padding: 0.375rem 0.75rem;
  border-radius: 0.625rem;
  background: var(--ui-bg-elevated);
  font-size: 13px;
}
.dark .mpl-foot { background: var(--ui-bg-elevated); }
.mpl-steps { display: flex; align-items: center; gap: 0.875rem; margin: 0; padding: 0; list-style: none; }
.mpl-steps li { display: inline-flex; align-items: center; gap: 0.375rem; font-size: 12.5px; color: var(--ui-text-dimmed); }
.mpl-steps li[data-state='now'] { color: var(--ui-text-highlighted); font-weight: 500; }
.mpl-steps li[data-state='done'] { color: var(--ui-text-muted); }
.mpl-steps li[data-state='done'] .iconify { color: var(--ui-text-dimmed); }
.mpl-load {
  position: relative;
  width: 3.25rem;
  height: 4px;
  border-radius: 999px;
  background: var(--mpl-track);
  overflow: hidden;
}
.dark .mpl-load { background: var(--ui-bg-accented); }
.mpl-load > span { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--mpl-weights); transition: width 300ms ease; }
.mpl-pop { animation: mpl-pop 320ms cubic-bezier(0.22, 1.4, 0.36, 1); }

@keyframes mpl-spin { to { transform: rotate(360deg); } }
@keyframes mpl-up { from { opacity: 0; transform: translateY(4px); } }
@keyframes mpl-pop { from { opacity: 0; transform: scale(0.6); } }
@keyframes mpl-sheen { from { background-position: -60px 0; } to { background-position: calc(100% + 60px) 0; } }
@keyframes mpl-pass { from { background-position: -100% 0; } to { background-position: 200% 0; } }

@container (min-width: 600px) {
  .mpl-digest { display: block; }
}
@container (max-width: 460px) {
  .mpl-layer {
    grid-template-columns: minmax(0, 1fr) auto 1rem;
    grid-template-areas: 'name size mark' 'bar bar bar';
    height: auto;
    padding: 0.3125rem 0;
    row-gap: 0.375rem;
  }
  .mpl-name { grid-area: name; }
  .mpl-track { grid-area: bar; }
  .mpl-size { grid-area: size; }
  .mpl-mark { grid-area: mark; }
}
@container (max-width: 380px) {
  .mpl-steps li:not([aria-current]) { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .mpl-layer, .mpl-pop, .mpl-badge { animation: none !important; }
  .mpl-fill { transition: none !important; animation: none !important; }
  .mpl-track::after { display: none; }
  .mpl-spin { animation-duration: 2.4s; }
}
</style>
