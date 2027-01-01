<script setup lang="ts" generic="T">
import { computed, nextTick, onBeforeUnmount, onBeforeUpdate, onMounted, onUpdated, ref, shallowRef, useTemplateRef, watch } from 'vue'
import TreeCheckbox from './TreeCheckbox.vue'
import { collectExpandableIds, compare, descendants, indexTree, settle } from './tree'
import type { Loaded, PendingLine, RowLine, TreeTableCell, TreeTableColumn, TreeTableRow, TreeTableSort } from './tree'

const props = withDefaults(defineProps<{
  rows: TreeTableRow<T>[]
  /** The first column shown holds the tree */
  columns: TreeTableColumn<T>[]
  /** Names the table for screen readers */
  label: string
  /** Rows open at first, when `expanded` is not set */
  defaultExpanded?: string[]
  /** Adds a checkbox column. Checking a parent checks everything under it */
  selectable?: boolean
  /** Rows selected at first, when `selected` is not set */
  defaultSelected?: string[]
  /** Sort at first, when `sort` is not set */
  defaultSort?: TreeTableSort | null
  /** Loads the children of a row with `hasChildren` the first time it opens. A rejection shows a row to try again */
  loadChildren?: (row: TreeTableRow<T>) => Promise<TreeTableRow<T>[]>
  /** Names a row for its checkbox */
  rowLabel?: (data: T) => string
  /** Caps the height; the header stays in place while the rows scroll */
  maxHeight?: number | string
}>(), {
  defaultExpanded: () => [],
  selectable: false,
  defaultSelected: () => [],
  defaultSort: null,
  loadChildren: undefined,
  rowLabel: undefined,
  maxHeight: undefined,
})
const emit = defineEmits<{
  /** A row without children is clicked or gets Enter; a parent toggles instead */
  rowActivate: [row: TreeTableRow<T>]
}>()
defineSlots<{
  /** Takes the place of a column's `cell` */
  [key: `cell-${string}`]: (cell: TreeTableCell<T>) => unknown
  /** Shown when there are no rows */
  empty?: () => unknown
}>()
const expanded = defineModel<string[]>('expanded')
const selected = defineModel<string[]>('selected')
const sort = defineModel<TreeTableSort | null>('sort')

const ROW = 44
const CHEVRON = 24

const root = useTemplateRef<HTMLElement>('root')
const width = ref<number>()
const loaded = shallowRef<Loaded<T>>({})
const status = ref<Record<string, 'loading' | 'error'>>({})
const focusId = ref<string>()
const hoverId = ref<string>()
const said = ref('')

const openIds = computed(() => expanded.value ?? props.defaultExpanded)
const open = computed(() => new Set(openIds.value))
const order = computed(() => sort.value === undefined ? props.defaultSort : sort.value)

const kidsOf = (row: TreeTableRow<T>) => row.children ?? loaded.value[row.id]
const canExpand = (row: TreeTableRow<T>) => !!kidsOf(row)?.length || (!!row.hasChildren && !!props.loadChildren && !kidsOf(row))

/* Columns */
const shown = computed(() => props.columns.filter(c => width.value === undefined || !c.hideBelow || width.value >= c.hideBelow))
const template = computed(() => [...(props.selectable ? ['44px'] : []), ...shown.value.map(c => c.width ?? 'minmax(0, 1fr)')].join(' '))
const narrow = computed(() => width.value !== undefined && width.value < 360)
const indent = computed(() => narrow.value ? 12 : 20)

/* Lines: every row in view, and one under each parent that is still loading or could not */
const lines = computed(() => {
  const all: (RowLine<T> | PendingLine)[] = []
  const by = order.value && props.columns.find(c => c.id === order.value!.columnId)?.sortValue
  const sign = order.value?.direction === 'descending' ? -1 : 1
  const walk = (list: TreeTableRow<T>[], depth: number, parentId: string | undefined, ancestors: string[]) => {
    const sorted = by ? [...list].sort((a, b) => sign * compare(by(a.data), by(b.data))) : list
    sorted.forEach((row, i) => {
      const expandable = canExpand(row)
      const isOpen = expandable && open.value.has(row.id)
      all.push({ kind: 'row', key: row.id, row, depth, parentId, ancestors, position: i + 1, size: sorted.length, expandable, expanded: isOpen })
      if (!isOpen) return
      const kids = kidsOf(row)
      const next = [...ancestors, row.id]
      if (kids) walk(kids, depth + 1, row.id, next)
      else all.push({ kind: status.value[row.id] === 'error' ? 'error' : 'loading', key: `${row.id}:pending`, parentId: row.id, depth: depth + 1, ancestors: next })
    })
  }
  walk(props.rows, 1, undefined, [])
  return all
})
const rowLines = computed(() => lines.value.filter(l => l.kind === 'row'))
const byId = computed(() => new Map(rowLines.value.map(l => [l.key, l])))
const index = computed(() => indexTree(props.rows, loaded.value))

/* Selection */
const marks = computed(() => settle(index.value, selected.value ?? props.defaultSelected))
const stateOf = (id: string) => marks.value.checked.has(id) ? true : marks.value.mixed.has(id) ? 'mixed' as const : false
const allOn = computed(() => props.rows.length > 0 && props.rows.every(r => marks.value.checked.has(r.id)))
const someOn = computed(() => !allOn.value && marks.value.checked.size + marks.value.mixed.size > 0)

function toggleSelect(id: string) {
  const next = new Set(marks.value.checked)
  const on = !next.has(id)
  // Parents follow from their children, and one left in would stand for all of them
  for (let at = index.value.parent.get(id); at; at = index.value.parent.get(at)) next.delete(at)
  for (const member of [id, ...descendants(index.value, id)]) {
    if (on) next.add(member)
    else next.delete(member)
  }
  selected.value = [...settle(index.value, next).checked]
}
function toggleAll() {
  said.value = allOn.value ? 'Selection cleared' : 'All rows selected'
  selected.value = allOn.value ? [] : [...index.value.parent.keys()]
}

/* Opening and loading */
/** Parents whose first child takes over the height of the loading row */
const arrived = new Set<string>()
let gone = false
async function load(row: TreeTableRow<T>) {
  if (!props.loadChildren || status.value[row.id] === 'loading') return
  status.value = { ...status.value, [row.id]: 'loading' }
  said.value = 'Loading'
  try {
    const kids = await props.loadChildren(row)
    if (gone) return
    const wasOn = marks.value.checked.has(row.id)
    arrived.add(row.id)
    loaded.value = { ...loaded.value, [row.id]: kids }
    const { [row.id]: _, ...rest } = status.value
    status.value = rest
    said.value = `${kids.length} ${kids.length === 1 ? 'row' : 'rows'} loaded`
    // Children that arrive under a checked parent start checked
    if (wasOn && kids.length) selected.value = [...marks.value.checked]
    await nextTick()
    arrived.delete(row.id)
  }
  catch {
    if (gone) return
    status.value = { ...status.value, [row.id]: 'error' }
    said.value = 'Couldn\'t load rows'
  }
}
function retry(id: string) {
  const line = byId.value.get(id)
  if (!line) return
  // The button goes away with its row
  focusRow(id)
  load(line.row)
}
function expand(list: TreeTableRow<T>[]) {
  expanded.value = [...new Set([...openIds.value, ...list.map(r => r.id)])]
  for (const row of list) if (status.value[row.id] === 'error') load(row)
}
function toggle(line: RowLine<T>) {
  if (line.expanded) expanded.value = openIds.value.filter(id => id !== line.key)
  else expand([line.row])
}
// Covers rows opened from outside too
const waiting = computed(() => lines.value.flatMap(l => l.kind === 'loading' && !status.value[l.parentId] ? [l.parentId] : []))
onMounted(() => watch(waiting, ids => ids.forEach((id) => {
  const line = byId.value.get(id)
  if (line) load(line.row)
}), { immediate: true }))

const expandable = computed(() => collectExpandableIds(props.rows, loaded.value))
const everyOpen = computed(() => expandable.value.length > 0 && expandable.value.every(id => open.value.has(id)))
function toggleEverything() {
  said.value = everyOpen.value ? 'Collapsed all rows' : 'Expanded all rows'
  expanded.value = everyOpen.value ? [] : [...new Set([...openIds.value, ...expandable.value])]
}

function cycle(column: TreeTableColumn<T>) {
  const now = order.value
  const next: TreeTableSort | null = now?.columnId !== column.id
    ? { columnId: column.id, direction: 'ascending' }
    : now.direction === 'ascending' ? { columnId: column.id, direction: 'descending' } : null
  sort.value = next
  said.value = next ? `Sorted by ${column.header.toLowerCase()}, ${next.direction}` : 'Sort cleared'
}

/* Focus: one row is a tab stop. When it goes away, its nearest visible ancestor takes over */
const rowEls = new Map<string, HTMLElement>()
const setRow = (id: string, el: unknown) => {
  if (el) rowEls.set(id, el as HTMLElement)
  else rowEls.delete(id)
}
const tabId = computed(() => {
  let id = focusId.value
  while (id && !byId.value.has(id)) id = index.value.parent.get(id)
  return id ?? rowLines.value[0]?.key
})
watch(tabId, (id) => {
  if (!focusId.value || id === focusId.value) return
  const had = root.value?.contains(document.activeElement)
  focusId.value = id
  if (had && id) rowEls.get(id)?.focus({ preventScroll: true })
}, { flush: 'post' })

function focusRow(id: string | undefined, scroll = true) {
  const el = id && rowEls.get(id)
  if (!el) return
  focusId.value = id
  el.focus({ preventScroll: true })
  if (scroll) el.scrollIntoView({ block: 'nearest' })
}

function key(e: KeyboardEvent, line: RowLine<T>) {
  if (e.target !== e.currentTarget) return
  const all = rowLines.value
  const at = all.indexOf(line)
  const jumps: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1, PageDown: at + 10, PageUp: at - 10 }
  const to = jumps[e.key]
  if (to !== undefined) focusRow(all[Math.max(0, Math.min(all.length - 1, to))]?.key)
  else if (e.key === 'ArrowRight') {
    if (line.expandable && !line.expanded) toggle(line)
    else if (all[at + 1]?.parentId === line.key) focusRow(all[at + 1]!.key)
  }
  else if (e.key === 'ArrowLeft') {
    if (line.expanded) toggle(line)
    else focusRow(line.parentId)
  }
  else if (e.key === '*') expand(all.filter(l => l.parentId === line.parentId && l.expandable).map(l => l.row))
  else if (e.key === ' ') {
    if (!props.selectable) return
    toggleSelect(line.key)
  }
  else if (e.key === 'Enter') {
    if (line.expanded && status.value[line.key] === 'error') load(line.row)
    else if (line.expandable) toggle(line)
    else emit('rowActivate', line.row)
  }
  else if (e.key.toLowerCase() === 'a' && (e.metaKey || e.ctrlKey) && props.selectable) toggleAll()
  else return
  e.preventDefault()
}

function press(e: MouseEvent, line: RowLine<T>) {
  // Links and controls inside a cell keep their own click
  const control = (e.target as HTMLElement).closest('a, button, input, select, textarea, [role="button"]')
  if (control && !control.hasAttribute('data-chevron')) return
  focusRow(line.key, false)
  if (line.expandable) toggle(line)
  else emit('rowActivate', line.row)
}
function check(id: string) {
  focusRow(id, false)
  toggleSelect(id)
}

/* The guide of the branch under the pointer, or else in focus, lights up. Set by hand: a hover renders nothing */
function light() {
  const line = byId.value.get(hoverId.value ?? '') ?? byId.value.get(focusId.value ?? '')
  const branch = line && (line.expanded ? line.key : line.parentId)
  for (const el of root.value?.querySelectorAll<HTMLElement>('.arc-tt-guide') ?? []) el.toggleAttribute('data-active', el.dataset.branch === branch)
}
watch([hoverId, focusId], light, { flush: 'post' })
onUpdated(light)

/* Rows grow from nothing, from the loading row they replace, or from where they were while closing */
const closing = new Map<string, HTMLElement>()
const heights = new Map<string, number>()
onBeforeUpdate(() => {
  heights.clear()
  for (const [id, el] of closing) heights.set(id, el.offsetHeight)
})
function beforeEnter(el: Element) {
  const id = (el as HTMLElement).dataset.id!
  const line = byId.value.get(id)
  const from = line?.position === 1 && line.parentId && arrived.has(line.parentId) ? ROW : heights.get(id) ?? 0
  ;(el as HTMLElement).style.setProperty('--from', `${from}px`)
}
function beforeLeave(el: Element) {
  const row = el as HTMLElement
  const { id, parent } = row.dataset
  if (parent && arrived.has(parent)) row.style.display = 'none'
  else closing.set(id!, row)
}
const afterLeave = (el: Element) => closing.delete((el as HTMLElement).dataset.id!)

let sizes: ResizeObserver | undefined
onMounted(() => {
  const measure = () => (width.value = root.value?.offsetWidth)
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(root.value!)
})
onBeforeUnmount(() => {
  gone = true
  sizes?.disconnect()
})
</script>

<template>
  <div
    ref="root"
    class="arc-tt relative w-full min-w-0 overflow-hidden rounded-[20px] border border-(--arc-tt-line) bg-default text-[13px]/[18.85px] tracking-[-0.065px] text-highlighted"
    :style="{ '--columns': template, '--few': width === undefined ? `${selectable ? '44px ' : ''}minmax(0, 1fr) 88px` : undefined }"
    :data-raw="width === undefined || undefined"
    :data-narrow="narrow || undefined"
  >
    <div class="overflow-auto overscroll-contain [scrollbar-width:thin]" :style="{ maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight }">
      <div role="treegrid" class="flex min-w-0 flex-col pb-1.5" :aria-label="label" :aria-multiselectable="selectable || undefined" :aria-rowcount="rowLines.length + 1">
        <div role="row" class="arc-tt-grid sticky top-0 z-2 h-10 items-center border-b border-(--arc-tt-line) bg-default text-xs text-muted pointer-coarse:h-11">
          <div v-if="selectable" role="columnheader" class="arc-tt-checkcell">
            <TreeCheckbox :state="allOn || (someOn && 'mixed')" :aria-label="allOn ? 'Clear selection' : 'Select all rows'" @click="toggleAll" />
          </div>
          <div
            v-for="(c, i) in shown"
            :key="c.id"
            role="columnheader"
            class="arc-tt-cell flex h-full min-w-0 items-center gap-0.5 pointer-coarse:gap-2"
            :class="[c.align === 'end' && 'justify-end', !i && 'pl-2!']"
            :data-middle="i > 0 && i < shown.length - 1 || undefined"
            :aria-sort="c.sortValue ? (order?.columnId === c.id ? order.direction : 'none') : undefined"
          >
            <template v-if="!i">
              <button
                v-if="expandable.length"
                type="button"
                class="arc-tt-tool arc-tt-focus arc-tt-wide relative grid size-7 flex-none cursor-pointer place-items-center rounded-[10px] active:scale-[0.97]"
                :aria-label="everyOpen ? 'Collapse all' : 'Expand all'"
                :title="everyOpen ? 'Collapse all' : 'Expand all'"
                @click="toggleEverything"
              >
                <span class="arc-tt-swap" :data-off="everyOpen || undefined"><UIcon name="i-hugeicons-arrow-expand-02" class="block size-4" /></span>
                <span class="arc-tt-swap arc-tt-in" :data-off="!everyOpen || undefined"><UIcon name="i-hugeicons-arrow-shrink-02" class="block size-4" /></span>
              </button>
              <span v-else class="mr-0.5 w-6 flex-none" />
            </template>
            <button
              v-if="c.sortValue"
              type="button"
              class="arc-tt-tool arc-tt-focus -mx-2 inline-flex h-7 min-w-0 cursor-pointer items-center gap-1 rounded-[10px] px-2 pointer-coarse:h-11"
              :class="c.align === 'end' && 'flex-row-reverse'"
              :data-sorted="order?.columnId === c.id || undefined"
              @click="cycle(c)"
            >
              <span class="truncate">{{ c.header }}</span>
              <span class="arc-tt-arrow" :data-way="order?.columnId === c.id ? order.direction : undefined" aria-hidden="true"><UIcon name="i-hugeicons-arrow-up-02" class="block size-3.5" /></span>
            </button>
            <span v-else class="truncate">{{ c.header }}</span>
          </div>
        </div>

        <div v-if="!rowLines.length" role="row" class="grid place-items-center px-4 py-8 text-muted">
          <div role="gridcell">
            <slot name="empty">
              Nothing to show
            </slot>
          </div>
        </div>

        <TransitionGroup name="arc-tt-row" @before-enter="beforeEnter" @before-leave="beforeLeave" @after-leave="afterLeave">
          <template v-for="line in lines" :key="line.key">
            <div
              v-if="line.kind === 'row'"
              :ref="el => setRow(line.key, el)"
              role="row"
              class="arc-tt-row arc-tt-grid"
              :data-id="line.key"
              :data-selected="marks.checked.has(line.key) || undefined"
              :data-expandable="line.expandable || undefined"
              :aria-level="line.depth"
              :aria-posinset="line.position"
              :aria-setsize="line.size"
              :aria-expanded="line.expandable ? line.expanded : undefined"
              :aria-selected="selectable ? marks.checked.has(line.key) : undefined"
              :aria-busy="status[line.key] === 'loading' || undefined"
              :tabindex="tabId === line.key ? 0 : -1"
              @focus="focusId = line.key"
              @pointerenter="$event.pointerType !== 'touch' && (hoverId = line.key)"
              @pointerleave="hoverId === line.key && (hoverId = undefined)"
              @click="press($event, line)"
              @keydown="key($event, line)"
            >
              <div v-if="selectable" role="gridcell" class="arc-tt-checkcell" @click.stop>
                <TreeCheckbox :state="stateOf(line.key)" :aria-label="rowLabel ? `Select ${rowLabel(line.row.data)}` : `Select row ${line.position} of ${line.size}`" @click="check(line.key)" />
              </div>
              <template v-for="(c, i) in shown" :key="c.id">
                <div v-if="!i" role="gridcell" class="arc-tt-tree" :style="{ paddingLeft: `${(line.depth - 1) * indent}px` }">
                  <span v-for="(id, level) in line.ancestors" :key="id" class="arc-tt-guide" :data-branch="id" :style="{ left: `${level * indent + CHEVRON / 2}px` }" aria-hidden="true" />
                  <button v-if="line.expandable" type="button" tabindex="-1" aria-hidden="true" data-chevron class="arc-tt-chevron arc-tt-wide">
                    <UIcon v-if="status[line.key] === 'loading'" name="i-hugeicons-loading-03" class="arc-tt-spin block size-4" />
                    <UIcon v-else name="i-hugeicons-arrow-right-01" class="arc-tt-turn block size-4" />
                  </button>
                  <span v-else class="w-6 flex-none" aria-hidden="true" />
                  <span class="arc-tt-content">
                    <slot :name="`cell-${c.id}`" :data="line.row.data" :row="line.row" :depth="line.depth" :expanded="line.expanded">
                      <span class="truncate">{{ c.cell?.(line.row.data) }}</span>
                    </slot>
                  </span>
                </div>
                <div v-else role="gridcell" :data-middle="i < shown.length - 1 || undefined" class="arc-tt-cell flex h-11 min-w-0 items-center overflow-hidden whitespace-nowrap text-toned" :class="c.align === 'end' && 'justify-end tabular-nums'">
                  <slot :name="`cell-${c.id}`" :data="line.row.data" :row="line.row" :depth="line.depth" :expanded="line.expanded">
                    <span class="truncate">{{ c.cell?.(line.row.data) }}</span>
                  </slot>
                </div>
              </template>
            </div>
            <div v-else role="row" class="arc-tt-row arc-tt-grid" :data-id="line.key" :data-parent="line.parentId" :aria-level="line.depth">
              <div v-if="selectable" role="gridcell" />
              <div role="gridcell" class="arc-tt-tree" :aria-colspan="shown.length" :style="{ gridColumnEnd: `span ${shown.length}`, paddingLeft: `${(line.depth - 1) * indent}px` }">
                <span v-for="(id, level) in line.ancestors" :key="id" class="arc-tt-guide" :data-branch="id" :style="{ left: `${level * indent + CHEVRON / 2}px` }" aria-hidden="true" />
                <span v-if="line.kind === 'loading'" class="arc-tt-pending text-muted"><UIcon name="i-hugeicons-loading-03" class="arc-tt-spin block size-4" />Loading</span>
                <span v-else class="arc-tt-pending text-(--arc-danger)">
                  Couldn't load
                  <button type="button" class="arc-tt-tool arc-tt-focus inline-flex h-8 cursor-pointer items-center gap-2 rounded-[13px] px-3.25 font-medium tracking-normal text-toned active:scale-[0.97] pointer-coarse:h-11" @click="retry(line.parentId)">
                    <UIcon name="i-hugeicons-rotate-cw" class="block size-3.5" />Retry
                  </button>
                </span>
              </div>
            </div>
          </template>
        </TransitionGroup>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">
      {{ said }}
    </p>
  </div>
</template>

<style>
.arc-tt { --icon-stroke: 1.6; --arc-tt-hover: var(--ui-bg-muted); --arc-tt-line: color-mix(in oklab, var(--ui-border) 70%, var(--ui-bg)); }
.dark .arc-tt { --arc-tt-line: var(--ui-border); }
.arc-tt-grid { display: grid; flex: none; grid-template-columns: var(--columns); }
/* Until the width is measured, as in server-rendered HTML, a narrow table shows its first and last column */
.arc-tt[data-raw] { container-type: inline-size; }
@container (width < 480px) {
  .arc-tt[data-raw] .arc-tt-grid { grid-template-columns: var(--few); }
  .arc-tt[data-raw] [data-middle] { display: none; }
}
.arc-tt-focus { outline: none; -webkit-tap-highlight-color: transparent; }
.arc-tt-focus:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-link) 72%, transparent); outline-offset: -1px; }

.arc-tt-checkcell { display: flex; height: 44px; align-items: center; justify-content: center; padding-left: 6px; }
.arc-tt-grid.sticky .arc-tt-checkcell { height: 100%; }
.arc-tt-cell { padding-inline: 12px; }

.arc-tt-tool { transition: color 0.14s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard); }
.arc-tt-tool[data-sorted] { color: var(--arc-link); }
.arc-tt-swap { grid-area: 1 / 1; transition: opacity 0.25s var(--arc-ease-spring), scale 0.25s var(--arc-ease-spring), rotate 0.25s var(--arc-ease-spring); }
.arc-tt-swap[data-off] { opacity: 0; scale: 0.7; rotate: 90deg; }
.arc-tt-in[data-off] { rotate: -90deg; }
.arc-tt-arrow { flex: none; opacity: 0; translate: 0 2px; transition: opacity 0.25s var(--arc-ease-spring), translate 0.25s var(--arc-ease-spring), rotate 0.25s var(--arc-ease-spring); }
.arc-tt-arrow[data-way] { opacity: 1; translate: 0; }
.arc-tt-arrow[data-way='descending'] { rotate: 180deg; }

/* Cells keep their height at the top, so nothing shifts while a row opens */
.arc-tt-row {
  position: relative;
  height: 44px;
  align-items: start;
  overflow: hidden;
  scroll-margin-top: 44px;
  outline: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.14s var(--arc-ease-standard);
}
.arc-tt-row[data-expandable] { cursor: pointer; }
.arc-tt-row:focus-visible { background: var(--arc-tt-hover); outline: 2px solid color-mix(in oklab, var(--arc-link) 72%, transparent); outline-offset: -2px; }
.arc-tt-row[data-selected] { background: var(--arc-accent-subtle); }
.arc-tt-row[data-selected]:focus-visible { background: color-mix(in oklab, var(--arc-accent-subtle), var(--ui-text-highlighted) 5%); }
.arc-tt-row[data-selected] .arc-tt-content { color: var(--arc-link); }

.arc-tt-tree { position: relative; display: flex; min-width: 0; height: 44px; align-items: center; gap: 4px; margin-left: 10px; padding-right: 12px; }
.arc-tt-content { display: flex; min-width: 0; flex: 1; align-items: center; gap: 8px; overflow: hidden; white-space: nowrap; }
.arc-tt-guide { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--arc-tt-line); transition: background-color 0.18s var(--arc-ease-standard); }
.arc-tt-guide[data-active] { background: var(--ui-border-accented); }
.arc-tt-chevron { position: relative; display: grid; flex: none; width: 24px; height: 24px; place-items: center; border-radius: 8px; color: var(--ui-text-muted); cursor: pointer; transition: color 0.14s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard); }
.arc-tt-row[aria-expanded='true'] .arc-tt-chevron { color: var(--ui-text-highlighted); }
.arc-tt-turn { transition: rotate 0.25s var(--arc-ease-spring); }
.arc-tt-row[aria-expanded='true'] .arc-tt-turn { rotate: 90deg; }
.arc-tt-pending { display: inline-flex; min-width: 0; align-items: center; gap: 8px; padding-left: 28px; white-space: nowrap; }
.arc-tt-spin { animation: arc-tt-spin 0.8s linear infinite; }
@keyframes arc-tt-spin { to { rotate: 360deg; } }

/* The easing is a spring sampled for 240ms; over 370ms it has the pace of the original's row spring */
.arc-tt-row-enter-active { transition: height 0.37s var(--arc-ease-spring), opacity 0.18s var(--arc-ease-enter), background-color 0.14s var(--arc-ease-standard); }
.arc-tt-row-leave-active { pointer-events: none; transition: height 0.37s var(--arc-ease-spring), opacity 0.14s var(--arc-ease-standard); }
.arc-tt-row-move { transition: transform 0.37s var(--arc-ease-spring), background-color 0.14s var(--arc-ease-standard); }
.arc-tt-row-enter-from { height: var(--from, 0); opacity: 0; }
.arc-tt-row-leave-to { height: 0; opacity: 0; }

@media (hover: hover) and (pointer: fine) {
  .arc-tt-row:not([data-parent]):hover { background: var(--arc-tt-hover); }
  .arc-tt-row[data-selected]:hover { background: color-mix(in oklab, var(--arc-accent-subtle), var(--ui-text-highlighted) 4%); }
  .arc-tt-tool:hover { background: var(--arc-tt-hover); }
  .arc-tt-tool:not([data-sorted]):hover { color: var(--ui-text-highlighted); }
  .arc-tt-chevron:hover { background: color-mix(in oklab, var(--arc-tt-hover), var(--ui-text-highlighted) 6%); color: var(--ui-text-highlighted); }
}
@media (pointer: coarse) {
  .arc-tt-wide::before { content: ''; position: absolute; inset: 50% auto auto 50%; width: 44px; height: 44px; translate: -50% -50%; }
  .arc-tt-checkcell { padding-left: 0; }
}
@media (prefers-contrast: more) {
  .arc-tt-guide { background: var(--ui-border-accented); }
}
.arc-tt[data-narrow] .arc-tt-tree { gap: 2px; margin-left: 4px; padding-right: 2px; }
.arc-tt[data-narrow] .arc-tt-cell { padding-inline: 6px; }
.arc-tt[data-narrow] .arc-tt-cell:last-child { padding-right: 12px; }
.arc-tt[data-narrow] .arc-tt-pending { padding-left: 26px; }

@media (prefers-reduced-motion: reduce) {
  .arc-tt-row, .arc-tt-row-enter-active, .arc-tt-row-move, .arc-tt-guide, .arc-tt-chevron, .arc-tt-turn, .arc-tt-tool, .arc-tt-swap, .arc-tt-arrow { transition: none; }
  .arc-tt-row-leave-active { transition: opacity 0.08s linear; }
  .arc-tt-row-leave-to { height: 44px; }
  .arc-tt-spin { animation-duration: 1.6s; }
}
</style>
