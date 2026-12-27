<script lang="ts">
interface Month { key: string, short: string, long: string, year: number }

/** `count` months from a "YYYY-MM" key */
function monthsFrom(from: string, count: number, locale: string): Month[] {
  const [year = 2000, month = 1] = from.split('-').map(Number)
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 1 + i, 1))
    const name = (style: 'short' | 'long') => new Intl.DateTimeFormat(locale, { month: style, timeZone: 'UTC' }).format(date)
    return { key: date.toISOString().slice(0, 7), short: name('short'), long: name('long'), year: date.getUTCFullYear() }
  })
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Frost from '../../effects/frost/Frost.vue'
import type { FrostOrigin } from '../../effects/frost/useFrost'

const props = withDefaults(defineProps<{
  /** First month shown, as "YYYY-MM" */
  from: string
  /** Number of months shown */
  count?: number
  /** Price per month */
  price: number
  currency?: string
  locale?: string
  /** Most months that can be paused */
  max?: number
  /** Months that can't be changed any more, as "YYYY-MM" */
  locked?: string[]
  lockedLabel?: string
  pausedLabel?: string
  /** Any CSS colour for the ice */
  ice?: string
}>(), {
  count: 6,
  currency: 'EUR',
  locale: 'en',
  max: 3,
  locked: () => [],
  lockedLabel: 'Paid',
  pausedLabel: 'Paused',
  ice: '#7dd3fc',
})

/** The paused months, as "YYYY-MM" */
const paused = defineModel<string[]>({ default: () => [] })

const emit = defineEmits<{
  /** One more was asked for than `max` allows */
  limit: []
}>()

const months = computed(() => monthsFrom(props.from, props.count, props.locale))
const money = (n: number) => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n)
const total = computed(() => (props.count - paused.value.length) * props.price)
const saved = computed(() => paused.value.length * props.price)

const blocks = new Map<string, InstanceType<typeof Frost>>()
function setBlock(key: string, el: unknown) {
  if (el) blocks.set(key, el as InstanceType<typeof Frost>)
  else blocks.delete(key)
}

const full = ref(false)

/** Reduced motion already gets a still picture, and off-screen ice may retreat */
function renewable(el?: HTMLElement | null) {
  const r = el?.getBoundingClientRect()
  return !!r && r.bottom > 0 && r.top < innerHeight && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches
}

// A freeze retreats by itself after a few seconds; renewing it keeps the blocks closed
let hold: ReturnType<typeof setInterval> | undefined
function renew() {
  for (const key of paused.value) {
    const block = blocks.get(key)
    if (renewable(block?.$el)) block?.trigger(undefined, { preset: 'freeze' })
  }
}

function set(key: string, on: boolean, origin?: FrostOrigin) {
  if (props.locked.includes(key) || paused.value.includes(key) === on) return
  if (on && paused.value.length >= props.max) {
    full.value = true
    emit('limit')
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      blocks.get(key)?.$el.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '3px' }, { translate: '-2px' }, { translate: '0' }], 260)
    }
    return
  }
  full.value = false
  paused.value = on ? [...paused.value, key].sort() : paused.value.filter(k => k !== key)
  blocks.get(key)?.trigger(origin, { preset: on ? 'freeze' : 'thaw' })
}

// A mouse can paint across the tiles; touch only taps, so the page still scrolls
let painting: boolean | undefined
let handled = false
function onDown(e: PointerEvent, key: string) {
  handled = false
  if (e.pointerType !== 'mouse' || e.button) return
  handled = true
  painting = !paused.value.includes(key)
  set(key, painting, { x: e.clientX, y: e.clientY })
}
function onEnter(e: PointerEvent, key: string) {
  if (painting !== undefined) set(key, painting, { x: e.clientX, y: e.clientY })
}
function onClick(e: MouseEvent, key: string) {
  // Keyboard clicks have no detail; a mouse press was already handled on the way down
  if (e.detail && handled) return
  set(key, !paused.value.includes(key), e.detail ? { x: e.clientX, y: e.clientY } : undefined)
}
function onUp() {
  painting = undefined
}

onMounted(() => {
  renew()
  hold = setInterval(renew, 4000)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
})
onBeforeUnmount(() => {
  clearInterval(hold)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)
})
</script>

<template>
  <div class="w-full">
    <div class="grid grid-cols-3 gap-x-3 gap-y-7 sm:gap-x-4" role="group" aria-label="Months to pause">
      <Frost
        v-for="m in months"
        :key="m.key"
        :ref="el => setBlock(m.key, el)"
        :chill="paused.includes(m.key) ? 1 : 0"
        :color="ice"
        :intensity="0.8"
        :spread="64"
        class="flex! w-full"
      >
        <button
          type="button"
          class="fpm flex h-24 w-full flex-col justify-between rounded-2xl p-3.5 text-left outline-offset-3 outline-primary select-none focus-visible:outline-2"
          :class="{ 'fpm-paused': paused.includes(m.key) }"
          :aria-pressed="paused.includes(m.key)"
          :aria-label="`${m.long} ${m.year}, ${locked.includes(m.key) ? lockedLabel : paused.includes(m.key) ? pausedLabel : money(price)}`"
          :disabled="locked.includes(m.key)"
          @pointerdown="onDown($event, m.key)"
          @pointerenter="onEnter($event, m.key)"
          @click="onClick($event, m.key)"
        >
          <span class="flex w-full items-center justify-between">
            <span class="text-[15px]/5 font-medium text-highlighted">{{ m.short }}</span>
            <UIcon v-if="locked.includes(m.key)" name="i-lucide-check" class="size-4 text-muted" />
          </span>
          <span class="fpm-price text-sm/5 tabular-nums text-muted">
            {{ locked.includes(m.key) ? lockedLabel : paused.includes(m.key) ? pausedLabel : money(price) }}
          </span>
        </button>
      </Frost>
    </div>

    <div class="mt-10 flex items-end justify-between gap-4 border-t border-default pt-5">
      <div>
        <p class="text-xs/4.5 text-muted">Next {{ count }} months</p>
        <p class="text-2xl/8 font-semibold tracking-tight tabular-nums text-highlighted">{{ money(total) }}</p>
      </div>
      <p class="pb-1 text-right text-sm/5" :class="full ? 'font-medium text-highlighted' : saved ? 'text-info' : 'text-muted'" role="status">
        <template v-if="full">{{ max }} months is the most</template>
        <template v-else-if="saved">{{ money(saved) }} on ice</template>
        <template v-else>Nothing paused</template>
      </p>
    </div>
  </div>
</template>

<style>
.fpm {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.05);
  transition: background-color 0.3s, box-shadow 0.3s;
}

.dark .fpm {
  background: var(--ui-bg-elevated);
}

.fpm:not(:disabled) {
  cursor: pointer;
}

.fpm:not(:disabled):hover {
  box-shadow: 0 0 0 1px var(--ui-border-accented), 0 6px 16px -10px rgb(0 0 0 / 0.3);
}

.fpm:disabled {
  background: transparent;
  box-shadow: 0 0 0 1px var(--ui-border);
}

.fpm-paused .fpm-price {
  color: var(--ui-text-highlighted);
}

@media (prefers-reduced-motion: reduce) {
  .fpm {
    transition: none;
  }
}
</style>
