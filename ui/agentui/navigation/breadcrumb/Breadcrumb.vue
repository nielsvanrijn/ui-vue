<script lang="ts">
/** A label may take at most this many px before it shortens with … */
const CAP = 200

/** The width the crumbs want: each at its full name, but no more than CAP per label */
function need(ol: HTMLElement) {
  let sum = 0
  for (const li of Array.from(ol.children) as HTMLElement[]) {
    const label = li.querySelector<HTMLElement>('[data-label]')
    const box = li.getBoundingClientRect().width
    sum += label ? box - label.getBoundingClientRect().width + Math.min(label.scrollWidth, CAP) : box
  }
  return sum
}

/** The full name as a tooltip – only while it is cut short */
function fullTitle(event: PointerEvent, label: string) {
  const el = event.currentTarget as HTMLElement
  const text = el.querySelector<HTMLElement>('[data-label]')
  if (!text) return
  if (text.scrollWidth > text.clientWidth + 1) el.title = label
  else el.removeAttribute('title')
}

/** Under the button, or above it when there is no room; pushed inside the window */
function place(el: HTMLElement, r: DOMRect) {
  const pad = 8
  const gap = 6
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  el.style.maxHeight = ''
  const w = el.offsetWidth
  const h = el.offsetHeight
  const below = vh - r.bottom - gap - pad
  const above = r.top - gap - pad
  const down = below >= h || below >= above
  const fit = Math.max(120, Math.min(h, down ? below : above))
  const rtl = getComputedStyle(el).direction === 'rtl'
  let left = rtl ? r.right - w : r.left - 4
  left = Math.min(Math.max(pad, left), vw - pad - w)
  el.style.top = `${Math.round(down ? r.bottom + gap : r.top - gap - fit)}px`
  el.style.left = `${Math.round(left)}px`
  if (h > fit) el.style.maxHeight = `${fit}px`
  el.dataset.side = down ? 'bottom' : 'top'
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId, watch } from 'vue'

export interface BreadcrumbItem {
  label: string
  /** Makes the crumb a link */
  href?: string
  /** Makes the crumb a button when there is no href – or runs before a link navigates (e.g. a router's navigate) */
  onClick?: (event: MouseEvent) => void
  /** Iconify name for a 14px glyph before the label */
  icon?: string
}

export interface BreadcrumbProps {
  /** From the top down; the last one is the page you are on */
  items: BreadcrumbItem[]
  /** What sits between the crumbs; the `separator` slot overrides it */
  separator?: 'slash' | 'chevron'
  /** The most crumbs shown before the middle folds into … (the first and the last ones stay) */
  maxItems?: number
  /** Names the navigation landmark */
  ariaLabel?: string
}

const props = withDefaults(defineProps<BreadcrumbProps>(), {
  separator: 'slash',
  maxItems: 4,
  ariaLabel: 'Breadcrumb',
})
defineSlots<{ separator?: () => unknown }>()

const list = ref<HTMLOListElement>()
const n = computed(() => props.items.length)
// Folded by count: everything past maxItems, taken from just after the first crumb
const byCount = computed(() => (n.value > Math.max(2, props.maxItems) ? n.value - Math.max(2, props.maxItems) : 0))
// Folded by width: one more each time the row doesn't fit, until only the first and the current are left
const extra = ref(0)
watch(() => props.items.map(i => i.label).join('\u0000') + `|${props.maxItems}`, () => (extra.value = 0))
const hidden = computed(() => Math.min(Math.max(0, n.value - 2), byCount.value + extra.value))
const folded = computed(() => props.items.slice(1, 1 + hidden.value))
const tight = computed(() => hidden.value >= n.value - 2 && n.value > 2)

type CrumbNode = { kind: 'sep', key: string } | { kind: 'more', key: string } | { kind: 'crumb', key: string, item: BreadcrumbItem, current: boolean }
const nodes = computed(() => {
  const out: CrumbNode[] = []
  props.items.forEach((item, i) => {
    if (i > 0 && i <= hidden.value) {
      if (i === 1) out.push({ kind: 'sep', key: 's-more' }, { kind: 'more', key: 'more' })
      return
    }
    if (i > 0) out.push({ kind: 'sep', key: `s-${i}` })
    out.push({ kind: 'crumb', key: `${i}-${item.label}`, item, current: i === n.value - 1 })
  })
  return out
})

// Still too tight for every crumb at a readable width – fold one more (runs before paint)
function check() {
  const ol = list.value
  if (!ol || hidden.value >= n.value - 2) return
  if (need(ol) > ol.clientWidth + 1) extra.value++
}
onUpdated(check)

// A narrower or wider row starts over from the folding by count
let ro: ResizeObserver | undefined
onMounted(() => {
  check()
  const ol = list.value
  if (!ol || typeof ResizeObserver === 'undefined') return
  let width = ol.clientWidth
  ro = new ResizeObserver(() => {
    if (Math.abs(ol.clientWidth - width) < 1) return
    width = ol.clientWidth
    extra.value = 0
    nextTick(check)
  })
  ro.observe(ol)
})

/* ---------- The folded crumbs: … and its menu ---------- */

const uid = useId()
const open = ref(false)
const moreButton = ref<HTMLButtonElement>()
const panel = ref<HTMLDivElement>()
// Function refs: both live inside the crumbs' v-for, where a string ref would collect an array
function setMoreButton(el: unknown) {
  moreButton.value = (el as HTMLButtonElement | null) ?? undefined
}
function setPanel(el: unknown) {
  panel.value = (el as HTMLDivElement | null) ?? undefined
}
const rows = () => Array.from(panel.value?.querySelectorAll<HTMLElement>('[role=\'menuitem\']') ?? [])

function close(refocus: boolean) {
  open.value = false
  if (refocus) moreButton.value?.focus({ preventScroll: true })
}
// Folding changes can drop the … while its menu is open
watch(hidden, h => h === 0 && (open.value = false))

let cleanup: (() => void) | undefined
function onDown(e: PointerEvent) {
  const t = e.target as Node
  if (!panel.value?.contains(t) && !moreButton.value?.contains(t)) open.value = false
}
// Into the top layer under the button; the first row takes the focus
watch(open, async (isOpen) => {
  cleanup?.()
  cleanup = undefined
  if (!isOpen) return
  // The panel's function ref is set while patching, so wait for it
  await nextTick()
  if (!open.value) return
  const el = panel.value
  const b = moreButton.value
  if (!el || !b) return
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
  const update = () => place(el, b.getBoundingClientRect())
  update()
  rows()[0]?.focus({ preventScroll: true })
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  document.addEventListener('pointerdown', onDown, true)
  cleanup = () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('scroll', update, true)
    document.removeEventListener('pointerdown', onDown, true)
  }
}, { flush: 'post' })
onBeforeUnmount(() => {
  cleanup?.()
  ro?.disconnect()
})

function onMenuKey(e: KeyboardEvent) {
  const all = rows()
  const at = all.indexOf(document.activeElement as HTMLElement)
  const go = (i: number) => all[(i + all.length) % all.length]?.focus()
  if (e.key === 'ArrowDown') go(at + 1)
  else if (e.key === 'ArrowUp') go(at - 1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(all.length - 1)
  else if (e.key === 'Escape') close(true)
  else if (e.key === 'Tab') {
    open.value = false
    return
  }
  else return
  e.preventDefault()
  e.stopPropagation()
}

function onMoreKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' && !open.value) {
    e.preventDefault()
    open.value = true
  }
}

function pick(item: BreadcrumbItem, e: MouseEvent) {
  item.onClick?.(e)
  close(!item.href)
}
</script>

<template>
  <nav v-if="n > 0" :aria-label="ariaLabel" class="bcr" :data-tight="tight || undefined">
    <ol ref="list" class="bcr-list">
      <template v-for="node in nodes" :key="node.key">
        <li v-if="node.kind === 'sep'" class="bcr-sep" role="presentation" aria-hidden="true">
          <slot name="separator">
            <template v-if="separator === 'slash'">
              /
            </template>
            <!-- Icons: Hugeicons Free (MIT, © Hugeicons, hugeicons.com) -->
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">
              <path d="M9 6s6 4.42 6 6-6 6-6 6" />
            </svg>
          </slot>
        </li>

        <li v-else-if="node.kind === 'more'" class="bcr-item">
          <button
            :ref="setMoreButton"
            type="button"
            class="bcr-more"
            :aria-label="folded.length === 1 ? 'Show 1 more crumb' : `Show ${folded.length} more crumbs`"
            aria-haspopup="menu"
            :aria-expanded="open"
            :aria-controls="open ? `${uid}-menu` : undefined"
            :title="folded.map(i => i.label).join(' / ')"
            @click="open = !open"
            @keydown="onMoreKey"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">
              <path d="M6 12.5V12m12 .5V12m-6 .5V12m-5 .5a1 1 0 1 0-2 0 1 1 0 0 0 2 0Zm12 0a1 1 0 1 0-2 0 1 1 0 0 0 2 0Zm-6 0a1 1 0 1 0-2 0 1 1 0 0 0 2 0Z" />
            </svg>
          </button>
          <div
            v-if="open"
            :id="`${uid}-menu`"
            :ref="setPanel"
            class="bcr-menu"
            role="menu"
            aria-label="More crumbs"
            popover="manual"
            @keydown="onMenuKey"
          >
            <component
              :is="item.href ? 'a' : 'button'"
              v-for="(item, i) in folded"
              :key="i"
              role="menuitem"
              tabindex="-1"
              class="bcr-menu-item"
              :style="{ '--depth': Math.min(i, 3) }"
              :href="item.href"
              :type="item.href ? undefined : 'button'"
              :title="item.label"
              :aria-disabled="!item.href && !item.onClick ? true : undefined"
              @click="(item.href || item.onClick) && pick(item, $event)"
            >
              <span class="bcr-menu-icon" aria-hidden="true">
                <UIcon v-if="item.icon" :name="item.icon" mode="svg" />
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">
                  <path d="M19 15h-7c-3.77 0-5.66 0-6.83-1.17C4 12.66 4 10.77 4 7V4" />
                  <path d="M15 20s5-3.68 5-5-5-5-5-5" />
                </svg>
              </span>
              <span class="bcr-menu-label" dir="auto">{{ item.label }}</span>
            </component>
          </div>
        </li>

        <li v-else class="bcr-item" :data-current="node.current || undefined">
          <component
            :is="node.current ? 'span' : node.item.href ? 'a' : node.item.onClick ? 'button' : 'span'"
            :class="node.current ? 'bcr-current' : 'bcr-link'"
            :aria-current="node.current ? 'page' : undefined"
            :href="!node.current ? node.item.href : undefined"
            :type="!node.current && !node.item.href && node.item.onClick ? 'button' : undefined"
            :data-static="!node.current && !node.item.href && !node.item.onClick ? '' : undefined"
            @click="!node.current && node.item.onClick?.($event)"
            @pointerenter="fullTitle($event, node.item.label)"
          >
            <span v-if="node.item.icon" class="bcr-icon" aria-hidden="true">
              <UIcon :name="node.item.icon" mode="svg" />
            </span>
            <span class="bcr-label" data-label dir="auto">{{ node.item.label }}</span>
          </component>
        </li>
      </template>
    </ol>
  </nav>
</template>

<style>
.bcr {
  --bcr-ink: rgba(0, 0, 0, 0.88);
  --bcr-muted: rgba(0, 0, 0, 0.45);
  --bcr-faint: rgba(0, 0, 0, 0.27);
  --bcr-wash: rgba(0, 0, 0, 0.04);
  --bcr-surface: #ffffff;
  --bcr-text: rgba(0, 0, 0, 0.61);
  --bcr-glow: rgba(0, 0, 0, 0.035);
  --bcr-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --bcr-focus: rgba(0, 96, 226, 0.7);
  --bcr-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --bcr-radius: 4px;

  display: block;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--bcr-muted);
  -webkit-font-smoothing: antialiased;
}
.dark .bcr {
  --bcr-ink: rgba(255, 255, 255, 0.9);
  --bcr-muted: rgba(255, 255, 255, 0.45);
  --bcr-faint: rgba(255, 255, 255, 0.28);
  --bcr-wash: rgba(255, 255, 255, 0.06);
  --bcr-surface: #1b1b1e;
  --bcr-text: rgba(255, 255, 255, 0.62);
  --bcr-glow: rgba(255, 255, 255, 0.06);
  --bcr-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --bcr-focus: rgba(77, 141, 255, 0.8);
}
.bcr *, .bcr *::before, .bcr *::after { box-sizing: border-box; }

/* One line; the crumbs shorten before anything wraps */
.bcr-list {
  display: flex;
  align-items: center;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  white-space: nowrap;
}
/* The other crumbs keep their names (capped, and folded into … when the row is short); only the current page shortens */
.bcr-item { display: flex; flex: none; align-items: center; min-width: 0; }
.bcr-item[data-current] { flex: 0 1 auto; }

.bcr-sep {
  display: grid;
  flex: none;
  place-items: center;
  min-width: 20px;
  padding: 0 2px;
  color: var(--bcr-faint);
  user-select: none;
}
.bcr-sep > svg { display: block; width: 12px; height: 12px; }
.bcr-sep > svg:dir(rtl) { transform: scaleX(-1); }

.bcr-link,
.bcr-current {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--bcr-radius);
  background: none;
  font: inherit;
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
}
.bcr-link { cursor: pointer; transition: color 120ms ease; }
.bcr-link[data-static] { cursor: default; }
.bcr-link:not([data-static]):hover { color: var(--bcr-ink); }
.bcr-link:focus-visible,
.bcr-more:focus-visible { outline: 2px solid var(--bcr-focus); outline-offset: 2px; }
.bcr-current { font-weight: 500; color: var(--bcr-ink); cursor: default; animation: bcr-in 260ms var(--bcr-ease) both; }

.bcr-label { min-width: 0; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bcr-current .bcr-label { max-width: none; }
.bcr-icon { display: grid; flex: none; place-items: center; width: 14px; height: 14px; }
.bcr-icon > svg, .bcr-icon > img, .bcr-icon > .iconify { display: block; width: 14px; height: 14px; }

.bcr-more {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 20px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--bcr-radius);
  background: none;
  color: var(--bcr-muted);
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 120ms ease, color 120ms ease;
}
.bcr-more:hover, .bcr-more[aria-expanded="true"] { background: var(--bcr-wash); color: var(--bcr-ink); }
.bcr-more > svg { display: block; width: 16px; height: 16px; }

.bcr-menu {
  position: fixed;
  inset: auto;
  z-index: 1000;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 1px;
  box-sizing: border-box;
  min-width: 168px;
  max-width: min(320px, calc(100vw - 16px));
  max-height: calc(100vh - 16px);
  margin: 0;
  padding: 4px;
  border: 0;
  border-radius: 12px;
  background: var(--bcr-surface);
  box-shadow: var(--bcr-shadow);
  color: var(--bcr-text);
  font-size: 13px;
  line-height: 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-font-smoothing: antialiased;
  transform-origin: top left;
  animation: bcr-menu 220ms var(--bcr-ease) both;
}
.bcr-menu::backdrop { display: none; }
.bcr-menu[data-side="top"] { transform-origin: bottom left; animation-name: bcr-menu-up; }
.bcr-menu-item {
  display: flex;
  align-items: center;
  gap: 9px;
  box-sizing: border-box;
  min-width: 0;
  min-height: 32px;
  margin: 0;
  padding: 0 10px 0 calc(10px + var(--depth, 0) * 12px);
  border: 0;
  border-radius: 8px;
  background: none;
  font: inherit;
  color: inherit;
  text-align: start;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 120ms ease, color 120ms ease;
}
.bcr-menu-item:hover:not([aria-disabled]), .bcr-menu-item:focus { background: var(--bcr-glow); color: var(--bcr-ink); outline: none; }
.bcr-menu-item:focus-visible { outline: 2px solid var(--bcr-focus); outline-offset: -2px; }
.bcr-menu-item[aria-disabled] { cursor: default; }
.bcr-menu-icon { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--bcr-muted); }
.bcr-menu-icon > svg, .bcr-menu-icon > img, .bcr-menu-icon > .iconify { display: block; width: 15px; height: 15px; }
.bcr-menu-icon > svg:dir(rtl) { transform: scaleX(-1); }
.bcr-menu-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }

@keyframes bcr-in { from { opacity: 0; transform: translateX(-4px); } }
@keyframes bcr-menu { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
@keyframes bcr-menu-up { from { opacity: 0; transform: scale(0.96) translateY(4px); } }

/* Touch screens: crumbs and rows a finger can hit, without moving the text */
@media (pointer: coarse) {
  .bcr-link:not([data-static]) { position: relative; }
  .bcr-link:not([data-static])::after { content: ""; position: absolute; inset: -10px -4px; }
  .bcr-more::after { content: ""; position: absolute; inset: -8px -6px; }
  .bcr-menu-item { min-height: 40px; }
}

@media (prefers-reduced-motion: reduce) {
  .bcr-current, .bcr-menu { animation: none; }
  .bcr-link, .bcr-more, .bcr-menu-item { transition-duration: 1ms; }
}
</style>
