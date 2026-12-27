<script lang="ts">
export interface LetterCadence {
  value: string
  label: string
  /** Beside the label, e.g. "One long read" */
  detail?: string
  /** When the first one comes, e.g. "this Sunday"; shown once subscribed */
  first?: string
}

export interface LetterIssue {
  title: string
  /** Beside the title, e.g. its reading time */
  detail?: string
  href?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import Petals from '../../effects/petals/Petals.vue'
import type { PetalsEngine } from '../../effects/petals/Petals.vue'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  cadences?: LetterCadence[]
  /** Earlier letters, offered once subscribed */
  issues?: LetterIssue[]
  issuesLabel?: string
  label?: string
  placeholder?: string
  doneTitle?: string
  undoLabel?: string
  invalidText?: string
  errorText?: string
  /** Signs up: resolving lets the rose climb, rejecting shows the error */
  subscribe?: (email: string, cadence?: string) => Promise<unknown>
  engine?: PetalsEngine | 'random'
  /** Any CSS colour for the flowers */
  color?: string
  /** Amount of flowers, 0–2 */
  intensity?: number
}>(), {
  description: undefined,
  cadences: () => [],
  issues: () => [],
  issuesLabel: 'Until then',
  label: 'Subscribe',
  placeholder: 'you@example.com',
  doneTitle: 'Welcome',
  undoLabel: 'Unsubscribe',
  invalidText: 'Enter an email address like you@example.com',
  errorText: 'That didn’t work. Please try again.',
  subscribe: undefined,
  engine: 'rose',
  color: undefined,
  intensity: 1,
})

const subscribed = defineModel<boolean>({ default: false })
const email = defineModel<string>('email', { default: '' })
const cadence = defineModel<string>('cadence')

defineSlots<{ welcome?: (props: { email: string, cadence?: LetterCadence }) => unknown }>()
const emit = defineEmits<{ subscribed: [email: string, cadence?: string], unsubscribed: [], error: [reason: unknown] }>()

const id = useId()
const petals = useTemplateRef<InstanceType<typeof Petals>>('petals')
const form = useTemplateRef<HTMLFormElement>('form')
const field = useTemplateRef<HTMLInputElement>('field')
const welcome = useTemplateRef<HTMLElement>('welcome')

const sending = ref(false)
const problem = ref('')
const chosen = computed(() => props.cadences.find(c => c.value === cadence.value) ?? props.cadences[0])

let mounted = true
onBeforeUnmount(() => (mounted = false))

async function submit() {
  if (sending.value || subscribed.value) return
  email.value = email.value.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
    problem.value = props.invalidText
    field.value?.focus()
    return
  }
  problem.value = ''
  sending.value = true
  try {
    await props.subscribe?.(email.value, chosen.value?.value)
    if (!mounted) return
    subscribed.value = true
    emit('subscribed', email.value, chosen.value?.value)
    nextTick(() => welcome.value?.focus({ preventScroll: true }))
  }
  catch (reason) {
    if (!mounted) return
    problem.value = props.errorText
    emit('error', reason)
  }
  finally {
    sending.value = false
  }
}

function leave() {
  subscribed.value = false
  emit('unsubscribed')
  nextTick(() => field.value?.focus({ preventScroll: true }))
}

// The rose stands for the subscription: it stays as long as that does
watch(subscribed, (on) => {
  const r = on ? form.value?.querySelector('[type=submit]')?.getBoundingClientRect() : undefined
  petals.value?.trigger(r && { x: r.left + r.width / 2, y: r.bottom }, { preset: on ? 'bloom' : 'scatter' })
})
onMounted(() => {
  if (subscribed.value) petals.value?.trigger(undefined, { preset: 'bloom' })
})
</script>

<template>
  <Petals ref="petals" hold :engine="engine" :color="color" :intensity="intensity" :spread="140" class="w-full">
    <section class="plb grid w-full rounded-2xl border border-default" :data-on="subscribed || undefined" :aria-labelledby="`${id}-title`">
      <form ref="form" class="plb-side flex flex-col p-6 sm:p-7" novalidate :inert="subscribed || undefined" @submit.prevent="submit">
        <h3 :id="`${id}-title`" class="text-xl/7 font-semibold tracking-tight text-highlighted">{{ title }}</h3>
        <p v-if="description" class="mt-1.5 text-sm/5.5 text-pretty text-muted">{{ description }}</p>

        <fieldset v-if="cadences.length" class="mt-5 divide-y divide-default border-y border-default" :disabled="sending">
          <legend class="sr-only">How often</legend>
          <label v-for="c in cadences" :key="c.value" class="plb-row flex h-12 cursor-pointer items-center gap-3 text-sm">
            <input type="radio" class="sr-only" :name="`${id}-cadence`" :value="c.value" :checked="c === chosen" @change="cadence = c.value">
            <span class="plb-dot grid size-4.5 shrink-0 place-items-center rounded-full" aria-hidden="true" />
            <span class="font-medium text-highlighted">{{ c.label }}</span>
            <span v-if="c.detail" class="ml-auto truncate text-[13px] text-muted">{{ c.detail }}</span>
          </label>
        </fieldset>

        <label :for="`${id}-email`" class="mt-5 text-[13px]/5 font-medium text-highlighted">Email address</label>
        <input
          :id="`${id}-email`"
          ref="field"
          v-model="email"
          type="email"
          name="email"
          autocomplete="email"
          class="plb-field mt-1.5 h-11 w-full rounded-lg px-3.5 text-base text-highlighted outline-none placeholder:text-dimmed sm:text-[15px]"
          :placeholder="placeholder"
          :readonly="sending"
          :aria-invalid="problem ? true : undefined"
          :aria-describedby="`${id}-problem`"
          @input="problem = ''"
        >
        <p :id="`${id}-problem`" class="h-6 pt-1 text-xs/4.5 text-error" role="alert">{{ problem }}</p>
        <UButton type="submit" :label="label" :loading="sending" color="neutral" size="lg" block class="mt-1 h-11 text-[15px]" />
      </form>

      <div ref="welcome" class="plb-side plb-welcome flex flex-col p-6 outline-none sm:p-7" tabindex="-1" role="group" :aria-label="doneTitle" :inert="!subscribed || undefined">
        <slot name="welcome" :email="email" :cadence="chosen">
          <p class="mt-1 text-[34px]/[1.08] font-semibold tracking-[-0.03em] text-balance text-highlighted">{{ doneTitle }}</p>
          <p class="mt-3 max-w-[34ch] text-[15px]/6 text-pretty text-default">
            Your first letter arrives {{ chosen?.first ?? 'soon' }}, at <span class="font-medium break-words text-highlighted">{{ email }}</span>.
          </p>
          <div v-if="issues.length" class="mt-6">
            <p class="text-[13px]/5 text-muted">{{ issuesLabel }}</p>
            <ul class="mt-1">
              <li v-for="issue in issues" :key="issue.title">
                <component :is="issue.href ? 'a' : 'span'" :href="issue.href" class="plb-issue flex items-baseline justify-between gap-3 rounded-sm py-1.5 text-sm/5 outline-offset-2 outline-(--ui-text-highlighted) focus-visible:outline-2">
                  <span class="truncate font-medium text-highlighted">{{ issue.title }}</span>
                  <span v-if="issue.detail" class="shrink-0 text-[13px] text-muted tabular-nums">{{ issue.detail }}</span>
                </component>
              </li>
            </ul>
          </div>
        </slot>
        <div class="mt-auto flex items-center justify-between gap-3 border-t border-default pt-4 pb-1">
          <span class="truncate text-[13px]/5 text-muted">{{ chosen?.label ?? title }}</span>
          <UButton :label="undoLabel" size="sm" color="neutral" variant="outline" @click="leave" />
        </div>
      </div>
    </section>
  </Petals>
</template>

<style>
.plb {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -30px rgb(0 0 0 / 0.28);
}

/* Both sides share one cell, so the outline stays put while the rose grows on it */
.plb-side {
  grid-area: 1 / 1;
  min-width: 0;
  transition: opacity 0.25s, visibility 0.25s;
}

.plb-welcome,
.plb[data-on] > form {
  visibility: hidden;
  opacity: 0;
}

.plb[data-on] > .plb-welcome,
.plb:not([data-on]) > form {
  /* Visible at once, or it could not take the focus */
  transition: opacity 0.5s 0.2s, visibility 0s;
}

.plb[data-on] > .plb-welcome {
  visibility: visible;
  opacity: 1;
}

.plb-welcome > * {
  translate: 0 10px;
}

.plb[data-on] > .plb-welcome > * {
  translate: none;
  transition: translate 0.8s 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.plb-issue:is(a):hover > :first-child {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.plb-dot {
  box-shadow: inset 0 0 0 1.5px var(--ui-border-accented);
  transition: box-shadow 0.15s;
}

.plb-row:hover .plb-dot {
  box-shadow: inset 0 0 0 1.5px var(--ui-text-muted);
}

.plb-row :checked + .plb-dot {
  box-shadow: inset 0 0 0 5.5px var(--ui-text-highlighted);
}

.plb-row :focus-visible + .plb-dot {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

.plb-field {
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  transition: box-shadow 0.15s;
}

.plb-field:focus-visible {
  box-shadow: inset 0 0 0 1.5px var(--ui-text-highlighted);
}

.plb-field[aria-invalid] {
  box-shadow: inset 0 0 0 1.5px var(--ui-error);
}

@media (prefers-reduced-motion: reduce) {
  .plb-welcome > * {
    translate: none;
  }
}
</style>
