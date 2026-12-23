<script lang="ts">
export interface ToggleGroupItem {
  value: string
  label?: string
  /** Iconify name, e.g. i-hugeicons-text-bold */
  icon?: string
  /** Accessible name and tooltip – needed when the item only shows an icon */
  ariaLabel?: string
  disabled?: boolean
}

export interface ToggleGroupProps {
  items: ToggleGroupItem[]
  /** "multiple": any number can be on · "single": at most one, pressing it again turns it off */
  type?: 'multiple' | 'single'
  /** For v-model: string[] with type "multiple", a string or null with type "single" */
  modelValue?: string[] | string | null
  defaultValue?: string[] | string | null
  /** sm 24 · md 28 · lg 32 high – bigger on touch screens */
  size?: 'sm' | 'md' | 'lg'
  /** "buttons" = separate chips with a hairline that wrap · "tray" = a compact light-gray track, pressed items raised */
  variant?: 'buttons' | 'tray'
  /** Disables every item */
  disabled?: boolean
}

/** Value or values → a list; null, undefined and gaps drop out */
function toList(v: string[] | string | null | undefined): string[] {
  if (Array.isArray(v)) return v.filter(x => x != null)
  return v == null ? [] : [v]
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'

const props = withDefaults(defineProps<ToggleGroupProps>(), {
  type: 'multiple',
  modelValue: undefined,
  defaultValue: undefined,
  size: 'md',
  variant: 'buttons',
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: string[] | string | null] }>()
defineSlots<{ item?: (p: { item: ToggleGroupItem, pressed: boolean }) => unknown }>()

const single = computed(() => props.type === 'single')
// Gaps and repeated values are dropped – one value, one item
const list = computed(() => {
  const seen = new Set<string>()
  return (Array.isArray(props.items) ? props.items : []).filter((it) => {
    if (!it || it.value == null || seen.has(String(it.value))) return false
    seen.add(String(it.value))
    return true
  })
})
// Unknown sizes and variants fall back to the defaults
const scale = computed(() => (props.size === 'sm' || props.size === 'lg' ? props.size : 'md'))
const look = computed(() => (props.variant === 'tray' ? 'tray' : 'buttons'))

const inner = ref<string[]>(toList(props.defaultValue))
const controlled = computed(() => props.modelValue !== undefined)
const on = computed(() => (controlled.value ? toList(props.modelValue) : inner.value))

const group = ref<HTMLDivElement>()
const focused = ref<string | null>(null)

function toggle(v: string) {
  const item = list.value.find(it => it.value === v)
  if (!item || item.disabled || props.disabled) return
  const pressed = on.value.includes(v)
  // Multiple keeps the items' order, whatever order they were pressed in
  const next = single.value
    ? (pressed ? [] : [v])
    : list.value.map(it => it.value).filter(x => (x === v ? !pressed : on.value.includes(x)))
  if (!controlled.value) inner.value = next
  emit('update:modelValue', single.value ? (next[0] ?? null) : next)
}

const enabled = computed(() => list.value.filter(it => !it.disabled && !props.disabled))
// One tab stop: the item last focused, else the first one that's on, else the first one
const stop = computed(() =>
  enabled.value.find(it => it.value === focused.value)?.value
  ?? enabled.value.find(it => on.value.includes(it.value))?.value
  ?? enabled.value[0]?.value,
)

function onKeydown(e: KeyboardEvent) {
  if (!enabled.value.length || e.altKey || e.ctrlKey || e.metaKey) return
  const buttons = Array.from(group.value?.querySelectorAll<HTMLButtonElement>(':scope > .tglc__item:not(:disabled)') ?? [])
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
  if (at < 0) return
  // In right-to-left pages the left arrow goes on to the next item
  const rtl = group.value ? getComputedStyle(group.value).direction === 'rtl' : false
  const fwd = rtl ? 'ArrowLeft' : 'ArrowRight'
  const back = rtl ? 'ArrowRight' : 'ArrowLeft'
  let to = -1
  if (e.key === fwd || e.key === 'ArrowDown') to = (at + 1) % buttons.length
  else if (e.key === back || e.key === 'ArrowUp') to = (at - 1 + buttons.length) % buttons.length
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = buttons.length - 1
  if (to < 0) return
  e.preventDefault()
  buttons[to]?.focus()
}

// Without a label or icon the value names the item
const labelOf = (it: ToggleGroupItem) => it.label ?? (it.icon ? null : String(it.value))
</script>

<template>
  <div
    ref="group"
    role="group"
    class="tglc"
    :aria-disabled="disabled || undefined"
    :data-size="scale"
    :data-variant="look"
    :data-disabled="disabled || undefined"
    @keydown="onKeydown"
  >
    <button
      v-for="it in list"
      :key="it.value"
      type="button"
      class="tglc__item"
      :aria-pressed="on.includes(it.value)"
      :aria-label="it.ariaLabel"
      :title="labelOf(it) == null ? it.ariaLabel : undefined"
      :data-icon-only="labelOf(it) == null || undefined"
      :disabled="it.disabled || disabled"
      :tabindex="it.value === stop ? 0 : -1"
      @focus="focused = it.value"
      @click="toggle(it.value)"
    >
      <slot name="item" :item="it" :pressed="on.includes(it.value)">
        <span v-if="it.icon" class="tglc__icon" aria-hidden="true"><UIcon :name="it.icon" /></span>
        <span v-if="labelOf(it) != null" class="tglc__label" dir="auto">{{ labelOf(it) }}</span>
      </slot>
    </button>
  </div>
</template>

<style>
/* Colors as variables – override them on .tglc */
.tglc {
  --tglc-ink: rgba(0, 0, 0, 0.88);
  --tglc-text: rgba(0, 0, 0, 0.61);
  --tglc-icon: rgba(0, 0, 0, 0.447);
  --tglc-line: rgba(0, 0, 0, 0.06);
  --tglc-wash: rgba(0, 0, 0, 0.03);
  --tglc-fill: rgba(0, 0, 0, 0.06);
  --tglc-track: rgba(0, 0, 0, 0.04);
  --tglc-card: #ffffff;
  --tglc-card-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tglc-focus: rgba(0, 96, 226, 0.7);
  --tglc-ease: cubic-bezier(0.25, 0.9, 0.3, 1);
  --tglc-h: 28px;
  --tglc-px: 10px;
  --tglc-fs: 13px;
  --tglc-lh: 20px;
  --tglc-icon-size: 16px;
  --tglc-gap: 8px;
  --tglc-pad: 2px;
  --tglc-r: 6px;

  box-sizing: border-box;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--tglc-gap);
  max-width: 100%;
  min-width: 0;
  vertical-align: middle;
  font-size: var(--tglc-fs);
  font-weight: 500;
  line-height: var(--tglc-lh);
  color: var(--tglc-text);
  -webkit-font-smoothing: antialiased;
}
.dark .tglc {
  --tglc-ink: rgba(255, 255, 255, 0.9);
  --tglc-text: rgba(255, 255, 255, 0.62);
  --tglc-icon: rgba(255, 255, 255, 0.46);
  --tglc-line: rgba(255, 255, 255, 0.08);
  --tglc-wash: rgba(255, 255, 255, 0.04);
  --tglc-fill: rgba(255, 255, 255, 0.08);
  --tglc-track: rgba(255, 255, 255, 0.05);
  --tglc-card: #2c2c2f;
  --tglc-card-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --tglc-focus: rgba(77, 141, 255, 0.8);
}
.tglc[data-size="sm"] { --tglc-h: 24px; --tglc-px: 8px; --tglc-fs: 12px; --tglc-lh: 16px; --tglc-icon-size: 14px; --tglc-gap: 6px; }
.tglc[data-size="lg"] { --tglc-h: 32px; --tglc-px: 12px; }
.tglc[data-disabled] { opacity: 0.5; }
.tglc *, .tglc *::before, .tglc *::after { box-sizing: border-box; }
/* Nothing to show – no empty track */
.tglc:not(:has(> .tglc__item)) { display: none; }

/* An item: the fill is its own layer, so it can grow in from the middle */
.tglc__item {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  max-width: 100%;
  min-width: var(--tglc-h);
  height: var(--tglc-h);
  margin: 0;
  padding: 0 var(--tglc-px);
  border: 0;
  border-radius: var(--tglc-r);
  background: transparent;
  color: inherit;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
  -webkit-user-select: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: color 90ms ease, background-color 90ms ease, transform 160ms var(--tglc-ease);
}
.tglc__item::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--tglc-fill);
  opacity: 0;
  transform: scale(0.88);
  pointer-events: none;
  transition: opacity 120ms ease, transform 200ms var(--tglc-ease);
}
.tglc__item[aria-pressed="true"] { color: var(--tglc-ink); }
.tglc__item[aria-pressed="true"]::before { opacity: 1; transform: none; }
.tglc__item[data-icon-only] { padding: 0; width: var(--tglc-h); }
.tglc__item:active:not(:disabled) { transform: scale(0.96); }
.tglc__item:disabled { opacity: 0.4; cursor: not-allowed; }
.tglc[data-disabled] .tglc__item:disabled { opacity: 1; }
.tglc__item:focus-visible { outline: 2px solid var(--tglc-focus); outline-offset: 2px; }
@media (hover: hover) {
  .tglc__item:not([aria-pressed="true"]):not(:disabled):hover { background-color: var(--tglc-wash); color: var(--tglc-ink); }
}

.tglc__icon, .tglc__label { position: relative; z-index: 1; }
.tglc__icon { display: grid; flex: none; place-items: center; width: var(--tglc-icon-size); height: var(--tglc-icon-size); overflow: hidden; color: var(--tglc-icon); transition: color 90ms ease; --icon-stroke: 1.8; }
.tglc__icon > * { display: block; width: 100%; height: 100%; object-fit: contain; }
.tglc__item[aria-pressed="true"] .tglc__icon { color: var(--tglc-ink); }
@media (hover: hover) {
  .tglc__item:not(:disabled):hover .tglc__icon { color: var(--tglc-ink); }
}
/* Long labels end in … instead of pushing the row wider than its container */
.tglc__label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }

/* Buttons (default): separate chips with a hairline; many of them wrap onto the next line */
.tglc[data-variant="buttons"] .tglc__item { box-shadow: inset 0 0 0 0.5px var(--tglc-line); }

/* Tray: a compact light-gray track; pressed items are raised in white */
.tglc[data-variant="tray"] {
  flex-wrap: nowrap;
  gap: 0;
  padding: var(--tglc-pad);
  overflow-x: auto;
  border-radius: calc(var(--tglc-r) + var(--tglc-pad));
  background: var(--tglc-track);
  scrollbar-width: none;
}
.tglc[data-variant="tray"]::-webkit-scrollbar { display: none; }
.tglc[data-variant="tray"] .tglc__item { --tglc-h-in: calc(var(--tglc-h) - var(--tglc-pad) * 2); height: var(--tglc-h-in); min-width: var(--tglc-h-in); }
.tglc[data-variant="tray"] .tglc__item[data-icon-only] { width: var(--tglc-h-in); }
.tglc[data-variant="tray"] .tglc__item::before { background: var(--tglc-card); box-shadow: var(--tglc-card-shadow); }
.tglc[data-variant="tray"] .tglc__item:focus-visible { outline-offset: -2px; }
@media (hover: hover) {
  .tglc[data-variant="tray"] .tglc__item:not([aria-pressed="true"]):not(:disabled):hover { background-color: transparent; }
}

/* Touch screens: every item at least 36px tall */
@media (pointer: coarse) {
  .tglc[data-size] { --tglc-h: 36px; }
  .tglc[data-size="lg"] { --tglc-h: 40px; }
  .tglc[data-variant="tray"][data-size] { --tglc-h: 40px; }
}
@media (prefers-reduced-motion: reduce) {
  .tglc__item, .tglc__item::before, .tglc__icon { transition: none; }
  .tglc__item:active:not(:disabled) { transform: none; }
}
</style>
