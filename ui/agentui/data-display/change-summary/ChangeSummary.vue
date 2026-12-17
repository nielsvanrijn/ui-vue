<script lang="ts">
export interface MetricChange {
  label: string
  /** What happened, in words, e.g. "Up 6.1% to 18.2K" */
  change: string
  /** good: green arrow · bad: red arrow · neutral: gray dash */
  tone?: 'good' | 'bad' | 'neutral'
  /** Direction of the arrow – defaults to up for good, down for bad */
  direction?: 'up' | 'down'
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

export interface ChangeSummaryProps {
  title?: string
  /** Small text on the right of the heading, e.g. "This week" */
  period?: string
  /** Iconify name in front of the heading – the `icon` slot takes any 16px mark */
  icon?: string
  changes: MetricChange[]
}

const props = withDefaults(defineProps<ChangeSummaryProps>(), { title: 'What\'s changed' })
defineSlots<{ icon?: () => unknown }>()

const rows = computed(() => props.changes.map((c, i) => {
  // Anything but good or bad reads as neutral, so the mark always has its tint
  const tone = c.tone === 'good' || c.tone === 'bad' ? c.tone : 'neutral'
  return {
    ...c,
    key: `${i}-${c.label}`,
    tone,
    down: (c.direction ?? (tone === 'bad' ? 'down' : 'up')) === 'down',
    // The stagger stops after twelve rows, so a long list is all there at once
    delay: `${120 + Math.min(i, 12) * 70}ms`,
  }
}))
</script>

<template>
  <section class="csm" :aria-label="title">
    <header class="csm-head">
      <span class="csm-title">
        <span class="csm-icon">
          <slot name="icon">
            <UIcon v-if="icon" :name="icon" class="size-4" />
            <svg v-else viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" aria-hidden="true">
              <path d="M2.5 4h4M2.5 8h8M6.5 12h7M9.5 4h1" />
            </svg>
          </slot>
        </span>
        <span class="csm-title-text" dir="auto" :title="title">{{ title }}</span>
      </span>
      <span v-if="period" class="csm-period" dir="auto" :title="period">{{ period }}</span>
    </header>
    <dl v-if="rows.length" class="csm-list">
      <div v-for="r in rows" :key="r.key" class="csm-row" :style="{ animationDelay: r.delay }">
        <dt class="csm-label" dir="auto" :title="r.label">
          {{ r.label }}
        </dt>
        <dd class="csm-change">
          <span class="csm-trend" :data-tone="r.tone" aria-hidden="true">
            <svg v-if="r.tone === 'neutral'" viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round">
              <path d="M3 6h6" />
            </svg>
            <svg v-else viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
              <path :d="r.down ? 'M6 2.5v7M3 6.5l3 3 3-3' : 'M6 9.5v-7M3 5.5l3-3 3 3'" />
            </svg>
          </span>
          <span class="csm-text" dir="auto" :title="r.change">{{ r.change }}</span>
        </dd>
      </div>
    </dl>
  </section>
</template>

<style>
.csm {
  --csm-card: #ffffff;
  --csm-ink: rgba(0, 0, 0, 0.88);
  --csm-strong: #000000;
  --csm-text: rgba(0, 0, 0, 0.61);
  --csm-muted: rgba(0, 0, 0, 0.45);
  --csm-icon: rgba(0, 0, 0, 0.447);
  --csm-line: rgba(0, 0, 0, 0.06);
  --csm-wash: rgba(0, 0, 0, 0.015);
  --csm-good: #1e8a4f;
  --csm-good-fill: color-mix(in srgb, #5fc88a 8%, transparent);
  --csm-bad: #f04438;
  --csm-bad-fill: color-mix(in srgb, #f04438 8%, transparent);
  --csm-neutral-fill: rgba(0, 0, 0, 0.04);
  --csm-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --csm-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
  width: 100%;
  max-width: 480px;
  container-type: inline-size;
  overflow: hidden;
  border-radius: 10px;
  background: var(--csm-card);
  box-shadow: var(--csm-shadow);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--csm-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .csm {
  --csm-card: #1c1c1e;
  --csm-ink: rgba(255, 255, 255, 0.9);
  --csm-strong: #ffffff;
  --csm-text: rgba(255, 255, 255, 0.62);
  --csm-muted: rgba(255, 255, 255, 0.46);
  --csm-icon: rgba(255, 255, 255, 0.5);
  --csm-line: rgba(255, 255, 255, 0.08);
  --csm-wash: rgba(255, 255, 255, 0.025);
  --csm-good: #5fc88a;
  --csm-good-fill: color-mix(in srgb, #7dcf9f 14%, transparent);
  --csm-bad: #ff6b5f;
  --csm-bad-fill: color-mix(in srgb, #ff6b5f 14%, transparent);
  --csm-neutral-fill: rgba(255, 255, 255, 0.08);
  --csm-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.csm *, .csm *::before, .csm *::after { box-sizing: border-box; }
:where(.csm) svg { display: block; flex: none; }

.csm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 44px;
  padding: 0 16px;
}
.csm-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-weight: 500;
  white-space: nowrap;
  color: var(--csm-strong);
}
.csm-icon { display: grid; place-items: center; flex: none; width: 16px; height: 16px; overflow: hidden; color: var(--csm-icon); }
.csm-icon > :is(img, svg) { width: 16px; height: 16px; object-fit: contain; }
.csm-title-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
/* The period shortens before it pushes the title out */
.csm-period { flex: 0 1 auto; min-width: 0; max-width: 50%; overflow: hidden; font-size: 12px; line-height: 16px; white-space: nowrap; text-overflow: ellipsis; color: var(--csm-muted); }

.csm-list { margin: 0; }
.csm-row {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  align-items: center;
  gap: 16px;
  min-height: 48px;
  padding: 0 16px;
  border-top: 0.5px solid var(--csm-line);
  animation: csm-in 520ms var(--csm-ease) backwards;
  transition: background-color 140ms ease;
}
.csm-row:hover { background: var(--csm-wash); }
.csm-label {
  overflow: hidden;
  font-weight: 500;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow-wrap: anywhere;
  text-align: start;
  color: var(--csm-ink);
}
.csm-change {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  margin: 0;
  color: var(--csm-text);
}
/* The change keeps its numbers: it wraps up to three lines instead of being cut off */
.csm-text { display: -webkit-box; overflow: hidden; white-space: pre-line; overflow-wrap: anywhere; text-align: start; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }

.csm-trend {
  display: grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 5px;
}
.csm-trend[data-tone="good"] { background: var(--csm-good-fill); color: var(--csm-good); }
.csm-trend[data-tone="bad"] { background: var(--csm-bad-fill); color: var(--csm-bad); }
.csm-trend[data-tone="neutral"] { background: var(--csm-neutral-fill); color: var(--csm-icon); }

@container (max-width: 400px) {
  .csm-head { padding: 0 14px; }
  .csm-row { grid-template-columns: minmax(0, 1fr); gap: 4px; padding: 10px 14px; }
  .csm-label { white-space: normal; }
  .csm-change { align-items: flex-start; }
}
@media (pointer: coarse) {
  .csm-row { min-height: 52px; }
}

@keyframes csm-in {
  from { opacity: 0; transform: translateY(4px); }
}
@media (prefers-reduced-motion: reduce) {
  .csm-row { animation: none; transition: none; }
}
</style>
