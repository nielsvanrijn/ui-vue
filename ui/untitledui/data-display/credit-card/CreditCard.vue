<script lang="ts">
export type CreditCardType
  = | 'transparent' | 'transparent-gradient' | 'brand-dark' | 'brand-light' | 'gray-dark' | 'gray-light'
    | 'transparent-strip' | 'gray-strip' | 'gradient-strip' | 'salmon-strip'
    | 'gray-strip-vertical' | 'gradient-strip-vertical' | 'salmon-strip-vertical'

const WIDTH = 316
const HEIGHT = 190
const COLOR_LOGO: CreditCardType[] = ['brand-dark', 'brand-light', 'gray-dark', 'gray-light']
</script>

<script setup lang="ts">
import { computed } from 'vue'

export interface CreditCardProps {
  company?: string
  cardNumber?: string
  /** Shown in capitals */
  cardHolder?: string
  cardExpiration?: string
  type?: CreditCardType
  /** Rendered width in px; the 316 × 190 card scales to it */
  width?: number
}

const props = withDefaults(defineProps<CreditCardProps>(), {
  company: 'Untitled.',
  cardNumber: '1234 1234 1234 1234',
  cardHolder: 'OLIVIA RHYE',
  cardExpiration: '06/28',
  type: 'brand-dark',
  width: undefined,
})

const scale = computed(() => (props.width ? props.width / WIDTH : 1))
const strip = computed(() => (props.type.endsWith('-strip-vertical') ? 'vertical' : props.type.endsWith('-strip') ? 'horizontal' : null))
</script>

<template>
  <div class="relative flex" :style="{ width: `${WIDTH * scale}px`, height: `${HEIGHT * scale}px` }">
    <div
      class="ucc absolute top-0 left-0 flex origin-top-left flex-col justify-between overflow-hidden rounded-2xl p-4"
      :data-type="type"
      :style="{ width: `${WIDTH}px`, height: `${HEIGHT}px`, transform: `scale(${scale})` }"
    >
      <div v-if="strip === 'horizontal'" class="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-1/2 bg-(--ui-color-neutral-800)" />
      <div v-else-if="strip === 'vertical'" class="pointer-events-none absolute inset-y-0 right-22 left-0 z-0 bg-(--ui-color-neutral-800)" />
      <div v-if="type === 'transparent-gradient'" class="absolute -top-4 -left-4 grid grid-cols-2 blur-3xl">
        <div class="size-20 rounded-tl-full bg-pink-500 opacity-30" />
        <div class="size-20 rounded-tr-full bg-orange-500 opacity-50" />
        <div class="size-20 rounded-bl-full bg-blue-500 opacity-30" />
        <div class="size-20 rounded-br-full bg-green-500 opacity-30" />
      </div>

      <div class="relative flex items-start justify-between px-1 pt-1">
        <div class="ucc-company text-md leading-[normal] font-semibold">{{ company }}</div>
        <UIcon name="i-lucide-nfc" class="ucc-paypass size-6" />
      </div>

      <div class="relative flex items-end justify-between gap-3">
        <div class="flex min-w-0 flex-col gap-2">
          <div class="flex items-end gap-1">
            <p class="ucc-footer text-xs leading-snug font-semibold tracking-[0.6px] break-words uppercase">{{ cardHolder }}</p>
            <p class="ucc-footer ml-auto text-right text-xs leading-[normal] font-semibold tracking-[0.6px] tabular-nums">{{ cardExpiration }}</p>
          </div>
          <div class="ucc-footer text-md leading-[normal] font-semibold tracking-[1px] tabular-nums">
            {{ cardNumber }}<span class="pointer-events-none invisible inline-block w-0 max-w-0 opacity-0">1</span>
          </div>
        </div>

        <div class="ucc-logo flex h-8 w-11.5 shrink-0 items-center justify-center rounded">
          <UIcon v-if="COLOR_LOGO.includes(type)" name="i-selfhst-mastercard" class="size-[30px]" />
          <UIcon v-else name="i-selfhst-mastercard-light" class="size-[30px] opacity-60" />
        </div>
      </div>
    </div>
  </div>
</template>

<style>
/* Raw palette steps, not semantic ones: a card looks the same in light and dark mode */
.ucc {
  --ucc-company: #fff;
  --ucc-footer: #fff;
  --ucc-paypass: #fff;
  --ucc-logo: rgb(255 255 255 / 0.1);
  --ucc-ring: rgb(255 255 255 / 0.3);
}
.ucc::before {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px var(--ucc-ring);
  mask-image: linear-gradient(135deg, #000, rgb(255 255 255 / 0.2));
}
.ucc-company { color: var(--ucc-company); }
.ucc-footer { color: var(--ucc-footer); }
.ucc-paypass { color: var(--ucc-paypass); --icon-stroke: 2.5; }
.ucc-logo { background: var(--ucc-logo); }

.ucc[data-type^="transparent"] {
  background: linear-gradient(to bottom right, rgb(255 255 255 / 0.3), transparent), rgb(0 0 0 / 0.1);
  backdrop-filter: blur(6px);
}
.ucc[data-type="transparent-strip"] { background: linear-gradient(to bottom right, rgb(255 255 255 / 0.3), transparent); }
.ucc[data-type="brand-dark"] { background: linear-gradient(to top right, var(--ui-color-primary-900), var(--ui-color-primary-700)); }
.ucc[data-type="gray-dark"] { background: linear-gradient(to top right, var(--ui-color-neutral-900), var(--ui-color-neutral-700)); }
.ucc[data-type="brand-light"] { background: var(--ui-color-primary-100); }
.ucc[data-type="gray-light"],
.ucc[data-type="gray-strip"] { background: var(--ui-color-neutral-100); }
.ucc[data-type="gray-strip-vertical"] { background: linear-gradient(to bottom right, rgb(255 255 255 / 0.3), transparent); }
.ucc[data-type="gradient-strip"] { background: linear-gradient(#a5c0ee, #fbc5ec); }
.ucc[data-type="gradient-strip-vertical"] { background: linear-gradient(#fbc2eb, #a18cd1); }
.ucc[data-type="salmon-strip"],
.ucc[data-type="salmon-strip-vertical"] { background: #f4d9d0; }

.ucc[data-type="brand-light"],
.ucc[data-type="gray-light"] {
  --ucc-company: var(--ui-color-neutral-700);
  --ucc-footer: var(--ui-color-neutral-700);
  --ucc-logo: #fff;
  --ucc-ring: rgb(0 0 0 / 0.1);
}
.ucc[data-type="gray-light"] { --ucc-paypass: var(--ui-color-neutral-400); }
.ucc[data-type="gray-strip"],
.ucc[data-type="salmon-strip"] { --ucc-company: var(--ui-color-neutral-700); }
.ucc[data-type="gray-strip"],
.ucc[data-type="gray-strip-vertical"] { --ucc-paypass: var(--ui-color-neutral-400); }
</style>
