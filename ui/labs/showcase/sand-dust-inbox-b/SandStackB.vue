<script lang="ts">
export interface SandCard {
  id: string | number
  /** Where it came from, above the title */
  app: string
  title: string
  body?: string
  time?: string
  icon?: string
  /** Any CSS colour for the app's tile; the sand picks it up too */
  color?: string
}

interface Layer {
  item: SandCard
  /** Out of the model, kept in the DOM so the sand can rebuild it */
  cleared: boolean
  /** Where it was let go, so it crumbles on the spot */
  x: number
}

/** Travel in px after which letting go clears the card */
const FAR = 88
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import SandDust from '../../effects/sand-dust/SandDust.vue'

const props = withDefaults(defineProps<{
  label?: string
  /** Cards that show, the front one included */
  depth?: number
  /** Cleared cards that can be brought back, one at a time */
  history?: number
  /** Amount of sand and strength of the wind, 0–2 */
  intensity?: number
  /** Any CSS colour for the sand; without one every card crumbles in its own colours */
  color?: string
  emptyText?: string
}>(), {
  label: 'Notifications',
  depth: 3,
  history: 10,
  intensity: 1,
  color: undefined,
  emptyText: 'No new notifications',
})

/** Front card first */
const items = defineModel<SandCard[]>({ required: true })

const emit = defineEmits<{
  dismiss: [item: SandCard]
  restore: [item: SandCard]
}>()

defineSlots<{
  card?: (props: { item: SandCard }) => unknown
  empty?: () => unknown
}>()

const root = useTemplateRef<HTMLElement>('root')
const sand = useTemplateRef<InstanceType<typeof SandDust>>('sand')
const layers = ref<Layer[]>(items.value.map(item => ({ item, cleared: false, x: 0 })))
const past = ref<SandCard[]>([])
const status = ref('')

const order = computed(() => new Map(items.value.map((item, i) => [item.id, i])))
const front = computed(() => items.value[0])

/** The effect fades one element at a time under reduced motion, so cards then fade in CSS */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const cardEl = (id: SandCard['id']) => root.value?.querySelector<HTMLElement>(`[data-card="${CSS.escape(String(id))}"]`) ?? undefined

const drag = ref<{ id: SandCard['id'], x: number, armed: boolean, held: boolean }>()
let grip: { x: number, y: number } | undefined
let press: { x: number, y: number } | undefined

// The model leads: what leaves it crumbles, what comes back while its sand is still around is rebuilt
watch(items, (list) => {
  const known = new Map(layers.value.map(l => [l.item.id, l]))
  const now = new Set(list.map(i => i.id))
  const next = list.map((item): Layer => {
    const layer = known.get(item.id)
    if (layer) layer.item = item
    return layer ?? { item, cleared: false, x: 0 }
  })
  const kept = new Set(past.value.map(i => i.id))
  const gone = layers.value.filter(l => !now.has(l.item.id) && (!l.cleared || kept.has(l.item.id)))
  const back = next.filter(l => l.cleared)
  layers.value = [...gone, ...next]
  const origin = press
  press = undefined

  for (const layer of gone) {
    if (layer.cleared) continue
    layer.cleared = true
    if (drag.value?.id === layer.item.id) {
      layer.x = drag.value.x
      drag.value = undefined
    }
    if (!still()) sand.value?.trigger(origin, { preset: 'dissolve', target: cardEl(layer.item.id) })
  }
  for (const layer of back) {
    layer.cleared = false
    layer.x = 0
    if (!still()) nextTick(() => sand.value?.trigger(undefined, { preset: 'restore', target: cardEl(layer.item.id) }))
  }
})

function dismiss(origin?: { x: number, y: number }) {
  const item = front.value
  if (!item) return
  const el = cardEl(item.id)
  const r = el?.getBoundingClientRect()
  press = origin ?? (r && { x: r.right - 28, y: r.top + 28 })
  const focused = el?.contains(document.activeElement)
  past.value = props.history ? [...past.value, item].slice(-props.history) : []
  items.value = items.value.slice(1)
  status.value = `${item.app}: ${item.title} cleared, ${items.value.length} left`
  emit('dismiss', item)
  if (focused) nextTick(focusFront)
}

function undo() {
  const item = past.value.at(-1)
  if (!item) return
  past.value = past.value.slice(0, -1)
  if (order.value.has(item.id)) return
  items.value = [item, ...items.value]
  status.value = `${item.app}: ${item.title} restored`
  emit('restore', item)
}

function focusFront() {
  const el = front.value && cardEl(front.value.id)
  ;(el ?? root.value)?.focus({ preventScroll: true })
}

function onDown(e: PointerEvent, layer: Layer) {
  if (e.button || layer.item.id !== front.value?.id || (e.target as Element).closest('button, a')) return
  grip = { x: e.clientX, y: e.clientY }
  drag.value = { id: layer.item.id, x: 0, armed: false, held: true }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onMove(e: PointerEvent) {
  const d = drag.value
  if (!grip || !d?.held) return
  const x = e.clientX - grip.x
  // Past the point of no return it moves on with more resistance
  d.x = Math.abs(x) < FAR ? x : Math.sign(x) * (FAR + (Math.abs(x) - FAR) * 0.35)
  const armed = Math.abs(x) >= FAR
  if (armed && !d.armed) sand.value?.trigger({ x: e.clientX, y: e.clientY }, { preset: 'gust', target: cardEl(d.id), intensity: props.intensity * 0.5 })
  d.armed = armed
}

function onUp(e: PointerEvent) {
  const d = drag.value
  if (!grip || !d) return
  grip = undefined
  d.held = false
  if (d.armed && e.type === 'pointerup') dismiss({ x: e.clientX, y: e.clientY })
  else drag.value = undefined
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Delete' && e.key !== 'Backspace') return
  e.preventDefault()
  dismiss()
}

function styleOf(layer: Layer) {
  if (layer.cleared) return { transform: `translateX(${layer.x}px)`, zIndex: 5 }
  const moved = drag.value?.id === layer.item.id ? drag.value.x : 0
  const i = order.value.get(layer.item.id) ?? 0
  const at = Math.min(i, props.depth - 1)
  return {
    '--ssb-far': at,
    transform: `translate(${moved}px, ${at * 13}px) scale(${1 - at * 0.055})`,
    opacity: i < props.depth ? 1 : 0,
    zIndex: 4 - Math.min(i, 4),
  }
}

defineExpose({ dismiss: () => dismiss(), undo })
</script>

<template>
  <section ref="root" class="ssb w-full max-w-92 outline-none" tabindex="-1" :aria-label="label" @keydown="onKey">
    <SandDust ref="sand" class="w-full" :spread="200" :intensity="intensity" :color="color">
      <div class="grid w-full" :style="{ paddingBottom: `${(depth - 1) * 13}px` }">
        <Transition name="ssb-fade">
          <div v-if="!items.length" class="ssb-empty flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-accented text-sm text-muted">
            <slot name="empty">
              <UIcon name="i-lucide-bell-off" class="size-5 text-dimmed" />
              {{ emptyText }}
            </slot>
          </div>
        </Transition>
        <div
          v-for="layer in layers"
          :key="layer.item.id"
          class="ssb-layer relative"
          :class="{ 'ssb-held': drag?.held && drag.id === layer.item.id, 'ssb-gone': layer.cleared, 'pointer-events-none': layer.item.id !== front?.id }"
          :style="styleOf(layer)"
          :inert="layer.item.id !== front?.id || undefined"
        >
          <span class="ssb-shadow absolute inset-0 rounded-2xl" aria-hidden="true" />
          <article
            :data-card="layer.item.id"
            class="ssb-card relative flex h-full w-full min-h-32 flex-col rounded-2xl border border-default p-4 outline-none"
            tabindex="0"
            :aria-label="`${layer.item.app}: ${layer.item.title}`"
            aria-keyshortcuts="Delete"
            @pointerdown="onDown($event, layer)"
            @pointermove="onMove"
            @pointerup="onUp"
            @pointercancel="onUp"
          >
            <slot name="card" :item="layer.item">
              <div class="flex items-center gap-2 pr-8">
                <span class="grid size-6 place-items-center rounded-[7px] text-white" :style="{ background: layer.item.color ?? 'var(--ui-text-muted)' }">
                  <UIcon :name="layer.item.icon ?? 'i-lucide-bell'" class="size-3.5" />
                </span>
                <span class="text-[13px] text-muted">{{ layer.item.app }}</span>
                <span v-if="layer.item.time" class="ml-auto text-xs text-dimmed tabular-nums">{{ layer.item.time }}</span>
              </div>
              <h4 class="mt-3 text-[15px]/5 font-semibold text-highlighted">
                {{ layer.item.title }}
              </h4>
              <p v-if="layer.item.body" class="mt-1 text-sm/5 text-pretty text-muted">
                {{ layer.item.body }}
              </p>
            </slot>
            <button
              type="button"
              class="ssb-close absolute top-3 right-3 grid size-8 place-items-center rounded-full text-muted"
              :aria-label="`Clear ${layer.item.title}`"
              @click="dismiss($event.detail ? { x: $event.clientX, y: $event.clientY } : undefined)"
            >
              <UIcon name="i-lucide-x" class="size-4" />
            </button>
          </article>
        </div>
      </div>
    </SandDust>

    <div class="mt-5 flex h-8 items-center justify-between pr-1 pl-1.5">
      <span class="text-[13px] text-muted tabular-nums">{{ items.length ? `${items.length} waiting` : 'All cleared' }}</span>
      <UButton
        label="Bring back"
        icon="i-lucide-undo-2"
        size="sm"
        color="neutral"
        variant="ghost"
        class="transition-opacity"
        :class="!past.length && 'invisible opacity-0'"
        @click="undo"
      />
    </div>
    <p class="sr-only" role="status">
      {{ status }}
    </p>
  </section>
</template>

<style>
.ssb-empty,
.ssb-layer {
  grid-area: 1 / 1;
}

.ssb-layer {
  transform-origin: 50% 100%;
  transition: transform 0.55s cubic-bezier(0.2, 0.9, 0.25, 1.08), opacity 0.35s;
}

.ssb-held {
  transition: none;
}

.ssb-gone {
  transition: none;
}

.ssb-card {
  cursor: grab;
  touch-action: pan-y;
  user-select: none;
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) calc(35% + var(--ssb-far, 0) * 25%));
  transition: background-color 0.4s;
}

.ssb-held .ssb-card {
  cursor: grabbing;
}

.ssb-card:focus-visible {
  border-color: #c99a55;
  box-shadow: 0 0 0 1px #c99a55;
}

/* Apart from the card, so it fades instead of being cut off with it */
.ssb-shadow {
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 14px 32px -14px rgb(0 0 0 / 0.28);
  transition: opacity 0.5s;
}

.ssb-gone .ssb-shadow {
  opacity: 0;
}

.ssb-close {
  transition: color 0.15s, background-color 0.15s;
}

.ssb-close:hover {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-accented);
}

.ssb-close:focus-visible {
  outline: 2px solid #c99a55;
}

.ssb-fade-enter-active {
  transition: opacity 0.5s 0.8s;
}

.ssb-fade-leave-active {
  transition: opacity 0.4s 0.6s;
}

.ssb-fade-enter-from,
.ssb-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .ssb-layer,
  .ssb-shadow {
    transition: none;
  }

  .ssb-card {
    transition: opacity 0.3s, visibility 0.3s;
  }

  .ssb-gone .ssb-card {
    visibility: hidden;
    opacity: 0;
  }

  .ssb-fade-enter-active,
  .ssb-fade-leave-active {
    transition: opacity 0.3s;
  }
}
</style>
