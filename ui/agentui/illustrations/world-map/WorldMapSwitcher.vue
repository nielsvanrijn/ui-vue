<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import type { Continent } from './continents'

export interface ContinentOption { value: Continent, name: string, label: string }

const props = defineProps<{ value: Continent, options: ContinentOption[] }>()
const emit = defineEmits<{ change: [continent: Continent] }>()

const id = `ui-wm-menu${useId().replace(/[^\w-]/g, '')}`
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLDivElement>()
const rows: HTMLDivElement[] = []
const open = ref(false)
const active = ref(0)
const from = ref({ w: 0, h: 0 })
const fill = ref({ y: 0, h: 0, glide: false })
// The fill only shows while the pointer is over a row (or the keyboard moves through the list)
const shown = ref(false)
let wasShown = false
const selected = computed(() => Math.max(0, props.options.findIndex(o => o.value === props.value)))

// The closed menu is a trigger-sized pill in its top-left corner; opening morphs it to the full panel
watch([() => props.value, open], () => {
  const t = trigger.value
  if (t) from.value = { w: t.offsetWidth, h: t.offsetHeight }
}, { flush: 'post', immediate: true })

// One fill glides between rows; when it first appears it fades in on the spot
watch([active, open, shown], () => {
  const row = rows[active.value]
  if (row) fill.value = { y: row.offsetTop, h: row.offsetHeight, glide: wasShown && shown.value }
  wasShown = shown.value
}, { flush: 'post' })

function show() {
  active.value = selected.value
  shown.value = false
  open.value = true
}
function close(refocus: boolean) {
  open.value = false
  if (refocus) trigger.value?.focus()
}
function pick(i: number) {
  emit('change', props.options[i]!.value)
  close(true)
}

// Click outside closes
function away(event: PointerEvent) {
  const target = event.target as Node
  if (panel.value?.contains(target) || trigger.value?.contains(target)) return
  close(false)
}
watch(open, async (isOpen) => {
  if (isOpen) {
    await nextTick()
    panel.value?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', away)
  }
  else {
    document.removeEventListener('pointerdown', away)
  }
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', away))

function onTriggerKey(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    show()
  }
}

function onKeyDown(event: KeyboardEvent) {
  const last = props.options.length - 1
  const moves: Record<string, number> = {
    ArrowDown: Math.min(last, active.value + 1),
    ArrowUp: Math.max(0, active.value - 1),
    Home: 0,
    End: last,
  }
  if (event.key in moves) {
    event.preventDefault()
    active.value = moves[event.key]!
    shown.value = true
  }
  else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    pick(active.value)
  }
  else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close(true)
  }
  else if (event.key === 'Tab') {
    close(false)
  }
}

function hover(i: number) {
  active.value = i
  shown.value = true
}
</script>

<template>
  <div class="ui-wm-switch">
    <button
      ref="trigger"
      type="button"
      class="ui-wm-trigger"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="`${id}-list`"
      :aria-label="`Continent: ${options[selected]?.name}`"
      @click="open ? close(false) : show()"
      @keydown="onTriggerKey"
    >
      <span>{{ options[selected]?.name }}</span>
      <svg class="ui-wm-chevron" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
          class="ui-wm-chevron-ink"
          stroke="#737373"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
    <div
      class="ui-wm-menu"
      :data-open="open"
      :style="{ '--from-w': `${from.w}px`, '--from-h': `${from.h}px` }"
      :inert="!open"
    >
      <div
        :id="`${id}-list`"
        ref="panel"
        class="ui-wm-panel"
        role="listbox"
        tabindex="-1"
        aria-label="Select a continent"
        :aria-activedescendant="`${id}-${active}`"
        @keydown="onKeyDown"
        @pointerleave="shown = false"
      >
        <span
          class="ui-wm-fill"
          aria-hidden="true"
          :data-glide="fill.glide"
          :style="{ transform: `translateY(${fill.y}px)`, height: `${fill.h}px`, opacity: shown ? 1 : 0 }"
        />
        <div
          v-for="(o, i) in options"
          :id="`${id}-${i}`"
          :key="o.value"
          :ref="el => { rows[i] = el as HTMLDivElement }"
          role="option"
          :aria-selected="i === selected"
          class="ui-wm-option"
          @pointerenter="hover(i)"
          @click="pick(i)"
        >
          <span class="ui-wm-option-name">{{ o.name }}</span>
          <span class="ui-wm-check" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 14L8.5 17.5L19 6.5" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
