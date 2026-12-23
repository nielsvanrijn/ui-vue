<script lang="ts">
import { Comment, Fragment, Text, type VNode } from 'vue'

const VARIANTS = ['primary', 'secondary', 'ghost', 'destructive']
const SIZES = ['sm', 'md', 'lg']

/** The slot's plain text, or undefined when it holds elements – the shimmer copies the label, so it needs text */
function slotText(nodes: VNode[] | undefined): string | undefined {
  if (!nodes) return undefined
  let out = ''
  for (const node of nodes) {
    if (node.type === Comment) continue
    if (node.type === Text) out += String(node.children ?? '')
    else if (node.type === Fragment && Array.isArray(node.children)) {
      const inner = slotText(node.children as VNode[])
      if (inner === undefined) return undefined
      out += inner
    }
    else return undefined
  }
  return out
}

function hasContent(nodes: VNode[] | undefined): boolean {
  return !!nodes?.some(node => node.type !== Comment && !(node.type === Text && String(node.children ?? '').trim() === '')
    && !(node.type === Fragment && Array.isArray(node.children) && !hasContent(node.children as VNode[])))
}
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUpdated, ref, useSlots } from 'vue'

export interface ButtonProps {
  /** primary: a dark chip · secondary: white with a hairline shadow · ghost: text only · destructive: a light red fill, for deleting */
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive'
  size?: 'sm' | 'md' | 'lg'
  /** Swaps the left icon for a spinner, shimmers the label, sets aria-busy and ignores clicks */
  loading?: boolean
  /** Iconify name before the label; the `icon` slot overrides it. Without a label the button becomes square */
  icon?: string
  /** Iconify name after the label; the `icon-right` slot overrides it */
  iconRight?: string
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  /** Icon and label blur in on mount; false shows them at once (changes still animate) */
  appear?: boolean
}

const props = withDefaults(defineProps<ButtonProps>(), {
  variant: 'primary',
  size: 'md',
  loading: false,
  type: 'button',
  disabled: false,
  appear: true,
})
const emit = defineEmits<{ click: [event: MouseEvent] }>()
const slots = useSlots()
defineSlots<{ 'default'?: () => unknown, 'icon'?: () => unknown, 'icon-right'?: () => unknown }>()

const tone = computed(() => (VARIANTS.includes(props.variant) ? props.variant : 'primary'))
const scale = computed(() => (SIZES.includes(props.size) ? props.size : 'md'))
const hasIcon = computed(() => !!(props.icon || slots.icon))
const hasIconRight = computed(() => !!(props.iconRight || slots['icon-right']))

const abtn = ref<HTMLButtonElement>()
const ready = ref(false)
let lastWidth = 0
let lastContent = ''

// Re-read on every render, like the slot itself
function parts() {
  const nodes = slots.default?.()
  const text = slotText(nodes)
  const hasLabel = text !== undefined ? text !== '' : hasContent(nodes)
  const labelKey = text ?? 'label'
  const iconKey = props.loading && hasIcon.value ? 'spinner' : (props.icon ?? 'slot')
  const iconRightKey = props.iconRight ?? 'slot'
  return { text, hasLabel, labelKey, iconKey, iconRightKey, content: `${labelKey}|${iconKey}|${iconRightKey}` }
}

// Morph: when label or icon change, the width glides to its new size; nothing animates on the first render
function morph() {
  const el = abtn.value
  if (!el) return
  const { content } = parts()
  const width = el.getBoundingClientRect().width
  const from = lastWidth
  const changed = lastContent !== content
  lastWidth = width
  lastContent = content
  if (!changed || !from || Math.abs(from - width) < 0.5) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.animate([{ width: `${from}px` }, { width: `${width}px` }], { duration: 480, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' })
}
onMounted(() => {
  ready.value = true
  morph()
  if (!props.appear) {
    nextTick(() => abtn.value?.getAnimations({ subtree: true }).forEach((a) => {
      if (/^abtn-(label|icon)-in$/.test((a as CSSAnimation).animationName)) a.finish()
    }))
  }
})
onUpdated(morph)

function onClick(event: MouseEvent) {
  if (props.loading) {
    event.preventDefault()
    return
  }
  emit('click', event)
}

// A label cut short shows its full text on hover
function onPointerEnter(event: PointerEvent) {
  const label = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('.abtn-label')
  const text = label?.dataset.text
  if (label && text && !(event.currentTarget as HTMLElement).hasAttribute('title')) label.title = label.scrollWidth > label.clientWidth + 1 ? text : ''
}

// An icon image that fails to load leaves an empty slot instead of a broken-image glyph
function hideBroken(event: Event) {
  if (event.target instanceof HTMLImageElement) event.target.style.visibility = 'hidden'
}
</script>

<template>
  <button
    ref="abtn"
    :type="type"
    class="abtn"
    :data-variant="tone"
    :data-size="scale"
    :data-loading="loading || undefined"
    :data-icon-only="(!parts().hasLabel && (hasIcon || hasIconRight)) || undefined"
    :data-icon-left="(parts().hasLabel && hasIcon) || undefined"
    :data-icon-right="(parts().hasLabel && hasIconRight) || undefined"
    :data-ready="ready || undefined"
    :disabled="disabled"
    :aria-busy="loading || undefined"
    :aria-disabled="loading || undefined"
    @click="onClick"
    @pointerenter="onPointerEnter"
  >
    <!-- New keys remount the parts that changed, which replays their enter animation -->
    <span v-if="hasIcon" :key="`icon-${parts().iconKey}`" class="abtn-icon" aria-hidden="true" @error.capture="hideBroken">
      <svg v-if="loading" class="abtn-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="12" cy="12" r="8.5" opacity="0.2" />
        <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" />
      </svg>
      <slot v-else name="icon"><UIcon :name="icon!" /></slot>
    </span>
    <span v-if="parts().hasLabel" :key="`label-${parts().labelKey}`" class="abtn-label" :data-text="parts().text" dir="auto"><slot /></span>
    <span v-if="hasIconRight" :key="`icon-right-${parts().iconRightKey}`" class="abtn-icon" aria-hidden="true" @error.capture="hideBroken">
      <slot name="icon-right"><UIcon :name="iconRight!" /></slot>
    </span>
  </button>
</template>

<style>
.abtn {
  --icon-stroke: 1.6;
  --btn-title: #000;
  --btn-ink: rgba(0, 0, 0, 0.88);
  --btn-muted: rgba(0, 0, 0, 0.61);
  --btn-icon: rgba(0, 0, 0, 0.447);
  --btn-solid: rgba(0, 0, 0, 0.88);
  --btn-on-solid: #fcfcfc;
  --btn-surface: #ffffff;
  --btn-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --btn-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 3px 0 rgba(0, 0, 0, 0.07);
  --btn-wash: rgba(0, 0, 0, 0.03);
  --btn-danger: #c4320a;
  --btn-danger-bg: color-mix(in srgb, #f04438 8%, transparent);
  --btn-danger-bg-hover: color-mix(in srgb, #f04438 12%, transparent);
  --btn-shine: rgba(255, 255, 255, 0.82);
  --btn-shine-on-solid: #ffffff;
  --btn-focus: rgba(0, 96, 226, 0.7);
  --btn-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --btn-load: 650ms;

  --h: 28px;
  --px: 10px;
  --gap: 6px;
  --fs: 13px;
  --lh: 20px;
  --icon: 16px;
  --radius: 6px;

  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--gap);
  box-sizing: border-box;
  height: var(--h);
  padding: 0 var(--px);
  margin: 0;
  border: 0;
  border-radius: var(--radius);
  font-size: var(--fs);
  font-weight: 500;
  line-height: var(--lh);
  letter-spacing: 0;
  max-width: 100%;
  min-width: 0;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  user-select: none;
  overflow: clip;
  -webkit-tap-highlight-color: transparent;
  -webkit-font-smoothing: antialiased;
  transition:
    background-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease,
    transform 160ms var(--btn-ease),
    opacity 140ms ease;
}
/* Primary inverts in dark: a light chip with dark text */
.dark .abtn {
  --btn-title: rgba(255, 255, 255, 0.9);
  --btn-ink: rgba(255, 255, 255, 0.9);
  --btn-muted: rgba(255, 255, 255, 0.62);
  --btn-icon: rgba(255, 255, 255, 0.5);
  --btn-solid: rgba(255, 255, 255, 0.9);
  --btn-on-solid: #161618;
  --btn-surface: #1c1c1e;
  --btn-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --btn-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --btn-wash: rgba(255, 255, 255, 0.06);
  --btn-danger: #ff8a7a;
  --btn-danger-bg: color-mix(in srgb, #ff6b5f 14%, transparent);
  --btn-danger-bg-hover: color-mix(in srgb, #ff6b5f 20%, transparent);
  --btn-shine: #ffffff;
  --btn-focus: rgba(77, 141, 255, 0.8);
}

.abtn[data-size="sm"] {
  --h: 24px;
  --px: 8px;
  --gap: 4px;
  --fs: 12px;
  --lh: 16px;
  --icon: 14px;
}
.abtn[data-size="lg"] {
  --h: 32px;
  --px: 12px;
}
/* Touch screens: a comfortable tap height, the same look */
@media (pointer: coarse) {
  .abtn[data-size="sm"] { --h: 32px; }
  .abtn[data-size="md"] { --h: 34px; }
  .abtn[data-size="lg"] { --h: 36px; }
}
/* An icon sits closer to the edge than the text, so both look evenly spaced */
.abtn[data-icon-left] { padding-inline-start: calc(var(--px) - 2px); }
.abtn[data-icon-right] { padding-inline-end: calc(var(--px) - 2px); }
.abtn[data-icon-only] {
  width: var(--h);
  padding: 0;
}

.abtn[data-variant="primary"] {
  background: var(--btn-solid);
  color: var(--btn-on-solid);
}
.abtn[data-variant="primary"]:hover:not(:disabled) {
  background: color-mix(in srgb, var(--btn-solid) 91%, transparent);
}

.abtn[data-variant="secondary"] {
  background: var(--btn-surface);
  color: var(--btn-title);
  box-shadow: var(--btn-shadow);
}
.abtn[data-variant="secondary"] .abtn-icon { color: var(--btn-icon); }
.abtn[data-variant="secondary"]:hover:not(:disabled) { box-shadow: var(--btn-shadow-hover); }

.abtn[data-variant="ghost"] {
  background: transparent;
  color: var(--btn-muted);
}
.abtn[data-variant="ghost"] .abtn-icon { color: var(--btn-icon); }
.abtn[data-variant="ghost"]:hover:not(:disabled) {
  background: var(--btn-wash);
  color: var(--btn-ink);
}
.abtn[data-variant="ghost"]:hover:not(:disabled) .abtn-icon { color: var(--btn-ink); }

.abtn[data-variant="destructive"] {
  background: var(--btn-danger-bg);
  color: var(--btn-danger);
}
.abtn[data-variant="destructive"]:hover:not(:disabled) { background: var(--btn-danger-bg-hover); }

.abtn .abtn-icon { transition: color 140ms ease; }
.abtn:active:not(:disabled):not([data-loading]) { transform: scale(0.97); }
.abtn:focus-visible {
  outline: 2px solid var(--btn-focus);
  outline-offset: 2px;
}
.abtn:disabled {
  opacity: 0.4;
  cursor: default;
}
.abtn[data-loading] { cursor: default; }

.abtn-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: var(--icon);
  height: var(--icon);
  overflow: hidden;
}
.abtn-icon > svg,
.abtn-icon > img,
.abtn-icon > .iconify {
  display: block;
  width: 100%;
  height: 100%;
}
.abtn-icon > img { object-fit: contain; }

/* Morph: the button clips while its width glides; changed parts blur in */
.abtn[data-ready] .abtn-label { animation: abtn-label-in 480ms cubic-bezier(0.25, 1, 0.5, 1) backwards; }
.abtn[data-ready] .abtn-icon { animation: abtn-icon-in 520ms cubic-bezier(0.25, 1, 0.5, 1) backwards; }

/* A label too long for its parent ends in "…" */
.abtn-label {
  position: relative;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* Loading: a light band sweeps across a copy of the dimmed label */
.abtn-label::after {
  content: attr(data-text);
  content: attr(data-text) / "";
  position: absolute;
  inset: 0;
  white-space: nowrap;
  color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--btn-shine) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat;
  -webkit-background-clip: text;
  background-clip: text;
  opacity: 0;
  pointer-events: none;
}
.abtn[data-variant="primary"] .abtn-label::after { --btn-shine: var(--btn-shine-on-solid); }
.abtn[data-loading] .abtn-label { color: color-mix(in srgb, currentColor 50%, transparent); }
.abtn[data-loading] .abtn-label::after {
  opacity: 1;
  animation: abtn-sweep calc(var(--btn-load) * 1.6) linear infinite;
}
.abtn-spinner { animation: abtn-spin 900ms linear infinite; }

@keyframes abtn-label-in {
  from { opacity: 0; filter: blur(3px); transform: translateY(25%); }
}
@keyframes abtn-icon-in {
  from { opacity: 0; filter: blur(2px); transform: scale(0.7); }
}
@keyframes abtn-spin {
  to { transform: rotate(1turn); }
}
@keyframes abtn-sweep {
  from { background-position: 100% 0; }
  to { background-position: 0% 0; }
}

@media (prefers-reduced-motion: reduce) {
  .abtn[data-ready] .abtn-label,
  .abtn[data-ready] .abtn-icon { animation: none; }
  .abtn { transition-duration: 1ms; }
  .abtn[data-loading] .abtn-label::after {
    animation: none;
    opacity: 0;
  }
}
</style>
