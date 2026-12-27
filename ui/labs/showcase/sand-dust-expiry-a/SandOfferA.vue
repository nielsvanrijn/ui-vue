<script lang="ts">
/** Px between the card and the ground its sand falls on */
const DROP = 74
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import SandDust from '../../effects/sand-dust/SandDust.vue'

const props = withDefaults(defineProps<{
  /** Moment the offer ends: a date, timestamp or ISO string. Moving it forward brings an expired offer back */
  endsAt?: Date | number | string
  title?: string
  description?: string
  /** What is taken off, in the corner */
  badge?: string
  price?: string
  oldPrice?: string
  /** After the price, e.g. "per month" */
  unit?: string
  claimLabel?: string
  claimedLabel?: string
  /** Last seconds in which sand runs out of the card */
  pourFrom?: number
  /** Any CSS colour for the sand; without one the card crumbles in its own colours */
  color?: string
  /** Amount of sand and strength of the wind, 0–2 */
  intensity?: number
  expiredTitle?: string
  expiredText?: string
}>(), {
  endsAt: undefined,
  title: 'Limited offer',
  description: undefined,
  badge: undefined,
  price: undefined,
  oldPrice: undefined,
  unit: undefined,
  claimLabel: 'Claim offer',
  claimedLabel: 'Claimed',
  pourFrom: 60,
  color: undefined,
  intensity: 1,
  expiredTitle: 'This offer has run out',
  expiredText: undefined,
})

const claimed = defineModel<boolean>('claimed', { default: false })

const emit = defineEmits<{ claim: [], expire: [] }>()

defineSlots<{
  /** Replaces the text and price above the countdown */
  default?: () => unknown
  /** Below the text that is left once the card is gone */
  expired?: () => unknown
}>()

const sand = useTemplateRef<InstanceType<typeof SandDust>>('sand')
const end = computed(() => props.endsAt === undefined ? undefined : new Date(props.endsAt).getTime())
/** Seconds to go; unknown until mounted, as the server's clock is another one */
const left = ref<number>()
const expired = ref(false)

const units = computed(() => {
  const s = left.value === undefined ? undefined : Math.ceil(left.value)
  const pad = (n: number) => s === undefined ? '--' : String(n).padStart(2, '0')
  const v = s ?? 0
  const all = [
    { label: 'days', value: pad(Math.floor(v / 86400)) },
    { label: 'hrs', value: pad(Math.floor(v / 3600) % 24) },
    { label: 'min', value: pad(Math.floor(v / 60) % 60) },
    { label: 'sec', value: pad(v % 60) },
  ]
  return v >= 86400 ? all : all.slice(1)
})
const spoken = computed(() => units.value.map(u => `${Number(u.value) || 0} ${u.label}`).join(' '))

/** 0 when the sand starts to run, 1 when it is out */
const progress = computed(() => left.value === undefined || !props.pourFrom ? 0 : Math.max(0, Math.min(1, 1 - left.value / props.pourFrom)))
const running = computed(() => !claimed.value && !expired.value && progress.value > 0)
const pour = computed(() => running.value ? Math.round((0.12 + 0.88 * progress.value ** 1.4) * 40) / 40 : 0)

let timer: ReturnType<typeof setInterval> | undefined

function tick() {
  if (end.value === undefined) {
    left.value = undefined
    return
  }
  if (claimed.value && left.value !== undefined) return
  left.value = Math.max(0, (end.value - Date.now()) / 1000)
  if (left.value > 0 || expired.value || claimed.value) return
  expired.value = true
  // The grains are taken from the DOM, which has to show the zeros first
  nextTick(() => sand.value?.trigger(undefined, { preset: 'dissolve' }))
  emit('expire')
}

onMounted(() => {
  tick()
  timer = setInterval(tick, 200)
})
onBeforeUnmount(() => clearInterval(timer))

watch(end, (at) => {
  if (at !== undefined && at > Date.now() && expired.value) {
    expired.value = false
    nextTick(() => sand.value?.trigger(undefined, { preset: 'restore' }))
  }
  tick()
})

function claim(e: MouseEvent) {
  if (claimed.value || expired.value) return
  claimed.value = true
  // The last of the dust is blown off a card that stays
  if (progress.value > 0) sand.value?.trigger(e.detail ? { x: e.clientX, y: e.clientY } : undefined, { preset: 'gust', intensity: props.intensity * 0.8 })
  emit('claim')
}
</script>

<template>
  <section class="soa relative w-full max-w-88" :aria-label="title">
    <div class="relative">
      <Transition name="soa-left">
        <div v-if="expired" class="absolute inset-0 z-20 flex flex-col items-center justify-center px-8 text-center">
          <UIcon name="i-lucide-hourglass" class="size-6 text-dimmed" />
          <p class="mt-3 text-base font-medium text-highlighted">
            {{ expiredTitle }}
          </p>
          <p v-if="expiredText" class="mt-1 text-sm/5 text-pretty text-muted">
            {{ expiredText }}
          </p>
          <div v-if="$slots.expired" class="mt-5">
            <slot name="expired" />
          </div>
        </div>
      </Transition>

      <span class="soa-shadow absolute inset-0 rounded-2xl" :class="expired && 'opacity-0'" aria-hidden="true" />
      <SandDust ref="sand" class="w-full" :spread="120" :pour="pour" :fall="DROP" :color="color" :intensity="intensity">
        <div class="soa-card w-full rounded-2xl border border-default p-5" :inert="expired || undefined">
          <slot>
            <div class="flex items-start justify-between gap-3">
              <h3 class="text-[17px]/6 font-semibold text-highlighted">
                {{ title }}
              </h3>
              <span v-if="badge" class="soa-badge shrink-0 rounded-full px-2.5 py-0.5 text-xs/5 font-semibold tabular-nums">{{ badge }}</span>
            </div>
            <p v-if="description" class="mt-1 text-sm/5 text-pretty text-muted">
              {{ description }}
            </p>
            <p v-if="price" class="mt-5 flex items-baseline gap-2">
              <span class="text-4xl font-semibold tracking-[-0.03em] text-highlighted tabular-nums">{{ price }}</span>
              <s v-if="oldPrice" class="text-base text-dimmed tabular-nums">{{ oldPrice }}</s>
              <span v-if="unit" class="text-sm text-muted">{{ unit }}</span>
            </p>
          </slot>

          <div class="mt-5 grid auto-cols-fr grid-flow-col gap-2" role="timer" :aria-label="spoken">
            <div v-for="u in units" :key="u.label" class="soa-cell rounded-xl py-2.5 text-center" aria-hidden="true">
              <span class="block text-2xl/7 font-medium text-highlighted tabular-nums">{{ u.value }}</span>
              <span class="block text-[11px]/4 text-muted">{{ u.label }}</span>
            </div>
          </div>

          <UButton
            class="mt-4 justify-center"
            block
            size="lg"
            color="neutral"
            :variant="claimed ? 'soft' : 'solid'"
            :icon="claimed ? 'i-lucide-check' : undefined"
            :label="claimed ? claimedLabel : claimLabel"
            :aria-disabled="claimed || undefined"
            @click="claim"
          />
        </div>
      </SandDust>
    </div>

    <div aria-hidden="true" class="soa-ground" :class="running && 'soa-on'" :style="{ '--soa-drop': `${DROP}px` }" />
    <p class="sr-only" role="status">
      {{ expired ? expiredTitle : claimed ? claimedLabel : '' }}
    </p>
  </section>
</template>

<style>
.soa-card {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
}

.soa-shadow {
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 18px 40px -22px rgb(0 0 0 / 0.3);
  transition: opacity 0.6s;
}

.soa-badge {
  color: #7a4f12;
  background: rgb(214 180 122 / 0.4);
}

.dark .soa-badge {
  color: #ecd3a6;
  background: rgb(214 180 122 / 0.18);
}

.soa-cell {
  background: var(--ui-bg-elevated);
}

/* The ground the sand lands on, only there while it runs */
.soa-ground {
  background: linear-gradient(to right, transparent, var(--ui-border-accented) 30% 70%, transparent) 50% var(--soa-drop) / 100% 1px no-repeat;
  height: calc(var(--soa-drop) + 10px);
  opacity: 0;
  transition: opacity 0.8s;
}

.soa-on {
  opacity: 1;
}

.soa-left-enter-active {
  transition: opacity 0.6s 1.7s, translate 0.6s 1.7s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.soa-left-leave-active {
  transition: opacity 0.2s;
}

.soa-left-enter-from {
  opacity: 0;
  translate: 0 6px;
}

.soa-left-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .soa-shadow,
  .soa-ground {
    transition: none;
  }

  .soa-left-enter-active {
    transition: opacity 0.3s 0.3s;
  }

  .soa-left-enter-from {
    translate: none;
  }
}
</style>
