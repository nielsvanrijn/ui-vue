<script setup lang="ts">
import { computed, provide, ref, shallowRef, useId } from 'vue'
import Gloss from '../_shared/Gloss.vue'
import { formatMs, toolCallGroupKey, useStopwatch, type ToolCallSummary } from './tool-call'

export interface ToolCallGroupProps {
  /** Header label once nothing is running – defaults to "Used N tools" */
  label?: string
  /** Shimmering header label while any card is running */
  runningLabel?: string
  /** Total in ms – otherwise the sum of the cards' durations, or the time measured while running */
  duration?: number
  defaultOpen?: boolean
  /** Expanded state, for v-model:open */
  open?: boolean
}

const props = withDefaults(defineProps<ToolCallGroupProps>(), {
  open: undefined,
  runningLabel: 'Using tools…',
  defaultOpen: false,
})
const emit = defineEmits<{ 'update:open': [open: boolean] }>()

const listId = `${useId()}-list`
const openState = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? openState.value)
function toggle() {
  const next = !isOpen.value
  if (props.open === undefined) openState.value = next
  emit('update:open', next)
}

const cards = shallowRef<{ id: symbol, read: () => ToolCallSummary }[]>([])
provide(toolCallGroupKey, {
  register: (id, read) => (cards.value = [...cards.value, { id, read }]),
  unregister: id => (cards.value = cards.value.filter(c => c.id !== id)),
})
const calls = computed(() => cards.value.map(c => c.read()))

const running = computed(() => calls.value.some(c => c.status === 'running'))
const failed = computed(() => calls.value.filter(c => c.status === 'error').length)

// Counts from the earliest running card that knows when it started, so the group never shows less than its cards
const since = computed(() =>
  calls.value.reduce<number | undefined>(
    (min, c) => (c.status === 'running' && c.startedAt != null && (min == null || c.startedAt < min) ? c.startedAt : min),
    undefined,
  ),
)
const root = ref<HTMLElement>()
const measured = useStopwatch(root, running, since, true)
const ms = computed(() => {
  if (running.value) return measured.value
  const all = calls.value
  const sum = all.length && all.every(c => c.duration != null) ? all.reduce((t, c) => t + (c.duration ?? 0), 0) : null
  return props.duration ?? sum ?? measured.value
})

const count = computed(() => `Used ${calls.value.length.toLocaleString('en-US')} ${calls.value.length === 1 ? 'tool' : 'tools'}`)
const title = computed(() => (running.value ? props.runningLabel : (props.label ?? count.value)))
const icons = computed(() => calls.value.slice(-3).map((c, i) => ({ key: calls.value.length - 3 + i, icon: c.icon })))
</script>

<template>
  <div ref="root" class="tcc-group" :data-running="running || undefined" :data-open="isOpen || undefined">
    <span class="tcc-sr" role="status" aria-live="polite">
      {{ running ? runningLabel : `${count}${failed ? `, ${failed} failed` : ''}` }}
    </span>

    <button type="button" class="tcc-group__head" :aria-expanded="isOpen" :aria-controls="listId" @click="toggle">
      <span class="tcc-group__stack" aria-hidden="true">
        <span v-for="item in icons" :key="item.key" class="tcc__icon">
          <UIcon :name="item.icon ?? 'i-lucide-wrench'" mode="svg" />
        </span>
      </span>

      <span :key="running ? 'busy' : 'done'" class="tcc-group__title">
        <span class="tcc-group__label" :class="running && 'tcc__shine'">{{ title }}<Gloss v-if="running" :text="title" /></span>
        <span v-if="!running && failed > 0" class="tcc-group__failed">· {{ failed }} failed</span>
        <span v-if="ms != null" class="tcc-group__time">· {{ formatMs(ms, running) }}</span>
      </span>

      <svg class="tcc__chevron" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M3.5 5.25 6 7.75l2.5-2.5" />
      </svg>
    </button>

    <div :id="listId" class="tcc__body" :inert="!isOpen || undefined">
      <div class="tcc__clip">
        <div class="tcc-group__list">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

<style>
/* Group: one quiet line with the tool icons stacked on small white tiles, the cards below */
.tcc-group { display: grid; }
.tcc-group__head {
  all: unset;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  justify-self: start;
  max-width: 100%;
  min-height: 32px;
  margin-left: -6px;
  padding: 4px 10px 4px 6px;
  border-radius: 8px;
  color: var(--tcc-ink);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.tcc-group__stack { display: flex; flex: none; padding: 0.5px; }
.tcc-group__stack .tcc__icon {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--tcc-card);
  box-shadow: var(--tcc-shadow);
  animation: tcc-pop 420ms var(--tcc-ease) backwards;
}
.tcc-group__stack .tcc__icon + .tcc__icon { margin-left: -4px; }
.tcc-group__stack .tcc__icon > svg { width: 12px; height: 12px; stroke-width: 1.5; }
.tcc-group__stack .tcc__icon > svg.iconify { width: 10.5px; height: 10.5px; }
.tcc-group__stack .tcc__icon > svg.iconify * { stroke-width: 2.57; }
.tcc-group__title {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
  animation: tcc-in 360ms var(--tcc-ease) backwards;
}
.tcc-group__label {
  position: relative;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: inherit;
  font-weight: 500;
}
.tcc-group__label.tcc__shine { color: var(--tcc-muted); }
.tcc-group__failed { flex: none; color: var(--tcc-red); }
.tcc-group__time { flex: none; color: var(--tcc-faint); font-variant-numeric: tabular-nums; }
.tcc-group__list { display: grid; gap: 8px; padding: 6px 0 2px; }
</style>
