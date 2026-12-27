<script lang="ts">
export interface ContractParty {
  name: string
  /** Under the name, e.g. the company */
  detail?: string
  /** When this party signed; leave it out while the signature is pending */
  signedAt?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'

const props = withDefaults(defineProps<{
  title: string
  /** Small line above the title, e.g. the contract number */
  reference?: string
  /** The person signing here */
  signer: ContractParty
  /** Everyone else on the contract */
  parties?: ContractParty[]
  /** Label and value pairs with the terms */
  terms?: { label: string, value: string }[]
  /** Any CSS colour for the ink; defaults to the text colour */
  color?: string
  /** Amount of ink in the drop, 0–2 */
  intensity?: number
  /** Locale of the time of signing */
  locale?: string
  signLabel?: string
  pendingLabel?: string
  doneLabel?: string
}>(), {
  reference: undefined,
  parties: () => [],
  terms: () => [],
  color: 'var(--ui-text-highlighted)',
  intensity: 1.6,
  locale: 'en',
  signLabel: 'Click to sign',
  pendingLabel: 'Awaiting signature',
  doneLabel: 'Fully signed',
})

const signed = defineModel<boolean>('signed', { default: false })

const emit = defineEmits<{ sign: [at: Date] }>()

defineSlots<{
  /** Body text of the contract, above the terms */
  default?: () => unknown
}>()

const id = useId()
const ink = useTemplateRef<InstanceType<typeof InkSmoke>>('ink')
const box = useTemplateRef<HTMLElement>('box')
const at = ref<Date>()
/** Where the drop fell, in px on the signature field */
const origin = ref<{ x: number, y: number }>()

const count = computed(() => props.parties.filter(p => p.signedAt).length + (signed.value ? 1 : 0))
const total = computed(() => props.parties.length + 1)
/** The status waits until the signature shows */
const settled = ref(signed.value)
const done = computed(() => settled.value && count.value === total.value)
const time = computed(() => at.value
  ? new Intl.DateTimeFormat(props.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(at.value)
  : props.signer.signedAt)

async function sign(e: MouseEvent) {
  const el = box.value
  if (!el || signed.value) return
  const rect = el.getBoundingClientRect()
  // A key press has no position: the drop then falls where a pen would start
  const x = e.detail ? e.clientX : rect.left + rect.width * 0.42
  const y = e.detail ? e.clientY : rect.top + rect.height * 0.5
  origin.value = { x: x - rect.left, y: y - rect.top }
  at.value = new Date()
  signed.value = true
  ink.value?.trigger({ x, y }, { preset: 'drop' })
  emit('sign', at.value)
  await nextTick()
  el.focus({ preventScroll: true })
}

let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

watch(signed, (on) => {
  clearTimeout(timer)
  if (on) {
    const wait = origin.value && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 1300 : 0
    timer = setTimeout(() => (settled.value = true), wait)
    return
  }
  settled.value = false
  at.value = undefined
  origin.value = undefined
})
</script>

<template>
  <article class="isb w-full max-w-128 rounded-lg px-5 pt-6 pb-5 min-[560px]:px-9 min-[560px]:pt-9 min-[560px]:pb-7" :aria-labelledby="`${id}-title`">
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <p class="text-xs/5 text-muted tabular-nums">
        {{ reference }}
      </p>
      <span class="isb-status flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-2.5 pl-2 text-xs font-medium" :data-done="done || undefined">
        <UIcon :name="done ? 'i-lucide-check' : 'i-lucide-pen-line'" class="size-3.5" />
        {{ done ? doneLabel : pendingLabel }}
      </span>
      <h3 :id="`${id}-title`" class="w-full text-xl/7 font-semibold tracking-tight text-balance text-highlighted">
        {{ title }}
      </h3>
    </header>

    <div v-if="$slots.default" class="mt-4 text-sm/6 text-pretty text-default">
      <slot />
    </div>

    <dl v-if="terms.length" class="mt-5 divide-y divide-default border-y border-default text-sm">
      <div v-for="row in terms" :key="row.label" class="flex justify-between gap-4 py-2.5">
        <dt class="text-muted">
          {{ row.label }}
        </dt>
        <dd class="text-right text-highlighted tabular-nums">
          {{ row.value }}
        </dd>
      </div>
    </dl>

    <div class="mt-7 grid gap-x-8 gap-y-6 min-[480px]:grid-cols-2">
      <div v-for="p in parties" :key="p.name">
        <div class="isb-field relative flex h-20 items-end">
          <span v-if="p.signedAt" class="isb-script" :style="{ '--isb-n': p.name.length }" role="img" :aria-label="`Signature of ${p.name}`">{{ p.name }}</span>
        </div>
        <p class="mt-2.5 text-sm/5 font-medium text-highlighted">
          {{ p.name }}
        </p>
        <p class="text-xs/5 text-muted">
          {{ p.detail }}<template v-if="p.detail && p.signedAt"> · </template>{{ p.signedAt }}
        </p>
      </div>

      <div>
        <InkSmoke ref="ink" :color="color" :intensity="intensity" :spread="124" class="w-full align-top">
          <div ref="box" class="isb-field relative h-20 w-full outline-none" :data-open="!signed || undefined" tabindex="-1" :aria-label="signed ? `Signed by ${signer.name}` : undefined" :role="signed ? 'img' : undefined">
            <span
              v-if="signed"
              class="isb-script absolute bottom-0 left-0 z-20"
              :class="origin && 'isb-emerge'"
              :style="{ '--isb-n': signer.name.length, '--isb-x': `${origin?.x ?? 0}px`, '--isb-y': `${origin?.y ?? 0}px` }"
              aria-hidden="true"
            >{{ signer.name }}</span>
            <button
              v-else
              type="button"
              class="isb-sign absolute inset-0 flex cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium text-highlighted outline-offset-2 outline-primary focus-visible:outline-2"
              @click="sign"
            >
              <UIcon name="i-lucide-pen-line" class="size-4" />
              {{ signLabel }}
            </button>
          </div>
        </InkSmoke>
        <p class="relative z-20 mt-2.5 text-sm/5 font-medium text-highlighted">
          {{ signer.name }}
        </p>
        <p class="relative z-20 text-xs/5 text-muted">
          {{ signer.detail }}<template v-if="signer.detail && signed && time"> · </template><template v-if="signed">
            {{ time }}
          </template>
        </p>
      </div>
    </div>

    <p class="sr-only" role="status">
      {{ signed ? `Signed. ${count} of ${total} signatures. ${done ? doneLabel : ''}` : '' }}
    </p>
  </article>
</template>

<style>
@property --isb-r {
  syntax: '<length>';
  inherits: false;
  initial-value: 0px;
}

.isb {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -24px rgb(0 0 0 / 0.2);
}

.dark .isb {
  background: color-mix(in oklab, var(--ui-bg-elevated), var(--ui-bg) 45%);
}

.isb-field {
  container-type: inline-size;
}

.isb-field::after {
  content: '';
  position: absolute;
  inset: auto 0 0;
  border-bottom: 1px solid var(--ui-border-accented);
}

.isb-field[data-open]::after {
  opacity: 0;
}

.isb-script {
  color: var(--ui-text-highlighted);
  font-family: 'Mrs Saint Delafield', 'Snell Roundhand', 'Segoe Script', cursive;
  /* Long names shrink to the width of the line */
  font-size: min(52px, 100cqw / (var(--isb-n) * 0.37));
  line-height: 1;
  white-space: nowrap;
  translate: 0 0.2em;
}

.isb-sign {
  border: 1.5px dashed var(--ui-border-accented);
  background: var(--ui-bg-muted);
  transition: background-color 0.2s, border-color 0.2s;
}

.dark .isb-sign {
  background: color-mix(in oklab, var(--ui-bg-elevated), transparent 40%);
}

.isb-sign:hover {
  border-color: var(--ui-text-dimmed);
  background: var(--ui-bg-elevated);
}

.isb-status {
  color: var(--ui-text-muted);
  background: var(--ui-bg-elevated);
  transition: color 0.4s, background-color 0.4s;
}

.isb-status[data-done] {
  color: var(--ui-success);
  background: color-mix(in oklab, var(--ui-success) 12%, transparent);
}

/* The signature is left behind where the ink opens up */
.isb-emerge {
  mask-image: radial-gradient(circle at var(--isb-x) var(--isb-y), #000 calc(var(--isb-r) - 50px), transparent var(--isb-r));
  animation: isb-emerge 1.5s 0.3s cubic-bezier(0.3, 0.1, 0.4, 1) both;
}

@keyframes isb-emerge {
  from { --isb-r: 0px; }
  to { --isb-r: 420px; }
}

@media (prefers-reduced-motion: reduce) {
  .isb-emerge {
    mask-image: none;
    animation: none;
  }

  .isb-status {
    transition: none;
  }
}
</style>
