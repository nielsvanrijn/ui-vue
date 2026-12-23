<script lang="ts">
import type { TreeNode } from './tree'

export type { TreeNode } from './tree'

export interface TreeViewProps {
  items: TreeNode[]
  /** Controlled: the ids of the open branches, for v-model:expanded */
  expanded?: string[]
  /** Uncontrolled: the branches open at the start */
  defaultExpanded?: string[]
  /** Controlled: the id of the selected row, or null for none – for v-model:selected */
  selected?: string | null
  /** Uncontrolled: the row selected at the start */
  defaultSelected?: string | null
  /** Thin vertical lines that show each level – on by default */
  guides?: boolean
  /** Shown inside an open branch without children */
  emptyText?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, provide, ref, toRef, useId, watch } from 'vue'
import type { Entry } from './tree'
import { normalize, TREE } from './tree'
import TreeViewBranch from './TreeViewBranch.vue'

const props = withDefaults(defineProps<TreeViewProps>(), {
  expanded: undefined,
  defaultExpanded: () => [],
  selected: undefined,
  defaultSelected: null,
  guides: true,
  emptyText: 'Empty',
})
const emit = defineEmits<{
  'update:expanded': [expanded: string[]]
  'update:selected': [id: string]
  /** A row was picked – by a click, Enter or Space */
  'select': [id: string, node: TreeNode]
}>()

const uid = useId()
const root = ref<HTMLUListElement>()
const els = new Map<string, HTMLElement>()

// Gaps and repeated ids drop out – one id, one row (and no endless loop if a node holds itself)
const tree = computed(() => normalize(props.items))

const innerOpen = ref<string[]>(Array.isArray(props.defaultExpanded) ? [...props.defaultExpanded] : [])
const openList = computed(() => (props.expanded !== undefined ? (Array.isArray(props.expanded) ? props.expanded : []) : innerOpen.value))
const open = computed(() => new Set(openList.value.map(String)))

const innerSel = ref<string | null>(props.defaultSelected)
const selected = computed(() => (props.selected !== undefined ? props.selected : innerSel.value))

const focusedId = ref<string | null>(null)
const seen = new Set<string>()

// The rows you can see, top to bottom
const visible = computed(() => {
  const out: Entry[] = []
  const walk = (list: Entry[]) => {
    for (const e of list) {
      out.push(e)
      if (e.kids && open.value.has(e.id)) walk(e.kids)
    }
  }
  walk(tree.value.roots)
  return out
})
const nav = computed(() => visible.value.filter(e => !e.node.disabled))

function setOpen(id: string, to: boolean) {
  if (open.value.has(id) === to) return
  const next = to ? [...openList.value, id] : openList.value.filter(x => String(x) !== id)
  if (props.expanded === undefined) innerOpen.value = next
  emit('update:expanded', next)
}
function openMany(ids: string[]) {
  const add = ids.filter(id => !open.value.has(id))
  if (!add.length) return
  const next = [...openList.value, ...add]
  if (props.expanded === undefined) innerOpen.value = next
  emit('update:expanded', next)
}
function select(e: Entry) {
  if (e.node.disabled) return
  if (props.selected === undefined) innerSel.value = e.id
  emit('update:selected', e.id)
  emit('select', e.id, e.node)
}
function focusId(id: string | undefined) {
  if (id) els.get(id)?.focus()
}

// One tab stop: the row last focused, else the selected one, else the first
const stop = computed(() => (nav.value.find(e => e.id === focusedId.value) ?? nav.value.find(e => e.id === selected.value) ?? nav.value[0])?.id)

provide(TREE, {
  uid,
  open,
  selected,
  stop,
  seen,
  emptyText: toRef(props, 'emptyText'),
  setOpen,
  select,
  focused: id => (focusedId.value = id),
  register: (id, el) => {
    if (el) els.set(id, el)
    else els.delete(id)
  },
})

// A branch closed around the focused row (e.g. from outside): the focus moves up to the nearest row still shown
watch(visible, async () => {
  await nextTick()
  const active = document.activeElement as HTMLElement | null
  if (!active || !root.value?.contains(active) || active.getAttribute('role') !== 'treeitem') return
  let id: string | null | undefined = active.dataset.id
  const shown = new Set(visible.value.map(e => e.id))
  if (id && shown.has(id)) return
  while (id && !shown.has(id)) id = tree.value.byId.get(id)?.parent
  if (id) focusId(id)
})

// Typing a name jumps to the next row that starts with it
const typed = { text: '', at: 0 }
function typeAhead(key: string, from: number) {
  const now = Date.now()
  typed.text = now - typed.at > 700 ? key : typed.text + key
  typed.at = now
  const q = typed.text.toLocaleLowerCase()
  // The same letter again and again steps through the rows with that letter
  const same = [...q].every(c => c === q[0])
  const needle = same ? q[0]! : q
  const start = same ? from + 1 : from
  const list = nav.value
  for (let k = 0; k < list.length; k++) {
    const e = list[(start + k + list.length) % list.length]!
    if (String(e.node.label ?? '').trimStart().toLocaleLowerCase().startsWith(needle)) return focusId(e.id)
  }
}

function onKeydown(ev: KeyboardEvent) {
  const el = ev.target as HTMLElement
  if (el.getAttribute('role') !== 'treeitem' || ev.ctrlKey || ev.metaKey || ev.altKey) return
  const e = tree.value.byId.get(el.dataset.id ?? '')
  if (!e) return
  const list = nav.value
  const at = list.indexOf(e)
  // In right-to-left pages → closes and ← opens
  const rtl = root.value ? getComputedStyle(root.value).direction === 'rtl' : false
  const inward = rtl ? 'ArrowLeft' : 'ArrowRight'
  const outward = rtl ? 'ArrowRight' : 'ArrowLeft'
  const isOpen = e.kids !== null && open.value.has(e.id)
  let done = true
  switch (ev.key) {
    case 'ArrowDown':
      focusId(list[at + 1]?.id)
      break
    case 'ArrowUp':
      focusId(at > 0 ? list[at - 1]?.id : undefined)
      break
    case 'Home':
      focusId(list[0]?.id)
      break
    case 'End':
      focusId(list[list.length - 1]?.id)
      break
    case inward:
      if (e.kids && !e.node.disabled) {
        if (!isOpen) setOpen(e.id, true)
        else focusId(e.kids.find(k => !k.node.disabled)?.id)
      }
      break
    case outward:
      if (isOpen) setOpen(e.id, false)
      else focusId(e.parent ?? undefined)
      break
    case 'Enter':
      select(e)
      if (e.kids && !e.node.disabled) setOpen(e.id, !isOpen)
      break
    case ' ':
      select(e)
      break
    case '*': {
      const siblings = e.parent ? tree.value.byId.get(e.parent)?.kids ?? [] : tree.value.roots
      openMany(siblings.filter(s => s.kids && !s.node.disabled).map(s => s.id))
      break
    }
    default:
      if (ev.key.length === 1 && /\S/.test(ev.key)) typeAhead(ev.key, at)
      else done = false
  }
  if (done) ev.preventDefault()
}
</script>

<template>
  <ul ref="root" role="tree" class="tvc" :data-guides="guides || undefined" @keydown="onKeydown">
    <TreeViewBranch :entries="tree.roots" />
  </ul>
</template>

<style>
/* Colors and motion as variables – override them on .tvc */
.tvc {
  --tvc-ink: rgba(0, 0, 0, 0.88);
  --tvc-icon: rgba(0, 0, 0, 0.447);
  --tvc-meta: rgba(0, 0, 0, 0.45);
  --tvc-faint: rgba(0, 0, 0, 0.27);
  --tvc-wash: rgba(0, 0, 0, 0.03);
  --tvc-fill: rgba(0, 0, 0, 0.06);
  --tvc-guide: rgba(0, 0, 0, 0.07);
  --tvc-guide-on: rgba(0, 0, 0, 0.2);
  --tvc-focus: rgba(0, 96, 226, 0.7);
  --tvc-ease: cubic-bezier(0.25, 0.9, 0.3, 1);
  /* Sizes: 28px rows, 16px per level */
  --tvc-h: 28px;
  --tvc-pad: 6px;
  --tvc-indent: 16px;
  --tvc-chev: 16px;
  --tvc-r: 6px;

  display: block;
  box-sizing: border-box;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  color: var(--tvc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .tvc {
  --tvc-ink: rgba(255, 255, 255, 0.9);
  --tvc-icon: rgba(255, 255, 255, 0.46);
  --tvc-meta: rgba(255, 255, 255, 0.45);
  --tvc-faint: rgba(255, 255, 255, 0.28);
  --tvc-wash: rgba(255, 255, 255, 0.04);
  --tvc-fill: rgba(255, 255, 255, 0.08);
  --tvc-guide: rgba(255, 255, 255, 0.08);
  --tvc-guide-on: rgba(255, 255, 255, 0.24);
  --tvc-focus: rgba(77, 141, 255, 0.8);
}
.tvc *, .tvc *::before, .tvc *::after { box-sizing: border-box; }
.tvc__group { position: relative; min-height: 0; margin: 0; padding: 0; list-style: none; overflow: hidden; }
.tvc__item { display: block; margin: 0; padding: 0; }

/* A row: chevron, glyph, name, meta – one fixed height; deeper levels indent (at most to 45% of the width) */
.tvc__row {
  display: flex;
  align-items: center;
  gap: 4px;
  height: var(--tvc-h);
  padding-inline: calc(var(--tvc-pad) + min(var(--tvc-d, 0) * var(--tvc-indent), 45%)) var(--tvc-pad);
  overflow: hidden;
  border-radius: var(--tvc-r);
  cursor: pointer;
  -webkit-user-select: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 90ms ease;
}
.tvc__item[aria-selected="true"] > .tvc__row { background: var(--tvc-fill); }
@media (hover: hover) {
  .tvc__item:not([aria-selected="true"]):not([aria-disabled="true"]) > .tvc__row:hover { background: var(--tvc-wash); }
  .tvc__row:hover .tvc__chev { color: var(--tvc-meta); }
}
.tvc__item[aria-disabled="true"] > .tvc__row { opacity: 0.4; cursor: not-allowed; }

/* The ring sits on the row, inside it – never around the open branch below */
.tvc__item:focus { outline: none; }
.tvc__item:focus-visible > .tvc__row { outline: 2px solid var(--tvc-focus); outline-offset: -2px; }

.tvc__chev {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--tvc-chev);
  height: var(--tvc-chev);
  color: var(--tvc-faint);
  transition: transform 200ms var(--tvc-ease), color 90ms ease;
  --icon-stroke: 2;
}
.tvc__chev > * { display: block; }
.tvc__chev:dir(rtl) > * { transform: scaleX(-1); }
.tvc__item[aria-expanded="true"] > .tvc__row > .tvc__chev { transform: rotate(90deg); }
.tvc__item[aria-expanded="true"] > .tvc__row > .tvc__chev:dir(rtl) { transform: rotate(-90deg); }

.tvc__icon { display: grid; flex: none; place-items: center; width: 16px; height: 16px; margin-inline-end: 4px; overflow: hidden; color: var(--tvc-icon); --icon-stroke: 1.6; }
.tvc__icon > * { display: block; width: 100%; height: 100%; object-fit: contain; }
.tvc__item[aria-selected="true"] > .tvc__row .tvc__icon { color: var(--tvc-ink); }

/* Long names end in … – the full name on hover */
.tvc__label { flex: 1 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tvc__meta {
  flex: none;
  max-width: 45%;
  margin-inline-start: 8px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 12px;
  line-height: 16px;
  color: var(--tvc-meta);
  font-variant-numeric: tabular-nums;
}

/* A branch grows and shrinks in height; closed, its rows are hidden from the keyboard and screen readers too */
.tvc__fold {
  display: grid;
  grid-template-rows: 0fr;
  visibility: hidden;
  transition: grid-template-rows 220ms var(--tvc-ease), visibility 0s linear 220ms;
}
.tvc__fold[data-open] { grid-template-rows: 1fr; visibility: visible; transition: grid-template-rows 220ms var(--tvc-ease), visibility 0s; }

/* Guides: a thin line under each open branch's chevron – darker where the selected row is */
.tvc[data-guides] .tvc__group::before {
  content: "";
  position: absolute;
  top: 2px;
  bottom: 2px;
  inset-inline-start: calc(var(--tvc-pad) + min((var(--tvc-d) - 1) * var(--tvc-indent), 45%) + var(--tvc-chev) / 2 - 0.5px);
  width: 1px;
  background: var(--tvc-guide);
  pointer-events: none;
  transition: background-color 160ms ease;
}
.tvc[data-guides] .tvc__group:has(> .tvc__item[aria-selected="true"])::before { background: var(--tvc-guide-on); }

.tvc__empty {
  display: flex;
  align-items: center;
  height: var(--tvc-h);
  padding-inline: calc(var(--tvc-pad) + min(var(--tvc-d, 0) * var(--tvc-indent), 45%) + var(--tvc-chev) + 4px) var(--tvc-pad);
  font-size: 12px;
  color: var(--tvc-faint);
  white-space: nowrap;
}

@media (pointer: coarse) {
  .tvc { --tvc-h: 36px; --tvc-indent: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .tvc__row, .tvc__chev, .tvc__fold, .tvc__fold[data-open], .tvc[data-guides] .tvc__group::before { transition: none; }
}
</style>
