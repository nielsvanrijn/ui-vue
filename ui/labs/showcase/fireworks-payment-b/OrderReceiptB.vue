<script lang="ts">
export interface ReceiptItem {
  name: string
  detail?: string
  price: number
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { watchOnScreen } from '../../../motion'
import Fireworks from '../../effects/fireworks/Fireworks.vue'
import type { FireworksEngine } from '../../effects/fireworks/Fireworks.vue'

const props = withDefaults(defineProps<{
  items: ReceiptItem[]
  /** Defaults to the sum of the items */
  total?: number
  currency?: string
  locale?: string
  title?: string
  description?: string
  /** Label and value pairs under the total, e.g. the order number */
  details?: { label: string, value: string }[]
  totalLabel?: string
  /** Text of the stamp */
  stamp?: string
  /** Print as soon as it is mounted; otherwise call `print()` */
  autoplay?: boolean
  /** Any CSS colours for the shells */
  palette?: string[]
  engine?: FireworksEngine | 'random'
  /** Room in px around the receipt for the fireworks */
  spread?: number
}>(), {
  total: undefined,
  currency: 'EUR',
  locale: 'en',
  title: 'Order confirmed',
  description: undefined,
  details: () => [],
  totalLabel: 'Total',
  stamp: 'Paid',
  autoplay: true,
  palette: () => ['var(--ui-success)', 'var(--ui-warning)', 'var(--color-rose-500, #f43f5e)', 'var(--ui-info)'],
  engine: 'random',
  spread: 190,
})

const emit = defineEmits<{
  /** The paper is out and stamped */
  printed: []
}>()

defineSlots<{
  /** Under the details, on the paper */
  default?: () => unknown
}>()

type Phase = 'waiting' | 'printing' | 'printed' | 'stamped'
const phase = ref<Phase>('waiting')
const announcement = ref('')

const money = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency }))
const sum = computed(() => props.total ?? props.items.reduce((s, item) => s + item.price, 0))

const fireworks = useTemplateRef<InstanceType<typeof Fireworks>>('fireworks')
const seal = useTemplateRef<HTMLElement>('seal')
const printer = useTemplateRef<HTMLElement>('printer')

let timers: ReturnType<typeof setTimeout>[] = []
const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Autoplay waits for the receipt to come into view */
let waiting: (() => void) | undefined
function arrive() {
  waiting?.()
  waiting = undefined
}

async function print() {
  arrive()
  timers.forEach(clearTimeout)
  timers = []
  phase.value = 'waiting'
  announcement.value = ''
  await nextTick()
  // The paper has to be back in the slot before it feeds again
  void seal.value?.offsetWidth
  phase.value = 'printing'
  if (calm()) press()
}

/** The stamp comes down, and its impact sets off the show */
function press() {
  if (phase.value !== 'printing') return
  phase.value = 'printed'
  after(calm() ? 0 : 180, () => {
    phase.value = 'stamped'
    announcement.value = `${props.title}. ${props.stamp}, ${money.value.format(sum.value)}`
    emit('printed')
    after(calm() ? 0 : 170, celebrate)
  })
}

function celebrate() {
  const r = seal.value?.getBoundingClientRect()
  if (r) fireworks.value?.trigger({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { preset: 'pop', intensity: 2 })
  after(220, () => fireworks.value?.trigger(undefined, { preset: 'celebrate', intensity: 1.5 }))
}

function onPaperEnd(e: AnimationEvent) {
  if (e.animationName === 'orb-feed') press()
}

onMounted(() => {
  if (props.autoplay && printer.value) waiting = watchOnScreen(printer.value, on => on && void print())
})
onBeforeUnmount(() => {
  arrive()
  timers.forEach(clearTimeout)
})

defineExpose({ print, celebrate })
</script>

<template>
  <Fireworks ref="fireworks" class="w-full max-w-84 align-top" color="var(--ui-success)" :palette="palette" :spread="spread" :engine="engine" target=".orb-slot">
    <div ref="printer" class="orb w-full" :data-phase="phase">
      <div class="orb-slot relative h-4 rounded-full" aria-hidden="true" />
      <div class="orb-window relative mx-3 -mt-2">
        <div class="orb-shadow" @animationend="onPaperEnd">
          <article class="orb-paper relative px-6 pt-8 pb-9 text-sm" :inert="phase === 'waiting'">
            <h3 class="text-xl font-semibold tracking-tight text-highlighted">{{ title }}</h3>
            <p v-if="description" class="mt-1 text-pretty text-muted">{{ description }}</p>

            <ul class="orb-rule mt-5 space-y-3 pt-5">
              <li v-for="item in items" :key="item.name" class="flex items-baseline justify-between gap-4">
                <span class="min-w-0">
                  <span class="text-default">{{ item.name }}</span>
                  <span v-if="item.detail" class="block text-xs text-muted">{{ item.detail }}</span>
                </span>
                <span class="shrink-0 tabular-nums text-default">{{ money.format(item.price) }}</span>
              </li>
            </ul>

            <div class="orb-rule relative mt-5 flex items-center justify-between pt-5">
              <span class="text-base font-semibold text-highlighted">{{ totalLabel }}</span>
              <button
                ref="seal"
                type="button"
                class="orb-stamp absolute left-1/2 rounded-lg px-3 py-1 text-xl/6 font-extrabold tracking-wide uppercase outline-offset-4 outline-success focus-visible:outline-2"
                :aria-label="`${stamp}. Celebrate again`"
                @click="celebrate"
              >
                {{ stamp }}
              </button>
              <span class="text-base font-semibold tabular-nums text-highlighted">{{ money.format(sum) }}</span>
            </div>

            <dl v-if="details.length" class="orb-rule mt-5 space-y-1.5 pt-5 text-xs">
              <div v-for="row in details" :key="row.label" class="flex justify-between gap-4">
                <dt class="text-muted">{{ row.label }}</dt>
                <dd class="text-right tabular-nums text-default">{{ row.value }}</dd>
              </div>
            </dl>
            <slot />
          </article>
        </div>
      </div>
    </div>
    <span class="sr-only" role="status">{{ announcement }}</span>
  </Fireworks>
</template>

<style>
.orb {
  --orb-paper: var(--ui-bg);
}

.dark .orb {
  --orb-paper: color-mix(in oklab, var(--ui-bg-elevated), var(--ui-bg-accented) 25%);
}

.orb-slot {
  background: linear-gradient(var(--ui-bg-accented), var(--ui-bg-elevated));
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
}

.orb-slot::after {
  content: '';
  position: absolute;
  inset: 6px 8px;
  border-radius: 9px;
  background: rgb(0 0 0 / 0.75);
}

/* Cuts the paper off at the slot only, so its shadow is free on the other sides */
.orb-window {
  clip-path: inset(0 -40px -60px);
}

.orb-shadow {
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.1)) drop-shadow(0 12px 20px rgb(0 0 0 / 0.1));
}

.orb-paper {
  background: linear-gradient(rgb(0 0 0 / 0.14), transparent 14px) var(--orb-paper);
  /* Torn along a serrated edge */
  mask:
    linear-gradient(#000 0 0) top / 100% calc(100% - 6.5px) no-repeat,
    conic-gradient(from -45deg at bottom, transparent, #000 1deg 89deg, transparent 90deg) bottom / 14px 7px repeat-x;
}

.orb-rule {
  border-top: 1.5px dashed var(--ui-border-accented);
}

.orb[data-phase='waiting'] .orb-shadow {
  translate: 0 -105%;
  visibility: hidden;
}

.orb[data-phase='printing'] .orb-shadow {
  animation: orb-feed 1.7s both;
}

.orb[data-phase='stamped'] .orb-shadow {
  animation: orb-thud 0.35s 0.15s;
}

.orb-stamp {
  color: var(--ui-success);
  border: 3px solid currentColor;
  translate: -50% 0;
  rotate: -9deg;
  visibility: hidden;
  cursor: pointer;
  background: color-mix(in oklab, var(--ui-success) 10%, transparent);
}

.orb[data-phase='stamped'] .orb-stamp {
  visibility: visible;
  animation: orb-stamp 0.42s cubic-bezier(0.5, 0, 0.6, 1);
}

.orb-stamp:active {
  scale: 0.94;
}

/* Fed a few lines at a time */
@keyframes orb-feed {
  0% { translate: 0 -100%; }
  14%, 19% { translate: 0 -80%; }
  36%, 41% { translate: 0 -55%; }
  58%, 63% { translate: 0 -30%; }
  76%, 81% { translate: 0 -12%; }
  100% { translate: 0 0; }
}

@keyframes orb-stamp {
  from { opacity: 0; scale: 2.6; rotate: -22deg; }
  40% { opacity: 1; scale: 0.92; rotate: -9deg; }
  70% { scale: 1.03; }
}

@keyframes orb-thud {
  30% { translate: 0 3px; rotate: 0.4deg; }
  65% { translate: 0 -1px; rotate: -0.15deg; }
}

@media (prefers-reduced-motion: reduce) {
  .orb .orb-shadow,
  .orb[data-phase='stamped'] .orb-stamp {
    animation: none;
  }
}
</style>
