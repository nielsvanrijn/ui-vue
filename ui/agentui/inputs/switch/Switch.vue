<script setup lang="ts">
import { computed, nextTick, ref, useAttrs, useId, useSlots } from 'vue'

defineOptions({ inheritAttrs: false })

export interface SwitchProps {
  /** Controlled state, for v-model */
  modelValue?: boolean
  defaultChecked?: boolean
  /** Shown next to the switch; clicking it toggles */
  label?: string
  /** A quiet second line under the label */
  description?: string
  /** start: the switch before the text · end: after it, across the row – the settings look */
  placement?: 'start' | 'end'
  /** sm 16 · md 20 high */
  size?: 'sm' | 'md'
  disabled?: boolean
  id?: string
}

const props = withDefaults(defineProps<SwitchProps>(), {
  modelValue: undefined,
  defaultChecked: false,
  placement: 'start',
  size: 'md',
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [checked: boolean], 'change': [e: Event] }>()
const slots = useSlots()
defineSlots<{ label?: () => unknown, description?: () => unknown }>()

// class and style go on the wrapper, everything else (name, value, aria-*) on the real input
const attrs = useAttrs()
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, 'aria-describedby': _d, ...rest } = attrs
  return rest
})

const autoId = useId()
const inputId = computed(() => props.id ?? `${autoId}-input`)
const descId = `${autoId}-desc`

const state = ref(props.defaultChecked)
const checked = computed(() => props.modelValue ?? state.value)
const input = ref<HTMLInputElement>()

const hasLabel = computed(() => !!(props.label || slots.label))
const hasDesc = computed(() => !!(props.description || slots.description))
const describedBy = computed(() => [attrs['aria-describedby'] as string | undefined, hasDesc.value ? descId : null].filter(Boolean).join(' ') || undefined)

function onChange(e: Event) {
  const next = (e.target as HTMLInputElement).checked
  if (props.modelValue === undefined) state.value = next
  emit('update:modelValue', next)
  emit('change', e)
  // A controlled switch the parent didn't update snaps back
  nextTick(() => { if (input.value) input.value.checked = checked.value })
}
</script>

<template>
  <div
    v-bind="rootAttrs"
    class="swc"
    :data-placement="placement === 'end' ? 'end' : 'start'"
    :data-size="size === 'sm' ? 'sm' : 'md'"
    :data-disabled="disabled || undefined"
  >
    <label class="swc-row" :for="inputId">
      <span class="swc-control">
        <input
          v-bind="inputAttrs"
          :id="inputId"
          ref="input"
          type="checkbox"
          role="switch"
          class="swc-input"
          :checked="checked"
          :disabled="disabled"
          :aria-describedby="describedBy"
          @change="onChange"
        >
        <span class="swc-track" aria-hidden="true">
          <span class="swc-thumb" />
        </span>
      </span>
      <span v-if="hasLabel || hasDesc" class="swc-text">
        <span v-if="hasLabel" class="swc-label"><slot name="label">{{ label }}</slot></span>
        <span v-if="hasDesc" :id="descId" class="swc-desc"><slot name="description">{{ description }}</slot></span>
      </span>
    </label>
  </div>
</template>

<style>
.swc {
  --swc-ink: rgba(0, 0, 0, 0.88);
  --swc-subtle: rgba(0, 0, 0, 0.45);
  --swc-off: rgba(0, 0, 0, 0.12);
  --swc-off-hover: rgba(0, 0, 0, 0.18);
  --swc-on: rgba(0, 0, 0, 0.88);
  --swc-on-hover: rgba(0, 0, 0, 0.78);
  --swc-thumb: #ffffff;
  --swc-thumb-on: #ffffff;
  --swc-thumb-shadow: 0 1px 2px rgba(0, 0, 0, 0.18), 0 0 0 0.5px rgba(0, 0, 0, 0.04);
  --swc-thumb-on-shadow: var(--swc-thumb-shadow);
  --swc-focus: rgba(0, 96, 226, 0.7);
  --swc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* The track: --swc-w × --swc-h, the thumb --swc-h minus 4px */
  --swc-w: 32px;
  --swc-h: 20px;

  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--swc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .swc {
  --swc-ink: rgba(255, 255, 255, 0.9);
  --swc-subtle: rgba(255, 255, 255, 0.46);
  --swc-off: rgba(255, 255, 255, 0.16);
  --swc-off-hover: rgba(255, 255, 255, 0.22);
  --swc-on: rgba(255, 255, 255, 0.9);
  --swc-on-hover: rgba(255, 255, 255, 0.8);
  --swc-thumb-on: #161618;
  --swc-thumb-on-shadow: none;
  --swc-focus: rgba(77, 141, 255, 0.8);
}
.swc[data-size="sm"] { --swc-w: 26px; --swc-h: 16px; }

.swc-row { display: flex; align-items: flex-start; gap: 10px; min-width: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
/* At the end: the text first, the switch on the far right */
.swc[data-placement="end"] .swc-row { flex-direction: row-reverse; justify-content: space-between; gap: 16px; }
.swc[data-disabled] .swc-row { cursor: not-allowed; opacity: 0.5; }

/* The switch sits on the first line of the label, centered on it */
.swc-control { position: relative; display: grid; flex: none; place-items: center; height: max(var(--swc-h), 20px); }
.swc-input { position: absolute; inset: -6px; width: calc(100% + 12px); height: calc(100% + 12px); margin: 0; opacity: 0; cursor: inherit; }
.swc-track {
  position: relative;
  display: block;
  width: var(--swc-w);
  height: var(--swc-h);
  border-radius: 999px;
  background: var(--swc-off);
  pointer-events: none;
  transition: background-color 200ms ease;
}
.swc-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(var(--swc-h) - 4px);
  height: calc(var(--swc-h) - 4px);
  border-radius: 999px;
  background: var(--swc-thumb);
  box-shadow: var(--swc-thumb-shadow);
  transition: transform 260ms var(--swc-ease), width 160ms var(--swc-ease);
}
.swc-row:hover .swc-input:not(:disabled):not(:checked) + .swc-track { background: var(--swc-off-hover); }
.swc-input:checked + .swc-track { background: var(--swc-on); }
.swc-row:hover .swc-input:not(:disabled):checked + .swc-track { background: var(--swc-on-hover); }
.swc-input:checked + .swc-track .swc-thumb { transform: translateX(calc(var(--swc-w) - var(--swc-h))); background: var(--swc-thumb-on); box-shadow: var(--swc-thumb-on-shadow); }
/* Pressed: the thumb stretches toward where it's going */
.swc-input:active:not(:disabled) + .swc-track .swc-thumb { width: calc(var(--swc-h) + 1px); }
.swc-input:active:not(:disabled):checked + .swc-track .swc-thumb { transform: translateX(calc(var(--swc-w) - var(--swc-h) - 5px)); }
.swc-input:focus-visible + .swc-track { outline: 2px solid var(--swc-focus); outline-offset: 2px; }

.swc-text { display: grid; flex: 1; min-width: 0; }
.swc-label { color: var(--swc-ink); overflow-wrap: anywhere; }
.swc-desc { font-size: 12px; line-height: 16px; color: var(--swc-subtle); overflow-wrap: anywhere; }

/* Touch screens: a bigger switch and 15px text */
@media (pointer: coarse) {
  .swc { --swc-w: 40px; --swc-h: 24px; font-size: 15px; line-height: 22px; }
  .swc[data-size="sm"] { --swc-w: 34px; --swc-h: 20px; }
  .swc-control { height: max(var(--swc-h), 22px); }
}

@media (prefers-reduced-motion: reduce) {
  .swc-track, .swc-thumb { transition-duration: 1ms; }
}
</style>
