<script setup lang="ts">
import { computed, inject, onMounted, onUpdated, ref, useAttrs } from 'vue'
import { clamp, EPS, GROUP, nextPanel, PANEL, prevPanel, shift } from './resizable'

defineProps<{
  /** A small grip on the line, so it reads as draggable */
  withHandle?: boolean
}>()
const attrs = useAttrs()
const group = inject(GROUP, null)
const self = ref<HTMLElement>()
let start: { pos: number, px: number, sizes: number[], sign: number } | null = null
// Sizes to come back to after Enter folded a pane, by pane id
const restore: Record<string, number> = {}
const near = ref<{ before?: string, after?: string }>({})
const active = ref(false)
const horizontal = computed(() => (group?.direction.value ?? 'horizontal') === 'horizontal')

// Which panes it sits between – read from the page, so conditional panes are fine
function readNear() {
  const el = self.value
  if (!el) return
  const before = prevPanel(el) ?? undefined
  const after = nextPanel(el) ?? undefined
  if (before !== near.value.before || after !== near.value.after) near.value = { before, after }
}
onMounted(readNear)
onUpdated(readNear)

const cfg = computed(() => (near.value.before ? group?.configs.get(near.value.before) : undefined))
const now = computed(() => (near.value.before ? group?.sizes.value[near.value.before] : undefined))

const rtl = () => horizontal.value && !!self.value && getComputedStyle(self.value).direction === 'rtl'

function down(e: PointerEvent) {
  const el = self.value
  const g = el?.parentElement
  if (!group || e.button !== 0 || !el || !g) return
  e.preventDefault()
  el.focus({ preventScroll: true })
  // The panes' own pixels (without the handles), corrected for a zoomed or scaled card
  const rect = g.getBoundingClientRect()
  const h = horizontal.value
  const scale = h ? rect.width / (g.offsetWidth || 1) : rect.height / (g.offsetHeight || 1)
  const px = [...g.children].filter(c => c.hasAttribute(PANEL)).reduce((s, c) => s + (h ? (c as HTMLElement).offsetWidth : (c as HTMLElement).offsetHeight), 0) * (scale || 1)
  start = { pos: h ? e.clientX : e.clientY, px: Math.max(1, px), sizes: group.read(), sign: rtl() ? -1 : 1 }
  el.setPointerCapture(e.pointerId)
  active.value = true
  group.dragging(true)
}
function move(e: PointerEvent) {
  const s = start
  if (!group || !s || !self.value || !s.sizes.length) return
  const delta = (((horizontal.value ? e.clientX : e.clientY) - s.pos) / s.px) * 100 * s.sign
  group.resize(self.value, (_, c, at) => shift(s.sizes, c, at, delta))
}
function up() {
  if (!start) return
  start = null
  active.value = false
  group?.dragging(false)
}

/** Folds the collapsible pane next to it, or brings it back to where it was */
function toggle() {
  const el = self.value
  if (!group || !el) return
  group.resize(el, (sizes, c, at) => {
    // The pane before the handle first, else the one after it
    const side = c[at]!.collapsible ? at : c[at + 1]!.collapsible ? at + 1 : -1
    if (side < 0) return null
    const p = c[side]!
    const id = side === at ? near.value.before : near.value.after
    const sign = side === at ? 1 : -1
    if (sizes[side]! <= p.collapsed + EPS) {
      const back = clamp(restore[id ?? ''] ?? p.initial ?? p.min, p.min, p.max)
      return shift(sizes, c, at, (back - sizes[side]!) * sign, true)
    }
    if (id) restore[id] = sizes[side]!
    return shift(sizes, c, at, (p.collapsed - sizes[side]!) * sign)
  }, true)
}

function onKey(e: KeyboardEvent) {
  const el = self.value
  if (!group || !el) return
  const step = group.step.value * (e.shiftKey ? 2 : 1)
  const back = horizontal.value ? (rtl() ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp'
  const fwd = horizontal.value ? (rtl() ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown'
  if (e.key === back || e.key === fwd) {
    e.preventDefault()
    group.resize(el, (sizes, c, at) => shift(sizes, c, at, e.key === fwd ? step : -step, true), true)
  }
  else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    group.resize(el, (sizes, c, at) => shift(sizes, c, at, (e.key === 'Home' ? c[at]!.min : c[at]!.max) - sizes[at]!, true), true)
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    toggle()
  }
}

// Back to where it started: the pane before it at its defaultSize
function reset() {
  const el = self.value
  if (!group || !el) return
  group.resize(el, (sizes, c, at) => (c[at]!.initial == null ? null : shift(sizes, c, at, c[at]!.initial! - sizes[at]!, true)), true)
}
</script>

<template>
  <div
    v-if="group"
    ref="self"
    class="rsz-handle"
    role="separator"
    tabindex="0"
    :aria-orientation="horizontal ? 'vertical' : 'horizontal'"
    :aria-label="(attrs['aria-label'] as string | undefined) ?? 'Resize'"
    :aria-controls="near.before"
    :aria-valuenow="now != null ? Math.round(now) : undefined"
    :aria-valuemin="cfg ? Math.round(cfg.collapsible ? cfg.collapsed : cfg.min) : 0"
    :aria-valuemax="cfg ? Math.round(cfg.max) : 100"
    :data-dragging="active || undefined"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @lostpointercapture="up"
    @dblclick="reset"
    @keydown="onKey"
  >
    <span v-if="withHandle" class="rsz-grip" aria-hidden="true" />
  </div>
</template>
