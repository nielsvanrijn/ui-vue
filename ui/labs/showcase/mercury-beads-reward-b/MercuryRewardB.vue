<script lang="ts">
import type { LiquidName } from '../../effects/mercury-beads/liquids'

type RewardStatus = 'closed' | 'opening' | 'open' | 'error'
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import MercuryBeads from '../../effects/mercury-beads/MercuryBeads.vue'

const props = withDefaults(defineProps<{
  /** The reward in a few characters, e.g. €10 */
  value: string
  /** What it is for, e.g. off your next order */
  title: string
  /** Under the code, e.g. how long it is valid */
  note?: string
  /** Fetches the code on the first press; rejecting keeps the reward closed and shows the error */
  claim: () => Promise<string>
  label?: string
  copyLabel?: string
  copiedLabel?: string
  errorText?: string
  liquid?: LiquidName
}>(), {
  note: undefined,
  label: 'Open',
  copyLabel: 'Copy',
  copiedLabel: 'Copied',
  errorText: 'This could not be opened. Please try again.',
  liquid: 'copper',
})

/** The code; set it for a reward that was opened before */
const code = defineModel<string>('code')

const emit = defineEmits<{
  opened: [code: string]
  copied: [code: string]
  error: [reason: unknown]
}>()

const metal = useTemplateRef<InstanceType<typeof MercuryBeads>>('metal')
const coupon = useTemplateRef<HTMLButtonElement>('coupon')
const copier = useTemplateRef<HTMLButtonElement>('copier')
const line = useTemplateRef<HTMLElement>('line')

const status = ref<RewardStatus>(code.value ? 'open' : 'closed')
/** Opened just now, so the code may come in */
const fresh = ref(false)
const copied = ref(false)
const said = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let gone = false

onBeforeUnmount(() => {
  gone = true
  clearTimeout(timer)
})

const originOf = (e: MouseEvent) => e.detail ? { x: e.clientX, y: e.clientY } : undefined

async function open(e: MouseEvent) {
  if (status.value === 'opening') return
  const from = originOf(e)
  status.value = 'opening'
  let got: string
  try {
    got = await props.claim()
  }
  catch (reason) {
    if (gone) return
    status.value = 'error'
    emit('error', reason)
    return
  }
  if (gone) return
  const focused = document.activeElement === coupon.value
  // Breaks while the coupon is still there; its metal then runs together in the copy button
  metal.value?.trigger(from, { preset: 'grand', count: 13 })
  code.value = got
  fresh.value = true
  status.value = 'open'
  said.value = `${props.value} ${props.title}. Your code is ${got}`
  emit('opened', got)
  await nextTick()
  if (focused) copier.value?.focus({ preventScroll: true })
}

async function copy(e: MouseEvent) {
  if (!code.value) return
  metal.value?.trigger(originOf(e), { preset: 'light' })
  clearTimeout(timer)
  try {
    await navigator.clipboard.writeText(code.value)
  }
  catch {
    // Without access to the clipboard the code is at least ready to be copied by hand
    if (line.value) getSelection()?.selectAllChildren(line.value)
    said.value = 'The code is selected, copy it with your keyboard'
    return
  }
  if (gone) return
  copied.value = true
  said.value = `${code.value} copied`
  emit('copied', code.value)
  timer = setTimeout(() => copied.value = false, 2200)
}
</script>

<template>
  <section class="w-full" :aria-label="`${value} ${title}`">
    <div class="mrb relative h-44 rounded-[28px]" :class="{ 'mrb-open': status === 'open' }">
      <div v-if="status === 'open'" class="absolute inset-0 flex flex-col justify-between p-6" :class="{ 'mrb-fresh': fresh }">
        <p class="text-sm/5 text-muted"><span class="font-medium text-highlighted">{{ value }}</span> {{ title }}</p>
        <div class="pr-28">
          <p ref="line" class="mrb-code font-semibold tracking-tight whitespace-nowrap text-highlighted">{{ code }}</p>
          <p v-if="note" class="mt-1 text-sm/5 text-muted">{{ note }}</p>
        </div>
      </div>

      <MercuryBeads ref="metal" :liquid="liquid" press="dent" preset="grand" :count="13" appear target="[data-mbd]" class="mrb-metal absolute! inset-0">
        <button
          v-if="status === 'open'"
          ref="copier"
          type="button"
          data-mbd
          class="absolute right-6 bottom-6 h-12 w-24 cursor-pointer rounded-full text-[15px] font-semibold"
          :aria-label="copied ? undefined : `${copyLabel} code ${code}`"
          @click="copy"
        >
          {{ copied ? copiedLabel : copyLabel }}
        </button>
        <button
          v-else
          ref="coupon"
          type="button"
          data-mbd
          class="absolute inset-0 flex cursor-pointer flex-col justify-between rounded-[28px] p-6 text-left"
          :aria-busy="status === 'opening'"
          @click="open"
        >
          <span class="text-[52px]/12 font-semibold tracking-tighter">{{ value }}</span>
          <span class="flex w-full items-end justify-between gap-4">
            <span class="text-[17px]/6 font-medium">{{ title }}</span>
            <span class="text-[15px]/6 font-semibold">{{ status === 'opening' ? 'Opening' : label }}</span>
          </span>
        </button>
      </MercuryBeads>
    </div>
    <p v-if="status === 'error'" class="mt-4 text-sm/5 text-error" role="alert">{{ errorText }}</p>
    <p class="sr-only" role="status">{{ said }}</p>
  </section>
</template>

<style>
.mrb {
  container-type: inline-size;
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 60%);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
}

.mrb-metal {
  pointer-events: none;
}

.mrb-metal > button {
  pointer-events: auto;
}

.mrb-code {
  font-size: clamp(22px, 8.4cqi, 32px);
  line-height: 40px;
}

.mrb-fresh {
  animation: mrb-in 0.5s 0.1s backwards;
}

@keyframes mrb-in {
  from { opacity: 0; }
}
</style>
