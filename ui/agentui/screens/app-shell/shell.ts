import type { DropdownMenuItem } from '@nuxt/ui'
import { inject, markRaw, ref, shallowReactive, toValue, type Component, type InjectionKey, type MaybeRefOrGetter, type Ref } from 'vue'

export interface ShellNavItem {
  label: string
  /** Iconify name */
  icon?: string
  /** Small number on the right, e.g. unread items */
  count?: number | string
  /** A small unread dot on the icon (apps rail) */
  dot?: boolean
}

export interface ShellGroup {
  label: string
  items: ShellNavItem[]
}

export interface ShellUser {
  name: string
  avatar?: string
  email?: string
}

export interface ShellChat {
  id: string
  title: string
  /** Name of the project (folder) it belongs to */
  project?: string
  pinned?: boolean
  unread?: boolean
}

export interface ShellSize {
  default?: number
  min?: number
  max?: number
}

export interface WorkspaceTool {
  id: string
  label: string
  icon: string
  shortcut?: string
}

export interface WorkspaceSource {
  id: string
  title: string
  /** The line under the title, e.g. a domain */
  source: string
  /** Letter on the tile; the first letter of source by default */
  mark?: string
  /** Name of an artifact this suggestion opens in the New tab it was clicked in */
  artifact?: string
}

export interface ShellFile {
  name: string
  size?: string
  modified?: string
  kind?: string
  /** Contents, for a folder */
  files?: (string | ShellFile)[]
}

export interface ShellImageBlock {
  /** Position and size on a 120 × 80 grid */
  x: number
  y: number
  w: number
  h: number
  /** 0–1, how dark the block is */
  tone?: number
}

export interface ShellCellStyle {
  bold?: boolean
  format?: 'general' | 'number' | 'percent' | 'currency'
}

export interface ShellSheet {
  /** Column widths in px */
  widths?: number[]
  /** Cell styles by "row:col" (0-based, row 0 is the header) */
  styles?: Record<string, ShellCellStyle>
}

export interface ShellArtifact {
  /** Line under the name, e.g. "Edited 2 min ago" */
  updated?: string
  /** html, when set, is the document's body as edited; title, paragraphs and bullets are its start */
  doc?: { title: string, paragraphs?: string[], bullets?: string[], html?: string }
  /** Rows of strings, the first the header; a cell starting with = is a formula */
  table?: string[][]
  /** Column widths and cell styles of the table */
  sheet?: ShellSheet
  code?: string
  image?: ShellImageBlock[]
  /** A folder: names (without an extension a subfolder) or file objects */
  files?: (string | ShellFile)[]
  /** Your own component */
  preview?: Component
}

export interface WorkAreaTab {
  id: string
  title: string
  /** Line under the title in the tab's tooltip */
  label?: string
  /** Iconify name, or a component drawn in its place, e.g. an app's 16px logo tile */
  icon?: string | Component
  /** Classes on the tab's icon, e.g. a colour: `text-(--as-file-doc)` */
  iconClass?: string
  count?: number
  /** What the tab shows; or use the shell's `tab-<id>` slot */
  content?: Component
}

export interface WorkAreaArtifactTab {
  artifact: string
  from?: string
}

export interface WorkAreaNewTab {
  tools?: WorkspaceTool[]
  sources?: WorkspaceSource[]
  onOpen?: (id: string) => void
}

export interface WorkAreaOptions {
  tabs?: (WorkAreaTab | WorkAreaArtifactTab)[]
  /** Ids open at the start and whenever the work area opens again after its last tab closed; "new" adds a New tab */
  defaultTabs?: string[]
  /** When the start differs from defaultTabs */
  initialTabs?: string[]
  /** Artifact content by file name */
  artifacts?: Record<string, ShellArtifact>
  /** Start options of a New tab, or false for no + and no New tabs; may be a ref or getter */
  newTab?: MaybeRefOrGetter<WorkAreaNewTab | false | undefined>
  onOpenArtifact?: (name: string) => void
  onArtifactChange?: (name: string, artifact: ShellArtifact) => void
  /** Artifacts open in the editable viewers (document, sheet, folder) instead of the read-only ones */
  editable?: boolean
}

/** A tab as it is open in the strip */
export interface OpenTab {
  /** "t:<id>", "a:<file name>" or "n:<counter>" */
  key: string
  kind: 'tab' | 'artifact' | 'new'
  id: string
  title: string
  icon?: string | Component
  iconClass?: string
  count?: number
  from?: string
}

export interface WorkArea {
  readonly options: WorkAreaOptions
  tabs: Ref<OpenTab[]>
  /** Key of the tab in front */
  active: Ref<string | undefined>
  /** Whether the work area is unfolded */
  panelOpen: Ref<boolean>
  /** Whether the work area is a drawer over the page now (narrow shells); set by the shell */
  drawer: Ref<boolean>
  /** Brings an artifact's tab to the front, opening it (and the work area) if needed */
  open: (name: string, from?: string) => void
  /** Brings a tab to the front by id, artifact name or key */
  show: (id: string) => void
  openNew: () => void
  close: (key: string) => void
  closeOthers: (key: string) => void
  closeRight: (key: string) => void
  closeAll: () => void
  artifact: (name: string) => ShellArtifact | undefined
  setArtifact: (name: string, artifact: ShellArtifact) => void
  /** Turns a New tab into an artifact's tab in place */
  replace: (key: string, name: string, from?: string) => void
}

export const DEFAULT_NAV: ShellNavItem[] = [
  { label: 'New chat', icon: 'i-hugeicons-pencil-edit-02' },
  { label: 'Folders', icon: 'i-hugeicons-folder-01' },
  { label: 'Integrations', icon: 'i-hugeicons-dashboard-square-02' },
]

export const DEFAULT_TOOLS: WorkspaceTool[] = [
  { id: 'terminal', label: 'Terminal', icon: 'i-hugeicons-command-line', shortcut: '⌃`' },
  { id: 'browser', label: 'Browser', icon: 'i-hugeicons-globe-02', shortcut: '⌘⇧B' },
  { id: 'notes', label: 'Notes', icon: 'i-hugeicons-note-edit', shortcut: '⌘⇧N' },
]

export const PROJECT_ICON = 'i-hugeicons-folder-open'

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
}

function isArtifactTab(t: WorkAreaTab | WorkAreaArtifactTab): t is WorkAreaArtifactTab {
  return 'artifact' in t
}

/**
 * The work area's state: which tabs are open, the one in front and every artifact edit by file name.
 * Pass the result to the shell's `work-area` prop when the page opens artifacts itself.
 */
export function useWorkArea(options: WorkAreaOptions = {}, defaultOpen = true): WorkArea {
  const artifacts = shallowReactive<Record<string, ShellArtifact>>({ ...options.artifacts })
  const tabs = ref<OpenTab[]>([])
  const active = ref<string>()
  const panelOpen = ref(defaultOpen)
  let counter = 0

  const own = () => (options.tabs ?? []).filter((t): t is WorkAreaTab => !isArtifactTab(t))
  const artifactFrom = (name: string) => (options.tabs ?? []).filter(isArtifactTab).find(t => t.artifact === name)?.from

  function make(id: string): OpenTab | undefined {
    if (id === 'new') {
      if (toValue(options.newTab) === false) return
      counter++
      return { key: `n:${counter}`, kind: 'new', id: 'new', title: 'New tab', icon: 'i-hugeicons-globe-02' }
    }
    const tab = own().find(t => t.id === id)
    if (tab) return { key: `t:${tab.id}`, kind: 'tab', id: tab.id, title: tab.title, icon: tab.icon && typeof tab.icon !== 'string' ? markRaw(tab.icon) : tab.icon, iconClass: tab.iconClass, count: tab.count }
    if (artifacts[id] || (options.tabs ?? []).some(t => isArtifactTab(t) && t.artifact === id))
      return { key: `a:${id}`, kind: 'artifact', id, title: id, from: artifactFrom(id) }
  }

  function defaults() {
    const ids = options.defaultTabs ?? ((options.tabs?.length ? options.tabs.map(t => (isArtifactTab(t) ? t.artifact : t.id)) : ['new']))
    return ids.map(make).filter((t): t is OpenTab => !!t)
  }

  function reset(ids?: string[]) {
    tabs.value = ids ? ids.map(make).filter((t): t is OpenTab => !!t) : defaults()
    active.value = tabs.value[0]?.key
  }
  reset(options.initialTabs)

  function find(id: string) {
    return tabs.value.find(t => t.key === id || (t.kind !== 'new' && t.id === id))
  }

  function show(id: string) {
    let tab = find(id)
    if (!tab) {
      if (!tabs.value.length) reset()
      tab = find(id) ?? make(id)
      if (tab && !tabs.value.includes(tab)) tabs.value = [...tabs.value, tab]
    }
    if (!tab) return
    active.value = tab.key
    panelOpen.value = true
  }

  function open(name: string, from?: string) {
    const key = `a:${name}`
    const existing = tabs.value.find(t => t.key === key)
    if (existing) {
      if (from) existing.from = from
      active.value = key
    }
    else {
      if (!tabs.value.length) tabs.value = defaults().filter(t => t.kind !== 'new')
      if (!tabs.value.some(t => t.key === key)) tabs.value = [...tabs.value, { key, kind: 'artifact', id: name, title: name, from: from ?? artifactFrom(name) }]
      active.value = key
    }
    panelOpen.value = true
    options.onOpenArtifact?.(name)
  }

  function openNew() {
    const tab = make('new')
    if (!tab) return
    tabs.value = [...tabs.value, tab]
    active.value = tab.key
    panelOpen.value = true
  }

  function replace(key: string, name: string, from?: string) {
    const i = tabs.value.findIndex(t => t.key === key)
    if (i < 0) return open(name, from)
    const dupe = tabs.value.find(t => t.key === `a:${name}`)
    const next = tabs.value.filter(t => t !== dupe)
    const at = next.findIndex(t => t.key === key)
    next.splice(at, 1, { key: `a:${name}`, kind: 'artifact', id: name, title: name, from: from ?? artifactFrom(name) })
    tabs.value = next
    active.value = `a:${name}`
    options.onOpenArtifact?.(name)
  }

  function keep(next: OpenTab[], preferred?: string) {
    tabs.value = next
    if (!next.length) {
      panelOpen.value = false
      active.value = undefined
      // Opening again starts over from the default tabs
      reset()
      return
    }
    if (!next.some(t => t.key === active.value)) active.value = preferred ?? next[0]!.key
  }

  function close(key: string) {
    const i = tabs.value.findIndex(t => t.key === key)
    if (i < 0) return
    const next = tabs.value.filter(t => t.key !== key)
    keep(next, (next[i] ?? next[i - 1])?.key)
  }

  return {
    options,
    tabs,
    active,
    panelOpen,
    drawer: ref(false),
    open,
    show,
    openNew,
    close,
    closeOthers: key => keep(tabs.value.filter(t => t.key === key), key),
    closeRight: (key) => {
      const i = tabs.value.findIndex(t => t.key === key)
      keep(tabs.value.slice(0, i + 1), key)
    },
    closeAll: () => keep([]),
    artifact: name => artifacts[name],
    setArtifact: (name, artifact) => {
      artifacts[name] = artifact
      options.onArtifactChange?.(name, artifact)
    },
    replace,
  }
}

export const WORK_AREA: InjectionKey<WorkArea> = Symbol('shell-work-area')

/** What a page inside the shell can ask of it */
export interface ShellApi {
  /** Opens the search palette, as ⌘K does */
  openSearch: () => void
}

export const SHELL: InjectionKey<ShellApi> = Symbol('shell')

export type ShellChatRow = { key: string, type: 'folder', name: string }
  | { key: string, type: 'chat', chat: ShellChat, nested?: boolean }
  | { key: string, type: 'empty' }
  | { key: string, type: 'item', item: ShellNavItem }

type DragKind = 'chat' | 'folder'

/** The shell's chat list state, for ShellChatList (provided as a reactive object) */
export interface ShellChatListContext {
  sections: { label: string, rows: ShellChatRow[] }[]
  active?: string
  chatActions: boolean
  root?: HTMLElement | null
  folders: { name: string, pinned?: boolean }[]
  openFolders: Set<string>
  renaming?: { kind: DragKind, id: string }
  draft: string
  dragging?: { kind: DragKind, id: string }
  go: (label: string) => void
  openChat: (chat: ShellChat) => void
  isActiveChat: (chat: ShellChat) => boolean
  toggleFolder: (name: string) => void
  toggleFolderPin: (name: string) => void
  patchChat: (chat: ShellChat, patch: Partial<ShellChat>, action?: string) => void
  chatMenu: (chat: ShellChat) => DropdownMenuItem[][]
  folderMenu: (name: string) => DropdownMenuItem[][]
  onChatKey: (e: KeyboardEvent, chat: ShellChat) => void
  endRename: (keep: boolean) => void
  dropFor: (kind: DragKind, id: string) => 'before' | 'after' | 'into' | undefined
  onDragStart: (e: DragEvent, kind: DragKind, id: string) => void
  onDragOver: (e: DragEvent, kind: DragKind, id: string) => void
  onDragLeave: () => void
  onDrop: (e: DragEvent, kind: DragKind, id: string) => void
  onDragEnd: () => void
}

export const SHELL_CHAT_LIST: InjectionKey<ShellChatListContext> = Symbol('shell-chat-list')

/** Inside a page rendered by the shell: its API (openSearch), or undefined outside a shell */
export function useShell() {
  return inject(SHELL, undefined)
}

/** Inside a page rendered by the shell: the shell's work area, or undefined when it has none */
export function useShellWorkArea() {
  return inject(WORK_AREA, undefined)
}

export function isWorkArea(v: unknown): v is WorkArea {
  return !!v && typeof v === 'object' && 'openNew' in v && 'tabs' in v
}

/** File-type glyph and colour by file name, for tabs and chips */
export function fileKind(name: string): 'doc' | 'sheet' | 'code' | 'folder' | 'image' | 'file' {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase()
  if (!ext) return 'folder'
  if (['doc', 'docx', 'md', 'txt', 'pdf'].includes(ext)) return 'doc'
  if (['xls', 'xlsx', 'csv', 'numbers'].includes(ext)) return 'sheet'
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'fig'].includes(ext)) return 'image'
  if (['ts', 'tsx', 'js', 'jsx', 'vue', 'py', 'json', 'sql', 'sh', 'css', 'html', 'yml', 'yaml'].includes(ext)) return 'code'
  return 'file'
}

export const FILE_ICON: Record<ReturnType<typeof fileKind>, string> = {
  doc: 'i-hugeicons-file-02',
  sheet: 'i-hugeicons-csv-01',
  code: 'i-hugeicons-file-script',
  folder: 'i-hugeicons-folder-01',
  image: 'i-hugeicons-image-01',
  file: 'i-hugeicons-file-01',
}
