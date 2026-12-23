<script lang="ts">
import type { Component } from 'vue'

export type ApprovalMode = 'ask' | 'auto' | 'full'
export interface ChatModel {
  id: string
  name: string
  /** Iconify name or a component */
  logo?: string | Component
  /** Color of an Iconify logo */
  color?: string
  description?: string
}
export interface ChatApp { id: string, name: string, logo: string | Component, color?: string }

export const defaultModels: ChatModel[] = [
  { id: 'auto', name: 'Auto', logo: 'i-hugeicons-sparkles' },
  { id: 'claude-fable-5-1', name: 'Claude Fable 5.1', logo: 'i-logos-claude-icon' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', logo: 'i-logos-claude-icon' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', logo: 'i-logos-claude-icon' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', logo: 'i-logos-claude-icon' },
  { id: 'gpt-5', name: 'GPT-5', logo: 'i-simple-icons-openai' },
  { id: 'gpt-5-mini', name: 'GPT-5 mini', logo: 'i-simple-icons-openai' },
]
export const defaultFolders = ['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']
export const defaultApps: ChatApp[] = [
  { id: 'gmail', name: 'Gmail', logo: 'i-logos-google-gmail' },
  { id: 'slack', name: 'Slack', logo: 'i-logos-slack-icon' },
  { id: 'clickup', name: 'ClickUp', logo: 'i-logos-clickup-icon' },
]

const MODES: Record<ApprovalMode, { label: string, desc: string, icon: string }> = {
  ask: { label: 'Request approval', desc: 'Always ask before editing outside files or using the internet', icon: 'i-lucide-hand' },
  auto: { label: 'Approve for me', desc: 'Only ask for potentially unsafe actions', icon: 'i-lucide-circle-check' },
  full: { label: 'Full access', desc: 'Unrestricted access to the internet and all files on your computer', icon: 'i-lucide-shield-alert' },
}

type MenuName = 'plus' | 'approval' | 'model' | 'folder' | 'apps'
interface Row {
  id: string
  label: string
  desc?: string
  hint?: string
  icon?: string | Component
  color?: string
  checked?: boolean
  danger?: boolean
  role: 'menuitem' | 'menuitemcheckbox' | 'option'
  /** Starts a new group with a hairline above it */
  group?: string
  /** The group's heading goes without the hairline */
  bare?: boolean
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'

export interface ChatComposerProps {
  placeholder?: string
  /** Entries of the model picker; an empty list leaves the picker out */
  models?: ChatModel[]
  /** Demo transcript shown word by word while recording – swap in real speech-to-text */
  dictation?: string
  /** The approval mode to start with */
  approval?: ApprovalMode
  /** Folders in the "Work in a folder" picker; an empty list leaves it out */
  folders?: string[]
  /** The folder to start in */
  folder?: string
  apps?: ChatApp[]
  /** Ids of the apps connected to start with */
  connectedApps?: string[]
  /** The gray layer with the folder and the apps – off, the apps move into the plus menu */
  tray?: boolean
  /** Shows "Learn more" in the approval menu */
  onLearnMore?: () => void
  /** The tray's app marks are gray placeholders while the apps load */
  appsLoading?: boolean
  /** An answer is on its way: Stop takes the send button's place and Esc in the field stops too */
  busy?: boolean
  /** The mic calls this instead of recording here, e.g. to hand dictation to the page */
  onDictate?: () => void
  /** "full" is the longer plus menu of the original's screens: hints on every row, Connect apps when the tray is off, and a Plugins group */
  plusMenu?: 'compact' | 'full'
}

const props = withDefaults(defineProps<ChatComposerProps>(), {
  placeholder: 'Start by typing...',
  models: () => defaultModels,
  dictation: 'Draft a short update for the team about the launch timeline and what is still open before Friday',
  approval: 'ask',
  folders: () => defaultFolders,
  folder: undefined,
  apps: () => defaultApps,
  connectedApps: () => ['gmail'],
  tray: true,
  plusMenu: 'compact',
})
const emit = defineEmits<{
  'send': [message: string, details: { model: string }]
  'model-change': [model: ChatModel]
  'attach': [item: string]
  'approval-change': [mode: ApprovalMode]
  'folder-change': [folder: string | null]
  'apps-change': [connected: string[]]
  'stop': []
}>()
defineSlots<{ foot?: () => unknown }>()

const uid = useId()
// Optional v-model; left unbound, the composer keeps the text itself
const text = defineModel<string>({ default: '' })
const model = ref(props.models[0]?.id ?? '')
const mode = ref<ApprovalMode>(props.approval)
const folder = ref<string | null>(props.folder ?? null)
const connected = ref<string[]>([...props.connectedApps])
const planMode = ref(false)
const announce = ref('')

const currentModel = computed(() => props.models.find(m => m.id === model.value) ?? props.models[0])
const canSend = computed(() => text.value.trim().length > 0)

// Message field
const field = ref<HTMLTextAreaElement>()
function grow() {
  const el = field.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 200)}px`
}
watch(text, () => nextTick(grow))
function send() {
  if (!canSend.value || recording.value || props.busy) return
  emit('send', text.value.trim(), { model: model.value })
  text.value = ''
}
function onFieldKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send()
  }
  else if (e.key === 'Escape' && props.busy && !recording.value) {
    e.preventDefault()
    emit('stop')
  }
}
function focusField(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button, textarea, [role="menu"], [role="listbox"]')) return
  field.value?.focus()
}

// Voice: the transcript comes in gray word by word and turns dark once confirmed
const recording = ref(false)
const heard = ref('')
const bars = ref<number[]>([])
let wordTimer: ReturnType<typeof setInterval> | undefined
let barTimer: ReturnType<typeof setInterval> | undefined
function record() {
  closeMenu()
  if (props.onDictate) return props.onDictate()
  recording.value = true
  heard.value = ''
  const words = props.dictation.split(/\s+/).filter(Boolean)
  let i = 0
  bars.value = Array.from({ length: 16 }, () => 0.1)
  wordTimer = setInterval(() => {
    if (i >= words.length) return clearInterval(wordTimer)
    heard.value += (i ? ' ' : '') + words[i++]
  }, 300)
  barTimer = setInterval(() => {
    const loud = 0.2 + Math.random() * 0.6
    bars.value = [...bars.value.slice(1), Math.random() < 0.45 ? 0.1 : loud]
  }, 90)
  announce.value = 'Recording'
}
function stopRecording(keep: boolean) {
  clearInterval(wordTimer)
  clearInterval(barTimer)
  if (keep && heard.value) text.value = text.value ? `${text.value} ${heard.value}` : heard.value
  recording.value = false
  heard.value = ''
  announce.value = keep ? 'Transcript added' : 'Recording discarded'
  nextTick(() => field.value?.focus())
}
onBeforeUnmount(() => {
  clearInterval(wordTimer)
  clearInterval(barTimer)
})

// Menus
const root = ref<HTMLElement>()
const menu = ref<MenuName | null>(null)
const active = ref(0)
const up = ref(true)
const listMax = ref<number>()
const pos = ref<Record<string, string>>({})
const buttons: Partial<Record<MenuName, HTMLElement | null>> = {}
function setButton(name: MenuName) {
  return (el: unknown) => (buttons[name] = el as HTMLElement | null)
}
const list = ref<HTMLElement>()
const panel = ref<HTMLElement>()

const plusRows = computed<Row[]>(() => (props.plusMenu === 'full' ? fullPlusRows.value : compactPlusRows.value))
const fullPlusRows = computed<Row[]>(() => {
  const rows: Row[] = [
    { id: 'files', label: 'Files and folders', icon: 'i-lucide-paperclip', role: 'menuitem' },
    { id: 'claude', label: 'Attach Claude', icon: 'i-logos-claude-icon', role: 'menuitem' },
  ]
  if (props.tray && props.folders.length) rows.push({ id: 'folder', label: 'Work in a folder', hint: 'Choose a folder for this chat', icon: 'i-lucide-folder', role: 'menuitem' })
  if (!props.tray && props.apps.length) {
    const first = props.apps.find(a => connected.value.includes(a.id)) ?? props.apps[0]!
    rows.push({ id: 'connect', label: 'Connect apps', hint: `${connected.value.length} connected`, icon: first.logo, color: first.color, role: 'menuitem' })
  }
  rows.push(
    { id: 'goal', label: 'Goal', hint: 'Set a goal to keep working toward', icon: 'i-hugeicons-target-02', role: 'menuitem' },
    { id: 'plan', label: 'Plan mode', hint: 'Turn on plan mode', icon: 'i-hugeicons-bulb', role: 'menuitemcheckbox', checked: planMode.value },
    { id: 'skill', label: 'Record a skill', icon: 'i-lucide-circle-dot', role: 'menuitem' },
    { id: 'draw', label: 'Draw', hint: 'Sketch a drawing', icon: 'i-hugeicons-signature', color: '#14b8a6', role: 'menuitem' },
    { id: 'documents', label: 'Documents', hint: 'Create and edit documents', icon: 'i-simple-icons-googledocs', color: '#4285f4', role: 'menuitem', group: 'Plugins', bare: true },
    { id: 'pdf', label: 'PDF', hint: 'Read, create and verify PDFs', icon: 'i-simple-icons-googledocs', color: '#e5484d', role: 'menuitem' },
  )
  return rows
})
const compactPlusRows = computed<Row[]>(() => {
  const rows: Row[] = [
    { id: 'files', label: 'Files and folders', icon: 'i-lucide-paperclip', role: 'menuitem' },
    { id: 'claude', label: 'Attach Claude', icon: 'i-logos-claude-icon', role: 'menuitem' },
  ]
  if (props.folders.length) rows.push({ id: 'folder', label: 'Work in a folder', hint: 'Choose a folder for this chat', icon: 'i-lucide-folder', role: 'menuitem' })
  rows.push(
    { id: 'goal', label: 'Set a goal', icon: 'i-lucide-target', role: 'menuitem', group: 'more' },
    { id: 'plan', label: 'Plan mode', hint: 'Plan before acting', icon: 'i-lucide-list-checks', role: 'menuitemcheckbox', checked: planMode.value },
    { id: 'skill', label: 'Use a skill', icon: 'i-lucide-wand-sparkles', role: 'menuitem' },
    { id: 'draw', label: 'Draw', icon: 'i-lucide-pen-tool', role: 'menuitem' },
    { id: 'documents', label: 'Documents', icon: 'i-lucide-file-text', role: 'menuitem' },
    { id: 'pdf', label: 'PDF', icon: 'i-lucide-file-type', role: 'menuitem' },
  )
  if (!props.tray) {
    props.apps.forEach((a, i) => rows.push({ id: `app:${a.id}`, label: a.name, icon: a.logo, color: a.color, role: 'menuitemcheckbox', checked: connected.value.includes(a.id), group: i ? undefined : 'Apps' }))
  }
  return rows
})
const rows = computed<Row[]>(() => {
  switch (menu.value) {
    case 'plus': return plusRows.value
    case 'approval': return (Object.keys(MODES) as ApprovalMode[]).map(m => ({ id: m, label: MODES[m].label, desc: MODES[m].desc, icon: MODES[m].icon, danger: m === 'full', checked: mode.value === m, role: 'option' }))
    case 'model': return props.models.map(m => ({ id: m.id, label: m.name, desc: m.description, icon: m.logo, color: m.color, checked: model.value === m.id, role: 'option' }))
    case 'folder': return props.folders.map(f => ({ id: f, label: f, icon: 'i-lucide-folder', checked: folder.value === f, role: 'option' }))
    case 'apps': return props.apps.map(a => ({ id: a.id, label: a.name, icon: a.logo, color: a.color, checked: connected.value.includes(a.id), role: 'menuitemcheckbox' }))
    default: return []
  }
})
const heading = computed(() => ({ plus: 'Add', approval: 'How should actions be approved?', model: '', folder: 'Work in a folder', apps: 'Apps' })[menu.value ?? 'plus'])
const listRole = computed(() => (menu.value === 'plus' || menu.value === 'apps' ? 'menu' : 'listbox'))
const rowId = (i: number) => `${uid}-row-${i}`

function openMenu(name: MenuName, byKey = false) {
  if (recording.value || (name === 'apps' && props.appsLoading)) return
  if (menu.value === name) return closeMenu(true)
  menu.value = name
  const sel = rows.value.findIndex(r => r.checked && r.role === 'option')
  active.value = Math.max(0, sel)
  nextTick(() => {
    place()
    list.value?.focus({ preventScroll: true })
    if (byKey) moveFill()
    else fill.value = null
  })
}
function closeMenu(refocus = false) {
  const was = menu.value
  menu.value = null
  if (refocus && was) (buttons[was] ?? buttons.plus)?.focus()
}
// Like the original: open upwards when the menu fits there (the plus sheet only
// needs 160px of it) or that side has at least as much room, else downwards.
// The plus sheet is capped at 340px
function place() {
  // Without the tray, the folder and apps menus come from the plus menu and hang off its button
  const own = menu.value && buttons[menu.value]
  const btn = own || buttons.plus
  const box = root.value
  if (!menu.value || !btn || !box || !panel.value || !list.value) return
  const plus = menu.value === 'plus'
  const r = (plus ? box : btn).getBoundingClientRect()
  const frame = visibleFrame(box)
  const z = zoomOf(box)
  const gapUp = plus ? 6 : 0
  const gapDown = 8
  const above = (r.top - frame.top) / z - gapUp - 8
  const below = (frame.bottom - r.bottom) / z - gapDown - 8
  const chrome = panel.value.offsetHeight - list.value.clientHeight
  const natural = chrome + list.value.scrollHeight
  up.value = above >= (plus ? Math.min(natural, 160) : natural) || above + 1 >= below
  listMax.value = Math.max(40, Math.min(plus ? 340 : Infinity, up.value ? above : below) - chrome)
  const R = box.getBoundingClientRect()
  const p: Record<string, string> = up.value
    ? { bottom: `${(R.bottom - r.top) / z + gapUp}px` }
    : { top: `${(r.bottom - R.top) / z + gapDown}px` }
  if (plus) Object.assign(p, { left: '0', right: '0' })
  else if (own && (menu.value === 'model' || menu.value === 'apps')) Object.assign(p, { right: `${(R.right - r.right) / z}px`, width: `min(260px, ${(r.right - R.left) / z}px)` })
  else {
    const left = (r.left - R.left) / z
    Object.assign(p, { left: `${left}px`, width: `min(${menu.value === 'approval' ? 468 : 260}px, ${R.width / z - left}px)` })
  }
  pos.value = p
}
// The viewport, cut down by every ancestor that clips its overflow (up to a
// fixed ancestor, which escapes the clipping above it)
function visibleFrame(el: HTMLElement) {
  let top = 0
  let bottom = window.innerHeight
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p)
    if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
      const b = p.getBoundingClientRect()
      top = Math.max(top, b.top)
      bottom = Math.min(bottom, b.bottom)
    }
    if (cs.position === 'fixed') break
  }
  return { top, bottom }
}
function zoomOf(el: HTMLElement) {
  return el.getBoundingClientRect().width / el.offsetWidth || 1
}

function onOutside(e: PointerEvent) {
  if (menu.value && !root.value?.contains(e.target as Node)) closeMenu()
}
onMounted(() => document.addEventListener('pointerdown', onOutside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside))

function pick(i: number) {
  const row = rows.value[i]
  const name = menu.value
  if (!row || !name) return
  if (name === 'approval') {
    mode.value = row.id as ApprovalMode
    emit('approval-change', mode.value)
    announce.value = `Approval: ${row.label}`
    return closeMenu(true)
  }
  if (name === 'model') {
    model.value = row.id
    emit('model-change', currentModel.value!)
    announce.value = `Model: ${row.label}`
    return closeMenu(true)
  }
  if (name === 'folder') return pickFolder(row.id)
  if (name === 'apps' || row.id.startsWith('app:')) return toggleApp(row.id.replace(/^app:/, ''))
  emit('attach', row.id)
  if (row.id === 'plan') {
    planMode.value = !planMode.value
    announce.value = `Plan mode ${planMode.value ? 'on' : 'off'}`
    return
  }
  if (row.id === 'folder' || row.id === 'connect') {
    menu.value = null
    return nextTick(() => openMenu(row.id === 'folder' ? 'folder' : 'apps'))
  }
  closeMenu(true)
}
function pickFolder(f: string) {
  folder.value = folder.value === f ? null : f
  emit('folder-change', folder.value)
  announce.value = folder.value ? `Working in ${folder.value}` : 'No folder'
  closeMenu(true)
}
function toggleApp(id: string) {
  const on = connected.value.includes(id)
  connected.value = on ? connected.value.filter(a => a !== id) : [...connected.value, id]
  emit('apps-change', [...connected.value])
  announce.value = `${props.apps.find(a => a.id === id)?.name} ${on ? 'disconnected' : 'connected'}`
}

function onButtonKey(e: KeyboardEvent, name: MenuName) {
  if (['Enter', ' ', 'ArrowDown'].includes(e.key)) {
    e.preventDefault()
    openMenu(name, true)
  }
}
function onListKey(e: KeyboardEvent) {
  const n = rows.value.length
  const k = e.key
  if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
    e.preventDefault()
    active.value = k === 'Home' ? 0 : k === 'End' ? n - 1 : (active.value + (k === 'ArrowDown' ? 1 : -1) + n) % n
    moveFill(true)
  }
  else if (k === 'Enter' || k === ' ') {
    e.preventDefault()
    pick(active.value)
  }
  else if (k === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeMenu(true)
  }
  else if (k === 'Tab') {
    const btn = menu.value && buttons[menu.value]
    closeMenu()
    if (btn) {
      btn.focus()
    }
  }
}

// The hover fill glides between rows
const fill = ref<{ y: number, h: number } | null>(null)
function moveFill(scroll = false) {
  nextTick(() => {
    const el = list.value?.querySelector<HTMLElement>(`#${CSS.escape(rowId(active.value))}`)
    if (!el) return (fill.value = null)
    fill.value = { y: el.offsetTop, h: el.offsetHeight }
    if (scroll) el.scrollIntoView({ block: 'nearest' })
  })
}

function onRootKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && recording.value) {
    e.preventDefault()
    stopRecording(false)
  }
}

defineExpose({ focus: () => field.value?.focus() })

const shownApps = computed(() => props.apps.slice(0, 3))
const origin = computed(() => {
  const v = up.value ? 'bottom' : 'top'
  return (menu.value === 'model' || menu.value === 'apps') && buttons[menu.value] ? `${v} right` : `${v} left`
})
</script>

<template>
  <div ref="root" class="chc @container relative w-full max-w-[560px] min-w-0 text-[13px]/5 text-default" @keydown="onRootKey">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div class="chc-shell rounded-2xl" :class="(tray || $slots.foot) && 'chc-tray'">
      <div class="chc-card rounded-2xl" @mousedown="focusField">
        <div class="relative px-3.5 pt-3.5 pb-3.5">
          <textarea
            ref="field"
            v-model="text"
            rows="2"
            class="chc-field block max-h-[200px] min-h-10 w-full resize-none bg-transparent outline-none"
            :class="recording && 'invisible'"
            :placeholder="placeholder"
            :aria-label="placeholder"
            @keydown="onFieldKey"
          />
          <p v-if="recording" class="chc-heard pointer-events-none absolute inset-x-3.5 top-3.5 m-0" aria-live="polite">
            {{ heard || 'Listening…' }}
          </p>
        </div>

        <div class="flex items-center gap-1 px-2.5 pb-2.5">
          <button
            :ref="setButton('plus')"
            type="button"
            class="chc-btn size-7 justify-center"
            :class="menu === 'plus' && 'chc-open'"
            aria-label="Add"
            aria-haspopup="menu"
            :aria-expanded="menu === 'plus'"
            :disabled="recording"
            @click="openMenu('plus')"
            @keydown="onButtonKey($event, 'plus')"
          >
            <UIcon name="i-lucide-plus" class="size-4" />
          </button>
          <button
            :ref="setButton('approval')"
            type="button"
            class="chc-btn chc-label min-w-0 gap-1.5 pr-2.5 pl-2 @max-[400px]:px-1.5"
            :class="[menu === 'approval' && 'chc-open', mode === 'full' && 'chc-danger']"
            :aria-label="`Approval: ${MODES[mode].label}`"
            aria-haspopup="listbox"
            :aria-expanded="menu === 'approval'"
            :disabled="recording"
            @click="openMenu('approval')"
            @keydown="onButtonKey($event, 'approval')"
          >
            <Transition name="chc-blur" mode="out-in">
              <span :key="mode" class="flex min-w-0 items-center gap-1.5">
                <UIcon :name="MODES[mode].icon" class="chc-icon size-4 shrink-0" />
                <span class="truncate @max-[400px]:hidden">{{ MODES[mode].label }}</span>
              </span>
            </Transition>
          </button>

          <span class="flex-1" />

          <template v-if="!recording">
            <button
              v-if="models.length"
              :ref="setButton('model')"
              type="button"
              class="chc-btn chc-model gap-1 pr-1.5 pl-2"
              :class="menu === 'model' && 'chc-open'"
              :aria-label="`Model: ${currentModel?.name}`"
              aria-haspopup="listbox"
              :aria-expanded="menu === 'model'"
              @click="openMenu('model')"
              @keydown="onButtonKey($event, 'model')"
            >
              <span class="truncate">{{ currentModel?.name }}</span>
              <span class="chc-icon grid size-4 place-items-center">
                <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5" :class="menu === 'model' && 'rotate-180'" />
              </span>
            </button>
            <button type="button" class="chc-btn size-7 justify-center" aria-label="Dictate" @click="record">
              <UIcon name="i-hugeicons-mic-01" class="size-4" />
            </button>
            <button v-if="busy" type="button" class="chc-send chc-ready ml-0.5" aria-label="Stop" aria-keyshortcuts="Escape" @click="emit('stop')">
              <span class="size-2.5 rounded-[2px] bg-current" aria-hidden="true" />
            </button>
            <button
              v-else
              type="button"
              class="chc-send ml-0.5"
              :class="canSend && 'chc-ready'"
              aria-label="Send"
              :aria-disabled="!canSend || undefined"
              @click="send"
            >
              <UIcon name="i-hugeicons-arrow-up-02" class="size-4" />
            </button>
          </template>
          <template v-else>
            <span class="chc-trace mr-2 flex h-5 items-center gap-[3px]" aria-hidden="true">
              <span v-for="(b, i) in bars" :key="i" class="w-[2px] rounded-[1px]" :style="{ height: `${Math.max(2, b * 18)}px` }" />
            </span>
            <button type="button" class="chc-stop size-7" aria-label="Discard recording" aria-keyshortcuts="Escape" @click="stopRecording(false)">
              <UIcon name="i-hugeicons-multiplication-sign" class="size-4" />
            </button>
            <button type="button" class="chc-send chc-ready ml-1.5" aria-label="Use transcript" @click="stopRecording(true)">
              <UIcon name="i-hugeicons-tick-02" class="chc-tick size-4" />
            </button>
          </template>
        </div>
      </div>

      <div v-if="$slots.foot" class="flex min-h-9 items-center px-1.5 py-[5px]">
        <slot name="foot" />
      </div>
      <div v-else-if="tray" class="flex items-center gap-2 px-1.5 py-[5px]">
        <button
          v-if="folders.length"
          :ref="setButton('folder')"
          type="button"
          class="chc-btn h-[26px]! min-w-0 gap-[7px] pr-2 pl-[7px] text-xs"
          :class="menu === 'folder' && 'chc-open'"
          :title="folder ?? undefined"
          aria-haspopup="listbox"
          :aria-expanded="menu === 'folder'"
          @click="openMenu('folder')"
          @keydown="onButtonKey($event, 'folder')"
        >
          <svg viewBox="0 0 16 16" class="size-4 shrink-0" aria-hidden="true">
            <path d="M3.1 4.1c0-.9.6-1.6 1.5-1.6h2.1c.5 0 .9.2 1.2.6l.6.8h3.3c.9 0 1.5.7 1.5 1.6v2H3.1Z" fill="#00a1ff" stroke="#00a1ff" stroke-linejoin="round" />
            <path d="M1.3 9.4c0-1.2.9-2.1 2.1-2.1h9.2c1.2 0 2.1.9 2.1 2.1v2.5c0 1.2-.9 2.1-2.1 2.1H3.4c-1.2 0-2.1-.9-2.1-2.1Z" fill="#3cc7ff" />
          </svg>
          <span class="truncate" :class="folder && 'text-highlighted'">{{ folder ?? 'Work in a folder' }}</span>
        </button>
        <span class="flex-1" />
        <span v-if="appsLoading" class="chc-head inline-flex h-[26px] shrink-0 items-center gap-2.5 pr-2 pl-[7px] text-xs whitespace-nowrap" role="status" aria-busy="true" aria-label="Loading apps">
          Connect apps
          <span class="flex items-center gap-1.5" aria-hidden="true">
            <Skeleton v-for="a in shownApps" :key="a.id" :width="13" :height="13" radius="50%" />
          </span>
        </span>
        <button
          v-else
          :ref="setButton('apps')"
          type="button"
          class="chc-btn h-[26px]! shrink-0 gap-2.5 pr-2 pl-[7px] text-xs"
          :class="menu === 'apps' && 'chc-open'"
          aria-haspopup="menu"
          :aria-expanded="menu === 'apps'"
          @click="openMenu('apps')"
          @keydown="onButtonKey($event, 'apps')"
        >
          Connect apps
          <span class="flex items-center gap-1.5" aria-hidden="true">
            <template v-for="a in shownApps" :key="a.id">
              <UIcon v-if="typeof a.logo === 'string'" :name="a.logo" class="size-[13px]" :style="{ color: a.color }" />
              <component :is="a.logo" v-else class="size-[13px]" />
            </template>
          </span>
        </button>
      </div>
    </div>

    <Transition name="chc-pop">
      <div
        v-if="menu"
        ref="panel"
        class="chc-menu absolute z-20 p-1"
        :class="menu === 'plus' ? 'chc-sheet rounded-2xl' : 'rounded-[10px]'"
        :style="{ transformOrigin: origin, ...pos }"
      >
        <div v-if="heading" class="flex items-center justify-between gap-3 px-2 pt-1.5 text-xs" :class="menu === 'approval' ? 'chc-dim pb-1' : 'chc-head pb-0.5'">
          <span class="truncate">{{ heading }}</span>
          <button v-if="menu === 'approval' && onLearnMore" type="button" class="chc-head shrink-0 rounded-sm hover:text-[var(--ui-chc-strong)] focus-visible:outline-2 focus-visible:outline-primary" @click="onLearnMore(); closeMenu(true)">
            Learn more
          </button>
        </div>
        <div
          ref="list"
          class="relative overflow-y-auto outline-none"
          :style="{ maxHeight: listMax ? `${listMax}px` : undefined }"
          :role="listRole"
          tabindex="-1"
          :aria-label="heading || 'Models'"
          :aria-activedescendant="rowId(active)"
          @keydown="onListKey"
          @pointerleave="fill = null"
        >
          <span v-if="fill" class="chc-fill pointer-events-none absolute inset-x-0 top-0 rounded-md" :style="{ transform: `translateY(${fill.y}px)`, height: `${fill.h}px` }" aria-hidden="true" />
          <template v-for="(r, i) in rows" :key="r.id">
            <div v-if="r.group && !r.bare" class="mx-2 my-1 border-t border-default" :class="r.group !== 'more' && 'mb-0'" role="separator" />
            <div v-if="r.group && r.group !== 'more'" class="chc-head px-2 pt-1.5 pb-0.5 text-xs" :class="r.bare && 'mt-1'" aria-hidden="true">
              {{ r.group }}
            </div>
            <div
              :id="rowId(i)"
              :role="r.role"
              :aria-selected="r.role === 'option' ? !!r.checked : undefined"
              :aria-checked="r.role === 'menuitemcheckbox' ? !!r.checked : undefined"
              class="relative flex cursor-pointer gap-2.5 rounded-md px-2"
              :class="r.desc ? 'items-start py-1.5' : 'h-8 items-center'"
              @pointermove="(active !== i || !fill) && ((active = i), moveFill())"
              @click="pick(i)"
            >
              <span class="grid size-4 shrink-0 place-items-center" :class="[r.desc && 'mt-0.5', r.danger ? 'chc-red' : 'chc-icon']" :style="{ color: r.color }">
                <UIcon v-if="typeof r.icon === 'string'" :name="r.icon" class="size-4" />
                <component :is="r.icon" v-else-if="r.icon" class="size-4" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="flex min-w-0 items-baseline gap-2">
                  <span class="truncate" :class="r.danger ? 'chc-red' : r.checked && r.role === 'option' ? 'chc-fg' : 'chc-strong'">{{ r.label }}</span>
                  <span v-if="r.hint" class="chc-dim truncate">{{ r.hint }}</span>
                </span>
                <span v-if="r.desc" class="chc-dim block text-xs">{{ r.desc }}</span>
              </span>
              <UIcon v-if="r.checked" name="i-hugeicons-tick-02" class="chc-tick chc-strong size-4 shrink-0" :class="r.desc && 'mt-0.5'" />
            </div>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style>
.chc {
  --ui-chc-fg: 0 0 0;
  --ui-chc-card: #fff;
  --ui-chc-tray: #f5f5f5;
  --ui-chc-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06);
  --ui-chc-drop: 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-chc-icon: rgb(0 0 0 / 0.447);
  --ui-chc-label: rgb(0 0 0 / 0.45);
  --ui-chc-strong: rgb(0 0 0 / 0.88);
  --ui-chc-hover: rgb(0 0 0 / 0.03);
  --ui-chc-tray-hover: rgb(0 0 0 / 0.04);
  --ui-chc-red: #c4320a;
  --ui-chc-trace: #0060e2;
  --ui-chc-caret: rgb(0 96 226 / 0.765);
  --icon-stroke: 1.6;
  color: rgb(0 0 0 / 0.61);
}
.dark .chc {
  --ui-chc-fg: 255 255 255;
  --ui-chc-card: #1c1c1e;
  --ui-chc-tray: #161618;
  --ui-chc-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1);
  --ui-chc-drop: 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-chc-icon: rgb(255 255 255 / 0.5);
  --ui-chc-label: rgb(255 255 255 / 0.46);
  --ui-chc-strong: rgb(255 255 255 / 0.9);
  --ui-chc-hover: rgb(255 255 255 / 0.04);
  --ui-chc-tray-hover: rgb(255 255 255 / 0.05);
  --ui-chc-red: #ff8a7a;
  --ui-chc-trace: #4fb0fe;
  --ui-chc-caret: #4fb0fe;
  color: rgb(255 255 255 / 0.62);
}
.chc-shell { background: var(--ui-chc-card); box-shadow: var(--ui-chc-ring), var(--ui-chc-drop); }
.chc-shell.chc-tray { background: var(--ui-chc-tray); }
.chc-card { background: var(--ui-chc-card); box-shadow: 0 1px 2px rgb(0 0 0 / 0.04); cursor: text; }
/* Without a tray the shell's hairline is the only edge */
.chc-tray > .chc-card { box-shadow: var(--ui-chc-ring), 0 1px 2px rgb(0 0 0 / 0.04); }
.dark .chc-tray > .chc-card { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.04); }
.chc-field { field-sizing: content; color: rgb(var(--ui-chc-fg)); caret-color: var(--ui-chc-caret); }
.chc-field::placeholder, .chc-heard, .chc-dim { color: rgb(var(--ui-chc-fg) / 0.36); }
.chc-icon { color: var(--ui-chc-icon); }
.chc-head { color: var(--ui-chc-label); }
.chc-strong { color: var(--ui-chc-strong); }
.chc-fg { color: rgb(var(--ui-chc-fg)); }
.chc-btn {
  display: inline-flex;
  align-items: center;
  height: 28px;
  border-radius: 8px;
  color: var(--ui-chc-icon);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 160ms, color 160ms;
}
.chc-btn.chc-label, .chc-tray > div:last-child .chc-btn { color: var(--ui-chc-label); }
.chc-btn.chc-model { color: var(--ui-chc-strong); }
.chc-btn:hover:not(:disabled), .chc-btn.chc-open { background-color: var(--ui-chc-hover); color: var(--ui-chc-strong); }
.chc-btn:hover:not(:disabled) .chc-icon, .chc-btn.chc-open .chc-icon { color: var(--ui-chc-strong); }
.chc-tray > div:last-child .chc-btn:hover:not(:disabled), .chc-tray > div:last-child .chc-btn.chc-open { background-color: var(--ui-chc-tray-hover); color: var(--ui-chc-strong); }
.chc-btn:disabled { cursor: default; }
.chc-btn.chc-danger, .chc-red { color: var(--ui-chc-red) !important; }
.chc-send {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: rgb(var(--ui-chc-fg) / 0.06);
  color: rgb(var(--ui-chc-fg) / 0.27);
  cursor: default;
  transition: background-color 200ms, color 200ms, transform 160ms;
  --icon-stroke: 1.8;
}
.chc-tick { --icon-stroke: 2; }
.dark .chc-send { background: rgb(255 255 255 / 0.08); color: rgb(255 255 255 / 0.3); }
.chc-send.chc-ready { background: rgb(0 0 0 / 0.88); color: #fcfcfc; cursor: pointer; }
.dark .chc-send.chc-ready { background: rgb(255 255 255 / 0.92); color: #161618; }
.chc-send.chc-ready:active { transform: scale(0.94); }
.chc-stop {
  display: grid;
  place-items: center;
  border-radius: 8px;
  background: var(--ui-chc-card);
  box-shadow: var(--ui-chc-ring), var(--ui-chc-drop);
  color: var(--ui-chc-strong);
  cursor: pointer;
}
.chc-btn:focus-visible, .chc-send:focus-visible, .chc-stop:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.chc-trace > span { background: var(--ui-chc-trace); transition: height 90ms linear; }
.chc-menu { background: var(--ui-chc-card); box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05); }
.dark .chc-menu { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6); }
.chc-menu.chc-sheet { box-shadow: var(--ui-chc-ring), var(--ui-chc-drop); }
.chc-fill { background: rgb(var(--ui-chc-fg) / 0.06); }
.dark .chc-fill { background: rgb(255 255 255 / 0.08); }
.chc-fill { transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), height 160ms; }
.chc-pop-enter-active { transition: opacity 160ms, transform 220ms cubic-bezier(0.22, 1, 0.36, 1); }
.chc-pop-leave-active { transition: opacity 120ms, transform 120ms; }
.chc-pop-enter-from, .chc-pop-leave-to { opacity: 0; transform: scale(0.96); }
.chc-blur-enter-active, .chc-blur-leave-active { transition: opacity 140ms, filter 140ms; }
.chc-blur-enter-from, .chc-blur-leave-to { opacity: 0; filter: blur(3px); }
@media (prefers-reduced-motion: reduce) {
  .chc *, .chc-pop-enter-active, .chc-pop-leave-active, .chc-blur-enter-active, .chc-blur-leave-active { transition: none !important; }
}
</style>
