<script lang="ts">
const TONES = ['neutral', 'info', 'success', 'warning', 'danger', 'purple'] as const

/** 7 · 1,234 · 99+ – whole numbers, never below zero, in the reader's own digits */
function formatCount(count: number, max: number) {
  const n = Math.max(0, Math.floor(count))
  const top = Math.max(0, Math.floor(Number.isFinite(max) ? max : 99))
  const format = (v: number) => new Intl.NumberFormat().format(v)
  return n > top ? `${format(top)}+` : format(n)
}
</script>

<script setup lang="ts">
import { computed, useSlots } from 'vue'

export type BadgeTone = typeof TONES[number]

export interface BadgeProps {
  /** neutral: gray · info: blue, running · success: green, done · warning: orange, needs you · danger: red, failed · purple: a kind, like Beta */
  tone?: BadgeTone
  /** sm: 18px high, 11px text · md: 20px high, 12px text */
  size?: 'sm' | 'md'
  /** A small dot in the tone's color before the text */
  dot?: boolean
  /** The dot pulses softly – for running, live and recording states. Implies dot */
  live?: boolean
  /** Iconify name before the text; the `icon` slot overrides it */
  icon?: string
  /** Makes it a round count: the number in place of the text, "99+" above max */
  count?: number
  /** The highest count shown in full – above it the badge reads max+ */
  max?: number
}

const props = withDefaults(defineProps<BadgeProps>(), {
  tone: 'neutral',
  size: 'sm',
  dot: false,
  live: false,
  max: 99,
})
const slots = useSlots()
defineSlots<{ default?: () => unknown, icon?: () => unknown }>()

// Unknown values fall back to the defaults instead of an unstyled badge
const hue = computed(() => (TONES.includes(props.tone) ? props.tone : 'neutral'))
const scale = computed(() => (props.size === 'md' ? 'md' : 'sm'))
const isCount = computed(() => typeof props.count === 'number' && Number.isFinite(props.count))
const lead = computed(() => {
  if (isCount.value) return null
  if (props.live || props.dot) return 'dot'
  return props.icon || slots.icon ? 'icon' : null
})
// Nothing to say – no text, no count, no mark: no empty badge either (e.g. count NaN from missing data)
const empty = computed(() => !isCount.value && !lead.value && !slots.default)
</script>

<template>
  <span
    v-if="!empty"
    class="bdg"
    :data-tone="hue"
    :data-size="scale"
    :data-count="isCount || undefined"
    :data-lead="lead ?? undefined"
  >
    <span v-if="lead === 'dot'" class="bdg-dot" :data-live="live || undefined" aria-hidden="true" />
    <span v-else-if="lead === 'icon'" class="bdg-icon" aria-hidden="true">
      <slot name="icon"><UIcon :name="icon!" /></slot>
    </span>
    <template v-if="isCount">{{ formatCount(count!, max) }}</template>
    <span v-else class="bdg-label"><slot /></span>
  </span>
</template>

<style>
.bdg {
  --bdg-neutral-bg: rgba(0, 0, 0, 0.06);
  --bdg-neutral-fg: rgba(0, 0, 0, 0.61);
  --bdg-neutral-dot: rgba(0, 0, 0, 0.3);
  --bdg-info-bg: #008ff519;
  --bdg-info-fg: #006dcbf2;
  --bdg-success-bg: #00a43319;
  --bdg-success-fg: #007d2ee0;
  --bdg-warning-bg: #ff9c0029;
  --bdg-warning-fg: #b25e00;
  --bdg-danger-bg: #f52b0018;
  --bdg-danger-fg: #d72400da;
  --bdg-purple-bg: color-mix(in srgb, #a651f0 11%, transparent);
  --bdg-purple-fg: #8a35d6;

  --bg: var(--bdg-neutral-bg);
  --fg: var(--bdg-neutral-fg);
  --dot: currentColor;
  --h: 18px;
  --pad: 6px;
  --lead: 4px;
  --mark: 12px;

  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  max-width: 100%;
  height: var(--h);
  padding: 0 var(--pad);
  border-radius: 4px;
  background: var(--bg);
  color: var(--fg);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  letter-spacing: 0;
  white-space: nowrap;
  vertical-align: middle;
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
}
.dark .bdg {
  --bdg-neutral-bg: rgba(255, 255, 255, 0.08);
  --bdg-neutral-fg: rgba(255, 255, 255, 0.62);
  --bdg-neutral-dot: rgba(255, 255, 255, 0.34);
  --bdg-info-bg: #0077ff3a;
  --bdg-info-fg: #70b8ff;
  --bdg-success-bg: #00f04a1f;
  --bdg-success-fg: #5fc88a;
  --bdg-warning-bg: #fb6a0025;
  --bdg-warning-fg: #ffb35c;
  --bdg-danger-bg: #ff35232b;
  --bdg-danger-fg: #ff8a7a;
  --bdg-purple-bg: color-mix(in srgb, #b98af0 16%, transparent);
  --bdg-purple-fg: #c9a2f5;
}
.bdg[data-size="md"] {
  --h: 20px;
  --pad: 7px;
  --lead: 5px;
  --mark: 13px;
  gap: 5px;
  border-radius: 5px;
  font-size: 12px;
}
/* A leading dot or icon sits closer to the edge, so it looks as far in as the text on the other side */
.bdg[data-lead] { padding-inline-start: var(--lead); }

.bdg[data-tone="neutral"] { --dot: var(--bdg-neutral-dot); }
.bdg[data-tone="info"] { --bg: var(--bdg-info-bg); --fg: var(--bdg-info-fg); }
.bdg[data-tone="success"] { --bg: var(--bdg-success-bg); --fg: var(--bdg-success-fg); }
.bdg[data-tone="warning"] { --bg: var(--bdg-warning-bg); --fg: var(--bdg-warning-fg); }
.bdg[data-tone="danger"] { --bg: var(--bdg-danger-bg); --fg: var(--bdg-danger-fg); }
.bdg[data-tone="purple"] { --bg: var(--bdg-purple-bg); --fg: var(--bdg-purple-fg); }

.bdg-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bdg-dot {
  position: relative;
  flex: none;
  width: 6px;
  height: 6px;
  margin: 0 1px;
  border-radius: 50%;
  background: var(--dot);
}
.bdg-dot[data-live]::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--dot);
  animation: bdg-live 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}
@keyframes bdg-live {
  0% { transform: scale(1); opacity: 0.5; }
  70%, 100% { transform: scale(2.6); opacity: 0; }
}

.bdg-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--mark);
  height: var(--mark);
  --icon-stroke: 2;
}
.bdg-icon > svg,
.bdg-icon > img,
.bdg-icon > .iconify {
  display: block;
  width: 100%;
  height: 100%;
}

.bdg[data-count] {
  justify-content: center;
  min-width: var(--h);
  padding: 0 5px;
  border-radius: 999px;
}

@media (prefers-reduced-motion: reduce) {
  .bdg-dot[data-live]::after {
    animation: none;
    opacity: 0;
  }
}
</style>
