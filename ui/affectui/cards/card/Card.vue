<script setup lang="ts">
import { computed } from 'vue'

export type CardElement = 'div' | 'section' | 'article' | 'li'

export interface CardProps {
  /** The element it renders as – section or article for a landmark-like card, li inside a list of cards */
  as?: CardElement
  /**
   * The whole card is a click target: it lifts on hover, and a link or button in its title (CardHeader's title)
   * covers the card – other buttons inside stay clickable on their own
   */
  interactive?: boolean
  /** Shown as picked: a gray fill and a firmer edge. Put aria-pressed or aria-current on the title's button or link */
  selected?: boolean
}

const props = withDefaults(defineProps<CardProps>(), { as: 'div', interactive: false, selected: false })
defineSlots<{ default?: () => unknown }>()

const tag = computed(() => (['div', 'section', 'article', 'li'].includes(props.as) ? props.as : 'div'))
</script>

<template>
  <component
    :is="tag"
    class="crd"
    :data-interactive="interactive ? '' : undefined"
    :data-selected="selected ? '' : undefined"
  >
    <slot />
  </component>
</template>

<style>
.crd {
  --crd-surface: #ffffff;
  --crd-strong: #000000;
  --crd-ink: rgba(0, 0, 0, 0.88);
  --crd-muted: rgba(0, 0, 0, 0.61);
  --crd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --crd-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --crd-selected: color-mix(in srgb, var(--crd-ink) 3.5%, var(--crd-surface));
  --crd-shadow-selected: 0 0 0 0.5px rgba(0, 0, 0, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --crd-focus: rgba(0, 96, 226, 0.7);
  --crd-radius: 10px;
  --crd-pad: 16px;

  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-sizing: border-box;
  min-width: 0;
  margin: 0;
  padding: var(--crd-pad);
  border-radius: var(--crd-radius);
  background: var(--crd-surface);
  box-shadow: var(--crd-shadow);
  color: var(--crd-ink);
  font-size: 13px;
  line-height: 20px;
  text-align: start;
  list-style: none;
  -webkit-font-smoothing: antialiased;
  transition: box-shadow 160ms ease, background-color 160ms ease;
}
.dark .crd {
  --crd-surface: #1b1b1e;
  --crd-strong: #ffffff;
  --crd-ink: rgba(255, 255, 255, 0.9);
  --crd-muted: rgba(255, 255, 255, 0.62);
  --crd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --crd-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4);
  --crd-selected: color-mix(in srgb, var(--crd-ink) 6%, var(--crd-surface));
  --crd-shadow-selected: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px rgba(0, 0, 0, 0.4);
  --crd-focus: rgba(77, 141, 255, 0.8);
}
.crd *, .crd *::before, .crd *::after { box-sizing: border-box; }

.crd-head { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.crd-icon { display: flex; flex: none; align-items: center; justify-content: center; min-width: 20px; min-height: 20px; color: var(--crd-muted); }
.crd-icon > svg { display: block; width: 16px; height: 16px; }
.crd-titles { display: grid; flex: 1; gap: 2px; min-width: 0; }
.crd-title { margin: 0; font-size: 13px; line-height: 20px; font-weight: 500; letter-spacing: 0; color: var(--crd-strong); overflow-wrap: anywhere; }
.crd-desc { margin: 0; font-size: 13px; line-height: 20px; color: var(--crd-muted); overflow-wrap: anywhere; }
/* Centred on the title's line – a 28px button reaches 4px above and below */
.crd-action { display: flex; flex: none; align-items: center; gap: 4px; height: 20px; }

.crd-body { min-width: 0; overflow-wrap: anywhere; }
.crd-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; min-height: 28px; font-size: 12px; line-height: 16px; color: var(--crd-muted); }

.crd[data-interactive] { cursor: pointer; }
.crd[data-interactive]:hover { box-shadow: var(--crd-shadow-hover); }
.crd[data-interactive] .crd-title :is(a, button) {
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-align: inherit;
  text-decoration: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
/* The title's link or button stretches over the whole card */
.crd[data-interactive] .crd-title :is(a, button)::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: var(--crd-radius);
}
.crd[data-interactive] :is(a, button, input, select, textarea, label, summary, [tabindex]):not(.crd-title *) {
  position: relative;
  z-index: 1;
}
.crd[data-interactive] .crd-title :is(a, button):focus-visible { outline: none; }
.crd[data-interactive] .crd-title :is(a, button):focus-visible::after {
  outline: 2px solid var(--crd-focus);
  outline-offset: 2px;
}

.crd[data-selected] { background: var(--crd-selected); box-shadow: var(--crd-shadow-selected); }
.crd[data-selected][data-interactive]:hover { box-shadow: var(--crd-shadow-selected); }

@media (hover: none) {
  .crd[data-interactive]:hover:not([data-selected]) { box-shadow: var(--crd-shadow); }
}
@media (prefers-reduced-motion: reduce) {
  .crd { transition: none; }
}
@media (forced-colors: active) {
  .crd { border: 1px solid CanvasText; }
  .crd[data-selected] { border: 2px solid Highlight; }
}
</style>
