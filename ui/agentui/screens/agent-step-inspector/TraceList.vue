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
      class="ibs-tr ibs-rise relative grid grid-cols-[28px_minmax(0,1fr)_180px_48px] pb-3"
      :data-kind="r.fix ? 'fix' : r.kind ?? 'tool'"
      :data-working="at === i || undefined"
      :data-last="i === shown.length - 1 || undefined"
    >
      <span class="relative z-[1] flex h-5 w-4 items-center justify-center" aria-hidden="true">
        <span v-if="at === i" class="ibs-spin size-2.5 rounded-full" />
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
        <small v-if="r.detail" class="ibs-detail block truncate text-xs/5 text-(--as-muted)" dir="auto">{{ r.detail }}</small>
        <span v-if="r.why && open[i]" class="ibs-whytext block pt-1 text-xs/[18px] text-(--as-text)" dir="auto">{{ r.why }}</span>
      </span>
      <span class="ibs-track relative mt-[9px] h-px" aria-hidden="true">
        <span
          class="ibs-bar absolute -top-1 h-2.5 rounded-[3px]"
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
.ibs-rise { animation: ibs-rise 260ms var(--as-ease) both; }
@keyframes ibs-rise { from { opacity: 0; transform: translateY(4px); } }
.ibs-bar {
  --c: 20, 179, 240;
  background: rgba(var(--c), 0.085);
  box-shadow: inset 0 0 0 0.5px rgba(var(--c), 0.28);
  animation: ibs-grow 560ms var(--as-ease) backwards;
}
[data-kind="think"] .ibs-bar { --c: 166, 81, 240; background: rgba(var(--c), 0.1); box-shadow: inset 0 0 0 0.5px rgba(var(--c), 0.3); }
[data-kind="fix"] .ibs-bar { --c: 242, 138, 46; background: rgba(var(--c), 0.13); box-shadow: inset 0 0 0 0.5px rgba(var(--c), 0.42); }
.dark .ibs-bar { --c: 92, 198, 238; background: rgba(var(--c), 0.13); box-shadow: inset 0 0 0 0.5px rgba(var(--c), 0.34); }
.dark [data-kind="think"] .ibs-bar { --c: 185, 138, 240; background: rgba(var(--c), 0.16); box-shadow: inset 0 0 0 0.5px rgba(var(--c), 0.38); }
.dark [data-kind="fix"] .ibs-bar { --c: 242, 161, 92; background: rgba(var(--c), 0.17); box-shadow: inset 0 0 0 0.5px rgba(var(--c), 0.45); }
.ibs-tr[data-working] .ibs-bar { overflow: hidden; animation-duration: 520ms; }
/* A sweep of the card colour and a breathing tint while the action runs */
.ibs-tr[data-working] .ibs-bar::before, .ibs-tr[data-working] .ibs-bar::after { content: ""; position: absolute; inset: 0; }
.ibs-tr[data-working] .ibs-bar::before {
  background: linear-gradient(90deg, transparent, var(--as-card), transparent) no-repeat -40px 0 / 40px 100%;
  opacity: 0.7;
  animation: ibs-sweep 1.5s linear infinite;
}
.dark .ibs-tr[data-working] .ibs-bar::before { background-image: linear-gradient(90deg, transparent, #1b1b1e, transparent); }
.ibs-tr[data-working] .ibs-bar::after {
  background: linear-gradient(90deg, transparent, rgba(var(--c), 0.34));
  animation: ibs-glow 1.1s ease-in-out infinite alternate;
}
.ibs-tr[data-working] .ibs-detail {
  background: linear-gradient(90deg, var(--as-muted) 35%, var(--as-strong) 50%, var(--as-muted) 65%) 100% 0 / 260% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: ibs-shine 2s linear infinite;
}
@keyframes ibs-sweep { to { background-position: calc(100% + 40px) 0; } }
@keyframes ibs-glow { from { opacity: 0.45; } }
@keyframes ibs-shine { to { background-position: 0 0; } }
@keyframes ibs-grow { from { clip-path: inset(0 100% 0 0 round 3px); } to { clip-path: inset(0 round 3px); } }
.ibs-why { color: var(--as-muted); }
.ibs-why:hover, .ibs-why[aria-expanded="true"] { color: var(--as-ink); }
.ibs-why:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }
.ibs-spin { border: 1.5px solid var(--as-line-strong); border-top-color: var(--as-muted); animation: ibs-spin 0.8s linear infinite; }
@keyframes ibs-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .ibs-rise, .ibs-bar, .ibs-tr[data-working] .ibs-bar, .ibs-tr[data-working] .ibs-bar::before, .ibs-tr[data-working] .ibs-bar::after, .ibs-tr[data-working] .ibs-detail, .ibs-spin { animation: none; }
}
</style>
