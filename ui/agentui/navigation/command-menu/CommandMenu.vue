<script lang="ts">
import type { Component } from 'vue'

export interface CommandItem {
  id: string
  label: string
  /** Quiet text after the label – the tool, a channel */
  hint?: string
  /** A brand mark in a small tile: an Iconify name or a component */
  logo?: string | Component
  /** Color of an Iconify logo; "spark" gives the assistant's blue gradient */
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
      { id: 'ask', label: 'Ask assistant', hint: 'Summaries, drafts, answers', logo: 'i-lucide-sparkle', logoColor: 'spark', keywords: ['ai', 'chat'] },
      { id: 'task', label: 'Create a task', hint: 'ClickUp', logo: 'i-logos-clickup-icon', keywords: ['todo', 'issue'] },
      { id: 'crm', label: 'Add contact to CRM', hint: 'HubSpot', logo: 'i-simple-icons-hubspot', logoColor: '#ff7a59', keywords: ['contact', 'lead'] },
      { id: 'meeting', label: 'Schedule a meeting', hint: 'Google Calendar', logo: 'i-simple-icons-googlecalendar', logoColor: '#4285f4', keywords: ['event', 'calendar', 'invite'] },
    ],
  },
  {
    id: 'share',
    label: 'Share',
    commands: [
      { id: 'slack', label: 'Post an update', hint: '#team-updates', logo: 'i-logos-slack-icon', keywords: ['message'] },
      { id: 'notion', label: 'Save as page', hint: 'Notion · Meeting notes', logo: 'i-simple-icons-notion', logoColor: 'currentColor', keywords: ['notion', 'doc'] },
    ],
  },
  {
    id: 'general',
    label: 'General',
    commands: [
      { id: 'new-doc', label: 'New document', icon: 'i-lucide-file-text', keys: ['N'] },
      { id: 'invite', label: 'Invite teammates', icon: 'i-lucide-user-round-plus', keys: ['I'] },
      { id: 'upload', label: 'Upload files', icon: 'i-lucide-arrow-up-from-line', keys: ['U'] },
      { id: 'theme', label: 'Switch to dark mode', icon: 'i-lucide-moon', keys: ['⇧', 'D'], keywords: ['theme', 'light'] },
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
  const raw = query.value.trim()
  const q = raw.toLowerCase()
  let index = 0
  const out: { id: string, label: string, rows: Row[] }[] = []
  // Any query offers the assistant first
  if (q) {
    out.push({
      id: 'assistant',
      label: 'Assistant',
      rows: [{ command: { id: 'ask', label: `Ask assistant about “${raw}”`, logo: 'i-lucide-sparkle', logoColor: 'spark' }, group: 'assistant', index: index++, ask: true }],
    })
  }
  for (const g of props.groups) {
    const rows: Row[] = []
    for (const c of g.commands) {
      const hay = [c.label, c.hint, ...(c.keywords ?? [])].filter(Boolean).join(' ').toLowerCase()
      if (q && !hay.includes(q)) continue
      const n = rows.length + 1
      rows.push({ command: c, group: g.id, index: index++, shortcut: g.id === 'suggestions' && n <= 5 ? n : undefined })
    }
    if (rows.length) out.push({ id: g.id, label: g.label, rows })
  }
  return out
})

/** Splits text around the first match of the query */
function parts(text: string) {
  const q = query.value.trim()
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1
  return i < 0 ? [text, '', ''] : [text.slice(0, i), text.slice(i, i + q.length), text.slice(i + q.length)]
}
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
  const top = el.offsetTop - (firstInGroup ? 30 : 0) - 8
  if (top < box.scrollTop) box.scrollTop = top
  else if (el.offsetTop + el.offsetHeight + 8 > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + 8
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
  pressTimer = setTimeout(() => (pressed.value = null), 600)
  const label = r.ask ? `Asked the assistant about “${query.value.trim()}”` : r.command.label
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
  <div class="cmk @container w-full max-w-150 overflow-hidden" :style="{ '--cmk-spark': `url(#${uid}-spark)` }">
    <svg width="0" height="0" class="absolute" aria-hidden="true">
      <linearGradient :id="`${uid}-spark`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#7066ff" /><stop offset="1" stop-color="#3a90ff" />
      </linearGradient>
    </svg>
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <label class="cmk-head">
      <UIcon name="i-lucide-search" mode="svg" class="cmk-glyph cmk-search size-4 shrink-0" />
      <input
        ref="input"
        v-model="query"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        class="cmk-input"
        :placeholder="placeholder"
        aria-expanded="true"
        :aria-controls="`${uid}-list`"
        :aria-activedescendant="rows[active] ? optionId(active) : undefined"
        aria-autocomplete="list"
        :aria-label="placeholder"
        @keydown="onKey"
      >
      <kbd class="cmk-kbd w-5.5" aria-hidden="true"><UIcon name="i-lucide-corner-down-left" mode="svg" class="cmk-glyph cmk-enter size-3 shrink-0" /></kbd>
    </label>

    <div
      :id="`${uid}-list`"
      ref="list"
      role="listbox"
      :aria-label="placeholder"
      class="cmk-list"
      @mouseleave="hlOn = false"
    >
      <div
        v-if="hl && rows.length"
        class="cmk-hl"
        :style="{ transform: `translateY(${hl.top}px)`, height: `${hl.height}px`, opacity: hlOn ? 1 : 0 }"
        aria-hidden="true"
      />
      <div v-for="s in sections" :key="s.id" role="group" :aria-labelledby="`${uid}-g-${s.id}`" :class="s.id === 'assistant' && 'pt-1'">
        <div v-if="s.id === 'assistant'" :id="`${uid}-g-${s.id}`" class="sr-only">{{ s.label }}</div>
        <div v-else :id="`${uid}-g-${s.id}`" class="cmk-group">
          {{ s.label }}
        </div>
        <div
          v-for="r in s.rows"
          :id="optionId(r.index)"
          :key="r.command.id + r.index"
          role="option"
          :aria-selected="r.index === active"
          class="cmk-row"
          :class="pressed === r.index && 'cmk-press'"
          @mousemove="hlOn = true; active !== r.index && (active = r.index)"
          @mousedown.prevent
          @click="input?.focus({ preventScroll: true }); run(r)"
        >
          <span v-if="r.command.logo || $slots.logo" class="cmk-tile" aria-hidden="true">
            <slot name="logo" :command="r.command">
              <UIcon
                v-if="typeof r.command.logo === 'string'"
                :name="r.command.logo"
                mode="svg"
                class="size-3"
                :class="r.command.logoColor === 'spark' && 'cmk-spark'"
                :style="r.command.logoColor && r.command.logoColor !== 'spark' ? { color: r.command.logoColor } : undefined"
              />
              <component :is="r.command.logo" v-else-if="r.command.logo" />
            </slot>
          </span>
          <span v-else-if="r.command.icon" class="grid size-5 shrink-0 place-items-center" aria-hidden="true">
            <UIcon :name="r.command.icon" mode="svg" class="cmk-glyph cmk-icon size-4" />
          </span>
          <span class="flex min-w-0 flex-1 items-center gap-2">
            <span class="min-w-0 truncate"><template v-for="(t, i) in parts(r.command.label)" :key="i"><mark v-if="i === 1 && t" class="cmk-mark">{{ t }}</mark><template v-else>{{ t }}</template></template></span>
            <span v-if="r.command.hint" class="cmk-quiet min-w-0 truncate @max-[480px]:hidden"><template v-for="(t, i) in parts(r.command.hint)" :key="i"><mark v-if="i === 1 && t" class="cmk-mark">{{ t }}</mark><template v-else>{{ t }}</template></template></span>
          </span>
          <span v-if="r.shortcut || r.command.keys?.length" class="flex shrink-0 gap-0.5 @max-[480px]:hidden" aria-hidden="true">
            <template v-if="r.shortcut">
              <kbd class="cmk-kbd">{{ modKey }}</kbd><kbd class="cmk-kbd">{{ r.shortcut }}</kbd>
            </template>
            <template v-else>
              <kbd v-for="k in r.command.keys" :key="k" class="cmk-kbd">{{ k }}</kbd>
            </template>
          </span>
        </div>
      </div>
    </div>

    <footer class="cmk-foot">
      <Transition name="cmk-swap">
        <span v-if="ran" :key="ran.key" class="flex min-w-0 items-center gap-1.5 text-(--cmk-text)">
          <UIcon name="i-lucide-check" class="size-4 shrink-0 text-success" />
          <span class="truncate">{{ ran.label }}</span>
        </span>
        <span v-else class="flex items-center gap-1.5 @max-[480px]:hidden">
          <kbd class="cmk-kbd">Tab</kbd>to jump between sections
        </span>
      </Transition>
      <span class="flex shrink-0 items-center gap-1.5" aria-hidden="true">
        <span class="flex gap-0.5"><kbd class="cmk-kbd">{{ modKey }}</kbd><kbd class="cmk-kbd">K</kbd></span>to open
      </span>
    </footer>
  </div>
</template>

<style>
.cmk {
  --cmk-bg: #fff;
  --cmk-text: rgb(0 0 0 / 0.88);
  --cmk-quiet: rgb(0 0 0 / 0.45);
  --cmk-icon: rgb(0 0 0 / 0.447);
  --cmk-kbd-on: rgb(0 0 0 / 0.61);
  --cmk-line: rgb(0 0 0 / 0.06);
  --cmk-ring: rgb(0 0 0 / 0.1);
  --cmk-hl: rgb(0 0 0 / 0.06);
  --cmk-tile: #fff;
  --cmk-ph: rgb(0 0 0 / 0.27);
  --cmk-caret: rgb(0 96 226 / 0.765);
  --cmk-mark: rgb(0 96 226 / 0.12);
  --cmk-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  border-radius: 12px;
  background: var(--cmk-bg);
  box-shadow: var(--cmk-shadow);
  color: var(--cmk-text);
  font-size: 13px;
  line-height: 20px;
}
.dark .cmk {
  --cmk-bg: #1c1c1e;
  --cmk-text: rgb(255 255 255 / 0.9);
  --cmk-quiet: rgb(255 255 255 / 0.46);
  --cmk-icon: rgb(255 255 255 / 0.5);
  --cmk-kbd-on: rgb(255 255 255 / 0.62);
  --cmk-line: rgb(255 255 255 / 0.08);
  --cmk-ring: rgb(255 255 255 / 0.12);
  --cmk-hl: rgb(255 255 255 / 0.08);
  --cmk-tile: #2a2a2d;
  --cmk-ph: rgb(255 255 255 / 0.3);
  --cmk-caret: rgb(79 176 254);
  --cmk-mark: rgb(77 141 255 / 0.24);
  --cmk-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.cmk-head { display: flex; align-items: center; gap: 12px; height: 48px; padding: 0 12px 0 14px; border-bottom: 1px solid var(--cmk-line); }
.cmk-input { min-width: 0; flex: 1; height: 20px; background: transparent; color: var(--cmk-text); caret-color: var(--cmk-caret); font: inherit; outline: none; }
.cmk-input::placeholder { color: var(--cmk-ph); }
.cmk-glyph { color: var(--cmk-icon); }
.cmk-glyph * { stroke-width: 1.1; vector-effect: non-scaling-stroke; }
/* Lucide draws a little larger than the original's glyphs */
.cmk-search { scale: 0.917; }
.cmk-icon { scale: 0.875; }
.cmk-enter { scale: 0.8; }
.cmk-kbd .cmk-glyph { color: inherit; }
.cmk-list { position: relative; max-height: 360px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 0 4px 4px; }
.cmk-hl { position: absolute; top: 0; left: 4px; right: 4px; pointer-events: none; border-radius: 6px; background: var(--cmk-hl); transition: transform 90ms ease-out, height 90ms ease-out, opacity 140ms ease; }
.cmk-group { padding: 10px 8px 4px; font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--cmk-quiet); }
.cmk-row { position: relative; display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 8px; border-radius: 6px; cursor: pointer; }
.cmk-quiet { color: var(--cmk-quiet); }
.cmk-mark { border-radius: 3px; background: var(--cmk-mark); color: inherit; }
.cmk-tile { display: grid; flex: none; place-items: center; width: 20px; height: 20px; border-radius: 5px; background: var(--cmk-tile); color: #000; box-shadow: 0 0 0 0.5px var(--cmk-ring), 0 1px 1px -1px rgb(0 0 0 / 0.1); }
.dark .cmk-tile { color: #fff; }
.cmk-spark * { fill: var(--cmk-spark); stroke: none; }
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
  color: var(--cmk-quiet);
  box-shadow: inset 0 0 0 0.5px var(--cmk-ring);
}
.cmk-row[aria-selected="true"] .cmk-kbd { color: var(--cmk-kbd-on); }
.cmk-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 40px; padding: 0 12px; border-top: 1px solid var(--cmk-line); font-size: 12px; line-height: 16px; color: var(--cmk-quiet); }
.cmk-press { animation: cmk-press 600ms both; }
@keyframes cmk-press {
  0% { transform: scale(1); animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
  30% { transform: scale(0.985); animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
  100% { transform: scale(1); }
}
/* The old footer text goes at once; the new one rises in */
.cmk-swap-leave-active { display: none; }
.cmk-swap-enter-active { transition: opacity 260ms cubic-bezier(0.23, 1, 0.32, 1), transform 260ms cubic-bezier(0.23, 1, 0.32, 1); }
.cmk-swap-enter-from { opacity: 0; transform: translateY(3px); }
@media (pointer: coarse) { .cmk-input { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) {
  .cmk *, .cmk-swap-enter-active { animation: none !important; transition: none !important; }
}
</style>
