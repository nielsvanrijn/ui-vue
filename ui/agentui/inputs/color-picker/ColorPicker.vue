<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useAttrs, useId, watch } from 'vue'
import ColorPickerCard from './ColorPickerCard.vue'
import { FALLBACK, format, paint, parse, place, type ColorPreset } from './color'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  /** The color as hex – "#0190fe", or "#0190fecc" with opacity; for v-model. Also takes #rgb and rgb() from outside */
  modelValue?: string
  /** The starting color when v-model isn't used */
  defaultValue?: string
  /** Shows the opacity slider; below 100% the value gets two more digits (#rrggbbaa) */
  alpha?: boolean
  /** Swatches under the sliders – one press picks one */
  presets?: ColorPreset[]
  /** Whether the card is open, for v-model:open */
  open?: boolean
  /** Open from the start, without taking the focus */
  defaultOpen?: boolean
  /** What the color is for – names the button and the card for screen readers */
  label?: string
  /** Shows the hex next to the swatch; off: only the swatch */
  showValue?: boolean
  /** sm 24 · md 28 high */
  size?: 'sm' | 'md'
  /** Where the card opens; it flips when there is no room */
  side?: 'bottom' | 'top'
  /** Which edges line up with the button */
  align?: 'start' | 'end'
  /** Sends the hex with a form */
  name?: string
  disabled?: boolean
}>(), {
  modelValue: undefined,
  defaultValue: FALLBACK,
  open: undefined,
  defaultOpen: false,
  label: 'Color',
  showValue: true,
  size: 'md',
  side: 'bottom',
  align: 'start',
})
const emit = defineEmits<{ 'update:modelValue': [value: string], 'update:open': [open: boolean] }>()

const attrs = useAttrs()
const buttonAttrs = computed(() => {
  const { class: _c, ...rest } = attrs
  return rest
})

const uid = useId()
const own = ref(props.defaultValue)
const value = computed(() => props.modelValue ?? own.value)
function setValue(v: string) {
  if (props.modelValue === undefined) own.value = v
  emit('update:modelValue', v)
}
const ownOpen = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? ownOpen.value)
function setOpen(o: boolean) {
  if (props.open === undefined) ownOpen.value = o
  emit('update:open', o)
}

const wrap = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const card = ref<HTMLElement>()

const rgba = computed(() => parse(value.value))
const shown = computed(() => (rgba.value ? format(rgba.value, false).toUpperCase() : value.value))
const opacity = computed(() => (rgba.value && props.alpha && rgba.value.a < 1 ? `${Math.round(rgba.value.a * 100)}%` : null))
const inside = (n: Node | null) => !!n && (!!card.value?.contains(n) || !!wrap.value?.contains(n))

let cleanup: (() => void) | undefined

// Into the top layer, under (or over) the button; it follows on scroll and resize
function attach(focus: boolean) {
  const el = card.value
  if (!el) return
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
  const update = () => button.value && place(el, button.value.getBoundingClientRect(), props.side, props.align)
  update()
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
  ro?.observe(el)

  // Opened by a press or a key: the focus moves onto the area, so the arrows work right away
  if (focus && !el.contains(document.activeElement)) el.querySelector<HTMLElement>('[role=slider]')?.focus({ preventScroll: true })
  let within = el.contains(document.activeElement)
  const into = () => (within = true)
  const away = (e: FocusEvent) => (within = !!e.relatedTarget && el.contains(e.relatedTarget as Node))
  el.addEventListener('focusin', into)
  el.addEventListener('focusout', away)
  const down = (e: PointerEvent) => {
    if (!inside(e.target as Node)) setOpen(false)
  }
  // Caught first, so a page's own Escape (closing a dialog around it) doesn't fire as well
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    e.preventDefault()
    e.stopPropagation()
    const back = inside(document.activeElement)
    setOpen(false)
    if (back) button.value?.focus({ preventScroll: true })
  }
  // Tabbing out of the button and the card closes it
  const out = (e: FocusEvent) => {
    const to = e.relatedTarget as Node | null
    if (inside(e.target as Node) && to && !inside(to)) setOpen(false)
  }
  document.addEventListener('pointerdown', down, true)
  window.addEventListener('keydown', key, true)
  document.addEventListener('focusout', out)

  cleanup = () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('scroll', update, true)
    ro?.disconnect()
    document.removeEventListener('pointerdown', down, true)
    window.removeEventListener('keydown', key, true)
    document.removeEventListener('focusout', out)
    el.removeEventListener('focusin', into)
    el.removeEventListener('focusout', away)
    if ('hidePopover' in el && el.isConnected && el.matches(':popover-open')) el.hidePopover()
    // Closed while the focus was inside: back to the button – unless something moved it on purpose
    const b = button.value
    if (within) {
      setTimeout(() => {
        const at = document.activeElement
        if (b?.isConnected && (!at || at === document.body)) b.focus({ preventScroll: true })
      })
    }
  }
}
function detach() {
  cleanup?.()
  cleanup = undefined
}

// Open from the start (a demo, a restored view) leaves the focus where it is – only an opening moves it
onMounted(() => isOpen.value && attach(false))
watch(isOpen, (o) => {
  detach()
  if (o) nextTick(() => attach(true))
})
watch(() => [props.side, props.align], () => {
  if (!isOpen.value) return
  detach()
  nextTick(() => attach(false))
})
onBeforeUnmount(detach)

function onClick(e: MouseEvent) {
  if (!e.defaultPrevented) setOpen(!isOpen.value)
}
</script>

<template>
  <span ref="wrap" class="clpc" :class="attrs.class" :data-size="size === 'sm' ? 'sm' : 'md'">
    <button
      v-bind="buttonAttrs"
      ref="button"
      type="button"
      class="clpc__trigger"
      :data-bare="!showValue || undefined"
      :disabled="disabled"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      :aria-controls="isOpen ? `${uid}-card` : undefined"
      @click="onClick"
    >
      <span class="clpc__swatch" :style="{ '--clpc-c': rgba ? paint(rgba) : value }" aria-hidden="true" />
      <span :class="showValue ? 'clpc__value' : 'sr-only'">
        <span class="sr-only">{{ label }}: </span>{{ shown }}<span v-if="opacity" class="clpc__alpha"> {{ opacity }}</span>
      </span>
    </button>
    <input v-if="name" type="hidden" :name="name" :value="rgba ? format(rgba, !!alpha) : value">
    <div
      v-if="isOpen"
      :id="`${uid}-card`"
      ref="card"
      class="clpc__pop"
      role="dialog"
      :aria-label="label"
      popover="manual"
      :data-side="side"
      :data-align="align"
    >
      <ColorPickerCard :model-value="value" :alpha="alpha" :presets="presets" @update:model-value="setValue" />
    </div>
  </span>
</template>

<style>
/* The button: a white tool with a hairline shadow, the swatch and the hex in a fixed-width face, so it never jumps */
.clpc__trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: var(--h);
  margin: 0;
  padding: 0 10px 0 6px;
  border: 0;
  border-radius: var(--radius);
  background: var(--clpc-surface);
  box-shadow: var(--clpc-shadow);
  font: inherit;
  color: var(--clpc-strong);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: box-shadow 140ms ease;
}
.clpc[data-size="sm"] .clpc__trigger { padding: 0 8px 0 4px; }
.clpc__trigger[data-bare] { justify-content: center; width: var(--h); padding: 0; }
.clpc__trigger:hover:not(:disabled), .clpc__trigger[aria-expanded="true"] { box-shadow: var(--clpc-shadow-hover); }
.clpc__trigger:disabled { opacity: 0.5; cursor: not-allowed; }
.clpc__trigger:focus-visible { outline: 2px solid var(--clpc-focus); outline-offset: 2px; }
.clpc__swatch { width: 16px; height: 16px; border-radius: 4px; }
.clpc[data-size="sm"] .clpc__swatch { width: 14px; height: 14px; border-radius: 3px; }
.clpc__value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--clpc-mono); font-size: 12px; font-weight: 500; letter-spacing: 0; }
.clpc__alpha { color: var(--clpc-muted); }

/* The card in the top layer: a 0.5px edge and a soft drop */
.clpc__pop {
  position: fixed;
  inset: auto;
  z-index: 1000;
  max-width: calc(100vw - 16px);
  max-height: calc(100dvh - 16px);
  margin: 0;
  padding: 12px;
  border: 0;
  border-radius: 12px;
  background: var(--clpc-overlay);
  box-shadow: var(--clpc-pop-shadow);
  color: var(--clpc-ink);
  font: inherit;
  overflow: auto;
  overscroll-behavior: contain;
  transform-origin: top left;
  animation: clpc-in 220ms var(--clpc-ease) backwards;
}
.clpc__pop::backdrop { display: none; }
.clpc__pop[data-align="end"] { transform-origin: top right; }
.clpc__pop[data-side="top"] { transform-origin: bottom left; animation-name: clpc-in-up; }
.clpc__pop[data-side="top"][data-align="end"] { transform-origin: bottom right; }
@keyframes clpc-in { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
@keyframes clpc-in-up { from { opacity: 0; transform: scale(0.96) translateY(4px); } }
@media (prefers-reduced-motion: reduce) {
  .clpc__pop { animation-duration: 1ms; }
}
</style>
