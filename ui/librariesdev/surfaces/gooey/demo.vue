<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import Liquid from './Liquid.vue'
import LiquidItem from './LiquidItem.vue'
import { glazeTile, portrait } from './pictures'

const SCENES = [
  { value: 'menu', label: 'Merge' },
  { value: 'shape', label: 'Shape' },
  { value: 'move', label: 'Trail' },
  { value: 'bend', label: 'Bend' },
  { value: 'melt', label: 'Melt' },
  { value: 'dissolve', label: 'Dissolve' },
] as const
type Scene = typeof SCENES[number]['value']

const SHADOW = '0 1px 2px rgb(0 0 0 / 0.1), 0 10px 24px rgb(0 0 0 / 0.12)'

const scene = ref<Scene>('menu')
const blur = ref(6)
const contrast = ref(18)

/** Pointer and arrow keys move a point within limits */
function useDrag(limit: { x: [number, number], y: [number, number] }, start = { x: 0, y: 0 }, onDrop?: () => void) {
  const drag = reactive({ ...start, held: false })
  let grip = { x: 0, y: 0 }
  const place = (x: number, y: number) => {
    drag.x = Math.min(limit.x[1], Math.max(limit.x[0], x))
    drag.y = Math.min(limit.y[1], Math.max(limit.y[0], y))
  }
  const drop = () => {
    if (!drag.held) return
    drag.held = false
    onDrop?.()
  }
  const on = {
    pointerdown(e: PointerEvent) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId)
      grip = { x: e.clientX - drag.x, y: e.clientY - drag.y }
      drag.held = true
    },
    pointermove(e: PointerEvent) {
      if (drag.held) place(e.clientX - grip.x, e.clientY - grip.y)
    },
    pointerup: drop,
    pointercancel: drop,
    keydown(e: KeyboardEvent) {
      const step = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, [number, number]>)[e.key]
      if (!step) return
      e.preventDefault()
      place(drag.x + step[0], drag.y + step[1])
    },
  }
  return { drag, on, place }
}

// Merge: a round button that splits into three
const open = ref(false)
const ACTIONS = [
  { label: 'Watered', icon: 'i-lucide-droplets', x: -66, y: -34 },
  { label: 'Repotted', icon: 'i-lucide-shovel', x: 0, y: -72 },
  { label: 'New leaf', icon: 'i-lucide-leaf', x: 66, y: -34 },
]
const log = ref([
  { id: 1, icon: 'i-lucide-droplets', label: 'Watered', when: 'Sunday' },
  { id: 2, icon: 'i-lucide-leaf', label: 'New leaf', when: '12 March' },
  { id: 3, icon: 'i-lucide-shovel', label: 'Repotted', when: '2 March' },
])
function add(action: typeof ACTIONS[number]) {
  open.value = false
  log.value = [{ id: Date.now(), icon: action.icon, label: action.label, when: 'Just now' }, ...log.value].slice(0, 3)
}

// Shape: a timer that opens into its steps
const timer = ref(false)
const left = ref(18 * 60 + 24)
const paused = ref(false)
const clock = computed(() => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`)
let ticking: ReturnType<typeof setInterval> | undefined

// Trail: tabs and a dimmer
const LIGHTS = [
  { label: 'Read', level: 80 },
  { label: 'Dinner', level: 45 },
  { label: 'Film', level: 15 },
]
const TRACK = 232
const light = ref(1)
const level = ref(45)
const dimming = ref(false)
function dim(e: PointerEvent) {
  const box = (e.currentTarget as Element).getBoundingClientRect()
  level.value = Math.round(Math.min(1, Math.max(0, (e.clientX - box.left - 20) / TRACK)) * 100)
}
function startDim(e: PointerEvent) {
  (e.currentTarget as Element).setPointerCapture(e.pointerId)
  dimming.value = true
  dim(e)
}
function dimKey(e: KeyboardEvent) {
  const step = ({ ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, Home: -100, End: 100 } as Record<string, number>)[e.key]
  if (!step) return
  e.preventDefault()
  level.value = Math.min(100, Math.max(0, level.value + step))
}

// Bend: an order ticket that springs back
const ticket = useDrag({ x: [-120, 120], y: [-150, 150] }, undefined, () => ticket.place(0, 0))

// Melt: two test tiles
const tiles = ref<{ name: string, src: string }[]>([])
const celadon = useDrag({ x: [-20, 176], y: [-60, 60] })
const rust = useDrag({ x: [-176, 20], y: [-60, 60] })
const gap = computed(() => 176 - 132 + rust.drag.x - celadon.drag.x)
const mixed = computed(() => gap.value < 14 && Math.abs(rust.drag.y - celadon.drag.y) < 140)

// Dissolve: drag someone into the group
const PEOPLE = [
  { name: 'Ines', src: portrait('#f2c14e', '#8d5a3b', '#2b1a14', '#3d5a80', true) },
  { name: 'Tom', src: portrait('#8ecae6', '#f0c7a4', '#8a4b22', '#e76f51', false) },
  { name: 'Mara', src: portrait('#e5989b', '#e8b48c', '#d9a441', '#355070', true) },
]
const joined = ref(false)
const guest = useDrag({ x: [-90, 90], y: [-190, 20] }, undefined, () => {
  if (guest.drag.y < -80) joined.value = true
  guest.place(0, 0)
})
function guestKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== ' ') return guest.on.keydown(e)
  e.preventDefault()
  joined.value = true
  guest.place(0, 0)
}

onMounted(() => {
  tiles.value = [
    { name: 'Celadon', src: glazeTile(['#dcead2', '#9cc5ac', '#4f8f86', '#7db3a0'], '#3d4a35', 11) },
    { name: 'Rust', src: glazeTile(['#f0a24b', '#c4551f', '#5b1f12', '#a43d16'], '#1d0b06', 29) },
  ]
  ticking = setInterval(() => {
    if (!paused.value && left.value > 0) left.value--
  }, 1000)
})
onBeforeUnmount(() => clearInterval(ticking))
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col [--liquid:#fff] min-[641px]:min-h-(--stage-h) dark:[--liquid:#2c2c31]">
    <div class="flex flex-1 items-center justify-center overflow-hidden px-4 pt-10 pb-6 select-none">
      <div v-if="scene === 'menu'" class="flex h-110 w-80 flex-col rounded-3xl bg-default p-6 text-left shadow-xl ring shadow-black/5 ring-default dark:bg-[#1c1c1f]">
        <h3 class="text-xl font-semibold tracking-tight text-highlighted">
          Rubber fig
        </h3>
        <p class="mt-1 text-sm text-muted">
          By the kitchen window
        </p>
        <ul class="mt-4 divide-y divide-default text-sm">
          <li v-for="entry in log" :key="entry.id" class="flex items-center gap-3 py-3">
            <UIcon :name="entry.icon" class="size-4.5 text-muted" />
            <span class="text-highlighted">{{ entry.label }}</span>
            <span class="ml-auto text-muted">{{ entry.when }}</span>
          </li>
        </ul>
        <Liquid :blur="blur" :contrast="contrast" fill="var(--ui-bg-inverted)" :shadow="SHADOW" class="mx-auto mt-auto h-36 w-full" @keydown.esc="open = false">
          <LiquidItem
            v-for="(action, i) in ACTIONS"
            :key="action.label"
            :x="open ? action.x : 0"
            :y="open ? action.y : 0"
            transition="bouncy"
            :delay="i * 40"
            style="position: absolute; bottom: 0; left: calc(50% - 24px)"
          >
            <button
              type="button"
              class="grid size-12 cursor-pointer place-items-center rounded-full text-inverted outline-offset-2 outline-inverted focus-visible:outline-2"
              :aria-label="action.label"
              :tabindex="open ? 0 : -1"
              :aria-hidden="!open"
              @click="add(action)"
            >
              <UIcon :name="action.icon" class="size-5 transition-opacity duration-200" :class="!open && 'opacity-0'" />
            </button>
          </LiquidItem>
          <LiquidItem style="position: absolute; bottom: 0; left: calc(50% - 24px)">
            <button
              type="button"
              class="grid size-12 cursor-pointer place-items-center rounded-full text-inverted outline-offset-2 outline-inverted focus-visible:outline-2"
              :aria-label="open ? 'Close' : 'Add to the log'"
              :aria-expanded="open"
              @click="open = !open"
            >
              <UIcon name="i-lucide-plus" class="size-6 transition-transform duration-300 motion-reduce:transition-none" :class="open && 'rotate-45'" />
            </button>
          </LiquidItem>
        </Liquid>
      </div>

      <Liquid v-else-if="scene === 'shape'" :blur="blur" :contrast="contrast" fill="var(--liquid)" :shadow="SHADOW" class="h-96 w-80">
        <LiquidItem :morph="{ shape: true }">
          <div
            class="absolute top-0 left-1/2 -translate-x-1/2 overflow-hidden text-left transition-[width,height,border-radius] duration-300 ease-out motion-reduce:transition-none"
            :class="timer ? 'h-73 w-80 rounded-[28px]' : 'h-14 w-52 rounded-[28px]'"
          >
            <button
              type="button"
              class="flex h-14 w-full cursor-pointer items-center gap-3 rounded-[28px] px-5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inverted focus-visible:ring-inset"
              :aria-expanded="timer"
              @click="timer = !timer"
            >
              <UIcon name="i-lucide-timer" class="size-4.5 text-muted" />
              <span class="font-medium text-highlighted">Rye bread</span>
              <span class="ml-auto text-toned tabular-nums">{{ clock }}</span>
            </button>
            <div class="w-80 px-5 pb-5 transition-opacity" :class="timer ? 'opacity-100 delay-250 duration-250' : 'opacity-0 duration-75'" :inert="!timer">
              <ol class="space-y-4 border-t border-default pt-5 text-sm">
                <li class="flex gap-3 text-muted">
                  <UIcon name="i-lucide-check" class="size-5" />Proof, 90 minutes
                </li>
                <li class="flex gap-3 text-muted">
                  <UIcon name="i-lucide-check" class="size-5" />Bake with steam, 15 minutes
                </li>
                <li class="flex gap-3 font-medium text-highlighted">
                  <UIcon name="i-lucide-flame" class="size-5" />Bake dry at 210 °C
                </li>
                <li class="flex gap-3 text-muted">
                  <UIcon name="i-lucide-circle" class="size-5" />Cool on a rack, 2 hours
                </li>
              </ol>
              <div class="mt-6 flex gap-2">
                <UButton :label="paused ? 'Resume' : 'Pause'" color="neutral" variant="soft" block class="flex-1 rounded-full" @click="paused = !paused" />
                <UButton label="Add a minute" color="neutral" block class="flex-1 rounded-full" @click="left += 60" />
              </div>
            </div>
          </div>
        </LiquidItem>
      </Liquid>

      <div v-else-if="scene === 'move'" class="w-80 rounded-3xl bg-default p-6 text-left shadow-xl ring shadow-black/5 ring-default dark:bg-[#1c1c1f]">
        <div class="flex items-baseline justify-between">
          <h3 class="text-xl font-semibold tracking-tight text-highlighted">
            Living room
          </h3>
          <span class="text-sm text-muted tabular-nums">{{ level }}%</span>
        </div>
        <Liquid :blur="blur" :contrast="contrast" fill="var(--ui-bg-inverted)" class="mt-6 flex rounded-full bg-elevated p-1" role="group" aria-label="Light">
          <LiquidItem effect="move" :move="{ springiness: 0.7, stretch: 0.6, trail: 0.35 }">
            <div class="absolute inset-y-1 left-1 w-22 rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none" :style="{ transform: `translateX(${light * 88}px)` }" />
          </LiquidItem>
          <button
            v-for="(l, i) in LIGHTS"
            :key="l.label"
            type="button"
            class="relative h-10 w-22 cursor-pointer rounded-full text-sm font-medium transition-colors delay-75 outline-offset-2 outline-inverted focus-visible:outline-2"
            :class="light === i ? 'text-inverted' : 'text-toned'"
            :aria-pressed="light === i"
            @click="light = i, level = l.level"
          >
            {{ l.label }}
          </button>
        </Liquid>
        <Liquid
          :blur="blur"
          :contrast="contrast"
          fill="var(--ui-bg-inverted)"
          class="mt-7 flex h-10 touch-none items-center"
          @pointerdown="startDim"
          @pointermove="dimming && dim($event)"
          @pointerup="dimming = false"
          @pointercancel="dimming = false"
        >
          <div class="absolute inset-x-0 -z-2 h-3 rounded-full bg-accented" />
          <LiquidItem effect="move" :move="{ stretch: 0.6, trail: 0.6 }">
            <div
              role="slider"
              tabindex="0"
              aria-label="Brightness"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="level"
              class="absolute left-0 size-10 cursor-grab rounded-full outline-offset-2 outline-inverted focus-visible:outline-2 active:cursor-grabbing"
              :class="!dimming && 'transition-transform duration-300 ease-out motion-reduce:transition-none'"
              :style="{ transform: `translateX(${level / 100 * TRACK}px)` }"
              @keydown="dimKey"
            />
          </LiquidItem>
        </Liquid>
      </div>

      <Liquid v-else-if="scene === 'bend'" :blur="blur" :contrast="contrast" fill="var(--liquid)" :shadow="SHADOW" class="flex h-110 w-80 items-center justify-center">
        <LiquidItem effect="bend" :bend="{ vertical: 0.8, horizontal: 0.5 }">
          <div
            role="group"
            tabindex="0"
            aria-label="Order 214, drag or use the arrow keys"
            class="gooey-ticket flex h-24 w-72 cursor-grab touch-none items-center gap-4 rounded-[32px] px-6 text-left outline-offset-4 outline-inverted focus-visible:outline-2 active:cursor-grabbing motion-reduce:transition-none"
            :class="!ticket.drag.held && 'transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.5,1)]'"
            :style="{ transform: `translate(${ticket.drag.x}px, ${ticket.drag.y}px)` }"
            v-on="ticket.on"
          >
            <span class="grid size-11 place-items-center rounded-full bg-elevated text-sm font-semibold text-highlighted tabular-nums dark:bg-white/10">6</span>
            <span class="min-w-0">
              <span class="block font-medium text-highlighted">Order 214</span>
              <span class="block text-sm text-muted">Soup twice, risotto</span>
            </span>
            <UIcon name="i-lucide-grip-vertical" class="ml-auto size-5 text-dimmed" />
          </div>
        </LiquidItem>
      </Liquid>

      <div v-else-if="scene === 'melt'" class="w-full max-w-88 text-center">
        <Liquid class="mx-auto h-64 w-77">
          <LiquidItem v-for="(tile, i) in tiles" :key="tile.name" effect="melt">
            <img
              :src="tile.src"
              :alt="`${tile.name} glaze, drag or use the arrow keys`"
              tabindex="0"
              draggable="false"
              class="absolute top-16 size-33 cursor-grab touch-none rounded-3xl active:cursor-grabbing"
              :class="i ? 'right-0' : 'left-0'"
              :style="{ transform: `translate(${(i ? rust : celadon).drag.x}px, ${(i ? rust : celadon).drag.y}px)` }"
              v-on="(i ? rust : celadon).on"
            >
          </LiquidItem>
        </Liquid>
        <p class="text-lg font-medium text-highlighted">
          {{ mixed ? 'Celadon over rust' : 'Celadon and rust' }}
        </p>
        <p class="mt-1 text-sm text-muted">
          {{ mixed ? 'Fire at 1240 °C, on a flat tile first' : 'Drag one glaze into the other' }}
        </p>
      </div>

      <Liquid v-else :blur="blur" :contrast="contrast" fill="var(--liquid)" :shadow="SHADOW" class="flex h-84 w-80 flex-col items-center justify-between">
        <LiquidItem observe>
          <div class="flex h-18 items-center rounded-full py-3 pr-6 pl-3 text-left">
            <img v-for="person in PEOPLE.slice(0, joined ? 3 : 2)" :key="person.name" :src="person.src" :alt="person.name" class="-mr-3 size-12 rounded-full ring-3 ring-(--liquid)">
            <span class="ml-6">
              <span class="block font-medium text-highlighted">Boat on Saturday</span>
              <span class="block text-sm text-muted">{{ joined ? 'Three' : 'Two' }} people, 11:00</span>
            </span>
          </div>
        </LiquidItem>
        <div class="flex h-24 flex-col items-center justify-end gap-3">
          <LiquidItem v-if="!joined" :dissolve="{ active: guest.drag.held }" :morph="{ advanced: { blobInset: 2, bridgeGrow: 8 } }">
            <img
              :src="PEOPLE[2]!.src"
              alt="Mara, drag onto the group or press Enter"
              tabindex="0"
              draggable="false"
              class="size-14 cursor-grab touch-none rounded-full outline-offset-4 outline-inverted focus-visible:outline-2 active:cursor-grabbing"
              :class="!guest.drag.held && 'transition-transform duration-300 ease-out motion-reduce:transition-none'"
              :style="{ transform: `translate(${guest.drag.x}px, ${guest.drag.y}px)` }"
              v-on="{ ...guest.on, keydown: guestKey }"
            >
          </LiquidItem>
          <p v-if="!joined" class="text-sm text-muted">
            Drag Mara onto the group
          </p>
          <UButton v-else label="Take Mara off" color="neutral" variant="soft" class="rounded-full" @click="joined = false" />
        </div>
      </Liquid>
    </div>

    <div class="flex flex-col items-center gap-5 px-4 pb-8">
      <div class="flex h-8 items-center gap-6 text-sm text-muted" :class="scene === 'melt' && 'invisible'">
        <label class="flex items-center gap-3">Blur
          <USlider v-model="blur" :min="2" :max="14" :step="0.5" color="neutral" size="sm" class="w-24" aria-label="Blur" />
        </label>
        <label class="flex items-center gap-3">Contrast
          <USlider v-model="contrast" :min="6" :max="40" color="neutral" size="sm" class="w-24" aria-label="Contrast" />
        </label>
      </div>
      <div class="flex flex-wrap justify-center gap-2" role="group" aria-label="Effect">
        <UButton
          v-for="s in SCENES"
          :key="s.value"
          :label="s.label"
          size="sm"
          color="neutral"
          :variant="s.value === scene ? 'solid' : 'outline'"
          :aria-pressed="s.value === scene"
          @click="scene = s.value"
        />
      </div>
    </div>
  </div>
</template>

<style>
.gooey-ticket > * { transform: translateY(calc(var(--lg-bend-y, 0px) * 0.6)) rotate(calc(var(--lg-bend-xn, 0) * 0.12deg)); }
</style>
