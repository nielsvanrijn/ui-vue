<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'
import type { VoiceSettingsItem, VoiceSettingsSection } from './voice-session'

defineProps<{ sections: VoiceSettingsSection[] }>()

const id = useId()
const open = ref(false)
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()

const items = () => [...(menu.value?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? [])]

function show(focus: 'first' | 'last' = 'first') {
  open.value = true
  document.addEventListener('pointerdown', onOutside, true)
  nextTick(() => {
    const list = items()
    ;(focus === 'first' ? list[0] : list[list.length - 1])?.focus()
  })
}
function hide(refocus = true) {
  open.value = false
  document.removeEventListener('pointerdown', onOutside, true)
  if (refocus) trigger.value?.focus()
}
function onOutside(e: Event) {
  if (!root.value?.contains(e.target as Node)) hide(false)
}

function onTriggerKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    show(e.key === 'ArrowDown' ? 'first' : 'last')
  }
}

function onMenuKey(e: KeyboardEvent) {
  const list = items()
  const i = list.indexOf(document.activeElement as HTMLElement)
  const go = (n: number) => list[(n + list.length) % list.length]?.focus()
  if (e.key === 'ArrowDown') go(i + 1)
  else if (e.key === 'ArrowUp') go(i - 1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(list.length - 1)
  else if (e.key === 'Escape') hide()
  else if (e.key === 'Tab') return hide(false)
  else return
  e.preventDefault()
}

function pick(item: VoiceSettingsItem) {
  item.onSelect?.()
  if (item.checked === undefined) hide()
}

onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))
</script>

<template>
  <span ref="root" class="relative">
    <button
      ref="trigger"
      type="button"
      class="vsn-icon-btn grid size-7 place-items-center rounded-md"
      aria-label="Call settings"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? `${id}-menu` : undefined"
      :data-open="open || undefined"
      @click="open ? hide() : show()"
      @keydown="onTriggerKey"
    >
      <UIcon name="i-lucide-settings-2" class="size-4" />
    </button>
    <div
      v-if="open"
      :id="`${id}-menu`"
      ref="menu"
      class="vsn-menu absolute top-[calc(100%+6px)] right-0 z-20 w-[220px] rounded-[10px] p-1"
      role="menu"
      aria-label="Call settings"
      @keydown="onMenuKey"
    >
      <div v-for="(s, si) in sections" :key="si" class="vsn-menu-group" role="group" :aria-label="s.title">
        <div v-if="s.title" class="px-2 pt-1.5 pb-0.5 text-xs/4 text-(--vsn-dimmed)" aria-hidden="true">
          {{ s.title }}
        </div>
        <button
          v-for="item in s.items"
          :key="item.id"
          type="button"
          class="vsn-menu-item flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px]/5 text-(--vsn-ink)"
          :role="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
          :aria-checked="item.checked === undefined ? undefined : item.checked"
          tabindex="-1"
          @click="pick(item)"
        >
          <UIcon v-if="item.icon" :name="item.icon" class="size-4 shrink-0 text-(--vsn-icon)" />
          <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
          <UIcon v-if="item.checked !== undefined" name="i-lucide-check" class="vsn-check size-4 shrink-0" :data-on="item.checked || undefined" />
        </button>
      </div>
    </div>
  </span>
</template>

<style>
.vsn-icon-btn { color: var(--vsn-ink); transition: background-color 160ms, color 160ms; cursor: pointer; }
.vsn-icon-btn:hover, .vsn-icon-btn[data-open] { background: var(--vsn-hover); }
.vsn-icon-btn:focus-visible, .vsn-menu-item:focus-visible { outline: 2px solid var(--vsn-focus); outline-offset: -2px; }
.vsn-icon-btn:focus-visible { outline-offset: 2px; }
.vsn-menu {
  background: var(--vsn-card);
  box-shadow: var(--vsn-menu-shadow);
  animation: vsn-menu 180ms cubic-bezier(0.22, 1, 0.36, 1);
  transform-origin: top right;
}
.vsn-menu-group + .vsn-menu-group { margin-top: 4px; padding-top: 4px; border-top: 1px solid var(--vsn-line); }
.vsn-menu-item { cursor: pointer; transition: background-color 120ms; }
.vsn-menu-item:hover, .vsn-menu-item:focus-visible { background: var(--vsn-hover); }
.vsn-check { opacity: 0; transform: scale(0.6); transition: opacity 140ms, transform 220ms cubic-bezier(0.22, 1, 0.36, 1); }
.vsn-check[data-on] { opacity: 1; transform: none; }
@keyframes vsn-menu { from { opacity: 0; transform: translateY(-4px) scale(0.97); } }
@media (prefers-reduced-motion: reduce) {
  .vsn-menu { animation: none; }
  .vsn-check { transition: none; }
}
</style>
