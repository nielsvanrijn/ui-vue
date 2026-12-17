<script lang="ts">
export type PickerEffort = 'low' | 'medium' | 'high'

export interface PickerModel {
  id: string
  name: string
  description?: string
  /** Iconify name – without it the row shows the name's first letter */
  icon?: string
  /** 1–5; leave speed, quality and cost out for a router like Auto and the row says "Varies" */
  speed?: number
  quality?: number
  /** 1–5, 5 is the most expensive */
  cost?: number
  /** First-token time without thinking */
  latencyMs?: number
  /** Dollars per million tokens */
  pricePerM?: number
}

const EFFORTS: { id: PickerEffort, label: string, factor: number }[] = [
  { id: 'low', label: 'Low', factor: 1.6 },
  { id: 'medium', label: 'Medium', factor: 2.5 },
  { id: 'high', label: 'High', factor: 4 },
]
const BARS = ['speed', 'quality', 'cost'] as const
const clamp5 = (n: number | undefined) => Math.max(0, Math.min(5, Math.round(Number(n) || 0)))
const hasBars = (m: PickerModel) => BARS.some(k => m[k] != null)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface ModelPickerProps {
  models: PickerModel[]
  /** Id of the chosen model, for v-model */
  modelValue?: string
  /** Chosen model when uncontrolled – the first model by default */
  defaultValue?: string
  thinking?: boolean
  defaultThinking?: boolean
  webSearch?: boolean
  defaultWebSearch?: boolean
  /** The control only shows while thinking is on */
  effort?: PickerEffort
  defaultEffort?: PickerEffort
  open?: boolean
  defaultOpen?: boolean
  /** Which edge of the trigger the menu lines up with */
  align?: 'start' | 'end'
  /** Use top for a composer at the bottom of the screen */
  side?: 'bottom' | 'top'
}

const props = withDefaults(defineProps<ModelPickerProps>(), {
  modelValue: undefined,
  thinking: undefined,
  defaultThinking: false,
  webSearch: undefined,
  defaultWebSearch: false,
  effort: undefined,
  defaultEffort: 'medium',
  open: undefined,
  defaultOpen: false,
  align: 'start',
  side: 'bottom',
})
const emit = defineEmits<{
  'update:modelValue': [id: string]
  'change': [id: string]
  'update:thinking': [on: boolean]
  'update:webSearch': [on: boolean]
  'update:effort': [effort: PickerEffort]
  'update:open': [open: boolean]
}>()
defineSlots<{
  /** Replaces a model's glyph in the rows and the trigger */
  icon?: (props: { model: PickerModel }) => unknown
}>()

const uid = useId()

// Controlled or not, per value
const valueState = ref(props.defaultValue ?? props.models[0]?.id ?? '')
const thinkingState = ref(props.defaultThinking)
const webState = ref(props.defaultWebSearch)
const effortState = ref<PickerEffort>(props.defaultEffort)
const openState = ref(props.defaultOpen)
const value = computed(() => props.modelValue ?? valueState.value)
const thinkingOn = computed(() => props.thinking ?? thinkingState.value)
const webOn = computed(() => props.webSearch ?? webState.value)
const effortNow = computed(() => props.effort ?? effortState.value)
const isOpen = computed(() => props.open ?? openState.value)

function setValue(id: string) {
  valueState.value = id
  emit('update:modelValue', id)
  emit('change', id)
}
function setThinking(on: boolean) {
  thinkingState.value = on
  emit('update:thinking', on)
}
function setWeb(on: boolean) {
  webState.value = on
  emit('update:webSearch', on)
}
function setEffort(e: PickerEffort) {
  effortState.value = e
  emit('update:effort', e)
}
function setOpen(o: boolean) {
  if (o === isOpen.value) return
  openState.value = o
  emit('update:open', o)
}

const selected = computed(() => props.models.find(m => m.id === value.value) ?? props.models[0])
const selectedIndex = computed(() => Math.max(0, props.models.findIndex(m => m.id === selected.value?.id)))

// The lit row: pointer first, then keyboard, then the chosen model
const hovered = ref<number | null>(null)
const keyboard = ref(false)
const cursor = ref(selectedIndex.value)
const lit = computed(() => hovered.value ?? (keyboard.value ? cursor.value : selectedIndex.value))
const litModel = computed(() => props.models[lit.value] ?? selected.value)
const anyHover = computed(() => hovered.value !== null || keyboard.value)

// The last row
const factor = computed(() => (thinkingOn.value ? EFFORTS.find(e => e.id === effortNow.value)!.factor : 1))
const latency = computed(() => (litModel.value?.latencyMs != null ? (litModel.value.latencyMs * factor.value) / 1000 : null))
const price = computed(() => litModel.value?.pricePerM ?? null)

// Numbers roll to their new values
const reduced = ref(false)
function useRoll(source: () => number | null) {
  const shown = ref(source())
  let raf = 0
  watch(source, (to) => {
    cancelAnimationFrame(raf)
    const from = shown.value
    if (to == null || from == null || reduced.value) {
      shown.value = to
      return
    }
    const t0 = performance.now()
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 420)
      shown.value = from + (to - from) * (1 - (1 - k) ** 3)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
  })
  onBeforeUnmount(() => cancelAnimationFrame(raf))
  return shown
}
const latencyShown = useRoll(() => latency.value)
const priceShown = useRoll(() => price.value)
// Whole dollars unless the target price has cents
const fmtPrice = (n: number) => (Number.isInteger(price.value ?? 0) ? `$${Math.round(n)}` : `$${n.toFixed(2)}`)

// Announced once the values settle, not while they roll
const announce = ref('')
let announceTimer: ReturnType<typeof setTimeout> | undefined
watch([latency, price, litModel], () => {
  clearTimeout(announceTimer)
  if (!isOpen.value) return
  announceTimer = setTimeout(() => {
    const parts = [litModel.value?.name]
    if (latency.value != null) parts.push(`about ${latency.value.toFixed(1)} seconds to first token`)
    if (price.value != null) parts.push(`${fmtPrice(price.value)} per million tokens`)
    announce.value = parts.filter(Boolean).join(', ')
  }, 700)
})

// Open, close and focus
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()

function openMenu(focusList = false) {
  setOpen(true)
  if (focusList) nextTick(() => list.value?.focus({ preventScroll: true }))
}
// The lit row holds while the menu fades out, then falls back to the chosen model
let settleTimer: ReturnType<typeof setTimeout> | undefined
watch(isOpen, (o) => {
  clearTimeout(settleTimer)
  if (o) {
    cursor.value = selectedIndex.value
    return
  }
  settleTimer = setTimeout(() => {
    hovered.value = null
    keyboard.value = false
  }, 320)
})
function closeMenu(refocus = false) {
  setOpen(false)
  if (refocus) trigger.value?.focus({ preventScroll: true })
}
function pick(i: number, refocus = true) {
  const m = props.models[i]
  if (!m) return
  if (m.id !== value.value) setValue(m.id)
  closeMenu(refocus)
}

function onTriggerKey(e: KeyboardEvent) {
  if (['Enter', ' ', 'ArrowDown'].includes(e.key)) {
    e.preventDefault()
    keyboard.value = true
    openMenu(true)
  }
}
function onListKey(e: KeyboardEvent) {
  const n = props.models.length
  if (!n) return
  const move = (i: number) => {
    e.preventDefault()
    keyboard.value = true
    hovered.value = null
    cursor.value = (i + n) % n
    document.getElementById(`${uid}-o-${cursor.value}`)?.scrollIntoView({ block: 'nearest' })
  }
  if (e.key === 'ArrowDown') move(cursor.value + 1)
  else if (e.key === 'ArrowUp') move(cursor.value - 1)
  else if (e.key === 'Home') move(0)
  else if (e.key === 'End') move(n - 1)
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    pick(cursor.value)
  }
}
function onMenuKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeMenu(true)
  }
}

function onDocPointer(e: PointerEvent) {
  if (isOpen.value && root.value && !root.value.contains(e.target as Node)) closeMenu()
}

// Effort is a radio group with one tab stop
const effortRefs = ref<HTMLButtonElement[]>([])
function onEffortKey(e: KeyboardEvent) {
  const i = EFFORTS.findIndex(x => x.id === effortNow.value)
  let next = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = Math.min(EFFORTS.length - 1, i + 1)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = Math.max(0, i - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = EFFORTS.length - 1
  if (next < 0) return
  e.preventDefault()
  setEffort(EFFORTS[next]!.id)
  effortRefs.value[next]?.focus()
}
const effortIndex = computed(() => Math.max(0, EFFORTS.findIndex(x => x.id === effortNow.value)))

// The highlight slides under the chosen effort
const fill = ref({ x: 0, w: 0 })
function measureFill() {
  const b = effortRefs.value[effortIndex.value]
  if (b) fill.value = { x: b.offsetLeft, w: b.offsetWidth }
}
watch([effortIndex, isOpen], () => nextTick(measureFill))

const triggerLabel = computed(() => `Model: ${selected.value?.name ?? 'none'}${thinkingOn.value ? ', extended thinking on' : ''}`)
const glyph = (m: PickerModel) => m.name.trim().charAt(0).toUpperCase()

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('pointerdown', onDocPointer, true)
  measureFill()
  document.fonts?.ready.then(measureFill)
})
onBeforeUnmount(() => {
  clearTimeout(announceTimer)
  clearTimeout(settleTimer)
  document.removeEventListener('pointerdown', onDocPointer, true)
})

/** Lets a demo point at a model as if a pointer were on it */
function point(id: string | null) {
  const i = props.models.findIndex(m => m.id === id)
  hovered.value = i < 0 ? null : i
}
defineExpose({ point, openMenu, closeMenu, pick: (id: string) => pick(props.models.findIndex(m => m.id === id), false) })
</script>

<template>
  <div ref="root" class="mpk">
    <button
      ref="trigger"
      type="button"
      class="mpk-trigger"
      :aria-label="triggerLabel"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      :aria-controls="`${uid}-menu`"
      @click="isOpen ? closeMenu() : openMenu(false)"
      @keydown="onTriggerKey"
    >
      <span class="mpk-glyph" aria-hidden="true">
        <slot v-if="selected" name="icon" :model="selected">
          <UIcon v-if="selected.icon" :name="selected.icon" class="size-2.5" />
          <template v-else>{{ glyph(selected) }}</template>
        </slot>
      </span>
      <span class="mpk-name">
        <Transition name="mpk-swap">
          <span :key="selected?.id" class="truncate">{{ selected?.name }}</span>
        </Transition>
      </span>
      <span class="mpk-bulb" :data-on="thinkingOn || undefined" aria-hidden="true">
        <span><UIcon name="i-lucide-lightbulb" class="block size-4" /></span>
      </span>
      <UIcon name="i-lucide-chevron-down" class="mpk-chev" :data-open="isOpen || undefined" aria-hidden="true" />
    </button>

    <div
      :id="`${uid}-menu`"
      class="mpk-menu"
      :data-open="isOpen || undefined"
      :data-side="side"
      :data-align="align"
      :inert="!isOpen || undefined"
      @keydown="onMenuKey"
    >
      <div class="mpk-body">
        <div class="mpk-head" aria-hidden="true">
          <span class="min-w-0 flex-1">Model</span>
          <span class="mpk-cols"><span>Speed</span><span>Quality</span><span>Cost</span></span>
        </div>

        <div
          ref="list"
          role="listbox"
          tabindex="0"
          class="mpk-list"
          aria-label="Model"
          :aria-activedescendant="`${uid}-o-${keyboard ? cursor : selectedIndex}`"
          @keydown="onListKey"
          @mouseleave="hovered = null"
          @blur="keyboard = false"
        >
          <div
            v-for="(m, i) in models"
            :id="`${uid}-o-${i}`"
            :key="m.id"
            role="option"
            class="mpk-row"
            :aria-selected="m.id === value"
            :data-lit="lit === i || undefined"
            :data-hover="(anyHover && lit === i) || undefined"
            :data-dim="(anyHover && lit !== i) || undefined"
            @mouseenter="hovered = i; keyboard = false"
            @click="pick(i)"
          >
            <span class="mpk-glyph mpk-row-glyph" aria-hidden="true">
              <slot name="icon" :model="m">
                <UIcon v-if="m.icon" :name="m.icon" class="size-2.5" />
                <template v-else>{{ glyph(m) }}</template>
              </slot>
            </span>
            <span class="mpk-row-text">
              <span class="mpk-row-name">
                <span class="truncate">{{ m.name }}</span>
                <span v-if="m.id === value" class="mpk-check" aria-hidden="true"><UIcon name="i-lucide-check" class="size-3" /></span>
              </span>
              <span v-if="m.description" class="mpk-row-desc">{{ m.description }}</span>
            </span>
            <span v-if="hasBars(m)" class="mpk-cols" aria-hidden="true">
              <span v-for="(k, c) in BARS" :key="k" class="mpk-bar">
                <i v-for="s in 5" :key="s" :data-on="s <= clamp5(m[k]) || undefined" :style="{ '--d': `${c * 70 + (s - 1) * 45}ms` }" />
              </span>
            </span>
            <span v-else class="mpk-varies" aria-hidden="true">Varies</span>
            <span class="sr-only">
              {{ hasBars(m) ? `, speed ${clamp5(m.speed)} of 5, quality ${clamp5(m.quality)} of 5, cost ${clamp5(m.cost)} of 5` : ', varies' }}
            </span>
          </div>
        </div>

        <div class="mpk-settings">
          <button type="button" role="switch" class="mpk-setting" :aria-checked="thinkingOn" @click="setThinking(!thinkingOn)">
            <span class="mpk-setting-icon" aria-hidden="true"><UIcon name="i-lucide-lightbulb" class="size-4" /></span>
            <span class="flex-1 text-left">Extended thinking</span>
            <span class="mpk-switch" aria-hidden="true" />
          </button>
          <div class="mpk-effort-wrap" :data-open="thinkingOn || undefined" :inert="!thinkingOn || undefined">
            <div class="min-h-0 overflow-hidden">
              <div class="mpk-effort-row">
                <span :id="`${uid}-effort`" class="mpk-effort-label">Effort</span>
                <div role="radiogroup" class="mpk-effort" :aria-labelledby="`${uid}-effort`" @keydown="onEffortKey">
                  <span class="mpk-effort-fill" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" aria-hidden="true" />
                  <button
                    v-for="(e, i) in EFFORTS"
                    :key="e.id"
                    :ref="(el) => { if (el) effortRefs[i] = el as HTMLButtonElement }"
                    type="button"
                    role="radio"
                    :aria-checked="effortNow === e.id"
                    :tabindex="effortNow === e.id ? 0 : -1"
                    @click="setEffort(e.id)"
                  >
                    {{ e.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <button type="button" role="switch" class="mpk-setting" :aria-checked="webOn" @click="setWeb(!webOn)">
            <span class="mpk-setting-icon" aria-hidden="true"><UIcon name="i-lucide-globe" class="size-4" /></span>
            <span class="flex-1 text-left">Web search</span>
            <span class="mpk-switch" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div class="mpk-foot">
        <span class="min-w-0 flex-1 truncate" aria-hidden="true">
          <template v-if="latencyShown != null">~<b>{{ latencyShown.toFixed(1) }}s</b> first token</template>
          <span v-if="latencyShown != null && priceShown != null" class="mpk-dot"> · </span>
          <template v-if="priceShown != null"><b>{{ fmtPrice(priceShown) }}</b> / M tokens</template>
          <template v-if="latencyShown == null && priceShown == null">Picks the model per message</template>
        </span>
        <span class="mpk-keys" aria-hidden="true"><kbd>↑↓</kbd><kbd>↵</kbd></span>
        <span class="sr-only" aria-live="polite">{{ announce }}</span>
      </div>
    </div>
  </div>
</template>

<style>
.mpk {
  --mpk-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --mpk-fg: rgb(0 0 0 / 0.88);
  --mpk-strong: #000;
  --mpk-sub: rgb(0 0 0 / 0.61);
  --mpk-mute: rgb(0 0 0 / 0.45);
  --mpk-faint: rgb(0 0 0 / 0.27);
  --mpk-icon: rgb(0 0 0 / 0.447);
  --mpk-line: rgb(0 0 0 / 0.06);
  --mpk-hover: rgb(0 0 0 / 0.06);
  --mpk-surface: #fff;
  --mpk-trigger-bg: rgb(0 0 0 / 0.03);
  --mpk-trigger-hover: rgb(0 0 0 / 0.06);
  --mpk-glyph-bg: #fff;
  --mpk-glyph-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 1px -1px rgb(0 0 0 / 0.1);
  --mpk-menu-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  --mpk-on: rgb(0 96 226 / 0.765);
  --mpk-seg: rgb(0 0 0 / 0.06);
  --mpk-seg-on: rgb(0 0 0 / 0.2);
  --mpk-switch: rgb(0 0 0 / 0.1);
  --mpk-ring: rgb(0 0 0 / 0.06);
  --mpk-kbd-ring: rgb(0 0 0 / 0.1);
  position: relative;
  display: inline-flex;
  min-width: 0;
  color: var(--mpk-fg);
  font-size: 13px;
  line-height: 20px;
}
.dark .mpk {
  --mpk-fg: rgb(255 255 255 / 0.9);
  --mpk-strong: #fff;
  --mpk-sub: rgb(255 255 255 / 0.62);
  --mpk-mute: rgb(255 255 255 / 0.46);
  --mpk-faint: rgb(255 255 255 / 0.3);
  --mpk-icon: rgb(255 255 255 / 0.5);
  --mpk-line: rgb(255 255 255 / 0.08);
  --mpk-hover: rgb(255 255 255 / 0.08);
  --mpk-surface: #1c1c1e;
  --mpk-trigger-bg: rgb(255 255 255 / 0.04);
  --mpk-trigger-hover: rgb(255 255 255 / 0.08);
  --mpk-glyph-bg: #2a2a2d;
  --mpk-glyph-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 1px 2px rgb(0 0 0 / 0.4);
  --mpk-menu-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6), 0 1px 2px rgb(0 0 0 / 0.4);
  --mpk-on: #4fb0fe;
  --mpk-seg: rgb(255 255 255 / 0.08);
  --mpk-seg-on: rgb(255 255 255 / 0.24);
  --mpk-switch: rgb(255 255 255 / 0.14);
  --mpk-ring: rgb(255 255 255 / 0.08);
  --mpk-kbd-ring: rgb(255 255 255 / 0.12);
}

.mpk-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  max-width: 100%;
  padding: 0 6px;
  border-radius: 6px;
  background: var(--mpk-trigger-bg);
  color: var(--mpk-fg);
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms, color 160ms;
}
.mpk-trigger:hover { background: var(--mpk-trigger-hover); }
.mpk-trigger:focus-visible { outline: 2px solid var(--mpk-on); outline-offset: 2px; }
.mpk-glyph {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--mpk-glyph-bg);
  box-shadow: var(--mpk-glyph-shadow);
  color: var(--mpk-strong);
  font-size: 10px;
  line-height: 10px;
  font-weight: 500;
}
.mpk-name { display: grid; min-width: 0; }
.mpk-name > * { grid-area: 1 / 1; }
.mpk-bulb {
  display: grid;
  grid-template-columns: 0fr;
  margin-left: -6px;
  color: var(--mpk-on);
  opacity: 0;
  transition: grid-template-columns 360ms var(--mpk-ease), margin 360ms var(--mpk-ease), opacity 280ms 80ms;
}
.mpk-bulb > span { min-width: 0; overflow: hidden; }
.mpk-bulb[data-on] { grid-template-columns: 1fr; margin-left: -2px; opacity: 1; }
.mpk-chev {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-left: -2px;
  color: var(--mpk-icon);
  transition: transform 300ms var(--mpk-ease);
}
.mpk-chev[data-open] { transform: rotate(180deg); }

.mpk-menu {
  position: absolute;
  z-index: 50;
  top: calc(100% + 6px);
  left: 0;
  width: 320px;
  max-width: calc(100vw - 32px);
  border-radius: 10px;
  background: var(--mpk-surface);
  box-shadow: var(--mpk-menu-shadow);
  color: var(--mpk-fg);
  font-weight: 400;
  transform-origin: top left;
  opacity: 0;
  transform: translateY(-4px) scale(0.96);
  visibility: hidden;
  transition: opacity 200ms, transform 320ms var(--mpk-ease), visibility 0s 320ms;
}
.mpk-menu[data-open] { opacity: 1; transform: none; visibility: visible; transition: opacity 200ms, transform 320ms var(--mpk-ease); }
.mpk-menu[data-align='end'] { left: auto; right: 0; transform-origin: top right; }
.mpk-menu[data-side='top'] { top: auto; bottom: calc(100% + 6px); transform-origin: bottom left; }
.mpk-menu[data-side='top'][data-align='end'] { transform-origin: bottom right; }
.mpk-body { padding: 4px; }

.mpk-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 8px 0;
  height: 28px;
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--mpk-mute);
}
.mpk-cols {
  display: grid;
  grid-template-columns: repeat(3, 40px);
  gap: 8px;
  flex-shrink: 0;
}
.mpk-head .mpk-cols > span { display: flex; justify-content: center; white-space: nowrap; }

.mpk-list { display: grid; border-radius: 6px; outline: none; }
.mpk-row {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 90ms ease-out, opacity 200ms;
}
.mpk-row[data-hover] { background: var(--mpk-hover); }
.mpk-row[data-dim] { opacity: 0.55; }
.mpk-list:focus-visible .mpk-row[data-hover] { box-shadow: inset 0 0 0 1px var(--mpk-on); }
.mpk-row-glyph { width: 20px; height: 20px; }
.mpk-row-text { display: grid; flex: 1; min-width: 0; }
.mpk-row-name {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--mpk-strong);
  font-weight: 500;
}
.mpk-check { display: grid; place-items: center; flex-shrink: 0; width: 16px; height: 16px; color: var(--mpk-on); }
.mpk-row-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 16px;
  color: var(--mpk-sub);
}

.mpk-bar { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2px; }
.mpk-bar i {
  height: 4px;
  border-radius: 1px;
  background: var(--mpk-seg);
}
.mpk-bar i[data-on] { background: var(--mpk-seg-on); }
.mpk-row[data-lit] .mpk-bar i[data-on] {
  background: var(--mpk-on);
  transition: background-color 180ms var(--d);
  animation: mpk-pulse 410ms var(--d) backwards;
}
@keyframes mpk-pulse {
  0% { transform: scaleY(1); animation-timing-function: var(--mpk-ease); }
  36% { transform: scaleY(1.6); animation-timing-function: var(--mpk-ease); }
  100% { transform: scaleY(1); }
}
.mpk-varies {
  width: 136px;
  flex-shrink: 0;
  text-align: center;
  font-size: 12px;
  line-height: 16px;
  color: var(--mpk-mute);
}

.mpk-settings {
  margin: 4px -4px 0;
  padding: 4px 4px 0;
  border-top: 1px solid var(--mpk-line);
}
.mpk-setting {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--mpk-fg);
  cursor: pointer;
  transition: background-color 90ms ease-out;
}
.mpk-setting:hover { background: var(--mpk-hover); }
.mpk-setting:focus-visible { outline: 2px solid var(--mpk-on); outline-offset: -2px; }
.mpk-setting-icon { display: grid; place-items: center; width: 20px; height: 16px; color: var(--mpk-icon); transition: color 200ms; }
.mpk-setting[aria-checked='true'] .mpk-setting-icon { color: var(--mpk-fg); }
.mpk-switch {
  position: relative;
  flex-shrink: 0;
  width: 26px;
  height: 16px;
  border-radius: 5px;
  background: var(--mpk-switch);
  transition: background-color 220ms;
}
.mpk-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 3.5px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.16);
  transition: transform 280ms var(--mpk-ease);
}
.mpk-setting[aria-checked='true'] .mpk-switch { background: var(--mpk-on); }
.mpk-setting[aria-checked='true'] .mpk-switch::after { transform: translateX(10px); }

.mpk-effort-wrap {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 420ms var(--mpk-ease), opacity 320ms 100ms;
}
.mpk-effort-wrap[data-open] { grid-template-rows: 1fr; opacity: 1; }
.mpk-effort-row {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 30px;
  padding: 2px 8px 6px 38px;
}
.mpk-effort-label { flex: 1; color: var(--mpk-sub); }
.mpk-effort { position: relative; display: flex; gap: 4px; }
.mpk-effort-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 22px;
  border-radius: 5px;
  background: var(--mpk-hover);
  transition: transform 220ms var(--mpk-ease), width 220ms var(--mpk-ease);
}
.mpk-effort button {
  position: relative;
  height: 22px;
  padding: 0 7px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 0.5px var(--mpk-ring);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--mpk-sub);
  cursor: pointer;
  transition: color 160ms, background-color 160ms;
}
.mpk-effort button[aria-checked='true'] { color: var(--mpk-fg); }
.mpk-effort button:focus-visible { outline: 2px solid var(--mpk-on); outline-offset: 1px; }

.mpk-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 6px 8px 6px 12px;
  border-top: 1px solid var(--mpk-line);
  font-size: 12px;
  line-height: 16px;
  color: var(--mpk-mute);
  font-variant-numeric: tabular-nums;
}
.mpk-foot b { font-weight: 500; color: var(--mpk-fg); }
.mpk-dot { color: var(--mpk-faint); white-space: pre; }
.mpk-keys { display: flex; gap: 2px; }
.mpk-keys kbd {
  display: grid;
  place-items: center;
  height: 20px;
  padding: 0 5px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 0.5px var(--mpk-kbd-ring);
  font-family: inherit;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--mpk-mute);
}

.mpk-swap-enter-active { transition: opacity 300ms ease-out, filter 300ms ease-out; }
.mpk-swap-leave-active { transition: opacity 200ms ease-in-out, filter 200ms ease-in-out; }
.mpk-swap-enter-from, .mpk-swap-leave-to { opacity: 0; filter: blur(2px); }

@media (pointer: coarse) {
  .mpk-trigger { height: 36px; }
  .mpk-row { height: 56px; }
  .mpk-setting { height: 44px; }
  .mpk-effort button { height: 32px; }
  .mpk-effort-fill { height: 32px; }
  .mpk-keys { display: none; }
}
@media (max-width: 332px) {
  .mpk-row-glyph, .mpk-keys { display: none; }
  .mpk-cols { grid-template-columns: repeat(3, 36px); gap: 4px; }
  .mpk-varies { width: 116px; }
}
@media (prefers-reduced-motion: reduce) {
  .mpk *, .mpk-menu { transition: none !important; animation: none !important; }
}
</style>
