<script lang="ts">
export interface WfRunStep {
  node: string
  title: string
  kind: WfKind
  state: 'running' | 'done' | 'failed'
  ms: number
  credits: number
  error?: string
}
export interface WfRun {
  n: number
  at: string
  planned: number
  state: 'running' | 'done' | 'failed'
  steps: WfRunStep[]
}
export interface WfIssue { node: string, title: string, icon: string, meta: string, tag: string, tone: 'ok' | 'warn' }
export type WfRunTab = 'payload' | 'triggers' | 'errors' | 'timeline' | 'runs'

const TABS: { id: WfRunTab, label: string, icon: string }[] = [
  { id: 'payload', label: 'Payload', icon: 'i-hugeicons-code' },
  { id: 'triggers', label: 'Triggers', icon: 'i-hugeicons-flash' },
  { id: 'errors', label: 'Errors', icon: 'i-hugeicons-alert-02' },
  { id: 'timeline', label: 'Timeline', icon: 'i-hugeicons-clock-01' },
  { id: 'runs', label: 'Runs', icon: 'i-hugeicons-play-circle' },
]
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from 'vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import { KIND_LABEL, credits, duration, type WfKind } from './workflow'

const props = defineProps<{
  runs: WfRun[]
  payload: unknown
  triggers: WfIssue[]
  errors: WfIssue[]
  running: boolean
  /** Run is off, e.g. while loading */
  disabled?: boolean
  empty?: boolean
  height: number
  minHeight: number
  maxHeight: number
}>()
const emit = defineEmits<{ run: [], close: [], focusNode: [id: string], 'update:height': [h: number] }>()
const tab = defineModel<WfRunTab>('tab', { required: true })

const total = (r: WfRun) => r.steps.reduce((s, x) => s + x.ms, 0)
const cost = (r: WfRun) => r.steps.reduce((s, x) => s + x.credits, 0)
const folded = reactive<Record<number, boolean>>({})

const latest = computed(() => props.runs[0])
const timeline = computed(() => {
  const r = latest.value
  if (!r) return []
  const sum = Math.max(1, total(r))
  let at = 0
  return r.steps.map((s) => {
    const row = { ...s, left: (at / sum) * 100, width: (s.ms / sum) * 100 }
    at += s.ms
    return row
  })
})

const tabsEl = useTemplateRef<HTMLElement>('tabs')
function tabKey(e: KeyboardEvent) {
  const i = TABS.findIndex(t => t.id === tab.value)
  let n = i
  if (e.key === 'ArrowRight') n = (i + 1) % TABS.length
  else if (e.key === 'ArrowLeft') n = (i - 1 + TABS.length) % TABS.length
  else if (e.key === 'Home') n = 0
  else if (e.key === 'End') n = TABS.length - 1
  else return
  e.preventDefault()
  tab.value = TABS[n]!.id
  nextTick(() => tabsEl.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus())
}

// Top edge: drag or arrow keys resize the panel
const dragging = ref(false)
function startResize(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  const scale = el.getBoundingClientRect().width / el.offsetWidth || 1
  const y0 = e.clientY
  const h0 = props.height
  dragging.value = true
  el.setPointerCapture(e.pointerId)
  const move = (ev: PointerEvent) => emit('update:height', clamp(h0 - (ev.clientY - y0) / scale))
  const up = () => { dragging.value = false; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up) }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
}
const clamp = (h: number) => Math.round(Math.min(props.maxHeight, Math.max(props.minHeight, h)))
function resizeKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 60 : 16
  if (e.key === 'ArrowUp') emit('update:height', clamp(props.height + step))
  else if (e.key === 'ArrowDown') emit('update:height', clamp(props.height - step))
  else if (e.key === 'Home') emit('update:height', props.minHeight)
  else if (e.key === 'End') emit('update:height', props.maxHeight)
  else return
  e.preventDefault()
}
</script>

<template>
  <section class="wfb-run" aria-label="Run" :style="{ height: `${height}px` }" :class="dragging && 'select-none'" @keydown.esc="emit('close')">
    <div
      class="absolute inset-x-0 -top-[3px] z-10 h-1.5 cursor-row-resize focus-visible:bg-(--as-focus) focus-visible:outline-none"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize run panel"
      :aria-valuenow="height"
      :aria-valuemin="minHeight"
      :aria-valuemax="maxHeight"
      tabindex="0"
      @pointerdown="startResize"
      @keydown="resizeKey"
    />
    <header class="flex h-11 shrink-0 items-center justify-between gap-2 px-2.5 shadow-[inset_0_-0.5px_0_var(--as-line)]">
      <div ref="tabs" role="tablist" aria-label="Run details" class="flex gap-0.5" @keydown="tabKey">
        <button
          v-for="t in TABS"
          :id="`wfb-tab-${t.id}`"
          :key="t.id"
          type="button"
          role="tab"
          :aria-selected="tab === t.id"
          aria-controls="wfb-run-body"
          :tabindex="tab === t.id ? 0 : -1"
          class="flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px]"
          :class="tab === t.id ? 'bg-(--as-chip) text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)'"
          @click="tab = t.id"
        >
          <UIcon :name="t.icon" class="size-3.5" />{{ t.label }}
          <span v-if="t.id === 'errors' && errors.length && !empty" class="rounded px-1 text-[11px]/4 text-(--wfb-warn) bg-(--wfb-warn-soft)">{{ errors.length }}</span>
        </button>
      </div>
      <button type="button" class="as-icon-btn" aria-label="Close run panel" @click="emit('close')">
        <UIcon name="i-hugeicons-cancel-01" class="size-4" />
      </button>
    </header>

    <div id="wfb-run-body" role="tabpanel" :aria-labelledby="`wfb-tab-${tab}`" class="min-h-0 flex-1 overflow-y-auto px-1.5 pt-1.5 pb-2">
      <!-- Payload -->
      <div v-if="tab === 'payload'" class="px-1.5 pt-1.5">
        <div class="wfb-group mb-1.5">Test payload</div>
        <pre class="wfb-code">{{ JSON.stringify(payload, null, 2) }}</pre>
      </div>

      <!-- Triggers / Errors -->
      <template v-else-if="tab === 'triggers' || tab === 'errors'">
        <ul v-if="(tab === 'triggers' ? triggers : errors).length && !empty">
          <li v-for="t in (tab === 'triggers' ? triggers : errors)" :key="t.node + t.meta">
            <button type="button" class="wfb-row" @click="emit('focusNode', t.node)">
              <UIcon :name="t.icon" class="size-4 shrink-0 text-(--as-muted)" />
              <span class="wfb-row__name" :title="t.title">{{ t.title }}</span>
              <span class="min-w-0 flex-1 truncate text-xs text-(--as-muted)">{{ t.meta }}</span>
              <span class="wfb-tagx" :data-tone="t.tone">{{ t.tag }}</span>
            </button>
          </li>
        </ul>
        <EmptyState v-else bare tall :icon="tab === 'triggers' ? 'i-hugeicons-flash' : 'i-hugeicons-checkmark-circle-02'" :title="tab === 'triggers' ? 'No triggers yet' : 'No errors'" :text="tab === 'triggers' ? 'Add a trigger to start the workflow.' : 'Every node is set up.'" />
      </template>

      <!-- Timeline -->
      <template v-else-if="tab === 'timeline'">
        <ul v-if="timeline.length" class="flex flex-col gap-0.5">
          <li v-for="s in timeline" :key="s.node" class="flex h-[30px] items-center gap-3 px-2">
            <span class="w-40 shrink-0 truncate text-[13px] text-(--as-ink)" :title="s.title">{{ s.title }}</span>
            <span class="relative h-2 flex-1 rounded bg-(--as-line-soft)">
              <i class="absolute inset-y-0 rounded" :class="s.state === 'failed' ? 'bg-(--wfb-warn)' : s.state === 'running' ? 'wfb-bar-run bg-(--as-accent)' : 'bg-(--as-faint)'" :style="{ left: `${s.left}%`, width: `max(3px, ${s.width}%)` }" />
            </span>
            <span class="w-[132px] shrink-0 text-right text-xs text-(--as-muted)">{{ s.state === 'running' ? '' : duration(s.ms) }}</span>
          </li>
        </ul>
        <EmptyState v-else bare tall icon="i-hugeicons-clock-01" title="No timeline yet" text="Run the workflow to see how long each step takes." />
      </template>

      <!-- Runs -->
      <template v-else>
        <div v-if="runs.length">
          <section v-for="r in runs" :key="r.n">
            <button type="button" class="wfb-row text-(--as-ink)" :aria-expanded="!folded[r.n]" @click="folded[r.n] = !folded[r.n]">
              <span class="grid size-4 shrink-0 place-items-center">
                <span v-if="r.state === 'running'" class="wfb-spin size-3!" aria-hidden="true" />
                <span v-else class="wfb-mark" :data-tone="r.state === 'failed' ? 'warn' : 'ok'"><UIcon :name="r.state === 'failed' ? 'i-hugeicons-cancel-01' : 'i-hugeicons-tick-02'" class="size-2.5" /></span>
              </span>
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3 shrink-0 text-(--as-muted) transition-transform" :class="folded[r.n] && '-rotate-90'" />
              <b class="font-medium">Test run</b>
              <span class="text-(--as-faint)">#{{ r.n }}</span>
              <span class="min-w-0 flex-1 truncate text-xs text-(--as-muted)">{{ r.at }}</span>
              <span class="w-16 shrink-0 text-xs text-(--as-muted)">{{ duration(total(r)) }}</span>
              <span class="w-40 shrink-0 text-right text-xs text-(--as-text)">{{ credits(cost(r)) }}</span>
            </button>
            <ol v-if="!folded[r.n]" class="pl-5">
              <li v-for="(s, i) in r.steps" :key="s.node" class="wfb-step-in">
                <button
                  type="button"
                  class="wfb-row text-(--as-ink)"
                  :aria-label="`${s.title}, ${KIND_LABEL[s.kind]}, step ${i + 1} of ${r.planned}, ${s.state === 'running' ? 'running' : s.state === 'failed' ? `failed: ${s.error}` : `done in ${duration(s.ms)}, ${credits(s.credits)}`}`"
                  @click="emit('focusNode', s.node)"
                >
                  <span class="grid size-4 shrink-0 place-items-center">
                    <span v-if="s.state === 'running'" class="wfb-spin size-3!" aria-hidden="true" />
                    <span v-else class="wfb-mark" :data-tone="s.state === 'failed' ? 'warn' : 'ok'" aria-hidden="true"><UIcon :name="s.state === 'failed' ? 'i-hugeicons-cancel-01' : 'i-hugeicons-tick-02'" class="size-2.5" /></span>
                  </span>
                  <span class="wfb-row__name" :title="s.title" dir="auto">{{ s.title }}</span>
                  <span class="rounded bg-(--as-chip) px-1.5 text-[11px]/4 text-(--as-muted)">{{ KIND_LABEL[s.kind] }}</span>
                  <span class="rounded px-[5px] text-[11px]/4 text-(--as-muted) shadow-[inset_0_0_0_0.5px_var(--as-line-strong)]">{{ i + 1 }}/{{ r.planned }}</span>
                  <span v-if="s.state === 'failed'" class="min-w-0 flex-1 truncate text-xs text-(--wfb-warn)">{{ s.error }}</span>
                  <span v-else class="flex-1" />
                  <span class="w-16 shrink-0 text-right text-xs text-(--as-muted)" :class="s.state === 'running' && 'w-auto!'">{{ s.state === 'running' ? 'Running…' : duration(s.ms) }}</span>
                  <span class="w-24 shrink-0 text-right text-xs text-(--as-text)">{{ s.state === 'running' ? '' : credits(s.credits) }}</span>
                </button>
              </li>
            </ol>
          </section>
        </div>
        <EmptyState v-else bare tall title="No runs yet" text="Press Run to test the workflow with the sample payload." />
      </template>
    </div>

    <footer class="flex h-11 shrink-0 justify-center p-2 shadow-[inset_0_0.5px_0_var(--as-line)]">
      <button type="button" class="wfb-btn" :disabled="running || disabled" @click="emit('run')">
        <template v-if="running"><span class="wfb-spin size-3!" aria-hidden="true" />Running…</template>
        <template v-else-if="runs.length"><UIcon name="i-hugeicons-arrow-right-01" class="size-3.5 text-(--as-muted)" />Run again</template>
        <template v-else>Start test run</template>
      </button>
    </footer>
  </section>
</template>
