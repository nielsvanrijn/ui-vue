<script lang="ts">
export interface LightRoom {
  id: string
  name: string
  icon: string
  /** Two CSS colours for its light, where it is brightest and where it is deepest */
  colors?: [string, string]
}

type Levels = Record<string, number>

interface Gesture {
  id: string
  pointer: number
  x: number
  y: number
  from: number
  height: number
  /** A finger has to rest for a moment before it can drag, so the page still scrolls over the tiles */
  ready: boolean
  wait?: ReturnType<typeof setTimeout>
}

const HOLD = 200
const STEP = 5
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, useTemplateRef } from 'vue'
import LiquidPool from '../../effects/liquid-pool/LiquidPool.vue'
import type { LiquidName } from '../../effects/liquid-pool/liquids'

const props = withDefaults(defineProps<{
  rooms: LightRoom[]
  title?: string
  /** Sends a brightness to the lamps, 0–100; rejecting puts the tile back */
  send?: (room: LightRoom, level: number) => Promise<unknown>
  /** Two CSS colours for rooms without their own */
  colors?: [string, string]
  /** One of the effect's liquids instead of `colors`, for all rooms */
  liquid?: LiquidName
  offLabel?: string
  onLabel?: string
  errorText?: string
  disabled?: boolean
}>(), {
  title: 'Lights',
  send: undefined,
  colors: () => ['#fff3d0', '#ff9f45'],
  liquid: undefined,
  offLabel: 'All off',
  onLabel: 'Back on',
  errorText: 'No answer',
  disabled: false,
})

/** Brightness per room, 0–100 */
const levels = defineModel<Levels>({ default: () => ({}) })

const emit = defineEmits<{
  /** A brightness was sent and the lamps took it */
  change: [room: LightRoom, level: number]
  error: [room: LightRoom, reason: unknown]
}>()

const id = useId()
const grid = useTemplateRef<HTMLElement>('grid')
const failed = reactive<Record<string, boolean>>({})
const dragged = ref<string>()
const said = ref('')
const inputs = new Map<string, HTMLInputElement>()

const of = (room: LightRoom) => levels.value[room.id] ?? 0
const lit = computed(() => props.rooms.filter(r => of(r) > 0))
const summary = computed(() => lit.value.length ? `${lit.value.length} of ${props.rooms.length} on` : 'Everything is off')

/** Brightness to come back to, what to put back when a lamp does not answer, and the latest message to it */
const last = new Map<string, number>()
const before = new Map<string, number>()
const turn = new Map<string, number>()
const typing = new Map<string, ReturnType<typeof setTimeout>>()
/** Rooms that "All off" turned off, for the way back */
let resting: string[] = []
let gesture: Gesture | undefined
let gone = false

function apply(changes: Levels) {
  for (const [key, to] of Object.entries(changes)) {
    const now = levels.value[key] ?? 0
    if (!before.has(key)) before.set(key, now)
    if (now) last.set(key, now)
    failed[key] = false
    clearTimeout(typing.get(key))
  }
  levels.value = { ...levels.value, ...changes }
}

async function commit(room: LightRoom, level: number) {
  const mine = (turn.get(room.id) ?? 0) + 1
  turn.set(room.id, mine)
  try {
    await props.send?.(room, level)
  }
  catch (reason) {
    if (gone || turn.get(room.id) !== mine) return
    levels.value = { ...levels.value, [room.id]: before.get(room.id) ?? 0 }
    before.delete(room.id)
    failed[room.id] = true
    said.value = `${room.name}: ${props.errorText}`
    emit('error', room, reason)
    return
  }
  if (gone) return
  if (turn.get(room.id) === mine) before.delete(room.id)
  else before.set(room.id, level)
  emit('change', room, level)
}

function toggle(room: LightRoom) {
  if (props.disabled) return
  const to = of(room) ? 0 : last.get(room.id) ?? 100
  apply({ [room.id]: to })
  commit(room, to)
}

function toggleAll() {
  const off = lit.value.length > 0
  if (off) resting = lit.value.map(r => r.id)
  const rooms = props.rooms.filter(r => resting.includes(r.id))
  const chosen = rooms.length ? rooms : props.rooms
  const changes = Object.fromEntries(chosen.map(r => [r.id, off ? 0 : last.get(r.id) ?? 100]))
  apply(changes)
  said.value = off ? 'All lights off' : 'Lights back on'
  chosen.forEach(r => commit(r, changes[r.id]!))
}

function onInput(room: LightRoom, e: Event) {
  const to = Number((e.target as HTMLInputElement).value)
  apply({ [room.id]: to })
  typing.set(room.id, setTimeout(() => commit(room, to), 300))
}

function onDown(room: LightRoom, e: PointerEvent) {
  if (props.disabled || e.button || gesture) return
  const el = e.currentTarget as HTMLElement
  const touch = e.pointerType === 'touch'
  gesture = { id: room.id, pointer: e.pointerId, x: e.clientX, y: e.clientY, from: of(room), height: el.getBoundingClientRect().height, ready: !touch }
  el.setPointerCapture(e.pointerId)
  if (!touch) return
  const mine = gesture
  mine.wait = setTimeout(() => {
    mine.ready = true
  }, HOLD)
}

function onMove(room: LightRoom, e: PointerEvent) {
  const g = gesture
  if (!g || g.pointer !== e.pointerId) return
  const up = g.y - e.clientY
  if (!g.ready) {
    if (Math.hypot(up, e.clientX - g.x) > 8) drop()
    return
  }
  if (!dragged.value) {
    if (Math.abs(up) < 5) return
    dragged.value = room.id
    g.y = e.clientY
    return
  }
  const to = Math.min(100, Math.max(0, Math.round((g.from + up / g.height * 100) / STEP) * STEP))
  if (to !== of(room)) apply({ [room.id]: to })
}

function onUp(room: LightRoom, e: PointerEvent) {
  if (!gesture || gesture.pointer !== e.pointerId) return
  if (dragged.value) {
    if (of(room) !== gesture.from) commit(room, of(room))
  }
  else if (e.type === 'pointerup') toggle(room)
  if (e.type === 'pointerup') inputs.get(room.id)?.focus({ preventScroll: true })
  drop()
}

function drop() {
  clearTimeout(gesture?.wait)
  gesture = undefined
  dragged.value = undefined
}

function onTouchMove(e: TouchEvent) {
  if (gesture?.ready && e.cancelable) e.preventDefault()
}

const setInput = (room: LightRoom) => (el: unknown) => {
  if (el) inputs.set(room.id, el as HTMLInputElement)
  else inputs.delete(room.id)
}

onMounted(() => grid.value?.addEventListener('touchmove', onTouchMove, { passive: false }))
onBeforeUnmount(() => {
  gone = true
  grid.value?.removeEventListener('touchmove', onTouchMove)
  drop()
  typing.forEach(clearTimeout)
})
</script>

<template>
  <section class="w-full" :aria-labelledby="`${id}-title`">
    <header class="mb-5 flex items-center justify-between gap-4 sm:mb-6">
      <div class="min-w-0">
        <h3 :id="`${id}-title`" class="text-lg/7 font-semibold tracking-tight text-highlighted">{{ title }}</h3>
        <p class="text-sm/5 text-muted tabular-nums">{{ summary }}</p>
      </div>
      <UButton :label="lit.length ? offLabel : onLabel" size="lg" color="neutral" variant="outline" class="rounded-full px-4" :disabled="disabled" @click="toggleAll" />
    </header>

    <ul ref="grid" class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      <li v-for="(room, i) in rooms" :key="room.id" class="flex">
        <LiquidPool
          class="lrl w-full"
          :class="{ 'lrl-off': disabled }"
          :style="{ '--lrl-light': (room.colors ?? colors)[1], '--lrl-level': of(room) / 100 }"
          :filled="of(room) > 0"
          :level="dragged === room.id || (of(room) > 0 && of(room) < 100) ? of(room) / 100 : undefined"
          :colors="liquid ? undefined : room.colors ?? colors"
          :liquid="liquid"
          :seed="i + 2"
          @pointerdown="onDown(room, $event)"
          @pointermove="onMove(room, $event)"
          @pointerup="onUp(room, $event)"
          @pointercancel="onUp(room, $event)"
          @contextmenu.prevent
        >
          <template #default="{ liquid: wet }">
            <span class="lrl-tile flex h-38 w-full flex-col justify-between rounded-3xl p-4 sm:h-44 sm:p-5">
              <UIcon :name="room.icon" class="lrl-icon size-6 text-toned" />
              <span class="block">
                <span class="block truncate text-[15px]/5 font-medium text-highlighted">{{ room.name }}</span>
                <span class="block text-[13px]/5 tabular-nums" :class="failed[room.id] ? 'text-error' : 'text-muted'">{{ failed[room.id] ? errorText : of(room) ? `${of(room)}%` : 'Off' }}</span>
              </span>
              <input
                v-if="!wet"
                :ref="setInput(room)"
                type="range"
                class="lrl-range"
                min="0"
                max="100"
                :step="STEP"
                :value="of(room)"
                :aria-label="room.name"
                :aria-valuetext="of(room) ? `${of(room)}%` : 'Off'"
                :disabled="disabled"
                @input="onInput(room, $event)"
                @keydown.enter.prevent="$event.repeat || toggle(room)"
                @keydown.space.prevent="$event.repeat || toggle(room)"
                @click="toggle(room)"
              >
            </span>
          </template>
        </LiquidPool>
      </li>
    </ul>
    <p class="sr-only" role="status">{{ said }}</p>
  </section>
</template>

<style>
.lrl {
  cursor: pointer;
  border-radius: 1.5rem;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}

.lrl-off {
  cursor: not-allowed;
  opacity: 0.5;
}

.lrl-tile {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.lrl-tile:has(:focus-visible) {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 3px;
}

/* A lit room shines on the wall behind its tile */
.lrl::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  opacity: calc(var(--lrl-level) * 0.35);
  box-shadow: 0 6px 44px -4px var(--lrl-light);
  transition: opacity 0.9s;
}

.lrl-icon {
  --icon-stroke: 1.5;
}

/* Keyboard and screen readers use the slider; pointers use the tile */
.lrl-range {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .lrl::before {
    transition: none;
  }
}
</style>
