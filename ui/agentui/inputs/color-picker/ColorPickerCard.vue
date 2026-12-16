<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { clamp, COMPLETE, FALLBACK, format, hueName, paint, parse, toHsva, toRgba, type ColorPreset, type Hsva } from './color'

// The area, the sliders, the hex field and the presets – shared by ColorPicker and ColorPickerPanel
const props = defineProps<{
  modelValue: string
  alpha?: boolean
  presets?: ColorPreset[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const c = ref<Hsva>(toHsva(parse(props.modelValue) ?? parse(FALLBACK)!, 0, props.alpha))
const draft = ref<string | null>(null)
const bad = ref(false)
const area = ref<HTMLElement>()
const hue = ref<HTMLElement>()
const opa = ref<HTMLElement>()

// A new value from outside: follow it, but keep the hue when the color is a gray (it has none of its own)
watch(() => props.modelValue, (v) => {
  const p = parse(v)
  if (p && format(p, !!props.alpha) !== format(toRgba(c.value), !!props.alpha)) c.value = toHsva(p, c.value.h, props.alpha, c.value.s)
})

const rgb = computed(() => toRgba(c.value))
const hex = computed(() => format(rgb.value, !!props.alpha))
function set(next: Hsva) {
  c.value = next
  const out = format(toRgba(next), !!props.alpha)
  if (out !== props.modelValue) emit('update:modelValue', out)
}

const S = computed(() => Math.round(c.value.s * 100))
const V = computed(() => Math.round(c.value.v * 100))
const H = computed(() => Math.round(c.value.h))
const A = computed(() => Math.round(c.value.a * 100))

const list = computed(() => (props.presets ?? []).map(p => (typeof p === 'string' ? { value: p, label: p.toUpperCase() } : p)))
const picked = computed(() => list.value.findIndex((p) => {
  const q = parse(p.value)
  return !!q && format(q, !!props.alpha) === hex.value
}))

function commit(t: string) {
  const p = parse(t)
  if (p) set(toHsva(props.alpha ? p : { ...p, a: 1 }, c.value.h, props.alpha, c.value.s))
  return !!p
}

/* Press and drag: the pointer is captured, so dragging past the card keeps working */
function drag(el: () => HTMLElement | undefined, to: (x: number, y: number) => void, isArea = false) {
  const at = (e: PointerEvent) => {
    const node = el()
    if (!node) return
    const r = node.getBoundingClientRect()
    // A slider's knob stops half its track's height from each end; the area's thumb reaches the corners
    const inset = isArea ? 0 : r.height / 2
    to(clamp((e.clientX - r.left - inset) / Math.max(1, r.width - inset * 2), 0, 1), clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1))
  }
  return {
    onPointerdown: (e: PointerEvent) => {
      if (e.button !== 0) return
      el()?.setPointerCapture(e.pointerId)
      el()?.focus({ preventScroll: true })
      e.preventDefault()
      at(e)
    },
    onPointermove: (e: PointerEvent) => {
      if (el()?.hasPointerCapture(e.pointerId)) at(e)
    },
    onPointerup: (e: PointerEvent) => {
      if (el()?.hasPointerCapture(e.pointerId)) el()!.releasePointerCapture(e.pointerId)
    },
  }
}
const areaDrag = drag(() => area.value, (x, y) => set({ ...c.value, s: x, v: 1 - y }), true)
const hueDrag = drag(() => hue.value, x => set({ ...c.value, h: x * 360 }))
const opaDrag = drag(() => opa.value, x => set({ ...c.value, a: Math.round(x * 100) / 100 }))

/** Arrows ±1, with Shift ±10, Page Up / Down ±10, Home and End – the new value, or null for any other key */
function keyStep(e: KeyboardEvent, now: number, max: number) {
  const step = e.shiftKey ? 10 : 1
  const next: Record<string, number> = {
    ArrowRight: now + step,
    ArrowUp: now + step,
    ArrowLeft: now - step,
    ArrowDown: now - step,
    PageUp: now + 10,
    PageDown: now - 10,
    Home: 0,
    End: max,
  }
  if (!(e.key in next)) return null
  e.preventDefault()
  return clamp(next[e.key]!, 0, max)
}

function onAreaKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 10 : 1
  const moves: Record<string, [number, number]> = {
    ArrowRight: [step, 0],
    ArrowLeft: [-step, 0],
    ArrowUp: [0, step],
    ArrowDown: [0, -step],
    PageUp: [0, 10],
    PageDown: [0, -10],
    Home: [-100, 0],
    End: [100, 0],
  }
  const m = moves[e.key]
  if (!m) return
  e.preventDefault()
  set({ ...c.value, s: clamp(S.value + m[0], 0, 100) / 100, v: clamp(V.value + m[1], 0, 100) / 100 })
}
function onHueKey(e: KeyboardEvent) {
  const v = keyStep(e, H.value, 360)
  if (v != null) set({ ...c.value, h: v })
}
function onOpaKey(e: KeyboardEvent) {
  const v = keyStep(e, A.value, 100)
  if (v != null) set({ ...c.value, a: v / 100 })
}

function onInput(e: Event) {
  const t = (e.target as HTMLInputElement).value
  draft.value = t
  bad.value = false
  // Six or eight digits, or a closed rgb(…), apply as you type; #rgb waits for Enter, so it doesn't flash
  if (COMPLETE.test(t.trim())) commit(t)
}
function onBlur() {
  if (draft.value != null) commit(draft.value)
  draft.value = null
  bad.value = false
}
function onEnter(e: KeyboardEvent) {
  if (e.key !== 'Enter' || draft.value == null) return
  e.preventDefault()
  if (commit(draft.value)) draft.value = null
  else bad.value = true
}

function pickPreset(value: string) {
  const q = parse(value)
  if (q) set(toHsva(props.alpha ? q : { ...q, a: 1 }, c.value.h, props.alpha, c.value.s))
}
function onPresetKey(e: KeyboardEvent, i: number) {
  const n = list.value.length
  const back = getComputedStyle(e.currentTarget as Element).direction === 'rtl'
  const d = ({ ArrowRight: back ? -1 : 1, ArrowDown: 1, ArrowLeft: back ? 1 : -1, ArrowUp: -1 } as Record<string, number>)[e.key]
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : d != null ? (i + d + n) % n : null
  if (to == null) return
  e.preventDefault()
  const next = (e.currentTarget as HTMLElement).parentElement?.children[to] as HTMLButtonElement | undefined
  next?.focus()
  next?.click()
}

const panelStyle = computed(() => ({
  '--clpc-c': paint(rgb.value),
  '--clpc-solid': paint({ ...rgb.value, a: 1 }),
  '--clpc-hue': `hsl(${H.value} 100% 50%)`,
}))
</script>

<template>
  <div class="clpc__panel" :style="panelStyle">
    <div
      ref="area"
      class="clpc__area"
      role="slider"
      tabindex="0"
      dir="ltr"
      aria-label="Saturation and brightness"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="S"
      :aria-valuetext="`Saturation ${S}%, brightness ${V}%`"
      v-on="areaDrag"
      @keydown="onAreaKey"
    >
      <span class="clpc__thumb" :style="{ left: `${c.s * 100}%`, top: `${(1 - c.v) * 100}%` }" />
    </div>

    <div
      ref="hue"
      class="clpc__slider clpc__slider--hue"
      role="slider"
      tabindex="0"
      dir="ltr"
      aria-label="Hue"
      aria-orientation="horizontal"
      aria-valuemin="0"
      aria-valuemax="360"
      :aria-valuenow="H"
      :aria-valuetext="`${H}°, ${hueName(H)}`"
      v-on="hueDrag"
      @keydown="onHueKey"
    >
      <span class="clpc__knob" :style="{ '--p': c.h / 360, 'background': `hsl(${H} 100% 50%)` }" />
    </div>

    <div
      v-if="alpha"
      ref="opa"
      class="clpc__slider clpc__slider--alpha"
      role="slider"
      tabindex="0"
      dir="ltr"
      aria-label="Opacity"
      aria-orientation="horizontal"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="A"
      :aria-valuetext="`${A}%`"
      v-on="opaDrag"
      @keydown="onOpaKey"
    >
      <span class="clpc__knob" :style="{ '--p': c.a }" />
    </div>

    <div class="clpc__fields">
      <span class="clpc__preview" aria-hidden="true" />
      <label class="clpc__hex" :data-invalid="bad || undefined">
        <span class="clpc__hash" aria-hidden="true">#</span>
        <input
          class="clpc__input"
          :value="draft ?? hex.slice(1).toUpperCase()"
          aria-label="Hex color"
          :aria-invalid="bad || undefined"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
          @input="onInput"
          @blur="onBlur"
          @keydown="onEnter"
        >
      </label>
      <span v-if="alpha" class="clpc__pct">{{ A }}%</span>
    </div>

    <div v-if="list.length" class="clpc__presets" role="radiogroup" aria-label="Presets">
      <button
        v-for="(p, i) in list"
        :key="`${p.value}-${i}`"
        type="button"
        role="radio"
        class="clpc__preset"
        :aria-checked="i === picked"
        :aria-label="p.label"
        :title="p.label"
        :tabindex="i === (picked >= 0 ? picked : 0) ? 0 : -1"
        :style="{ '--clpc-p': p.value }"
        @click="pickPreset(p.value)"
        @keydown="onPresetKey($event, i)"
      />
    </div>
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .clpc */
.clpc {
  --clpc-ink: rgba(0, 0, 0, 0.88);
  --clpc-strong: #000;
  --clpc-muted: rgba(0, 0, 0, 0.45);
  --clpc-surface: #fff;
  --clpc-overlay: #fff;
  --clpc-hairline: rgba(0, 0, 0, 0.1);
  --clpc-check: #e6e6e6;
  --clpc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --clpc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.14), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --clpc-edge-focus: 0 0 0 1px rgba(0, 0, 0, 0.28), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
  --clpc-danger-edge: rgba(229, 72, 77, 0.8);
  --clpc-pop-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --clpc-focus: rgba(0, 96, 226, 0.7);
  --clpc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --clpc-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  --h: 28px;
  --radius: 6px;

  position: relative;
  display: inline-flex;
  min-width: 0;
  vertical-align: middle;
  font-size: 13px;
  line-height: 20px;
  color: var(--clpc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .clpc {
  --clpc-ink: rgba(255, 255, 255, 0.9);
  --clpc-strong: #fff;
  --clpc-muted: rgba(255, 255, 255, 0.46);
  --clpc-surface: #1f1f22;
  --clpc-overlay: #1b1b1e;
  --clpc-hairline: rgba(255, 255, 255, 0.14);
  --clpc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px rgba(0, 0, 0, 0.4);
  --clpc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.24), 0 1px 2px rgba(0, 0, 0, 0.4);
  --clpc-edge-focus: 0 0 0 1px rgba(255, 255, 255, 0.34);
  --clpc-danger-edge: rgba(255, 99, 105, 0.8);
  --clpc-pop-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --clpc-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}
.clpc[data-size="sm"] { --h: 24px; }
.clpc--inline { display: block; }
.clpc *, .clpc *::before, .clpc *::after { box-sizing: border-box; }

.clpc__panel { display: grid; gap: 12px; width: 232px; max-width: 100%; }
.clpc--inline .clpc__panel { width: 100%; }

/* Saturation left to right, brightness bottom to top, over the hue */
.clpc__area {
  position: relative;
  height: 148px;
  border-radius: var(--radius);
  background: linear-gradient(to top, #000, rgba(0, 0, 0, 0)), linear-gradient(to right, #fff, rgba(255, 255, 255, 0)), var(--clpc-hue);
  box-shadow: inset 0 0 0 0.5px var(--clpc-hairline);
  cursor: crosshair;
  touch-action: none;
  user-select: none;
}
.clpc__thumb, .clpc__knob {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  box-shadow: 0 0 0 2px #fff, 0 0 0 2.5px rgba(0, 0, 0, 0.18), 0 1px 4px 1px rgba(0, 0, 0, 0.24);
}
.clpc__thumb { width: 12px; height: 12px; margin: -6px 0 0 -6px; background: var(--clpc-solid); }

/* The sliders: a 10px rail, the knob stops half its height from each end */
.clpc__slider { position: relative; height: 10px; border-radius: 999px; cursor: pointer; touch-action: none; user-select: none; box-shadow: inset 0 0 0 0.5px var(--clpc-hairline); }
.clpc__slider--hue { background: linear-gradient(to right, #f00 0%, #ff0 16.67%, #0f0 33.33%, #0ff 50%, #00f 66.67%, #f0f 83.33%, #f00 100%); }
.clpc__slider--alpha { background: linear-gradient(to right, transparent, var(--clpc-solid)), repeating-conic-gradient(var(--clpc-check) 0 25%, #fff 0 50%) 0 0 / 8px 8px; }
.clpc__knob { top: 50%; left: calc(5px + (100% - 10px) * var(--p)); width: 14px; height: 14px; margin: -7px 0 0 -7px; background: transparent; }
.clpc__slider--alpha .clpc__knob { background: linear-gradient(var(--clpc-c), var(--clpc-c)), repeating-conic-gradient(var(--clpc-check) 0 25%, #fff 0 50%) 0 0 / 6px 6px; }
.clpc__area:focus-visible, .clpc__slider:focus-visible { outline: 2px solid var(--clpc-focus); outline-offset: 2px; }

/* The hex field: no ring, only its edge firms up */
.clpc__fields { display: flex; align-items: center; gap: 8px; min-width: 0; }
.clpc__swatch, .clpc__preview {
  flex: none;
  background: linear-gradient(var(--clpc-c), var(--clpc-c)), repeating-conic-gradient(var(--clpc-check) 0 25%, #fff 0 50%) 0 0 / 8px 8px;
  box-shadow: inset 0 0 0 0.5px var(--clpc-hairline);
}
.clpc__preview { width: 28px; height: 28px; border-radius: var(--radius); }
.clpc__hex {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 2px;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  border-radius: var(--radius);
  background: var(--clpc-surface);
  box-shadow: var(--clpc-shadow);
  cursor: text;
  transition: box-shadow 140ms ease;
}
.clpc__hex:hover { box-shadow: var(--clpc-shadow-hover); }
.clpc__hex:focus-within { box-shadow: var(--clpc-edge-focus); }
.clpc__hex[data-invalid] { box-shadow: 0 0 0 1px var(--clpc-danger-edge); }
.clpc__hash { flex: none; font-family: var(--clpc-mono); font-size: 12px; color: var(--clpc-muted); }
.clpc__input {
  flex: 1 1 auto;
  width: 0;
  min-width: 0;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  font-family: var(--clpc-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--clpc-strong);
}
.clpc__pct { flex: none; width: 36px; font-size: 12px; line-height: 16px; text-align: end; font-variant-numeric: tabular-nums; color: var(--clpc-muted); }

/* Presets: round swatches; the chosen one gets a ring in its own color */
.clpc__presets { display: flex; flex-wrap: wrap; gap: 8px; padding: 2px; }
.clpc__preset {
  flex: none;
  width: 20px;
  height: 20px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: linear-gradient(var(--clpc-p), var(--clpc-p)), repeating-conic-gradient(var(--clpc-check) 0 25%, #fff 0 50%) 0 0 / 8px 8px;
  box-shadow: inset 0 0 0 0.5px var(--clpc-hairline);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: transform 140ms var(--clpc-ease), box-shadow 140ms ease;
}
.clpc__preset:hover { transform: scale(1.1); }
.clpc__preset[aria-checked="true"] { box-shadow: inset 0 0 0 0.5px var(--clpc-hairline), 0 0 0 2px var(--clpc-overlay), 0 0 0 3.5px var(--clpc-p); }
.clpc__preset:focus-visible { outline: 2px solid var(--clpc-focus); outline-offset: 2px; }

/* Touch screens: bigger thumbs and swatches, and 16px in the field so iOS doesn't zoom in */
@media (pointer: coarse) {
  .clpc { --h: 36px; }
  .clpc[data-size="sm"] { --h: 32px; }
  .clpc__area { height: 168px; }
  .clpc__slider { height: 14px; }
  .clpc__knob { left: calc(7px + (100% - 14px) * var(--p)); width: 20px; height: 20px; margin: -10px 0 0 -10px; }
  .clpc__thumb { width: 16px; height: 16px; margin: -8px 0 0 -8px; }
  .clpc__panel { gap: 14px; }
  .clpc__hex, .clpc__preview { height: 36px; }
  .clpc__preview { width: 36px; }
  .clpc__input { font-size: 16px; }
  .clpc__presets { gap: 10px; }
  .clpc__preset { width: 28px; height: 28px; }
}
@media (prefers-reduced-motion: reduce) {
  .clpc__preset { transition: none; }
  .clpc__preset:hover { transform: none; }
}
</style>
