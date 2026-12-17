<script lang="ts">
export type Billing = 'monthly' | 'yearly'

export interface PlanLimit {
  label: string
  value: string
  /** Iconify name, e.g. "i-lucide-users" */
  icon?: string
}

export interface PlanApp {
  name: string
  /** Iconify name of the app's logo */
  icon: string
  /** Tile colour for logos drawn white, e.g. Stripe's "#635BFF" */
  background?: string
  /** Colour of a mono logo, e.g. "#FF7A59" – white on a coloured tile */
  color?: string
}

export interface PlanFeature {
  label: string
  /** Left out or false: shown faded with a dash and announced as not included */
  included?: boolean
}

export interface PricingPlan {
  id?: string
  name: string
  /** A small accent tag beside the name – this plan gets the dark button and an accent hairline */
  badge?: string
  /** Price per month when billed monthly; anything that is not a number reads "Custom" */
  monthly: number | string
  /** Price per month when billed yearly */
  yearly: number | string
  /** Button label – "Start free trial" by default */
  cta?: string
  limits?: PlanLimit[]
  /** The block above the features: a sync chip, a tag, a note and app tiles */
  integrations?: {
    /** Eyebrow – "Integrations" by default */
    title?: string
    /** The sync chip on the right, e.g. "Hourly" */
    sync?: string
    /** Accent tag, e.g. "Native sync" */
    tag?: string
    /** Gray note under the sync chip, e.g. "Choose 2 of 7" */
    note?: string
    apps?: PlanApp[]
  }
  features?: PlanFeature[]
}

const isPrice = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** The biggest saving any plan gets on yearly, in whole percent – 0 when yearly isn't cheaper */
function bestSaving(plans: PricingPlan[]) {
  let best = 0
  for (const p of plans) {
    if (isPrice(p.monthly) && isPrice(p.yearly) && p.monthly > 0) best = Math.max(best, Math.round((1 - p.yearly / p.monthly) * 100))
  }
  return best
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface PricingPlansProps {
  plans: PricingPlan[]
  /** Section heading */
  title?: string
  /** Line under the heading */
  subtitle?: string
  /** Controlled billing period, for v-model:billing */
  billing?: Billing
  defaultBilling?: Billing
  /** Controlled details state (one toggle for every card), for v-model:open */
  open?: boolean
  defaultOpen?: boolean
  /** Symbol in front of the prices, or a three-letter code like "EUR" to format them as that currency */
  currency?: string
}

const props = withDefaults(defineProps<PricingPlansProps>(), {
  title: 'Choose your plan',
  billing: undefined,
  defaultBilling: 'yearly',
  open: undefined,
  defaultOpen: true,
  currency: '$',
})
const emit = defineEmits<{
  'update:billing': [billing: Billing]
  'update:open': [open: boolean]
  'select': [plan: PricingPlan, billing: Billing]
}>()

const id = useId()
const billingState = ref<Billing>(props.defaultBilling)
const current = computed(() => props.billing ?? billingState.value)
// Prices roll only after a switch, not on the first paint
const switched = ref(false)
function setBilling(b: Billing) {
  if (b === current.value) return
  switched.value = true
  if (props.billing === undefined) billingState.value = b
  emit('update:billing', b)
}
watch(() => props.billing, (b, old) => {
  if (b && old && b !== old) switched.value = true
})

const openState = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? openState.value)
function toggleDetails() {
  const v = !isOpen.value
  if (props.open === undefined) openState.value = v
  emit('update:open', v)
}

const saving = computed(() => bestSaving(props.plans))
const cols = computed(() => (props.plans.length === 4 ? 2 : Math.min(3, Math.max(1, props.plans.length))))

function format(v: number) {
  const cents = !Number.isInteger(v)
  if (/^[A-Z]{3}$/.test(props.currency)) {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: props.currency, minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 }).format(v)
    }
    catch {}
  }
  const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 }).format(v)
  return `${props.currency}${n}`
}
function price(p: PricingPlan) {
  const v = current.value === 'yearly' ? p.yearly : p.monthly
  return isPrice(v) ? format(v) : 'Custom'
}
function hasPrice(p: PricingPlan) {
  return isPrice(current.value === 'yearly' ? p.yearly : p.monthly)
}

/* The white chip under the chosen period takes its position and width */
const switchEl = ref<HTMLElement>()
const options = ref<HTMLButtonElement[]>([])
const thumb = ref({ x: 0, w: 0 })
const ready = ref(false)
function place() {
  const el = options.value[current.value === 'monthly' ? 0 : 1]
  if (!el) return
  thumb.value = { x: el.offsetLeft, w: el.offsetWidth }
}
let ro: ResizeObserver | undefined
onMounted(() => {
  place()
  // No glide on the first placement
  requestAnimationFrame(() => (ready.value = true))
  ro = new ResizeObserver(place)
  if (switchEl.value) ro.observe(switchEl.value)
  for (const o of options.value) ro.observe(o)
})
onBeforeUnmount(() => ro?.disconnect())
watch(current, () => nextTick(place))

const periods: { id: Billing, label: string }[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
]
function onSwitchKey(e: KeyboardEvent) {
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
  if (!keys.includes(e.key)) return
  e.preventDefault()
  const i = periods.findIndex(p => p.id === current.value)
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + 2) % 2
  setBilling(periods[next]!.id)
  nextTick(() => options.value[next]?.focus())
}
</script>

<template>
  <section class="ppl" :aria-labelledby="`${id}-title`">
    <header class="ppl__head">
      <h2 :id="`${id}-title`" class="ppl__title">
        {{ title }}
      </h2>
      <p v-if="subtitle" class="ppl__subtitle">
        {{ subtitle }}
      </p>
    </header>

    <div
      ref="switchEl"
      class="ppl__switch"
      role="radiogroup"
      aria-label="Billing period"
      :data-ready="ready || undefined"
      :style="{ '--ppl-x': `${thumb.x}px`, '--ppl-w': `${thumb.w}px` }"
      @keydown="onSwitchKey"
    >
      <span class="ppl__thumb" aria-hidden="true" />
      <button
        v-for="p in periods"
        :key="p.id"
        ref="options"
        type="button"
        role="radio"
        class="ppl__option"
        :aria-checked="current === p.id"
        :tabindex="current === p.id ? 0 : -1"
        @click="setBilling(p.id)"
      >
        {{ p.label }}
        <span v-if="p.id === 'yearly' && saving > 0" class="ppl__save">−{{ saving }}%</span>
      </button>
    </div>

    <p v-if="!plans.length" class="ppl__empty">
      No plans to show yet.
    </p>
    <div v-else class="ppl__plans" :style="{ '--ppl-cols': cols }">
      <article v-for="(plan, k) in plans" :key="plan.id ?? k" class="ppl__card" :data-featured="plan.badge ? '' : undefined">
        <p class="ppl__name">
          <span class="ppl__clip" :title="plan.name">{{ plan.name }}</span>
          <span v-if="plan.badge" class="ppl__badge ppl__clip" :title="plan.badge">{{ plan.badge }}</span>
        </p>
        <p class="ppl__price">
          <span class="ppl__amount" :data-roll="switched || undefined">
            <span class="ppl__sr">{{ price(plan) }}</span>
            <span v-for="(ch, i) in price(plan)" :key="`${current}-${i}`" class="ppl__digit" aria-hidden="true">{{ ch }}</span>
          </span>
          <span v-if="hasPrice(plan)" class="ppl__per">per month</span>
        </p>
        <p class="ppl__billed">
          {{ hasPrice(plan) ? (current === 'yearly' ? 'Billed yearly' : 'Billed monthly') : 'Talk to us' }}
        </p>
        <button type="button" class="ppl__cta" @click="emit('select', plan, current)">
          <span class="ppl__clip" :title="plan.cta ?? 'Start free trial'">{{ plan.cta ?? 'Start free trial' }}</span>
        </button>

        <ul v-if="plan.limits?.length" class="ppl__limits">
          <li v-for="l in plan.limits" :key="l.label">
            <span class="ppl__limit-label">
              <UIcon v-if="l.icon" :name="l.icon" class="ppl__icon" />
              <span class="ppl__clip" :title="l.label">{{ l.label }}</span>
            </span>
            <span class="ppl__limit-value ppl__clip" :title="l.value">{{ l.value }}</span>
          </li>
        </ul>

        <template v-if="plan.integrations || plan.features?.length">
          <button
            type="button"
            class="ppl__toggle"
            :aria-expanded="isOpen"
            :aria-controls="`${id}-details-${k}`"
            @click="toggleDetails"
          >
            {{ isOpen ? 'Hide details' : 'Show details' }}
            <UIcon name="i-lucide-chevron-up" class="ppl__chevron" />
          </button>
          <div :id="`${id}-details-${k}`" class="ppl__details" :data-open="isOpen || undefined" :inert="!isOpen || undefined">
            <div class="ppl__details-inner">
              <template v-if="plan.integrations">
                <div class="ppl__section-head">
                  <span class="ppl__eyebrow">{{ plan.integrations.title ?? 'Integrations' }}</span>
                  <span v-if="plan.integrations.sync" class="ppl__chip ppl__clip" :title="plan.integrations.sync">{{ plan.integrations.sync }}</span>
                </div>
                <div v-if="plan.integrations.tag || plan.integrations.note" class="ppl__section-sub">
                  <span v-if="plan.integrations.tag" class="ppl__tag ppl__clip">{{ plan.integrations.tag }}</span>
                  <span v-if="plan.integrations.note" class="ppl__clip">{{ plan.integrations.note }}</span>
                </div>
                <div v-if="plan.integrations.apps?.length" class="ppl__apps">
                  <span
                    v-for="a in plan.integrations.apps"
                    :key="a.name"
                    class="ppl__app"
                    role="img"
                    :aria-label="a.name"
                    :title="a.name"
                    :style="{ background: a.background, color: a.color ?? (a.background ? '#fff' : undefined) }"
                  >
                    <UIcon :name="a.icon" />
                  </span>
                </div>
              </template>
              <ul v-if="plan.features?.length" class="ppl__features">
                <li v-for="f in plan.features" :key="f.label" :data-off="!f.included || undefined">
                  <UIcon :name="f.included ? 'i-lucide-check' : 'i-lucide-minus'" class="ppl__mark" />
                  <span class="ppl__feature">{{ f.label }}</span>
                  <span class="ppl__sr">{{ f.included ? '(included)' : '(not included)' }}</span>
                </li>
              </ul>
            </div>
          </div>
        </template>
      </article>
    </div>
  </section>
</template>

<style>
.ppl {
  --ppl-card: #fff;
  --ppl-strong: #000;
  --ppl-ink: rgba(0, 0, 0, 0.88);
  --ppl-text: rgba(0, 0, 0, 0.61);
  --ppl-muted: rgba(0, 0, 0, 0.45);
  --ppl-faint: rgba(0, 0, 0, 0.27);
  --ppl-line: rgba(0, 0, 0, 0.06);
  --ppl-fill: rgba(0, 0, 0, 0.04);
  --ppl-thumb: #fff;
  --ppl-tile: #fff;
  --ppl-solid: rgba(0, 0, 0, 0.88);
  --ppl-solid-hover: #000;
  --ppl-on-solid: #fcfcfc;
  --ppl-accent: #0070d6;
  --ppl-accent-bg: rgba(0, 96, 226, 0.08);
  --ppl-accent-ring: rgba(0, 96, 226, 0.32);
  --ppl-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ppl-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 2px 4px 0 rgba(0, 0, 0, 0.07);
  --ppl-focus: rgba(0, 96, 226, 0.7);
  --ppl-ease: cubic-bezier(0.22, 1, 0.36, 1);
  container-type: inline-size;
  display: block;
  box-sizing: border-box;
  width: 100%;
  padding: 48px 16px 56px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: var(--ppl-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .ppl {
  --ppl-card: #1c1c1e;
  --ppl-strong: #fff;
  --ppl-ink: rgba(255, 255, 255, 0.88);
  --ppl-text: rgba(255, 255, 255, 0.61);
  --ppl-muted: rgba(255, 255, 255, 0.45);
  --ppl-faint: rgba(255, 255, 255, 0.27);
  --ppl-line: rgba(255, 255, 255, 0.08);
  --ppl-fill: rgba(255, 255, 255, 0.06);
  --ppl-thumb: #2c2c2e;
  --ppl-tile: #2a2a2d;
  --ppl-solid: rgba(255, 255, 255, 0.9);
  --ppl-solid-hover: #fff;
  --ppl-on-solid: #111;
  --ppl-accent: #4fb0fe;
  --ppl-accent-bg: rgba(79, 176, 254, 0.14);
  --ppl-accent-ring: rgba(79, 176, 254, 0.45);
  --ppl-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --ppl-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px 0 rgba(0, 0, 0, 0.4), 0 2px 4px 0 rgba(0, 0, 0, 0.2);
  --ppl-focus: rgba(77, 141, 255, 0.8);
}
.ppl *, .ppl *::before, .ppl *::after { box-sizing: border-box; }
.ppl p, .ppl h2, .ppl ul { margin: 0; padding: 0; }
.ppl ul { list-style: none; }
.ppl button { font: inherit; color: inherit; background: none; border: 0; margin: 0; }
.ppl button:focus-visible { outline: 2px solid var(--ppl-focus); outline-offset: 2px; }

.ppl__head { text-align: center; }
.ppl__title { font-size: 24px; font-weight: 500; line-height: 32px; letter-spacing: -0.24px; color: var(--ppl-strong); }
.ppl .ppl__subtitle { margin-top: 4px; color: var(--ppl-text); }
.ppl__clip { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ppl__sr { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* Billing switch: one tab stop, a white chip that slides and takes the chosen option's width */
.ppl__switch {
  position: relative;
  display: grid;
  grid-auto-flow: column;
  width: max-content;
  margin: 20px auto 0;
  padding: 2px;
  border-radius: 8px;
  background: var(--ppl-fill);
}
.ppl__thumb {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 0;
  width: var(--ppl-w);
  transform: translateX(var(--ppl-x));
  border-radius: 6px;
  background: var(--ppl-thumb);
  box-shadow: var(--ppl-shadow);
}
.ppl__switch[data-ready] .ppl__thumb { transition: transform 380ms var(--ppl-ease), width 380ms var(--ppl-ease); }
.ppl .ppl__option {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  color: var(--ppl-text);
  cursor: pointer;
  transition: color 240ms;
}
.ppl .ppl__option[aria-checked="true"], .ppl .ppl__option:hover { color: var(--ppl-ink); }
.ppl__save, .ppl__tag, .ppl__badge {
  padding: 0 5px;
  border-radius: 4px;
  background: var(--ppl-accent-bg);
  color: var(--ppl-accent);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
}
.ppl__badge { padding: 0 6px; line-height: 18px; flex: none; max-width: 50%; }

.ppl__empty { margin-top: 28px !important; text-align: center; color: var(--ppl-muted); }

.ppl__plans {
  display: grid;
  grid-template-columns: repeat(var(--ppl-cols, 3), minmax(0, 1fr));
  gap: 12px;
  margin-top: 28px;
}
@container (max-width: 859px) {
  .ppl__plans { grid-template-columns: minmax(0, 1fr); max-width: 420px; margin-inline: auto; }
}

.ppl__card {
  min-width: 0;
  padding: 20px;
  border-radius: 12px;
  background: var(--ppl-card);
  box-shadow: var(--ppl-shadow);
}
.ppl__card[data-featured] {
  box-shadow: 0 0 0 0.5px var(--ppl-accent-ring), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.ppl__name { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 500; color: var(--ppl-text); }

.ppl .ppl__price { display: flex; align-items: baseline; gap: 6px; margin-top: 10px; }
.ppl__amount { position: relative; display: flex; font-size: 24px; font-weight: 500; line-height: 32px; letter-spacing: -0.24px; color: var(--ppl-strong); white-space: pre; }
.ppl__digit { display: block; }
.ppl__amount[data-roll] .ppl__digit { animation: ppl-roll 520ms var(--ppl-ease) both; }
@keyframes ppl-roll {
  from { opacity: 0; filter: blur(2px); transform: translateY(40%); }
}
.ppl__per { font-size: 12px; line-height: 16px; color: var(--ppl-muted); }
.ppl .ppl__billed { margin-top: 2px; font-size: 12px; line-height: 16px; color: var(--ppl-muted); }

.ppl .ppl__cta {
  display: grid;
  align-items: center;
  width: 100%;
  height: 32px;
  margin-top: 16px;
  padding: 1px 6px;
  border-radius: 8px;
  background: var(--ppl-card);
  box-shadow: var(--ppl-shadow);
  color: var(--ppl-strong);
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms, box-shadow 160ms, transform 160ms;
}
.ppl__cta > .ppl__clip { padding: 0 12px; }
.ppl .ppl__cta:hover { box-shadow: var(--ppl-shadow-hover); }
.ppl .ppl__cta:active { transform: scale(0.99); }
.ppl .ppl__card[data-featured] .ppl__cta { background: var(--ppl-solid); box-shadow: none; color: var(--ppl-on-solid); }
.ppl .ppl__card[data-featured] .ppl__cta:hover { background: var(--ppl-solid-hover); }

.ppl .ppl__limits { display: grid; gap: 10px; margin-top: 20px; padding-top: 16px; box-shadow: inset 0 0.5px 0 0 var(--ppl-line); }
.ppl__limits li { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ppl__limit-label { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--ppl-text); }
.ppl__icon { flex: none; width: 16px; height: 16px; color: var(--ppl-muted); }
.ppl__limit-value { flex: none; max-width: 50%; font-weight: 500; color: var(--ppl-ink); }

.ppl .ppl__toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  margin: 12px auto 0;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--ppl-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  cursor: pointer;
  transition: background-color 160ms, color 160ms;
}
.ppl .ppl__toggle:hover { background: var(--ppl-fill); color: var(--ppl-text); }
.ppl__chevron { width: 12px; height: 12px; transition: transform 320ms var(--ppl-ease); }
.ppl__toggle[aria-expanded="false"] .ppl__chevron { transform: rotate(180deg); }

/* Details fold to zero height; the grid row animates between 0fr and 1fr */
.ppl__details { display: grid; grid-template-rows: 0fr; margin-top: 12px; opacity: 0; transition: grid-template-rows 460ms var(--ppl-ease), opacity 280ms; }
.ppl__details[data-open] { grid-template-rows: 1fr; opacity: 1; }
.ppl__details-inner { min-height: 0; overflow: hidden; }
.ppl__details-inner > :first-child { padding-top: 16px; box-shadow: inset 0 0.5px 0 0 var(--ppl-line); }
.ppl__section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ppl__eyebrow { flex: none; font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--ppl-muted); }
.ppl__chip { font-size: 12px; line-height: 16px; color: var(--ppl-muted); }
.ppl__section-sub { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; font-size: 12px; line-height: 16px; color: var(--ppl-muted); }
.ppl__apps { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.ppl__app {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  background: var(--ppl-tile);
  box-shadow: var(--ppl-shadow);
  color: var(--ppl-ink);
}
.ppl__app > * { width: 12px; height: 12px; }
.ppl .ppl__features { display: grid; gap: 8px; margin-top: 20px; }
.ppl__details-inner > .ppl__features:first-child { margin-top: 0; }
.ppl__features li { display: flex; align-items: flex-start; gap: 8px; }
.ppl__mark { flex: none; width: 16px; height: 16px; margin-top: 2px; color: var(--ppl-text); }
.ppl__features li[data-off] .ppl__mark { color: var(--ppl-faint); }
.ppl__features li[data-off] .ppl__feature { color: var(--ppl-muted); }
.ppl__feature { min-width: 0; overflow-wrap: anywhere; }

@media (pointer: coarse) {
  .ppl .ppl__option { height: 36px; }
  .ppl .ppl__cta { height: 40px; }
  .ppl .ppl__toggle { height: 32px; }
}
@media (prefers-reduced-motion: reduce) {
  .ppl__switch[data-ready] .ppl__thumb, .ppl__details, .ppl__chevron { transition: none; }
  .ppl__amount[data-roll] .ppl__digit { animation: none; }
}
</style>
