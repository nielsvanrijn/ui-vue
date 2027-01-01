<script lang="ts">
export type { WalletCardData, WalletTransaction } from './WalletCard.vue'
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen, useTicker } from '../../../motion'
import { clamp, levels, MOVE, place, RATIO, rubber, Spring, TURN } from './stack'
import WalletCard from './WalletCard.vue'
import type { WalletCardData, WalletTransaction } from './WalletCard.vue'

const props = withDefaults(defineProps<{
  cards: WalletCardData[]
  /** Title above the stack */
  label?: string
  /** ISO code, e.g. `EUR` */
  currency?: string
  locale?: string
}>(), { label: 'Wallet', currency: 'USD', locale: 'en-US' })
const emit = defineEmits<{
  /** The card that lies open, or `null` when it goes back */
  selectedChange: [card: WalletCardData | null]
}>()
defineSlots<{
  /** Replaces the network's mark on a card */
  network?: (props: { card: WalletCardData }) => unknown
  /** Replaces the round picture of a transaction */
  transaction?: (props: { transaction: WalletTransaction, card: WalletCardData }) => unknown
}>()

/** Pointer travel in px before a press becomes a drag; an open card holds on a little longer */
const SLOP = 10
const SLOP_OPEN = 20
/** Speed in px per ms from which a short drag counts too */
const FLICK = 0.42
/** Part of the way down from which an open card goes back */
const LET_GO = 0.33
/** Most degrees that a card leans towards the pointer */
const LEAN = 5

const id = useId()
const front = ref(0)
const isOpen = ref(false)
/** Card whose activity is shown; it stays while the section fades out */
const listed = ref(0)
const forward = ref(true)
const awake = ref(false)
/** Whether the list fades over to the next, rather than being there at once */
const swaps = ref(false)

const last = computed(() => props.cards.length - 1)
const current = computed(() => props.cards[front.value])
const account = computed(() => props.cards[listed.value] ?? current.value)
const money = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency }))
const signed = (amount: number) => `${amount < 0 ? '−' : '+'}${money.value.format(Math.abs(amount))}`
const called = (card: WalletCardData) => `${card.issuer} ${card.product}`
const describe = (card: WalletCardData, i: number) =>
  `${called(card)} ending in ${card.lastFour}, ${i + 1} of ${props.cards.length}, ${card.balanceLabel.charAt(0).toLowerCase()}${card.balanceLabel.slice(1)} ${money.value.format(card.balance)}`
const status = computed(() => {
  if (!current.value) return ''
  return isOpen.value ? `${called(current.value)} open` : `${called(current.value)} in front, ${front.value + 1} of ${props.cards.length}`
})

const root = useTemplateRef<HTMLElement>('root')
const stage = useTemplateRef<HTMLElement>('stage')
const section = useTemplateRef<HTMLElement>('section')
const items = useTemplateRef<HTMLElement[]>('items')
const shadows = useTemplateRef<HTMLElement[]>('shadows')
const buttons = useTemplateRef<HTMLButtonElement[]>('buttons')

/* Not reactive: these are written to the elements directly, every frame */
let width = 296
let still = false
const at = new Spring(0)
const open = new Spring(0)
const fan = new Spring(0)
/** How each card leans, in degrees, where the lamp is and how bright */
const newLean = () => ({ x: new Spring(0), y: new Spring(0), lampX: new Spring(0), lampY: new Spring(0), glow: new Spring(0) })
const leans = new Map<number, ReturnType<typeof newLean>>()
const leanOf = (i: number) => leans.get(i) ?? leans.set(i, newLean()).get(i)!

const stack = () => ({ width, count: props.cards.length, front: at.value, open: open.value, fan: fan.value })
const pose = (i: number) => {
  const { y, scale } = place(i, stack())
  return `translateY(${y.toFixed(2)}px) scale(${scale.toFixed(4)})`
}
const shade = (i: number) => clamp(place(i, stack()).shadow, 0, 1).toFixed(3)
const reveal = () => ({ opacity: clamp((open.value - 0.4) / 0.6, 0, 1).toFixed(3), transform: `translateY(${(16 * (1 - clamp(open.value, 0, 1))).toFixed(2)}px)` })

function paint() {
  props.cards.forEach((_, i) => {
    const item = items.value?.[i]
    const shadow = shadows.value?.[i]
    const button = buttons.value?.[i]
    if (!item || !shadow || !button) return
    item.style.transform = pose(i)
    shadow.style.opacity = shade(i)
    const lean = leans.get(i)
    if (!lean) return
    button.style.transform = `perspective(900px) rotateX(${lean.x.value.toFixed(3)}deg) rotateY(${lean.y.value.toFixed(3)}deg)`
    button.style.setProperty('--arc-wst-lamp', `translate(${(lean.lampY.value * 5).toFixed(2)}%, ${(lean.lampX.value * -5).toFixed(2)}%)`)
    button.style.setProperty('--arc-wst-glow', (0.25 + 0.75 * lean.glow.value).toFixed(3))
  })
  if (section.value) Object.assign(section.value.style, reveal())
}

function go() {
  if (!still) {
    awake.value = true
    return
  }
  for (const s of [at, open, fan]) s.set(s.goal)
  paint()
}

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  let moving = false
  // While a finger holds a card, the finger moves it
  if (!drag?.held) moving = [at, open].map(s => s.step(MOVE, dt)).some(Boolean)
  moving = fan.step(MOVE, dt) || moving
  for (const lean of leans.values()) for (const s of Object.values(lean)) moving = s.step(TURN, dt) || moving
  paint()
  if (!moving) awake.value = false
}, { active: awake })

function bring(i: number) {
  forward.value = i >= front.value
  front.value = at.goal = i
}

function lift(i: number) {
  const was = isOpen.value
  if (was && i === front.value) return
  swaps.value = was && !still
  bring(i)
  listed.value = i
  isOpen.value = true
  open.goal = 1
  if (section.value) section.value.scrollTop = 0
  emit('selectedChange', props.cards[i]!)
  go()
}

function putBack(focus = true) {
  if (!isOpen.value) return
  const card = buttons.value?.[front.value]
  isOpen.value = false
  open.goal = 0
  bring(0)
  emit('selectedChange', null)
  go()
  if (focus) card?.focus({ preventScroll: true })
}

function show(i: number) {
  const to = clamp(i, 0, last.value)
  if (to === front.value) return
  if (isOpen.value) { lift(to) }
  else {
    bring(to)
    go()
  }
}

function press(i: number) {
  if (isOpen.value && i === front.value) putBack()
  else lift(i)
}

function onKeydown(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (e.key === 'Escape') {
    if (!isOpen.value) return
    e.stopPropagation()
    putBack()
    return
  }
  if (!(e.target as HTMLElement).closest('[data-card]')) return
  const to = { ArrowDown: front.value + 1, ArrowRight: front.value + 1, ArrowUp: front.value - 1, ArrowLeft: front.value - 1, Home: 0, End: last.value }[e.key]
  if (to === undefined) return
  e.preventDefault()
  show(to)
  buttons.value?.[front.value]?.focus({ preventScroll: true })
}

interface Drag { id: number, from: number, y: number, held: boolean, at: number, open: number, moved: number, seen: { y: number, t: number }[] }
let drag: Drag | undefined
/** The click that ends a drag opens nothing */
let dragged = false

function onPointerdown(e: PointerEvent) {
  dragged = false
  if (drag || e.button || !(e.target as HTMLElement).closest('[data-card]')) return
  drag = { id: e.pointerId, from: e.clientY, y: e.clientY, held: false, at: 0, open: 0, moved: 0, seen: [] }
}

/** Distance in px over which a drag takes the front card to the pocket */
function travel() {
  const { front: top, pocket } = levels({ ...stack(), fan: fan.goal })
  return pocket - top
}

function onPointermove(e: PointerEvent) {
  if (!drag) return leanTo(e)
  if (e.pointerId !== drag.id) return
  drag.y = e.clientY
  const slop = isOpen.value ? SLOP_OPEN : SLOP
  const way = drag.y - drag.from
  if (!drag.held) {
    if (Math.abs(way) < slop) return
    Object.assign(drag, { held: true, at: at.value, open: open.value, from: drag.from + Math.sign(way) * slop })
    dragged = true
    stage.value?.setPointerCapture(e.pointerId)
    unlean()
  }
  drag.seen = [...drag.seen.filter(p => e.timeStamp - p.t < 80), { y: drag.y, t: e.timeStamp }]
  const moved = drag.y - drag.from
  drag.moved = moved
  if (still) return
  if (isOpen.value) {
    const to = drag.open - moved / (0.8 * (width * RATIO + 208))
    open.value = to > 1 ? 1 + rubber((to - 1) / 2) : Math.max(to, 0)
    open.speed = 0
  }
  else {
    const to = drag.at + moved / travel()
    at.value = to < 0 ? -rubber(-to) : to > last.value ? last.value + rubber(to - last.value) : to
    at.speed = 0
  }
  awake.value = true
}

function onPointerup(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const { held, moved, seen, at: start } = drag
  drag = undefined
  if (!held) return
  const [first] = seen
  const speed = first && e.type === 'pointerup' ? (e.clientY - first.y) / Math.max(e.timeStamp - first.t, 16) : 0
  if (isOpen.value) {
    const way = moved / (0.8 * (width * RATIO + 208))
    if (way > LET_GO || (way > 0 && speed > FLICK)) putBack()
    else go()
    return
  }
  const way = start - front.value + moved / travel()
  at.speed = still ? 0 : speed * 1000 / travel()
  const step = speed > FLICK || (way >= 0.5 && speed > -FLICK) ? 1 : speed < -FLICK || way <= -0.5 ? -1 : 0
  bring(clamp(front.value + step, 0, last.value))
  go()
}

let leaning = -1
function leanTo(e: PointerEvent) {
  if (still || e.pointerType !== 'mouse') return
  const button = (e.target as HTMLElement).closest<HTMLElement>('[data-card]')
  const i = button ? Number(button.dataset.card) : -1
  const inPocket = isOpen.value ? i !== front.value : i < front.value
  if (i !== leaning) unlean()
  if (!button || inPocket) return
  leaning = i
  const box = items.value![i]!.getBoundingClientRect()
  const x = clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1)
  const y = clamp(((e.clientY - box.top) / box.height) * 2 - 1, -1, 1)
  const lean = leanOf(i)
  lean.x.goal = lean.lampX.goal = -y * LEAN
  lean.y.goal = lean.lampY.goal = x * LEAN
  lean.glow.goal = 1
  awake.value = true
}

function unlean() {
  const lean = leans.get(leaning)
  leaning = -1
  if (!lean) return
  for (const s of Object.values(lean)) s.goal = 0
  awake.value = true
}

function onEnter(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  fan.goal = 1
  go()
}
function onLeave(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  fan.goal = 0
  unlean()
  go()
}

/** Tilting a phone moves the lamp of the front card, from how it was held at first */
let held: { beta: number, gamma: number } | undefined
function onTurn({ beta, gamma }: DeviceOrientationEvent) {
  if (beta === null || gamma === null || still) return
  held ??= { beta, gamma }
  const lean = leanOf(front.value)
  const x = clamp((held.beta - beta) / 5, -LEAN, LEAN)
  const y = clamp((gamma - held.gamma) / 5, -LEAN, LEAN)
  if (Math.abs(x - lean.lampX.goal) + Math.abs(y - lean.lampY.goal) < 0.15) return
  lean.lampX.goal = x
  lean.lampY.goal = y
  lean.glow.goal = Math.min(1, Math.hypot(x, y) / LEAN)
  awake.value = true
}

const near = useOnScreen(root)
let sizes: ResizeObserver | undefined
let calm: MediaQueryList | undefined
const onCalm = () => {
  still = calm!.matches
  if (!still) return
  leans.forEach(lean => Object.values(lean).forEach(s => s.set(0)))
  go()
}
onMounted(() => {
  calm = matchMedia('(prefers-reduced-motion: reduce)')
  calm.addEventListener('change', onCalm)
  onCalm()
  sizes = new ResizeObserver(() => {
    width = root.value!.clientWidth
    paint()
  })
  sizes.observe(root.value!)
  if (matchMedia('(hover: none)').matches) {
    watch(near, (on) => {
      held = undefined
      window[on ? 'addEventListener' : 'removeEventListener']('deviceorientation', onTurn as EventListener)
    }, { immediate: true })
  }
})
onBeforeUnmount(() => {
  calm?.removeEventListener('change', onCalm)
  sizes?.disconnect()
  window.removeEventListener('deviceorientation', onTurn as EventListener)
})

watch(() => props.cards.length, async () => {
  if (front.value > last.value) {
    bring(Math.max(last.value, 0))
    listed.value = front.value
    if (isOpen.value) emit('selectedChange', current.value ?? null)
  }
  await nextTick()
  go()
  paint()
})
</script>

<template>
  <div ref="root" class="@container grid w-full max-w-74 grid-cols-[minmax(0,1fr)] gap-2.5 text-sm/[1.45] tracking-[-0.005em]">
    <div class="flex h-8 items-center justify-between gap-3">
      <h3 :id="`${id}-title`" class="min-w-0 truncate text-sm/[1.1] font-medium tracking-[-0.03em] text-highlighted">
        {{ label }}
      </h3>
      <div class="grid shrink-0 items-center justify-items-end">
        <Transition name="arc-wst-swap">
          <button
            v-if="isOpen"
            type="button"
            class="col-start-1 row-start-1 inline-flex h-8 cursor-pointer items-center gap-2 rounded-[13px] border border-transparent px-3 text-[13px] font-medium text-toned hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:outline-(--arc-accent-strong)/72"
            @click="putBack()"
          >
            <UIcon name="i-lucide-chevron-left" aria-hidden="true" class="size-4 [--icon-stroke:1.6]" />
            All cards
          </button>
          <p v-else class="col-start-1 row-start-1 flex text-[13px] text-muted tabular-nums" aria-hidden="true">
            <span class="grid overflow-clip [overflow-clip-margin:2px]">
              <Transition :name="forward ? 'arc-wst-up' : 'arc-wst-down'">
                <span :key="front" class="col-start-1 row-start-1">{{ cards.length ? front + 1 : 0 }}</span>
              </Transition>
            </span>
            <span class="whitespace-pre"> of {{ cards.length }}</span>
          </p>
        </Transition>
      </div>
    </div>

    <div
      ref="stage"
      role="group"
      :aria-labelledby="`${id}-title`"
      :aria-describedby="`${id}-hint`"
      class="relative -mx-3 -mt-3 h-[calc(63.06cqw+208px+12px)] touch-pan-x overflow-y-clip select-none"
      @keydown="onKeydown"
      @pointerenter="onEnter"
      @pointerleave="onLeave"
      @pointerdown="onPointerdown"
      @pointermove="onPointermove"
      @pointerup="onPointerup"
      @pointercancel="onPointerup"
      @dragstart.prevent
    >
      <div
        v-for="(card, i) in cards"
        :key="card.id"
        ref="items"
        class="absolute inset-x-3 top-3 aspect-[85.6/53.98] origin-top will-change-transform"
        :style="{ zIndex: cards.length + 1 - i, transform: pose(i) }"
      >
        <span ref="shadows" aria-hidden="true" class="arc-wst-shadow" :style="{ opacity: shade(i) }" />
        <button
          ref="buttons"
          type="button"
          :data-card="i"
          :aria-label="describe(card, i)"
          :aria-expanded="isOpen && i === front"
          :tabindex="i === front ? 0 : -1"
          class="arc-wst-card outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--arc-accent-strong)/72"
          :class="{ 'arc-wst-glass': card.variant === 'glass', 'touch-none': isOpen }"
          @click="dragged || press(i)"
        >
          <WalletCard :card="card">
            <template v-if="$slots.network" #network>
              <slot name="network" :card="card" />
            </template>
          </WalletCard>
        </button>
      </div>

      <section
        ref="section"
        :aria-label="account ? `${called(account)} activity` : undefined"
        :inert="!isOpen"
        class="absolute inset-x-3 top-[calc(12px+55.49cqw+14px)] bottom-9 touch-pan-y overflow-y-auto overscroll-contain"
        :style="reveal()"
      >
        <Transition name="arc-wst-list" mode="out-in" :css="swaps">
          <div v-if="account" :key="account.id" class="grid gap-1">
            <div class="flex items-baseline justify-between gap-3 border-b border-(--ui-border)/60 px-0.5 pb-2.5">
              <span class="text-[13px] text-toned">{{ account.balanceLabel }}</span>
              <span class="text-lg/[1.1] tracking-[-0.03em] text-highlighted tabular-nums">{{ money.format(account.balance) }}</span>
            </div>
            <ul :aria-label="`Recent activity on ${called(account)}`" class="arc-wst-rows">
              <li v-for="entry in account.transactions" :key="entry.id" class="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-2.5 px-0.5 py-1">
                <slot name="transaction" :transaction="entry" :card="account">
                  <img v-if="entry.avatar" :src="entry.avatar" alt="" draggable="false" class="size-8 rounded-full object-cover">
                  <span v-else aria-hidden="true" class="grid size-8 place-items-center rounded-full bg-muted text-toned">
                    <UIcon :name="entry.icon ?? 'i-lucide-receipt'" class="size-4 [--icon-stroke:1.6]" />
                  </span>
                </slot>
                <span class="grid min-w-0">
                  <span class="truncate text-[13px]/[1.3] text-highlighted">{{ entry.merchant }}</span>
                  <span class="truncate text-xs/[1.3] text-muted">{{ entry.detail }}</span>
                </span>
                <span class="text-[13px] tabular-nums" :class="entry.amount > 0 ? 'text-(--arc-success)' : 'text-highlighted'">{{ signed(entry.amount) }}</span>
              </li>
            </ul>
          </div>
        </Transition>
      </section>
    </div>

    <p :id="`${id}-hint`" class="sr-only">
      Arrow keys switch cards. Enter opens a card and Escape puts it back.
    </p>
    <p class="sr-only" aria-live="polite">
      {{ status }}
    </p>
  </div>
</template>

<style>
.arc-wst-card {
  container-type: inline-size;
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  cursor: pointer;
  border-radius: 3.715cqw;
  box-shadow: 0 1px 1px oklch(0 0 0 / 0.16), 0 3px 8px -3px oklch(0 0 0 / 0.16);
  transition: scale 140ms var(--arc-ease-standard);
}
.arc-wst-card:active { scale: 0.985; }
.arc-wst-glass { backdrop-filter: blur(24px) saturate(1.4); }
.arc-wst-card .arc-wst-light {
  opacity: var(--arc-wst-glow, 0.25);
  transform: var(--arc-wst-lamp, none);
}
.arc-wst-shadow {
  position: absolute;
  inset: 8% 5% 0;
  border-radius: 12%;
  box-shadow: 0 18px 34px -8px oklch(0.22 0.02 260 / 0.26), 0 30px 60px -20px oklch(0.22 0.02 260 / 0.26);
  pointer-events: none;
}
.dark .arc-wst-card { box-shadow: 0 1px 1px oklch(0 0 0 / 0.45), 0 3px 8px -3px oklch(0 0 0 / 0.45); }
.dark .arc-wst-shadow { box-shadow: 0 18px 34px -8px oklch(0 0 0 / 0.7), 0 30px 60px -20px oklch(0 0 0 / 0.7); }

.arc-wst-swap-enter-active { transition: opacity 130ms ease-out 50ms; }
.arc-wst-swap-leave-active { transition: opacity 50ms ease-out; }
.arc-wst-swap-enter-from,
.arc-wst-swap-leave-to { opacity: 0; }

.arc-wst-up-enter-active,
.arc-wst-up-leave-active,
.arc-wst-down-enter-active,
.arc-wst-down-leave-active { transition: transform 240ms var(--arc-ease-spring), opacity 160ms ease-out; }
.arc-wst-up-enter-from,
.arc-wst-down-leave-to { opacity: 0; transform: translateY(70%); }
.arc-wst-up-leave-to,
.arc-wst-down-enter-from { opacity: 0; transform: translateY(-70%); }

.arc-wst-list-leave-active { transition: opacity 110ms ease-in; }
.arc-wst-list-enter-active { transition: opacity 250ms ease-in-out; }
.arc-wst-list-enter-active > .arc-wst-rows { transition: transform 200ms var(--arc-ease-spring); }
.arc-wst-list-enter-from,
.arc-wst-list-leave-to { opacity: 0; }
.arc-wst-list-enter-from > .arc-wst-rows { transform: translateY(4px); }

@media (prefers-reduced-motion: reduce) {
  .arc-wst-card,
  [class*='arc-wst-swap-'],
  [class*='arc-wst-up-'],
  [class*='arc-wst-down-'],
  [class*='arc-wst-list-'] { transition: none; }
}
</style>
