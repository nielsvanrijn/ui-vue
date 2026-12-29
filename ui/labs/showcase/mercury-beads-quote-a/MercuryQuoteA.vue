<script lang="ts">
import type { LiquidName } from '../../effects/mercury-beads/liquids'

export interface ExchangeQuote {
  /** What one unit of `from` is worth in `to` */
  rate: number
  /** Passed back on `accept`, for the server's own reference */
  id?: string
}

export interface ExchangeDeal extends ExchangeQuote {
  amount: number
  receives: number
}

type QuoteStatus = 'loading' | 'open' | 'renewing' | 'accepting' | 'settled' | 'expired' | 'failed'

/** Ms after a new price in which a press is ignored: it was meant for the price before */
const GRACE = 500
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import MercuryBeads from '../../effects/mercury-beads/MercuryBeads.vue'

const props = withDefaults(defineProps<{
  /** Currency codes */
  from?: string
  to?: string
  /** Fetches a price; rejecting shows that there is none */
  quote: () => Promise<ExchangeQuote>
  /** Takes the price that is shown; rejecting asks for a new one */
  accept?: (deal: ExchangeDeal) => Promise<unknown>
  /** Seconds a price holds */
  hold?: number
  /** Times the price renews itself while nobody touches the component; then it waits */
  renewals?: number
  /** Money there is to exchange, in `from` */
  balance?: number
  locale?: string
  title?: string
  label?: string
  settledText?: string
  /** Under the button, e.g. what it costs */
  note?: string
  /** Takes the place of the note when `accept` rejects */
  errorText?: string
  liquid?: LiquidName
  /** The metal once the price is settled */
  settledLiquid?: LiquidName
}>(), {
  from: 'EUR',
  to: 'USD',
  accept: undefined,
  hold: 30,
  renewals: 5,
  balance: undefined,
  locale: 'en',
  title: 'Exchange',
  label: 'Exchange now',
  settledText: 'Exchanged',
  note: undefined,
  errorText: 'The price moved before it was locked.',
  liquid: 'mercury',
  settledLiquid: 'gold',
})

/** Amount to exchange, in `from` */
const amount = defineModel<number>({ default: 1000 })

const emit = defineEmits<{
  quoted: [quote: ExchangeQuote]
  /** The price has run out */
  expired: [quote: ExchangeQuote]
  settled: [deal: ExchangeDeal]
  error: [reason: unknown]
}>()

const id = useId()
const metal = useTemplateRef<InstanceType<typeof MercuryBeads>>('metal')

const status = ref<QuoteStatus>('loading')
const offer = ref<ExchangeQuote>()
const before = ref<number>()
/** Counts the prices, so each one enters anew */
const turn = ref(0)
const left = ref(0)
const refused = ref(false)
const said = ref('')
const settledAt = ref('')

const money = (value: number, currency: string) => new Intl.NumberFormat(props.locale, { style: 'currency', currency }).format(value)
const sign = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.from, maximumFractionDigits: 0 }).formatToParts(0).find(p => p.type === 'currency')?.value)
const cents = (value: number) => Math.round(value * 100) / 100

const receives = computed(() => cents(amount.value * (offer.value?.rate ?? 0)))
const total = computed(() => money(receives.value, props.to))
const rate = computed(() => offer.value && `1 ${props.from} = ${new Intl.NumberFormat(props.locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(offer.value.rate)} ${props.to}`)
const change = computed(() => offer.value && before.value ? receives.value - cents(amount.value * before.value) : 0)
const short = computed(() => props.balance !== undefined && amount.value > props.balance)

const priced = computed(() => !!offer.value && ['open', 'accepting', 'settled'].includes(status.value))
const dull = computed(() => status.value === 'expired' || status.value === 'failed')
const waiting = computed(() => ['loading', 'renewing', 'accepting'].includes(status.value))
const blocked = computed(() => waiting.value || (status.value === 'open' && (short.value || !(receives.value > 0))))
const action = computed(() => {
  if (status.value === 'accepting') return 'Exchanging'
  if (status.value === 'settled') return 'New exchange'
  if (status.value === 'expired') return 'Get a new price'
  if (status.value === 'failed') return 'Try again'
  return props.label
})

const text = ref('')
const written = (value: number) => new Intl.NumberFormat(props.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
watch([amount, () => props.locale], () => {
  if (read(text.value) !== amount.value) text.value = written(amount.value)
}, { immediate: true })

/** Takes a point or a comma before the last one or two digits as the decimal sign, whatever the locale */
function read(value: string) {
  const [, whole = '', cents = ''] = value.replace(/[^\d.,]/g, '').match(/^(.*?)(?:[.,](\d{0,2}))?$/) ?? []
  return Number(`${whole.replace(/\D/g, '') || 0}.${cents || 0}`)
}

function onInput(e: Event) {
  text.value = (e.target as HTMLInputElement).value
  amount.value = read(text.value)
}

let timer: ReturnType<typeof setTimeout> | undefined
let until = 0
let shownAt = 0
let untouched = 0
let run = 0

function stop() {
  clearTimeout(timer)
  timer = undefined
}

const root = useTemplateRef<HTMLElement>('root')
const ring = useTemplateRef<SVGElement>('ring')
// The ring is so small that twenty steps a second look smooth
const onScreen = useTicker(root, () => {
  ring.value?.style.setProperty('stroke-dashoffset', `${100 - (until - performance.now()) / props.hold / 10}`)
}, { fps: 20, active: () => status.value === 'open' })

function count() {
  const rest = until - performance.now()
  left.value = Math.max(0, Math.ceil(rest / 1000))
  if (left.value) {
    timer = setTimeout(count, rest - (left.value - 1) * 1000)
    return
  }
  refused.value = false
  if (offer.value) emit('expired', offer.value)
  // Nobody is looking, so the price waits until someone is
  if (!onScreen.value || untouched >= props.renewals) status.value = 'expired'
  else {
    untouched++
    renew()
  }
}

async function renew() {
  const mine = ++run
  const previous = status.value === 'settled' ? undefined : offer.value?.rate
  stop()
  // The old price is gone at once; the new one comes up while the metal is still running back
  if (offer.value) metal.value?.trigger()
  status.value = offer.value ? 'renewing' : 'loading'
  try {
    const next = await props.quote()
    if (mine !== run) return
    before.value = previous
    offer.value = next
  }
  catch (reason) {
    if (mine !== run) return
    refused.value = false
    status.value = 'failed'
    emit('error', reason)
    return
  }
  turn.value++
  status.value = 'open'
  shownAt = performance.now()
  until = shownAt + props.hold * 1000
  said.value = `${turn.value > 1 ? 'New price. ' : ''}You get ${total.value}, held for ${props.hold} seconds`
  emit('quoted', offer.value)
  count()
}

async function take() {
  const deal: ExchangeDeal = { ...offer.value!, amount: amount.value, receives: receives.value }
  const mine = ++run
  stop()
  status.value = 'accepting'
  try {
    await props.accept?.(deal)
  }
  catch (reason) {
    if (mine !== run) return
    refused.value = true
    emit('error', reason)
    return renew()
  }
  if (mine !== run) return
  status.value = 'settled'
  settledAt.value = new Intl.DateTimeFormat(props.locale, { hour: 'numeric', minute: '2-digit' }).format(new Date())
  said.value = `${props.settledText}. You get ${total.value}`
  emit('settled', deal)
}

function press() {
  if (blocked.value || (status.value === 'open' && performance.now() - shownAt < GRACE)) return
  refused.value = false
  if (status.value === 'open') take()
  else renew()
}

const touched = () => untouched = 0

watch(onScreen, (on) => {
  if (on && status.value === 'expired' && untouched < props.renewals) renew()
})

onMounted(renew)
onBeforeUnmount(() => {
  run++
  stop()
})

defineExpose({ renew })
</script>

<template>
  <section
    ref="root"
    class="mqa w-full rounded-3xl border border-default p-5 min-[480px]:p-7"
    :aria-labelledby="`${id}-title`"
    @pointerdown="touched"
    @pointermove="touched"
    @keydown="touched"
  >
    <h3 :id="`${id}-title`" class="text-lg/6 font-semibold tracking-tight text-highlighted">{{ title }}</h3>

    <div class="mt-6 flex items-baseline justify-between gap-4 text-sm/5">
      <label :for="`${id}-amount`" class="text-muted">You send</label>
      <span v-if="balance !== undefined" :id="`${id}-balance`" class="tabular-nums" :class="short ? 'text-error' : 'text-muted'">
        {{ short ? 'You have' : 'Balance' }} {{ money(balance, from) }}
      </span>
    </div>
    <div class="mqa-field mt-2 flex h-14 items-center gap-1 rounded-2xl px-4 text-xl font-medium text-highlighted" :class="{ 'mqa-short': short }">
      <span aria-hidden="true">{{ sign }}</span>
      <input
        :id="`${id}-amount`"
        :value="text"
        inputmode="decimal"
        autocomplete="off"
        class="h-full min-w-0 flex-1 bg-transparent tabular-nums outline-none"
        :readonly="status === 'accepting' || status === 'settled'"
        :aria-invalid="short || undefined"
        :aria-describedby="balance === undefined ? undefined : `${id}-balance`"
        @input="onInput"
        @blur="text = written(amount)"
      >
      <span class="text-sm font-medium text-muted">{{ from }}</span>
    </div>

    <p class="mt-6 text-sm/5 text-muted">{{ status === 'settled' ? 'You got' : 'You get' }}</p>
    <MercuryBeads
      ref="metal"
      :liquid="status === 'settled' ? settledLiquid : liquid"
      :disabled="dull"
      :press="false"
      :count="11"
      :spread="64"
      class="mt-2 flex! w-full"
    >
      <div class="relative h-33 w-full rounded-3xl">
        <Transition name="mqa-price">
          <div v-if="priced" :key="turn" class="absolute inset-0 flex flex-col justify-center px-6">
            <span class="font-semibold tracking-tight whitespace-nowrap tabular-nums" :class="total.length > 12 ? 'text-[28px]/10' : 'text-[42px]/12'">{{ total }}</span>
            <span class="mt-1 text-sm/5 font-medium tabular-nums">{{ rate }}</span>
          </div>
          <div v-else-if="status === 'failed'" key="failed" class="absolute inset-0 flex items-center px-6 text-base font-medium">No price right now</div>
          <div v-else-if="status === 'expired'" key="expired" class="absolute inset-0 flex items-center px-6 text-base font-medium">This price has run out</div>
          <div v-else key="wait" class="mqa-late absolute inset-0 flex items-center px-6 text-base font-medium">Getting a price</div>
        </Transition>
      </div>
    </MercuryBeads>

    <div class="mt-4 flex h-5 items-center justify-between gap-4 text-sm/5">
      <p v-if="status === 'settled'" class="flex items-center gap-2 text-default">
        <UIcon name="i-lucide-check" class="size-4" />{{ settledText }} at {{ settledAt }}
      </p>
      <p v-else-if="status === 'open'" class="flex items-center gap-2 text-muted tabular-nums">
        <svg viewBox="0 0 16 16" class="size-4 -rotate-90" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="none" stroke-width="2" class="stroke-(--ui-border-accented)" />
          <circle ref="ring" :key="turn" cx="8" cy="8" r="6.5" fill="none" stroke-width="2" stroke-linecap="round" pathLength="100" class="mqa-ring stroke-(--ui-text-highlighted)" />
        </svg>
        Holds for {{ left }} s
      </p>
      <p v-else-if="status === 'accepting'" class="text-muted">Price locked</p>
      <Transition name="mqa-price">
        <p v-if="status === 'open' && Math.abs(change) >= 0.005" :key="turn" class="ml-auto flex items-center gap-1 text-default tabular-nums">
          <UIcon :name="change > 0 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" class="size-3.5" />
          {{ money(Math.abs(change), to) }} {{ change > 0 ? 'more' : 'less' }}
        </p>
      </Transition>
    </div>

    <button
      type="button"
      class="mqa-go mt-6 flex h-13 w-full items-center justify-center rounded-full text-base font-semibold outline-offset-3 outline-(--ui-bg-inverted) select-none focus-visible:outline-2"
      :class="status === 'settled' ? 'text-highlighted ring ring-accented ring-inset hover:bg-elevated/60' : 'bg-inverted text-inverted'"
      :aria-disabled="blocked || undefined"
      :aria-busy="status === 'accepting'"
      @click="press"
    >
      {{ action }}
    </button>
    <div class="mt-4 min-h-5 text-center text-sm/5">
      <p v-if="refused" class="text-error" role="alert">{{ errorText }}</p>
      <p v-else-if="note" class="text-muted">{{ note }}</p>
    </div>
    <p class="sr-only" role="status">{{ dull ? (status === 'failed' ? 'No price right now' : 'This price has run out') : said }}</p>
  </section>
</template>

<style>
.mqa {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 24px 48px -30px rgb(0 0 0 / 0.22);
}

.mqa-field {
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  transition: box-shadow 0.15s;
}

.mqa-field:focus-within {
  box-shadow: inset 0 0 0 2px var(--ui-text-highlighted);
}

.mqa-field.mqa-short {
  box-shadow: inset 0 0 0 1.5px var(--ui-error);
}

.mqa-go {
  cursor: pointer;
  transition: opacity 0.2s, scale 0.2s, background-color 0.2s;
}

.mqa-go:not([aria-disabled]):active {
  scale: 0.985;
}

.mqa-go[aria-disabled] {
  cursor: default;
  opacity: 0.45;
}

.mqa-ring {
  stroke-dasharray: 100 200;
}

.mqa-price-enter-active {
  transition: opacity 0.35s, filter 0.35s;
}

.mqa-price-leave-active {
  transition: opacity 0.12s;
}

.mqa-price-enter-from {
  opacity: 0;
  filter: blur(4px);
}

.mqa-price-leave-to {
  opacity: 0;
}

/* Only a slow answer gets words of its own */
.mqa-late.mqa-price-enter-active {
  transition-delay: 0.7s;
}

@media (prefers-reduced-motion: reduce) {
  .mqa-go {
    transition: opacity 0.2s;
  }

  .mqa-go:active {
    scale: none !important;
  }

  .mqa-price-enter-from {
    filter: none;
  }
}
</style>
