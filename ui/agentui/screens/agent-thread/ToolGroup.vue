<script setup lang="ts">
import { computed, h, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import Spinner from '../../feedback/spinner/Spinner.vue'
import { secs, type ThreadLabels, type ThreadTool } from './thread'

const props = defineProps<{
  tools: ThreadTool[]
  labels: ThreadLabels
}>()

const id = useId()
const running = computed(() => props.tools.some(t => t.status === 'running'))
const failed = computed(() => props.tools.filter(t => t.status === 'failed').length)
const stopped = computed(() => !running.value && props.tools.some(t => t.status === 'stopped'))
const state = computed(() => (running.value ? 'running' : failed.value ? 'failed' : stopped.value ? 'stopped' : 'done'))

// A running group stays open; a beat after the last tool finishes it folds, unless one failed
const open = ref(running.value || failed.value > 0)
let touched = false
let foldTimer: ReturnType<typeof setTimeout> | undefined
watch(state, (s, before) => {
  if (touched) return
  if (s === 'running') open.value = true
  else if (s === 'failed') open.value = true
  else if (before === 'running') foldTimer = setTimeout(() => (open.value = false), 700)
})
function toggle() {
  touched = true
  clearTimeout(foldTimer)
  open.value = !open.value
}

// Running tools count up
const now = ref(0)
const root = ref<HTMLElement>()
useTicker(root, () => (now.value = Date.now()), { fps: 10, active: running })
onBeforeUnmount(() => clearTimeout(foldTimer))

function took(t: ThreadTool) {
  if (t.status === 'running') return t.startedAt && now.value ? secs(Math.max(0, now.value - t.startedAt)) : '0.0s'
  return t.ms !== undefined ? secs(t.ms) : ''
}
// Draws the time by itself, so the running clock leaves the rows alone
const ToolTime = (p: { tool: ThreadTool }) => h('span', { class: 'ath-tool-time ath-num' }, took(p.tool))
ToolTime.props = ['tool']
const total = computed(() => secs(Math.max(0, ...props.tools.map(t => t.ms ?? 0))))
const title = computed(() => {
  const n = props.tools.length
  if (state.value === 'running') return props.labels.runningTools(n)
  if (state.value === 'failed') return props.labels.failedTools(n, failed.value)
  if (state.value === 'stopped') return props.labels.stoppedTools(n)
  return props.labels.ranTools(n, total.value)
})
const statusWord = (t: ThreadTool) => (t.status === 'running' ? ', running' : t.status === 'failed' ? ', failed' : t.status === 'stopped' ? ', stopped' : ', done')
</script>

<template>
  <div ref="root" class="ath-tools" :data-open="open || undefined" :data-state="state">
    <button type="button" class="ath-tools-head" :aria-expanded="open" :aria-controls="id" @click="toggle">
      <span class="ath-tools-glyph" aria-hidden="true">
        <Spinner v-if="state === 'running'" :size="14" />
        <UIcon v-else-if="state === 'failed'" name="i-hugeicons-alert-02" class="size-3.5" />
        <UIcon v-else-if="state === 'stopped'" name="i-hugeicons-stop" class="size-3.5" />
        <UIcon v-else name="i-hugeicons-tick-02" class="size-3.5" />
      </span>
      <span :key="title" class="ath-tools-title">{{ title }}<span v-if="state === 'running'" class="ath-sheen" aria-hidden="true"><span><span>{{ title }}</span></span></span></span>
      <UIcon name="i-hugeicons-arrow-right-01" class="ath-tools-chev size-3" aria-hidden="true" />
    </button>
    <div :id="id" class="ath-tools-wrap" :inert="!open || undefined">
      <ul class="ath-tools-list">
        <li v-for="t in tools" :key="t.id" class="ath-tool" :data-status="t.status">
          <span class="ath-tool-mark" aria-hidden="true">
            <Spinner v-if="t.status === 'running'" :size="12" />
            <UIcon v-else-if="t.status === 'failed'" name="i-hugeicons-alert-02" class="size-3" />
            <UIcon v-else-if="t.status === 'stopped'" name="i-hugeicons-stop" class="size-3" />
            <UIcon v-else name="i-hugeicons-tick-02" class="size-3" />
          </span>
          <UIcon :name="t.icon ?? 'i-hugeicons-wrench-01'" class="ath-tool-icon size-[13px] shrink-0" aria-hidden="true" />
          <span class="ath-tool-label" dir="auto" :title="t.label">{{ t.label }}<span v-if="t.error" class="ath-tool-err"> · {{ t.error }}</span></span>
          <ToolTime :tool="t" />
          <span class="sr-only">{{ statusWord(t) }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style>
.ath-tools {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.ath-tools-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  margin-left: -8px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 13px;
  line-height: 20.8px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.ath-tools-head:hover {
  background: var(--as-hover);
  color: var(--as-text);
}
.ath-tools-glyph {
  display: grid;
  place-items: center;
  width: 14px;
  height: 14px;
  color: var(--as-muted);
}
.ath-tools[data-state="done"] .ath-tools-glyph { color: var(--as-file-sheet); }
.ath-tools[data-state="failed"] .ath-tools-glyph { color: var(--ath-red); }
.ath-tools-title {
  position: relative;
  white-space: nowrap;
  animation: ath-fade 320ms ease backwards;
}
/* A masked band slides over a copy of the words, which slide back as much and so stand still */
.ath-sheen {
  position: absolute;
  inset: 0;
  overflow: hidden;
  color: var(--as-ink);
  user-select: none;
}
.ath-sheen > span {
  display: block;
  width: 250%;
  -webkit-mask-image: linear-gradient(90deg, transparent 30%, #000 50%, transparent 70%);
  mask-image: linear-gradient(90deg, transparent 30%, #000 50%, transparent 70%);
  animation: ath-sheen 1.8s linear infinite;
}
.ath-sheen > span > span { display: block; width: 40%; animation: ath-sheen-hold 1.8s linear infinite; }
.ath-tools-chev {
  color: var(--as-faint);
  opacity: 0;
  transition: opacity 140ms ease, transform 240ms cubic-bezier(0.23, 1, 0.32, 1);
}
.ath-tools-head:hover .ath-tools-chev,
.ath-tools-head:focus-visible .ath-tools-chev {
  opacity: 1;
}
.ath-tools[data-open] .ath-tools-chev {
  transform: rotate(90deg);
}
.ath-tools-wrap {
  display: grid;
  grid-template-rows: 0fr;
  width: 100%;
  opacity: 0;
  transition: grid-template-rows 460ms cubic-bezier(0.23, 1, 0.32, 1), opacity 300ms ease;
}
.ath-tools[data-open] .ath-tools-wrap {
  grid-template-rows: 1fr;
  opacity: 1;
}
.ath-tools-list {
  min-height: 0;
  overflow: hidden;
  margin: 0 0 0 7px;
  padding: 0 0 0 12px;
  list-style: none;
  box-shadow: inset 1px 0 0 var(--as-line);
}
.ath-tool {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  color: var(--as-text);
  font-size: 13px;
  line-height: 20.8px;
  transform: translateY(-4px);
  transition: transform 460ms cubic-bezier(0.23, 1, 0.32, 1);
}
.ath-tools[data-open] .ath-tool {
  transform: none;
}
.ath-tool-mark {
  display: grid;
  place-items: center;
  width: 12px;
  height: 12px;
  flex: none;
  color: var(--as-muted);
}
.ath-tool[data-status="done"] .ath-tool-mark {
  color: var(--as-file-sheet);
  animation: ath-pop 320ms cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
.ath-tool[data-status="failed"] .ath-tool-mark { color: var(--ath-red); }
.ath-tool-icon { color: var(--as-faint); }
.ath-tool-label {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ath-tool-err { color: var(--as-muted); }
.ath-tool-time {
  flex: none;
  color: var(--as-faint);
  font-size: 12px;
  line-height: 19.2px;
}
@keyframes ath-pop {
  from { transform: scale(0.4); opacity: 0; }
}
@keyframes ath-fade {
  from { opacity: 0; }
}
@keyframes ath-sheen {
  from { transform: translateX(-90%); }
  to { transform: translateX(30%); }
}
@keyframes ath-sheen-hold {
  from { transform: translateX(225%); }
  to { transform: translateX(-75%); }
}
@media (prefers-reduced-motion: reduce) {
  .ath-tools-wrap, .ath-tool { transition: none; }
  .ath-tool-mark, .ath-tools-title { animation: none !important; }
  .ath-sheen { display: none; }
}
</style>
