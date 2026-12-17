<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { FLOW_SHEET, FLOW_TITLE, SHEETS_ICON, sheetRows } from './workflow'

// The sheet the workflow reads and writes, as a sheet over the canvas. Rows the live run changed are
// tinted. Focus goes to Close; Esc closes.
const props = defineProps<{
  /** The live run wrote rows 2 and 3 */
  written?: boolean
}>()

const emit = defineEmits<{ close: [] }>()

const rows = computed(() => sheetRows(!!props.written))
const closeBtn = useTemplateRef<HTMLButtonElement>('closeBtn')
onMounted(() => closeBtn.value?.focus())

function key(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    emit('close')
  }
}
</script>

<template>
  <div class="caw-sheet" role="dialog" :aria-label="FLOW_SHEET" @keydown="key">
    <header class="caw-sheet__head">
      <span class="caw-tile"><UIcon :name="SHEETS_ICON" class="size-[13px]" /></span>
      <span class="grid min-w-0 flex-1">
        <b class="truncate font-medium text-(--as-strong)">{{ FLOW_SHEET }}</b>
        <small class="truncate text-xs text-(--as-muted)">Google Sheets{{ written ? ' · 2 rows updated just now' : '' }}</small>
      </span>
      <span class="flex gap-0.5">
        <UTooltip text="Copy link">
          <button type="button" class="caw-sheet__icon" aria-label="Copy link">
            <UIcon name="i-hugeicons-copy-01" class="size-[15px]" />
          </button>
        </UTooltip>
        <UTooltip text="Open in Sheets">
          <button type="button" class="caw-sheet__icon" aria-label="Open in Google Sheets">
            <UIcon name="i-hugeicons-link-square-02" class="size-[15px]" />
          </button>
        </UTooltip>
        <UTooltip text="Close">
          <button ref="closeBtn" type="button" class="caw-sheet__icon" aria-label="Close" @click="emit('close')">
            <UIcon name="i-hugeicons-cancel-01" class="size-[15px]" />
          </button>
        </UTooltip>
      </span>
    </header>
    <div class="min-h-0 flex-1 overflow-auto" tabindex="0" role="region" :aria-label="`${FLOW_SHEET} rows`">
      <table class="caw-sheet__table">
        <thead>
          <tr>
            <th scope="col">
              <span class="sr-only">Row</span>
            </th>
            <th scope="col">
              Scheduled date
            </th>
            <th scope="col">
              Platform
            </th>
            <th scope="col">
              Topic
            </th>
            <th scope="col">
              Content
            </th>
            <th scope="col">
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.n" :data-changed="r.changed || undefined">
            <td class="caw-sheet__n">
              {{ r.n }}
            </td>
            <td class="caw-sheet__mark tabular-nums">
              {{ r.date }}
            </td>
            <td>{{ r.platform }}</td>
            <td dir="auto">
              {{ r.topic }}
            </td>
            <td class="caw-sheet__mark" dir="auto">
              {{ r.content }}
            </td>
            <td>
              <span class="caw-chip" :data-status="r.status === 'Scheduled' || r.status === 'Posted' ? 'done' : r.status === 'Idea' ? 'live' : undefined">{{ r.status }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer v-if="written" class="caw-sheet__foot">
      <i aria-hidden="true" />Changed by {{ FLOW_TITLE }} – Mon 7 Dec, 09:00
    </footer>
  </div>
</template>

<style>
.caw-sheet {
  position: absolute;
  inset: 8px;
  z-index: 20;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 16px 40px -12px rgba(0, 0, 0, 0.35);
  animation: caw-sheet-in 260ms var(--as-ease) backwards;
}
.caw-sheet__head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 10px;
  height: 52px;
  padding: 0 10px 0 14px;
  box-shadow: inset 0 -0.5px 0 var(--as-line);
  line-height: 18px;
}
.caw-sheet__icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-muted);
}
.caw-sheet__icon:hover {
  background: var(--as-hover);
  color: var(--as-ink);
}
.caw-sheet__icon:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -2px;
}
.caw-sheet__table {
  width: 100%;
  border-collapse: collapse;
  color: var(--as-ink);
  font-size: 13px;
  line-height: 18px;
}
.caw-sheet__table th {
  position: sticky;
  top: 0;
  height: 36px;
  padding: 0 12px;
  background: var(--as-card);
  box-shadow: inset 0 -0.5px 0 var(--as-line);
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
  text-align: start;
  white-space: nowrap;
}
.caw-sheet__table td {
  padding: 12px;
  box-shadow: inset 0 -0.5px 0 var(--as-line);
  vertical-align: top;
}
.caw-sheet__table td:nth-child(2) {
  white-space: nowrap;
}
.caw-sheet__n {
  width: 44px;
  color: var(--as-muted);
  font-size: 12px;
  text-align: center;
}
tr[data-changed] .caw-sheet__n {
  color: var(--caw-blue);
}
tr[data-changed] .caw-sheet__mark {
  background: color-mix(in srgb, var(--caw-blue) 9%, transparent);
}
.caw-sheet__foot {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px;
  box-shadow: inset 0 0.5px 0 var(--as-line);
  color: var(--as-muted);
  font-size: 12px;
}
.caw-sheet__foot i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--caw-blue);
  opacity: 0.7;
}
@keyframes caw-sheet-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .caw-sheet {
    animation: none;
  }
}
</style>
