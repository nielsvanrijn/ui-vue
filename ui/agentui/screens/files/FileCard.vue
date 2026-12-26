<script lang="ts">
export type FileType = 'PDF' | 'XLS' | 'DOC'

/** Bars per row of the page drawing, as relative widths; 0 leaves a gap */
const ROWS: Record<FileType, number[][]> = {
  PDF: [[1], [1, 1], [1, 2]],
  XLS: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
  DOC: [[1], [1, 1, 1], [1, 1], [1, 1, 1], [1, 2, 1], [1, 1, 0]],
}

export const FILE_KIND: Record<FileType, string> = { PDF: 'PDF', XLS: 'Spreadsheet', DOC: 'Document' }
</script>

<script setup lang="ts">
defineProps<{
  name: string
  type: FileType
  /** Rise-in delay in seconds, for a staggered entrance */
  delay?: number
}>()
defineEmits<{ open: [] }>()
defineSlots<{ meta?: () => unknown }>()
</script>

<template>
  <div class="fls-rise fls-file-wrap" :style="{ animationDelay: `${delay ?? 0}s` }" :title="name">
    <button type="button" class="fls-file" @click="$emit('open')">
      <span class="fls-file__preview">
        <span class="fls-doc" aria-hidden="true">
          <span class="fls-doc__art">
            <span class="fls-doc__page">
              <span v-if="type === 'PDF'" class="fls-doc__image" />
              <span class="fls-doc__rows">
                <span v-for="(row, r) in ROWS[type]" :key="r" class="fls-doc__row" :data-head="type === 'XLS' && r === 0 || undefined">
                  <i v-for="(w, c) in row" :key="c" :style="{ flexGrow: w || 1, visibility: w ? undefined : 'hidden' }" />
                </span>
              </span>
            </span>
            <span class="fls-doc__type" :data-type="type">{{ type }}</span>
          </span>
        </span>
      </span>
      <b class="fls-file__name">{{ name }}</b>
      <span class="fls-meta">
        <slot name="meta" />
      </span>
    </button>
  </div>
</template>

<style>
@keyframes fls-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
.fls-rise {
  animation: fls-rise 0.42s var(--as-ease) backwards;
}
.fls-file-wrap {
  width: 239px;
}
.fls-file {
  display: grid;
  width: 100%;
  text-align: left;
}
.fls-file__preview {
  display: block;
  height: 152px;
  padding: 3px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.02);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
  transition: box-shadow 0.16s ease;
}
:where(.dark, [data-theme="dark"]) .fls-file__preview {
  background: rgba(255, 255, 255, 0.03);
}
.fls-file:hover .fls-file__preview {
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
}
.fls-doc {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.fls-doc__art {
  position: relative;
  margin-left: 9px;
}
.fls-doc__page {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 52px;
  padding: 10px 10px 22px;
  border-radius: 5px 9px 5px 5px;
  background: var(--as-card);
  box-shadow: 0 0 0 1px var(--fls-page-ring, rgba(0, 0, 0, 0.1)), 0 4px 8px -2px rgba(0, 0, 0, 0.067), 0 2px 3px -2px rgba(0, 0, 0, 0.067);
  transition: transform 0.42s var(--as-ease);
}
:where(.dark, [data-theme="dark"]) .fls-doc__page {
  --fls-page-ring: rgba(255, 255, 255, 0.14);
}
.fls-doc__image {
  height: 14px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--as-strong) 5.3%, transparent);
}
.fls-doc__rows {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.fls-doc__row {
  display: flex;
  gap: 3px;
}
.fls-doc__row i {
  flex: 1 1 0;
  height: 2px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--as-strong) 8.9%, transparent);
}
.fls-doc__row[data-head] i {
  background: color-mix(in srgb, var(--as-strong) 19.6%, transparent);
}
.fls-doc__type {
  position: absolute;
  bottom: 11.5px;
  left: -8px;
  padding: 3.5px 4px;
  border-radius: 3px;
  color: #fff;
  font-size: 9px;
  font-weight: 600;
  font-style: normal;
  line-height: 9px;
  letter-spacing: 0.03em;
  transition: transform 0.42s var(--as-ease);
}
.fls-doc__type[data-type="PDF"] {
  background: #f04438;
  box-shadow: 0 4px 8px -3px rgba(159, 18, 57, 0.3);
}
.fls-doc__type[data-type="XLS"] {
  background: #13b3a0;
  box-shadow: 0 4px 8px -3px rgba(6, 95, 70, 0.3);
}
.fls-doc__type[data-type="DOC"] {
  background: #4fb0fe;
  box-shadow: 0 4px 8px -3px rgba(30, 64, 175, 0.3);
}
.fls-file:hover .fls-doc__page {
  transform: translateY(-2px);
}
.fls-file:hover .fls-doc__type {
  transform: translate(-1px, -3px);
}
.fls-file__name {
  margin-top: 8px;
  overflow: hidden;
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.fls-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}
.fls-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 16px;
}
/* On a narrow shell the cards fill the width in columns (container: the screen's `fls`) */
.as-root[data-narrow] .fls-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.as-root[data-narrow] .fls-grid > * {
  width: auto;
}
@container fls (max-width: 652px) {
  .as-root[data-narrow] .fls-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
/* Phone widths: the shell sets data-tight at 600px and below */
.as-root[data-tight] .fls-file__preview {
  height: 132px;
}
</style>
