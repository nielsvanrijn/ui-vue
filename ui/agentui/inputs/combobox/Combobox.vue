<script lang="ts">
export interface ComboboxOption {
  value: string
  label: string
  /** Quiet text after the label, e.g. a role */
  hint?: string
  /** An image URL, or true for initials */
  avatar?: string | boolean
  /** Color of a dot before the label, any CSS color */
  color?: string
  /** Iconify name before the label */
  icon?: string
  /** Options with the same group are listed under one title */
  group?: string
  /** Extra words the search matches */
  keywords?: string[]
}

type Row =
  | { kind: 'group', key: string, label: string }
  | { kind: 'option', key: string, option: ComboboxOption, index: number }
  | { kind: 'create', key: string, text: string, index: number }

export function comboboxInitials(label: string) {
  const parts = label.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1]![0] : '')).toUpperCase()
}

/** Splits a label around the first match of the query, for highlighting */
function split(label: string, q: string) {
  const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1
  if (i < 0) return [{ t: label, m: false }]
  return [{ t: label.slice(0, i), m: false }, { t: label.slice(i, i + q.length), m: true }, { t: label.slice(i + q.length), m: false }].filter(p => p.t)
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface ComboboxProps {
  options: ComboboxOption[]
  /** Pick many (chips) or one – one closes the list after picking */
  multiple?: boolean
  /** Controlled values, for v-model – also for single choice, with at most one entry */
  modelValue?: string[]
  defaultValue?: string[]
  placeholder?: string
  /** Offer a create row when no option matches the typed text exactly */
  creatable?: boolean
  /** Builds the new option – defaults to { value: text, label: text } */
  onCreate?: (text: string) => ComboboxOption | void
  /** Text of the create row */
  createLabel?: (text: string) => string
  /** Upper limit for the chips; chips that don't fit the line go into a "+N" chip */
  maxVisibleTags?: number
  /** Visible label above the field (also names the list) */
  label?: string
  /** For v-model:open */
  open?: boolean
  defaultOpen?: boolean
  emptyText?: string
}

const props = withDefaults(defineProps<ComboboxProps>(), {
  multiple: true,
  modelValue: undefined,
  defaultValue: () => [],
  placeholder: 'Search…',
  createLabel: (text: string) => `Create “${text}”`,
  open: undefined,
  emptyText: 'No results',
})
const emit = defineEmits<{
  'update:modelValue': [value: string[]]
  'change': [value: string[], options: ComboboxOption[]]
  'update:open': [open: boolean]
}>()

const id = useId()
const inputEl = ref<HTMLInputElement>()
const root = ref<HTMLElement>()
const listEl = ref<HTMLElement>()

// Options made on the fly stay pickable
const created = ref<ComboboxOption[]>([])
const all = computed(() => [...props.options, ...created.value.filter(c => !props.options.some(o => o.value === c.value))])
const byValue = computed(() => new Map(all.value.map(o => [o.value, o])))

const inner = ref<string[]>([...props.defaultValue])
const value = computed(() => props.modelValue ?? inner.value)
const selected = computed(() => value.value.map(v => byValue.value.get(v)).filter((o): o is ComboboxOption => !!o))

const openInner = ref(props.defaultOpen ?? false)
const isOpen = computed(() => props.open ?? openInner.value)
function setOpen(next: boolean) {
  if (next === isOpen.value) return
  openInner.value = next
  emit('update:open', next)
}

const query = ref('')
const q = computed(() => query.value.trim())

function matches(o: ComboboxOption) {
  if (!q.value) return true
  const hay = [o.label, o.hint, o.group, ...(o.keywords ?? [])].filter(Boolean).join(' ').toLowerCase()
  return hay.includes(q.value.toLowerCase())
}

const rows = computed<Row[]>(() => {
  const out: Row[] = []
  const groups = new Map<string, ComboboxOption[]>()
  for (const o of all.value.filter(matches)) {
    const g = o.group ?? ''
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g)!.push(o)
  }
  let index = 0
  for (const [g, list] of groups) {
    if (g) out.push({ kind: 'group', key: `g-${g}`, label: g })
    for (const option of list) out.push({ kind: 'option', key: `o-${option.value}`, option, index: index++ })
  }
  if (props.creatable && q.value && !all.value.some(o => o.label.toLowerCase() === q.value.toLowerCase()))
    out.push({ kind: 'create', key: 'create', text: q.value, index: index++ })
  return out
})
const pickable = computed(() => rows.value.filter((r): r is Exclude<Row, { kind: 'group' }> => r.kind !== 'group'))

const active = ref(0)
watch(q, () => (active.value = 0))
const activeRow = computed(() => pickable.value[active.value])
const optionId = (i: number) => `${id}-opt-${i}`

// Live region
const announce = ref('')
function say(text: string) {
  announce.value = ''
  nextTick(() => (announce.value = text))
}

function commit(next: string[]) {
  inner.value = next
  emit('update:modelValue', next)
  emit('change', next, next.map(v => byValue.value.get(v)).filter((o): o is ComboboxOption => !!o))
}

function toggle(o: ComboboxOption) {
  const has = value.value.includes(o.value)
  if (!props.multiple) {
    commit(has ? [] : [o.value])
    say(has ? `${o.label} removed` : `${o.label} selected`)
    query.value = ''
    setOpen(false)
    return
  }
  const next = has ? value.value.filter(v => v !== o.value) : [...value.value, o.value]
  commit(next)
  say(`${o.label} ${has ? 'removed' : 'added'}, ${next.length} selected`)
  query.value = ''
}

function create(text: string) {
  const o = props.onCreate?.(text) || { value: text, label: text }
  if (!byValue.value.has(o.value)) created.value = [...created.value, o]
  nextTick(() => toggle(o))
}

function pickRow(r: Exclude<Row, { kind: 'group' }>) {
  if (r.kind === 'create') create(r.text)
  else toggle(r.option)
}

function remove(v: string) {
  const o = byValue.value.get(v)
  const next = value.value.filter(x => x !== v)
  commit(next)
  if (o) say(`${o.label} removed, ${next.length} selected`)
}

// Backspace in the empty field: mark the last chip, then remove it
const marked = ref<string | null>(null)
watch(query, () => (marked.value = null))

function move(step: number) {
  const n = pickable.value.length
  if (!n) return
  pointer.value = false
  hlVisible.value = true
  active.value = (active.value + step + n) % n
  nextTick(scrollActive)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (!isOpen.value) {
      setOpen(true)
      return
    }
    move(e.key === 'ArrowDown' ? 1 : -1)
  }
  else if (e.key === 'Enter') {
    if (!isOpen.value || !activeRow.value) return
    e.preventDefault()
    pickRow(activeRow.value)
  }
  else if (e.key === 'Escape') {
    if (isOpen.value) {
      e.preventDefault()
      setOpen(false)
    }
    else query.value = ''
  }
  else if (e.key === 'Tab') setOpen(false)
  else if (e.key === 'Backspace' && !query.value && props.multiple && value.value.length) {
    const last = value.value[value.value.length - 1]!
    if (marked.value === last) {
      remove(last)
      marked.value = null
    }
    else marked.value = last
  }
}

function onInput(e: Event) {
  query.value = (e.target as HTMLInputElement).value
  setOpen(true)
}

// Highlight that follows the active row
const pointer = ref(false)
const hl = ref<{ top: number, height: number } | null>(null)
const hlVisible = ref(true)
function measure() {
  const list = listEl.value
  const el = list?.querySelector<HTMLElement>(`#${CSS.escape(optionId(active.value))}`)
  hl.value = el ? { top: el.offsetTop, height: el.offsetHeight } : null
}
function scrollActive() {
  const list = listEl.value
  const el = list?.querySelector<HTMLElement>(`#${CSS.escape(optionId(active.value))}`)
  if (!list || !el) return
  if (el.offsetTop < list.scrollTop + 28) list.scrollTop = el.offsetTop - 28
  else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight + 4
}
watch([active, rows, isOpen], () => nextTick(measure), { flush: 'post' })

function onRowEnter(i: number) {
  pointer.value = true
  hlVisible.value = true
  active.value = i
}

// The list glides to its new height while filtering
const contentEl = ref<HTMLElement>()
const panelH = ref<number>()
let ro: ResizeObserver | undefined
// The footer stays pinned to the panel's bottom edge while the height glides
function measurePanel() {
  if (contentEl.value) panelH.value = Math.min(contentEl.value.offsetHeight + 8, 300) + 32
}

// Chips that fit on the one line, then "+N"
const field = ref<HTMLElement>()
const measureEl = ref<HTMLElement>()
const fit = ref(Infinity)
function fitChips() {
  const box = field.value
  const m = measureEl.value
  if (!box || !m) return
  const chips = [...m.querySelectorAll<HTMLElement>('[data-chip]')]
  const plus = m.querySelector<HTMLElement>('[data-plus]')?.offsetWidth ?? 36
  const limit = props.maxVisibleTags ?? Infinity
  // Room for the chips: field minus padding, chevron and a minimal input
  const room = box.clientWidth - 4 - 32 - 56
  let used = 0
  let n = 0
  for (let i = 0; i < chips.length && n < limit; i++) {
    const w = chips[i]!.offsetWidth + 4
    const rest = chips.length - (i + 1)
    if (used + w + (rest > 0 ? plus + 4 : 0) > room) break
    used += w
    n++
  }
  fit.value = n
}
const shown = computed(() => (props.multiple ? selected.value.slice(0, fit.value) : []))
const hidden = computed(() => (props.multiple ? selected.value.length - shown.value.length : 0))
// Post-flush, so a wrong "+N" is corrected before the browser paints
watch(selected, fitChips, { flush: 'post' })

function onDocDown(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) setOpen(false)
}

onMounted(() => {
  ro = new ResizeObserver(() => {
    measurePanel()
    fitChips()
  })
  if (field.value) ro.observe(field.value)
  watch(contentEl, (el, old) => {
    if (old) ro?.unobserve(old)
    if (el) ro?.observe(el)
    measurePanel()
  }, { immediate: true })
  document.addEventListener('pointerdown', onDocDown)
  fitChips()
  measure()
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocDown)
})

// A marked chip hidden behind "+N" marks the "+N" chip instead
const markedHidden = computed(() => !!marked.value && !shown.value.some(o => o.value === marked.value))
const emptyLabel = computed(() => (q.value ? `${props.emptyText} for “${q.value}”` : props.emptyText))

const singleLabel = computed(() => (!props.multiple && selected.value[0] ? selected.value[0] : null))
const count = computed(() => value.value.length)
</script>

<template>
  <div ref="root" class="cbx relative w-full min-w-0 text-[13px]/5">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <label v-if="label" :for="`${id}-input`" :id="`${id}-label`" class="cbx-label mb-1.5 ml-0.5 block text-xs font-medium">{{ label }}</label>

    <div
      ref="field"
      class="cbx-field relative flex h-8 w-full cursor-text items-center gap-1 overflow-hidden rounded-lg py-1 pr-8 pl-1"
      @mousedown="($event.target as HTMLElement) !== inputEl && $event.preventDefault(); inputEl?.focus(); setOpen(true)"
    >
      <TransitionGroup name="cbx-chip">
        <span v-for="o in shown" :key="o.value" class="cbx-slot">
          <span
            class="cbx-chip"
            :class="[o.avatar || o.icon || o.color ? 'pl-1' : 'pl-2', marked === o.value && 'is-marked']"
          >
            <span v-if="o.avatar" class="cbx-chip-av" aria-hidden="true">
              <img v-if="typeof o.avatar === 'string'" :src="o.avatar" alt="" class="size-full object-cover">
              <template v-else>{{ comboboxInitials(o.label) }}</template>
            </span>
            <UIcon v-else-if="o.icon" :name="o.icon" class="size-3.5 shrink-0 text-(--cbx-muted)" />
            <span v-else-if="o.color" class="ml-0.5 size-2 shrink-0 rounded-full" :style="{ background: o.color }" aria-hidden="true" />
            <span class="truncate">{{ o.label }}</span>
            <button
              type="button"
              tabindex="-1"
              class="cbx-x"
              :aria-label="`Remove ${o.label}`"
              @mousedown.prevent.stop
              @click.stop="remove(o.value)"
            >
              <UIcon name="i-lucide-x" class="size-2.5" />
            </button>
          </span>
        </span>
      </TransitionGroup>
      <Transition name="cbx-chip">
        <span v-if="hidden > 0" class="cbx-slot">
          <span class="cbx-chip cbx-more tabular-nums" :class="markedHidden && 'is-marked'" :title="selected.slice(shown.length).map(o => o.label).join(', ')">
            +<span class="relative inline-grid overflow-hidden">
              <Transition name="cbx-roll"><span :key="hidden" class="col-start-1 row-start-1">{{ hidden }}</span></Transition>
            </span>
          </span>
        </span>
      </Transition>

      <span v-if="singleLabel && !query" class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center gap-2 text-(--cbx-text)">
        <span v-if="singleLabel.avatar" class="cbx-av" aria-hidden="true">
          <img v-if="typeof singleLabel.avatar === 'string'" :src="singleLabel.avatar" alt="" class="size-full object-cover">
          <template v-else>{{ comboboxInitials(singleLabel.label) }}</template>
        </span>
        <span class="truncate">{{ singleLabel.label }}</span>
      </span>

      <input
        :id="`${id}-input`"
        ref="inputEl"
        :value="query"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        class="cbx-input h-6 min-w-14 flex-1 bg-transparent pr-1 pl-1.5 text-[13px] outline-none"
        :placeholder="selected.length ? '' : placeholder"
        :aria-expanded="isOpen"
        :aria-controls="`${id}-list`"
        :aria-activedescendant="isOpen && activeRow ? optionId(active) : undefined"
        aria-autocomplete="list"
        :aria-labelledby="label ? `${id}-label` : undefined"
        :aria-label="label ? undefined : placeholder"
        @input="onInput"
        @keydown="onKey"
      >
      <button
        type="button"
        tabindex="-1"
        class="cbx-toggle"
        :aria-label="isOpen ? 'Close list' : 'Open list'"
        @mousedown.prevent.stop="inputEl?.focus(); setOpen(!isOpen)"
      >
        <UIcon name="i-lucide-chevron-down" class="cbx-chev size-[11px]" :class="isOpen && 'rotate-180'" />
      </button>
    </div>

    <Transition name="cbx-pop">
      <div
        v-show="isOpen"
        class="cbx-panel absolute inset-x-0 top-full z-20 mt-1.5 flex flex-col overflow-hidden transition-[height] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        :style="panelH ? { height: `${panelH}px` } : undefined"
      >
        <div
          :id="`${id}-list`"
          ref="listEl"
          role="listbox"
          class="relative max-h-75 min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]"
          :aria-multiselectable="multiple || undefined"
          :aria-labelledby="label ? `${id}-label` : undefined"
          @mouseleave="pointer && (hlVisible = false)"
        >
          <div
            v-if="hl && pickable.length"
            class="cbx-hl pointer-events-none absolute inset-x-1"
            :style="{ transform: `translateY(${hl.top}px)`, height: `${hl.height}px`, opacity: hlVisible ? 1 : 0 }"
            aria-hidden="true"
          />
          <div ref="contentEl">
            <p v-if="!rows.some(r => r.kind === 'option')" class="cbx-empty m-0 px-2 pt-3 pb-2.5 text-center">{{ emptyLabel }}</p>
            <template v-for="(r, ri) in rows" :key="r.key">
              <div v-if="r.kind === 'group'" class="cbx-group relative px-2 pb-1 text-[10px]/4 font-medium tracking-[0.05em] uppercase" :class="ri ? 'pt-2' : 'pt-1'" role="presentation">
                {{ r.label }}
              </div>
              <div
                v-else-if="r.kind === 'option'"
                :id="optionId(r.index)"
                role="option"
                :aria-selected="value.includes(r.option.value)"
                class="cbx-row relative flex h-8 cursor-pointer items-center gap-2 rounded-md px-2"
                @mousedown.prevent
                @mouseenter="onRowEnter(r.index)"
                @mousemove="pointer = true; hlVisible = true"
                @click="toggle(r.option)"
              >
                <span v-if="r.option.avatar" class="cbx-av" aria-hidden="true">
                  <img v-if="typeof r.option.avatar === 'string'" :src="r.option.avatar" alt="" class="size-full object-cover">
                  <template v-else>{{ comboboxInitials(r.option.label) }}</template>
                </span>
                <UIcon v-else-if="r.option.icon" :name="r.option.icon" class="size-4 shrink-0 text-(--cbx-muted)" />
                <span v-else-if="r.option.color" class="mx-1 size-2 shrink-0 rounded-full" :style="{ background: r.option.color }" aria-hidden="true" />
                <span class="flex min-w-0 flex-1 items-baseline gap-2">
                  <span class="min-w-0 truncate" :title="r.option.label">
                    <template v-for="(p, k) in split(r.option.label, q)" :key="k"><mark v-if="p.m" class="cbx-mark">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template>
                  </span>
                  <span v-if="r.option.hint" class="cbx-hint min-w-0 truncate text-xs" :title="r.option.hint">
                    <template v-for="(p, k) in split(r.option.hint, q)" :key="k"><mark v-if="p.m" class="cbx-mark">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template>
                  </span>
                </span>
                <svg class="cbx-check size-4 shrink-0" :class="value.includes(r.option.value) && 'is-on'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5.5 12.5l4 4L18.5 8" />
                </svg>
              </div>
              <div
                v-else
                :id="optionId(r.index)"
                role="option"
                :aria-selected="false"
                class="cbx-row cbx-create relative flex h-8 cursor-pointer items-center gap-2 rounded-md px-2"
                @mousedown.prevent
                @mouseenter="onRowEnter(r.index)"
                @mousemove="pointer = true; hlVisible = true"
                @click="create(r.text)"
              >
                <span class="cbx-plus" aria-hidden="true">
                  <UIcon name="i-lucide-plus" class="size-[10px]" />
                </span>
                <span class="truncate">{{ createLabel(r.text) }}</span>
              </div>
            </template>
          </div>
        </div>
        <div class="cbx-foot flex h-8 shrink-0 items-center justify-between gap-3 px-3 text-xs">
          <span class="flex items-center tabular-nums">
            <span class="relative inline-grid overflow-hidden">
              <Transition name="cbx-roll"><span :key="count" class="col-start-1 row-start-1">{{ count }}</span></Transition>
            </span>&nbsp;selected
          </span>
          <span class="cbx-keys flex items-center gap-0.5" aria-hidden="true">
            <kbd class="cbx-kbd">↑</kbd><kbd class="cbx-kbd">↓</kbd>
            <span class="mr-1.5 ml-0.5">to move</span>
            <kbd class="cbx-kbd">↵</kbd>
            <span class="ml-0.5">to {{ multiple ? 'toggle' : 'pick' }}</span>
          </span>
        </div>
      </div>
    </Transition>

    <!-- Off-screen copy of the chips, to measure how many fit -->
    <div ref="measureEl" class="pointer-events-none invisible absolute top-0 left-0 flex whitespace-nowrap" aria-hidden="true">
      <span
        v-for="o in multiple ? selected : []"
        :key="o.value"
        data-chip
        class="cbx-chip"
        :class="o.avatar || o.icon || o.color ? 'pl-1' : 'pl-2'"
      >
        <span v-if="o.avatar" class="cbx-chip-av" />
        <span v-else-if="o.icon" class="size-3.5 shrink-0" />
        <span v-else-if="o.color" class="ml-0.5 size-2 shrink-0" />
        <span class="truncate">{{ o.label }}</span>
        <span class="cbx-x" />
      </span>
      <span data-plus class="cbx-chip cbx-more tabular-nums">+{{ selected.length }}</span>
    </div>
  </div>
</template>

<style>
.cbx {
  --cbx-text: rgb(0 0 0 / 0.88);
  --cbx-muted: rgb(0 0 0 / 0.61);
  --cbx-dim: rgb(0 0 0 / 0.45);
  --cbx-glyph: rgb(0 0 0 / 0.447);
  --cbx-ph: rgb(0 0 0 / 0.27);
  --cbx-bg: #fff;
  --cbx-fill: rgb(0 0 0 / 0.06);
  --cbx-line: rgb(0 0 0 / 0.06);
  --cbx-check: rgb(0 96 226 / 0.765);
  --cbx-mark-bg: rgb(0 96 226 / 0.12);
  --cbx-av-ring: rgb(0 0 0 / 0.06);
  --cbx-plus-ring: rgb(0 0 0 / 0.1);
  --cbx-marked: rgb(0 0 0 / 0.1);
  --cbx-marked-ring: rgb(0 0 0 / 0.27);
  --cbx-field-sh: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cbx-field-sh-focus: 0 0 0 0.5px rgb(0 0 0 / 0.12), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cbx-pop-sh: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  color: var(--cbx-text);
}
.dark .cbx {
  --cbx-text: rgb(255 255 255 / 0.9);
  --cbx-muted: rgb(255 255 255 / 0.62);
  --cbx-dim: rgb(255 255 255 / 0.46);
  --cbx-glyph: rgb(255 255 255 / 0.5);
  --cbx-ph: rgb(255 255 255 / 0.3);
  --cbx-bg: #1c1c1e;
  --cbx-fill: rgb(255 255 255 / 0.08);
  --cbx-line: rgb(255 255 255 / 0.08);
  --cbx-check: #4fb0fe;
  --cbx-mark-bg: rgb(77 141 255 / 0.24);
  --cbx-av-ring: rgb(255 255 255 / 0.08);
  --cbx-plus-ring: rgb(255 255 255 / 0.13);
  --cbx-marked: rgb(255 255 255 / 0.13);
  --cbx-marked-ring: rgb(255 255 255 / 0.3);
  --cbx-field-sh: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --cbx-field-sh-focus: 0 0 0 0.5px rgb(255 255 255 / 0.16), 0 1px 2px rgb(0 0 0 / 0.4);
  --cbx-pop-sh: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
}
.cbx-label { color: var(--cbx-muted); }
.cbx-field { background: var(--cbx-bg); box-shadow: var(--cbx-field-sh); transition: box-shadow 160ms; }
.cbx-field:focus-within { box-shadow: var(--cbx-field-sh-focus); }
.cbx-input { color: var(--cbx-text); }
.cbx-input::placeholder { color: var(--cbx-ph); }
.cbx-toggle {
  position: absolute; top: 4px; right: 4px; display: grid; place-items: center; width: 24px; height: 24px;
  border-radius: 6px; color: var(--cbx-glyph); cursor: pointer;
}
.cbx-chev { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1); --icon-stroke: 2.4; }
/* The original's glyphs are drawn larger; these give the same line width in px */
.cbx-x, .cbx-plus { --icon-stroke: 2.3; }
.cbx-slot { display: grid; grid-template-columns: 1fr; flex-shrink: 0; min-width: 0; }
.cbx-chip {
  display: inline-flex; height: 24px; max-width: 160px; flex-shrink: 0; align-items: center; gap: 6px; overflow: hidden;
  padding-right: 2px; border-radius: 6px; background: var(--cbx-fill);
  font-size: 12px; line-height: 16px; font-weight: 500; color: var(--cbx-text);
  transition: background-color 160ms, box-shadow 160ms;
}
.cbx-chip.is-marked { background: var(--cbx-marked); box-shadow: inset 0 0 0 0.5px var(--cbx-marked-ring); }
.cbx-more { gap: 0; padding: 0 8px; color: var(--cbx-muted); }
.cbx-chip-av {
  display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; overflow: hidden; border-radius: 50%;
  background: var(--cbx-bg); box-shadow: 0 0 0 0.5px var(--cbx-av-ring); color: var(--cbx-muted);
  font-size: 7px; line-height: 1; font-weight: 500; letter-spacing: 0.02em;
}
.cbx-av {
  display: grid; place-items: center; width: 20px; height: 20px; flex-shrink: 0; overflow: hidden; border-radius: 50%;
  background: var(--cbx-fill); color: var(--cbx-muted); font-size: 8px; line-height: 1; font-weight: 500; letter-spacing: 0.02em;
}
.cbx-x {
  display: grid; place-items: center; width: 18px; height: 18px; flex-shrink: 0; border-radius: 4px;
  color: var(--cbx-glyph); cursor: pointer; transition: background-color 140ms, color 140ms;
}
.cbx-x:hover { background: var(--cbx-fill); color: var(--cbx-text); }
.cbx-panel { border-radius: 10px; background: var(--cbx-bg); box-shadow: var(--cbx-pop-sh); transform-origin: 50% 0; }
.cbx-hl { top: 0; border-radius: 6px; background: var(--cbx-fill); transition: transform 90ms ease-out, height 90ms ease-out, opacity 140ms; }
.cbx-group, .cbx-hint, .cbx-empty, .cbx-foot { color: var(--cbx-dim); }
.cbx-foot { border-top: 1px solid var(--cbx-line); }
.cbx-mark { border-radius: 3px; background: var(--cbx-mark-bg); color: inherit; }
.cbx-check {
  color: var(--cbx-check); opacity: 0; transform: scale(0.4);
  transition: opacity 120ms, transform 160ms;
}
.cbx-check.is-on { opacity: 1; transform: none; transition: opacity 160ms, transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.cbx-plus {
  display: grid; place-items: center; width: 20px; height: 20px; flex-shrink: 0; border-radius: 6px;
  color: var(--cbx-glyph); box-shadow: inset 0 0 0 0.5px var(--cbx-plus-ring);
}
.cbx-create, .cbx-empty { animation: cbx-in 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.cbx-kbd {
  display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 4px;
  font: inherit; font-size: 10px; font-weight: 500; line-height: 16px;
  color: var(--cbx-muted); background: var(--cbx-bg); box-shadow: var(--cbx-field-sh);
}
.cbx-chip-enter-active { animation: cbx-grow 260ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.cbx-chip-enter-active > .cbx-chip { animation: cbx-pop 340ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.cbx-roll-enter-active, .cbx-roll-leave-active { transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease; }
.cbx-roll-enter-from { transform: translateY(60%); opacity: 0; }
.cbx-roll-leave-to { transform: translateY(-60%); opacity: 0; }
.cbx-pop-enter-active { transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 240ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbx-pop-enter-from { opacity: 0; transform: translateY(-4px) scale(0.98); }
@keyframes cbx-grow { from { grid-template-columns: 0fr; } to { grid-template-columns: 1fr; } }
@keyframes cbx-pop { from { transform: scale(0.8); opacity: 0; } 25% { opacity: 1; } to { transform: none; opacity: 1; } }
@keyframes cbx-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@media (pointer: coarse) {
  .cbx-row { height: 44px; }
  .cbx-input { font-size: 16px; }
  .cbx-x { width: 28px; height: 28px; }
  .cbx-keys { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .cbx *, .cbx *::before { animation: none !important; transition: none !important; }
}
</style>
