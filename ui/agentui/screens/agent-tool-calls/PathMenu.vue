<script lang="ts">
export interface PathMenuItem {
  id: string
  label: string
  sub?: string
  icon?: string
  checked?: boolean
  /** Draws a line above it */
  divided?: boolean
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

const props = defineProps<{
  items: PathMenuItem[]
  /** Accessible name of the trigger */
  label: string
  /** Text on the trigger */
  text: string
  width?: number
}>()
const emit = defineEmits<{ select: [id: string] }>()
defineSlots<{ default?: () => unknown }>()

const uid = useId()
const open = ref(false)
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()

function items() {
  return [...(menu.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
}
function show(focusLast = false) {
  open.value = true
  nextTick(() => {
    const list = items()
    const checked = list.findIndex(el => el.getAttribute('aria-checked') === 'true')
    list[focusLast ? list.length - 1 : Math.max(0, checked)]?.focus()
  })
}
function hide(refocus = true) {
  open.value = false
  if (refocus) trigger.value?.focus()
}
function pick(id: string) {
  emit('select', id)
  hide()
}
function onTriggerKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    show(e.key === 'ArrowUp')
  }
}
function onMenuKey(e: KeyboardEvent) {
  const list = items()
  const i = list.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus()
  }
  else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    list[e.key === 'Home' ? 0 : list.length - 1]?.focus()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    hide()
  }
  else if (e.key === 'Tab') {
    hide(false)
  }
}
function outside(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) hide(false)
}
watch(open, (v) => {
  if (v) document.addEventListener('pointerdown', outside, true)
  else document.removeEventListener('pointerdown', outside, true)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside, true))
</script>

<template>
  <span ref="root" class="relative flex">
    <button
      :id="`${uid}-t`"
      ref="trigger"
      type="button"
      class="atc-crumb flex h-7 items-center gap-1.5 rounded-md px-2 font-medium text-(--as-ink)"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? `${uid}-m` : undefined"
      :aria-label="`${label} ${text}`"
      :title="text"
      @click="open ? hide() : show()"
      @keydown="onTriggerKey"
    >
      <span class="max-w-40 truncate" dir="auto">{{ text }}</span>
      <slot />
      <UIcon name="i-hugeicons-arrow-down-01" class="size-3 shrink-0 text-(--as-faint)" />
    </button>
    <div
      v-if="open"
      :id="`${uid}-m`"
      ref="menu"
      class="atc-menu absolute top-full left-0 z-30 mt-1.5 grid p-1"
      role="menu"
      :aria-labelledby="`${uid}-t`"
      :style="{ width: `${width ?? 240}px` }"
      @keydown="onMenuKey"
    >
      <template v-for="it in props.items" :key="it.id">
        <div v-if="it.divided" class="mx-2 my-1 h-px bg-(--as-line)" role="separator" />
        <button
          type="button"
          :role="it.checked === undefined ? 'menuitem' : 'menuitemradio'"
          :aria-checked="it.checked === undefined ? undefined : it.checked"
          tabindex="-1"
          class="atc-menu__item flex min-h-8 items-center gap-2.5 rounded-md px-2 py-1 text-left"
          @click="pick(it.id)"
        >
          <UIcon v-if="it.icon" :name="it.icon" class="size-3.5 shrink-0 text-(--as-muted)" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-[13px]/[18px] text-(--as-ink)">{{ it.label }}</span>
            <span v-if="it.sub" class="truncate text-xs/4 text-(--as-muted)">{{ it.sub }}</span>
          </span>
          <UIcon v-if="it.checked" name="i-hugeicons-tick-02" class="atc-menu__tick size-3.5 shrink-0 text-(--as-ink)" />
        </button>
      </template>
    </div>
  </span>
</template>

<style>
.atc-crumb:hover,
.atc-crumb[aria-expanded='true'] { background: var(--as-chip-hover); }
.atc-crumb:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.atc-menu {
  transform-origin: top left;
  animation: atc-menu-in 220ms cubic-bezier(0.22, 1, 0.36, 1);
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 8px 24px rgba(0, 0, 0, 0.14);
}
@keyframes atc-menu-in { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
/* The icon is a mask, so a wipe stands in for drawing the stroke */
.atc-menu__tick { animation: atc-menu-tick 280ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes atc-menu-tick { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
.atc-crumb { transition: background-color 120ms ease; }
@media (prefers-reduced-motion: reduce) {
  .atc-menu, .atc-menu__tick { animation: none; }
}
.atc-menu__item { outline: none; }
.atc-menu__item:hover,
.atc-menu__item:focus-visible { background: var(--as-select); }
</style>
