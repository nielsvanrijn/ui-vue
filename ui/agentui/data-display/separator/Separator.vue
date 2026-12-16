<script setup lang="ts">
import { computed, useSlots } from 'vue'

export interface SeparatorProps {
  /** horizontal: a line across, as wide as its container · vertical: an upright line, 16px high in a row */
  orientation?: 'horizontal' | 'vertical'
  /** true: only a visual line, hidden from screen readers · false: a real separator (role="separator") */
  decorative?: boolean
  /** A short word in the middle of a horizontal line – "or", "Earlier", "Today"; the default slot overrides it */
  label?: string | number
}

const props = withDefaults(defineProps<SeparatorProps>(), {
  orientation: 'horizontal',
  decorative: true,
})
defineSlots<{ default?: () => unknown }>()
const slots = useSlots()

const vertical = computed(() => props.orientation === 'vertical')
const hasLabel = computed(() => !vertical.value && (!!slots.default || (props.label != null && props.label !== '')))
// Decorative: role="none", or no role with a label so the word stays readable; otherwise a real separator
const role = computed(() => (props.decorative ? (hasLabel.value ? undefined : 'none') : 'separator'))
// Only a text label can name it
const name = computed(() => (!props.decorative && hasLabel.value && props.label != null ? String(props.label) : undefined))
</script>

<template>
  <div
    class="sepc"
    :data-orientation="vertical ? 'vertical' : 'horizontal'"
    :data-label="hasLabel ? '' : undefined"
    :role="role"
    :aria-orientation="!decorative && vertical ? 'vertical' : undefined"
    :aria-label="name"
  >
    <template v-if="hasLabel">
      <span class="sepc-line" aria-hidden="true" />
      <span class="sepc-label"><slot>{{ label }}</slot></span>
      <span class="sepc-line" aria-hidden="true" />
    </template>
  </div>
</template>

<style>
.sepc {
  --sepc-line: rgba(0, 0, 0, 0.06);
  --sepc-text: rgba(0, 0, 0, 0.45);
  --sepc-weight: 0.5px;
  flex: none;
  box-sizing: border-box;
}
.dark .sepc {
  --sepc-line: rgba(255, 255, 255, 0.08);
  --sepc-text: rgba(255, 255, 255, 0.45);
}
/* A border, so the line stays one crisp device pixel on any screen */
.sepc[data-orientation="horizontal"]:not([data-label]) {
  width: 100%;
  height: 0;
  border-top: var(--sepc-weight) solid var(--sepc-line);
}
.sepc[data-orientation="vertical"] {
  display: inline-block;
  align-self: center;
  width: 0;
  height: 16px;
  vertical-align: middle;
  border-inline-start: var(--sepc-weight) solid var(--sepc-line);
}
.sepc[data-label] {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-width: 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--sepc-text);
  -webkit-font-smoothing: antialiased;
}
.sepc-line {
  flex: 1 1 0;
  min-width: 12px;
  height: 0;
  border-top: var(--sepc-weight) solid var(--sepc-line);
}
/* A long label wraps inside the middle rather than pushing the lines out */
.sepc-label {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 80%;
  text-align: center;
  overflow-wrap: anywhere;
}
@media (forced-colors: active) {
  .sepc { --sepc-line: CanvasText; }
}
</style>
