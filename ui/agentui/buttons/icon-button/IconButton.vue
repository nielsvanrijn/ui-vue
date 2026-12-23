<script lang="ts">
const VARIANTS = ['ghost', 'secondary', 'primary']
</script>

<script setup lang="ts">
import { computed } from 'vue'

export interface IconButtonProps {
  /** Iconify name of the glyph; the `icon` slot overrides it (an inline SVG or image) */
  icon?: string
  /** What the button does – the accessible name and the tooltip */
  label: string
  /** ghost: just the icon, a soft wash on hover · secondary: white with a hairline shadow · primary: a dark chip */
  variant?: 'ghost' | 'secondary' | 'primary'
  /** sm: 24 × 24 · md: 28 × 28 – the hit area grows on touch screens */
  size?: 'sm' | 'md'
  /** Makes it a toggle: sets aria-pressed and keeps it looking pressed while true */
  pressed?: boolean
  /** The tooltip, defaults to the label; pass "" to leave it out */
  title?: string
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
}

const props = withDefaults(defineProps<IconButtonProps>(), {
  variant: 'ghost',
  size: 'md',
  pressed: undefined,
  title: undefined,
  type: 'button',
  disabled: false,
})
defineSlots<{ icon?: () => unknown }>()

// Unknown values fall back to the defaults instead of an unstyled button
const tone = computed(() => (VARIANTS.includes(props.variant) ? props.variant : 'ghost'))
const scale = computed(() => (props.size === 'sm' ? 'sm' : 'md'))
</script>

<template>
  <button
    :type="type"
    class="aib"
    :data-variant="tone"
    :data-size="scale"
    :aria-label="label"
    :title="title ?? label"
    :aria-pressed="pressed"
    :disabled="disabled"
  >
    <span class="aib-icon" aria-hidden="true">
      <slot name="icon"><UIcon v-if="icon" :name="icon" /></slot>
    </span>
  </button>
</template>

<style>
.aib {
  --icon-stroke: 1.9;
  --aib-icon: rgba(0, 0, 0, 0.45);
  --aib-ink: rgba(0, 0, 0, 0.88);
  --aib-wash: rgba(0, 0, 0, 0.04);
  --aib-pressed: rgba(0, 0, 0, 0.06);
  --aib-surface: #ffffff;
  --aib-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --aib-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --aib-line: rgba(0, 0, 0, 0.06);
  --aib-solid: rgba(0, 0, 0, 0.88);
  --aib-on-solid: #fcfcfc;
  --aib-focus: rgba(0, 96, 226, 0.7);
  --aib-ease: cubic-bezier(0.22, 1, 0.36, 1);

  --size: 28px;
  --icon: 15px;
  --radius: 6px;

  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
  box-sizing: border-box;
  width: var(--size);
  height: var(--size);
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: var(--radius);
  background: transparent;
  color: var(--aib-icon);
  font: inherit;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease,
    transform 160ms var(--aib-ease),
    opacity 140ms ease;
}
.dark .aib {
  --aib-icon: rgba(255, 255, 255, 0.45);
  --aib-ink: rgba(255, 255, 255, 0.9);
  --aib-wash: rgba(255, 255, 255, 0.06);
  --aib-pressed: rgba(255, 255, 255, 0.09);
  --aib-surface: #1b1b1e;
  --aib-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --aib-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4);
  --aib-line: rgba(255, 255, 255, 0.08);
  --aib-solid: rgba(255, 255, 255, 0.9);
  --aib-on-solid: #161618;
  --aib-focus: rgba(77, 141, 255, 0.8);
}
.aib[data-size="sm"] {
  --size: 24px;
  --icon: 14px;
}

.aib-icon {
  display: grid;
  place-items: center;
  width: var(--icon);
  height: var(--icon);
  pointer-events: none;
}
.aib-icon > * {
  display: block;
  width: 100%;
  height: 100%;
}

.aib[data-variant="ghost"]:hover:not(:disabled) {
  background: var(--aib-wash);
  color: var(--aib-ink);
}
.aib[data-variant="ghost"][aria-pressed="true"] {
  background: var(--aib-pressed);
  color: var(--aib-ink);
}

.aib[data-variant="secondary"] {
  background: var(--aib-surface);
  box-shadow: var(--aib-shadow);
}
.aib[data-variant="secondary"]:hover:not(:disabled) {
  box-shadow: var(--aib-shadow-hover);
  color: var(--aib-ink);
}
/* Pressed sinks into a gray fill with only the hairline left */
.aib[data-variant="secondary"][aria-pressed="true"] {
  background: var(--aib-pressed);
  box-shadow: inset 0 0 0 0.5px var(--aib-line);
  color: var(--aib-ink);
}

.aib[data-variant="primary"] {
  background: var(--aib-solid);
  color: var(--aib-on-solid);
}
.aib[data-variant="primary"]:hover:not(:disabled) {
  background: color-mix(in srgb, var(--aib-solid) 91%, transparent);
}

.aib:active:not(:disabled) {
  transform: scale(0.94);
}
.aib:focus-visible {
  outline: 2px solid var(--aib-focus);
  outline-offset: 2px;
}
.aib:disabled {
  opacity: 0.4;
  cursor: default;
}

/* Touch screens: the look stays, an invisible ring takes the tap (36 × 36 at least) */
@media (pointer: coarse) {
  .aib::after {
    content: "";
    position: absolute;
    inset: -4px;
  }
  .aib[data-size="sm"]::after {
    inset: -6px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .aib {
    transition-duration: 1ms;
  }
  .aib:active:not(:disabled) {
    transform: none;
  }
}
</style>
