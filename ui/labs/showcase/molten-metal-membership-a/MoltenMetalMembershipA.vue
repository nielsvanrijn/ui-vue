<script lang="ts">
import type { LiquidName } from '../../effects/molten-metal/liquids'

export interface MembershipTier {
  name: string
  /** Points from which it applies */
  from: number
  /** Metal of the seal */
  liquid: LiquidName
  /** What it brings, in one short sentence */
  perk?: string
}

type CheckInStatus = 'idle' | 'busy' | 'done' | 'error'

/** How long the confirmation stays, and longer when it brought a new tier */
const CONFIRMED = 2200
const PROMOTED = 4200
/** Between the ripples of the seal while an answer takes its time */
const WAITING = 1100
const COUNTING = 700
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import MoltenMetal from '../../effects/molten-metal/MoltenMetal.vue'
import { LIQUIDS } from '../../effects/molten-metal/liquids'

const props = withDefaults(defineProps<{
  club: string
  member: string
  number?: string
  /** From the lowest to the highest */
  tiers: MembershipTier[]
  /** Checks in: resolves with the points earned, rejecting shows the error */
  checkIn: () => Promise<number>
  /** Iconify name of the mark on the seal */
  icon?: string
  /** Any dark CSS colour for the pass; its text is white */
  color?: string
  hint?: string
  busyText?: string
  doneText?: string
  errorText?: string
  unit?: string
  locale?: string
  disabled?: boolean
}>(), {
  number: undefined,
  icon: 'i-lucide-waves',
  color: '#12312f',
  hint: 'Press the seal to check in',
  busyText: 'Checking in',
  doneText: 'Checked in',
  errorText: 'Not checked in. Try again.',
  unit: 'points',
  locale: 'en',
  disabled: false,
})

const points = defineModel<number>({ default: 0 })

const emit = defineEmits<{
  checkedIn: [earned: number]
  /** The points reached the next tier */
  promoted: [tier: MembershipTier]
  error: [reason: unknown]
}>()

const id = useId()
const seal = useTemplateRef<InstanceType<typeof MoltenMetal>>('seal')
const status = ref<CheckInStatus>('idle')
const earned = ref(0)
const promoted = ref(false)
const said = ref('')
const shown = ref(points.value)

const number = computed(() => new Intl.NumberFormat(props.locale))
const rankOf = (value: number) => Math.max(0, props.tiers.findLastIndex(t => value >= t.from))
const rank = computed(() => rankOf(points.value))
const tier = computed(() => props.tiers[rank.value])
const upcoming = computed(() => props.tiers[rank.value + 1])
const tint = computed(() => LIQUIDS.find(l => l.name === tier.value?.liquid)?.low)

/** Way along the line, on which every tier takes the same length */
const way = computed(() => {
  const steps = props.tiers.length - 1
  const [at, to] = [tier.value, upcoming.value]
  if (!at || !to || steps < 1) return 1
  return (rank.value + Math.max(0, points.value - at.from) / (to.from - at.from)) / steps
})

const line = computed(() => {
  if (status.value === 'busy') return props.busyText
  if (status.value === 'error') return props.errorText
  if (status.value !== 'done') return props.hint
  return promoted.value ? `Welcome to ${tier.value?.name}` : `${props.doneText}, +${number.value.format(earned.value)}`
})

let mounted = false
let reduced = false
let back: ReturnType<typeof setTimeout> | undefined
let ripple: ReturnType<typeof setInterval> | undefined
let raf = 0

onMounted(() => {
  mounted = true
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => {
  mounted = false
  clearTimeout(back)
  clearInterval(ripple)
  cancelAnimationFrame(raf)
})

watch(points, (to) => {
  cancelAnimationFrame(raf)
  if (!mounted || reduced) {
    shown.value = to
    return
  }
  const from = shown.value
  const start = performance.now()
  const count = (now: number) => {
    const t = Math.min(1, Math.max(0, now - start) / COUNTING)
    shown.value = Math.round(from + (to - from) * (1 - (1 - t) ** 3))
    if (t < 1) raf = requestAnimationFrame(count)
  }
  raf = requestAnimationFrame(count)
})

async function press() {
  if (status.value === 'busy' || props.disabled) return
  clearTimeout(back)
  status.value = 'busy'
  said.value = ''
  if (!reduced) ripple = setInterval(() => seal.value?.trigger(undefined, { preset: 'light', intensity: 0.8 }), WAITING)
  let got: number
  try {
    got = await props.checkIn()
  }
  catch (reason) {
    if (!mounted) return
    clearInterval(ripple)
    status.value = 'error'
    emit('error', reason)
    return
  }
  if (!mounted) return
  clearInterval(ripple)
  const before = rank.value
  const total = points.value + got
  const next = props.tiers[rankOf(total)]
  earned.value = got
  promoted.value = rankOf(total) > before
  points.value = total
  status.value = 'done'
  said.value = `${props.doneText}. ${number.value.format(got)} ${props.unit} earned, ${number.value.format(total)} in total.`
  emit('checkedIn', got)
  if (promoted.value && next) {
    said.value += ` You are now ${next.name}. ${next.perk ?? ''}`
    seal.value?.trigger(undefined, { preset: 'grand' })
    emit('promoted', next)
  }
  back = setTimeout(() => {
    status.value = 'idle'
  }, promoted.value ? PROMOTED : CONFIRMED)
}
</script>

<template>
  <section class="w-full" :aria-label="`${club} membership`" :style="{ '--mma-color': color, '--mma-tint': tint }">
    <div class="mma-pass relative flex aspect-4/5 w-full flex-col justify-between overflow-hidden rounded-3xl p-6 text-white">
      <div class="relative flex items-baseline justify-between gap-4">
        <p class="truncate text-lg/6 font-semibold tracking-tight">{{ club }}</p>
        <span class="relative grid shrink-0 justify-items-end text-sm/6 text-white/80">
          <Transition name="mma-swap">
            <span :key="tier?.name" class="[grid-area:1/1]">{{ tier?.name }}</span>
          </Transition>
        </span>
      </div>

      <div class="relative flex flex-col items-center pt-2">
        <span class="mma-light absolute top-1 size-36 rounded-full" aria-hidden="true" />
        <MoltenMetal ref="seal" :liquid="tier?.liquid" :disabled="disabled">
          <button
            type="button"
            class="mma-seal relative grid size-29 cursor-pointer place-items-center rounded-full select-none disabled:cursor-not-allowed"
            aria-label="Check in"
            :aria-describedby="`${id}-line`"
            :aria-busy="status === 'busy'"
            :aria-disabled="status === 'busy' || undefined"
            :disabled="disabled"
            @click="press"
          >
            <Transition name="mma-mark">
              <UIcon v-if="status === 'done'" key="done" name="i-lucide-check" class="col-start-1 row-start-1 size-9" />
              <UIcon v-else key="mark" :name="icon" class="col-start-1 row-start-1 size-9" />
            </Transition>
          </button>
        </MoltenMetal>
        <p :id="`${id}-line`" class="relative mt-6 grid justify-items-center text-center text-sm/5 text-white/80" :role="status === 'error' ? 'alert' : undefined">
          <Transition name="mma-swap">
            <span :key="line" class="[grid-area:1/1]" :class="{ 'font-medium text-white': status === 'done' || status === 'error' }">
              <UIcon v-if="status === 'error'" name="i-lucide-circle-alert" class="mr-1 size-4 align-[-3px]" />{{ line }}
            </span>
          </Transition>
        </p>
      </div>

      <div class="relative flex items-baseline justify-between gap-4 text-sm/5">
        <p class="truncate font-medium">{{ member }}</p>
        <p v-if="props.number" class="shrink-0 text-white/80 tabular-nums">No. {{ props.number }}</p>
      </div>
    </div>

    <div class="mt-6 px-1">
      <div class="flex items-baseline justify-between gap-4">
        <p class="text-sm/8 text-muted">
          <span class="mr-1.5 text-2xl/8 font-semibold tracking-tight text-highlighted tabular-nums">{{ number.format(shown) }}</span>{{ unit }}
        </p>
        <p v-if="upcoming" class="text-sm/8 text-muted tabular-nums">{{ number.format(upcoming.from - points) }} to {{ upcoming.name }}</p>
      </div>
      <div class="relative mt-3 h-1 rounded-full bg-accented" aria-hidden="true">
        <div class="mma-way h-full rounded-full bg-inverted" :style="{ width: `${way * 100}%` }" />
      </div>
      <ol class="mt-2.5 flex justify-between text-xs/4.5">
        <li v-for="(t, i) in tiers" :key="t.name" :class="i === rank ? 'font-medium text-highlighted' : 'text-muted'" :aria-current="i === rank ? 'step' : undefined">{{ t.name }}</li>
      </ol>
      <p v-if="tier?.perk" class="mt-5 grid text-sm/5 text-default">
        <Transition name="mma-swap">
          <span :key="tier.perk" class="[grid-area:1/1]">{{ tier.perk }}</span>
        </Transition>
      </p>
    </div>
    <p class="sr-only" role="status">{{ said }}</p>
  </section>
</template>

<style>
.mma-pass {
  /* The rim of the seal mirrors the page it lies on, which here is the pass */
  --ui-bg: var(--mma-color);
  --ui-bg-inverted: #fff;
  background: radial-gradient(130% 90% at 25% -5%, rgb(255 255 255 / 0.13), transparent 62%), linear-gradient(transparent 45%, rgb(0 0 0 / 0.22)), var(--mma-color);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.09), inset 0 1px 0 rgb(255 255 255 / 0.14), 0 1px 2px rgb(0 0 0 / 0.2), 0 24px 44px -24px rgb(0 0 0 / 0.5);
}

/* Light the metal throws back onto the pass */
.mma-light {
  background: var(--mma-tint);
  filter: blur(30px);
  mix-blend-mode: screen;
  opacity: 0.26;
  transition: background-color 0.9s;
}

.mma-seal .iconify {
  --icon-stroke: 1.75;
}

.mma-way {
  transition: width 0.9s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.mma-swap-enter-active,
.mma-swap-leave-active {
  transition: opacity 0.25s, translate 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.mma-swap-leave-active {
  transition-duration: 0.14s;
}

.mma-swap-enter-from {
  opacity: 0;
  translate: 0 6px;
}

.mma-swap-leave-to {
  opacity: 0;
  translate: 0 -6px;
}

.mma-mark-enter-active,
.mma-mark-leave-active {
  transition: opacity 0.2s;
}

.mma-mark-enter-from,
.mma-mark-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .mma-way,
  .mma-light {
    transition: none;
  }

  .mma-swap-enter-from,
  .mma-swap-leave-to {
    translate: none;
  }
}
</style>
