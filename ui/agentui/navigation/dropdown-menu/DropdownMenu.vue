<script lang="ts">
/** Spread these on the trigger: they wire up its name, state and the click */
export interface DropdownMenuTriggerProps {
  'id': string
  'aria-haspopup': 'menu'
  'aria-expanded': boolean
  'aria-controls'?: string
  'onClick': (event?: { detail?: number }) => void
}

type Start = 'first' | 'last' | 'menu'
</script>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, useId, watch } from 'vue'
import { portalTargetInjectionKey } from '@nuxt/ui/composables'
import DropdownMenuLevel from './DropdownMenuLevel.vue'
import { focusRow, hideLayer, itemsOf, menuFrameKey, place, refocus, showLayer, triggerOf, type DropdownMenuItem, type FocusBack } from './menu'

const props = withDefaults(defineProps<{
  items: DropdownMenuItem[]
  /** start: the menu's left edge on the trigger's · end: the right edges line up */
  align?: 'start' | 'end'
  /** Where it opens; it flips when there is no room */
  side?: 'bottom' | 'top'
  /** A small heading above the items – it also names the menu */
  title?: string
  /** Controlled open state, for v-model:open */
  open?: boolean
  defaultOpen?: boolean
  /** Classes on the menu panel itself (class goes on the wrapper around trigger and menu) */
  menuClass?: string
  /** The menu's width – by default it fits its items (at least 168px) */
  width?: number | string
  /** Shown when there are no items */
  empty?: string
  /** Names the menu when there is no title */
  ariaLabel?: string
  /** Where a pointer click puts the focus: on the menu, or on the checked (else first) item, highlighted as with the keys */
  clickFocus?: 'menu' | 'item'
}>(), { align: 'start', side: 'bottom', open: undefined, defaultOpen: false, empty: 'Nothing here yet', clickFocus: 'menu' })
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
defineSlots<{
  /** Draws the trigger – spread triggerProps on it, or call toggle yourself */
  trigger: (props: { open: boolean, toggle: (event?: { detail?: number }) => void, triggerProps: DropdownMenuTriggerProps }) => unknown
  /** Anything above the items, e.g. who is signed in */
  header?: () => unknown
  empty?: () => unknown
}>()

const uid = useId()
const triggerId = `${uid}-trigger`
const menuId = `${uid}-menu`
const titleId = `${uid}-title`

const own = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? own.value)
const anchor = shallowRef<HTMLElement>()
const panel = shallowRef<HTMLElement>()
// Where the focus goes when it opens; open from the start (a demo, a restored view) leaves the focus alone
let start: Start = 'first'
let wasClosed = !isOpen.value
const label = ref<string>(triggerId)
const list = computed(() => (Array.isArray(props.items) ? props.items.filter(Boolean) : []))

function setOpen(next: boolean) {
  if (next === isOpen.value) return
  if (props.open === undefined) own.value = next
  emit('update:open', next)
}
const trig = () => triggerOf(anchor.value, panel.value)
/** focusBack: after the pick (unless the pick moved the focus) · "now": Escape and Tab – Tab then moves on from the trigger */
function close(focusBack: FocusBack) {
  if (focusBack === 'now') trig()?.focus({ preventScroll: true })
  setOpen(false)
  if (focusBack === true) refocus(trig())
}
function toggle(event?: { detail?: number }) {
  // A pointer click opens it with the focus on the menu itself; Enter, Space or a call from code on the first item
  start = event?.detail ? 'menu' : 'first'
  setOpen(!isOpen.value)
}

// A trigger that doesn't spread triggerProps still gets a name to point at and says it opens a menu
onMounted(() => {
  const t = trig()
  if (!t) return
  if (!t.id) t.id = triggerId
  if (!t.hasAttribute('aria-haspopup')) t.setAttribute('aria-haspopup', 'menu')
  label.value = t.id
})

/* Into the top layer next to the trigger; it follows on scroll and resize. A press anywhere else closes it */
let detach: (() => void) | undefined
function attach() {
  const el = panel.value
  if (!el) return
  if (!frame.value) showLayer(el)
  const update = () => anchor.value && place(el, anchor.value.getBoundingClientRect(), props.side, props.align, 6, frame.value)
  update()
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
  ro?.observe(el)
  const down = (e: PointerEvent) => {
    if (!anchor.value?.contains(e.target as Node) && !el.contains(e.target as Node)) close(false)
  }
  document.addEventListener('pointerdown', down, true)

  // The focus moves in: onto the checked item (or the first, or the last after ↑), or onto the menu after a click
  const menu = el.querySelector<HTMLElement>(':scope > .dmc__list')
  if (menu && wasClosed) {
    if (start === 'menu' && props.clickFocus !== 'item') menu.focus({ preventScroll: true })
    else {
      const rows = itemsOf(menu)
      const checked = rows.find(r => r.getAttribute('aria-checked') === 'true')
      focusRow((start === 'last' ? rows[rows.length - 1] : (checked ?? rows[0])) ?? menu)
    }
  }
  wasClosed = false

  detach = () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('scroll', update, true)
    document.removeEventListener('pointerdown', down, true)
    ro?.disconnect()
    hideLayer(el)
    detach = undefined
  }
}
watch(isOpen, (o) => {
  detach?.()
  if (o) nextTick(attach)
  else wasClosed = true
})
watch(() => [props.side, props.align], () => {
  if (!isOpen.value) return
  detach?.()
  nextTick(attach)
})
// The panel only renders in the browser, where the top layer exists
const mounted = ref(false)
// Nuxt UI's portal target (e.g. a scaled stage): the panel teleports there and scales with it, else the top layer
const portal = inject(portalTargetInjectionKey, undefined)
const frame = computed<HTMLElement | null>(() => {
  if (!mounted.value) return null
  const to = portal?.value
  if (to instanceof HTMLElement) return to
  return typeof to === 'string' && to !== 'body' ? document.querySelector<HTMLElement>(to) : null
})
provide(menuFrameKey, frame)
onMounted(() => {
  mounted.value = true
  // Open from the start: placed, but the focus stays where it is
  if (isOpen.value) {
    wasClosed = false
    nextTick(attach)
  }
})
onBeforeUnmount(() => detach?.())

// ↓ or ↑ on the closed trigger opens it, like Enter and Space do
function onKeydown(e: KeyboardEvent) {
  if (isOpen.value || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || panel.value?.contains(e.target as Node)) return
  e.preventDefault()
  start = e.key === 'ArrowUp' ? 'last' : 'first'
  setOpen(true)
}
// Tabbing away from the trigger and its menu closes it
function onFocusout(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  if (isOpen.value && to && !anchor.value?.contains(to) && !panel.value?.contains(to)) close(false)
}

const triggerProps = computed<DropdownMenuTriggerProps>(() => ({
  'id': triggerId,
  'aria-haspopup': 'menu',
  'aria-expanded': isOpen.value,
  'aria-controls': isOpen.value ? menuId : undefined,
  'onClick': toggle,
}))

const panelStyle = computed(() =>
  props.width != null ? { width: typeof props.width === 'number' ? `${props.width}px` : props.width, maxWidth: 'calc(100vw - 16px)' } : undefined,
)

defineExpose({ toggle, close: () => close(false) })
</script>

<template>
  <span ref="anchor" class="dmc" @keydown="onKeydown" @focusout="onFocusout">
    <slot name="trigger" :open="isOpen" :toggle="toggle" :trigger-props="triggerProps" />
    <Teleport :to="frame ?? 'body'" :disabled="!frame">
    <div
      v-if="isOpen && mounted"
      ref="panel"
      class="dmc__panel"
      :class="menuClass"
      :popover="frame ? undefined : 'manual'"
      :data-side="side"
      :data-align="align"
      :style="panelStyle"
      v-on="frame ? { keydown: onKeydown, focusout: onFocusout } : {}"
    >
      <slot name="header" />
      <span v-if="title" :id="titleId" class="dmc__title">{{ title }}</span>
      <DropdownMenuLevel
        :id="menuId"
        :items="list"
        :empty="empty"
        :labelled-by="title ? titleId : ariaLabel ? undefined : label"
        :label="title ? undefined : ariaLabel"
        :on-pick="() => close(true)"
        :on-close="close"
      >
        <template v-if="$slots.empty" #empty>
          <slot name="empty" />
        </template>
      </DropdownMenuLevel>
    </div>
    </Teleport>
  </span>
</template>

<style>
/* Colors and motion as variables – override them on .dmc (and on a panel teleported out of it) */
.dmc,
.dmc__panel:not(.dmc *) {
  --dmc-surface: #fff;
  --dmc-ink: rgba(0, 0, 0, 0.88);
  --dmc-text: rgba(0, 0, 0, 0.61);
  --dmc-icon: rgba(0, 0, 0, 0.45);
  --dmc-faint: rgba(0, 0, 0, 0.27);
  --dmc-line: rgba(0, 0, 0, 0.06);
  --dmc-glow: rgba(0, 0, 0, 0.035);
  --dmc-danger: #f04438;
  --dmc-danger-glow: color-mix(in srgb, #f04438 8%, transparent);
  --dmc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --dmc-focus: rgba(0, 96, 226, 0.7);
  --dmc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --dmc-radius: 12px;
  --dmc-row-radius: 8px;
}
.dmc {
  position: relative;
  display: inline-flex;
  min-width: 0;
}
.dark .dmc,
.dark .dmc__panel:not(.dmc *) {
  --dmc-surface: #1b1b1e;
  --dmc-ink: rgba(255, 255, 255, 0.9);
  --dmc-text: rgba(255, 255, 255, 0.62);
  --dmc-icon: rgba(255, 255, 255, 0.45);
  --dmc-faint: rgba(255, 255, 255, 0.28);
  --dmc-line: rgba(255, 255, 255, 0.08);
  --dmc-glow: rgba(255, 255, 255, 0.06);
  --dmc-danger: #ff6b5f;
  --dmc-danger-glow: color-mix(in srgb, #ff6b5f 14%, transparent);
  --dmc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --dmc-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}

/* The menu: a white card in the top layer, a 0.5px edge and a soft drop */
.dmc__panel {
  position: fixed;
  inset: auto;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 168px;
  /* Fits its content up to 320px – long items shorten with … instead of stretching it; the width prop lifts the cap */
  max-width: min(320px, calc(100vw - 16px));
  max-height: calc(100dvh - 16px);
  margin: 0;
  padding: 4px;
  border: 0;
  border-radius: var(--dmc-radius);
  background: var(--dmc-surface);
  box-shadow: var(--dmc-shadow);
  color: var(--dmc-ink);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  text-align: start;
  overflow: visible;
  -webkit-font-smoothing: antialiased;
  transform-origin: top left;
  animation: dmc-in 220ms var(--dmc-ease) backwards;
}
.dmc__panel::backdrop { display: none; }
.dmc__panel[data-align="end"] { transform-origin: top right; }
.dmc__panel[data-side="top"] { transform-origin: bottom left; animation-name: dmc-in-up; }
.dmc__panel[data-side="top"][data-align="end"] { transform-origin: bottom right; }
.dmc__panel[data-side="right"] { transform-origin: top left; animation-name: dmc-in-side; animation-duration: 160ms; }
.dmc__panel[data-side="left"] { transform-origin: top right; animation-name: dmc-in-side; animation-duration: 160ms; }

.dmc__title { display: block; flex: none; padding: 6px 10px 4px; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--dmc-faint); }

/* The rows; a long menu scrolls inside the card */
.dmc__list {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 1px;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.dmc__list:focus { outline: none; }

/* One soft highlight that glides between the rows */
.dmc__glow {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  border-radius: var(--dmc-row-radius);
  background: var(--dmc-glow);
  pointer-events: none;
  transition: transform 180ms var(--dmc-ease), height 180ms var(--dmc-ease), background-color 120ms ease;
}
.dmc__glow[data-danger] { background: var(--dmc-danger-glow); }

.dmc__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  box-sizing: border-box;
  min-width: 0;
  min-height: 32px;
  padding: 0 10px;
  border-radius: var(--dmc-row-radius);
  color: var(--dmc-text);
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: color 120ms ease;
}
.dmc__item[data-rich] { min-height: 44px; padding: 6px 10px; }
.dmc__item:focus { outline: none; color: var(--dmc-ink); }
.dmc__item:focus-visible { outline: 2px solid var(--dmc-focus); outline-offset: -2px; }
/* The item whose submenu is open keeps a highlight while the focus is in the submenu */
.dmc__item[data-open] { color: var(--dmc-ink); }
.dmc__item[data-open]:not(:focus) { background: var(--dmc-glow); }
.dmc__item[aria-checked="true"] { color: var(--dmc-ink); font-weight: 500; }
.dmc__item[data-danger], .dmc__item[data-danger]:focus { color: var(--dmc-danger); }
.dmc__item[aria-disabled="true"] { color: var(--dmc-faint); cursor: default; }

.dmc__icon { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--dmc-icon); transition: color 120ms ease; }
.dmc__icon > svg, .dmc__icon > .iconify { display: block; width: 15px; height: 15px; }
.dmc__icon[data-logo] > svg, .dmc__icon[data-logo] > img { width: 14px; height: 14px; }
.dmc__item:focus .dmc__icon:not([data-logo]), .dmc__item[data-open] .dmc__icon:not([data-logo]) { color: var(--dmc-ink); }
.dmc__item[data-danger] .dmc__icon { color: var(--dmc-danger); }
.dmc__item[aria-disabled="true"] .dmc__icon { opacity: 0.5; color: var(--dmc-icon); }

/* Long names stay on one line – the full name on hover */
.dmc__label { display: grid; flex: 1; gap: 1px; min-width: 0; }
.dmc__text, .dmc__desc { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dmc__desc { font-size: 12px; line-height: 16px; font-weight: 400; color: var(--dmc-faint); }

.dmc__kbd { flex: none; padding-left: 16px; font: inherit; font-size: 12px; font-weight: 400; letter-spacing: 0.04em; color: var(--dmc-faint); }
.dmc__more, .dmc__check { display: grid; flex: none; place-items: center; width: 14px; height: 14px; }
.dmc__more { color: var(--dmc-faint); }
.dmc__check { color: var(--dmc-ink); }
.dmc__more > .iconify, .dmc__check > svg { display: block; width: 14px; height: 14px; }
.dmc__tick { stroke-dasharray: 1; animation: dmc-draw 280ms 40ms var(--dmc-ease) backwards; }

.dmc__sep { display: block; height: 1px; margin: 4px 6px; background: var(--dmc-line); }
.dmc__empty { display: block; padding: 6px 8px; color: var(--dmc-faint); }

@keyframes dmc-in { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
@keyframes dmc-in-up { from { opacity: 0; transform: scale(0.96) translateY(4px); } }
@keyframes dmc-in-side { from { opacity: 0; transform: scale(0.98); } }
@keyframes dmc-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }

/* Touch screens: rows a finger can hit */
@media (pointer: coarse) {
  .dmc__item { min-height: 40px; }
  .dmc__item[data-rich] { min-height: 48px; }
}
@media (prefers-reduced-motion: reduce) {
  .dmc__panel, .dmc__tick { animation-duration: 1ms; }
  .dmc__glow, .dmc__item, .dmc__icon { transition-duration: 1ms; }
}
</style>
