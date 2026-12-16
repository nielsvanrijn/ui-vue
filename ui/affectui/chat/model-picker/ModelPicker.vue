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
const cursor = ref(selectedIndex.value)
const lit = computed(() => hovered.value ?? (keyboard.value ? cursor.value : selectedIndex.value))
const keyboard = ref(false)
const litModel = computed(() => props.models[lit.value] ?? selected.value)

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
      const k = Math.min(1, (t - t0) / 380)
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
const fmtPrice = (n: number) => (n >= 10 || Number.isInteger(Math.round(n * 10) / 10) ? `$${Math.round(n)}` : `$${n.toFixed(1)}`)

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
  cursor.value = selectedIndex.value
  setOpen(true)
  if (focusList) nextTick(() => list.value?.focus({ preventScroll: true }))
}
function closeMenu(refocus = false) {
  setOpen(false)
  hovered.value = null
  keyboard.value = false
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

const triggerLabel = computed(() => `Model: ${selected.value?.name ?? 'none'}${thinkingOn.value ? ', extended thinking on' : ''}`)
const glyph = (m: PickerModel) => m.name.trim().charAt(0).toUpperCase()

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('pointerdown', onDocPointer, true)
})
onBeforeUnmount(() => {
  clearTimeout(announceTimer)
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
  <div ref="root" class="mpk relative inline-flex">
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
          <UIcon v-if="selected.icon" :name="selected.icon" class="size-3" />
          <template v-else>{{ glyph(selected) }}</template>
        </slot>
      </span>
      <span class="mpk-name-wrap">
        <Transition name="mpk-fade" mode="out-in">
          <span :key="selected?.id" class="block truncate">{{ selected?.name }}</span>
        </Transition>
      </span>
      <span class="mpk-bulb" :data-on="thinkingOn || undefined" aria-hidden="true">
        <UIcon name="i-lucide-lightbulb" class="size-4 shrink-0" />
      </span>
      <UIcon name="i-lucide-chevron-down" class="mpk-chev size-3.5 shrink-0 text-muted" :data-open="isOpen || undefined" aria-hidden="true" />
    </button>

    <Transition name="mpk-pop">
      <div
        v-if="isOpen"
        :id="`${uid}-menu`"
        class="mpk-menu"
        :data-side="side"
        :data-align="align"
        @keydown="onMenuKey"
      >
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
            :data-hover="(hovered === i || (keyboard && cursor === i && hovered === null)) || undefined"
            :data-dim="(hovered !== null && hovered !== i) || undefined"
            @mouseenter="hovered = i; keyboard = false"
            @click="pick(i)"
          >
            <span class="mpk-glyph mpk-row-glyph" aria-hidden="true">
              <slot name="icon" :model="m">
                <UIcon v-if="m.icon" :name="m.icon" class="size-3" />
                <template v-else>{{ glyph(m) }}</template>
              </slot>
            </span>
            <span class="min-w-0 flex-1">
              <span class="mpk-row-name">
                <span class="truncate">{{ m.name }}</span>
                <UIcon v-if="m.id === value" name="i-lucide-check" class="mpk-check size-3.5 shrink-0" aria-hidden="true" />
              </span>
              <span v-if="m.description" class="mpk-row-desc">{{ m.description }}</span>
            </span>
            <span v-if="hasBars(m)" class="mpk-cols" aria-hidden="true">
              <span v-for="k in BARS" :key="k" class="mpk-bar">
                <i v-for="s in 5" :key="s" :data-on="s <= clamp5(m[k]) || undefined" :style="{ transitionDelay: lit === i ? `${(s - 1) * 45}ms` : '0ms' }" />
              </span>
            </span>
            <span v-else class="mpk-cols mpk-varies" aria-hidden="true">Varies</span>
            <span class="sr-only">
              {{ hasBars(m) ? `, speed ${clamp5(m.speed)} of 5, quality ${clamp5(m.quality)} of 5, cost ${clamp5(m.cost)} of 5` : ', varies' }}
            </span>
          </div>
        </div>

        <div class="mpk-settings">
          <div class="mpk-setting">
            <UIcon name="i-lucide-lightbulb" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            <span :id="`${uid}-think`" class="flex-1">Extended thinking</span>
            <button type="button" role="switch" class="mpk-switch" :aria-checked="thinkingOn" :aria-labelledby="`${uid}-think`" @click="setThinking(!thinkingOn)">
              <span />
            </button>
          </div>
          <div class="mpk-effort-wrap" :data-open="thinkingOn || undefined" :inert="!thinkingOn || undefined">
            <div class="min-h-0 overflow-hidden">
              <div class="mpk-effort-row">
                <span :id="`${uid}-effort`" class="flex-1 text-muted">Effort</span>
                <div role="radiogroup" class="mpk-effort" :aria-labelledby="`${uid}-effort`" :style="{ '--i': effortIndex }" @keydown="onEffortKey">
                  <span class="mpk-effort-fill" aria-hidden="true" />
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
          <div class="mpk-setting">
            <UIcon name="i-lucide-globe" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            <span :id="`${uid}-web`" class="flex-1">Web search</span>
            <button type="button" role="switch" class="mpk-switch" :aria-checked="webOn" :aria-labelledby="`${uid}-web`" @click="setWeb(!webOn)">
              <span />
            </button>
          </div>
        </div>

        <div class="mpk-foot">
          <span class="min-w-0 flex-1 truncate" aria-hidden="true">
            <template v-if="latencyShown != null"><span class="text-dimmed">~</span><b>{{ latencyShown.toFixed(1) }}s</b> first token</template>
            <template v-if="latencyShown != null && priceShown != null"> · </template>
            <template v-if="priceShown != null"><b>{{ fmtPrice(priceShown) }}</b> / M tokens</template>
            <template v-if="latencyShown == null && priceShown == null">Picks the model per message</template>
          </span>
          <span class="mpk-keys" aria-hidden="true"><kbd>↑↓</kbd><kbd>↵</kbd></span>
          <span class="sr-only" aria-live="polite">{{ announce }}</span>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style>
.mpk {
  --mpk-on: #3b82f6;
  --mpk-seg: #ececec;
  --mpk-seg-on: #cacaca;
  --mpk-shadow: 0 10px 30px -8px rgb(0 0 0 / 0.14), 0 2px 6px -2px rgb(0 0 0 / 0.06);
  font-size: 13px;
  line-height: 20px;
}
.dark .mpk,
[data-theme='dark'] .mpk {
  --mpk-on: #4a90e2;
  --mpk-seg: #333336;
  --mpk-seg-on: #57575c;
  --mpk-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.6), 0 2px 6px -2px rgb(0 0 0 / 0.3);
}

.mpk-trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 1.75rem;
  max-width: 100%;
  padding: 0 0.5rem 0 0.25rem;
  border-radius: 0.5rem;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 150ms ease;
}
.mpk-trigger:hover { background: var(--ui-bg-accented); }
.mpk-trigger:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.mpk-name-wrap { min-width: 0; }
.mpk-glyph {
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 0.3125rem;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  font-size: 10px;
  line-height: 1;
  font-weight: 500;
  color: var(--ui-text-highlighted);
}
.dark .mpk-glyph { background: var(--ui-bg-elevated); }
.mpk-bulb {
  display: inline-flex;
  width: 0;
  margin-inline-start: -0.5rem;
  overflow: hidden;
  color: var(--mpk-on);
  opacity: 0;
  transform: scale(0.6);
  transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1), margin 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mpk-bulb[data-on] { width: 1rem; margin-inline-start: -0.125rem; opacity: 1; transform: none; }
.mpk-chev { transition: transform 200ms ease; }
.mpk-chev[data-open] { transform: rotate(180deg); }

.mpk-menu {
  position: absolute;
  z-index: 50;
  top: calc(100% + 0.375rem);
  left: 0;
  width: 320px;
  max-width: calc(100vw - 32px);
  border-radius: 0.75rem;
  background: var(--ui-bg);
  box-shadow: var(--mpk-shadow), 0 0 0 1px var(--ui-border);
  transform-origin: top left;
}
.mpk-menu[data-align='end'] { left: auto; right: 0; transform-origin: top right; }
.mpk-menu[data-side='top'] { top: auto; bottom: calc(100% + 0.375rem); transform-origin: bottom left; }
.mpk-menu[data-side='top'][data-align='end'] { transform-origin: bottom right; }

.mpk-head {
  display: flex;
  align-items: center;
  padding: 0.75rem 0.75rem 0.25rem;
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ui-text-muted);
}
.mpk-head .mpk-cols > span { width: auto; }
.mpk-cols {
  display: grid;
  grid-template-columns: repeat(3, 2.5rem);
  gap: 0.5rem;
  flex-shrink: 0;
  text-align: center;
}
.mpk-head .mpk-cols { gap: 0.5rem; }
.mpk-head .mpk-cols > span { justify-self: center; }

.mpk-list { padding: 0 0.25rem 0.25rem; outline: none; }
.mpk-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3rem;
  padding: 0.3125rem 0.5rem 0.3125rem 0.5rem;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: background-color 150ms ease;
}
.mpk-row[data-hover] { background: var(--ui-bg-elevated); }
.dark .mpk-row[data-hover] { background: var(--ui-bg-accented); }
.mpk-list:focus-visible .mpk-row[data-hover] { box-shadow: inset 0 0 0 2px var(--ui-primary); }
.mpk-row-glyph { width: 1.375rem; height: 1.375rem; border-radius: 0.375rem; }
.mpk-row-name {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  color: var(--ui-text-highlighted);
  line-height: 1.25rem;
  font-weight: 500;
  transition: color 160ms ease;
}
.mpk-row-desc {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1rem;
  color: var(--ui-text-muted);
  transition: color 160ms ease;
}
.mpk-row[data-dim] .mpk-row-name,
.mpk-row[data-dim] .mpk-row-desc { color: var(--ui-text-dimmed); }
.mpk-row[data-dim] .mpk-row-glyph { opacity: 0.6; }
.mpk-row[data-dim] .mpk-check { opacity: 0.55; }
.mpk-check { color: var(--mpk-on); }
.mpk-row[data-dim] .mpk-check { color: var(--mpk-on); }

.mpk-bar { display: flex; gap: 1.5px; justify-content: center; }
.mpk-bar i {
  width: 5px;
  height: 4px;
  border-radius: 1px;
  background: var(--mpk-seg);
  transition: background-color 180ms ease;
}
.mpk-bar i[data-on] { background: var(--mpk-seg-on); }
.mpk-row[data-lit] .mpk-bar i[data-on] { background: var(--mpk-on); }
.mpk-row[data-dim] .mpk-bar i { background: var(--mpk-seg); }
.mpk-row[data-dim] .mpk-bar i[data-on] { background: color-mix(in oklab, var(--mpk-seg-on) 55%, var(--mpk-seg)); }
.mpk-varies { display: block; font-size: 12px; line-height: 16px; color: var(--ui-text-dimmed); }
.mpk-varies { grid-template-columns: none; width: calc(7.5rem + 1rem); }

.mpk-settings {
  padding: 0.375rem 0.75rem;
  border-top: 1px solid var(--ui-border);
}
.mpk-setting {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  height: 2rem;
  color: var(--ui-text-highlighted);
}
.mpk-switch {
  position: relative;
  flex-shrink: 0;
  width: 1.625rem;
  height: 1rem;
  border-radius: 999px;
  background: var(--ui-bg-accented);
  cursor: pointer;
  transition: background-color 180ms ease;
}
.mpk-switch > span {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mpk-switch[aria-checked='true'] { background: var(--mpk-on); }
.mpk-switch[aria-checked='true'] > span { transform: translateX(0.625rem); }
.mpk-switch:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

.mpk-effort-wrap {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
}
.mpk-effort-wrap[data-open] { grid-template-rows: 1fr; opacity: 1; }
.mpk-effort-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  height: 2rem;
  padding-inline-start: 1.75rem;
}
.mpk-effort {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 0.25rem;
}
.mpk-effort button {
  position: relative;
  height: 1.375rem;
  padding: 0 0.4375rem;
  border-radius: 0.375rem;
  box-shadow: inset 0 0 0 1px var(--ui-border);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: color 160ms ease;
}
.mpk-effort button[aria-checked='true'] { color: var(--ui-text-highlighted); box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.mpk-effort button:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.mpk-effort-fill { display: none; }
.mpk-effort button[aria-checked='true'] { background: var(--ui-bg-elevated); }
.dark .mpk-effort button[aria-checked='true'] { background: var(--ui-bg-accented); }

.mpk-foot {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.5rem;
  padding: 0 0.5rem 0 0.75rem;
  border-top: 1px solid var(--ui-border);
  font-size: 12px;
  line-height: 16px;
  color: var(--ui-text-muted);
}
.mpk-foot b { font-weight: 500; color: var(--ui-text-highlighted); font-variant-numeric: tabular-nums; }
.mpk-keys { display: flex; gap: 0.1875rem; }
.mpk-keys kbd {
  display: inline-grid;
  place-items: center;
  min-width: 1.25rem;
  height: 1.1875rem;
  padding: 0 0.25rem;
  border-radius: 0.3125rem;
  box-shadow: inset 0 0 0 1px var(--ui-border);
  font-family: inherit;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-text-muted);
}

.mpk-pop-enter-active, .mpk-pop-leave-active { transition: opacity 150ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.mpk-pop-enter-from, .mpk-pop-leave-to { opacity: 0; transform: scale(0.96); }
.mpk-fade-enter-active, .mpk-fade-leave-active { transition: opacity 140ms ease; }
.mpk-fade-enter-from, .mpk-fade-leave-to { opacity: 0; }

@media (pointer: coarse) {
  .mpk-trigger { height: 2.25rem; }
  .mpk-row { min-height: 3.5rem; }
  .mpk-setting, .mpk-effort-row { height: 2.75rem; }
  .mpk-effort button { height: 2rem; }
  .mpk-keys { display: none; }
}
@media (max-width: 332px) {
  .mpk-row-glyph, .mpk-keys { display: none; }
  .mpk-cols { grid-template-columns: repeat(3, 2.25rem); gap: 0.25rem; }
}
@media (prefers-reduced-motion: reduce) {
  .mpk *, .mpk-menu { transition: none !important; animation: none !important; }
}
</style>
