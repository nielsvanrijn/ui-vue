<script lang="ts">
import { fileKind as kindOf, type ShellFile as File } from './shell'

export type FolderSort = 'name' | 'kind' | 'size' | 'modified'

const WORD: Record<string, string> = { doc: 'document', sheet: 'spreadsheet', code: 'source file', image: 'image', file: 'file' }

function isFolder(f: File) {
  return !!f.files || kindOf(f.name) === 'folder'
}

function normalize(list: (string | File)[] | undefined): File[] {
  return (list ?? []).map((f) => {
    const file = typeof f === 'string' ? { name: f } : { ...f }
    if (file.files || kindOf(file.name) === 'folder') file.files = normalize(file.files)
    return file
  })
}

function kindLabel(f: File) {
  if (f.kind) return f.kind
  if (isFolder(f)) return 'Folder'
  const ext = /\.([^.]+)$/.exec(f.name)?.[1]?.toUpperCase()
  return `${ext} ${WORD[kindOf(f.name)]}`
}

function count(n: number) {
  return `${n} item${n === 1 ? '' : 's'}`
}

function bytes(size?: string) {
  const m = /([\d.]+)\s*(B|KB|MB|GB)?/i.exec(size ?? '')
  if (!m) return -1
  const unit = ['B', 'KB', 'MB', 'GB'].indexOf((m[2] ?? 'B').toUpperCase())
  return Number.parseFloat(m[1]!) * 1024 ** Math.max(unit, 0)
}

function splitExt(name: string): [string, string] {
  const i = name.lastIndexOf('.')
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, '']
}

function freeName(base: string, taken: Set<string>) {
  let name = base
  for (let n = 2; taken.has(name); n++) name = `${base} ${n}`
  return name
}

function copyName(name: string, taken: Set<string>) {
  const [b, e] = splitExt(name)
  let c = `${b} copy${e}`
  for (let n = 2; taken.has(c); n++) c = `${b} copy ${n}${e}`
  return c
}

function folderAt(list: File[], path: string[]): File[] | undefined {
  let cur: File[] | undefined = list
  for (const p of path) cur = cur?.find(f => f.name === p && isFolder(f))?.files as File[] | undefined
  return cur
}

function updateAt(list: File[], path: string[], fn: (l: File[]) => File[]): File[] {
  if (!path.length) return fn(list)
  return list.map(f => (f.name === path[0] && isFolder(f) ? { ...f, files: updateAt((f.files ?? []) as File[], path.slice(1), fn) } : f))
}

const SORTS: { key: FolderSort, label: string, icon: string }[] = [
  { key: 'name', label: 'Name', icon: 'i-hugeicons-text-font' },
  { key: 'kind', label: 'Kind', icon: 'i-hugeicons-sticky-note-01' },
  { key: 'size', label: 'Size', icon: 'i-hugeicons-hard-drive' },
  { key: 'modified', label: 'Date modified', icon: 'i-hugeicons-calendar-03' },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import type { ContextMenuItem, DropdownMenuItem } from '@nuxt/ui'
import { FILE_ICON, fileKind, type ShellArtifact, type ShellFile } from './shell'

const props = defineProps<{
  name: string
  artifact: ShellArtifact
}>()

const emit = defineEmits<{
  change: [artifact: ShellArtifact]
  /** A file was opened; the shell shows it in its own tab */
  openFile: [name: string]
}>()

const uid = useId()
const listId = `${uid}-list`
const listEl = useTemplateRef<HTMLElement>('list')
const bodyEl = useTemplateRef<HTMLElement>('body')
const searchEl = useTemplateRef<HTMLInputElement>('search')
let renameEl: HTMLInputElement | null = null
const setRenameEl = (el: unknown) => (renameEl = el as HTMLInputElement | null)

// The tree as edited; the artifact's own files when it changes from outside
const tree = shallowRef<ShellFile[]>(normalize(props.artifact.files))
let emitted: ShellArtifact['files']
watch(() => props.artifact.files, (files) => {
  if (files === emitted) return
  tree.value = normalize(files)
  const valid = [...path.value]
  while (valid.length && !folderAt(tree.value, valid)) valid.pop()
  hist.value = [valid]
  hi.value = 0
})
function commit(next: ShellFile[]) {
  tree.value = next
  emitted = next
  emit('change', { ...props.artifact, files: next })
}

// Navigation with back / forward history
const hist = ref<string[][]>([[]])
const hi = ref(0)
const path = computed(() => hist.value[hi.value] ?? [])
const here = computed(() => path.value.at(-1) ?? props.name)
const folder = computed(() => folderAt(tree.value, path.value) ?? [])
const crumbs = computed(() => [props.name, ...path.value])

const view = ref<'list' | 'icons'>('list')
const sortKey = ref<FolderSort>('name')
const sortDir = ref<1 | -1>(1)
const query = ref('')

const entries = computed(() => {
  const q = query.value.trim().toLowerCase()
  const list = q ? folder.value.filter(f => f.name.toLowerCase().includes(q)) : [...folder.value]
  const byName = (a: ShellFile, b: ShellFile) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  const by: Record<FolderSort, (a: ShellFile, b: ShellFile) => number> = {
    name: byName,
    kind: (a, b) => kindLabel(a).localeCompare(kindLabel(b)) || byName(a, b),
    size: (a, b) => (isFolder(a) ? (a.files?.length ?? 0) - (b.files?.length ?? 0) : bytes(a.size) - bytes(b.size)) || byName(a, b),
    modified: (a, b) => (a.modified ?? '').localeCompare(b.modified ?? '', undefined, { numeric: true }) || byName(a, b),
  }
  return list.sort((a, b) => Number(isFolder(b)) - Number(isFolder(a)) || by[sortKey.value](a, b) * sortDir.value)
})
const optId = (name: string) => `${uid}-${entries.value.findIndex(f => f.name === name)}`

// Selection: names in the open folder, the cursor (active option) and the Shift anchor
const selected = ref<string[]>([])
const cursor = ref<string>()
let anchor: string | undefined
watch(entries, (list) => {
  const names = new Set(list.map(f => f.name))
  selected.value = selected.value.filter(n => names.has(n))
  if (cursor.value && !names.has(cursor.value)) cursor.value = undefined
})
const isSel = (name: string) => selected.value.includes(name)
const targets = () => (selected.value.length ? entries.value.map(f => f.name).filter(isSel) : cursor.value ? [cursor.value] : [])

function pick(name: string, mode: 'only' | 'toggle' | 'range' = 'only') {
  const names = entries.value.map(f => f.name)
  if (mode === 'range' && anchor && names.includes(anchor)) {
    const [a, b] = [names.indexOf(anchor), names.indexOf(name)].sort((x, y) => x - y)
    selected.value = names.slice(a, b! + 1)
  }
  else if (mode === 'toggle') {
    selected.value = isSel(name) ? selected.value.filter(n => n !== name) : [...selected.value, name]
    anchor = name
  }
  else {
    selected.value = [name]
    anchor = name
  }
  cursor.value = name
  nextTick(() => document.getElementById(optId(name))?.scrollIntoView({ block: 'nearest' }))
}

// Polite announcements; a repeat gets a no-break space so it is read again
const live = ref('')
function say(msg: string) {
  live.value = msg === live.value ? `${msg}\u00A0` : msg
}

function focusList() {
  nextTick(() => listEl.value?.focus({ preventScroll: true }))
}

function go(next: string[], push = true, from = path.value) {
  if (push) {
    hist.value = [...hist.value.slice(0, hi.value + 1), next]
    hi.value++
  }
  query.value = ''
  ql.value = false
  renaming.value = undefined
  selected.value = []
  cursor.value = undefined
  // Coming back up selects the folder you came from
  const child = from.length > next.length && next.every((p, i) => from[i] === p) ? from[next.length] : undefined
  nextTick(() => {
    if (child && entries.value.some(f => f.name === child)) pick(child)
    say(`${here.value}, ${count(entries.value.length)}`)
  })
}
function back() {
  if (hi.value <= 0) return
  const from = path.value
  hi.value--
  go(path.value, false, from)
}
function forward() {
  if (hi.value >= hist.value.length - 1) return
  const from = path.value
  hi.value++
  go(path.value, false, from)
}
function up() {
  if (path.value.length) go(path.value.slice(0, -1))
}
function openEntry(name = cursor.value) {
  const f = entries.value.find(e => e.name === name)
  if (!f) return
  if (isFolder(f)) go([...path.value, f.name])
  else emit('openFile', f.name)
}

function setView(v: 'list' | 'icons') {
  if (view.value === v) return
  view.value = v
  say(v === 'list' ? 'As list' : 'As icons')
}
function setSort(key: FolderSort, dir?: 1 | -1) {
  sortDir.value = dir ?? (sortKey.value === key ? (-sortDir.value as 1 | -1) : 1)
  sortKey.value = key
  say(`Sorted by ${SORTS.find(s => s.key === key)!.label.toLowerCase()}, ${sortDir.value === 1 ? 'ascending' : 'descending'}`)
}

// Editing: rename, new folder, duplicate, move to trash
const renaming = ref<string>()
const draft = ref('')
function startRename(name = cursor.value) {
  if (!name) return
  ql.value = false
  renaming.value = name
  draft.value = name
  nextTick(() => {
    const el = renameEl
    if (!el) return
    el.focus()
    const f = entries.value.find(e => e.name === name)
    el.setSelectionRange(0, f && isFolder(f) ? name.length : splitExt(name)[0].length)
  })
}
function endRename(save: boolean) {
  const from = renaming.value
  if (!from) return
  renaming.value = undefined
  const to = draft.value.trim()
  if (save && to && to !== from) {
    if (folder.value.some(f => f.name === to)) {
      say(`The name “${to}” is already taken`)
    }
    else {
      commit(updateAt(tree.value, path.value, l => l.map(f => (f.name === from ? { ...f, name: to } : f))))
      selected.value = selected.value.map(n => (n === from ? to : n))
      cursor.value = to
      anchor = to
      say(`Renamed to ${to}`)
    }
  }
  focusList()
}
function newFolder() {
  const name = freeName('untitled folder', new Set(folder.value.map(f => f.name)))
  const now = new Date()
  const modified = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  query.value = ''
  commit(updateAt(tree.value, path.value, l => [{ name, modified, files: [] }, ...l]))
  say(`New folder ${name}`)
  nextTick(() => {
    pick(name)
    startRename(name)
  })
}
function duplicate() {
  const names = targets()
  if (!names.length) return
  const taken = new Set(folder.value.map(f => f.name))
  const copies: string[] = []
  commit(updateAt(tree.value, path.value, (l) => {
    const out = [...l]
    for (const n of names) {
      const f = l.find(e => e.name === n)!
      const c = copyName(n, taken)
      taken.add(c)
      copies.push(c)
      out.splice(out.indexOf(f) + 1, 0, { ...JSON.parse(JSON.stringify(f)) as ShellFile, name: c })
    }
    return out
  }))
  selected.value = copies
  cursor.value = copies.at(-1)
  anchor = cursor.value
  say(names.length === 1 ? `Duplicated ${names[0]}` : `Duplicated ${names.length} items`)
}
function trash() {
  const names = targets()
  if (!names.length) return
  const order = entries.value.map(f => f.name)
  const at = Math.min(...names.map(n => order.indexOf(n)))
  const rest = order.filter(n => !names.includes(n))
  commit(updateAt(tree.value, path.value, l => l.filter(f => !names.includes(f.name))))
  const next = rest[Math.min(at, rest.length - 1)]
  selected.value = next ? [next] : []
  cursor.value = next
  anchor = next
  say(names.length === 1 ? `Moved ${names[0]} to the trash` : `Moved ${names.length} items to the trash`)
}
function copyNames() {
  const names = targets()
  if (!names.length) return
  navigator.clipboard?.writeText(names.join('\n')).catch(() => {})
  say(names.length === 1 ? `Copied ${names[0]}` : `Copied ${names.length} names`)
}
function selectAll() {
  if (!entries.value.length) return
  selected.value = entries.value.map(f => f.name)
  cursor.value ??= selected.value[0]
  say(`${count(selected.value.length)} selected`)
}

// Quick Look follows the cursor
const ql = ref(false)
const qlItem = computed(() => (ql.value ? entries.value.find(f => f.name === cursor.value) : undefined))

// Keyboard
const focused = ref(false)
const kbd = ref(false)
let typed = ''
let typedTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(typedTimer))

function typeAhead(ch: string) {
  clearTimeout(typedTimer)
  typedTimer = setTimeout(() => (typed = ''), 700)
  const repeat = typed === ch
  typed = repeat ? ch : typed + ch
  const list = entries.value.map(f => f.name)
  const start = repeat && cursor.value ? list.indexOf(cursor.value) + 1 : 0
  const hit = [...list.slice(start), ...list.slice(0, start)].find(n => n.toLowerCase().startsWith(typed.toLowerCase()))
  if (hit) pick(hit)
}

function columns() {
  if (view.value !== 'icons' || !listEl.value) return 1
  return getComputedStyle(listEl.value).gridTemplateColumns.split(' ').length
}

function onListKey(e: KeyboardEvent) {
  kbd.value = true
  if (renaming.value) return
  const mod = e.metaKey || e.ctrlKey
  const names = entries.value.map(f => f.name)
  const i = cursor.value ? names.indexOf(cursor.value) : -1
  const move = (d: number) => {
    if (!names.length) return
    const n = i < 0 ? (d > 0 ? 0 : names.length - 1) : Math.max(0, Math.min(names.length - 1, i + d))
    pick(names[n]!, e.shiftKey ? 'range' : 'only')
  }
  const icons = view.value === 'icons'
  if (mod && e.key === 'ArrowDown') openEntry()
  else if (mod && e.key.toLowerCase() === 'a') selectAll()
  else if (mod || e.altKey) return
  else if (e.key === 'ArrowDown') move(columns())
  else if (e.key === 'ArrowUp') move(-columns())
  else if (icons && e.key === 'ArrowRight') move(1)
  else if (icons && e.key === 'ArrowLeft') move(-1)
  else if (e.key === 'Home') move(-names.length)
  else if (e.key === 'End') move(names.length)
  else if (e.key === 'Enter') openEntry()
  else if (e.key === ' ' && !typed) ql.value = !ql.value && !!cursor.value
  else if (e.key === 'Escape' && (ql.value || selected.value.length)) {
    if (ql.value) ql.value = false
    else selected.value = []
  }
  else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) openMenu()
  else if (e.key.length === 1 && e.key !== ' ') typeAhead(e.key)
  else return
  e.preventDefault()
}

function onRootKey(e: KeyboardEvent) {
  const field = (e.target as HTMLElement).tagName === 'INPUT'
  const mod = (e.metaKey || e.ctrlKey) && !e.altKey
  const k = e.key.toLowerCase()
  if (mod && k === '[') back()
  else if (mod && k === ']') forward()
  else if (mod && k === 'arrowup' && !field) up()
  else if (mod && k === 'f') searchEl.value?.focus()
  else if (mod && k === '1') setView('list')
  else if (mod && k === '2') setView('icons')
  else if (mod && e.shiftKey && k === 'n') newFolder()
  else if (field) return
  else if (mod && k === 'd') duplicate()
  else if (mod && k === 'backspace') trash()
  else if (mod && k === 'c') copyNames()
  else if (e.key === 'F2' && !mod) startRename()
  else return
  e.preventDefault()
}

function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'Enter') {
    if (!cursor.value && entries.value[0]) pick(entries.value[0].name)
    kbd.value = true
    focusList()
  }
  else if (e.key === 'Escape') {
    if (query.value) query.value = ''
    else focusList()
  }
  else return
  e.preventDefault()
}

// Toolbar: one Tab stop, arrows move between the tools
const tool = ref(0)
const T = computed(() => ({ list: 2 + crumbs.value.length, icons: 3 + crumbs.value.length, sort: 4 + crumbs.value.length }))
watch(crumbs, () => (tool.value = Math.min(tool.value, T.value.sort)))
function tools(e: Event) {
  return [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-tool]')]
}
function onToolFocus(e: FocusEvent) {
  const i = tools(e).indexOf(e.target as HTMLElement)
  if (i >= 0) tool.value = i
}
function onToolKey(e: KeyboardEvent) {
  const all = tools(e)
  const i = all.indexOf(document.activeElement as HTMLElement)
  const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : null
  if (next == null || i < 0) return
  e.preventDefault()
  all[(next + all.length) % all.length]?.focus()
}

// Context menus: on an item (and the selection) or on the empty folder
const menuOn = ref<'item' | 'empty'>('empty')
function onContext(e: MouseEvent) {
  const opt = (e.target as Element).closest<HTMLElement>('[role="option"]')
  const name = opt?.dataset.name
  if (name) {
    if (!isSel(name)) pick(name)
    else cursor.value = name
  }
  menuOn.value = name ? 'item' : 'empty'
}
function openMenu() {
  const el = (cursor.value && document.getElementById(optId(cursor.value))) || bodyEl.value
  if (!el) return
  const r = el.getBoundingClientRect()
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 24, clientY: Math.min(r.bottom, r.top + 30) }))
}
// The menu's trigger is not focusable: send focus back to the list, or to the name being edited
function onMenuClosed(e: Event) {
  e.preventDefault()
  nextTick(() => (renaming.value ? renameEl : listEl.value)?.focus({ preventScroll: true }))
}

const sortMenu = computed<DropdownMenuItem[][]>(() => [
  SORTS.map(s => ({ label: s.label, icon: s.icon, type: 'checkbox' as const, checked: sortKey.value === s.key, onUpdateChecked: () => setSort(s.key, sortDir.value) })),
  [
    { label: 'Ascending', icon: 'i-hugeicons-sort-by-up-01', type: 'checkbox' as const, checked: sortDir.value === 1, onUpdateChecked: () => setSort(sortKey.value, 1) },
    { label: 'Descending', icon: 'i-hugeicons-sort-by-down-01', type: 'checkbox' as const, checked: sortDir.value === -1, onUpdateChecked: () => setSort(sortKey.value, -1) },
  ],
])

const k = (shortcut: string) => ({ slot: 'kbd' as const, shortcut })
const contextMenu = computed<ContextMenuItem[][]>(() => {
  if (menuOn.value === 'empty') {
    return [
      [{ label: 'New folder', icon: 'i-hugeicons-folder-add', ...k('⇧⌘N'), onSelect: newFolder }],
      [
        { label: 'View as list', icon: 'i-hugeicons-list-view', type: 'checkbox', checked: view.value === 'list', ...k('⌘1'), onUpdateChecked: () => setView('list') },
        { label: 'View as icons', icon: 'i-hugeicons-grid-view', type: 'checkbox', checked: view.value === 'icons', ...k('⌘2'), onUpdateChecked: () => setView('icons') },
        { label: 'Sort by', icon: 'i-hugeicons-sorting-05', children: sortMenu.value, ui: { content: 'as-vars as-menu-sub as-cmenu asf-menu' } },
      ],
      [{ label: 'Select all', icon: 'i-hugeicons-text-select', ...k('⌘A'), disabled: !entries.value.length, onSelect: selectAll }],
    ]
  }
  const names = targets()
  const one = names.length === 1
  const f = entries.value.find(e => e.name === cursor.value)
  const anyFolder = names.some(n => isFolder(entries.value.find(e => e.name === n)!))
  return [
    [
      { label: 'Open', icon: 'i-hugeicons-folder-open', ...k('↵'), onSelect: () => openEntry() },
      { label: 'Open in new tab', icon: 'i-hugeicons-arrow-up-right-01', disabled: anyFolder, onSelect: () => names.forEach(n => emit('openFile', n)) },
      { label: 'Quick Look', icon: 'i-hugeicons-eye', ...k('Space'), disabled: !f, onSelect: () => (ql.value = true) },
    ],
    [
      { label: one ? 'Copy name' : `Copy ${names.length} names`, icon: 'i-hugeicons-copy-01', ...k('⌘C'), onSelect: copyNames },
      { label: 'Rename', icon: 'i-hugeicons-pencil-edit-01', ...k('F2'), disabled: !one, onSelect: () => startRename() },
      { label: 'Duplicate', icon: 'i-hugeicons-copy-02', ...k('⌘D'), onSelect: duplicate },
    ],
    [{ label: 'Move to trash', icon: 'i-hugeicons-delete-02', class: 'asf-danger', ...k('⌘⌫'), onSelect: trash }],
  ]
})

function onBodyClick(e: MouseEvent) {
  if (!(e.target as Element).closest('[role="option"]')) {
    selected.value = []
    listEl.value?.focus({ preventScroll: true })
  }
}
function onRowClick(e: MouseEvent, name: string) {
  kbd.value = false
  if (renaming.value === name) return
  pick(name, e.shiftKey ? 'range' : e.metaKey || e.ctrlKey ? 'toggle' : 'only')
}

const glyph = (f: ShellFile) => (isFolder(f) ? 'folder' : fileKind(f.name))
const glyphStyle = (f: ShellFile) => ({ color: `var(--as-file-${glyph(f)}, var(--as-muted))` })
const sizeOf = (f: ShellFile) => (isFolder(f) ? count(f.files?.length ?? 0) : f.size ?? '')
const describe = (f: ShellFile) => [f.name, kindLabel(f), sizeOf(f)].filter(Boolean).join(', ')
const footer = computed(() => count(entries.value.length) + (selected.value.length ? `, ${selected.value.length} selected` : ''))
const isImage = (f: ShellFile) => fileKind(f.name) === 'image'
</script>

<!-- A folder you browse like Finder: list and icon views, multi-select, Quick Look and editing -->
<template>
  <div class="asf flex flex-col text-[13px]/[18.571px] text-(--as-text)" @keydown="onRootKey">
    <div
      role="toolbar"
      aria-label="Folder"
      class="asf-tools sticky top-0 z-10 -mx-[18px] flex h-10 items-center gap-2 bg-(--as-card) px-3 pt-1 pb-2"
      @focusin="onToolFocus"
      @keydown="onToolKey"
    >
      <span class="flex gap-0.5">
        <UTooltip text="Back" :kbds="['meta', '[']">
          <button type="button" data-tool class="asf-tool" aria-label="Back" :aria-disabled="hi <= 0 || undefined" :tabindex="tool === 0 ? 0 : -1" @click="back">
            <UIcon name="i-hugeicons-arrow-left-01" class="size-4" />
          </button>
        </UTooltip>
        <UTooltip text="Forward" :kbds="['meta', ']']">
          <button type="button" data-tool class="asf-tool" aria-label="Forward" :aria-disabled="hi >= hist.length - 1 || undefined" :tabindex="tool === 1 ? 0 : -1" @click="forward">
            <UIcon name="i-hugeicons-arrow-right-01" class="size-4" />
          </button>
        </UTooltip>
      </span>

      <span class="flex min-w-0 flex-1 items-center">
        <template v-for="(c, i) in crumbs" :key="i">
          <UIcon v-if="i" name="i-hugeicons-arrow-right-01" class="size-3 shrink-0 text-(--as-faint)" aria-hidden="true" />
          <button
            type="button"
            data-tool
            class="asf-crumb"
            :aria-current="i === crumbs.length - 1 ? 'location' : undefined"
            :title="c"
            :tabindex="tool === 2 + i ? 0 : -1"
            @click="i < crumbs.length - 1 && go(path.slice(0, i))"
          >
            {{ c }}
          </button>
        </template>
      </span>

      <span class="flex gap-0.5">
        <UTooltip text="As list" :kbds="['meta', '1']">
          <button type="button" data-tool class="asf-tool" aria-label="As list" :aria-pressed="view === 'list'" :tabindex="tool === T.list ? 0 : -1" @click="setView('list')">
            <UIcon name="i-hugeicons-list-view" class="size-4" />
          </button>
        </UTooltip>
        <UTooltip text="As icons" :kbds="['meta', '2']">
          <button type="button" data-tool class="asf-tool" aria-label="As icons" :aria-pressed="view === 'icons'" :tabindex="tool === T.icons ? 0 : -1" @click="setView('icons')">
            <UIcon name="i-hugeicons-grid-view" class="size-4" />
          </button>
        </UTooltip>
        <UDropdownMenu :items="sortMenu" :content="{ align: 'end' }" :ui="{ content: 'as-vars as-menu as-cmenu min-w-[180px]' }">
          <button type="button" data-tool class="asf-tool asf-tool-menu" aria-label="Sort by" :tabindex="tool === T.sort ? 0 : -1">
            <UIcon name="i-hugeicons-sorting-05" class="size-4" />
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3" />
          </button>
        </UDropdownMenu>
      </span>
    </div>

    <label class="asf-search mt-2.5 mb-1.5 flex h-7 items-center gap-1.5 rounded-md px-2 text-(--as-faint)">
      <UIcon name="i-hugeicons-search-01" class="size-3.5 shrink-0" />
      <input
        ref="search"
        v-model="query"
        type="search"
        spellcheck="false"
        :placeholder="`Search ${here}`"
        :aria-label="`Search ${here}`"
        :aria-controls="listId"
        class="h-full min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)"
        @keydown="onSearchKey"
      >
      <button v-if="query" type="button" class="grid size-5 shrink-0 place-items-center rounded text-(--as-muted) hover:text-(--as-ink)" aria-label="Clear search" @click="query = ''; searchEl?.focus()">
        <UIcon name="i-hugeicons-cancel-01" class="size-3.5" />
      </button>
    </label>

    <div v-if="view === 'list'" class="asf-head grid h-[26px] items-center gap-x-2.5 px-2">
      <button
        v-for="col in (['name', 'size', 'modified'] as const)"
        :key="col"
        type="button"
        class="asf-sort"
        :class="col !== 'name' && 'justify-self-end'"
        :data-on="sortKey === col || undefined"
        :aria-label="sortKey === col ? `${col[0]!.toUpperCase() + col.slice(1)}, sorted ${sortDir === 1 ? 'ascending' : 'descending'} – sort by ${col}` : `${col[0]!.toUpperCase() + col.slice(1)} – sort by ${col}`"
        @click="setSort(col)"
      >
        {{ col[0]!.toUpperCase() + col.slice(1) }}
        <UIcon v-if="sortKey === col" :name="sortDir === 1 ? 'i-hugeicons-arrow-up-01' : 'i-hugeicons-arrow-down-01'" class="size-3" />
      </button>
    </div>

    <UContextMenu :items="contextMenu" :content="{ onCloseAutoFocus: onMenuClosed }" :ui="{ content: 'as-vars as-menu as-cmenu asf-menu min-w-[200px]' }">
      <template #kbd-trailing="{ item }">
        <kbd class="as-ckbd">{{ (item as { shortcut?: string }).shortcut }}</kbd>
      </template>
      <div ref="body" class="asf-body relative min-h-[236px] pb-7" @contextmenu.capture="onContext" @click="onBodyClick">
        <div
          :id="listId"
          ref="list"
          role="listbox"
          tabindex="0"
          :aria-label="`${here}, ${count(entries.length)}`"
          aria-multiselectable="true"
          :aria-orientation="view === 'list' ? 'vertical' : 'horizontal'"
          :aria-activedescendant="cursor ? optId(cursor) : undefined"
          :class="view === 'list' ? 'asf-list' : 'asf-grid'"
          :data-kbd="focused && kbd ? '' : undefined"
          @keydown="onListKey"
          @focus="focused = true"
          @blur="focused = false"
          @pointerdown="kbd = false"
        >
          <div
            v-for="(f, i) in entries"
            :id="`${uid}-${i}`"
            :key="f.name"
            role="option"
            :data-name="f.name"
            :aria-selected="isSel(f.name)"
            :aria-label="describe(f)"
            :data-cur="cursor === f.name || undefined"
            :class="view === 'list' ? 'asf-row' : 'asf-tile'"
            @click="onRowClick($event, f.name)"
            @dblclick="openEntry(f.name)"
          >
            <span class="asf-name">
              <UIcon :name="FILE_ICON[glyph(f)]" class="asf-glyph shrink-0" :style="glyphStyle(f)" />
              <input
                v-if="renaming === f.name"
                :ref="setRenameEl"
                v-model="draft"
                class="asf-rename"
                spellcheck="false"
                :aria-label="`Rename ${f.name}`"
                @keydown.enter.prevent.stop="endRename(true)"
                @keydown.esc.prevent.stop="endRename(false)"
                @keydown.stop
                @blur="endRename(true)"
                @click.stop
                @dblclick.stop
              >
              <span v-else class="asf-label" :title="f.name">{{ f.name }}</span>
            </span>
            <template v-if="view === 'list'">
              <span class="asf-meta">{{ sizeOf(f) }}</span>
              <span class="asf-meta">{{ f.modified }}</span>
            </template>
          </div>
        </div>
        <p v-if="!entries.length" class="pt-5 text-center text-(--as-muted)">
          {{ query.trim() ? `Nothing in ${here} matches “${query.trim()}”` : 'This folder is empty' }}
        </p>

        <Transition enter-from-class="asf-ql-from" enter-active-class="asf-ql-in">
          <div v-if="qlItem" class="asf-ql absolute -inset-x-1.5 top-1.5 z-20 overflow-hidden rounded-xl bg-(--as-card)" role="dialog" :aria-label="`Quick Look: ${qlItem.name}`" @click.stop>
            <header class="asf-ql-head flex h-12 items-center gap-2.5 pr-2 pl-3">
              <span class="grid size-7 shrink-0 place-items-center rounded-[7px] bg-(--as-chip)">
                <UIcon :name="FILE_ICON[glyph(qlItem)]" class="size-3.5" :style="glyphStyle(qlItem)" />
              </span>
              <span class="flex min-w-0 flex-1 flex-col">
                <b class="truncate text-[13px]/[18px] font-medium text-(--as-ink)">{{ qlItem.name }}</b>
                <span class="truncate text-xs/4 text-(--as-muted)">{{ kindLabel(qlItem) }}<template v-if="sizeOf(qlItem)"><i class="text-(--as-faint) not-italic"> · </i>{{ sizeOf(qlItem) }}</template></span>
              </span>
              <button type="button" class="grid size-6 shrink-0 place-items-center rounded-md text-(--as-muted) hover:bg-(--as-chip) hover:text-(--as-ink)" aria-label="Close Quick Look" @click="ql = false; focusList()">
                <UIcon name="i-hugeicons-cancel-01" class="size-3.5" />
              </button>
            </header>
            <div class="px-3.5 pt-3.5 pb-4">
              <div v-if="isFolder(qlItem)" class="asf-wire grid aspect-[3/2] w-full place-items-center rounded-md">
                <UIcon :name="FILE_ICON.folder" class="size-12" :style="glyphStyle(qlItem)" />
              </div>
              <svg v-else class="asf-wire block w-full" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                <rect width="120" height="80" rx="6" fill="var(--asf-wire-soft)" />
                <template v-if="isImage(qlItem)">
                  <rect x="50" y="14" width="44" height="54" rx="8" fill="var(--asf-wire-mid)" />
                  <rect x="64" y="14" width="16" height="10" rx="3" fill="var(--asf-wire-ink)" />
                </template>
                <template v-else>
                  <rect x="30" y="10" width="60" height="60" rx="3" fill="var(--as-card)" />
                  <rect v-for="(w, r) in [36, 44, 40, 28, 42, 34]" :key="r" x="38" :y="20 + r * 7.5" :width="w" height="2.6" rx="1.3" :fill="r ? 'var(--asf-wire-mid)' : 'var(--asf-wire-ink)'" />
                </template>
              </svg>
            </div>
          </div>
        </Transition>
      </div>
    </UContextMenu>

    <p class="asf-foot -mx-[18px] mt-2 px-[18px] pt-2 text-center text-xs/4 text-(--as-faint) tabular-nums">
      {{ footer }}
    </p>
    <span class="sr-only" role="status" aria-live="polite">{{ live }}</span>
  </div>
</template>

<style>
.asf {
  --asf-sel: var(--as-accent-soft);
  --asf-wire-soft: rgba(0, 0, 0, 0.08);
  --asf-wire-mid: rgba(0, 0, 0, 0.2);
  --asf-wire-ink: rgba(0, 0, 0, 0.5);
}
:where(.dark, [data-theme="dark"]) .asf {
  --asf-wire-soft: rgba(255, 255, 255, 0.08);
  --asf-wire-mid: rgba(255, 255, 255, 0.2);
  --asf-wire-ink: rgba(255, 255, 255, 0.5);
}
/* When stuck, the second shadow covers the work area's top padding */
.asf-tools {
  box-shadow: inset 0 -0.5px 0 0 var(--as-line), 0 -15px 0 0 var(--as-card);
}
.asf-tool {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-muted);
  transition: background-color 0.12s, color 0.12s;
}
.asf-tool-menu {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  width: 40px;
  padding: 0 4px 0 6px;
}
.asf-tool:hover:not([aria-disabled]),
.asf-tool[aria-expanded="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.asf-tool[aria-pressed="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.asf-tool[aria-disabled] {
  color: var(--as-faint);
  cursor: default;
}
.asf-tool:focus-visible,
.asf-crumb:focus-visible,
.asf-sort:focus-visible {
  outline: 1.5px solid var(--as-focus);
  outline-offset: -1.5px;
}
.asf-crumb {
  min-width: 0;
  flex-shrink: 4;
  height: 28px;
  padding: 0 6px;
  border-radius: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--as-muted);
  font-weight: 500;
}
.asf-crumb[aria-current] {
  flex-shrink: 1;
  color: var(--as-ink);
}
.asf-crumb:not([aria-current]):hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.asf-search {
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong);
}
.asf-search:focus-within {
  box-shadow: inset 0 0 0 1px var(--as-focus);
}
.asf-search input::-webkit-search-cancel-button {
  display: none;
}
.asf-head,
.asf-row {
  grid-template-columns: minmax(0, 1fr) 58px 72px;
  box-shadow: inset 0 -0.5px 0 0 var(--as-line);
}
.asf-sort {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  margin: 0 -4px;
  padding: 0 4px;
  border-radius: 5px;
  font-size: 12px;
  color: var(--as-muted);
}
.asf-sort[data-on] {
  color: var(--as-ink);
}
.asf-sort:hover {
  color: var(--as-ink);
}
.asf .asf-list:focus,
.asf .asf-grid:focus {
  outline: none;
}
/* Context menu items start at the top by default */
.asf-menu [data-slot="item"] {
  align-items: center;
}
.as-cmenu [data-slot="item"].asf-danger,
.as-cmenu [data-slot="item"].asf-danger [data-slot="itemLeadingIcon"] {
  color: var(--ui-error);
}
.asf-row {
  display: grid;
  align-items: center;
  column-gap: 10px;
  height: 30px;
  padding: 0 8px;
  color: var(--as-ink);
  cursor: default;
  user-select: none;
}
.asf-row[aria-selected="true"],
.asf-tile[aria-selected="true"] {
  background: var(--asf-sel);
}
[data-kbd] > [data-cur] {
  outline: 1.5px solid var(--as-focus);
  outline-offset: -1.5px;
  border-radius: 3px;
}
[data-kbd] > .asf-tile[data-cur] {
  border-radius: 8px;
}
.asf-name {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.asf-glyph {
  width: 14px;
  height: 14px;
}
.asf-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.asf-meta {
  justify-self: end;
  font-size: 12px;
  color: var(--as-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.asf-rename {
  min-width: 0;
  flex: 1;
  height: 22px;
  margin: 0 -4px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--as-card);
  box-shadow: inset 0 0 0 1px var(--as-line-strong);
  color: var(--as-ink);
  outline: none;
}
.asf-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 4px;
  padding: 8px 0 4px;
}
.asf-tile {
  height: 88px;
  padding: 10px 4px 6px;
  border-radius: 8px;
  cursor: default;
  user-select: none;
}
.asf-tile .asf-name {
  flex-direction: column;
  gap: 6px;
  text-align: center;
}
.asf-tile .asf-glyph {
  width: 32px;
  height: 32px;
}
.asf-tile .asf-label {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  white-space: normal;
  overflow-wrap: anywhere;
  font-size: 12px;
  line-height: 16px;
  color: var(--as-ink);
}
.asf-tile .asf-rename {
  width: 100%;
  margin: 0;
  flex: none;
  font-size: 12px;
  text-align: center;
}
.asf-foot {
  box-shadow: inset 0 0.5px 0 0 var(--as-line);
}
.asf-ql {
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 18px 44px -12px rgba(0, 0, 0, 0.26);
  transform-origin: top center;
}
.asf-ql-head {
  box-shadow: inset 0 -0.5px 0 0 var(--as-line);
}
.asf-wire {
  background: var(--asf-wire-soft);
}
svg.asf-wire {
  background: none;
}
.asf-ql-in {
  transition: opacity 0.2s cubic-bezier(0.23, 1, 0.32, 1), transform 0.2s cubic-bezier(0.23, 1, 0.32, 1);
}
.asf-ql-from {
  opacity: 0;
  transform: scale(0.97) translateY(-4px);
}
@media (prefers-reduced-motion: reduce) {
  .asf-ql-in {
    transition: none;
  }
}
</style>
