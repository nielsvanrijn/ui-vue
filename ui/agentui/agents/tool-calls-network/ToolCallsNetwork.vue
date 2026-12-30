<script setup lang="ts">
import CallNetwork from './CallNetwork.vue'
import type { NetworkCall, ToolCallsNetworkProps } from './tool-calls-network'

const props = withDefaults(defineProps<ToolCallsNetworkProps>(), {
  agents: () => [],
  now: undefined,
  startedAt: undefined,
  live: undefined,
  openId: undefined,
  defaultOpenId: null,
  rows: 12,
  title: 'Tool calls',
})

const emit = defineEmits<{
  'update:openId': [id: string | null]
  'openChange': [id: string | null, call?: NetworkCall]
}>()

defineSlots<{
  icon?: (p: { call: NetworkCall, size: number }) => unknown
}>()

const readNow = () => props.now
const onOpenId = (id: string | null) => emit('update:openId', id)
const onOpenChange = (id: string | null, call?: NetworkCall) => emit('openChange', id, call)
</script>

<template>
  <CallNetwork
    :calls="calls"
    :agents="agents"
    :now="readNow"
    :started-at="startedAt"
    :live="live"
    :open-id="openId"
    :default-open-id="defaultOpenId"
    :rows="rows"
    :title="title"
    @update:open-id="onOpenId"
    @open-change="onOpenChange"
  >
    <template #icon="{ call, size }">
      <slot name="icon" :call="call" :size="size">
        <UIcon v-if="call.icon" :name="call.icon" :style="{ width: `${size}px`, height: `${size}px` }" />
      </slot>
    </template>
  </CallNetwork>
</template>

<style>
.tcn {
  --icon-stroke: 1.8;
  --tcn-focus: rgb(0 96 226 / 0.7);
  --tcn-bg: #fff;
  --tcn-fg: rgba(0, 0, 0, 0.88);
  --tcn-fg2: rgba(0, 0, 0, 0.61);
  --tcn-fg3: rgba(0, 0, 0, 0.45);
  --tcn-line: rgba(0, 0, 0, 0.06);
  --tcn-fill: rgba(0, 0, 0, 0.043);
  --tcn-well: rgba(0, 0, 0, 0.03);
  --tcn-raise: #fff;
  --tcn-raise-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.08);
  --tcn-hover: rgba(0, 0, 0, 0.03);
  --tcn-sel: rgba(0, 0, 0, 0.05);
  --tcn-dot: rgba(0, 0, 0, 0.2);
  --tcn-fg4: rgba(0, 0, 0, 0.28);
  --tcn-glint: rgba(0, 0, 0, 0.2);
  --tcn-run: rgba(0, 96, 226, 0.78);
  --tcn-red: rgb(229, 55, 27);
  --tcn-red-text: rgba(215, 36, 0, 0.855);
  --tcn-red-bg: rgba(245, 43, 0, 0.094);
  --tcn-red-line: rgba(215, 36, 0, 0.34);
  --tcn-llm-bg: rgba(91, 91, 214, 0.1);
  --tcn-llm-line: rgba(91, 91, 214, 0.3);
  --tcn-llm-stripe: rgba(91, 91, 214, 0.2);
  --tcn-tool-bg: rgba(0, 123, 172, 0.086);
  --tcn-tool-line: rgba(0, 123, 172, 0.28);
  --tcn-tool-stripe: rgba(0, 123, 172, 0.18);
  --tcn-mini-llm: rgba(91, 91, 214, 0.42);
  --tcn-mini-tool: rgba(0, 123, 172, 0.36);
  --tcn-mini-fail: rgba(215, 36, 0, 0.5);
  --tcn-queue: rgba(0, 0, 0, 0.27);
  --tcn-now: rgba(0, 96, 226, 0.45);
  --tcn-window: rgba(0, 0, 0, 0.035);
  --tcn-window-line: rgba(0, 0, 0, 0.14);
  --tcn-ok-text: rgba(0, 125, 46, 0.88);
  --tcn-ok-bg: rgba(0, 164, 51, 0.098);
  --tcn-live-text: rgba(0, 109, 203, 0.95);
  --tcn-live-bg: rgba(0, 143, 245, 0.098);
  --ui-tcnc-a0: rgba(0, 96, 226, 0.78);
  --ui-tcnc-a1: rgba(166, 81, 240, 0.85);
  --ui-tcnc-a2: rgba(20, 160, 120, 0.85);
  --ui-tcnc-a3: rgba(242, 138, 46, 0.9);
  --ui-tcnc-a4: rgba(226, 64, 140, 0.85);
  --ui-tcnc-a5: rgba(110, 110, 120, 0.85);

  background: var(--tcn-bg);
  color: var(--tcn-fg);
  border-radius: 14px;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 12px;
  line-height: 16px;
  --tcn-cols: 16px minmax(0, 1fr) 116px 64px 52px minmax(0, 1.195fr);
}
.dark .tcn,
[data-theme='dark'] .tcn {
  --tcn-focus: rgb(77 141 255 / 0.8);
  --tcn-bg: rgb(28, 28, 31);
  --tcn-fg: rgba(255, 255, 255, 0.9);
  --tcn-fg2: rgba(255, 255, 255, 0.62);
  --tcn-fg3: rgba(255, 255, 255, 0.45);
  --tcn-line: rgba(255, 255, 255, 0.08);
  --tcn-fill: rgba(255, 255, 255, 0.07);
  --tcn-well: rgba(255, 255, 255, 0.04);
  --tcn-raise: rgb(28, 28, 31);
  --tcn-raise-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --tcn-fg4: rgba(255, 255, 255, 0.28);
  --tcn-glint: rgba(255, 255, 255, 0.35);
  --tcn-hover: rgba(255, 255, 255, 0.035);
  --tcn-sel: rgba(255, 255, 255, 0.07);
  --tcn-dot: rgba(255, 255, 255, 0.25);
  --tcn-run: rgba(77, 141, 255, 0.9);
  --tcn-red: rgb(255, 107, 95);
  --tcn-red-text: rgb(255, 138, 122);
  --tcn-red-bg: rgba(255, 53, 35, 0.17);
  --tcn-red-line: rgba(255, 107, 95, 0.4);
  --tcn-llm-bg: rgba(140, 140, 255, 0.15);
  --tcn-llm-line: rgba(140, 140, 255, 0.38);
  --tcn-llm-stripe: rgba(140, 140, 255, 0.26);
  --tcn-tool-bg: rgba(92, 198, 238, 0.13);
  --tcn-tool-line: rgba(92, 198, 238, 0.34);
  --tcn-tool-stripe: rgba(92, 198, 238, 0.24);
  --tcn-mini-llm: rgba(140, 140, 255, 0.42);
  --tcn-mini-tool: rgba(92, 198, 238, 0.38);
  --tcn-mini-fail: rgba(255, 107, 95, 0.55);
  --tcn-queue: rgba(255, 255, 255, 0.28);
  --tcn-now: rgba(77, 141, 255, 0.55);
  --tcn-window: rgba(255, 255, 255, 0.04);
  --tcn-window-line: rgba(255, 255, 255, 0.18);
  --tcn-ok-text: rgb(95, 200, 138);
  --tcn-ok-bg: rgba(0, 240, 74, 0.12);
  --tcn-live-text: rgb(112, 184, 255);
  --tcn-live-bg: rgba(0, 119, 255, 0.227);
  --ui-tcnc-a0: rgba(77, 141, 255, 0.85);
  --ui-tcnc-a4: rgba(244, 114, 182, 0.85);
  --ui-tcnc-a5: rgba(170, 170, 180, 0.85);
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}

.tcn-muted { color: var(--tcn-fg2); }
.tcn-faint { color: var(--tcn-fg4); }

/* toolbar */
.tcn-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; height: 48px; }
.tcn-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 8px; background: var(--tcn-fill); }
.tcn-seg-btn {
  display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 6px;
  font-weight: 500; color: var(--tcn-fg2); white-space: nowrap; cursor: pointer;
  transition: background-color .15s, color .15s, box-shadow .15s;
}
.tcn-seg-btn:hover { color: var(--tcn-fg); }
.tcn-seg-btn[aria-checked='true'], .tcn-seg-btn[aria-selected='true'] { background: var(--tcn-raise); color: var(--tcn-fg); box-shadow: var(--tcn-raise-sh); }
.tcn-count { font-weight: 400; color: var(--tcn-fg3); font-variant-numeric: tabular-nums; }
.tcn-search {
  display: flex; align-items: center; gap: 6px; width: 240px; height: 28px; padding: 0 4px 0 9px; border-radius: 8px;
  background: var(--tcn-fill); color: var(--tcn-fg3); box-shadow: inset 0 0 0 0.5px transparent; transition: box-shadow .15s; cursor: text;
}
.tcn-search:focus-within { box-shadow: inset 0 0 0 0.5px var(--tcn-window-line), inset 0 0 0 1px var(--tcn-line); }
.tcn-search input { flex: 1; min-width: 0; height: 100%; background: transparent; border: 0; outline: none; font-size: 13px; color: var(--tcn-fg); }
.tcn-search input::placeholder { color: var(--tcn-fg3); }
.tcn-search input::-webkit-search-cancel-button { display: none; }

/* overview */
.tcn-ov-wrap { padding: 0 12px 10px; }
.tcn-ov {
  position: relative; height: 52px; border-radius: 8px; background: var(--tcn-well); overflow: hidden;
  box-shadow: inset 0 0 0 0.5px var(--tcn-line); cursor: crosshair; touch-action: none; outline: none;
}
.tcn-ov:focus-visible { outline: 2px solid var(--tcn-focus); outline-offset: 2px; }
.tcn-tick { position: absolute; top: 0; bottom: 0; width: 0.5px; background: var(--tcn-line); pointer-events: none; }
.tcn-tick > span { position: absolute; left: 5px; top: 3px; font-size: 11px; line-height: 14px; color: var(--tcn-fg3); white-space: nowrap; }
.tcn-mini { position: absolute; height: 4.5px; border-radius: 1.5px; background: var(--tcn-mini-llm); pointer-events: none; animation: tcn-fade .36s ease backwards; }
.tcn-mini[data-tone='tool'] { background: var(--tcn-mini-tool); }
.tcn-mini[data-tone='failed'] { background: var(--tcn-mini-fail); }
.tcn-window { position: absolute; top: 0; bottom: 0; border-radius: 4px; background: var(--tcn-window); box-shadow: inset 0 0 0 0.5px var(--tcn-window-line); pointer-events: none; }
.tcn-ov-now { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--tcn-now); pointer-events: none; }

/* table */
.tcn-table { position: relative; border-top: 1px solid var(--tcn-line); }
.tcn-grid { display: grid; grid-template-columns: var(--tcn-cols); column-gap: 10px; padding: 0 12px 0 10px; align-items: center; }
.tcn-grid > [role='columnheader'], .tcn-grid > [role='gridcell'] { display: flex; align-items: center; height: 28px; min-width: 0; }
.tcn-head { height: 28px; box-shadow: inset 0 -0.5px 0 var(--tcn-line); scrollbar-gutter: stable; scrollbar-width: thin; overflow: hidden; }
.tcn-hlabel { font-weight: 500; color: var(--tcn-fg3); }
.tcn-hbtn {
  display: inline-flex; align-items: center; gap: 3px; height: 20px; padding: 0 5px; margin: 0 -5px; border-radius: 5px;
  font-weight: 500; color: var(--tcn-fg3); cursor: pointer; white-space: nowrap; transition: color .15s, background-color .15s;
}
.tcn-hbtn:hover { color: var(--tcn-fg); background: var(--tcn-fill); }
.tcn-hbtn[data-on] { color: var(--tcn-fg); }
.tcn-hbtn .tcn-sort { --icon-stroke: 2.4; width: 10px; height: 10px; opacity: 0; transition: opacity .15s, transform .2s; }
.tcn-hbtn:hover .tcn-sort { opacity: .4; }
.tcn-hbtn[data-on] .tcn-sort { opacity: .7; }
.tcn-hbtn .tcn-sort.is-up { transform: rotate(180deg); }
.tcn-scroll { overflow-y: auto; overflow-x: hidden; scrollbar-gutter: stable; scrollbar-width: thin; overscroll-behavior: contain; }

.tcn-row {
  position: absolute; left: 0; right: 0; top: 0; height: 28px; cursor: default; outline: none;
  transition: transform .32s cubic-bezier(.2, .7, .2, 1), background-color .12s;
}
.tcn-row:hover { background: var(--tcn-hover); }
.tcn-row.is-open { background: var(--tcn-sel); }
.tcn-row:focus-visible, .tcn-seg-btn:focus-visible, .tcn-hbtn:focus-visible { outline: 2px solid var(--tcn-focus); outline-offset: -2px; }
.tcn-row.is-new > * { animation: tcn-row-in .38s cubic-bezier(.32, .72, .24, 1) backwards; }
.tcn-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--tcn-dot); }
.tcn-row[data-status='failed'] .tcn-dot { background: var(--tcn-red); }
.tcn-row[data-status='running'] .tcn-dot { background: var(--tcn-run); animation: tcn-pulse 1.4s ease-in-out infinite; }
.tcn-row[data-status='queued'] .tcn-dot { background: transparent; box-shadow: inset 0 0 0 1px var(--tcn-dot); }
.tcn-tile {
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 18px; height: 18px; border-radius: 5px;
  background: var(--tcn-raise); box-shadow: var(--tcn-raise-sh); color: var(--tcn-fg);
}
.tcn-tile.is-lg { width: 26px; height: 26px; border-radius: 7px; }
.tcn-name { font-size: 13px; line-height: 20px; flex-shrink: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tcn-detail { font-size: 12px; line-height: 20px; color: var(--tcn-fg3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.tcn-row[data-status='running'] .tcn-name,
.tcn-row[data-status='running'] [role='gridcell']:nth-child(5) > span { animation: tcn-shimmer-kf 1.4s linear infinite; }
.tcn-row[data-status='running'] .tcn-name { --tcn-sh: var(--tcn-fg); }
.tcn-row[data-status='running'] [role='gridcell']:nth-child(5) > span { --tcn-sh: var(--tcn-fg2); }
.tcn-row[data-status='running'] .tcn-name,
.tcn-row[data-status='running'] [role='gridcell']:nth-child(5) > span,
.tcn-shimmer {
  background: linear-gradient(90deg, var(--tcn-sh) 0%, var(--tcn-sh) 38%, var(--tcn-glint) 50%, var(--tcn-sh) 62%, var(--tcn-sh) 100%);
  background-size: 250% 100%; -webkit-background-clip: text; background-clip: text; color: transparent;
}
.tcn-shimmer { --tcn-sh: var(--tcn-fg3); animation: tcn-shimmer-kf 1.4s linear infinite; }
.tcn-code { flex-shrink: 0; height: 16px; padding: 0 5px; border-radius: 4px; font-size: 11px; font-weight: 500; line-height: 16px; color: var(--tcn-red-text); background: var(--tcn-red-bg); }
.tcn-retry { flex-shrink: 0; height: 16px; padding: 0 5px; border-radius: 4px; font-size: 11px; font-weight: 500; line-height: 16px; color: var(--tcn-fg2); background: var(--tcn-fill); }
.tcn-fail-text { color: var(--tcn-red-text); }

.tcn-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; width: 16px; height: 16px; padding: 2px; flex-shrink: 0; align-content: center; }
.tcn-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--tcn-agent); }
.tcn-mark i.off { opacity: 0; }
.tcn-mark.is-busy i { animation: tcn-twinkle 1.2s ease-in-out infinite both; }

.tcn-wf { position: relative; overflow: hidden; }
.tcn-strip { position: absolute; inset: 0; }
.tcn-queue { position: absolute; top: 13.5px; height: 1px; background: var(--tcn-queue); }
.tcn-bar-fill {
  position: absolute; top: 8px; height: 12px; border-radius: 4px; overflow: hidden;
  --tcn-b: var(--tcn-llm-bg); --tcn-l: var(--tcn-llm-line); --tcn-s: var(--tcn-llm-stripe);
  background:
    repeating-linear-gradient(-45deg, var(--tcn-s) 0 1.5px, transparent 1.5px 4px) 0 0 / var(--tcn-stripe) 100% no-repeat,
    var(--tcn-b);
  box-shadow: inset 0 0 0 0.5px var(--tcn-l);
}
.tcn-bar-fill[data-tone='tool'] { --tcn-b: var(--tcn-tool-bg); --tcn-l: var(--tcn-tool-line); --tcn-s: var(--tcn-tool-stripe); }
.tcn-bar-fill[data-tone='failed'] { --tcn-b: var(--tcn-red-bg); --tcn-l: var(--tcn-red-line); --tcn-s: var(--tcn-red-line); }
.tcn-row.is-new .tcn-bar-fill { animation: tcn-grow .52s cubic-bezier(.32, .72, .24, 1) 82ms backwards; transform-origin: left center; }
.tcn-sheen { position: absolute; inset: 0; border-radius: inherit; }
.tcn-sheen::before {
  content: ''; position: absolute; inset: 0 0 0 -60px; opacity: .7;
  background: linear-gradient(90deg, transparent, var(--tcn-bg), transparent) 0 0 / 60px 100% no-repeat;
  animation: tcn-sheen-kf 1.5s linear infinite;
}
.tcn-sheen::after { content: ''; position: absolute; top: 0; bottom: 0; right: 0; width: 24px; background: linear-gradient(90deg, transparent, var(--tcn-l)); animation: tcn-glow 1.1s ease-in-out infinite alternate; }
.tcn-wf-now { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--tcn-now); opacity: .55; }
.tcn-empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--tcn-fg3); pointer-events: none; }

.tcn-legend {
  position: absolute; z-index: 3; top: 25px; right: 12px; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px;
  border-radius: 10px; background: var(--tcn-bg); color: var(--tcn-fg2); pointer-events: none;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 10px 24px -8px rgba(0, 0, 0, 0.18), 0 1px 2px rgba(0, 0, 0, 0.05);
  opacity: 0; transform: translateY(-3px); transition: opacity .15s, transform .15s;
}
.dark .tcn-legend, [data-theme='dark'] .tcn-legend { background: var(--tcn-bg); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 10px 24px -8px rgba(0, 0, 0, 0.6); }
.tcn-legend.is-on { opacity: 1; transform: none; }
.tcn-legend-row { display: flex; align-items: center; gap: 8px; height: 16px; white-space: nowrap; }
.tcn-legend-row i, .tcn-t-fill { display: block; width: 22px; height: 10px; border-radius: 3px; background: var(--tcn-llm-bg); box-shadow: inset 0 0 0 0.5px var(--tcn-llm-line); }
.tcn-legend-row i[data-tone='queue'], .tcn-t-fill[data-tone='queue'] { height: 1px; border-radius: 0; background: var(--tcn-queue); box-shadow: none; }
.tcn-legend-row i[data-tone='wait'], .tcn-t-fill[data-tone='wait'] { background: repeating-linear-gradient(-45deg, var(--tcn-llm-stripe) 0 1.5px, transparent 1.5px 4px), var(--tcn-llm-bg); }
.tcn-legend-row i[data-tone='tool'], .tcn-t-fill[data-tone='tool'] { background: var(--tcn-tool-bg); box-shadow: inset 0 0 0 0.5px var(--tcn-tool-line); }
.tcn-legend-row i[data-tone='failed'], .tcn-t-fill[data-tone='failed'] { background: var(--tcn-red-bg); box-shadow: inset 0 0 0 0.5px var(--tcn-red-line); }

/* details */
.tcn-details {
  position: absolute; z-index: 2; top: 0; right: 0; bottom: 0; width: 440px; display: flex; flex-direction: column;
  background: var(--tcn-bg); box-shadow: -0.5px 0 0 rgba(0, 0, 0, 0.08), -16px 0 32px -18px rgba(0, 0, 0, 0.22);
}
.dark .tcn-details, [data-theme='dark'] .tcn-details { box-shadow: -0.5px 0 0 rgba(255, 255, 255, 0.1), -16px 0 32px -18px rgba(0, 0, 0, 0.7); }
.tcn-d-head { display: flex; align-items: center; gap: 10px; height: 54px; padding: 2px 8px 0 14px; flex-shrink: 0; }
.tcn-d-name { font-size: 13px; font-weight: 500; line-height: 18px; }
.tcn-d-detail { font-weight: 400; color: var(--tcn-fg3); }
.tcn-d-sub { color: var(--tcn-fg3); }
.tcn-badge { flex-shrink: 0; height: 20px; padding: 0 7px; border-radius: 5px; font-weight: 500; line-height: 20px; color: var(--tcn-ok-text); background: var(--tcn-ok-bg); }
.tcn-badge[data-status='failed'] { color: var(--tcn-red-text); background: var(--tcn-red-bg); }
.tcn-badge[data-status='running'] { color: var(--tcn-live-text); background: var(--tcn-live-bg); }
.tcn-badge[data-status='queued'] { color: var(--tcn-fg2); background: var(--tcn-fill); }
.tcn-icon-btn { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border-radius: 6px; color: var(--tcn-fg3); cursor: pointer; transition: background-color .15s, color .15s; }
.tcn-icon-btn:hover { background: var(--tcn-fill); color: var(--tcn-fg); }
.tcn-panel { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 14px 14px; }
.tcn-pre {
  margin: 0; padding: 12px; border-radius: 8px; background: var(--tcn-well); box-shadow: inset 0 0 0 0.5px var(--tcn-line);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 18px; white-space: pre-wrap; word-break: break-word;
  max-height: 250px; overflow: auto; outline: none;
}
.tcn-pre:focus-visible { outline: 2px solid var(--tcn-focus); outline-offset: 2px; }
.tcn-k { color: var(--tcn-fg2); }
.tcn-copy { position: absolute; top: 6px; right: 6px; }
.tcn-more { margin-top: 8px; height: 24px; padding: 0 9px; border-radius: 6px; font-weight: 500; color: var(--tcn-fg2); background: var(--tcn-fill); cursor: pointer; }
.tcn-error { margin-bottom: 8px; padding: 9px 12px; border-radius: 8px; color: var(--tcn-red-text); background: var(--tcn-red-bg); line-height: 18px; }
.tcn-wait { --tcn-sh: var(--tcn-fg3); padding: 6px 0; animation: tcn-shimmer-kf 1.8s linear infinite; background: linear-gradient(90deg, var(--tcn-sh) 0%, var(--tcn-sh) 38%, rgba(128, 128, 128, 0.25) 50%, var(--tcn-sh) 62%, var(--tcn-sh) 100%) 0 0 / 250% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; width: max-content; }
.tcn-none { padding: 6px 0; color: var(--tcn-fg3); }
.tcn-timing { display: flex; flex-direction: column; border-radius: 8px; background: var(--tcn-well); box-shadow: inset 0 0 0 0.5px var(--tcn-line); padding: 4px 12px; }
.tcn-t-row { display: grid; grid-template-columns: 110px minmax(0, 1fr) 56px; gap: 10px; align-items: center; height: 30px; }
.tcn-t-row + .tcn-t-row { box-shadow: 0 -0.5px 0 var(--tcn-line); }
.tcn-t-row.is-total { font-weight: 500; }
.tcn-t-row.is-total .tcn-muted { font-weight: 400; }
.tcn-t-track { position: relative; height: 10px; display: flex; align-items: center; }
.tcn-t-fill { position: absolute; height: 10px; width: auto; }
.tcn-t-fill[data-tone='queue'] { height: 1px; }
.tcn-retries { display: flex; flex-direction: column; gap: 2px; }
.tcn-r-row { display: flex; align-items: center; gap: 10px; padding: 8px 4px; }
.tcn-r-row + .tcn-r-row { box-shadow: 0 -0.5px 0 var(--tcn-line); }
.tcn-r-n { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; font-size: 11px; font-weight: 500; color: var(--tcn-red-text); background: var(--tcn-red-bg); flex-shrink: 0; }
.tcn-r-n.is-final { color: var(--tcn-ok-text); background: var(--tcn-ok-bg); }

.tcn-slide-enter-active, .tcn-slide-leave-active { transition: transform .28s cubic-bezier(.2, .7, .2, 1), opacity .28s; }
.tcn-slide-enter-from, .tcn-slide-leave-to { transform: translateX(24px); opacity: 0; }

/* footer */
.tcn-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; height: 40px; padding: 0 12px 0 14px; border-top: 1px solid var(--tcn-line); color: var(--tcn-fg3); }
.tcn-stat { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; }
.tcn-stat svg, .tcn-stat-ic { width: 14px; height: 14px; flex-shrink: 0; }
.tcn-fail-icon.is-on { color: var(--tcn-red); }
.tcn-live { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 7px; border-radius: 5px; font-weight: 500; color: var(--tcn-live-text); background: var(--tcn-live-bg); flex-shrink: 0; }
.tcn-live-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: tcn-pulse 1.4s ease-in-out infinite; }

/* responsive */
@container (max-width: 700px) {
  .tcn-grid { grid-template-columns: 16px minmax(0, 1fr) 64px 52px minmax(0, 1fr); }
  .tcn-col-agent { display: none !important; }
}
@container (max-width: 520px) {
  .tcn-grid { grid-template-columns: 16px minmax(0, 1.3fr) 48px minmax(0, 1fr); }
  .tcn-col-size { display: none !important; }
  .tcn-bar { flex-wrap: wrap; height: auto; }
  .tcn-seg { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .tcn-search { width: 100%; }
  .tcn-details { width: 100%; }
}
@container (max-width: 420px) {
  .tcn-hide-sm { display: none; }
  .tcn-live { padding: 0 7px; }
}

@media (prefers-reduced-motion: reduce) {
  .tcn *, .tcn *::before, .tcn *::after { animation: none !important; transition: none !important; }
}
</style>

<style>
@keyframes tcn-row-in { from { transform: translateY(6px); } }
@keyframes tcn-grow { from { transform: scaleX(0); } }
@keyframes tcn-pulse { 50% { opacity: .3; } }
@keyframes tcn-shimmer-kf { from { background-position: 100% 0; } to { background-position: -50% 0; } }
@keyframes tcn-sheen-kf { to { transform: translateX(100%); } }
@keyframes tcn-glow { from { opacity: .3; } to { opacity: 1; } }
@keyframes tcn-fade { from { opacity: 0; } }
@keyframes tcn-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: .2; } }
</style>
