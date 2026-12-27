<script lang="ts">
type SignupStatus = 'idle' | 'sending' | 'done'

/** How long the flowers stand before the gust, and until the last petals come down after it */
const FLOWERS = 4200
const GUST = 1500
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import Petals from '../../effects/petals/Petals.vue'
import type { PetalsEngine } from '../../effects/petals/Petals.vue'

const props = withDefaults(defineProps<{
  label?: string
  placeholder?: string
  /** Name of the field for screen readers */
  fieldLabel?: string
  /** Under the field */
  hint?: string
  doneLabel?: string
  /** Under the field once subscribed, before the address */
  doneHint?: string
  invalidText?: string
  errorText?: string
  /** Signs up: resolving blooms, rejecting shows the error */
  subscribe?: (email: string) => Promise<unknown>
  engine?: PetalsEngine | 'random'
  /** Any CSS colour for the flowers */
  color?: string
  /** Amount of flowers, 0–2 */
  intensity?: number
  disabled?: boolean
}>(), {
  label: 'Subscribe',
  placeholder: 'you@example.com',
  fieldLabel: 'Email address',
  hint: undefined,
  doneLabel: 'You’re on the list',
  doneHint: 'Confirmation sent to',
  invalidText: 'Enter an email address like you@example.com',
  errorText: 'That didn’t work. Please try again.',
  subscribe: undefined,
  engine: 'blossom',
  color: undefined,
  intensity: 1,
  disabled: false,
})

const email = defineModel<string>({ default: '' })
const emit = defineEmits<{ subscribed: [email: string], error: [reason: unknown] }>()

const id = useId()
const petals = useTemplateRef<InstanceType<typeof Petals>>('petals')
/** Its own air, so the end of the gust doesn't lift what comes to rest */
const rest = useTemplateRef<InstanceType<typeof Petals>>('rest')
const field = useTemplateRef<HTMLInputElement>('field')
const send = useTemplateRef<HTMLButtonElement>('send')
const done = useTemplateRef<HTMLElement>('done')

const flower = ref<PetalsEngine>('blossom')
const status = ref<SignupStatus>('idle')
const problem = ref('')
const note = computed(() => problem.value || (status.value === 'done' ? `${props.doneHint} ${email.value}` : props.hint))

const timers: ReturnType<typeof setTimeout>[] = []
let mounted = true
onBeforeUnmount(() => {
  mounted = false
  timers.forEach(clearTimeout)
})

async function submit() {
  if (status.value !== 'idle' || props.disabled) return
  email.value = email.value.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
    problem.value = props.invalidText
    field.value?.focus()
    return
  }
  problem.value = ''
  status.value = 'sending'
  try {
    await props.subscribe?.(email.value)
  }
  catch (reason) {
    if (!mounted) return
    status.value = 'idle'
    problem.value = props.errorText
    emit('error', reason)
    return
  }
  if (!mounted) return
  flower.value = props.engine === 'random' ? (Math.random() < 0.5 ? 'blossom' : 'rose') : props.engine
  const r = send.value?.getBoundingClientRect()
  status.value = 'done'
  emit('subscribed', email.value)
  await nextTick()
  if (!mounted) return
  done.value?.focus({ preventScroll: true })
  petals.value?.trigger(r && { x: r.left + r.width / 2, y: r.bottom }, { preset: 'bloom', hold: true })
  timers.push(
    setTimeout(() => petals.value?.trigger(undefined, { preset: 'scatter' }), FLOWERS),
    setTimeout(() => rest.value?.trigger(undefined, { preset: 'settle' }), FLOWERS + GUST),
  )
}
</script>

<template>
  <form class="w-full" novalidate @submit.prevent="submit">
    <Petals ref="rest" :engine="flower" :color="color" :intensity="intensity" target=".psa" class="w-full">
      <Petals ref="petals" :engine="flower" :color="color" :intensity="intensity" :spread="150" class="w-full">
        <div class="psa relative h-14 w-full rounded-full" :data-status="status" :data-invalid="problem ? '' : undefined">
          <div class="psa-form absolute inset-0 flex items-center p-1.5 pl-5" :inert="status === 'done' || undefined">
            <label :for="`${id}-email`" class="sr-only">{{ fieldLabel }}</label>
            <input
              :id="`${id}-email`"
              ref="field"
              v-model="email"
              type="email"
              name="email"
              autocomplete="email"
              class="h-full min-w-0 flex-1 bg-transparent text-base text-highlighted outline-none placeholder:text-dimmed"
              :placeholder="placeholder"
              :readonly="status === 'sending'"
              :disabled="disabled"
              :aria-invalid="problem ? true : undefined"
              :aria-describedby="`${id}-note`"
              @input="problem = ''"
            >
            <button
              ref="send"
              type="submit"
              class="psa-send relative ml-2 grid h-11 shrink-0 place-items-center rounded-full bg-inverted px-5 text-[15px] font-medium text-inverted outline-offset-2 outline-(--ui-text-highlighted) focus-visible:outline-2 disabled:opacity-50"
              :disabled="disabled"
              :aria-busy="status === 'sending'"
            >
              <span :class="{ 'opacity-0': status === 'sending' }">{{ label }}</span>
              <UIcon v-if="status === 'sending'" name="i-lucide-loader-circle" class="psa-spin absolute size-5" />
            </button>
          </div>
          <p ref="done" class="psa-done absolute inset-0 flex items-center justify-center gap-2.5 rounded-full text-base font-medium text-highlighted outline-none" tabindex="-1" :inert="status !== 'done' || undefined">
            <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.7 4.7L19.5 7.3" pathLength="1" />
            </svg>
            {{ doneLabel }}
          </p>
        </div>
      </Petals>
    </Petals>
    <p :id="`${id}-note`" class="mt-5 min-h-5 truncate px-5 text-[13px]/5" :class="problem ? 'text-error' : 'text-muted'" aria-live="polite">{{ note }}</p>
  </form>
</template>

<style>
.psa {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented), 0 10px 28px -20px rgb(0 0 0 / 0.3);
  transition: box-shadow 0.2s;
}

.psa:has(input:focus-visible) {
  box-shadow: inset 0 0 0 1.5px var(--ui-text-highlighted), 0 10px 28px -20px rgb(0 0 0 / 0.3);
}

.psa[data-invalid] {
  box-shadow: inset 0 0 0 1.5px var(--ui-error);
}

.psa-form {
  transition: opacity 0.2s;
}

.psa[data-status='done'] .psa-form {
  opacity: 0;
}

.psa-send {
  transition: scale 0.2s;
}

.psa-send:active {
  scale: 0.97;
}

.psa-spin {
  animation: psa-spin 0.9s linear infinite;
}

.psa-done {
  opacity: 0;
  translate: 0 6px;
}

.psa-done path {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
}

.psa[data-status='done'] .psa-done {
  opacity: 1;
  translate: none;
  transition: opacity 0.35s 0.12s, translate 0.5s 0.12s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.psa[data-status='done'] .psa-done path {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset 0.4s 0.3s cubic-bezier(0.5, 0, 0.3, 1);
}

@keyframes psa-spin {
  to { rotate: 360deg; }
}

@media (prefers-reduced-motion: reduce) {
  .psa-send,
  .psa[data-status='done'] .psa-done path {
    transition: none;
  }

  .psa-done {
    translate: none;
  }

  .psa-spin {
    animation-duration: 2.4s;
  }
}
</style>
