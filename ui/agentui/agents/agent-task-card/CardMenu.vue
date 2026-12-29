<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'
import type { CardMenuItem } from './fold-card'

// The ⋯ button and its menu; colours and the button's size come from the --cmn-* variables
const props = defineProps<{
  items: CardMenuItem[]
  /** Name of the menu */
  label: string
  /** Name of the ⋯ button */
  buttonLabel?: string
}>()

const menuId = `${useId()}-menu`
const open = ref(false)
const active = ref(0)
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const buttons = computed(() => [...(menu.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])])
useKeepInside(menu, open, { anchor: () => button.value, gap: 4 })

function outside(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) open.value = false
}
watch(open, (now) => {
  if (now) document.addEventListener('pointerdown', outside, true)
  else document.removeEventListener('pointerdown', outside, true)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside, true))

async function show(index = 0) {
  open.value = true
  await nextTick()
  focusItem(index)
}
function focusItem(index: number) {
  const n = props.items.length
  active.value = (index + n) % n
  buttons.value[active.value]?.focus({ preventScroll: true })
}
function close(refocus = true) {
  open.value = false
  if (refocus) button.value?.focus({ preventScroll: true })
}
function pick(item: CardMenuItem) {
  close()
  item.onSelect?.()
}

function onButtonKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  show(e.key === 'ArrowDown' ? 0 : props.items.length - 1)
}
function onMenuKey(e: KeyboardEvent) {
  const moves: Record<string, number> = { ArrowDown: active.value + 1, ArrowUp: active.value - 1, Home: 0, End: props.items.length - 1 }
  if (e.key === 'Escape') close()
  else if (e.key === 'Tab') return close()
  else if (e.key in moves) focusItem(moves[e.key]!)
  else return
  e.preventDefault()
  e.stopPropagation()
}
</script>

<template>
  <span ref="root" class="cmn">
    <button
      ref="button"
      type="button"
      class="cmn-button"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      :aria-label="buttonLabel ?? 'More actions'"
      @click="open ? close() : show()"
      @keydown="onButtonKey"
    >
      <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
        <circle v-for="x in [4, 8, 12]" :key="x" :cx="x" cy="8" r="1.05" />
      </svg>
    </button>
    <Transition name="cmn">
      <div v-if="open" :id="menuId" ref="menu" class="cmn-menu" role="menu" :aria-label="label" @keydown="onMenuKey">
        <button
          v-for="(item, i) in items"
          :key="item.id"
          type="button"
          role="menuitem"
          tabindex="-1"
          class="cmn-item"
          :data-danger="item.danger || undefined"
          :data-active="i === active || undefined"
          @pointermove="i !== active && focusItem(i)"
          @click="pick(item)"
        >
          <UIcon v-if="item.icon" :name="item.icon" class="cmn-icon" />
          <span class="cmn-label" dir="auto">{{ item.label }}</span>
        </button>
      </div>
    </Transition>
  </span>
</template>

<style>
.cmn {
  position: relative;
  display: block;
  flex-shrink: 0;
  width: var(--cmn-size, 28px);
  height: var(--cmn-size, 28px);
}
.cmn-button {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  border-radius: 8px;
  color: var(--cmn-muted);
  cursor: pointer;
  transition: background-color 0.16s, color 0.16s;
}
.cmn-button:hover, .cmn-button[aria-expanded="true"] { background: var(--cmn-hover); }
.cmn-menu {
  position: absolute;
  top: calc(100% + 6px);
  inset-inline-end: 0;
  z-index: 20;
  width: 168px;
  padding: 4px;
  border-radius: 12px;
  background: var(--cmn-bg);
  box-shadow: var(--cmn-shadow);
  transform-origin: 100% 0;
}
.cmn-menu:dir(rtl) { transform-origin: 0 0; }
.cmn-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 30px;
  padding: 0 8px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 20px;
  text-align: start;
  color: var(--cmn-fg);
  cursor: pointer;
}
.cmn-item[data-active] { background: var(--cmn-hover); }
.cmn-item[data-danger] { color: var(--cmn-danger); }
.cmn-item:focus { outline: none; }
.cmn-icon { flex-shrink: 0; width: 14px; height: 14px; color: var(--cmn-muted); }
.cmn-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cmn-button:focus { outline: none; }
.cmn-button:focus-visible { outline: 2px solid var(--cmn-ring); outline-offset: 0; }

.cmn-enter-active { transition: opacity 0.2s cubic-bezier(0.32, 0.72, 0, 1), scale 0.2s cubic-bezier(0.32, 0.72, 0, 1); }
.cmn-leave-active { transition: opacity 0.12s ease-in; }
.cmn-enter-from { opacity: 0; scale: 0.96; }
.cmn-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .cmn-enter-active, .cmn-leave-active { transition: none; }
}
</style>
