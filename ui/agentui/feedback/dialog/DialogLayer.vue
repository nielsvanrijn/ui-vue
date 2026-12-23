<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useSlots, watch, type CSSProperties } from 'vue'
import { EXIT_MS, firstControl, lockScroll, type Opener, reduced, trapTab, unlockScroll } from './dialog'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  open: boolean
  title?: string
  description?: string
  size?: 'sm' | 'md' | 'lg'
  width?: number | string
  initialFocus?: HTMLElement | null
  contained?: boolean
  closeOnBackdrop: boolean
  opener: Opener
  alert?: boolean
  busy?: boolean
  closeLabel?: string
  motion?: 'default' | 'fade'
  enterFrom?: string
  scrim?: string
}>()
const emit = defineEmits<{ dismiss: [] }>()
const slots = useSlots()

const uid = useId()
const titleId = `${uid}-title`
const descId = `${uid}-desc`
const layer = ref<HTMLDialogElement>()
const panel = ref<HTMLDivElement>()
const hasDesc = computed(() => !!(props.description || slots.description))
const hasBody = computed(() => !!slots.default)
const hasFoot = computed(() => !!slots.footer)

// Shown while open and through the way out; a new open during the way out picks it up again
const shown = ref(props.open)
const leaving = ref(false)
let exitTimer: number | undefined
watch(() => props.open, (now) => {
  window.clearTimeout(exitTimer)
  if (now) {
    shown.value = true
    leaving.value = false
  }
  else if (shown.value && props.motion === 'fade') {
    shown.value = false
  }
  else if (shown.value) {
    leaving.value = true
    exitTimer = window.setTimeout(() => {
      shown.value = false
      leaving.value = false
    }, reduced() ? 0 : EXIT_MS)
  }
})

// Contained and open from the first render (a demo, a restored view) leaves the focus where it is
let firstOpen = props.open
let teardown: (() => void) | null = null

function activate() {
  const el = layer.value
  if (!el || teardown) return
  const back = props.opener.current ?? (document.activeElement as HTMLElement | null)
  props.opener.current = null
  const modal = !props.contained
  if (!el.open) {
    if (modal) el.showModal()
    else el.show()
  }
  if (modal) lockScroll()
  if (modal || !firstOpen) {
    const target
      = props.initialFocus
        ?? el.querySelector<HTMLElement>('[data-autofocus]')
        ?? firstControl(el.querySelector('.dlg-body'))
        ?? firstControl(el.querySelector('.dlg-foot'))
        ?? firstControl(el)
        ?? panel.value
    target?.focus({ preventScroll: true })
  }
  firstOpen = false

  // Escape: the native cancel when modal, a key listener when contained
  const cancel = (e: Event) => {
    e.preventDefault()
    if (!props.busy) emit('dismiss')
  }
  // Closed by the browser itself (a second Escape) – tell the owner; while busy it opens again
  const closed = () => {
    if (el.open) return
    if (!props.busy) return emit('dismiss')
    if (modal) el.showModal()
    else el.show()
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      // Keeps a page's own Escape (closing a detail view) from firing as well
      e.stopPropagation()
      if (!modal && !e.defaultPrevented) cancel(e)
    }
    if (e.key === 'Tab' && !modal) trapTab(e, el)
  }
  el.addEventListener('cancel', cancel)
  el.addEventListener('close', closed)
  el.addEventListener('keydown', key)
  teardown = () => {
    el.removeEventListener('cancel', cancel)
    el.removeEventListener('close', closed)
    el.removeEventListener('keydown', key)
    const inside = el.contains(document.activeElement)
    if (el.open) el.close()
    if (modal) unlockScroll()
    const at = document.activeElement
    if (back?.isConnected && (inside || !at || at === document.body)) back.focus({ preventScroll: true })
  }
}
function deactivate() {
  teardown?.()
  teardown = null
}

watch(shown, now => now && activate(), { flush: 'post' })
// Before the dialog leaves the DOM, so the focus can still be found inside it
watch(shown, now => !now && deactivate(), { flush: 'pre' })
onMounted(() => shown.value && activate())
onBeforeUnmount(() => {
  window.clearTimeout(exitTimer)
  deactivate()
})

// A press that starts and ends on the backdrop closes it; when it can't, the card gives a small nudge instead
let downOnBackdrop = false
function onPointerDown(e: PointerEvent) {
  downOnBackdrop = e.target === e.currentTarget
}
function onClick(e: MouseEvent) {
  const hit = downOnBackdrop && e.target === e.currentTarget
  downOnBackdrop = false
  if (!hit || leaving.value) return
  if (props.closeOnBackdrop && !props.busy) return emit('dismiss')
  if (!reduced()) panel.value?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.012)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' })
}

const panelStyle = computed(() => ({
  ...(props.width != null && { '--dlg-w': typeof props.width === 'number' ? `${props.width}px` : props.width }),
  ...(props.enterFrom && { '--dlg-from': props.enterFrom }),
}) as CSSProperties)
const layerStyle = computed(() => (props.scrim ? ({ '--dlg-scrim': props.scrim } as CSSProperties) : undefined))
</script>

<template>
  <dialog
    v-if="shown"
    v-bind="$attrs"
    ref="layer"
    class="dlg"
    :role="alert ? 'alertdialog' : undefined"
    :aria-modal="contained ? true : undefined"
    :aria-labelledby="titleId"
    :aria-describedby="hasDesc ? descId : undefined"
    :aria-busy="busy || undefined"
    :data-contained="contained || undefined"
    :data-leaving="leaving || undefined"
    :data-motion="motion === 'fade' ? 'fade' : undefined"
    :style="layerStyle"
    @pointerdown="onPointerDown"
    @click="onClick"
  >
    <div ref="panel" class="dlg-panel" :data-size="size ?? 'md'" :data-alert="alert || undefined" tabindex="-1" :style="panelStyle">
      <div class="dlg-head">
        <div class="dlg-heading">
          <h2 :id="titleId" class="dlg-title">
            <slot name="title">
              {{ title }}
            </slot>
          </h2>
          <p v-if="hasDesc" :id="descId" class="dlg-desc">
            <slot name="description">
              {{ description }}
            </slot>
          </p>
        </div>
        <button v-if="closeLabel" type="button" class="dlg-close" :aria-label="closeLabel" :title="closeLabel" @click="emit('dismiss')">
          <UIcon name="i-hugeicons-multiplication-sign" class="dlg-close__icon" aria-hidden="true" />
        </button>
      </div>
      <div v-if="hasBody" class="dlg-body">
        <slot />
      </div>
      <div v-if="hasFoot" class="dlg-foot">
        <slot name="footer" />
      </div>
    </div>
  </dialog>
</template>

<style>
.dlg {
  --dlg-scrim: rgba(0, 0, 0, 0.16);
  --dlg-surface: #ffffff;
  --dlg-strong: #000000;
  --dlg-ink: rgba(0, 0, 0, 0.88);
  --dlg-text: rgba(0, 0, 0, 0.61);
  --dlg-icon: rgba(0, 0, 0, 0.45);
  --dlg-line: rgba(0, 0, 0, 0.07);
  --dlg-wash: rgba(0, 0, 0, 0.04);
  --dlg-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 24px 48px -12px rgba(0, 0, 0, 0.22), 0 4px 12px -4px rgba(0, 0, 0, 0.06);
  --dlg-btn: #ffffff;
  --dlg-btn-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --dlg-btn-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 3px 0 rgba(0, 0, 0, 0.07);
  --dlg-solid: rgba(0, 0, 0, 0.88);
  --dlg-solid-hover: color-mix(in srgb, var(--dlg-solid) 91%, transparent);
  --dlg-on-solid: #fcfcfc;
  --dlg-danger: #c4320a;
  --dlg-danger-bg: rgba(240, 68, 56, 0.08);
  --dlg-danger-bg-hover: rgba(240, 68, 56, 0.13);
  --dlg-focus: rgba(0, 96, 226, 0.7);
  --dlg-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* The layer: the whole window (or its frame when contained), dimmed, the card in the middle */
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 24px 16px;
  border: 0;
  background: var(--dlg-scrim);
  color: var(--dlg-ink);
  overflow: hidden;
  overscroll-behavior: contain;
  container: dlg / size;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  text-align: start;
  -webkit-font-smoothing: antialiased;
  animation: dlg-scrim 180ms ease backwards;
}
.dark .dlg {
  --dlg-scrim: rgba(0, 0, 0, 0.5);
  --dlg-surface: #1b1b1e;
  --dlg-strong: #ffffff;
  --dlg-ink: rgba(255, 255, 255, 0.9);
  --dlg-text: rgba(255, 255, 255, 0.62);
  --dlg-icon: rgba(255, 255, 255, 0.46);
  --dlg-line: rgba(255, 255, 255, 0.08);
  --dlg-wash: rgba(255, 255, 255, 0.06);
  --dlg-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 24px 48px -12px rgba(0, 0, 0, 0.6);
  --dlg-btn: #232326;
  --dlg-btn-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 1px 2px rgba(0, 0, 0, 0.4);
  --dlg-btn-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.18), 0 1px 3px rgba(0, 0, 0, 0.45);
  --dlg-solid: rgba(255, 255, 255, 0.9);
  --dlg-on-solid: #161618;
  --dlg-danger: #ff8a7a;
  --dlg-danger-bg: rgba(255, 107, 95, 0.14);
  --dlg-danger-bg-hover: rgba(255, 107, 95, 0.2);
  --dlg-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}
.dlg:not([open]) { display: none; }
.dlg::backdrop { background: transparent; }
.dlg[data-contained] { position: absolute; z-index: 70; }
.dlg *, .dlg *::before, .dlg *::after { box-sizing: border-box; }

/* The card: the header and the actions stay, the content scrolls */
.dlg-panel {
  --dlg-w: 480px;
  position: relative;
  display: flex;
  flex-direction: column;
  width: var(--dlg-w);
  max-width: 100%;
  max-height: 100%;
  min-height: 0;
  border-radius: 14px;
  background: var(--dlg-surface);
  box-shadow: var(--dlg-shadow);
  /* When even the title and the actions don't fit, the whole card scrolls, so the actions stay reachable */
  overflow: hidden auto;
  animation: dlg-in 240ms var(--dlg-ease) backwards;
}
.dlg-panel[data-size="sm"] { --dlg-w: 400px; }
.dlg-panel[data-size="lg"] { --dlg-w: 720px; }
.dlg-panel:focus { outline: none; }

.dlg-head { display: flex; flex: none; align-items: flex-start; gap: 12px; padding-block: 16px 0; padding-inline: 20px 12px; }
.dlg-head:not(:has(.dlg-close)) { padding-inline-end: 20px; }
.dlg-head:last-child { padding-bottom: 20px; }
.dlg-panel[data-alert] .dlg-head { padding-top: 20px; }
.dlg-heading { display: grid; flex: 1; gap: 4px; min-width: 0; }
.dlg-title { margin: 0; font-size: 15px; line-height: 22px; font-weight: 500; letter-spacing: -0.005em; color: var(--dlg-strong); overflow-wrap: anywhere; }
.dlg-desc { margin: 0; color: var(--dlg-text); overflow-wrap: anywhere; }

.dlg-close {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  margin: -3px 0 0;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dlg-icon);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease, color 140ms ease, transform 160ms var(--dlg-ease);
}
.dlg-close__icon { display: block; width: 15px; height: 15px; --icon-stroke: 1.9; }
.dlg-close:hover { background: var(--dlg-wash); color: var(--dlg-ink); }
.dlg-close:active { transform: scale(0.94); }

/* Hairlines at the top once scrolled and at the bottom while there is more – covers that scroll along, no script */
.dlg-body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 12px 20px 20px;
  overflow: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  background:
    linear-gradient(var(--dlg-surface) 0 0) top / 100% 2px no-repeat local,
    linear-gradient(var(--dlg-surface) 0 0) bottom / 100% 2px no-repeat local,
    linear-gradient(var(--dlg-line) 0 0) top / 100% 1px no-repeat scroll,
    linear-gradient(var(--dlg-line) 0 0) bottom / 100% 1px no-repeat scroll,
    var(--dlg-surface);
}

.dlg-foot { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; padding: 0 16px 16px; }
.dlg-head + .dlg-foot { padding-top: 20px; }

/* AlertDialog's own two buttons – secondary, dark chip and red fill */
.dlg-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: var(--dlg-btn);
  box-shadow: var(--dlg-btn-shadow);
  color: var(--dlg-strong);
  font: inherit;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease, box-shadow 140ms ease, color 140ms ease, transform 160ms var(--dlg-ease), opacity 140ms ease;
}
.dlg-btn:hover:not(:disabled) { box-shadow: var(--dlg-btn-shadow-hover); }
.dlg-btn[data-tone="primary"] { background: var(--dlg-solid); box-shadow: none; color: var(--dlg-on-solid); }
.dlg-btn[data-tone="primary"]:hover { background: var(--dlg-solid-hover); box-shadow: none; }
.dlg-btn[data-tone="danger"] { background: var(--dlg-danger-bg); box-shadow: none; color: var(--dlg-danger); }
.dlg-btn[data-tone="danger"]:hover { background: var(--dlg-danger-bg-hover); box-shadow: none; }
.dlg-btn:active:not(:disabled):not([data-busy]) { transform: scale(0.97); }
.dlg-btn:disabled { opacity: 0.4; cursor: default; }
.dlg-btn-label { overflow: hidden; text-overflow: ellipsis; }
.dlg-btn[data-busy] { cursor: progress; }
.dlg-btn[data-busy] .dlg-btn-label { visibility: hidden; }
.dlg-spin {
  position: absolute;
  inset: 0;
  width: 14px;
  height: 14px;
  margin: auto;
  border: 1.5px solid currentColor;
  border-inline-end-color: transparent;
  border-radius: 50%;
  animation: dlg-turn 700ms linear infinite;
}

.dlg :is(.dlg-close, .dlg-btn):focus-visible { outline: 2px solid var(--dlg-focus); outline-offset: 2px; }

/* The screens' variant: the layer itself fades in, the backdrop colour is there from the start */
.dlg[data-motion="fade"] { animation: dlg-fade 180ms ease backwards; }

/* The way out: the backdrop fades, the card shrinks a little as it goes */
.dlg[data-leaving] { pointer-events: none; animation: dlg-scrim-out 200ms ease both; }
.dlg[data-leaving] .dlg-panel { animation: dlg-out 150ms ease-in both; }

@keyframes dlg-scrim { from { background-color: transparent; } }
@keyframes dlg-scrim-out { to { background-color: transparent; } }
@keyframes dlg-in { from { opacity: 0; transform: var(--dlg-from, translateY(6px) scale(0.97)); } }
@keyframes dlg-fade { from { opacity: 0; } }
@keyframes dlg-out { to { opacity: 0; transform: scale(0.98); } }
@keyframes dlg-sheet-in { from { transform: translateY(100%); } }
@keyframes dlg-sheet-out { to { transform: translateY(100%); } }
@keyframes dlg-turn { to { transform: rotate(1turn); } }

/* Phones (or a narrow frame): a sheet from the bottom, the actions within the thumb's reach */
@container dlg (max-width: 520px) {
  .dlg-panel {
    width: calc(100% + 32px);
    max-width: none;
    max-height: calc(100% + 8px);
    margin: auto -16px -24px;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
    animation: dlg-sheet-in 320ms var(--dlg-ease) backwards;
  }
  .dlg-foot, .dlg-head:last-child { padding-bottom: max(16px, env(safe-area-inset-bottom)); }
  .dlg-panel[data-alert] .dlg-btn { flex: 1 1 0; }
  .dlg[data-leaving] .dlg-panel { animation: dlg-sheet-out 200ms cubic-bezier(0.4, 0, 1, 1) both; }
}

@media (pointer: coarse) {
  .dlg-btn { height: 36px; padding: 0 14px; }
  .dlg-close { width: 32px; height: 32px; margin: -5px -2px 0 0; }
}

@media (prefers-reduced-motion: reduce) {
  .dlg, .dlg-panel, .dlg[data-leaving], .dlg[data-motion="fade"], .dlg[data-leaving] .dlg-panel { animation-duration: 1ms; }
  .dlg-spin { animation-duration: 1.6s; }
}
</style>
