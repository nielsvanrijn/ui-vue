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
const panelInner = ref<HTMLElement>()
const panelH = ref<number>()
let ro: ResizeObserver | undefined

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
  const room = box.clientWidth - 8 - 28 - 56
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
watch(selected, () => nextTick(fitChips), { flush: 'post' })

function onDocDown(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) setOpen(false)
}

onMounted(() => {
  ro = new ResizeObserver(() => {
    if (panelInner.value) panelH.value = panelInner.value.offsetHeight
    fitChips()
  })
  if (field.value) ro.observe(field.value)
  watch(panelInner, (el, old) => {
    if (old) ro?.unobserve(old)
    if (el) {
      ro?.observe(el)
      panelH.value = el.offsetHeight
    }
  }, { immediate: true })
  document.addEventListener('pointerdown', onDocDown)
  fitChips()
  measure()
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocDown)
})

const singleLabel = computed(() => (!props.multiple && selected.value[0] ? selected.value[0] : null))
const count = computed(() => value.value.length)
</script>

<template>
  <div ref="root" class="cbx relative w-full min-w-0 text-[13px]/5">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <label v-if="label" :for="`${id}-input`" :id="`${id}-label`" class="mb-1.5 block text-xs font-medium text-toned">{{ label }}</label>

    <div
      ref="field"
      class="cbx-field relative flex h-8 w-full cursor-text items-center gap-1 overflow-hidden rounded-lg bg-default pr-7 pl-1 ring ring-default transition-shadow"
      @mousedown="($event.target as HTMLElement) !== inputEl && $event.preventDefault(); inputEl?.focus(); setOpen(true)"
    >
      <TransitionGroup name="cbx-chip">
        <span
          v-for="o in shown"
          :key="o.value"
          class="cbx-chip inline-flex h-6 max-w-40 shrink-0 items-center gap-1.5 rounded-md bg-elevated pr-0.5 text-xs font-medium text-highlighted"
          :class="[o.avatar || o.icon || o.color ? 'pl-0.5' : 'pl-2', marked === o.value && 'ring-2 ring-primary']"
        >
          <span v-if="o.avatar" class="grid size-4.5 shrink-0 place-items-center overflow-hidden rounded-full bg-default text-[7px] leading-none font-medium tracking-[0.02em] text-muted ring ring-default" aria-hidden="true">
            <img v-if="typeof o.avatar === 'string'" :src="o.avatar" alt="" class="size-full object-cover">
            <template v-else>{{ comboboxInitials(o.label) }}</template>
          </span>
          <UIcon v-else-if="o.icon" :name="o.icon" class="ml-1 size-3.5 shrink-0 text-muted" />
          <span v-else-if="o.color" class="ml-1.5 size-2 shrink-0 rounded-full" :style="{ background: o.color }" aria-hidden="true" />
          <span class="truncate">{{ o.label }}</span>
          <button
            type="button"
            tabindex="-1"
            class="cbx-x grid size-5 shrink-0 cursor-pointer place-items-center rounded text-dimmed hover:bg-accented hover:text-highlighted"
            :aria-label="`Remove ${o.label}`"
            @mousedown.prevent.stop
            @click.stop="remove(o.value)"
          >
            <UIcon name="i-lucide-x" class="size-3" />
          </button>
        </span>
      </TransitionGroup>
      <span v-if="hidden > 0" class="inline-flex h-6 shrink-0 items-center overflow-hidden rounded-md bg-elevated px-2 text-xs font-medium text-muted tabular-nums" :title="selected.slice(shown.length).map(o => o.label).join(', ')">
        <Transition name="cbx-roll" mode="out-in">
          <span :key="hidden">+{{ hidden }}</span>
        </Transition>
      </span>

      <span v-if="singleLabel && !query" class="pointer-events-none absolute inset-y-0 left-3 flex items-center gap-2 text-highlighted">
        <span v-if="singleLabel.avatar" class="grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-elevated text-[8px] leading-none font-medium tracking-[0.02em] text-muted" aria-hidden="true">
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
        class="cbx-input h-full min-w-14 flex-1 bg-transparent text-[13px] text-highlighted outline-none placeholder:text-dimmed"
        :class="selected.length && multiple ? 'pl-1' : 'pl-2'"
        :placeholder="selected.length ? '' : placeholder"
        :aria-expanded="isOpen"
        :aria-controls="`${id}-list`"
        :aria-activedescendant="isOpen && activeRow ? optionId(active) : undefined"
        aria-autocomplete="list"
        :aria-labelledby="label ? `${id}-label` : undefined"
        :aria-label="label ? undefined : placeholder"
        @input="onInput"
        @keydown="onKey"
        @focus="hlVisible = true"
      >
      <UIcon name="i-lucide-chevron-down" class="cbx-chev pointer-events-none absolute right-2.5 size-3.5 text-dimmed transition-transform duration-200" :class="isOpen && 'rotate-180'" />
    </div>

    <Transition name="cbx-pop">
      <div
        v-show="isOpen"
        class="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden rounded-xl bg-default shadow-lg ring ring-default transition-[height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        :style="panelH ? { height: `${panelH}px` } : undefined"
      >
        <div ref="panelInner">
          <div
            :id="`${id}-list`"
            ref="listEl"
            role="listbox"
            class="relative max-h-75 overflow-y-auto overscroll-contain px-1 py-1"
            :aria-multiselectable="multiple || undefined"
            :aria-labelledby="label ? `${id}-label` : undefined"
            @mouseleave="pointer && (hlVisible = false)"
          >
            <div
              v-if="hl && pickable.length"
              class="cbx-hl pointer-events-none absolute inset-x-1 rounded-md bg-elevated"
              :style="{ transform: `translateY(${hl.top}px)`, height: `${hl.height}px`, opacity: hlVisible ? 1 : 0 }"
              aria-hidden="true"
            />
            <template v-for="(r, ri) in rows" :key="r.key">
              <div v-if="r.kind === 'group'" class="relative px-2 pb-1 text-[10px]/4 font-medium tracking-[0.05em] text-dimmed uppercase" :class="ri ? 'pt-2' : 'pt-1.5'" role="presentation">
                {{ r.label }}
              </div>
              <div
                v-else-if="r.kind === 'option'"
                :id="optionId(r.index)"
                role="option"
                :aria-selected="value.includes(r.option.value)"
                class="cbx-row relative flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2"
                @mousedown.prevent
                @mouseenter="onRowEnter(r.index)"
                @mousemove="pointer = true; hlVisible = true"
                @click="toggle(r.option)"
              >
                <span v-if="r.option.avatar" class="grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-elevated text-[8px] leading-none font-medium tracking-[0.02em] text-muted" aria-hidden="true">
                  <img v-if="typeof r.option.avatar === 'string'" :src="r.option.avatar" alt="" class="size-full object-cover">
                  <template v-else>{{ comboboxInitials(r.option.label) }}</template>
                </span>
                <UIcon v-else-if="r.option.icon" :name="r.option.icon" class="size-4 shrink-0 text-muted" />
                <span v-else-if="r.option.color" class="mx-1 size-2 shrink-0 rounded-full" :style="{ background: r.option.color }" aria-hidden="true" />
                <span class="min-w-0 truncate text-highlighted">
                  <template v-for="(p, k) in split(r.option.label, q)" :key="k"><mark v-if="p.m" class="cbx-mark">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template>
                </span>
                <span v-if="r.option.hint" class="cbx-hint min-w-0 flex-1 truncate text-xs text-dimmed">{{ r.option.hint }}</span>
                <span v-else class="flex-1" />
                <svg v-if="value.includes(r.option.value)" class="cbx-check size-3.5 shrink-0 text-primary" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 8.5 6.4 11.6 13 4.6" />
                </svg>
              </div>
              <div
                v-else
                :id="optionId(r.index)"
                role="option"
                :aria-selected="false"
                class="cbx-row relative flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 text-highlighted"
                @mousedown.prevent
                @mouseenter="onRowEnter(r.index)"
                @click="create(r.text)"
              >
                <span class="grid size-5 shrink-0 place-items-center rounded-full bg-elevated text-muted" aria-hidden="true">
                  <UIcon name="i-lucide-plus" class="size-3" />
                </span>
                <span class="truncate">{{ createLabel(r.text) }}</span>
              </div>
            </template>
            <p v-if="!pickable.length" class="m-0 px-2 py-6 text-center text-xs text-dimmed">{{ emptyText }}</p>
          </div>
          <div class="flex h-8 items-center justify-between gap-3 border-t border-default px-3 text-xs text-dimmed">
            <span class="flex items-center tabular-nums">
              <span class="relative inline-block overflow-hidden">
                <Transition name="cbx-roll" mode="out-in"><span :key="count" class="inline-block">{{ count }}</span></Transition>
              </span>&nbsp;selected
            </span>
            <span class="cbx-keys flex items-center gap-1" aria-hidden="true">
              <kbd class="cbx-kbd"><UIcon name="i-lucide-arrow-up" class="size-2.5" /></kbd><kbd class="cbx-kbd"><UIcon name="i-lucide-arrow-down" class="size-2.5" /></kbd>
              <span class="mr-2 ml-0.5">to move</span>
              <kbd class="cbx-kbd"><UIcon name="i-lucide-corner-down-left" class="size-2.5" /></kbd>
              <span class="ml-0.5">to {{ multiple ? 'toggle' : 'pick' }}</span>
            </span>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Off-screen copy of the chips, to measure how many fit -->
    <div ref="measureEl" class="pointer-events-none invisible absolute top-0 left-0 flex gap-1 whitespace-nowrap" aria-hidden="true">
      <span
        v-for="o in multiple ? selected : []"
        :key="o.value"
        data-chip
        class="inline-flex h-6 max-w-40 shrink-0 items-center gap-1.5 rounded-md pr-0.5 text-xs font-medium"
        :class="o.avatar || o.icon || o.color ? 'pl-0.5' : 'pl-2'"
      >
        <span v-if="o.avatar || o.icon" class="size-4.5 shrink-0" :class="o.icon && 'ml-1 size-3.5'" />
        <span v-else-if="o.color" class="ml-1.5 size-2 shrink-0" />
        <span class="truncate">{{ o.label }}</span>
        <span class="size-5 shrink-0" />
      </span>
      <span data-plus class="inline-flex h-6 px-2 text-xs font-medium tabular-nums">+{{ selected.length }}</span>
    </div>
  </div>
</template>

<style>
.cbx-field:focus-within { box-shadow: 0 0 0 2px color-mix(in oklab, var(--ui-primary) 28%, transparent); --tw-ring-color: var(--ui-primary); }
.cbx-mark { background: transparent; color: inherit; font-weight: 600; }
.cbx-hl { top: 0; left: 0; transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), height 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease; }
.cbx-kbd {
  display: inline-grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 5px;
  font: inherit;
  font-size: 10px;
  font-weight: 500;
  line-height: 16px;
  color: var(--ui-text-muted);
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}
.cbx-check { animation: cbx-check 380ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.cbx-chip-enter-active { animation: cbx-pop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.cbx-chip-leave-active { animation: cbx-fold 220ms ease both; }
.cbx-roll-enter-active, .cbx-roll-leave-active { transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease; }
.cbx-roll-enter-from { transform: translateY(60%); opacity: 0; }
.cbx-roll-leave-to { transform: translateY(-60%); opacity: 0; }
.cbx-pop-enter-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.cbx-pop-leave-active { transition: opacity 120ms ease, transform 120ms ease; }
.cbx-pop-enter-from, .cbx-pop-leave-to { opacity: 0; transform: translateY(-4px) scale(0.99); }
@keyframes cbx-check { from { transform: scale(0.3); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes cbx-pop { from { transform: scale(0.8); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes cbx-fold {
  0% { background: color-mix(in oklab, var(--ui-primary) 18%, var(--ui-bg-elevated)); }
  100% { transform: scale(0.85); opacity: 0; }
}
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
