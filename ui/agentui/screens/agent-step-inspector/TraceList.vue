<script setup lang="ts">
import { computed, ref } from 'vue'
import PixelMark from '../../agents/agent-timing/PixelMark.vue'
import { formatMs, type TraceRow } from './inspector'

const props = defineProps<{
  rows: TraceRow[]
  /** While it replays: the row at work – later rows are not there yet */
  at?: number
}>()

const total = computed(() => props.rows.reduce((n, r) => n + r.ms, 0) || 1)
const starts = computed(() => props.rows.reduce<number[]>((acc, r, i) => [...acc, i ? acc[i - 1]! + props.rows[i - 1]!.ms : 0], []))
const shown = computed(() => (props.at == null ? props.rows : props.rows.slice(0, props.at + 1)))
const open = ref<Record<number, boolean>>({})
const kindWord = (r: TraceRow) => (r.fix ? 'needs a fix' : r.kind === 'think' ? 'thinking' : 'tool call')
</script>

<template>
  <ol class="ibs-trace m-0 grid list-none p-0">
    <li
      v-for="(r, i) in shown"
      :key="i"
      class="ibs-tr relative grid grid-cols-[28px_minmax(0,1fr)_180px_48px] pb-3"
      :data-kind="r.fix ? 'fix' : r.kind ?? 'tool'"
      :data-working="at === i || undefined"
      :data-last="i === shown.length - 1 || undefined"
    >
      <span class="relative z-[1] flex h-5 w-4 items-center justify-center" aria-hidden="true">
        <span v-if="at === i" class="ibs-spin size-3 rounded-full" />
        <PixelMark v-else-if="r.mark" id="agent" full color="#3e7bfa" class="ibs-mark" />
        <UIcon v-else-if="r.icon" :name="r.icon" class="size-3.5" />
        <span v-else class="ibs-node size-[5px] rounded-full" />
      </span>
      <span class="min-w-0 pr-3">
        <span class="flex min-w-0 items-center gap-2">
          <b class="ibs-tl truncate text-[13px]/5 font-normal" dir="auto">{{ r.label }}</b>
          <button
            v-if="r.why && at == null"
            type="button"
            class="ibs-why shrink-0 rounded px-0.5 text-xs font-medium"
            :aria-expanded="!!open[i]"
            @click="open[i] = !open[i]"
          >
            {{ open[i] ? 'Hide' : 'Why' }}
          </button>
        </span>
        <small v-if="r.detail" class="block truncate text-xs/5 text-(--as-muted)" dir="auto">{{ r.detail }}</small>
        <span v-if="r.why && open[i]" class="ibs-whytext block pt-1 text-xs/[18px] text-(--as-text)" dir="auto">{{ r.why }}</span>
      </span>
      <span class="ibs-track relative mt-[9px] h-px" aria-hidden="true">
        <span
          class="ibs-bar absolute -top-[3.5px] h-2 rounded-[2px]"
          :style="{ left: `${(starts[i]! / total) * 100}%`, width: `max(4px, ${(r.ms / total) * 100}%)` }"
        />
      </span>
      <small class="text-right text-xs/5 text-(--as-muted) tabular-nums">
        <span class="sr-only">{{ kindWord(r) }}, </span>{{ at === i ? '' : formatMs(r.ms) }}
      </small>
    </li>
  </ol>
</template>

<style>
.ibs-tl { color: var(--as-ink); }
[data-kind="fix"] .ibs-tl { color: #b25e00; }
.dark [data-kind="fix"] .ibs-tl { color: #ffb35c; }
.ibs-tr[data-working] .ibs-tl { color: var(--as-faint); }
.ibs-tr:not([data-last])::before {
  content: "";
  position: absolute;
  left: 7.5px;
  top: 17px;
  bottom: -3px;
  width: 1px;
  background: var(--as-line-strong);
}
.ibs-node { background: var(--as-faint); }
[data-kind="fix"] .ibs-node { background: #f28a2e; }
.ibs-mark { width: 16px; height: 16px; }
.ibs-track { background: var(--as-line-strong); }
.ibs-bar {
  --c: #06b6d4;
  background: color-mix(in srgb, var(--c) 22%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, transparent);
  transform-origin: left center;
  animation: ibs-grow 420ms var(--as-ease) backwards;
}
[data-kind="think"] .ibs-bar { --c: #8b5cf6; }
[data-kind="fix"] .ibs-bar { --c: #f28a2e; }
.dark .ibs-bar { background: color-mix(in srgb, var(--c) 28%, #1b1b1e); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 40%, transparent); }
.ibs-tr[data-working] .ibs-bar {
  animation: ibs-grow 900ms linear backwards;
  background-image: linear-gradient(90deg, transparent, color-mix(in srgb, var(--c) 40%, transparent), transparent);
  background-size: 200% 100%;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 55%, transparent), 2px 0 6px -1px color-mix(in srgb, var(--c) 70%, transparent);
}
@keyframes ibs-grow { from { transform: scaleX(0); } }
.ibs-why { color: var(--as-muted); }
.ibs-why:hover, .ibs-why[aria-expanded="true"] { color: var(--as-ink); }
.ibs-why:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }
.ibs-spin { border: 1.5px solid var(--as-line-strong); border-top-color: var(--as-muted); animation: ibs-spin 0.8s linear infinite; }
@keyframes ibs-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .ibs-bar, .ibs-tr[data-working] .ibs-bar, .ibs-spin { animation: none; }
}
</style>
