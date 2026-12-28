<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import Fireworks from '../../effects/fireworks/Fireworks.vue'
import FintechSlideToPay, { type SlideStatus } from './FintechSlideToPay.vue'
import { euro, type Draft } from './data'

const props = defineProps<{ draft: Draft }>()

const emit = defineEmits<{
  back: []
  /** The money has left */
  paid: []
  done: []
}>()

/** Shells against the plum sky, in the app's own colours */
const PALETTE = ['#ffc75a', '#ff7fae', '#c7a5ff', '#ffe9c2']

const status = ref<SlideStatus>('idle')
const paid = computed(() => status.value === 'tick' || status.value === 'done')
const fireworks = useTemplateRef<InstanceType<typeof Fireworks>>('fireworks')
const pad = useTemplateRef<HTMLElement>('pad')
const heading = useTemplateRef<HTMLElement>('heading')

const timers: ReturnType<typeof setTimeout>[] = []
const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))

function pay() {
  if (status.value !== 'idle') return
  status.value = 'busy'
  after(1200, () => {
    status.value = 'tick'
    emit('paid')
    after(180, pop)
    after(720, show)
    after(1500, () => (status.value = 'done'))
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) after(2300, show)
  })
}

/** Money on its way can't be called back */
function onEsc(e: KeyboardEvent) {
  if (status.value !== 'busy') return
  e.preventDefault()
  e.stopPropagation()
}

function pop() {
  const r = pad.value?.getBoundingClientRect()
  if (r) fireworks.value?.trigger({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { preset: 'pop', intensity: 1.6, outline: false })
}

/** The rockets leave from the button's full width, into the whole screen above it */
function show() {
  if (pad.value) fireworks.value?.trigger(undefined, { preset: 'celebrate', intensity: 1.7, target: pad.value, outline: false })
}

onMounted(() => heading.value?.focus({ preventScroll: true }))
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <!-- The effect's canvas is exactly the phone's screen, so shells have all the room above the button -->
  <Fireworks
    ref="fireworks"
    class="ftc size-full"
    style="position: absolute; inset: 0"
    color="#ffc75a"
    :palette="PALETTE"
    :spread="0"
    :data-paid="paid || undefined"
  >
    <section role="dialog" aria-label="Review payment" class="relative size-full bg-default text-default" @keydown.esc="onEsc">
      <div class="ftc-sky absolute inset-0" aria-hidden="true" />

      <div class="relative z-20 flex size-full flex-col px-5 pt-11 pb-9">
        <div class="ftc-fade flex h-11 items-center" :inert="status !== 'idle'">
          <button type="button" class="fta-icon -ml-2" aria-label="Back" @click="emit('back')">
            <UIcon name="i-lucide-chevron-left" class="size-6" />
          </button>
        </div>

        <div class="ftc-hero mt-9 flex flex-col items-center text-center">
          <img :src="draft.person.photo" alt="" class="size-24 rounded-full object-cover">
          <h2 ref="heading" tabindex="-1" class="mt-5 text-[19px]/6 font-medium text-toned outline-none">
            {{ paid ? `${draft.person.name} has your` : `To ${draft.person.full}` }}
          </h2>
          <p class="mt-1 text-[56px]/[64px] font-semibold tracking-[-0.03em] text-highlighted tabular-nums">{{ euro(draft.amount) }}</p>
          <p v-if="draft.note" class="mt-2 max-w-64 text-[17px]/6 text-balance text-muted">{{ draft.note }}</p>
        </div>

        <dl class="ftc-fade mt-auto divide-y divide-default text-[15px]" :aria-hidden="paid || undefined">
          <div class="flex justify-between py-3.5"><dt class="text-muted">From</dt><dd class="font-medium text-highlighted">Everyday account</dd></div>
          <div class="flex justify-between py-3.5"><dt class="text-muted">Arrives</dt><dd class="font-medium text-highlighted">Within seconds</dd></div>
          <div class="flex justify-between py-3.5"><dt class="text-muted">Fee</dt><dd class="font-medium text-highlighted">None</dd></div>
        </dl>

        <div ref="pad" class="mt-5 h-[60px]">
          <FintechSlideToPay :status="status" :label="`Pay ${euro(draft.amount)}`" @confirm="pay" @done="emit('done')" />
        </div>
        <span class="sr-only" role="status">{{ paid ? `Paid. ${draft.person.name} has your ${euro(draft.amount)}.` : status === 'busy' ? 'Paying' : '' }}</span>
      </div>
    </section>
  </Fireworks>
</template>

<style>
/* Night tokens: the effect reads --ui-bg to choose between glowing and solid stars */
.ftc[data-paid] {
  --ui-bg: #22081b;
  --ui-text: #f6e9f0;
  --ui-text-toned: #fff;
  --ui-text-muted: #ecd3e0;
  --ui-text-highlighted: #fff;
}

.ftc section { background: transparent; }
.ftc { background: var(--fta-bg); }
.ftc h2, .ftc p { transition: color 0.35s 0.1s; }

.ftc-sky {
  background: #22081b;
  clip-path: circle(0 at 50% calc(100% - 66px));
}

.ftc[data-paid] .ftc-sky {
  clip-path: circle(140% at 50% calc(100% - 66px));
  transition: clip-path 0.75s cubic-bezier(0.45, 0, 0.2, 1);
}

.ftc-hero { transition: translate 0.8s cubic-bezier(0.3, 0, 0.1, 1); }
.ftc[data-paid] .ftc-hero { translate: 0 72px; text-shadow: 0 0 3px #22081b, 0 0 14px #22081b; }
.ftc-fade { transition: opacity 0.25s; }
.ftc[data-paid] .ftc-fade { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .ftc[data-paid] .ftc-sky, .ftc-hero { transition: none; }
}
</style>
