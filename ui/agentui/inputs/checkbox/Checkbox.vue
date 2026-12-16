<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useAttrs, useId, useSlots, watch } from 'vue'

defineOptions({ inheritAttrs: false })

export interface CheckboxProps {
  /** Controlled state, for v-model */
  modelValue?: boolean
  defaultChecked?: boolean
  /** Shown next to the box; clicking it toggles */
  label?: string
  /** A quiet second line under the label */
  description?: string
  /** "Some of them" – a dash instead of the check, e.g. for Select all */
  indeterminate?: boolean
  /** Marks it invalid and shows this under it */
  error?: string
  /** plain: the box and its text · card: a bordered row that is clickable as a whole and lights up when checked */
  variant?: 'plain' | 'card'
  disabled?: boolean
  id?: string
}

const props = withDefaults(defineProps<CheckboxProps>(), {
  modelValue: undefined,
  defaultChecked: false,
  indeterminate: false,
  variant: 'plain',
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [checked: boolean], 'change': [e: Event] }>()
const slots = useSlots()
defineSlots<{ label?: () => unknown, description?: () => unknown, error?: () => unknown }>()

// class and style go on the wrapper, everything else (name, value, required, aria-*) on the real input
const attrs = useAttrs()
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, 'aria-describedby': _d, ...rest } = attrs
  return rest
})

const autoId = useId()
const inputId = computed(() => props.id ?? `${autoId}-input`)
const descId = `${autoId}-desc`
const errorId = `${autoId}-error`

const state = ref(props.defaultChecked)
const checked = computed(() => props.modelValue ?? state.value)
const input = ref<HTMLInputElement>()

const hasLabel = computed(() => !!(props.label || slots.label))
const hasDesc = computed(() => !!(props.description || slots.description))
const showsError = computed(() => !!(props.error || slots.error))
const describedBy = computed(() => [attrs['aria-describedby'] as string | undefined, hasDesc.value ? descId : null, showsError.value ? errorId : null].filter(Boolean).join(' ') || undefined)

// Indeterminate is a DOM property, not an attribute
function sync() {
  if (!input.value) return
  input.value.indeterminate = props.indeterminate
  input.value.checked = checked.value
}
onMounted(sync)
watch(() => props.indeterminate, sync)

function onChange(e: Event) {
  const next = (e.target as HTMLInputElement).checked
  if (props.modelValue === undefined) state.value = next
  emit('update:modelValue', next)
  emit('change', e)
  // A controlled box that the parent didn't update snaps back, and the dash comes back if still asked for
  nextTick(sync)
}
</script>

<template>
  <div
    v-bind="rootAttrs"
    class="chk"
    :data-variant="variant === 'card' ? 'card' : 'plain'"
    :data-invalid="showsError || undefined"
    :data-disabled="disabled || undefined"
  >
    <label class="chk-row" :for="inputId">
      <span class="chk-control">
        <input
          v-bind="inputAttrs"
          :id="inputId"
          ref="input"
          type="checkbox"
          class="chk-input"
          :checked="checked"
          :disabled="disabled"
          :aria-invalid="showsError || undefined"
          :aria-describedby="describedBy"
          :data-indeterminate="indeterminate || undefined"
          @change="onChange"
        >
        <span class="chk-box" aria-hidden="true">
          <svg class="chk-mark" viewBox="0 0 16 16" width="16" height="16">
            <path class="chk-tick" d="M4 8.5 6.75 11.25 12 5" pathLength="1" />
            <path class="chk-dash" d="M4.5 8h7" pathLength="1" />
          </svg>
        </span>
      </span>
      <span v-if="hasLabel || hasDesc" class="chk-text">
        <span v-if="hasLabel" class="chk-label"><slot name="label">{{ label }}</slot></span>
        <span v-if="hasDesc" :id="descId" class="chk-desc"><slot name="description">{{ description }}</slot></span>
      </span>
    </label>
    <p v-if="showsError" :id="errorId" class="chk-error" aria-live="polite">
      <slot name="error">{{ error }}</slot>
    </p>
  </div>
</template>

<style>
.chk {
  --chk-ink: rgba(0, 0, 0, 0.88);
  --chk-subtle: rgba(0, 0, 0, 0.45);
  --chk-surface: #ffffff;
  --chk-edge: rgba(0, 0, 0, 0.18);
  --chk-edge-hover: rgba(0, 0, 0, 0.32);
  --chk-fill: rgba(0, 0, 0, 0.88);
  --chk-on-fill: #ffffff;
  --chk-card-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --chk-card-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 4px 12px -6px rgba(0, 0, 0, 0.09), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --chk-card-shadow-on: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --chk-card-wash: rgba(0, 0, 0, 0.025);
  --chk-danger: #c4320a;
  --chk-focus: rgba(0, 96, 226, 0.7);
  --chk-ease: cubic-bezier(0.22, 1, 0.36, 1);

  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--chk-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .chk {
  --chk-ink: rgba(255, 255, 255, 0.9);
  --chk-subtle: rgba(255, 255, 255, 0.46);
  --chk-surface: #1c1c1e;
  --chk-edge: rgba(255, 255, 255, 0.22);
  --chk-edge-hover: rgba(255, 255, 255, 0.36);
  --chk-fill: rgba(255, 255, 255, 0.9);
  --chk-on-fill: #161618;
  --chk-card-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --chk-card-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 6px 14px -6px rgba(0, 0, 0, 0.45);
  --chk-card-shadow-on: 0 0 0 0.5px rgba(255, 255, 255, 0.18), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --chk-card-wash: rgba(255, 255, 255, 0.045);
  --chk-danger: #ff8a7a;
  --chk-focus: rgba(77, 141, 255, 0.8);
}

.chk-row { display: flex; align-items: flex-start; gap: 10px; min-width: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.chk[data-disabled] .chk-row { cursor: not-allowed; opacity: 0.5; }

/* The box sits on the first line of the label, centered on it */
.chk-control { position: relative; display: grid; flex: none; place-items: center; width: 16px; height: 20px; }
/* The real input covers the box and a bit more, for touch – invisible, but it takes the clicks and the focus */
.chk-input { position: absolute; inset: -6px; width: calc(100% + 12px); height: calc(100% + 12px); margin: 0; opacity: 0; cursor: inherit; }
.chk-box {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border-radius: 4.5px;
  background: var(--chk-surface);
  box-shadow: inset 0 0 0 1px var(--chk-edge), 0 1px 1px rgba(0, 0, 0, 0.04);
  color: var(--chk-on-fill);
  pointer-events: none;
  transition: background-color 160ms ease, box-shadow 160ms ease, transform 160ms var(--chk-ease);
}
.chk-row:hover .chk-input:not(:checked):not(:indeterminate):not(:disabled) + .chk-box { box-shadow: inset 0 0 0 1px var(--chk-edge-hover), 0 1px 1px rgba(0, 0, 0, 0.04); }
.chk-input:active:not(:disabled) + .chk-box { transform: scale(0.9); }
.chk-input:is(:checked, :indeterminate) + .chk-box { background: var(--chk-fill); box-shadow: none; }
.chk-input:focus-visible + .chk-box { outline: 2px solid var(--chk-focus); outline-offset: 2px; }
.chk[data-invalid] .chk-input:not(:checked) + .chk-box { box-shadow: inset 0 0 0 1px var(--chk-danger); }

/* The check draws itself; the dash grows from the middle */
.chk-mark { display: block; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.chk-tick, .chk-dash { stroke-dasharray: 1; stroke-dashoffset: 1; }
.chk-input:checked:not(:indeterminate) + .chk-box .chk-tick { stroke-dashoffset: 0; transition: stroke-dashoffset 260ms 40ms var(--chk-ease); }
.chk-input:indeterminate + .chk-box .chk-dash { stroke-dashoffset: 0; transition: stroke-dashoffset 200ms var(--chk-ease); }

.chk-text { display: grid; min-width: 0; }
.chk-label { color: var(--chk-ink); overflow-wrap: anywhere; }
.chk-desc { font-size: 12px; line-height: 16px; color: var(--chk-subtle); overflow-wrap: anywhere; }
.chk-error { margin: 0 0 0 26px; font-size: 12px; line-height: 16px; color: var(--chk-danger); overflow-wrap: anywhere; animation: chk-message 260ms var(--chk-ease); }

/* Card: a bordered row, clickable as a whole – checked, it takes a faint gray fill */
.chk[data-variant="card"] .chk-row {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--chk-surface);
  box-shadow: var(--chk-card-shadow);
  transition: box-shadow 200ms ease, background-color 200ms ease;
}
.chk[data-variant="card"]:not([data-disabled]) .chk-row:hover { box-shadow: var(--chk-card-shadow-hover); }
.chk[data-variant="card"] .chk-row:has(.chk-input:checked) { background: var(--chk-card-wash); box-shadow: var(--chk-card-shadow-on); }
.chk[data-variant="card"]:not([data-disabled]) .chk-row:has(.chk-input:checked):hover { box-shadow: var(--chk-card-shadow-hover); }
.chk[data-variant="card"] .chk-label { font-weight: 500; }
.chk[data-variant="card"] .chk-error { margin-left: 2px; }

@media (pointer: coarse) {
  .chk { font-size: 15px; line-height: 22px; }
  .chk-control { width: 20px; height: 22px; }
  .chk-box { width: 20px; height: 20px; border-radius: 5.5px; }
  .chk-mark { width: 18px; height: 18px; }
}

@keyframes chk-message {
  from { opacity: 0; transform: translateY(-3px); filter: blur(2px); }
}

@media (prefers-reduced-motion: reduce) {
  .chk *, .chk-row { transition-duration: 1ms !important; animation-duration: 1ms !important; }
}
</style>
