<script lang="ts">
export interface BrMenuItem {
  value: string
  label: string
  icon?: string
  /** A second, muted line */
  desc?: string
  /** radio and check items show a tick when checked */
  kind?: 'radio' | 'check' | 'item'
  checked?: boolean
  /** Draw a line above this item */
  sep?: boolean
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'

// A menu drawn in place (no portal), so it scales with the screen around it
const props = withDefaults(defineProps<{
  items: BrMenuItem[]
  /** Accessible name, and the muted heading when `heading` is set */
  label: string
  heading?: boolean
  align?: 'start' | 'end'
}>(), { align: 'start' })
const emit = defineEmits<{ select: [value: string] }>()

const id = useId()
const open = ref(false)
const root = useTemplateRef<HTMLElement>('root')
const items = () => [...(root.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]

async function show() {
  open.value = true
  await nextTick()
  const list = items()
  ;(list.find(el => el.getAttribute('aria-checked') === 'true') ?? list[0])?.focus()
}
function hide(focus = true) {
  open.value = false
  if (focus) root.value?.querySelector<HTMLElement>('[aria-haspopup]')?.focus()
}
function toggle() {
  if (open.value) hide()
  else show()
}
function pick(item: BrMenuItem) {
  emit('select', item.value)
  if (item.kind !== 'check') hide()
}
function onKey(e: KeyboardEvent) {
  const list = items()
  const i = list.indexOf(document.activeElement as HTMLElement)
  const to = e.key === 'ArrowDown' ? (i + 1) % list.length : e.key === 'ArrowUp' ? (i - 1 + list.length) % list.length : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1
  if (to >= 0) {
    e.preventDefault()
    list[to]?.focus()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    hide()
  }
  else if (e.key === 'Tab') hide(false)
}
function onTriggerKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' && !open.value) {
    e.preventDefault()
    show()
  }
}
function onPointer(e: PointerEvent) {
  if (open.value && !root.value?.contains(e.target as Node)) hide(false)
}
onMounted(() => document.addEventListener('pointerdown', onPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointer))
</script>

<template>
  <span ref="root" class="relative flex" @keydown.capture="open || onTriggerKey($event)">
    <slot :open="open" :toggle="toggle" :attrs="{ 'aria-haspopup': 'menu' as const, 'aria-expanded': open, 'aria-controls': open ? `${id}-menu` : undefined }" />
    <Transition name="br-pop">
      <div
        v-if="open"
        :id="`${id}-menu`"
        class="br-menu"
        :data-align="align"
        role="menu"
        :aria-label="label"
        @keydown="onKey"
      >
        <p v-if="heading" class="br-menu__head" aria-hidden="true">
          {{ label }}
        </p>
        <template v-for="item in props.items" :key="item.value">
          <span v-if="item.sep" class="br-menu__sep" role="separator" />
          <button
            type="button"
            :role="item.kind === 'radio' ? 'menuitemradio' : item.kind === 'check' ? 'menuitemcheckbox' : 'menuitem'"
            :aria-checked="item.kind && item.kind !== 'item' ? !!item.checked : undefined"
            tabindex="-1"
            class="br-menu__item"
            :data-rich="item.desc ? '' : undefined"
            @click="pick(item)"
          >
            <UIcon v-if="item.icon" :name="item.icon" class="br-menu__icon" />
            <span class="min-w-0 flex-1">
              <span class="block truncate" :title="item.label">{{ item.label }}</span>
              <span v-if="item.desc" class="br-menu__desc">{{ item.desc }}</span>
            </span>
            <UIcon v-if="item.checked" name="i-hugeicons-tick-02" class="br-menu__check" />
          </button>
        </template>
      </div>
    </Transition>
  </span>
</template>

<style>
.br-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  display: grid;
  width: max-content;
  min-width: 244px;
  padding: 4px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 12px 32px -8px rgba(0, 0, 0, 0.22);
  transform-origin: top left;
}
.br-menu[data-align="end"] {
  right: 0;
  left: auto;
  min-width: 200px;
  transform-origin: top right;
}
.br-menu__head {
  padding: 4px 10px;
  color: var(--as-faint);
  font-size: 12px;
}
.br-menu__item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 33px;
  padding: 6px 10px;
  border-radius: 6px;
  color: var(--as-ink);
  text-align: left;
}
.br-menu__item[data-rich] {
  padding: 8px 10px;
}
.br-menu__item:hover,
.br-menu__item:focus {
  background: var(--as-chip);
}
.as-root .br-menu__item:focus-visible {
  outline: none;
}
.br-menu__icon {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--as-muted);
}
.br-menu__desc {
  display: block;
  color: var(--as-faint);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}
.br-menu__check {
  flex: none;
  width: 14px;
  height: 14px;
}
.br-menu__sep {
  height: 0.5px;
  margin: 4px 6px;
  background: var(--as-line-strong);
}
.br-pop-enter-active,
.br-pop-leave-active {
  transition: opacity 0.16s ease, transform 0.2s var(--as-ease);
}
.br-pop-enter-from,
.br-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}
@media (prefers-reduced-motion: reduce) {
  .br-pop-enter-active,
  .br-pop-leave-active {
    transition: none;
  }
}
</style>
