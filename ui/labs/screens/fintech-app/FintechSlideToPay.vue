<script lang="ts">
export type SlideStatus = 'idle' | 'busy' | 'tick' | 'done'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'

const props = defineProps<{
  status: SlideStatus
  /** What the slide does, e.g. "Pay €24.50" */
  label: string
}>()

const emit = defineEmits<{
  /** Slid to the end, or pressed with the keyboard or a screen reader */
  confirm: []
  /** Pressed after the payment */
  done: []
}>()

const KNOB = 52
const PAD = 4

const track = useTemplateRef<HTMLButtonElement>('track')
const x = ref(0)
const reach = ref(1)
const dragging = ref(false)
const nudge = ref(false)
let from = 0
let zoom = 1
let moved = false
let timer: ReturnType<typeof setTimeout> | undefined

const progress = computed(() => Math.min(1, x.value / reach.value))
const name = computed(() => ({ idle: props.label, busy: 'Paying', tick: 'Paid', done: 'Done' })[props.status])

function down(e: PointerEvent) {
  const el = track.value
  if (props.status !== 'idle' || !el || e.button !== 0) return
  // The screen can sit in a scaled canvas, so pointer px are not layout px
  zoom = el.getBoundingClientRect().width / el.offsetWidth || 1
  reach.value = el.offsetWidth - KNOB - PAD * 2
  from = e.clientX
  moved = false
  dragging.value = true
  el.setPointerCapture(e.pointerId)
}

function move(e: PointerEvent) {
  if (!dragging.value) return
  x.value = Math.max(0, Math.min(reach.value, (e.clientX - from) / zoom))
  if (x.value > 4) moved = true
}

function up() {
  if (!dragging.value) return
  dragging.value = false
  if (progress.value > 0.86) {
    x.value = reach.value
    emit('confirm')
    return
  }
  x.value = 0
  if (moved) return
  // A tap shows what to do instead
  nudge.value = false
  clearTimeout(timer)
  timer = setTimeout(() => (nudge.value = true))
}

function cancel() {
  dragging.value = false
  x.value = 0
}

function click(e: MouseEvent) {
  if (props.status === 'done') emit('done')
  // Only clicks without a pointer: Enter, Space or assistive technology
  else if (props.status === 'idle' && e.detail === 0) emit('confirm')
}

onBeforeUnmount(() => clearTimeout(timer))

defineExpose({ el: track })
</script>

<template>
  <button
    ref="track"
    type="button"
    class="fts relative mx-auto block h-[60px] cursor-pointer touch-none overflow-clip rounded-full text-[17px] font-semibold select-none focus-visible:outline-2 focus-visible:outline-offset-3"
    :data-status="status"
    :data-dragging="dragging || undefined"
    :data-nudge="nudge || undefined"
    :aria-label="name"
    :aria-disabled="status === 'busy' || status === 'tick' || undefined"
    :aria-busy="status === 'busy'"
    :style="{ '--fts-x': `${x}px`, '--fts-p': progress }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="cancel"
    @click="click"
    @animationend="nudge = false"
  >
    <template v-if="status === 'idle'">
      <span class="fts-label absolute inset-0 flex items-center justify-center pl-10 whitespace-nowrap">Slide to {{ label.charAt(0).toLowerCase() + label.slice(1) }}</span>
      <span class="fts-knob absolute top-1 left-1 grid size-[52px] place-items-center rounded-full bg-white text-[#6d1a48]">
        <UIcon name="i-lucide-arrow-right" class="size-6" />
      </span>
    </template>
    <svg v-else-if="status === 'busy'" viewBox="0 0 60 60" class="fts-spin absolute inset-0 m-auto size-[60px]" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" aria-hidden="true">
      <circle cx="30" cy="30" r="15" opacity="0.28" />
      <path d="M30 15a15 15 0 0 1 15 15" />
    </svg>
    <svg v-else-if="status === 'tick'" viewBox="0 0 24 24" class="fts-check absolute inset-0 m-auto size-8" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12.500l4.700 4.700L19.500 7.300" pathLength="1" />
    </svg>
    <span v-else class="fts-done">Done</span>
  </button>
</template>

<style>
.fts {
  --icon-stroke: 2.25;
  width: 100%;
  color: #fff;
  background: var(--ui-primary);
  outline-color: var(--ui-primary);
  transition: width 0.45s cubic-bezier(0.4, 0, 0.15, 1), background-color 0.25s, color 0.25s;
}

.fts[data-status='busy'],
.fts[data-status='tick'] {
  width: 60px;
  cursor: default;
}

.fts[data-status='tick'],
.fts[data-status='done'] {
  color: #4a1031;
  background: #fff;
  outline-color: #fff;
}

.fts-label {
  opacity: calc(1 - var(--fts-p) * 1.7);
}

.fts-knob {
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
  translate: var(--fts-x) 0;
  transition: translate 0.4s cubic-bezier(0.3, 1.3, 0.5, 1);
}

.fts[data-dragging] .fts-knob { transition: none; }
.fts[data-nudge] .fts-knob { animation: fts-nudge 0.7s cubic-bezier(0.3, 0, 0.3, 1); }
.fts-spin { animation: fts-spin 0.8s linear infinite; }
.fts-done { animation: fts-in 0.3s 0.2s both; }

.fts-check path {
  stroke-dasharray: 1;
  animation: fts-draw 0.32s 0.1s cubic-bezier(0.5, 0, 0.3, 1) both;
}

@keyframes fts-nudge {
  35% { translate: 46px 0; }
  60% { translate: 0 0; }
  78% { translate: 14px 0; }
}
@keyframes fts-spin { to { rotate: 360deg; } }
@keyframes fts-in { from { opacity: 0; } }
@keyframes fts-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .fts, .fts-knob { transition: none; }
  .fts-check path, .fts-done { animation: none; }
  .fts-spin { animation-duration: 2.4s; }
  .fts[data-nudge] .fts-knob { animation: none; }
}
</style>
