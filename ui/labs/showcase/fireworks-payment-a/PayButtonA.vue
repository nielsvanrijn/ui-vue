<script lang="ts">
export type PayStatus = 'idle' | 'processing' | 'success' | 'error'

/** The processing state stays at least this long, so the morph can be read */
const MIN_PROCESSING = 900
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import Fireworks from '../../effects/fireworks/Fireworks.vue'
import type { FireworksEngine } from '../../effects/fireworks/Fireworks.vue'

const props = withDefaults(defineProps<{
  amount: number
  currency?: string
  locale?: string
  /** Text before the amount */
  label?: string
  paidLabel?: string
  errorLabel?: string
  processingText?: string
  icon?: string
  /** Runs the payment: resolving celebrates, rejecting shows the error. Without it, drive `v-model:status` */
  pay?: () => Promise<unknown>
  status?: PayStatus
  /** Any CSS colours for the shells */
  palette?: string[]
  engine?: FireworksEngine | 'random'
  /** Room in px around the button for the fireworks */
  spread?: number
  disabled?: boolean
}>(), {
  currency: 'EUR',
  locale: 'en',
  label: 'Pay',
  paidLabel: 'Paid',
  errorLabel: 'Declined. Try again',
  processingText: 'Processing payment',
  icon: 'i-lucide-lock',
  pay: undefined,
  status: undefined,
  palette: () => ['var(--ui-success)', 'var(--ui-warning)', 'var(--ui-info)', 'var(--color-fuchsia-500, #d946ef)'],
  engine: 'random',
  spread: 220,
  disabled: false,
})

const emit = defineEmits<{
  'update:status': [status: PayStatus]
  /** Pressed while idle or after an error */
  'pay': []
  'success': []
  'error': [reason: unknown]
}>()

const local = ref<PayStatus>('idle')
const status = computed(() => props.status ?? local.value)
/** Between success and the final label the button is still a circle, drawing its tick */
const ticking = ref(false)
const round = computed(() => status.value === 'processing' || ticking.value)

const price = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency }).format(props.amount))
const announcement = computed(() => ({
  idle: '',
  processing: props.processingText,
  success: `${props.paidLabel} ${price.value}`,
  error: props.errorLabel,
})[status.value])

const fireworks = useTemplateRef<InstanceType<typeof Fireworks>>('fireworks')
const button = useTemplateRef<HTMLButtonElement>('button')
const timers: ReturnType<typeof setTimeout>[] = []
let hold: ReturnType<typeof setTimeout> | undefined
let mounted = true

function set(next: PayStatus) {
  local.value = next
  emit('update:status', next)
}

async function onClick() {
  if (props.disabled || status.value === 'processing' || status.value === 'success') return
  emit('pay')
  if (!props.pay) return
  set('processing')
  try {
    const [result] = await Promise.allSettled([props.pay(), new Promise(resolve => (hold = setTimeout(resolve, MIN_PROCESSING)))])
    if (!mounted) return
    if (result.status === 'rejected') throw result.reason
    set('success')
    emit('success')
  }
  catch (reason) {
    if (!mounted) return
    set('error')
    emit('error', reason)
  }
}

function celebrate() {
  const r = button.value?.getBoundingClientRect()
  if (r) fireworks.value?.trigger({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { preset: 'pop', intensity: 2 })
  timers.push(setTimeout(() => (ticking.value = false), 540))
  // The rockets leave from the button's full width
  timers.push(setTimeout(() => fireworks.value?.trigger(undefined, { preset: 'celebrate', intensity: 1.5 }), 1020))
}

watch(status, (now) => {
  timers.splice(0).forEach(clearTimeout)
  ticking.value = now === 'success'
  if (now === 'success') timers.push(setTimeout(celebrate, 160))
})

onBeforeUnmount(() => {
  mounted = false
  clearTimeout(hold)
  timers.forEach(clearTimeout)
})
</script>

<template>
  <Fireworks ref="fireworks" class="w-full align-top" color="var(--ui-success)" target="button" :palette="palette" :spread="spread" :engine="engine">
    <div class="flex h-13 w-full justify-center">
      <button
        ref="button"
        type="button"
        class="pba relative h-full overflow-hidden rounded-[26px] text-base font-medium text-inverted outline-offset-3 outline-primary select-none focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60"
        :data-status="status"
        :data-round="round || undefined"
        :disabled="disabled"
        :aria-disabled="status === 'processing' || status === 'success' || undefined"
        :aria-busy="status === 'processing'"
        :aria-label="status === 'processing' ? processingText : undefined"
        @click="onClick"
      >
        <span v-if="status === 'idle' || status === 'error'" :key="status" class="pba-label flex items-center justify-center gap-2 px-5">
          <UIcon :name="status === 'error' ? 'i-lucide-rotate-cw' : icon" class="size-4.5 opacity-80" />
          <template v-if="status === 'error'">{{ errorLabel }}</template>
          <span v-else class="tabular-nums">{{ label }} {{ price }}</span>
        </span>

        <svg v-else-if="status === 'processing'" viewBox="0 0 52 52" class="pba-spin absolute inset-0 m-auto size-13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
          <circle cx="26" cy="26" r="15" opacity="0.25" />
          <path d="M26 11a15 15 0 0 1 15 15" />
        </svg>

        <span v-else class="flex items-center justify-center">
          <svg viewBox="0 0 24 24" class="pba-check size-6 shrink-0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.7 4.7L19.5 7.3" pathLength="1" />
          </svg>
          <span class="pba-paid overflow-hidden whitespace-nowrap tabular-nums"><span class="pl-2">{{ paidLabel }} {{ price }}</span></span>
        </span>
      </button>
    </div>
    <span class="sr-only" role="status">{{ announcement }}</span>
  </Fireworks>
</template>

<style>
.pba {
  width: 100%;
  background: var(--ui-primary);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.22), 0 1px 2px rgb(0 0 0 / 0.12);
  transition: width 0.5s cubic-bezier(0.3, 1.15, 0.4, 1), background-color 0.25s, scale 0.2s;
}

.pba[data-status='idle']:not(:disabled):hover {
  background: color-mix(in oklab, var(--ui-primary), var(--ui-text-highlighted) 10%);
}

.pba:not([aria-disabled], :disabled):active {
  scale: 0.985;
}

.pba[aria-disabled] {
  cursor: default;
}

.pba[data-round] {
  width: 52px;
  transition: width 0.4s cubic-bezier(0.5, 0, 0.2, 1), background-color 0.2s;
}

.pba[data-status='success'] {
  background: var(--ui-success);
}

.pba[data-status='success'][data-round] {
  animation: pba-pop 0.45s 0.1s cubic-bezier(0.2, 1.3, 0.4, 1);
}

.pba[data-status='error'] {
  background: var(--ui-error);
  animation: pba-shake 0.45s 0.12s;
}

.pba-label {
  white-space: nowrap;
  animation: pba-fade 0.3s 0.12s both;
}

.pba-spin {
  animation: pba-spin 0.8s linear infinite;
}

.pba-check path {
  stroke-dasharray: 1;
  animation: pba-draw 0.32s 0.12s cubic-bezier(0.5, 0, 0.3, 1) both;
}

.pba-paid {
  max-width: 14rem;
  transition: max-width 0.6s cubic-bezier(0.3, 0, 0.2, 1), opacity 0.3s 0.12s;
}

.pba[data-round] .pba-paid {
  max-width: 0;
  opacity: 0;
}

@keyframes pba-fade {
  from { opacity: 0; }
}

@keyframes pba-spin {
  to { rotate: 360deg; }
}

@keyframes pba-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}

@keyframes pba-pop {
  40% { scale: 1.18; }
}

@keyframes pba-shake {
  20% { translate: -7px; }
  40% { translate: 6px; }
  60% { translate: -4px; }
  80% { translate: 2px; }
}

@media (prefers-reduced-motion: reduce) {
  .pba,
  .pba[data-round],
  .pba-paid {
    transition: background-color 0.2s;
  }

  .pba[data-status],
  .pba-check path {
    animation: none;
  }

  .pba-spin {
    animation-duration: 2.4s;
  }
}
</style>
