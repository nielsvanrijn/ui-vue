<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import ImageFrame from './ImageFrame.vue'
import type { DecisionImages } from './decisions'

const props = defineProps<{ content: DecisionImages, readonly?: boolean, label: string }>()
const picked = defineModel<string>('picked')

const images = computed(() => props.content.images)
// Comparing takes two; with any other number they show one by one
const mode = computed(() => {
  const m = props.content.mode ?? 'single'
  return m === 'compare' && images.value.length !== 2 ? 'single' : m
})
const ratio = computed(() => props.content.ratio ?? 1.6)
const shown = computed(() => images.value.find(i => i.id === picked.value) ?? images.value[0])

/* Pick: one radio group; the arrows pick, 1 to 9 are the screen's */
const options = useTemplateRef<HTMLElement>('options')
function onPickKey(e: KeyboardEvent) {
  const rtl = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl'
  const n = images.value.length
  const i = images.value.findIndex(x => x.id === shown.value?.id)
  const side = rtl ? -1 : 1
  const by = { ArrowDown: 1, ArrowUp: -1, ArrowRight: side, ArrowLeft: -side }[e.key]
  const to = by ? (i + by + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
  if (to === null || props.readonly) return
  e.preventDefault()
  picked.value = images.value[to]!.id
  nextTick(() => options.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}

/* Compare: the line follows the pointer; the range slider carries the keyboard and the screen reader */
const at = ref(50)
const range = useTemplateRef<HTMLInputElement>('range')
function drag(e: PointerEvent) {
  const box = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown') {
    if (e.button !== 0) return
    box.setPointerCapture(e.pointerId)
    range.value?.focus({ preventScroll: true })
  }
  else if (!box.hasPointerCapture(e.pointerId)) return
  const r = box.getBoundingClientRect()
  at.value = Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)) * 10) / 10
}
</script>

<template>
  <div v-if="mode === 'pick'" class="dcs-pick">
    <div class="dcs-shot relative min-w-0 overflow-hidden rounded-xl" :style="{ aspectRatio: ratio }">
      <Transition name="dcs-swap">
        <ImageFrame v-if="shown" :key="shown.id" :image="shown" class="absolute inset-0" />
      </Transition>
    </div>
    <div ref="options" class="dcs-thumbs" role="radiogroup" :aria-label="label" @keydown="onPickKey">
      <button
        v-for="(o, n) in images"
        :key="o.id"
        type="button"
        role="radio"
        class="dcs-thumb dcs-ring min-w-0 rounded-xl p-2 text-start"
        :aria-checked="shown?.id === o.id"
        :tabindex="shown?.id === o.id ? 0 : -1"
        :aria-disabled="readonly || undefined"
        :aria-keyshortcuts="n < 9 && !readonly ? String(n + 1) : undefined"
        :title="n < 9 && !readonly ? `${o.label} (${n + 1})` : o.label"
        @click="!readonly && (picked = o.id)"
      >
        <span class="dcs-shot block overflow-hidden rounded-md" :style="{ aspectRatio: ratio }" aria-hidden="true"><ImageFrame :image="o" decorative /></span>
        <span class="mt-1.5 block truncate px-0.5 text-[13px]/5 font-medium text-(--as-ink)" dir="auto">{{ o.label }}</span>
        <span class="dcs-thumb-note block truncate px-0.5 text-xs/4 text-(--as-muted)" dir="auto">{{ content.recommended === o.id ? 'Agent\'s pick' : o.note }}</span>
      </button>
    </div>
  </div>

  <div
    v-else-if="mode === 'compare'"
    class="dcs-shot dcs-compare relative cursor-ew-resize touch-pan-y overflow-hidden rounded-xl select-none"
    dir="ltr"
    :style="{ aspectRatio: ratio, '--dcs-at': `${at}%` }"
    @pointerdown="drag"
    @pointermove="drag"
  >
    <ImageFrame :image="images[0]!" class="absolute inset-0" />
    <ImageFrame :image="images[1]!" class="dcs-second absolute inset-0" />
    <span class="dcs-tag absolute top-3 left-3" aria-hidden="true">{{ images[0]!.label }}</span>
    <span class="dcs-tag absolute top-3 right-3" aria-hidden="true">{{ images[1]!.label }}</span>
    <input
      ref="range"
      v-model.number="at"
      type="range"
      min="0"
      max="100"
      step="any"
      class="dcs-range pointer-events-none absolute inset-0 m-0 size-full opacity-0"
      :aria-label="`${images[0]!.label} and ${images[1]!.label}`"
      :aria-valuetext="`${Math.round(at)}% ${images[0]!.label}, ${100 - Math.round(at)}% ${images[1]!.label}`"
      @keydown.left.prevent="at = Math.max(0, at - 5)"
      @keydown.right.prevent="at = Math.min(100, at + 5)"
    >
    <span class="dcs-divider pointer-events-none absolute inset-y-0" aria-hidden="true">
      <i class="dcs-knob absolute top-1/2 left-1/2 grid size-8 place-items-center rounded-full"><UIcon name="i-hugeicons-arrow-left-right" class="size-3.5" /></i>
    </span>
  </div>

  <div v-else class="grid gap-5">
    <figure v-for="i in images" :key="i.id" class="m-0">
      <div class="dcs-shot overflow-hidden rounded-xl" :style="{ aspectRatio: ratio }">
        <ImageFrame :image="i" />
      </div>
      <figcaption v-if="images.length > 1 || i.note" class="mt-2 text-[13px]/5 text-(--as-muted)" dir="auto">
        <span class="font-medium text-(--as-ink)">{{ i.label }}</span><template v-if="i.note"> {{ i.note }}</template>
      </figcaption>
    </figure>
  </div>
</template>

<style>
.dcs-shot { position: relative; background: var(--as-chip); }
.dcs-shot::after { content: ""; position: absolute; inset: 0; z-index: 1; border-radius: inherit; box-shadow: inset 0 0 0 0.5px var(--as-line-strong); pointer-events: none; }
.dcs-pick { display: grid; grid-template-columns: minmax(0, 1fr) 152px; gap: 12px; }
.dcs-pick > .dcs-shot { align-self: start; }
.dcs-thumbs { display: grid; gap: 2px; align-content: start; margin-top: -8px; }
.dcs-thumb { transition: background-color 140ms; }
.dcs-thumb:hover:not([aria-disabled]) { background: var(--as-hover); }
.dcs-thumb[aria-checked="true"], .dcs-thumb[aria-checked="true"]:hover { background: var(--as-chip); }
.dcs-thumb[aria-disabled] { cursor: default; }
.dcs-swap-enter-active { transition: opacity 260ms ease; }
.dcs-swap-leave-active { transition: opacity 260ms ease 60ms; }
.dcs-swap-enter-from, .dcs-swap-leave-to { opacity: 0; }

.dcs-second { clip-path: inset(0 0 0 var(--dcs-at)); }
.dcs-tag { height: 24px; padding: 0 8px; border-radius: 6px; background: rgba(20, 20, 22, 0.72); color: #fff; font-size: 12px; line-height: 24px; z-index: 2; }
.dcs-divider { left: var(--dcs-at); z-index: 2; width: 1.5px; margin-left: -0.75px; background: #fff; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.14); }
.dcs-knob { translate: -50% -50%; background: #fff; color: #1a1a1a; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 8px rgba(0, 0, 0, 0.14); transition: scale 160ms var(--as-ease); }
.dcs-compare:active .dcs-knob { scale: 0.92; }
.dcs-range:focus-visible ~ .dcs-divider .dcs-knob { outline: 2px solid var(--dcs-focus-solid); outline-offset: 2px; }

@container dcs (max-width: 679px) {
  .dcs-pick { grid-template-columns: minmax(0, 1fr); }
  .dcs-thumbs { grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0 -8px; }
  .dcs-thumb-note { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .dcs-swap-enter-active, .dcs-swap-leave-active, .dcs-knob, .dcs-thumb { transition: none; }
}
</style>
