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
function num(v: number) {
  if (v >= 100) return String(Math.round(v))
  const r = Math.round(v * 10) / 10
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}
function bytes(n: number) {
  const u = unitOf(n)
  return `${num(n / 1000 ** u)} ${UNITS[u]}`
}
/** "1.2 / 1.6 GB" in one unit (as many decimals as the size), "872 MB / 1.6 GB" across two (whole numbers) */
function progress(done: number, size: number) {
  const u = unitOf(size)
  const du = unitOf(done)
  if (du !== u) return `${Math.round(done / 1000 ** du)} ${UNITS[du]} / ${bytes(size)}`
  const total = num(size / 1000 ** u)
  const v = done / 1000 ** u
  return `${total.includes('.') ? v.toFixed(1) : String(Math.round(v))} / ${total} ${UNITS[u]}`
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

/** Rows not yet checked while verifying sit back like queued ones */
function dimmed(status: PullLayerStatus) {
  return status === 'queued' || (props.phase === 'verifying' && status === 'done')
}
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
</script>

<template>
  <section class="mpl @container" :aria-labelledby="`${uid}-t`">
    <h3 :id="`${uid}-t`" class="sr-only">
      {{ title }}
    </h3>

    <header class="mpl-head">
      <span class="mpl-logo" aria-hidden="true">
        <slot name="logo">
          <UIcon v-if="model.icon" :name="model.icon" class="size-4" :style="{ color: model.color }" />
          <span v-else class="text-xs font-medium">{{ model.name.charAt(0) }}</span>
        </slot>
      </span>
      <span class="mpl-title">
        <span class="mpl-name-main" :title="model.name">{{ model.name }}</span>
        <span class="mpl-sub">{{ [model.detail, bytes(total)].filter(Boolean).join(' · ') }}</span>
      </span>
      <span class="mpl-badge" :data-phase="phase">
        <UIcon v-if="phase === 'ready'" name="i-lucide-check" mode="svg" class="mpl-pop mpl-badge-ok" aria-hidden="true" />
        <UIcon v-else-if="phase === 'failed'" name="i-lucide-circle-alert" class="size-3.5" aria-hidden="true" />
        <svg v-else class="mpl-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-opacity="0.2" stroke-width="1.6" /><path d="M8 2.5A5.5 5.5 0 0 1 13.5 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
        <span aria-hidden="true">{{ badge }}</span>
        <span class="sr-only" role="status" aria-live="polite">{{ spoken }}</span>
      </span>
    </header>

    <ul class="mpl-layers">
      <li
        v-for="(r, i) in rows"
        :key="r.id"
        class="mpl-layer"
        :data-status="r.status"
        :data-dim="dimmed(r.status) || undefined"
        :style="{ animationDelay: `${i * 50}ms` }"
        :aria-label="layerLabel(r)"
      >
        <UIcon :name="KIND_ICON[r.kind] ?? 'i-lucide-file'" mode="svg" class="mpl-kind" aria-hidden="true" />
        <span class="mpl-label" aria-hidden="true">
          <span class="mpl-label-text" :title="r.label">{{ r.label }}</span>
          <span v-if="r.part" class="mpl-part">{{ r.part }}</span>
          <span v-if="r.digest" class="mpl-digest">{{ r.digest }}</span>
        </span>
        <span class="mpl-track" aria-hidden="true">
          <span class="mpl-fill" :data-kind="r.status === 'failed' ? 'failed' : r.kind === 'weights' ? 'weights' : 'other'" :style="{ width: `${r.pct * 100}%` }" />
        </span>
        <span class="mpl-size" aria-hidden="true">
          {{ r.status === 'pulling' ? progress(r.done, r.size) : bytes(r.size) }}
        </span>
        <span class="mpl-mark" aria-hidden="true">
          <svg v-if="r.status === 'checking'" class="mpl-spin" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-opacity="0.2" stroke-width="1.6" /><path d="M8 2.5A5.5 5.5 0 0 1 13.5 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
          <UIcon v-else-if="r.status === 'failed'" name="i-lucide-x" class="mpl-pop mpl-x" />
          <UIcon v-else-if="r.status === 'verified' || (r.status === 'done' && phase !== 'verifying')" name="i-lucide-check" mode="svg" class="mpl-pop mpl-ok" />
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
          <UIcon v-if="i < stepIndex || (phase === 'ready' && i === stepIndex)" name="i-lucide-check" mode="svg" class="mpl-pop mpl-step-ok" aria-hidden="true" />
          <svg v-else-if="i === stepIndex" class="mpl-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-opacity="0.2" stroke-width="1.6" /><path d="M8 2.5A5.5 5.5 0 0 1 13.5 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
          <span class="mpl-step-label">{{ s.label }}</span>
        </li>
      </ol>
      <div class="mpl-info" :data-phase="phase">
        <template v-if="phase === 'pulling'">
          <span v-if="speed != null">{{ bytes(speed) }}/s</span>
          <span v-if="eta != null" class="mpl-muted">{{ clock(eta) }} left</span>
        </template>
        <span v-else-if="phase === 'verifying'" class="mpl-muted truncate">Checked {{ checked }} of {{ rows.length }}{{ checked < rows.length ? '…' : '' }}</span>
        <template v-else-if="phase === 'loading'">
          <span class="mpl-muted truncate">Into memory</span>
          <span class="mpl-load" role="progressbar" aria-label="Loaded into memory" :aria-valuenow="loadedPct" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${loadedPct}%` }" /></span>
        </template>
        <button v-else-if="phase === 'ready' && onRun" type="button" class="mpl-run" @click="onRun">
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.9c0-.6.6-.9 1.1-.6l6 4c.4.3.4.9 0 1.2l-6 4c-.5.3-1.1 0-1.1-.6z" /></svg>
          Run
        </button>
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
  --mpl-card: var(--ui-bg);
  --mpl-strong: #000;
  --mpl-fg: rgb(0 0 0 / 0.88);
  --mpl-base: rgb(0 0 0 / 0.61);
  --mpl-muted: rgb(0 0 0 / 0.45);
  --mpl-dim: rgb(0 0 0 / 0.27);
  --mpl-soft: rgb(0 0 0 / 0.04);
  --mpl-track: rgb(0 0 0 / 0.035);
  --mpl-load-track: rgb(0 0 0 / 0.06);
  --mpl-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --mpl-blue: #0190fe;
  --mpl-other: #5fc88a;
  --mpl-ok: #1e8a4f;
  --mpl-ready-bg: rgb(30 138 79 / 0.1);
  --mpl-failed: #ef4444;
  --mpl-run-bg: #000;
  --mpl-run-fg: #fff;

  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  padding: 16px;
  border-radius: 14px;
  background: var(--mpl-card);
  box-shadow: var(--mpl-ring);
  font-size: 13px;
  line-height: 20px;
  color: var(--mpl-base);
  font-variant-numeric: tabular-nums;
}
.dark .mpl {
  --mpl-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --mpl-strong: #fff;
  --mpl-fg: rgb(255 255 255 / 0.9);
  --mpl-base: rgb(255 255 255 / 0.62);
  --mpl-muted: rgb(255 255 255 / 0.46);
  --mpl-dim: rgb(255 255 255 / 0.28);
  --mpl-soft: rgb(255 255 255 / 0.06);
  --mpl-track: rgb(255 255 255 / 0.05);
  --mpl-load-track: rgb(255 255 255 / 0.08);
  --mpl-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --mpl-other: #7dcf9f;
  --mpl-ok: #7dcf9f;
  --mpl-ready-bg: rgb(125 207 159 / 0.16);
  --mpl-run-bg: #fff;
  --mpl-run-fg: #000;
}
.mpl-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.mpl-logo {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: var(--mpl-card);
  box-shadow: var(--mpl-ring);
  color: var(--mpl-muted);
}
.mpl-title { display: flex; flex: 1; flex-direction: column; min-width: 0; line-height: 16px; }
.mpl-name-main { overflow: hidden; font-weight: 500; color: var(--mpl-strong); text-overflow: ellipsis; white-space: nowrap; }
.mpl-sub { overflow: hidden; font-size: 12px; color: var(--mpl-muted); text-overflow: ellipsis; white-space: nowrap; }
.mpl-badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 9px 0 8px;
  border-radius: 7px;
  background: var(--mpl-soft);
  font-size: 12px;
  font-weight: 500;
  color: var(--mpl-fg);
  white-space: nowrap;
  transition: background-color 0.3s, color 0.3s;
}
.mpl-badge[data-phase='ready'] {
  background: var(--mpl-ready-bg);
  color: var(--mpl-ok);
  animation: mpl-pop 0.42s cubic-bezier(0.32, 0.72, 0.24, 1);
}
.mpl-badge[data-phase='failed'] { background: color-mix(in oklab, var(--mpl-failed) 12%, transparent); color: var(--mpl-failed); }

.mpl-spin {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  color: var(--mpl-blue);
  animation: mpl-spin 0.9s linear infinite;
}

.mpl-layers { margin: 4px 0; padding: 0; list-style: none; }
.mpl-layer {
  display: grid;
  grid-template-columns: 16px minmax(0, 1.15fr) minmax(0, 1fr) minmax(92px, auto) 14px;
  align-items: center;
  column-gap: 10px;
  height: 32px;
  animation: mpl-in 0.42s cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.mpl-kind { justify-self: center; width: 13.5px; height: 13.5px; color: var(--mpl-muted); }
.mpl-kind * { stroke-width: 2.1; }
.mpl-label { display: flex; align-items: center; gap: 7px; min-width: 0; }
.mpl-label-text { overflow: hidden; color: var(--mpl-fg); text-overflow: ellipsis; white-space: nowrap; transition: color 0.3s; }
.mpl-layer[data-dim] .mpl-label-text { color: var(--mpl-muted); }
.mpl-part {
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--mpl-soft);
  font-size: 11.5px;
  line-height: 18px;
  white-space: nowrap;
}
.mpl-digest {
  display: none;
  overflow: hidden;
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 11px;
  color: var(--mpl-dim);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mpl-track { position: relative; height: 6px; border-radius: 3px; background: var(--mpl-track); }
.mpl-fill {
  position: absolute;
  inset: 0 auto 0 0;
  overflow: hidden;
  border-radius: 3px;
  background: var(--mpl-other);
  transition: width 0.26s linear, background-color 0.3s;
}
.mpl-fill[data-kind='weights'] { background: var(--mpl-blue); }
.mpl-fill[data-kind='failed'] { background: var(--mpl-failed); }
/* A light band sweeps along a bar while it downloads, faster while its digest is checked */
.mpl-layer[data-status='pulling'] .mpl-fill::before,
.mpl-layer[data-status='checking'] .mpl-fill::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.55), transparent) no-repeat;
  background-size: 60px 100%;
  --mpl-band: 60px;
  animation: mpl-sweep 1.5s linear infinite;
}
.mpl-layer[data-status='checking'] .mpl-fill::before {
  background-image: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.7), transparent);
  background-size: 80px 100%;
  --mpl-band: 80px;
  animation-duration: 0.7s;
}
.mpl-size { font-size: 12px; color: var(--mpl-muted); text-align: end; white-space: nowrap; }
.mpl-layer[data-status='pulling'] .mpl-size { color: var(--mpl-fg); }
.mpl-mark { display: grid; place-items: center; width: 14px; height: 14px; color: var(--mpl-muted); }
.mpl-mark .mpl-spin { width: 13px; height: 13px; color: inherit; }
.mpl-ok { width: 10.2px; height: 10.2px; color: var(--mpl-ok); }
.mpl-ok *, .mpl-step-ok *, .mpl-badge-ok * { stroke-width: 3; }
.mpl-x { width: 13px; height: 13px; color: var(--mpl-failed); }

.mpl-foot {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 42px;
  padding: 6px 6px 6px 12px;
  border-radius: 8px;
  background: var(--mpl-soft);
}
.mpl-steps { display: flex; align-items: center; gap: 14px; margin: 0; padding: 0; list-style: none; }
.mpl-steps li { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--mpl-dim); white-space: nowrap; transition: color 0.3s; }
.mpl-steps li[data-state='now'] { font-weight: 500; color: var(--mpl-fg); }
.mpl-steps li[data-state='done'] { color: var(--mpl-muted); }
.mpl-step-ok, .mpl-badge-ok { width: 9.5px; height: 9.5px; margin: 0 1.25px; color: var(--mpl-ok); }
.mpl-info { display: flex; align-items: center; gap: 10px; min-width: 0; margin-left: auto; padding-right: 6px; color: var(--mpl-fg); white-space: nowrap; }
.mpl-info[data-phase='ready'] { padding-right: 0; }
.mpl-info[data-phase='loading'] { gap: 8px; }
.mpl-muted { color: var(--mpl-muted); }
.mpl-load { position: relative; flex-shrink: 0; width: 72px; height: 6px; overflow: hidden; border-radius: 3px; background: var(--mpl-load-track); }
.mpl-load > span { position: absolute; inset: 0 auto 0 0; border-radius: 3px; background: var(--mpl-blue); transition: width 0.26s linear; }
.mpl-run {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  background: var(--mpl-run-bg);
  font-weight: 500;
  color: var(--mpl-run-fg);
  cursor: pointer;
  animation: mpl-pop 0.36s cubic-bezier(0.32, 0.72, 0.24, 1);
}
.mpl-run svg { width: 11px; height: 11px; }
.mpl-run:focus-visible { outline: 2px solid var(--mpl-blue); outline-offset: 2px; }
.mpl-pop { animation: mpl-pop 0.32s cubic-bezier(0.32, 0.72, 0.24, 1); }

@keyframes mpl-spin { to { transform: rotate(360deg); } }
@keyframes mpl-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes mpl-pop { from { opacity: 0; transform: scale(0.88); } }
@keyframes mpl-sweep {
  from { background-position: calc(0% - var(--mpl-band)) 0; }
  to { background-position: calc(100% + 80px) 0; }
}

@container (min-width: 600px) {
  .mpl-digest { display: block; }
}
@container (max-width: 440px) {
  .mpl-layer {
    grid-template-columns: 16px minmax(0, 1fr) auto 14px;
    grid-template-areas: 'kind label size mark' '. bar bar bar';
    height: auto;
    padding: 6px 0;
    row-gap: 6px;
  }
  .mpl-kind { grid-area: kind; }
  .mpl-label { grid-area: label; }
  .mpl-track { grid-area: bar; }
  .mpl-size { grid-area: size; }
  .mpl-mark { grid-area: mark; }
}
@container (max-width: 380px) {
  .mpl-steps li:not([aria-current]) { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .mpl-layer, .mpl-pop, .mpl-badge, .mpl-run { animation: none !important; }
  .mpl-fill, .mpl-load > span { transition: none !important; }
  .mpl-fill::before { display: none; }
  .mpl-spin { animation-duration: 2.4s; }
}
</style>
