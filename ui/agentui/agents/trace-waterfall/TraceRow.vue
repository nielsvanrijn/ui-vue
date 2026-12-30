<script setup lang="ts">
import { computed, inject } from 'vue'
import { calmTexts } from '../_shared/calm'
import { metaOf, sameRow, traceRowsKey, type Row } from './row'
import { STATUS_LABEL } from './trace'
import type { TraceSpan } from './trace'
import TracePart from './TracePart.vue'

const props = defineProps<{ id: string, run: string }>()

const rows = inject(traceRowsKey)!
const r = computed<Row>((old) => {
  const next = rows.byId.value.get(props.id)
  return !next || (old && sameRow(old, next)) ? old! : next
})
const meta = computed(() => metaOf(r.value, r.value.span.end == null ? rows.now.value : 0, rows.formatCost))
const calm = calmTexts()
const label = computed(() => calm('', r.value.span, () => `${r.value.span.name}, ${rows.kindLabel(r.value)}, ${STATUS_LABEL[r.value.span.status]}, ${meta.value}`))
const hidden = computed(() => rows.hidden.value.has(props.id))
const folded = computed(() => rows.folded.value.has(props.id))
const open = computed(() => rows.open.value === props.id)
const tab = computed(() => rows.tab.value === props.id)
const slowest = computed(() => rows.slowest.value === props.id)

const Icon = (p: { span: TraceSpan }) => rows.icon()?.({ span: p.span, size: 12 }) as never
Icon.props = ['span']
</script>

<template>
  <div
    :data-id="id"
    :data-run="run"
    role="treeitem"
    class="trwc-row"
    :data-hidden="hidden || undefined"
    :data-open="open || undefined"
    :aria-level="r.level"
    :aria-expanded="r.hasChildren ? !folded : undefined"
    :aria-selected="open"
    :aria-label="label"
    :tabindex="tab ? 0 : -1"
    @keydown="rows.onKey($event, r)"
    @focus="rows.onFocus(id)"
    @click="rows.onClick(id)"
  >
    <div class="trwc-name flex h-[30px] min-w-0 items-center">
      <span v-if="r.level > 1" class="trwc-guides h-full shrink-0" :style="{ width: `${(r.level - 1) * 14}px` }" aria-hidden="true" />
      <span class="trwc-chev" :data-folded="folded || undefined" aria-hidden="true" @click.stop="r.hasChildren && rows.fold(id, !folded)">
        <UIcon v-if="r.hasChildren" name="i-hugeicons-arrow-down-01" class="block size-3" />
      </span>
      <span class="trwc-icon" aria-hidden="true">
        <Icon v-if="rows.icon()" :span="r.span" />
        <UIcon v-else-if="r.span.icon" :name="r.span.icon" class="size-3" />
        <span v-else class="size-2 rounded-[2px]" :data-kind="r.span.kind" :style="{ background: `var(--trwc-${r.span.kind === 'subagent' ? 'agent' : r.span.kind}-mark)` }" />
      </span>
      <span class="flex min-w-0 flex-1 items-center gap-1.5 ps-2">
        <span class="max-w-full shrink-0 truncate" :class="r.span.kind === 'agent' || r.span.kind === 'subagent' ? 'font-medium text-(--trwc-strong)' : 'text-(--trwc-text)'">{{ r.span.name }}</span>
        <span v-if="r.span.detail" class="trwc-detail min-w-0 truncate text-xs leading-5 text-(--trwc-muted)">{{ r.span.detail }}</span>
        <span class="trwc-meta ms-auto shrink-0 text-xs text-(--trwc-soft) tabular-nums">{{ meta }}</span>
      </span>
      <span v-if="r.hasChildren && folded" class="trwc-count">+{{ r.descendants }}</span>
      <svg v-if="r.span.status === 'running' && !r.hasChildren" viewBox="0 0 12 12" class="trwc-spin ms-1 size-3 shrink-0" aria-hidden="true"><circle cx="6" cy="6" r="4.25" fill="none" stroke="var(--trwc-accent)" stroke-width="1.25" opacity="0.25" /><path d="M6 1.75a4.25 4.25 0 0 1 4.25 4.25" fill="none" stroke="var(--trwc-accent)" stroke-width="1.25" stroke-linecap="round" /></svg>
      <UIcon v-if="r.span.status === 'failed'" name="i-lucide-triangle-alert" class="ms-1 size-3 shrink-0 text-(--trwc-red-text)" aria-hidden="true" />
    </div>

    <div class="trwc-lane relative h-[30px] min-w-0">
      <TracePart
        class="trwc-bar"
        :start="r.span.start"
        :end="r.span.end"
        :run="run"
        :data-kind="r.span.kind === 'subagent' ? 'agent' : r.span.kind"
        :data-status="r.span.status"
        :data-folded="folded || undefined"
      />
      <!-- Outside the bar: a sweep inside something that moves itself would wake the page for every frame -->
      <template v-if="r.span.status === 'running'">
        <TracePart class="trwc-over trwc-sweep" :start="r.span.start" :end="r.span.end" :run="run" ahead :data-folded="folded || undefined" />
        <TracePart class="trwc-over trwc-glow" :start="r.span.start" :end="r.span.end" :run="run" :data-kind="r.span.kind === 'subagent' ? 'agent' : r.span.kind" :data-folded="folded || undefined" />
      </template>
      <TracePart
        v-for="m in r.marks"
        :key="m.id"
        :start="m.start"
        :end="m.end"
        :run="run"
        class="trwc-mark"
        :rest="!folded"
        :data-on="folded || undefined"
        :data-kind="m.status === 'failed' ? 'failed' : m.kind"
      />
      <TracePart class="trwc-chip" :start="r.span.start" :end="r.span.end" :run="run" tail>
        <span class="text-xs tabular-nums" :class="[r.span.status === 'failed' ? 'text-(--trwc-red-text)' : 'text-(--trwc-soft)', r.span.status === 'running' && 'trwc-shine']">{{ meta }}</span>
        <span v-if="slowest" class="trwc-slowest">Slowest</span>
      </TracePart>
    </div>
  </div>
</template>
