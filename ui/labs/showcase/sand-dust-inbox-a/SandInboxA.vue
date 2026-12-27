<script lang="ts">
export interface SandNotice {
  id: string | number
  title: string
  body?: string
  time?: string
  icon?: string
  /** Any CSS colour for the icon and its tile; the sand picks it up too */
  color?: string
  unread?: boolean
}

interface Row {
  item: SandNotice
  /** Out of the model, kept in the DOM so the sand can rebuild it */
  cleared: boolean
  /** Fixed while the gap closes or opens */
  height?: number
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import SandDust from '../../effects/sand-dust/SandDust.vue'

const props = withDefaults(defineProps<{
  title?: string
  clearLabel?: string
  /** Seconds the undo stays available; 0 leaves it out */
  undo?: number
  /** Amount of sand and strength of the wind, 0–2 */
  intensity?: number
  /** Any CSS colour for the sand; without one every row crumbles in its own colours */
  color?: string
  emptyTitle?: string
  emptyText?: string
}>(), {
  title: 'Notifications',
  clearLabel: 'Clear all',
  undo: 7,
  intensity: 1,
  color: undefined,
  emptyTitle: 'All caught up',
  emptyText: 'New notifications land here.',
})

const items = defineModel<SandNotice[]>({ required: true })

const emit = defineEmits<{
  dismiss: [items: SandNotice[]]
  restore: [items: SandNotice[]]
}>()

defineSlots<{
  item?: (props: { item: SandNotice }) => unknown
  empty?: () => unknown
}>()

const CLOSE = 340
const CASCADE = 130

const root = useTemplateRef<HTMLElement>('root')
const sand = useTemplateRef<InstanceType<typeof SandDust>>('sand')
const rows = ref<Row[]>(items.value.map(item => ({ item, cleared: false })))
const status = ref('')
const unread = computed(() => items.value.filter(i => i.unread).length)
const ghosts = computed(() => rows.value.filter(r => r.cleared))
/** Nothing left, not even a row that is still crumbling */
const empty = computed(() => !items.value.length && rows.value.every(r => r.height === 0))
/** The undo bar is up; its key restarts the ring */
const offer = ref(0)
const count = ref(0)
let offers = 0

const timers = new Set<ReturnType<typeof setTimeout>>()
const frames = new Map<SandNotice['id'], number>()
let expiry: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  clearTimeout(expiry)
  timers.forEach(clearTimeout)
  frames.forEach(cancelAnimationFrame)
})

function later(ms: number, run: () => void) {
  const t = setTimeout(() => {
    timers.delete(t)
    run()
  }, ms)
  timers.add(t)
}

/** The effect fades one element at a time under reduced motion, so rows then fade in CSS */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const rowEl = (id: SandNotice['id']) => root.value?.querySelector<HTMLElement>(`[data-row="${CSS.escape(String(id))}"]`) ?? undefined
const closer = (id: SandNotice['id']) => rowEl(id)?.querySelector<HTMLElement>('[data-close]')

/** The effect hides a row once nothing of it stands and shows it again when grains arrive; this waits for either */
function when(row: Row, visibility: 'hidden' | 'visible', run: () => void) {
  const { id } = row.item
  cancelAnimationFrame(frames.get(id) ?? 0)
  const look = () => {
    const el = rowEl(id)
    if (!el) return frames.delete(id)
    if (getComputedStyle(el).visibility === visibility) {
      frames.delete(id)
      run()
    }
    else frames.set(id, requestAnimationFrame(look))
  }
  frames.set(id, requestAnimationFrame(look))
}

let press: { x: number, y: number } | undefined

function crumble(row: Row, delay: number) {
  row.cleared = true
  const origin = press
  later(delay, () => {
    const el = rowEl(row.item.id)
    if (!el || !row.cleared) return
    if (!still()) sand.value?.trigger(origin ?? edgeOf(el), { preset: 'dissolve', target: el })
    when(row, 'hidden', () => {
      row.height = el.offsetHeight
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (row.cleared) row.height = 0
      }))
      later(CLOSE + 60, () => !offer.value && forget())
    })
  })
}

function rebuild(row: Row, delay: number) {
  row.cleared = false
  cancelAnimationFrame(frames.get(row.item.id) ?? 0)
  const el = rowEl(row.item.id)
  if (!el) return
  if (row.height !== undefined) {
    row.height = el.offsetHeight
    later(CLOSE + 60, () => !row.cleared && (row.height = undefined))
  }
  later(delay, () => {
    if (!row.cleared && !still()) sand.value?.trigger(undefined, { preset: 'restore', target: el })
  })
}

function edgeOf(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return { x: r.right - 24, y: r.top + r.height / 2 }
}

/** Drops rows that can no longer be undone, once their gap has closed */
function forget() {
  rows.value = rows.value.filter(r => !r.cleared || r.height !== 0)
}

// The model leads: what leaves it crumbles, what comes back while its sand is still around is rebuilt
watch(items, (list) => {
  const before = rows.value
  const known = new Map(before.map(r => [r.item.id, r]))
  const next = list.map((item): Row => {
    const row = known.get(item.id)
    if (row) row.item = item
    return row ?? { item, cleared: false }
  })
  const stay = new Set(list.map(i => i.id))
  before.forEach((row, i) => {
    if (stay.has(row.item.id)) return
    const at = i ? next.findIndex(r => r.item.id === before[i - 1]!.item.id) + 1 : 0
    next.splice(at, 0, row)
  })
  rows.value = next

  const gone = rows.value.filter(r => !r.cleared && !stay.has(r.item.id))
  const back = rows.value.filter(r => r.cleared && stay.has(r.item.id))
  gone.forEach((row, i) => crumble(row, i * CASCADE))
  back.forEach((row, i) => rebuild(row, i * CASCADE * 0.6))
  press = undefined
  if (gone.length && props.undo) {
    count.value = ghosts.value.length
    offer.value = ++offers
    expire()
  }
  else if (!ghosts.value.length) offer.value = 0
})

function expire() {
  clearTimeout(expiry)
  if (!offer.value) return
  expiry = setTimeout(() => {
    offer.value = 0
    forget()
  }, props.undo * 1000)
}

function hold() {
  clearTimeout(expiry)
}

function release() {
  if (!offer.value) return
  offer.value = ++offers
  expire()
}

function dismiss(row: Row, e: MouseEvent) {
  if (row.cleared) return
  // Keyboard clicks carry no position
  press = e.detail ? { x: e.clientX, y: e.clientY } : undefined
  const index = rows.value.indexOf(row)
  const free = (r: Row) => r !== row && !r.cleared
  const near = rows.value.slice(index).find(free) ?? rows.value.slice(0, index).findLast(free)
  ;(near ? closer(near.item.id) : root.value)?.focus({ preventScroll: true })
  items.value = items.value.filter(i => i.id !== row.item.id)
  status.value = `${row.item.title} cleared`
  emit('dismiss', [row.item])
}

function clearAll() {
  const all = [...items.value]
  if (!all.length) return
  root.value?.focus({ preventScroll: true })
  items.value = []
  status.value = `${all.length} notifications cleared`
  emit('dismiss', all)
}

function undoAll() {
  const back = ghosts.value
  const first = back[0]
  if (!first) return
  clearTimeout(expiry)
  offer.value = 0
  items.value = rows.value.map(r => r.item)
  status.value = back.length === 1 ? `${first.item.title} restored` : `${back.length} notifications restored`
  emit('restore', back.map(r => r.item))
  root.value?.focus({ preventScroll: true })
  nextTick(() => when(first, 'visible', () => {
    if (document.activeElement === root.value) closer(first.item.id)?.focus({ preventScroll: true })
  }))
}

defineExpose({ clear: clearAll, undo: undoAll })
</script>

<template>
  <section ref="root" class="sia w-full max-w-104 rounded-2xl border border-default outline-none" tabindex="-1" :aria-label="title">
    <header class="flex h-14 items-center gap-2 pr-3 pl-5">
      <h3 class="text-sm font-semibold text-highlighted">
        {{ title }}
      </h3>
      <span v-if="unread" class="sia-count grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px]/none font-semibold tabular-nums" :aria-label="`${unread} unread`">{{ unread }}</span>
      <UButton
        class="sia-clear ml-auto"
        :class="!items.length && 'invisible opacity-0'"
        :label="clearLabel"
        size="xs"
        color="neutral"
        variant="ghost"
        @click="clearAll"
      />
    </header>

    <div class="relative border-t border-default">
      <Transition name="sia-empty">
        <div v-if="empty" class="absolute inset-x-0 top-0 z-20 flex h-44 flex-col items-center justify-center px-6 text-center">
          <slot name="empty">
            <span class="grid size-10 place-items-center rounded-full bg-elevated text-muted">
              <UIcon name="i-lucide-check" class="size-5" />
            </span>
            <p class="mt-3 text-sm font-medium text-highlighted">
              {{ emptyTitle }}
            </p>
            <p class="mt-0.5 text-xs/5 text-muted">
              {{ emptyText }}
            </p>
          </slot>
        </div>
      </Transition>

      <SandDust ref="sand" class="w-full" :spread="120" :intensity="intensity" :color="color">
        <ul class="sia-list w-full p-1.5" :class="empty && 'sia-none'">
          <li
            v-for="row in rows"
            :key="row.item.id"
            class="sia-gap relative"
            :style="{ height: row.height === undefined ? undefined : `${row.height}px` }"
            :inert="row.cleared || undefined"
          >
            <div
              :data-row="row.item.id"
              class="sia-row group flex w-full items-start gap-3 rounded-xl py-3 pr-2 pl-3.5"
              :class="{ 'absolute inset-x-0 top-0': row.height !== undefined, 'sia-cleared': row.cleared }"
            >
              <div class="min-w-0 flex-1">
                <slot name="item" :item="row.item">
                  <div class="flex items-start gap-3">
                    <span class="sia-tile grid size-9 shrink-0 place-items-center rounded-[10px]" :style="{ '--sia-hue': row.item.color ?? 'var(--ui-text-muted)' }">
                      <UIcon :name="row.item.icon ?? 'i-lucide-bell'" class="size-4.5" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5">
                        <span class="truncate text-sm font-medium text-highlighted">{{ row.item.title }}</span>
                        <span v-if="row.item.unread" class="sia-dot size-1.5 shrink-0 rounded-full" role="img" aria-label="Unread" />
                      </div>
                      <p v-if="row.item.body" class="truncate text-[13px]/5 text-muted">
                        {{ row.item.body }}
                      </p>
                    </div>
                  </div>
                </slot>
              </div>
              <div class="relative flex h-5 w-9 shrink-0 items-center justify-end">
                <span v-if="row.item.time" class="sia-time pr-1.5 text-xs text-dimmed tabular-nums">{{ row.item.time }}</span>
                <button
                  type="button"
                  data-close
                  class="sia-close absolute -right-0.5 grid size-8 place-items-center rounded-lg text-muted"
                  :aria-label="`Clear ${row.item.title}`"
                  @click="dismiss(row, $event)"
                >
                  <UIcon name="i-lucide-x" class="size-4" />
                </button>
              </div>
            </div>
          </li>
        </ul>
      </SandDust>
    </div>

    <div class="sia-foot" :class="{ 'sia-open': offer }" :inert="!offer || undefined">
      <div class="overflow-hidden">
        <div class="flex h-12 items-center gap-2.5 border-t border-default pr-2.5 pl-5" @pointerenter="hold" @pointerleave="release" @focusin="hold" @focusout="release">
          <svg :key="offer" class="sia-ring size-4 -rotate-90" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" stroke="var(--ui-border-accented)" stroke-width="2" />
            <circle cx="8" cy="8" r="6.5" pathLength="1" stroke="#c99a55" stroke-width="2" stroke-linecap="round" :style="{ animationDuration: `${undo}s` }" />
          </svg>
          <span class="text-[13px] text-muted tabular-nums">{{ count }} cleared</span>
          <UButton class="ml-auto" label="Undo" icon="i-lucide-undo-2" size="xs" color="neutral" variant="soft" @click="undoAll" />
        </div>
      </div>
    </div>
    <p class="sr-only" role="status">
      {{ status }}
    </p>
  </section>
</template>

<style>
.sia {
  --sia-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);

  background: var(--sia-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 16px 40px -20px rgb(0 0 0 / 0.22);
}

.sia-count {
  color: #7a4f12;
  background: rgb(214 180 122 / 0.35);
}

.dark .sia-count {
  color: #ecd3a6;
  background: rgb(214 180 122 / 0.18);
}

.sia-clear {
  transition: opacity 0.2s, visibility 0.2s, background-color 0.15s;
}

/* Room for the empty state; the list only gives its height up as the gaps close */
.sia-list {
  min-height: 0;
  transition: min-height 0.34s cubic-bezier(0.3, 0.7, 0.2, 1);
}

.sia-none {
  min-height: 11rem;
}

.sia-gap {
  transition: height 0.34s cubic-bezier(0.3, 0.7, 0.2, 1);
}

/* Its own ground, so there is a whole row to turn to sand and not just the text */
.sia-row {
  background: var(--sia-bg);
  transition: background-color 0.15s;
}

.sia-row:hover,
.sia-row:has(:focus-visible) {
  background: var(--ui-bg-elevated);
}

.sia-tile {
  color: var(--sia-hue);
  background: color-mix(in oklab, var(--sia-hue) 15%, transparent);
}

.sia-dot {
  background: #c99a55;
}

.sia-close,
.sia-time {
  transition: opacity 0.15s, color 0.15s, background-color 0.15s;
}

.sia-close:hover {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-accented);
}

.sia-close:focus-visible {
  outline: 2px solid #c99a55;
  outline-offset: -1px;
}

@media (hover: hover) {
  .sia-row:not(:hover, :focus-within) .sia-close {
    opacity: 0;
  }
}

@media (hover: none) {
  .sia-time {
    display: none;
  }
}

.sia-row:is(:hover, :focus-within) .sia-time {
  opacity: 0;
}

.sia-foot {
  display: grid;
  grid-template-rows: 0fr;
  visibility: hidden;
  transition: grid-template-rows 0.3s cubic-bezier(0.3, 0.7, 0.2, 1), visibility 0.3s;
}

.sia-open {
  grid-template-rows: 1fr;
  visibility: visible;
}

.sia-ring circle + circle {
  stroke-dasharray: 1 1;
  animation: sia-drain linear both;
}

.sia-foot:is(:hover, :focus-within) .sia-ring circle + circle {
  animation: none;
}

.sia-empty-enter-active {
  transition: opacity 0.4s 0.15s, translate 0.4s 0.15s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.sia-empty-leave-active {
  transition: opacity 0.12s;
}

.sia-empty-enter-from {
  opacity: 0;
  translate: 0 6px;
}

.sia-empty-leave-to {
  opacity: 0;
}

@keyframes sia-drain {
  to { stroke-dashoffset: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .sia-gap,
  .sia-list,
  .sia-foot,
  .sia-close,
  .sia-time {
    transition: none;
  }

  .sia-row {
    transition: opacity 0.3s, visibility 0.3s;
  }

  .sia-cleared {
    visibility: hidden;
    opacity: 0;
  }

  .sia-empty-enter-active {
    transition: opacity 0.3s;
  }

  .sia-empty-enter-from {
    translate: none;
  }
}
</style>
