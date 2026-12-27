<script lang="ts">
export interface BoardCard {
  id: string
  title: string
  /** Short reference above the title, e.g. an issue number */
  code?: string
  label?: string
  /** Initials for the avatar */
  assignee?: string
}

export interface BoardColumn {
  id: string
  title: string
  /** Any CSS colour for the dot */
  color?: string
  cards: BoardCard[]
}

export interface BoardMove { card: BoardCard, from: string, to: string, index: number }

interface Place { col: number, index: number }

interface Held {
  card: BoardCard
  from: Place
  to: Place
  width: number
  height: number
  /** Where the card was grabbed, relative to its top left */
  grabX: number
  grabY: number
  keyboard: boolean
  landing: boolean
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, type ComponentPublicInstance } from 'vue'
import PsychicForce from '../../effects/psychic-force/PsychicForce.vue'

const props = withDefaults(defineProps<{
  /** Accessible name of the board */
  label?: string
  /** Any CSS colour for the force */
  color?: string
  /** Strength of the landing, 0–2; neighbours are shoved aside along with it */
  impact?: number
  disabled?: boolean
}>(), {
  label: 'Board',
  color: '#8b5cf6',
  impact: 1.5,
  disabled: false,
})

const columns = defineModel<BoardColumn[]>({ required: true })

const emit = defineEmits<{
  lift: [card: BoardCard]
  move: [move: BoardMove]
}>()

defineSlots<{
  card?: (props: { card: BoardCard, lifted: boolean }) => unknown
}>()

type Force = InstanceType<typeof PsychicForce>

const root = useTemplateRef<HTMLElement>('root')
const float = useTemplateRef<HTMLElement>('float')
const floatForce = useTemplateRef<Force>('floatForce')
const relayForce = useTemplateRef<Force>('relayForce')
const lists: HTMLElement[] = []
const forces = new Map<string, Force>()

const held = shallowRef<Held>()
const announcement = ref('')

/** Columns as shown: the held card is out, a gap marks where it will land */
const view = computed(() => columns.value.map((col, i) => {
  const h = held.value
  const cards: (BoardCard | null)[] = h ? col.cards.filter(c => c.id !== h.card.id) : [...col.cards]
  if (h?.to.col === i) cards.splice(h.to.index, 0, null)
  return { ...col, cards, count: cards.length }
}))

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function setList(i: number, el: Element | ComponentPublicInstance | null) {
  const node = el && '$el' in el ? el.$el : el
  if (node instanceof HTMLElement) lists[i] = node
}

function setForce(id: string, el: unknown) {
  if (el) forces.set(id, el as Force)
  else forces.delete(id)
}

const elOf = (id: string) => root.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`) ?? null

// The held card trails its goal on a spring, which gives it its weightless feel
const pos = { x: 0, y: 0 }
const goal = { x: 0, y: 0 }
const speed = { x: 0, y: 0 }
let raf = 0
let last = 0
let fall: { x: number, y: number, at: number } | undefined
const FALL = 0.2

function paint() {
  if (float.value) float.value.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px, 0)`
}

function loop(now: number) {
  raf = 0
  const dt = Math.min(0.032, (now - last) / 1000)
  last = now
  if (fall) {
    fall.at += dt
    const t = Math.min(1, fall.at / FALL)
    const e = t * t * (0.4 + 0.6 * t)
    pos.x = fall.x + (goal.x - fall.x) * (1 - (1 - t) ** 2)
    pos.y = fall.y + (goal.y - fall.y) * e
    paint()
    if (t >= 1) return void land()
  }
  else {
    const n = Math.ceil(dt / 0.008)
    for (let i = 0; i < n; i++) {
      for (const k of ['x', 'y'] as const) {
        speed[k] += ((goal[k] - pos[k]) * 420 - speed[k] * 30) * dt / n
        pos[k] += speed[k] * dt / n
      }
    }
    paint()
    if (Math.hypot(goal.x - pos.x, goal.y - pos.y) < 0.1 && Math.hypot(speed.x, speed.y) < 1) return
  }
  raf = requestAnimationFrame(loop)
}

function run() {
  if (raf) return
  last = performance.now()
  raf = requestAnimationFrame(loop)
}

/** Top left of the gap, in the board's own space and without running list transitions */
function gapAt() {
  const h = held.value
  const list = h && lists[h.to.col]
  const gap = list?.querySelector<HTMLElement>('[data-gap]')
  if (!list || !gap || !root.value) return undefined
  const a = list.getBoundingClientRect()
  const b = root.value.getBoundingClientRect()
  return { x: a.left - b.left + gap.offsetLeft, y: a.top - b.top + gap.offsetTop }
}

function pick(col: number, index: number, at?: { x: number, y: number }) {
  const card = columns.value[col]?.cards[index]
  const el = card && elOf(card.id)
  if (!card || !el || !root.value || props.disabled || held.value) return
  const rect = el.getBoundingClientRect()
  const base = root.value.getBoundingClientRect()
  const from = { col, index }
  held.value = {
    card, from, to: { ...from }, width: rect.width, height: rect.height,
    grabX: at ? at.x - rect.left : 0, grabY: at ? at.y - rect.top : 0,
    keyboard: !at, landing: false,
  }
  Object.assign(pos, { x: rect.left - base.left, y: rect.top - base.top })
  Object.assign(goal, pos)
  Object.assign(speed, { x: 0, y: 0 })
  fall = undefined
  announcement.value = `${card.title} lifted. ${place()}. ${at ? '' : 'Use the arrow keys to move, Space to drop, Escape to cancel.'}`
  emit('lift', card)
  void nextTick(() => {
    paint()
    levitate()
    if (!at) {
      float.value?.focus({ preventScroll: true })
      hover()
    }
  })
}

/** A lift lands by itself after a while, so two forces take turns to keep the card up */
let turn = 0
let relay: ReturnType<typeof setTimeout> | undefined
function levitate() {
  const force = turn++ % 2 ? relayForce.value : floatForce.value
  if (!held.value || !force) return
  force.trigger(undefined, { preset: 'lift', intensity: 1.4 })
  relay = setTimeout(levitate, 1720)
}

function place() {
  const h = held.value
  const col = h && view.value[h.to.col]
  return h && col ? `${col.title}, position ${h.to.index + 1} of ${col.count}` : ''
}

/** With the keyboard the card floats just over its gap */
function hover() {
  const gap = gapAt()
  if (!gap) return
  goal.x = gap.x + 4
  goal.y = gap.y - 8
  if (calm()) Object.assign(pos, goal)
  run()
}

function moveTo(to: Place) {
  const h = held.value
  if (!h || (to.col === h.to.col && to.index === h.to.index)) return
  held.value = { ...h, to }
  if (h.keyboard) {
    announcement.value = place()
    void nextTick(hover)
  }
}

/** Nearest column, then the number of cards whose middle is above the held one */
function seek() {
  const h = held.value
  if (!h || !root.value) return
  const base = root.value.getBoundingClientRect()
  const cx = base.left + goal.x + h.width / 2
  const cy = base.top + goal.y + h.height / 2
  let col = h.to.col
  let best = Infinity
  lists.slice(0, columns.value.length).forEach((list, i) => {
    const r = list.getBoundingClientRect()
    const d = Math.hypot(Math.max(r.left - cx, 0, cx - r.right), Math.max(r.top - cy, 0, cy - r.bottom))
    if (d < best) {
      best = d
      col = i
    }
  })
  const list = lists[col]!
  const top = list.getBoundingClientRect().top
  const index = [...list.querySelectorAll<HTMLElement>('[data-item]')].filter(el => top + el.offsetTop + el.offsetHeight / 2 < cy).length
  moveTo({ col, index })
}

function drop(cancelled = false) {
  const h = held.value
  if (!h || h.landing) return
  held.value = { ...h, to: cancelled ? h.from : h.to, landing: true }
  if (cancelled) announcement.value = `Cancelled, ${h.card.title} is back in place.`
  void nextTick(() => {
    Object.assign(goal, gapAt() ?? pos)
    if (calm()) return void land()
    fall = { ...pos, at: 0 }
    run()
  })
}

async function land() {
  const h = held.value
  if (!h) return
  fall = undefined
  clearTimeout(relay)
  const { card, from, to } = h
  const moved = from.col !== to.col || from.index !== to.index
  const where = place()
  if (moved) {
    columns.value = columns.value.map((col, i) => {
      if (i !== from.col && i !== to.col) return col
      const cards = col.cards.filter(c => c.id !== card.id)
      if (i === to.col) cards.splice(to.index, 0, card)
      return { ...col, cards }
    })
    announcement.value = `${card.title} dropped. ${where}.`
  }
  held.value = undefined
  await nextTick()
  if (h.keyboard) elOf(card.id)?.querySelector<HTMLElement>('[data-handle]')?.focus({ preventScroll: true })
  forces.get(card.id)?.trigger(undefined, { preset: 'pulse', intensity: props.impact })
  shove(card.id)
  if (moved) emit('move', { card, from: columns.value[from.col]!.id, to: columns.value[to.col]!.id, index: to.index })
}

/** The landing pushes the cards around it away for a moment, the nearest first and furthest */
function shove(id: string) {
  const hit = elOf(id)?.getBoundingClientRect()
  if (!hit || calm()) return
  const x = hit.left + hit.width / 2
  const y = hit.top + hit.height / 2
  for (const el of root.value?.querySelectorAll<HTMLElement>('[data-item]') ?? []) {
    if (el.dataset.id === id) continue
    const r = el.getBoundingClientRect()
    const dx = r.left + r.width / 2 - x
    const dy = r.top + r.height / 2 - y
    const d = Math.hypot(dx, dy) || 1
    const push = 13 * props.impact / 1.5 * Math.max(0, 1 - d / 460) ** 1.4
    if (push < 0.4) continue
    const to = `${(dx / d * push).toFixed(2)}px ${(dy / d * push).toFixed(2)}px`
    const back = `${(-dx / d * push * 0.16).toFixed(2)}px ${(-dy / d * push * 0.16).toFixed(2)}px`
    el.animate([
      { translate: '0px 0px', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
      { translate: to, offset: 0.24, easing: 'cubic-bezier(0.45, 0, 0.4, 1)' },
      { translate: back, offset: 0.68, easing: 'ease-in-out' },
      { translate: '0px 0px' },
    ], { duration: 620, delay: d * 0.32 })
  }
}

// A press becomes a lift once it moves or is held for a moment
let press: { id: number, x: number, y: number, col: number, index: number } | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function onDown(e: PointerEvent, col: number, index: number) {
  if (e.button !== 0 || props.disabled || held.value) return
  const handle = e.target instanceof Element && e.target.closest('[data-handle]')
  // A finger on the card itself scrolls the page
  if (e.pointerType === 'touch' && !handle) return
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, col, index }
  // The pressed card leaves the list, so the board takes over the pointer
  root.value?.setPointerCapture(e.pointerId)
  clearTimeout(timer)
  timer = setTimeout(lift, 150)
}

function lift() {
  clearTimeout(timer)
  if (press) pick(press.col, press.index, press)
}

function onMove(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  if (!held.value) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 4) return
    lift()
  }
  const h = held.value
  if (!h || h.landing || h.keyboard || !root.value) return
  const base = root.value.getBoundingClientRect()
  goal.x = e.clientX - base.left - h.grabX
  goal.y = e.clientY - base.top - h.grabY
  if (calm()) Object.assign(pos, goal)
  seek()
  run()
}

function onUp(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  clearTimeout(timer)
  press = undefined
  if (held.value && !held.value.keyboard) drop(e.type === 'pointercancel')
}

/** Enter, Space and assistive tech click the handle without a pointer */
function onHandle(e: MouseEvent, col: number, index: number) {
  if (e.detail === 0) pick(col, index)
}

function onKey(e: KeyboardEvent) {
  const h = held.value
  if (!h || h.landing) return
  if (e.key === 'Escape') {
    e.preventDefault()
    press = undefined
    return drop(true)
  }
  if (!h.keyboard) return
  const size = (i: number) => view.value[i]!.cards.filter(Boolean).length
  if (e.key === ' ' || e.key === 'Enter') {
    if (!e.repeat) drop()
  }
  else if (e.key === 'ArrowUp') moveTo({ ...h.to, index: Math.max(0, h.to.index - 1) })
  else if (e.key === 'ArrowDown') moveTo({ ...h.to, index: Math.min(size(h.to.col), h.to.index + 1) })
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const col = Math.max(0, Math.min(columns.value.length - 1, h.to.col + (e.key === 'ArrowLeft' ? -1 : 1)))
    if (col !== h.to.col) moveTo({ col, index: Math.min(size(col), h.to.index) })
  }
  else return
  e.preventDefault()
}

function onBlur() {
  if (held.value?.keyboard && !held.value.landing) drop(true)
}

onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(relay)
  if (raf) cancelAnimationFrame(raf)
})
</script>

<template>
  <section
    ref="root"
    :aria-label="label"
    class="pb @container relative w-full"
    :class="{ 'cursor-grabbing select-none': held }"
    :style="{ '--pb-color': color }"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @keydown="onKey"
  >
    <div class="grid gap-3 @xl:auto-cols-fr @xl:grid-flow-col">
      <div
        v-for="(col, c) in view"
        :key="col.id"
        class="pb-column rounded-2xl p-2"
        :class="{ 'pb-target': held?.to.col === c }"
      >
        <div class="flex items-center gap-2 px-2 pt-1 pb-2.5">
          <span class="size-2 rounded-full" :style="{ background: col.color ?? 'var(--ui-text-dimmed)' }" />
          <h3 :id="`${col.id}-title`" class="text-[13px] font-medium text-highlighted">{{ col.title }}</h3>
          <span class="ml-auto text-xs tabular-nums text-dimmed">{{ col.count }}</span>
        </div>

        <TransitionGroup
          :ref="el => setList(c, el as ComponentPublicInstance)"
          tag="ul"
          move-class="pb-move"
          :css="false"
          :aria-labelledby="`${col.id}-title`"
          class="relative grid min-h-12 content-start gap-2 @xl:min-h-60"
        >
          <template v-for="(card, i) in col.cards" :key="card?.id ?? 'gap'">
            <li v-if="!card" data-gap class="pb-gap rounded-xl" :style="{ height: `${held?.height}px` }" />
            <li v-else data-item :data-id="card.id" class="min-w-0" @pointerdown="onDown($event, c, i)">
              <PsychicForce :ref="el => setForce(card.id, el)" :color="color" class="flex! w-full">
                <div class="pb-card group w-full rounded-xl p-3" :class="disabled ? '' : 'cursor-grab'">
                  <slot name="card" :card="card" :lifted="false">
                    <span class="block text-[11px]/4 tabular-nums text-dimmed">{{ card.code }}</span>
                    <span class="mt-0.5 block pr-5 text-[13px]/4.5 font-medium text-highlighted">{{ card.title }}</span>
                    <span v-if="card.label || card.assignee" class="mt-2.5 flex items-center justify-between">
                      <span class="rounded-md bg-accented/60 px-1.5 py-0.5 text-[11px]/4 text-muted">{{ card.label }}</span>
                      <UAvatar v-if="card.assignee" :text="card.assignee" size="3xs" />
                    </span>
                  </slot>
                  <button
                    v-if="!disabled"
                    type="button"
                    data-handle
                    :aria-label="`Move ${card.title}`"
                    class="pb-handle absolute top-2 right-1.5 grid size-7 touch-none place-items-center rounded-lg text-dimmed outline-none"
                    @click="onHandle($event, c, i)"
                  >
                    <UIcon name="i-lucide-grip-vertical" class="size-4" />
                  </button>
                </div>
              </PsychicForce>
            </li>
          </template>
        </TransitionGroup>
      </div>
    </div>

    <div
      v-if="held"
      ref="float"
      tabindex="-1"
      role="group"
      :aria-label="`Moving ${held.card.title}`"
      class="pointer-events-none absolute top-0 left-0 z-30 outline-none"
      :style="{ width: `${held.width}px` }"
      @blur="onBlur"
    >
      <PsychicForce ref="relayForce" target="[data-float]" :color="color" class="flex! w-full">
        <PsychicForce ref="floatForce" target="[data-float]" :color="color" class="flex! w-full">
          <div data-float class="pb-card pb-lifted w-full rounded-xl p-3" :class="{ 'pb-landing': held.landing }">
            <slot name="card" :card="held.card" :lifted="true">
              <span class="block text-[11px]/4 tabular-nums text-dimmed">{{ held.card.code }}</span>
              <span class="mt-0.5 block pr-5 text-[13px]/4.5 font-medium text-highlighted">{{ held.card.title }}</span>
              <span v-if="held.card.label || held.card.assignee" class="mt-2.5 flex items-center justify-between">
                <span class="rounded-md bg-accented/60 px-1.5 py-0.5 text-[11px]/4 text-muted">{{ held.card.label }}</span>
                <UAvatar v-if="held.card.assignee" :text="held.card.assignee" size="3xs" />
              </span>
            </slot>
            <UIcon name="i-lucide-grip-vertical" class="absolute top-3.5 right-3 size-4 text-dimmed" />
          </div>
        </PsychicForce>
      </PsychicForce>
    </div>

    <span class="sr-only" aria-live="assertive">{{ announcement }}</span>
  </section>
</template>

<style>
.pb-column {
  background: color-mix(in oklab, var(--ui-bg-elevated) 60%, transparent);
  transition: background-color 0.25s, box-shadow 0.25s;
}

.dark .pb-column {
  background: color-mix(in oklab, var(--ui-bg) 60%, transparent);
}

.pb-column.pb-target {
  background: color-mix(in oklab, var(--pb-color) 8%, color-mix(in oklab, var(--ui-bg-elevated) 60%, transparent));
}

.dark .pb-column.pb-target {
  background: color-mix(in oklab, var(--pb-color) 9%, color-mix(in oklab, var(--ui-bg) 60%, transparent));
}

.pb-card {
  position: relative;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.05);
}

.dark .pb-card {
  background: var(--ui-bg-elevated);
}

.pb-lifted {
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--pb-color) 45%, var(--ui-border)), 0 26px 32px -14px rgb(0 0 0 / 0.32), 0 10px 14px -8px rgb(0 0 0 / 0.16);
  animation: pb-rise 0.3s ease-out;
}

.pb-landing {
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--pb-color) 45%, var(--ui-border)), 0 2px 3px rgb(0 0 0 / 0.1);
  transition: box-shadow 0.2s ease-in;
}

/* The place it left behind, and where it will come down */
.pb-gap {
  background: radial-gradient(closest-side, color-mix(in oklab, var(--pb-color) 20%, transparent), color-mix(in oklab, var(--pb-color) 5%, transparent));
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--pb-color) 32%, transparent);
}

.pb-handle {
  opacity: 0.55;
  transition: opacity 0.15s, background-color 0.15s;
}

.group:hover .pb-handle,
.pb-handle:focus-visible {
  opacity: 1;
}

.pb-handle:focus-visible {
  box-shadow: 0 0 0 2px var(--pb-color);
}

.pb-move {
  transition: transform 0.32s cubic-bezier(0.2, 0.9, 0.25, 1);
}

@keyframes pb-rise {
  from { box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.05); }
}

@media (prefers-reduced-motion: reduce) {
  .pb-move,
  .pb-column,
  .pb-landing {
    transition: none;
  }

  .pb-lifted {
    animation: none;
  }
}
</style>
