<script lang="ts">
export type ToasterPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

// Collapsed stack: each older toast moves back this far and shrinks this much
const PEEK = 10
const SHRINK = 0.05
const EXIT_MS = 320
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import ToastIcon from './ToastIcon.vue'
import { closeToast, removeToast, toastStore, type ToastId, type ToastRecord } from './toast'

export interface ToasterProps {
  position?: ToasterPosition
  /** Inside the nearest positioned ancestor instead of the viewport */
  inline?: boolean
  /** Only shows toasts sent with { toaster: id } */
  id?: string
  /** Default ms on screen */
  duration?: number
  visibleToasts?: number
  /** Always fanned out */
  expand?: boolean
  /** Distance from the edges in px – default 24, 20 inline */
  offset?: number
  gap?: number
  /** KeyboardEvent.key or .code that moves focus to the newest toast */
  hotkey?: string | null
  hairline?: boolean
  closeButton?: boolean
  label?: string
}

const props = withDefaults(defineProps<ToasterProps>(), {
  position: 'bottom-right',
  id: undefined,
  duration: 4000,
  visibleToasts: 3,
  offset: undefined,
  gap: 10,
  hotkey: 'F8',
  hairline: true,
  closeButton: true,
  label: 'Notifications',
})

const isTop = computed(() => props.position.startsWith('top'))
const sign = computed(() => (isTop.value ? 1 : -1))
const regionLabel = computed(() => (props.hotkey ? `${props.label} (${props.hotkey})` : props.label))

// Newest first
const mine = computed(() => toastStore.list.filter(t => t.toaster === props.id).reverse())
const live = computed(() => mine.value.filter(t => !t.closing))
const indexOf = computed(() => new Map(live.value.map((t, i) => [t.id, i])))

// Measured heights of every toast's content
const heights = reactive(new Map<ToastId, number>())
const hOf = (id: ToastId) => heights.get(id) ?? 0
let ro: ResizeObserver | undefined
const observed = new Map<ToastId, Element>()
function measure(id: ToastId, el: Element | null) {
  const prev = observed.get(id)
  if (prev === el) return
  if (prev) ro?.unobserve(prev)
  if (el) {
    observed.set(id, el)
    ro?.observe(el)
    heights.set(id, (el as HTMLElement).offsetHeight)
  }
  else observed.delete(id)
}

const hovered = ref(false)
const focusWithin = ref(false)
const tapped = ref(false)
const docHidden = ref(false)
const expanded = computed(() => props.expand || hovered.value || focusWithin.value || tapped.value)
const paused = computed(() => hovered.value || focusWithin.value || docHidden.value)

// Where each toast sits; a closing one keeps its last place while it fades
const lastY = new Map<ToastId, number>()
function layout(t: ToastRecord) {
  const i = indexOf.value.get(t.id)
  const front = live.value[0]
  if (i === undefined) return { y: lastY.get(t.id) ?? 0, scale: 1, h: hOf(t.id), hidden: false, i: 0 }
  let y = 0
  if (expanded.value) {
    for (let j = 0; j < i; j++) y += hOf(live.value[j]!.id) + props.gap
  }
  else y = i * PEEK
  y *= sign.value
  lastY.set(t.id, y)
  const collapsedBack = !expanded.value && i > 0
  return {
    y,
    scale: expanded.value ? 1 : 1 - SHRINK * Math.min(i, props.visibleToasts),
    h: collapsedBack && front ? hOf(front.id) : hOf(t.id),
    hidden: i >= props.visibleToasts,
    i,
  }
}
const stackHeight = computed(() => {
  const vis = live.value.slice(0, props.visibleToasts)
  if (!vis.length) return 0
  if (expanded.value) return vis.reduce((a, t) => a + hOf(t.id), 0) + props.gap * (vis.length - 1)
  return hOf(vis[0]!.id) + (vis.length - 1) * PEEK
})

// Timers: pause while hovered, focused, hidden or waiting for room
interface Timer { version: number, remaining: number, startedAt: number, handle?: ReturnType<typeof setTimeout> }
const timers = new Map<ToastId, Timer>()
const running = reactive(new Set<ToastId>())
const totalOf = (t: ToastRecord) => t.duration ?? (t.type === 'loading' ? Infinity : props.duration)
function syncTimers() {
  const now = Date.now()
  const ids = new Set(mine.value.map(t => t.id))
  for (const [id, tm] of timers) {
    if (!ids.has(id)) { clearTimeout(tm.handle); timers.delete(id); running.delete(id) }
  }
  for (const t of mine.value) {
    let tm = timers.get(t.id)
    if (!tm || tm.version !== t.version) {
      if (tm) clearTimeout(tm.handle)
      tm = { version: t.version, remaining: totalOf(t), startedAt: 0 }
      timers.set(t.id, tm)
      running.delete(t.id)
    }
    const i = indexOf.value.get(t.id)
    const go = !paused.value && !t.closing && i !== undefined && i < props.visibleToasts && Number.isFinite(tm.remaining)
    if (go && !tm.handle) {
      tm.startedAt = now
      const id = t.id
      tm.handle = setTimeout(() => closeToast(id), Math.max(0, tm.remaining))
      running.add(t.id)
    }
    else if (!go && tm.handle) {
      clearTimeout(tm.handle)
      tm.handle = undefined
      tm.remaining -= now - tm.startedAt
      running.delete(t.id)
    }
  }
}

// Closed toasts are removed once they have animated out
let reduced = false
const leaving = new Set<ToastId>()
const leaveTimers: ReturnType<typeof setTimeout>[] = []
function syncLeaving() {
  for (const t of mine.value) {
    if (t.closing && !leaving.has(t.id)) {
      leaving.add(t.id)
      const id = t.id
      leaveTimers.push(setTimeout(() => { leaving.delete(id); heights.delete(id); lastY.delete(id); removeToast(id) }, reduced ? 0 : EXIT_MS))
    }
  }
}

// Read out new and updated toasts – errors in the alert region
const politeText = ref('')
const alertText = ref('')
const seen = new Map<ToastId, number>()
function announce() {
  for (const t of mine.value) {
    if (t.closing || seen.get(t.id) === t.version) continue
    seen.set(t.id, t.version)
    const text = [t.title, t.description].filter(Boolean).join('. ')
    if (t.type === 'error') alertText.value = text
    else politeText.value = text
  }
}

watch([mine, paused, expanded], () => {
  syncTimers()
  syncLeaving()
  announce()
  if (!live.value.length) { tapped.value = false; focusWithin.value = false }
}, { flush: 'post' })

// Keyboard: the hotkey focuses the newest toast, Esc closes the focused one
const region = ref<HTMLElement | null>(null)
let returnFocus: HTMLElement | null = null
const itemEls = new Map<ToastId, HTMLElement>()
function focusToast(id?: ToastId) {
  if (id === undefined) return
  itemEls.get(id)?.focus({ preventScroll: true })
}
function onWindowKey(e: KeyboardEvent) {
  if (!props.hotkey || (e.key !== props.hotkey && e.code !== props.hotkey)) return
  const first = live.value[0]
  if (!first) return
  // Another toaster on the page may use the same key; the one with toasts wins
  e.preventDefault()
  e.stopPropagation()
  if (!region.value?.contains(document.activeElement)) returnFocus = document.activeElement as HTMLElement | null
  focusToast(first.id)
}
function onItemKey(e: KeyboardEvent, t: ToastRecord) {
  if (e.key !== 'Escape') return
  e.preventDefault()
  const i = live.value.findIndex(x => x.id === t.id)
  const next = live.value[i + 1] ?? live.value[i - 1]
  closeToast(t.id)
  if (next) nextTick(() => focusToast(next.id))
  else { returnFocus?.focus({ preventScroll: true }); returnFocus = null }
}
function onFocusIn(e: FocusEvent) {
  focusWithin.value = true
  const from = e.relatedTarget as HTMLElement | null
  if (from && !region.value?.contains(from)) returnFocus = from
}
function onFocusOut(e: FocusEvent) {
  if (!region.value?.contains(e.relatedTarget as Node | null)) focusWithin.value = false
}

function onAction(e: MouseEvent, t: ToastRecord) {
  t.action?.onClick(e)
  if (!e.defaultPrevented) closeToast(t.id)
}

// Swipe sideways – or away from the edge – to dismiss; short swipes rubber-band back
const drag = reactive({ id: undefined as ToastId | undefined, x0: 0, y0: 0, dx: 0, dy: 0, t0: 0 })
function onPointerDown(e: PointerEvent, t: ToastRecord) {
  if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
  if (e.pointerType === 'touch' && !expanded.value) { tapped.value = true }
  drag.id = t.id
  drag.x0 = e.clientX
  drag.y0 = e.clientY
  drag.dx = 0
  drag.dy = 0
  drag.t0 = performance.now()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (drag.id === undefined) return
  const dx = e.clientX - drag.x0
  const dy = e.clientY - drag.y0
  // Toward the edge only stretches a little
  const outward = isTop.value ? dy < 0 : dy > 0
  drag.dx = dx
  drag.dy = outward ? dy : dy * 0.15
  if (Math.abs(drag.dx) > Math.abs(drag.dy)) drag.dy *= 0.2
  else drag.dx *= 0.2
}
function onPointerUp() {
  const id = drag.id
  if (id === undefined) return
  const ms = Math.max(1, performance.now() - drag.t0)
  const fast = Math.max(Math.abs(drag.dx), Math.abs(drag.dy)) / ms > 0.45
  const far = Math.abs(drag.dx) > 64 || Math.abs(drag.dy) > 40
  if ((far || (fast && Math.max(Math.abs(drag.dx), Math.abs(drag.dy)) > 12))) {
    const how = Math.abs(drag.dx) >= Math.abs(drag.dy) ? (drag.dx > 0 ? 'right' : 'left') : (drag.dy > 0 ? 'down' : 'up')
    closeToast(id, how)
  }
  drag.id = undefined
  drag.dx = 0
  drag.dy = 0
}

function onDocPointer(e: PointerEvent) {
  if (tapped.value && !region.value?.contains(e.target as Node)) tapped.value = false
}
function onVisibility() { docHidden.value = document.visibilityState === 'hidden' }

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ro = new ResizeObserver((entries) => {
    for (const en of entries) {
      for (const [id, el] of observed) if (el === en.target) heights.set(id, (el as HTMLElement).offsetHeight)
    }
  })
  for (const el of observed.values()) ro.observe(el)
  window.addEventListener('keydown', onWindowKey, true)
  document.addEventListener('pointerdown', onDocPointer)
  document.addEventListener('visibilitychange', onVisibility)
  syncTimers()
  announce()
})
onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('keydown', onWindowKey, true)
  document.removeEventListener('pointerdown', onDocPointer)
  document.removeEventListener('visibilitychange', onVisibility)
  for (const tm of timers.values()) clearTimeout(tm.handle)
  leaveTimers.forEach(clearTimeout)
})

const offsetPx = computed(() => props.offset ?? (props.inline ? 20 : 24))
const hasStatusIcon = (t: ToastRecord) => !t.icon && t.type !== 'default'
</script>

<template>
  <section
    ref="region"
    class="tst"
    :class="[inline ? 'tst-inline' : 'tst-fixed']"
    :data-position="position"
    :data-expanded="expanded || undefined"
    :style="{ '--tst-offset': `${offsetPx}px`, '--tst-s': sign }"
    :aria-label="regionLabel"
    tabindex="-1"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <ol
      class="tst-list"
      :style="{ height: `${stackHeight}px` }"
      @mouseenter="hovered = true"
      @mouseleave="hovered = false"
    >
      <li
        v-for="t in mine"
        :key="t.id"
        :ref="(el) => el ? itemEls.set(t.id, el as HTMLElement) : itemEls.delete(t.id)"
        class="tst-item"
        :data-front="layout(t).i === 0 && !t.closing || undefined"
        :data-back="!expanded && layout(t).i > 0 || undefined"
        :data-hidden="layout(t).hidden || undefined"
        :data-closing="t.closing"
        :style="{
          transform: `translateY(${layout(t).y}px) scale(${layout(t).scale})`,
          // Unmeasured toasts size to their content, so they don't grow in from 0
          height: layout(t).h ? `${layout(t).h}px` : undefined,
          zIndex: 100 - layout(t).i,
        }"
        :tabindex="layout(t).hidden ? -1 : 0"
        :aria-hidden="layout(t).hidden || undefined"
        :aria-label="[t.title, t.description].filter(Boolean).join(', ')"
        @keydown="onItemKey($event, t)"
      >
        <div
          class="tst-move"
          :data-dragging="drag.id === t.id || undefined"
          :style="drag.id === t.id ? { '--tst-dx': `${drag.dx}px`, '--tst-dy': `${drag.dy}px` } : undefined"
          @pointerdown="onPointerDown($event, t)"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <div class="tst-card">
            <div :ref="(el) => measure(t.id, el as Element | null)" class="tst-body">
              <span v-if="t.icon || hasStatusIcon(t)" class="tst-icon">
                <UIcon v-if="t.icon" :name="t.icon" class="tst-glyph" />
                <ToastIcon v-else :type="t.type" />
              </span>
              <div class="tst-texts">
                <Transition name="tst-swap">
                  <div :key="t.version" class="tst-text">
                    <div class="tst-title">{{ t.title }}</div>
                    <div v-if="t.description" class="tst-desc">{{ t.description }}</div>
                  </div>
                </Transition>
              </div>
              <button v-if="t.action" type="button" class="tst-action" @click="onAction($event, t)">
                <span>{{ t.action.label }}</span>
              </button>
            </div>
            <span
              v-if="hairline && Number.isFinite(totalOf(t))"
              :key="`h${t.version}`"
              class="tst-hair"
              :data-run="running.has(t.id) || undefined"
              :style="{ animationDuration: `${totalOf(t)}ms` }"
              aria-hidden="true"
            />
          </div>
          <button v-if="closeButton" type="button" class="tst-close" aria-label="Dismiss notification" @click="closeToast(t.id)">
            <UIcon name="i-lucide-x" class="size-3" />
          </button>
        </div>
      </li>
    </ol>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ politeText }}</div>
    <div class="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{{ alertText }}</div>
  </section>
</template>

<style>
.tst {
  --tst-surface: #fff;
  --tst-ink: #000;
  --tst-desc: rgb(0 0 0 / 0.61);
  --tst-dim: rgb(0 0 0 / 0.447);
  --tst-line: rgb(0 0 0 / 0.1);
  --tst-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --tst-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05), 0 10px 24px -10px rgb(0 0 0 / 0.14);
  --tst-btn: #fff;
  --tst-ok: rgb(30 138 79);
  --tst-bad: rgb(240 68 56);
  --tst-info: rgb(1 144 254);
  --tst-w: 356px;
  /* Curves measured on the original: a soft spring for movement, and the fades that go with it */
  --tst-move: cubic-bezier(0.22, 0.7, 0.3, 1);
  --tst-fade-in: cubic-bezier(0.3, 0.2, 0.25, 1);
  --tst-fade: cubic-bezier(0.3, 0.3, 0.4, 1);
  --tst-swap: cubic-bezier(0.2, 0.6, 0.35, 1);
  --tst-draw: cubic-bezier(0.2, 0.6, 0.35, 1);
  z-index: 50;
  width: var(--tst-w);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  outline: none;
  pointer-events: none;
}
@supports (transition-timing-function: linear(0, 1)) {
  .tst {
    --tst-move: linear(0, 0.09 1.6%, 0.158 3.3%, 0.25 5.6%, 0.311 7.2%, 0.375 9.1%, 0.438 10.9%, 0.498 12.8%, 0.552 14.9%, 0.601 16.7%, 0.646 18.6%, 0.695 21.2%, 0.726 22.8%, 0.762 24.9%, 0.789 26.7%, 0.815 28.8%, 0.837 30.7%, 0.857 32.6%, 0.875 34.7%, 0.904 38.4%, 0.927 42.3%, 0.945 46.3%, 0.959 50%, 0.97 54%, 0.978 57.9%, 0.985 61.6%, 0.989 65.6%, 0.993 69.5%, 0.996 75.3%, 0.999 83%, 1);
    --tst-fade-in: linear(0, 0.008 1.6%, 0.025 3.3%, 0.063 5.6%, 0.097 7.2%, 0.141 9.1%, 0.192 10.9%, 0.248 12.8%, 0.305 14.9%, 0.361 16.7%, 0.417 18.6%, 0.483 21.2%, 0.527 22.8%, 0.581 24.9%, 0.623 26.7%, 0.664 28.8%, 0.701 30.7%, 0.734 32.6%, 0.766 34.7%, 0.817 38.4%, 0.859 42.3%, 0.893 46.3%, 0.92 50%, 0.941 54%, 0.956 57.9%, 0.97 61.6%, 0.978 65.6%, 0.986 69.5%, 0.992 75.3%, 0.998 83%, 1);
    --tst-fade: linear(0, 0.02 2.9%, 0.04 5.8%, 0.09 10%, 0.14 12.9%, 0.2 16.3%, 0.27 19.6%, 0.34 22.9%, 0.41 26.7%, 0.48 30%, 0.55 33.3%, 0.61 37.9%, 0.66 40.8%, 0.71 44.6%, 0.75 47.9%, 0.79 51.7%, 0.82 55%, 0.85 58.3%, 0.87 62.1%, 0.91 68.8%, 0.94 75.8%, 0.96 82.9%, 0.98 89.6%, 1);
    --tst-swap: linear(0, 0 2.4%, 0.24 7.6%, 0.52 17.6%, 0.72 27.6%, 0.84 37.6%, 0.91 47.2%, 0.95 57.6%, 0.98 67.6%, 0.99 77.6%, 1);
    --tst-draw: linear(0, 0.19 6.6%, 0.46 13.7%, 0.655 20.9%, 0.787 28%, 0.871 35.1%, 0.924 42.3%, 0.957 49.4%, 0.975 57.1%, 0.993 71.4%, 1);
  }
}
.dark .tst, [data-theme="dark"] .tst {
  --tst-surface: rgb(28 28 30);
  --tst-ink: #fff;
  --tst-desc: rgb(255 255 255 / 0.62);
  --tst-dim: rgb(255 255 255 / 0.46);
  --tst-line: rgb(255 255 255 / 0.14);
  --tst-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --tst-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  --tst-btn: rgb(255 255 255 / 0.06);
  --tst-ok: rgb(95 200 138);
  --tst-bad: rgb(255 107 95);
  --tst-info: rgb(79 176 254);
}
.tst-fixed { position: fixed; }
.tst-inline { position: absolute; }
.tst[data-position^="top"] { top: var(--tst-offset); }
.tst[data-position^="bottom"] { bottom: var(--tst-offset); }
.tst[data-position$="left"] { left: var(--tst-offset); }
.tst[data-position$="right"] { right: var(--tst-offset); }
.tst[data-position$="center"] { left: 50%; transform: translateX(-50%); }
@media (max-width: 599px) {
  .tst-fixed { --tst-w: auto; left: 12px !important; right: 12px !important; transform: none !important; }
  .tst-fixed[data-position^="bottom"] { bottom: calc(12px + env(safe-area-inset-bottom)); }
  .tst-fixed[data-position^="top"] { top: 12px; }
}
.tst-list {
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
  pointer-events: auto;
  transition: height 430ms var(--tst-move);
}
/* Keeps the pointer inside while it crosses the gaps of the fanned-out stack */
.tst[data-expanded] .tst-list::after { content: ''; position: absolute; inset: -8px 0; }
.tst-item {
  position: absolute;
  left: 0;
  right: 0;
  outline: none;
  transition: transform 430ms var(--tst-move), height 430ms var(--tst-move), opacity 300ms ease;
}
.tst[data-position^="top"] .tst-item { top: 0; transform-origin: center bottom; }
.tst[data-position^="bottom"] .tst-item { bottom: 0; transform-origin: center top; }
.tst-item[data-hidden] { opacity: 0; pointer-events: none; }
.tst-move {
  position: relative;
  height: 100%;
  touch-action: none;
  transform: translate(var(--tst-dx, 0px), var(--tst-dy, 0px));
  transition: transform 380ms cubic-bezier(0.34, 1.4, 0.64, 1), opacity 300ms ease;
  animation: tst-in 430ms var(--tst-move) backwards, tst-in-o 430ms var(--tst-fade-in) backwards;
}
.tst-move[data-dragging] { transition: none; }
@keyframes tst-in { from { transform: translateY(calc(var(--tst-s) * -100%)); } }
@keyframes tst-in-o { from { opacity: 0; } }
.tst-item[data-closing] .tst-move { pointer-events: none; transition: transform 320ms cubic-bezier(0.4, 0, 0.2, 1), opacity 320ms ease; opacity: 0; }
.tst-item[data-closing="fade"] .tst-move { transform: translateY(6px) scale(0.97); }
.tst-item[data-closing="left"] .tst-move { transform: translateX(-120%); }
.tst-item[data-closing="right"] .tst-move { transform: translateX(120%); }
.tst-item[data-closing="up"] .tst-move { transform: translateY(-120%); }
.tst-item[data-closing="down"] .tst-move { transform: translateY(120%); }
.tst-card {
  position: relative;
  height: 100%;
  overflow: hidden;
  border-radius: 10px;
  background: var(--tst-surface);
  box-shadow: var(--tst-shadow);
}
.tst-item:focus-visible .tst-card { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.tst-body {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px 12px 12px;
  transition: opacity 240ms var(--tst-fade);
}
.tst-item[data-back] .tst-body { opacity: 0; }
.tst-icon { display: grid; place-items: center; width: 16px; height: 20px; flex-shrink: 0; color: var(--tst-dim); }
.tst-glyph { width: 14px; height: 14px; }
.tst-texts { position: relative; min-width: 0; flex: 1; }
/* An updated toast blurs its old text out while the new text settles in */
.tst-swap-enter-active, .tst-swap-leave-active { transition: opacity 250ms var(--tst-swap), filter 250ms var(--tst-swap), transform 250ms var(--tst-swap); }
.tst-swap-leave-active { position: absolute; inset: 0 0 auto; transition-delay: 25ms; }
.tst-swap-enter-from { opacity: 0; filter: blur(3px); transform: translateY(4px); }
.tst-swap-leave-to { opacity: 0; filter: blur(3px); transform: translateY(-4px); }
.tst-title { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--tst-ink); }
.tst-desc { font-size: 13px; line-height: 20px; color: var(--tst-desc); overflow-wrap: anywhere; }
.tst-action {
  align-self: center;
  flex-shrink: 0;
  height: 28px;
  margin-inline-end: -2px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--tst-ink);
  background: var(--tst-btn);
  box-shadow: var(--tst-raise);
  cursor: pointer;
  transition: background-color 150ms ease;
}
.tst-action:hover { background: color-mix(in oklab, var(--tst-surface) 94%, var(--tst-ink)); }
.tst-action:focus-visible, .tst-close:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.tst-hair {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 0;
  height: 1px;
  background: var(--tst-line);
  transform-origin: left;
  animation: tst-hair linear forwards paused;
  transition: opacity 250ms ease;
}
.tst-hair[data-run] { animation-play-state: running; }
.tst-item[data-back] .tst-hair { opacity: 0; }
@keyframes tst-hair { to { transform: scaleX(0); } }
.tst-close {
  position: absolute;
  top: -7px;
  left: -7px;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: var(--tst-dim);
  background: var(--tst-surface);
  box-shadow: var(--tst-raise);
  opacity: 0;
  transform: scale(0.8);
  cursor: pointer;
  transition: opacity 150ms ease, transform 150ms ease;
}
.dark .tst-close { background: rgb(42 42 45); }
.tst-item:not([data-back]):hover .tst-close, .tst-item:focus-within .tst-close { opacity: 1; transform: none; }
@media (hover: none) {
  .tst-item:not([data-back]) .tst-close { opacity: 1; transform: none; }
  .tst-close::after, .tst-action::after { content: ''; position: absolute; inset: -10px; }
  .tst-action { position: relative; }
}
.tst-ic { overflow: visible; transition: color 300ms ease; }
.tst-ic:not([data-type="loading"]) { animation: tst-pop 500ms linear; }
.tst-ic-ring { stroke: currentColor; transition: stroke-dasharray 540ms var(--tst-move), stroke-opacity 380ms ease; }
/* Paused rather than removed, so the arc grows into a ring from where it stopped */
.tst-ic-spin { transform-origin: 12px 12px; animation: tst-spin 760ms linear infinite paused; }
.tst-ic[data-type="loading"] .tst-ic-spin { animation-play-state: running; }
.tst-ic-mark { stroke: currentColor; stroke-dasharray: 1; stroke-dashoffset: 1; animation: tst-draw 350ms 150ms var(--tst-draw) forwards; }
.tst-ic[data-type="success"] { color: var(--tst-ok); }
.tst-ic[data-type="error"] { color: var(--tst-bad); }
.tst-ic[data-type="info"] { color: var(--tst-info); }
.tst-ic:not([data-type="loading"]) .tst-ic-ring { stroke-opacity: 0.24; }
@keyframes tst-spin { to { transform: rotate(360deg); } }
@keyframes tst-draw { to { stroke-dashoffset: 0; } }
@keyframes tst-pop {
  0% { transform: scale(0.8); }
  10% { transform: scale(1); }
  20% { transform: scale(1.087); }
  30% { transform: scale(1.105); }
  40% { transform: scale(1.092); }
  50% { transform: scale(1.08); }
  60% { transform: scale(1.019); }
  65% { transform: scale(1.002); }
  76% { transform: scale(0.993); }
  100% { transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .tst *, .tst-list, .tst-item { transition: none !important; }
  .tst-move, .tst-ic, .tst-ic-mark { animation: none !important; }
  .tst-ic-mark { stroke-dashoffset: 0; }
}
</style>
