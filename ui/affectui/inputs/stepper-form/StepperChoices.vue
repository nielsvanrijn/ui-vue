<script setup lang="ts">
import { inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { STEPPER_FORM, type StepperChoice } from './stepper'

const props = defineProps<{
  options: StepperChoice[]
  /** Accessible name of the group */
  label: string
}>()
const model = defineModel<string>()
const form = inject(STEPPER_FORM, null)

const group = ref<HTMLElement>()
const cards = new Map<string, HTMLElement>()
const ring = ref<{ x: number, y: number, w: number, h: number } | null>(null)
const glide = ref(false)

function setCard(v: string, el: unknown) {
  if (el instanceof HTMLElement) cards.set(v, el)
  else cards.delete(v)
}
function place() {
  const el = model.value !== undefined ? cards.get(model.value) : undefined
  ring.value = el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null
}

function pick(v: string, focus = false) {
  glide.value = true
  model.value = v
  if (focus) nextTick(() => cards.get(v)?.focus())
}
function onKey(e: KeyboardEvent, i: number) {
  const n = props.options.length
  let to: number | undefined
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % n
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + n) % n
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = n - 1
  else if (e.key === 'Enter') {
    e.preventDefault()
    pick(props.options[i]!.value)
    form?.next()
    return
  }
  else if (e.key === ' ') {
    e.preventDefault()
    pick(props.options[i]!.value)
    return
  }
  if (to === undefined) return
  e.preventDefault()
  pick(props.options[to]!.value, true)
}
const tabbable = (v: string, i: number) => (model.value === undefined || !props.options.some(o => o.value === model.value) ? i === 0 : v === model.value)

watch(model, () => nextTick(place))
let ro: ResizeObserver | undefined
onMounted(() => {
  place()
  ro = new ResizeObserver(place)
  ro.observe(group.value!)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="group" class="stp-choices relative grid gap-2" role="radiogroup" :aria-label="label">
    <span
      v-if="ring"
      class="stp-ring pointer-events-none absolute top-0 left-0 z-[1] rounded-lg"
      :class="glide && 'stp-glide'"
      :style="{ transform: `translate(${ring.x}px, ${ring.y}px)`, width: `${ring.w}px`, height: `${ring.h}px` }"
      aria-hidden="true"
    />
    <button
      v-for="(o, i) in options"
      :key="o.value"
      :ref="el => setCard(o.value, el)"
      type="button"
      role="radio"
      class="stp-card flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-lg px-3 pt-2.5 pb-3 text-left outline-none"
      :aria-checked="model === o.value"
      :tabindex="tabbable(o.value, i) ? 0 : -1"
      @click="pick(o.value)"
      @keydown="onKey($event, i)"
    >
      <span class="grid w-full grid-cols-[1fr_auto] items-center gap-x-1.5">
        <span class="flex min-w-0 flex-col items-start gap-0.5">
          <span class="max-w-full truncate font-medium text-[var(--stp-strong)]">{{ o.title }}</span>
          <span v-if="o.badge" class="stp-badge inline-flex h-4 items-center rounded-[5px] px-[5px] text-[11px] leading-4 font-medium">{{ o.badge }}</span>
        </span>
        <span class="stp-radio size-3.5 shrink-0 rounded-full" aria-hidden="true" />
      </span>
      <span v-if="o.aside" class="text-[var(--stp-text)]">{{ o.aside }}</span>
      <span v-if="o.description" class="text-xs leading-4 text-[var(--stp-muted)]">{{ o.description }}</span>
    </button>
  </div>
</template>

<style>
.stp-choices { grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; }
@container (max-width: 419px) {
  .stp-choices { grid-auto-flow: row; grid-template-columns: 1fr; }
}
.stp-card { background: var(--stp-bg); box-shadow: var(--stp-sh); transition: background-color 100ms ease; }
.stp-card:hover { background: color-mix(in oklab, var(--stp-bg), var(--stp-strong) 2.5%); }
.stp-card[aria-checked="true"] { background: var(--stp-blue-bg); }
.stp-card:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.stp-ring { box-shadow: 0 0 0 0.5px var(--stp-blue-ring); }
.stp-glide { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), height 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.stp-badge { background: color-mix(in oklab, var(--stp-blue) 10%, transparent); color: var(--stp-blue); }
.stp-radio { position: relative; box-shadow: inset 0 0 0 1px var(--stp-radio); transition: box-shadow 200ms ease; }
.stp-radio::after { content: ""; position: absolute; inset: 3.5px; border-radius: 50%; background: var(--stp-blue); transform: scale(0); transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.stp-card[aria-checked="true"] .stp-radio { box-shadow: inset 0 0 0 1px var(--stp-blue); }
.stp-card[aria-checked="true"] .stp-radio::after { transform: none; }
</style>
