<script lang="ts">
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'
const MS = 460

interface Spot { x: number, y: number }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import CardMenu from './CardMenu.vue'
import { clamp01, percent, type CardMenuItem } from './fold-card'

// The shell of the two-line cards that unfold. Its first line never moves; the rest is a slot per
// state. In both slots, elements with the same `data-fly` travel to each other's place and
// elements with `data-in` blur in.
export interface FoldCardProps {
  title: string
  /** Iconify name for the task's glyph – a filled hexagon by default */
  icon?: string
  /** CSS colour of the glyph – blue by default */
  color?: string
  /** 0 to 1 */
  progress: number
  /** What the progress reads out, e.g. "36% done, 1 of 4 subtasks" */
  progressLabel: string
  /** A sheen runs over the progress bar */
  working?: boolean
  /** Name of the folded card's button */
  foldedLabel: string
  /** Name of the title button while open */
  openLabel: string
  menu?: CardMenuItem[]
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<FoldCardProps>(), { open: undefined, defaultOpen: false })
const emit = defineEmits<{ 'update:open': [open: boolean], 'openChange': [open: boolean] }>()
defineSlots<{
  /** Replaces the task's glyph */
  icon?: () => unknown
  /** The second line of the folded card */
  folded: () => unknown
  /** What the open card shows under the first line */
  default: () => unknown
}>()

const internal = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? internal.value)
function setOpen(open: boolean) {
  if (open === isOpen.value) return
  internal.value = open
  emit('update:open', open)
  emit('openChange', open)
}

const toggle = ref<HTMLButtonElement>()
function onEscape(e: KeyboardEvent) {
  if (!isOpen.value) return
  e.stopPropagation()
  toggle.value?.focus({ preventScroll: true })
  setOpen(false)
}

const shown = computed(() => percent(props.progress))

/* ---------- Morph ---------- */

const box = ref<HTMLElement>()
const face = ref<HTMLElement>()
const ghost = ref<HTMLElement>()
let running: Animation[] = []
let run = 0

/** Middle of every travelling piece, in the card's own pixels */
function spots(host: HTMLElement) {
  const b = box.value!
  const r = b.getBoundingClientRect()
  const k = r.width / b.offsetWidth || 1
  const map = new Map<string, Spot>()
  host.querySelectorAll<HTMLElement>('[data-fly]').forEach((el) => {
    const q = el.getBoundingClientRect()
    if (q.width) map.set(el.dataset.fly!, { x: (q.left + q.width / 2 - r.left) / k, y: (q.top + q.height / 2 - r.top) / k })
  })
  return map
}
/** Moves something that rests at `at` onto `spot` */
const onto = (spot: Spot, at: Spot) => `translate(${spot.x - at.x}px, ${spot.y - at.y}px)`

function stop() {
  running.forEach(a => a.cancel())
  running = []
  ghost.value?.replaceChildren()
}

/** A still copy of what is showing, with half-finished fades kept as they are */
function copyFace(from: HTMLElement) {
  const copy = from.cloneNode(true) as HTMLElement
  const now = from.querySelectorAll<HTMLElement>('[data-fly], [data-in]')
  copy.querySelectorAll<HTMLElement>('[data-fly], [data-in]').forEach((el, i) => {
    el.style.opacity = getComputedStyle(now[i]!).opacity
  })
  copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'))
  copy.style.position = 'absolute'
  copy.style.insetInline = '0'
  copy.style.top = `${from.offsetTop}px`
  return copy
}

watch(isOpen, async () => {
  if (!box.value || !face.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const id = ++run
  const height = box.value.offsetHeight
  const before = spots(face.value)
  const copy = copyFace(face.value)
  await nextTick()
  if (id !== run || !box.value || !face.value || !ghost.value) return
  stop()

  const play = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const a = el.animate(frames, options)
    running.push(a)
    return a
  }
  ghost.value.append(copy)
  const copied = spots(ghost.value)
  const after = spots(face.value)
  const move = { duration: MS, easing: EASE }

  play(copy, [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(4px)' }], { duration: 230, easing: 'ease-out', fill: 'forwards' })
  ghost.value.querySelectorAll<HTMLElement>('[data-fly]').forEach((el) => {
    const at = copied.get(el.dataset.fly!)
    const from = before.get(el.dataset.fly!)
    const to = after.get(el.dataset.fly!)
    if (at && from && to) play(el, [{ transform: onto(from, at) }, { transform: onto(to, at) }], move)
  })

  const appear = (el: HTMLElement) => play(el, [
    { opacity: 0, filter: 'blur(4px)', transform: 'translateY(4px)' },
    { opacity: 1, filter: 'blur(0px)', transform: 'none' },
  ], { duration: 322, delay: 69, easing: EASE, fill: 'backwards' })
  face.value.querySelectorAll<HTMLElement>('[data-in]').forEach(appear)
  face.value.querySelectorAll<HTMLElement>('[data-fly]').forEach((el) => {
    const at = after.get(el.dataset.fly!)
    const from = before.get(el.dataset.fly!)
    if (!at) return
    if (!from) return void appear(el)
    play(el, [{ transform: onto(from, at) }, { transform: 'none' }], move)
    play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 207, easing: 'ease-out' })
  })
  play(box.value, [{ height: `${height}px` }, { height: `${box.value.offsetHeight}px` }], move)
    .finished.then(() => id === run && stop(), () => {})
}, { flush: 'pre' })

onBeforeUnmount(() => {
  run++
  stop()
})
</script>

<template>
  <div
    class="fdc"
    role="group"
    :aria-label="title"
    :data-open="isOpen || undefined"
    :data-menu="!!menu?.length || undefined"
    :style="color ? { '--fdc-glyph': color } : undefined"
    @keydown.esc="onEscape"
  >
    <div ref="box" class="fdc-box">
      <div class="fdc-head">
        <span class="fdc-glyph" aria-hidden="true">
          <slot name="icon">
            <UIcon v-if="icon" :name="icon" class="size-3.5" />
            <svg v-else viewBox="0 0 14 14" width="14" height="14">
              <path fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M7 2.3l4.1 2.35v4.7L7 11.7 2.9 9.35v-4.7Z" />
              <circle class="fdc-hole" cx="7" cy="7" r="1.7" />
            </svg>
          </slot>
        </span>
        <span class="fdc-title" dir="auto" aria-hidden="true">{{ title }}</span>
        <span class="fdc-progress" :role="isOpen ? 'img' : undefined" :aria-label="isOpen ? progressLabel : undefined" :aria-hidden="isOpen ? undefined : true">
          <span class="fdc-bar">
            <i :data-working="working || undefined" :style="{ width: `${clamp01(progress) * 100}%` }" />
          </span>
          <span class="fdc-percent">{{ shown }}%</span>
        </span>
      </div>
      <div v-if="isOpen" key="open" ref="face" class="fdc-open">
        <slot />
      </div>
      <div v-else key="folded" ref="face" class="fdc-line" aria-hidden="true">
        <slot name="folded" />
      </div>
      <div ref="ghost" class="fdc-ghost" aria-hidden="true" inert />
    </div>
    <button
      ref="toggle"
      type="button"
      class="fdc-toggle"
      :aria-expanded="isOpen"
      :aria-label="isOpen ? openLabel : foldedLabel"
      @click="setOpen(!isOpen)"
    />
    <CardMenu v-if="menu?.length" class="fdc-menu" :items="menu" :label="`${title} actions`" />
  </div>
</template>

<style>
.fdc {
  --fdc-card: #fff;
  --fdc-fg: rgb(0 0 0 / 0.88);
  --fdc-muted: rgb(0 0 0 / 0.62);
  --fdc-dim: rgb(0 0 0 / 0.45);
  --fdc-icon: rgb(0 0 0 / 0.36);
  --fdc-faint: rgb(0 0 0 / 0.26);
  --fdc-glint: rgb(0 0 0 / 0.22);
  --fdc-hover: rgb(0 0 0 / 0.035);
  --fdc-track: rgb(0 0 0 / 0.07);
  --fdc-ring: #efeff0;
  --fdc-chip: #f2f2f3;
  --fdc-blue: #0190fe;
  --fdc-line: #83c7fe;
  --fdc-strong: #0070d6;
  --fdc-glyph: #2f6bff;
  --fdc-glyph-mix: 13%;
  --fdc-from: #ef5a4f;
  --fdc-mid: #f5c23d;
  --fdc-to: #3cb76a;
  --fdc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.04), 0 6px 16px -8px rgb(0 0 0 / 0.1);
  --fdc-shadow-hover: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05), 0 8px 20px -8px rgb(0 0 0 / 0.16);
  --cmn-bg: #fff;
  --cmn-fg: var(--fdc-fg);
  --cmn-muted: var(--fdc-muted);
  --cmn-hover: var(--fdc-hover);
  --cmn-danger: #c0261c;
  --cmn-ring: var(--fdc-strong);
  --cmn-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 10px 28px -8px rgb(0 0 0 / 0.2), 0 2px 6px rgb(0 0 0 / 0.05);
  position: relative;
  container-type: inline-size;
  width: 100%;
  max-width: 360px;
  font-size: 13px;
  line-height: 20px;
  letter-spacing: -0.15px;
  color: var(--fdc-fg);
}
.dark .fdc, [data-theme="dark"] .fdc {
  --fdc-card: #0e0e10;
  --fdc-fg: rgb(255 255 255 / 0.94);
  --fdc-muted: rgb(255 255 255 / 0.64);
  --fdc-dim: rgb(255 255 255 / 0.46);
  --fdc-icon: rgb(255 255 255 / 0.36);
  --fdc-faint: rgb(255 255 255 / 0.26);
  --fdc-glint: rgb(255 255 255 / 0.32);
  --fdc-hover: rgb(255 255 255 / 0.06);
  --fdc-track: rgb(255 255 255 / 0.12);
  --fdc-ring: #29292c;
  --fdc-chip: #222225;
  --fdc-blue: #4fb0fe;
  --fdc-line: #0190fe;
  --fdc-strong: #4fb0fe;
  --fdc-glyph: #5b8dff;
  --fdc-glyph-mix: 22%;
  --fdc-from: #e5594f;
  --fdc-mid: #e8b93c;
  --fdc-to: #4cc47b;
  --fdc-shadow: 0 0 0 1px rgb(255 255 255 / 0.09), 0 8px 20px -10px rgb(0 0 0 / 0.8);
  --fdc-shadow-hover: 0 0 0 1px rgb(255 255 255 / 0.14), 0 10px 24px -10px rgb(0 0 0 / 0.9);
  --cmn-bg: #222225;
  --cmn-danger: #ff7a70;
  --cmn-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 10px 28px -8px rgb(0 0 0 / 0.8);
}

.fdc-box {
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  background: var(--fdc-card);
  box-shadow: var(--fdc-shadow);
  transition: box-shadow 0.2s;
}
.fdc:not([data-open]):hover .fdc-box { box-shadow: var(--fdc-shadow-hover); }

.fdc-head {
  display: flex;
  align-items: center;
  height: 50px;
  padding: 0 12px 2px;
}
.fdc[data-menu] .fdc-head { padding-inline-end: 42px; }
.fdc-glyph {
  --fdc-glyph-bg: color-mix(in srgb, var(--fdc-glyph) var(--fdc-glyph-mix), var(--fdc-card));
  display: grid;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  margin-inline-end: 10px;
  place-items: center;
  border-radius: 7px;
  background: var(--fdc-glyph-bg);
  color: var(--fdc-glyph);
}
.fdc-hole { fill: var(--fdc-glyph-bg); }
/* Text in the other direction still starts on the card's side */
.fdc [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.fdc-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.fdc-progress {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  margin-inline-start: 10px;
}
.fdc-bar {
  width: 64px;
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--fdc-track);
}
.fdc-bar i {
  position: relative;
  display: block;
  height: 100%;
  overflow: hidden;
  border-radius: 3px;
  background: linear-gradient(90deg, var(--fdc-from), var(--fdc-mid) 50%, var(--fdc-to)) 0 0 / 64px 100% no-repeat;
  transition: width 0.4s linear;
}
.fdc-bar i:dir(rtl) { background-image: linear-gradient(270deg, var(--fdc-from), var(--fdc-mid) 50%, var(--fdc-to)); background-position: 100% 0; }
.fdc-bar i[data-working]::after {
  content: '';
  position: absolute;
  inset-block: 0;
  left: 0;
  width: 24px;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.5), transparent);
  animation: fdc-sheen 2s linear infinite;
}
.fdc-percent {
  min-width: var(--fdc-percent, 30px);
  font-size: 12px;
  line-height: 16px;
  text-align: end;
  font-variant-numeric: tabular-nums;
  color: var(--fdc-dim);
}

.fdc-line {
  position: relative;
  display: flex;
  align-items: center;
  height: 35px;
  margin-top: -6px;
  padding: 0 12px 11px;
  color: var(--fdc-muted);
}
.fdc-open { position: relative; }
.fdc-ghost { position: absolute; inset: 0; pointer-events: none; }
.fdc-ghost:empty { display: none; }
/* A copy would play its entrances again */
.fdc-ghost :not(.fdc-shimmer) { animation: none !important; }

.fdc-toggle {
  position: absolute;
  inset: 0;
  border-radius: 16px;
  cursor: pointer;
}
.fdc[data-open] .fdc-toggle {
  inset: 12px 12px auto;
  inset-inline-end: 150px;
  height: 24px;
  border-radius: 10px;
}
.fdc-toggle:focus { outline: none; }
.fdc-toggle:focus-visible { outline: 2px solid var(--fdc-strong); outline-offset: 2px; }
.fdc > .fdc-menu {
  position: absolute;
  top: 10px;
  inset-inline-end: 8px;
}

/* Shared by the cards' two faces */
.fdc-rings { display: flex; flex-shrink: 0; margin-inline-start: auto; }
.fdc-disc {
  position: relative;
  display: grid;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
}
.fdc-disc::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: var(--fdc-card);
  box-shadow: 0 0 0 1px var(--fdc-ring);
}
.fdc-disc > * { position: relative; }
.fdc-shimmer {
  background: linear-gradient(90deg, var(--fdc-fg) 0%, var(--fdc-fg) 38%, var(--fdc-glint) 50%, var(--fdc-fg) 62%, var(--fdc-fg) 100%) 100% 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: fdc-shimmer 2.2s linear infinite;
}
.fdc-swap { animation: fdc-swap 0.36s cubic-bezier(0.32, 0.72, 0, 1); }
.fdc-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.fdc-facts { margin: 0; }
.fdc-facts > div { display: flex; align-items: center; height: 26px; min-width: 0; }
.fdc-facts dt { flex-shrink: 0; width: var(--fdc-dt); color: var(--fdc-muted); }
.fdc-facts dd { display: flex; align-items: center; gap: 8px; min-width: 0; margin: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }

@container (max-width: 319px) {
  .fdc-bar { width: 40px; }
  .fdc-bar i { background-size: 40px 100%; }
}
@container (max-width: 249px) {
  .fdc-bar { display: none; }
}

@keyframes fdc-sheen {
  from { transform: translateX(-24px); }
  70%, to { transform: translateX(64px); }
}
@keyframes fdc-shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}
@keyframes fdc-swap {
  from { opacity: 0; filter: blur(3px); translate: 0 3px; }
}
@media (prefers-reduced-motion: reduce) {
  .fdc-box, .fdc-bar i { transition: none; }
  .fdc-swap { animation: none; }
  .fdc-bar i[data-working]::after { content: none; }
  .fdc-shimmer { animation: none; background: none; color: var(--fdc-fg); }
}
</style>
