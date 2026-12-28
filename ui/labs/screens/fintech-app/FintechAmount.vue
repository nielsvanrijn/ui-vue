<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { CONTACTS, euro, type Draft, type Person } from './data'

const props = defineProps<{
  kind: 'send' | 'request'
  /** What can be sent */
  balance: number
  /** Coming back from the review */
  draft?: Draft
}>()

const emit = defineEmits<{ close: [], next: [draft: Draft] }>()

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del']

const person = ref<Person>(props.draft?.person ?? CONTACTS[0]!)
const text = ref(props.draft ? String(props.draft.amount) : '')
const note = ref(props.draft?.note ?? '')
const field = useTemplateRef<HTMLInputElement>('field')

const amount = computed(() => Math.round(Number(text.value || 0) * 100) / 100)
const over = computed(() => props.kind === 'send' && amount.value > props.balance)
const ready = computed(() => amount.value > 0 && !over.value)
// Digits share one width, the point is narrower
const width = computed(() => `${[...(text.value || '0')].reduce((w, c) => w + (c === '.' ? 0.42 : 1), 0.08)}ch`)

function set(value: string) {
  const next = value.replace(',', '.').replace(/^0+(?=\d)/, '').replace(/^\./, '0.')
  if (/^\d{0,5}(\.\d{0,2})?$/.test(next)) text.value = next
  if (field.value) field.value.value = text.value
}

function press(key: string) {
  set(key === 'del' ? text.value.slice(0, -1) : text.value + key)
}

function submit() {
  if (ready.value) emit('next', { kind: props.kind, person: person.value, amount: amount.value, note: note.value.trim() })
}

onMounted(() => field.value?.focus({ preventScroll: true }))
</script>

<template>
  <form role="dialog" :aria-label="kind === 'send' ? 'Send money' : 'Request money'" class="absolute inset-0 flex flex-col bg-default px-5 pt-11 pb-9" @submit.prevent="submit">
    <div class="flex h-11 shrink-0 items-center justify-between">
      <h2 class="text-[22px]/7 font-semibold tracking-[-0.01em] text-highlighted">{{ kind === 'send' ? 'Send money' : 'Request money' }}</h2>
      <button type="button" class="fta-icon -mr-2" aria-label="Close" @click="emit('close')">
        <UIcon name="i-lucide-x" class="size-6" />
      </button>
    </div>

    <fieldset class="mt-4 shrink-0">
      <legend class="sr-only">{{ kind === 'send' ? 'To' : 'From' }}</legend>
      <div class="flex justify-between">
        <label v-for="p in CONTACTS" :key="p.id" class="fta-who flex w-16 cursor-pointer flex-col items-center gap-1.5 text-[13px]/4 text-muted">
          <input v-model="person" type="radio" name="fta-person" :value="p" class="sr-only" :aria-label="p.full">
          <img :src="p.photo" alt="" class="size-14 rounded-full object-cover">
          <span>{{ p.name }}</span>
        </label>
      </div>
    </fieldset>

    <div class="flex min-h-0 flex-1 flex-col items-center justify-center">
      <label class="flex cursor-text items-baseline font-semibold tracking-[-0.03em] tabular-nums" :class="[text ? 'text-highlighted' : 'text-dimmed', text.length > 6 ? 'text-[50px]/[72px]' : 'text-[64px]/[72px]']">
        <span aria-hidden="true">€</span>
        <!-- The keypad below stands in for the system keyboard -->
        <input
          ref="field"
          :value="text"
          inputmode="none"
          autocomplete="off"
          placeholder="0"
          aria-label="Amount in euros"
          aria-describedby="fta-amount-hint"
          :aria-invalid="over || undefined"
          class="fta-amount min-w-0 bg-transparent p-0 outline-none placeholder:text-dimmed"
          :style="{ width }"
          @input="set(($event.target as HTMLInputElement).value)"
        >
      </label>
      <p id="fta-amount-hint" class="mt-1 text-[15px]/5" :class="over ? 'text-error' : 'text-muted'">
        {{ over ? `${euro(amount - balance)} more than you have` : kind === 'send' ? `${euro(balance)} available` : `${person.name} gets a request to pay` }}
      </p>
    </div>

    <input
      v-model="note"
      maxlength="40"
      placeholder="What’s it for?"
      aria-label="What’s it for?"
      autocomplete="off"
      class="h-12 shrink-0 rounded-2xl bg-elevated px-4 text-center text-base text-highlighted outline-primary placeholder:text-muted focus-visible:outline-2"
    >

    <div class="mt-3 grid shrink-0 grid-cols-3">
      <button
        v-for="key in KEYS"
        :key="key"
        type="button"
        class="fta-key grid h-[54px] place-items-center rounded-2xl text-[26px] font-medium text-highlighted tabular-nums"
        :aria-label="key === 'del' ? 'Delete last digit' : key === '.' ? 'Decimal point' : undefined"
        @pointerdown.prevent
        @click="press(key)"
      >
        <UIcon v-if="key === 'del'" name="i-lucide-delete" class="size-6.5" />
        <template v-else>{{ key }}</template>
      </button>
    </div>

    <button type="submit" class="fta-main mt-3 h-[56px] shrink-0" :disabled="!ready">
      {{ kind === 'send' ? 'Continue' : amount ? `Request ${euro(amount)}` : 'Request' }}
    </button>
  </form>
</template>

<style>
.fta-who img {
  outline: 2.5px solid transparent;
  outline-offset: 2.5px;
  transition: outline-color 0.15s;
}
.fta-who:has(:checked) { color: var(--ui-text-highlighted); font-weight: 600; }
.fta-who:has(:checked) img { outline-color: var(--ui-primary); }
.fta-who:has(:focus-visible) span { text-decoration: underline; text-underline-offset: 3px; }
.fta-amount { caret-color: var(--ui-primary); letter-spacing: inherit; }
.fta-key { transition: background-color 0.25s; }
.fta-key:hover { background: var(--ui-bg-muted); }
.fta-key:active { background: var(--ui-bg-accented); transition-duration: 0s; }
</style>
