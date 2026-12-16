<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide, ref, toRef, watch } from 'vue'
import { EPS, GROUP, PANEL, type PanelConfig } from './resizable'

export interface ResizablePanelGroupProps {
  /** horizontal: panes side by side · vertical: stacked */
  direction?: 'horizontal' | 'vertical'
  /** How far an arrow key moves a handle, in % (Shift: 2 ×) */
  keyboardStep?: number
}

const props = withDefaults(defineProps<ResizablePanelGroupProps>(), { direction: 'horizontal', keyboardStep: 5 })
/** Every pane's size in %, in order, after the user resizes – store it to bring the layout back */
const emit = defineEmits<{ layout: [sizes: number[]] }>()

const el = ref<HTMLElement>()
const configs = new Map<string, PanelConfig>()
const sizes = ref<Record<string, number>>({})
const panes = ref(0)
let snap: ReturnType<typeof setTimeout> | undefined

/** The group's own panes in screen order, not those of a group inside */
function order() {
  return el.value ? [...el.value.children].filter(c => c.hasAttribute(PANEL)).map(c => c.getAttribute(PANEL)!) : []
}

// Every pane gets its defaultSize or a share of what is left; then all of them add up to 100
function layout() {
  const ids = order()
  const cur = sizes.value
  if (!ids.length) return
  for (const id of [...configs.keys()]) if (!ids.includes(id)) configs.delete(id)
  const known = ids.filter(id => cur[id] != null || configs.get(id)?.initial != null)
  const given = known.reduce((s, id) => s + (cur[id] ?? configs.get(id)!.initial!), 0)
  const share = ids.length > known.length ? Math.max(0, 100 - given) / (ids.length - known.length) : 0
  let next = ids.map(id => cur[id] ?? configs.get(id)?.initial ?? share)
  const total = next.reduce((a, b) => a + b, 0) || 1
  next = next.map(s => (s * 100) / total)
  const same = ids.length === Object.keys(cur).length && ids.every((id, i) => Math.abs((cur[id] ?? -1) - next[i]!) < EPS)
  if (!same) sizes.value = Object.fromEntries(ids.map((id, i) => [id, next[i]!]))
}
onMounted(layout)
watch(panes, layout, { flush: 'post' })
onBeforeUnmount(() => clearTimeout(snap))

provide(GROUP, {
  direction: toRef(props, 'direction'),
  sizes,
  configs,
  step: toRef(props, 'keyboardStep'),
  register: () => {
    panes.value++
    return () => panes.value++
  },
  read: () => order().map(id => sizes.value[id] ?? 0),
  dragging: on => el.value?.toggleAttribute('data-resizing', on),
  resize: (handle, change, animate) => {
    const ids = order()
    let n = handle.previousElementSibling
    while (n && !n.hasAttribute(PANEL)) n = n.previousElementSibling
    const at = n ? ids.indexOf(n.getAttribute(PANEL)!) : -1
    if (at < 0 || at >= ids.length - 1) return
    const cur = ids.map(id => sizes.value[id] ?? 0)
    const next = change(cur, ids.map(id => configs.get(id) ?? { min: 0, max: 100, collapsible: false, collapsed: 0 }), at)
    if (!next || next.every((s, i) => Math.abs(s - cur[i]!) < EPS)) return
    // Keys, Enter and double-click glide; a drag follows the pointer exactly
    const g = el.value
    if (g && animate) {
      g.setAttribute('data-snap', '')
      clearTimeout(snap)
      snap = setTimeout(() => g.removeAttribute('data-snap'), 240)
    }
    sizes.value = Object.fromEntries(ids.map((id, i) => [id, next[i]!]))
    emit('layout', next.map(s => Math.round(s * 100) / 100))
  },
})
</script>

<template>
  <div ref="el" class="rsz" :data-direction="direction">
    <slot />
  </div>
</template>

<style>
.rsz {
  --rsz-line: rgba(0, 0, 0, 0.06);
  --rsz-line-active: rgba(0, 0, 0, 0.22);
  --rsz-grip: #ffffff;
  --rsz-grip-edge: rgba(0, 0, 0, 0.1);
  --rsz-focus: rgba(0, 96, 226, 0.7);
  --rsz-ease: cubic-bezier(0.22, 1, 0.36, 1);
  /* Fills what it is put in; the panes share it by their sizes */
  display: flex;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.dark .rsz {
  --rsz-line: rgba(255, 255, 255, 0.08);
  --rsz-line-active: rgba(255, 255, 255, 0.3);
  --rsz-grip: #1f1f22;
  --rsz-grip-edge: rgba(255, 255, 255, 0.16);
  --rsz-focus: rgba(77, 141, 255, 0.8);
}
.rsz[data-direction="vertical"] { flex-direction: column; }
.rsz *, .rsz *::before, .rsz *::after { box-sizing: border-box; }
.rsz[data-resizing] { user-select: none; -webkit-user-select: none; }
.rsz[data-direction="horizontal"][data-resizing] { cursor: col-resize; }
.rsz[data-direction="vertical"][data-resizing] { cursor: row-resize; }
/* While dragging, iframes and text under the pointer don't catch it */
.rsz[data-resizing] > .rsz-panel { pointer-events: none; }

/* A pane never gets pushed wider by its content; it scrolls instead */
.rsz-panel { position: relative; min-width: 0; min-height: 0; overflow: auto; }
.rsz[data-snap] > .rsz-panel { transition: flex-grow 220ms var(--rsz-ease); }

/* The handle: a 0.5px hairline in the layout, a 12px grab strip over it */
.rsz-handle {
  position: relative;
  z-index: 1;
  flex: none;
  outline: none;
  touch-action: none;
  user-select: none;
  border: 0 solid var(--rsz-line);
  transition: border-color 150ms ease;
}
.rsz[data-direction="horizontal"] > .rsz-handle { width: 0; border-inline-start-width: 0.5px; cursor: col-resize; }
.rsz[data-direction="vertical"] > .rsz-handle { height: 0; border-top-width: 0.5px; cursor: row-resize; }
.rsz-handle::after { content: ""; position: absolute; border-radius: 4px; }
.rsz[data-direction="horizontal"] > .rsz-handle::after { top: 0; bottom: 0; left: -6px; right: -6px; }
.rsz[data-direction="vertical"] > .rsz-handle::after { left: 0; right: 0; top: -6px; bottom: -6px; }
/* The line firms up after a short rest under the pointer, and while dragging */
.rsz-handle:hover { border-color: var(--rsz-line-active); transition-delay: 120ms; }
.rsz-handle[data-dragging], .rsz-handle:focus-visible { border-color: var(--rsz-line-active); transition-delay: 0ms; }
.rsz-handle:focus-visible::after { outline: 2px solid var(--rsz-focus); outline-offset: -2px; }

.rsz-grip {
  position: absolute;
  z-index: 1;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  border-radius: 999px;
  background: var(--rsz-grip);
  box-shadow: 0 0 0 0.5px var(--rsz-grip-edge), 0 1px 2px rgba(0, 0, 0, 0.06);
  pointer-events: none;
}
.rsz[data-direction="horizontal"] > .rsz-handle > .rsz-grip { width: 6px; height: 24px; }
.rsz[data-direction="vertical"] > .rsz-handle > .rsz-grip { width: 24px; height: 6px; }

@media (pointer: coarse) {
  .rsz[data-direction="horizontal"] > .rsz-handle::after { left: -12px; right: -12px; }
  .rsz[data-direction="vertical"] > .rsz-handle::after { top: -12px; bottom: -12px; }
  .rsz[data-direction="horizontal"] > .rsz-handle > .rsz-grip { width: 8px; height: 32px; }
  .rsz[data-direction="vertical"] > .rsz-handle > .rsz-grip { width: 32px; height: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .rsz[data-snap] > .rsz-panel, .rsz-handle { transition: none; }
}
@media (forced-colors: active) {
  .rsz-handle { border-color: CanvasText; }
}
</style>
