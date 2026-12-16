<script lang="ts">
import type { Component } from 'vue'

export interface CommandItem {
  id: string
  label: string
  /** Quiet text after the label – the tool, a channel */
  hint?: string
  /** A brand mark in a small tile: an Iconify name or a component */
  logo?: string | Component
  /** Color of an Iconify logo */
  logoColor?: string
  /** A plain Iconify icon, for everyday commands */
  icon?: string
  /** Keys to show on the right, e.g. ["G", "H"] */
  keys?: string[]
  /** Extra words the search matches */
  keywords?: string[]
}

export interface CommandGroup {
  id: string
  label: string
  commands: CommandItem[]
}

export const defaultCommandGroups: CommandGroup[] = [
  {
    id: 'suggestions',
    label: 'Suggestions',
    commands: [
      { id: 'email', label: 'Write an email', hint: 'Gmail', logo: 'i-logos-google-gmail', keywords: ['mail', 'gmail'] },
      { id: 'ask', label: 'Ask assistant', hint: 'Summaries, drafts, answers', logo: 'i-lucide-sparkle', logoColor: '#4b7bf5', keywords: ['ai', 'chat'] },
      { id: 'task', label: 'Create a task', hint: 'ClickUp', logo: 'i-logos-clickup-icon', keywords: ['todo'] },
      { id: 'crm', label: 'Add contact to CRM', hint: 'HubSpot', logo: 'i-simple-icons-hubspot', logoColor: '#ff7a59', keywords: ['contact', 'lead'] },
      { id: 'meeting', label: 'Schedule a meeting', hint: 'Google Calendar', logo: 'i-logos-google-calendar', keywords: ['event', 'calendar'] },
    ],
  },
  {
    id: 'share',
    label: 'Share',
    commands: [
      { id: 'slack', label: 'Post an update', hint: '#team-updates', logo: 'i-logos-slack-icon', keywords: ['slack', 'message'] },
      { id: 'notion', label: 'Save as page', hint: 'Notion · Meeting notes', logo: 'i-simple-icons-notion', logoColor: 'currentColor', keywords: ['notion', 'doc'] },
    ],
  },
  {
    id: 'general',
    label: 'General',
    commands: [
      { id: 'new-doc', label: 'New document', icon: 'i-lucide-file-text', keys: ['N'] },
      { id: 'invite', label: 'Invite teammates', icon: 'i-lucide-user-plus', keys: ['I'] },
      { id: 'upload', label: 'Upload files', icon: 'i-lucide-upload', keys: ['U'] },
      { id: 'theme', label: 'Switch to dark mode', icon: 'i-lucide-moon', keys: ['⇧', 'D'], keywords: ['theme'] },
    ],
  },
  {
    id: 'goto',
    label: 'Go to',
    commands: [
      { id: 'home', label: 'Home', icon: 'i-lucide-house', keys: ['G', 'H'] },
      { id: 'inbox', label: 'Inbox', icon: 'i-lucide-inbox', keys: ['G', 'I'] },
      { id: 'reports', label: 'Reports', icon: 'i-lucide-chart-no-axes-column', keys: ['G', 'R'] },
      { id: 'settings', label: 'Settings', icon: 'i-lucide-settings', keys: ['G', 'S'] },
      { id: 'help', label: 'Help & feedback', icon: 'i-lucide-circle-help', keys: ['?'] },
    ],
  },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface CommandMenuProps {
  /** The group with id "suggestions" gets ⌘1–⌘5 */
  groups?: CommandGroup[]
  placeholder?: string
  /** Focus the field when the menu appears */
  autoFocus?: boolean
}

const props = withDefaults(defineProps<CommandMenuProps>(), {
  groups: () => defaultCommandGroups,
  placeholder: 'Type a command or search…',
})
const emit = defineEmits<{
  /** The assistant fallback sends "ask" and the typed text */
  run: [id: string, query?: string]
  /** Esc in an empty field – close your dialog here */
  close: []
}>()
defineSlots<{ logo?: (p: { command: CommandItem }) => unknown }>()

const uid = useId()
const query = ref('')
const input = ref<HTMLInputElement>()
const list = ref<HTMLElement>()

interface Row { command: CommandItem, group: string, index: number, shortcut?: number, ask?: boolean }

const sections = computed(() => {
  const q = query.value.trim().toLowerCase()
  let index = 0
  const out: { id: string, label: string, rows: Row[] }[] = []
  for (const g of props.groups) {
    const rows: Row[] = []
    g.commands.forEach((c, k) => {
      const hay = [c.label, c.hint, g.label, ...(c.keywords ?? [])].filter(Boolean).join(' ').toLowerCase()
      if (q && !hay.includes(q)) return
      rows.push({ command: c, group: g.id, index: index++, shortcut: g.id === 'suggestions' && k < 5 ? k + 1 : undefined })
    })
    if (rows.length) out.push({ id: g.id, label: g.label, rows })
  }
  if (q && !index) {
    out.push({
      id: 'assistant',
      label: 'Assistant',
      rows: [{ command: { id: 'ask', label: `Ask assistant “${query.value.trim()}”`, logo: 'i-lucide-sparkle', logoColor: '#4b7bf5' }, group: 'assistant', index: index++, ask: true }],
    })
  }
  return out
})
const rows = computed(() => sections.value.flatMap(s => s.rows))
const active = ref(0)
watch(query, () => (active.value = 0))
const optionId = (i: number) => `${uid}-cmd-${i}`

// Highlight that follows the active row, fading out when the pointer leaves
const hl = ref<{ top: number, height: number } | null>(null)
const hlOn = ref(true)
function measure() {
  const el = list.value?.querySelector<HTMLElement>(`#${CSS.escape(optionId(active.value))}`)
  hl.value = el ? { top: el.offsetTop, height: el.offsetHeight } : null
}
watch([active, rows], () => nextTick(measure), { flush: 'post' })
function scrollActive() {
  const box = list.value
  const el = box?.querySelector<HTMLElement>(`#${CSS.escape(optionId(active.value))}`)
  if (!box || !el) return
  const firstInGroup = rows.value[active.value - 1]?.group !== rows.value[active.value]?.group
  const top = el.offsetTop - (firstInGroup ? 34 : 4)
  if (top < box.scrollTop) box.scrollTop = top
  else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + 4
}
function go(i: number) {
  const n = rows.value.length
  if (!n) return
  hlOn.value = true
  active.value = (i + n) % n
  nextTick(scrollActive)
}

// What ran, shown in the footer and announced
const ran = ref<{ label: string, key: number } | null>(null)
const pressed = ref<number | null>(null)
const announce = ref('')
let pressTimer: ReturnType<typeof setTimeout> | undefined
function run(r: Row) {
  pressed.value = r.index
  clearTimeout(pressTimer)
  pressTimer = setTimeout(() => (pressed.value = null), 160)
  const label = r.ask ? `Ask assistant: ${query.value.trim()}` : r.command.label
  ran.value = { label, key: Date.now() }
  announce.value = `Ran ${label}`
  emit('run', r.command.id, r.ask ? query.value.trim() : undefined)
}

function jumpSection(dir: 1 | -1) {
  const cur = rows.value[active.value]
  const si = sections.value.findIndex(s => s.id === cur?.group)
  const next = sections.value[(si + dir + sections.value.length) % sections.value.length]
  if (next?.rows[0]) go(next.rows[0].index)
}

function onKey(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey
  if (mod && /^[1-5]$/.test(e.key)) {
    const r = rows.value.find(x => x.shortcut === Number(e.key))
    if (r) {
      e.preventDefault()
      go(r.index)
      run(r)
    }
    return
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    go(active.value + (e.key === 'ArrowDown' ? 1 : -1))
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    const r = rows.value[active.value]
    if (r) run(r)
  }
  else if (e.key === 'Tab') {
    e.preventDefault()
    jumpSection(e.shiftKey ? -1 : 1)
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    if (query.value) query.value = ''
    else emit('close')
  }
}

// ⌘K focuses the field from anywhere
const modKey = ref('⌘')
function onGlobalKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    input.value?.focus()
    input.value?.select()
  }
}
onMounted(() => {
  if (!/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) modKey.value = 'Ctrl'
  window.addEventListener('keydown', onGlobalKey)
  if (props.autoFocus) input.value?.focus({ preventScroll: true })
  measure()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKey)
  clearTimeout(pressTimer)
})
</script>

<template>
  <div class="cmk @container w-full max-w-150 overflow-hidden rounded-2xl bg-default text-[13px]/5 shadow-lg ring ring-default">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div class="flex h-12 items-center gap-3 border-b border-default px-4">
      <UIcon name="i-lucide-search" class="size-4 shrink-0 text-muted" />
      <input
        ref="input"
        v-model="query"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        class="cmk-input h-full min-w-0 flex-1 bg-transparent text-[13px]/5 text-highlighted outline-none placeholder:text-dimmed"
        :placeholder="placeholder"
        aria-expanded="true"
        :aria-controls="`${uid}-list`"
        :aria-activedescendant="rows[active] ? optionId(active) : undefined"
        aria-autocomplete="list"
        :aria-label="placeholder"
        @keydown="onKey"
      >
      <kbd class="cmk-kbd" aria-hidden="true"><UIcon name="i-lucide-corner-down-left" class="size-2.5" /></kbd>
    </div>

    <div
      :id="`${uid}-list`"
      ref="list"
      role="listbox"
      :aria-label="placeholder"
      class="relative max-h-90 overflow-y-auto overscroll-contain px-1 pb-1"
      @mouseleave="hlOn = false"
    >
      <div
        v-if="hl && rows.length"
        class="cmk-hl pointer-events-none absolute inset-x-1 top-0 rounded-lg bg-elevated"
        :style="{ transform: `translateY(${hl.top}px)`, height: `${hl.height}px`, opacity: hlOn ? 1 : 0 }"
        aria-hidden="true"
      />
      <div v-for="s in sections" :key="s.id" role="group" :aria-labelledby="`${uid}-g-${s.id}`">
        <div :id="`${uid}-g-${s.id}`" class="relative px-3 pt-3 pb-1.5 text-[10px]/4 font-medium tracking-[0.05em] text-muted uppercase">
          {{ s.label }}
        </div>
        <div
          v-for="r in s.rows"
          :id="optionId(r.index)"
          :key="r.command.id + r.index"
          role="option"
          :aria-selected="r.index === active"
          class="cmk-row relative flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-3"
          :class="pressed === r.index && 'cmk-press'"
          @mousemove="hlOn = true; active !== r.index && (active = r.index)"
          @mousedown.prevent
          @click="run(r)"
        >
          <span v-if="r.command.logo || $slots.logo" class="grid size-5 shrink-0 place-items-center rounded-[5px] bg-default ring ring-default" aria-hidden="true">
            <slot name="logo" :command="r.command">
              <UIcon v-if="typeof r.command.logo === 'string'" :name="r.command.logo" class="size-3.5" :style="{ color: r.command.logoColor }" />
              <component :is="r.command.logo" v-else-if="r.command.logo" />
            </slot>
          </span>
          <UIcon v-else-if="r.command.icon" :name="r.command.icon" class="size-4 shrink-0 text-muted" />
          <span class="min-w-0 shrink truncate text-highlighted">{{ r.command.label }}</span>
          <span v-if="r.command.hint" class="min-w-0 flex-1 truncate text-dimmed @max-[480px]:hidden">{{ r.command.hint }}</span>
          <span v-else class="flex-1" />
          <span v-if="r.shortcut || r.command.keys?.length" class="flex shrink-0 gap-1 @max-[480px]:hidden" aria-hidden="true">
            <template v-if="r.shortcut">
              <kbd class="cmk-kbd">{{ modKey }}</kbd><kbd class="cmk-kbd">{{ r.shortcut }}</kbd>
            </template>
            <template v-else>
              <kbd v-for="k in r.command.keys" :key="k" class="cmk-kbd">
                <UIcon v-if="k === '⇧'" name="i-lucide-arrow-big-up" class="size-3" />
                <template v-else>{{ k }}</template>
              </kbd>
            </template>
          </span>
        </div>
      </div>
    </div>

    <div class="flex h-10 items-center justify-between gap-3 border-t border-default px-4 text-xs text-muted">
      <Transition name="cmk-swap" mode="out-in">
        <span v-if="ran" :key="ran.key" class="flex min-w-0 items-center gap-2 text-highlighted">
          <UIcon name="i-lucide-check" class="cmk-check size-4 shrink-0 text-success" />
          <span class="truncate">{{ ran.label }}</span>
        </span>
        <span v-else class="flex items-center gap-2 @max-[480px]:hidden">
          <kbd class="cmk-kbd px-1.5">Tab</kbd>to jump between sections
        </span>
      </Transition>
      <span class="flex shrink-0 items-center gap-1" aria-hidden="true">
        <kbd class="cmk-kbd">{{ modKey }}</kbd><kbd class="cmk-kbd">K</kbd><span class="ml-1">to open</span>
      </span>
    </div>
  </div>
</template>

<style>
.cmk-kbd {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 5px;
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  color: var(--ui-text-muted);
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}
.cmk-hl { transition: transform 130ms cubic-bezier(0.22, 1, 0.36, 1), height 130ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease; }
.cmk-row { transition: transform 140ms ease; }
.cmk-press { transform: scale(0.985); }
.cmk-check { animation: cmk-check 320ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.cmk-swap-enter-active, .cmk-swap-leave-active { transition: opacity 150ms ease, transform 150ms ease; }
.cmk-swap-enter-from { opacity: 0; transform: translateY(3px); }
.cmk-swap-leave-to { opacity: 0; transform: translateY(-3px); }
@keyframes cmk-check { from { transform: scale(0.4); opacity: 0; } }
@media (pointer: coarse) { .cmk-input { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) {
  .cmk *, .cmk-swap-enter-active, .cmk-swap-leave-active { animation: none !important; transition: none !important; }
}
</style>
