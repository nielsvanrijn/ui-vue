<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, useId, watch } from 'vue'
import ToolCallCode from './ToolCallCode.vue'
import { formatMs, toolCallGroupKey, useStopwatch, type ToolCallStatus } from './tool-call'

export interface ToolCallCardProps {
  /** Tool name as the agent calls it, shown in mono – e.g. "search_web" */
  name: string
  status: ToolCallStatus
  /** Short human summary next to the name; the `summary` slot overrides it */
  summary?: string
  /** Iconify name for the icon on the left; the `icon` slot overrides it */
  icon?: string
  /** Objects are pretty-printed and highlighted, JSON strings parsed; hidden when undefined */
  args?: unknown
  /** Like args; other strings are shown as plain text */
  result?: unknown
  /** Shown in the body when status is "error" */
  error?: string
  /** Start time in ms since epoch – the live timer counts from here */
  startedAt?: number
  /** Final duration in ms – otherwise the time measured while running */
  duration?: number
  /** Start expanded (uncontrolled) */
  defaultOpen?: boolean
  /** Expanded state, for v-model:open */
  open?: boolean
  /** Opens the card on failure and closes it on the next run, unless toggled by hand (uncontrolled only) */
  openOnError?: boolean
  /** Height in px after which arguments and result are capped with a fade and "Show all" */
  maxCodeHeight?: number
  /** Listening to @retry shows a Retry button next to the error */
  onRetry?: () => void
}

const props = withDefaults(defineProps<ToolCallCardProps>(), {
  open: undefined,
  defaultOpen: false,
  openOnError: true,
  maxCodeHeight: 220,
})
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
defineSlots<{ icon?: () => unknown, summary?: () => unknown }>()

const group = inject(toolCallGroupKey, null)
if (group) {
  const id = Symbol(props.name)
  group.register(id, () => ({ status: props.status, icon: props.icon, startedAt: props.startedAt, duration: props.duration }))
  onBeforeUnmount(() => group.unregister(id))
}

const bodyId = `${useId()}-body`
const openState = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? openState.value)
const autoOpened = ref(false)

function toggle() {
  autoOpened.value = false
  const next = !isOpen.value
  if (props.open === undefined) openState.value = next
  emit('update:open', next)
}

watch(() => props.status, (status, prev) => {
  if (props.open !== undefined || !props.openOnError) return
  if (status === 'error' && !openState.value) {
    openState.value = true
    autoOpened.value = true
  }
  else if (prev === 'error' && autoOpened.value) {
    openState.value = false
    autoOpened.value = false
  }
})

const root = ref<HTMLElement>()
const measured = useStopwatch(root, () => props.status === 'running', () => props.startedAt, false)
const ms = computed(() => (props.status === 'running' ? (measured.value ?? 0) : (props.duration ?? measured.value)))
const timeLabel = computed(() => {
  if (props.status === 'error') return 'Failed'
  return ms.value != null ? formatMs(ms.value, props.status === 'running') : ''
})

const announce = computed(() => {
  if (props.status === 'running') return `${props.name} running`
  if (props.status === 'success') return `${props.name} finished`
  return `${props.name} failed${props.error ? `: ${props.error}` : ''}`
})
</script>

<template>
  <div ref="root" class="tcc" :data-status="status" :data-open="isOpen || undefined">
    <span class="tcc-sr" role="status" aria-live="polite">{{ announce }}</span>

    <button type="button" class="tcc__head" :aria-expanded="isOpen" :aria-controls="bodyId" @click="toggle">
      <span class="tcc__icon" aria-hidden="true">
        <slot name="icon">
          <UIcon :name="icon ?? 'i-lucide-wrench'" mode="svg" />
        </slot>
      </span>

      <span class="tcc__main">
        <code class="tcc__name" :title="name">{{ name }}</code>
        <span v-if="summary || $slots.summary" class="tcc__summary" dir="auto" :title="summary">
          <slot name="summary">{{ summary }}</slot>
        </span>
      </span>

      <span :key="status" class="tcc__status">
        <svg v-if="status === 'running'" class="tcc__spinner" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 1 6 6" />
        </svg>
        <svg v-else-if="status === 'success'" class="tcc__ok" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" />
          <path d="M5.1 8.2 7.1 10.1 10.9 6" pathLength="1" />
        </svg>
        <svg v-else class="tcc__err" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" />
          <path d="M8 4.9v3.5M8 10.9v.1" />
        </svg>
        <span>{{ timeLabel }}</span>
      </span>

      <svg class="tcc__chevron" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M3.5 5.25 6 7.75l2.5-2.5" />
      </svg>
    </button>

    <div :id="bodyId" class="tcc__body" :inert="!isOpen || undefined">
      <div class="tcc__clip">
        <div class="tcc__sections">
          <div v-if="status === 'error'" class="tcc__error">
            <svg class="tcc__err" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="7" />
              <path d="M8 4.9v3.5M8 10.9v.1" />
            </svg>
            <p class="tcc__error-text" dir="auto">
              {{ error ?? 'The tool call failed.' }}
            </p>
            <button v-if="onRetry" type="button" class="tcc__retry" @click="onRetry()">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.75 8a5.25 5.25 0 1 0 1.6-3.77" />
                <path d="M2.5 2.5v2.75h2.75" />
              </svg>
              Retry
            </button>
          </div>

          <ToolCallCode v-if="args !== undefined" label="Arguments" :value="args" :cap="maxCodeHeight" />
          <ToolCallCode v-if="result !== undefined" label="Result" :value="result" :cap="maxCodeHeight" />
          <div v-else-if="status === 'running'" class="tcc__section">
            <div class="tcc__section-head">
              <span class="tcc__label">Result</span>
            </div>
            <p class="tcc__pending">
              Waiting for result…
            </p>
          </div>
          <p v-if="args === undefined && result === undefined && status === 'success'" class="tcc__pending">
            No arguments or result.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<style>

/* Colors and motion as variables – override them on .tcc / .tcc-group */
.tcc,
.tcc-group {
  --tcc-card: #ffffff;
  --tcc-strong: #000000;
  --tcc-ink: rgba(0, 0, 0, 0.88);
  --tcc-text: rgba(0, 0, 0, 0.61);
  --tcc-muted: rgba(0, 0, 0, 0.45);
  --tcc-faint: rgba(0, 0, 0, 0.27);
  --tcc-icon: rgba(0, 0, 0, 0.447);
  --tcc-line: rgba(0, 0, 0, 0.06);
  --tcc-wash: rgba(0, 0, 0, 0.03);
  --tcc-wash-big: rgba(0, 0, 0, 0.015);
  /* The code panel: a 2% black frame, kept opaque so the fade of capped blocks can end on it */
  --tcc-code: #fafafa;
  --tcc-accent: rgba(0, 96, 226, 0.765);
  --tcc-red: #f04438;
  --tcc-red-bg: color-mix(in srgb, #f04438 4%, transparent);
  --tcc-red-line: color-mix(in srgb, #f04438 14%, transparent);
  --tcc-key: rgba(0, 0, 0, 0.88);
  --tcc-str: color-mix(in srgb, #14b3f0 90%, transparent);
  --tcc-num: #b25e00;
  --tcc-lit: #a651f0;
  --tcc-shine: rgba(255, 255, 255, 0.82);
  /* Strokes are shadows: a 0.5px hairline plus a soft lift */
  --tcc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tcc-focus: rgba(0, 96, 226, 0.7);
  --tcc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --tcc-mono: ui-monospace, "SF Mono", Menlo, monospace;
  box-sizing: border-box;
  container-type: inline-size;
  min-width: 0;
  color: var(--tcc-ink);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  -webkit-font-smoothing: antialiased;
}
.tcc *,
.tcc-group * { box-sizing: border-box; }

.tcc {
  position: relative;
  border-radius: 10px;
  background: var(--tcc-card);
  box-shadow: var(--tcc-shadow);
}
.tcc-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Header row: icon, name + summary, status, chevron – everything truncates before it overflows */
.tcc__head {
  all: unset;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 10px;
  cursor: pointer;
  transition: background-color 160ms ease, border-radius 0ms linear 380ms;
}
.tcc[data-open] .tcc__head {
  border-radius: 10px 10px 0 0;
  transition: background-color 160ms ease;
}
.tcc__head:focus-visible,
.tcc-group__head:focus-visible,
.tcc__copy:focus-visible,
.tcc__more:focus-visible,
.tcc__retry:focus-visible {
  outline: 2px solid var(--tcc-focus);
  outline-offset: 2px;
}
@media (hover: hover) {
  .tcc__head:hover { background: var(--tcc-wash-big); }
  .tcc__head:hover .tcc__chevron { stroke: var(--tcc-ink); }
  .tcc-group__head:hover { background: var(--tcc-wash); color: var(--tcc-ink); }
  .tcc__copy:hover { background: var(--tcc-wash-big); color: var(--tcc-ink); }
  .tcc__more:hover { color: var(--tcc-ink); }
  .tcc__retry:hover { background: var(--tcc-wash-big); }
}

/* The tool's icon: a plain 16px glyph, no tile */
.tcc__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--tcc-icon);
}
.tcc__icon > svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
/* Lucide glyphs fill more of their box than the original's: drawn at 14px with a 1.4px stroke */
.tcc__icon > svg.iconify { width: 14px; height: 14px; }
.tcc__icon > svg.iconify * { stroke-width: 2.4; }

.tcc__main {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex: 1;
  min-width: 0;
}
.tcc__name {
  flex: 0 1 auto;
  max-width: 55%;
  overflow: hidden;
  color: var(--tcc-strong);
  font-family: var(--tcc-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tcc__summary {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  color: var(--tcc-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tcc__status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  color: var(--tcc-muted);
  font-size: 12px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  animation: tcc-in 360ms var(--tcc-ease) backwards;
}
.tcc[data-status="error"] .tcc__status { color: var(--tcc-red); font-weight: 500; }
.tcc__status > svg { width: 14px; height: 14px; flex: none; fill: none; stroke-linecap: round; stroke-linejoin: round; }
.tcc__spinner circle { stroke: var(--tcc-line); stroke-width: 1.6; }
.tcc__spinner path { stroke: var(--tcc-accent); stroke-width: 1.6; }
.tcc__spinner { animation: tcc-spin 800ms linear infinite; }
/* Done: a solid blue dot whose white check draws itself */
.tcc__ok { animation: tcc-pop 460ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards; }
.tcc__ok circle { fill: var(--tcc-accent); }
.tcc__ok path { stroke: #fff; stroke-width: 1.5; stroke-dasharray: 1; stroke-dashoffset: 1; animation: tcc-draw 360ms var(--tcc-ease) 160ms forwards; }
.tcc__err circle { fill: var(--tcc-red); }
.tcc__err path { stroke: #fff; stroke-width: 1.6; stroke-linecap: round; }

.tcc__chevron {
  flex: none;
  width: 12px;
  height: 12px;
  fill: none;
  stroke: var(--tcc-icon);
  stroke-width: 1.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 360ms var(--tcc-ease), stroke 160ms ease;
}
.tcc[data-open] > .tcc__head .tcc__chevron,
.tcc-group[data-open] > .tcc-group__head .tcc__chevron { transform: rotate(180deg); }

/* Body: grows from 0fr to 1fr, so the height animates without measuring */
.tcc__body {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 380ms var(--tcc-ease), opacity 240ms ease;
}
.tcc[data-open] > .tcc__body,
.tcc-group[data-open] > .tcc__body {
  grid-template-rows: 1fr;
  opacity: 1;
}
.tcc__clip { min-height: 0; overflow: hidden; }
.tcc__sections {
  display: grid;
  gap: 14px;
  padding: 12px 14px 14px;
  border-top: 0.5px solid var(--tcc-line);
}

/* Error: the message on a faint red panel and an optional white Retry button */
.tcc__error {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px 8px 8px 12px;
  border-radius: 8px;
  background: var(--tcc-red-bg);
  box-shadow: inset 0 0 0 0.5px var(--tcc-red-line);
}
.tcc__error > .tcc__err { flex: none; align-self: flex-start; width: 16px; height: 16px; margin-top: 6px; }
.tcc__error-text {
  flex: 1;
  min-width: 0;
  /* A stack trace stops at 10 lines and scrolls, so Retry and the arguments stay close */
  max-height: 200px;
  margin: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  white-space: pre-line;
  color: var(--tcc-red);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.tcc__retry {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  height: 28px;
  padding: 0 10px 0 6px;
  border-radius: 6px;
  background: var(--tcc-card);
  box-shadow: var(--tcc-shadow);
  color: var(--tcc-strong);
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms ease;
}
.tcc__retry svg { width: 16px; height: 16px; fill: none; stroke: var(--tcc-icon); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.tcc__retry:active svg { transform: rotate(-60deg); transition: transform 200ms var(--tcc-ease); }

/* A soft light sweeping over "Using tools…" */
.tcc__shine::after {
  content: attr(data-text);
  content: attr(data-text) / "";
  position: absolute;
  inset: 0;
  white-space: nowrap;
  color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--tcc-shine) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat;
  -webkit-background-clip: text;
  background-clip: text;
  animation: tcc-sweep 1.8s linear infinite;
  pointer-events: none;
}

@keyframes tcc-in {
  from { opacity: 0; transform: translateY(3px); filter: blur(2px); }
  to { opacity: 1; transform: none; filter: none; }
}
@keyframes tcc-pop {
  from { opacity: 0; transform: scale(0.6); }
  to { opacity: 1; transform: none; }
}
@keyframes tcc-spin { to { transform: rotate(360deg); } }
@keyframes tcc-draw { to { stroke-dashoffset: 0; } }
@keyframes tcc-sweep {
  from { background-position: 100% 0; }
  to { background-position: 0% 0; }
}

/* Narrow (phones): a little less padding, the summary gives way first */
@container (max-width: 360px) {
  .tcc__head { gap: 8px; padding: 0 12px; }
  .tcc__sections { padding: 12px 12px 12px; }
}
/* Touch screens: bigger tap targets */
@media (pointer: coarse) {
  .tcc__head { min-height: 52px; }
}
@media (prefers-reduced-motion: reduce) {
  .tcc *,
  .tcc-group *,
  .tcc *::after,
  .tcc-group *::after {
    animation-duration: 1ms !important;
    animation-delay: 0ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 1ms !important;
  }
  .tcc__shine::after { display: none; }
  .tcc__ok path { stroke-dashoffset: 0; }
}

/* Dark mode: follows a .dark class on any ancestor */
.dark .tcc,
.dark .tcc-group {
  --tcc-card: #1c1c1e;
  --tcc-strong: #ffffff;
  --tcc-ink: rgba(255, 255, 255, 0.9);
  --tcc-text: rgba(255, 255, 255, 0.62);
  --tcc-muted: rgba(255, 255, 255, 0.46);
  --tcc-faint: rgba(255, 255, 255, 0.3);
  --tcc-icon: rgba(255, 255, 255, 0.5);
  --tcc-line: rgba(255, 255, 255, 0.08);
  --tcc-wash: rgba(255, 255, 255, 0.04);
  --tcc-wash-big: rgba(255, 255, 255, 0.025);
  --tcc-code: #212123;
  --tcc-accent: #4fb0fe;
  --tcc-red: #ff8a7a;
  --tcc-red-bg: color-mix(in srgb, #ff6b5f 7%, transparent);
  --tcc-red-line: color-mix(in srgb, #ff6b5f 18%, transparent);
  --tcc-key: rgba(255, 255, 255, 0.9);
  --tcc-str: #5cc6ee;
  --tcc-num: #f2a15c;
  --tcc-lit: #cfaff5;
  --tcc-shine: #ffffff;
  --tcc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tcc-focus: rgba(77, 141, 255, 0.8);
}
</style>
