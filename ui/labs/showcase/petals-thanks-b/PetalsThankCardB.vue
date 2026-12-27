<script lang="ts">
/** The cover is well on its way before the rose starts to climb */
const LIFT = 420
/** From the gust until the last petals come down */
const AFTER_GUST = 1500
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import Petals from '../../effects/petals/Petals.vue'
import type { PetalsEngine } from '../../effects/petals/Petals.vue'

const props = withDefaults(defineProps<{
  /** Who says thank you */
  from: string
  /** Second line under the name, e.g. their team */
  role?: string
  /** Image; without one the initials are shown */
  avatar?: string
  /** Who it is for */
  to?: string
  message?: string
  /** Printed on the cover */
  title?: string
  openLabel?: string
  replyLabel?: string
  repliedLabel?: string
  /** Open at first, when `open` isn't bound */
  defaultOpen?: boolean
  engine?: PetalsEngine | 'random'
  /** Any CSS colour for the flowers */
  color?: string
  /** Any CSS colour for the cover; its text is white */
  cover?: string
}>(), {
  role: undefined,
  avatar: undefined,
  to: undefined,
  message: undefined,
  title: 'Thank you',
  openLabel: 'Open card',
  replyLabel: 'Send some back',
  repliedLabel: 'On their way',
  defaultOpen: false,
  engine: 'rose',
  color: undefined,
  cover: '#23463a',
})

const model = defineModel<boolean | undefined>('open', { default: undefined })
/** The petals went back to the sender */
const replied = defineModel<boolean>('replied', { default: false })
const emit = defineEmits<{ reply: [] }>()

defineSlots<{
  /** The message inside */
  default?: () => unknown
  /** Replaces the art on the cover */
  cover?: () => unknown
}>()

const id = useId()
const petals = useTemplateRef<InstanceType<typeof Petals>>('petals')
/** Its own air, so the end of the gust doesn't lift what comes to rest */
const rest = useTemplateRef<InstanceType<typeof Petals>>('rest')
const page = useTemplateRef<HTMLElement>('page')
const face = useTemplateRef<HTMLButtonElement>('face')

const flower = ref<PetalsEngine>('rose')
const open = ref(model.value ?? props.defaultOpen)
watch(model, v => v !== undefined && (open.value = v))

let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))
function later(ms: number, run: () => void) {
  clearTimeout(timer)
  timer = setTimeout(run, ms)
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(w => w[0]).join('')

function toggle(on: boolean) {
  open.value = on
  model.value = on
  nextTick(() => (on ? page.value : face.value)?.focus({ preventScroll: true }))
}

async function bloom(origin?: { x: number, y: number }) {
  flower.value = props.engine === 'random' ? (Math.random() < 0.5 ? 'blossom' : 'rose') : props.engine
  await nextTick()
  petals.value?.trigger(origin, { preset: 'bloom', hold: true })
}

let press: { x: number, y: number } | undefined
function onCover(e: MouseEvent) {
  // Keyboard clicks carry no position
  press = e.detail ? { x: e.clientX, y: e.clientY } : undefined
  toggle(true)
}

watch(open, (on) => {
  if (on) {
    const origin = press
    press = undefined
    if (!replied.value) later(LIFT, () => bloom(origin))
  }
  else {
    clearTimeout(timer)
    petals.value?.release()
  }
})

function reply() {
  if (replied.value) return
  replied.value = true
  emit('reply')
  petals.value?.trigger(undefined, { preset: 'scatter' })
  later(AFTER_GUST, () => rest.value?.trigger(undefined, { preset: 'settle' }))
}

onMounted(() => {
  if (open.value && !replied.value) bloom()
})
</script>

<template>
  <Petals ref="rest" :engine="flower" :color="color" target=".ptb" class="w-full">
    <Petals ref="petals" :engine="flower" :color="color" :spread="140" class="w-full">
      <article class="ptb relative w-full rounded-2xl" :class="{ 'ptb-open': open }" :style="{ '--ptb-cover': cover }">
        <div
          :id="`${id}-page`"
          ref="page"
          class="ptb-page flex min-h-76 w-full flex-col rounded-2xl border border-default p-6 outline-none sm:p-7"
          tabindex="-1"
          :inert="!open || undefined"
          :aria-label="`Card from ${from}`"
          role="group"
        >
          <p v-if="to" class="text-sm/5 text-muted">For {{ to }}</p>
          <div class="mt-2.5 text-[17px]/[1.55] text-pretty text-highlighted">
            <slot>{{ message }}</slot>
          </div>
          <div class="mt-auto flex items-center gap-3 pt-6">
            <img v-if="avatar" :src="avatar" alt="" class="size-10 shrink-0 rounded-full object-cover">
            <span v-else class="ptb-face grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold" aria-hidden="true">{{ initials(from) }}</span>
            <div class="min-w-0">
              <p class="truncate text-sm/5 font-medium text-highlighted">{{ from }}</p>
              <p v-if="role" class="truncate text-[13px]/5 text-muted">{{ role }}</p>
            </div>
          </div>
          <div class="mt-5 flex items-center gap-1.5">
            <UButton
              :label="replied ? repliedLabel : replyLabel"
              :icon="replied ? 'i-lucide-check' : undefined"
              color="neutral"
              :variant="replied ? 'soft' : 'solid'"
              :aria-disabled="replied || undefined"
              class="rounded-full px-3.5"
              :class="replied && 'cursor-default'"
              @click="reply"
            />
            <UButton label="Close" color="neutral" variant="ghost" class="rounded-full px-3.5" @click="toggle(false)" />
          </div>
        </div>

        <button
          ref="face"
          type="button"
          class="ptb-cover absolute inset-0 flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl p-6 text-left text-white outline-offset-3 outline-(--ui-text-highlighted) focus-visible:outline-2 sm:p-7"
          :inert="open || undefined"
          :aria-expanded="open"
          :aria-controls="`${id}-page`"
          @click="onCover"
        >
          <slot name="cover">
            <span class="max-w-[5ch] text-[56px]/[0.98] font-semibold tracking-[-0.045em]">{{ title }}</span>
          </slot>
          <span class="flex items-end justify-between gap-4 text-sm/5">
            <span class="min-w-0">
              <span class="block text-white/70">From</span>
              <span class="block truncate font-medium">{{ from }}</span>
            </span>
            <span class="ptb-hint flex h-9 shrink-0 items-center rounded-full px-3.5 font-medium">{{ openLabel }}</span>
          </span>
        </button>
      </article>
    </Petals>
  </Petals>
</template>

<style>
.ptb {
  perspective: 1500px;
}

.ptb-page {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -28px rgb(0 0 0 / 0.3);
}

.ptb-page > * {
  opacity: 0;
  translate: 0 8px;
  transition: opacity 0.2s, translate 0s 0.3s;
}

.ptb-open .ptb-page > * {
  opacity: 1;
  translate: none;
  transition: opacity 0.6s 0.35s, translate 0.8s 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.ptb-open .ptb-page > :nth-last-child(-n + 2) {
  transition-delay: 0.55s;
}

.ptb-face {
  color: #234a3d;
  background: #cfe3d8;
}

/* A fold along the left and a soft fall of light over the board */
.ptb-cover {
  background:
    linear-gradient(90deg, rgb(0 0 0 / 0.2), transparent 9px, rgb(255 255 255 / 0.08) 11px, transparent 15px),
    linear-gradient(115deg, rgb(255 255 255 / 0.09), transparent 55%),
    var(--ptb-cover);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.12), 0 24px 48px -26px rgb(0 0 0 / 0.5);
  transform-origin: left;
  transition: transform 0.9s cubic-bezier(0.5, 0, 0.2, 1), opacity 0.25s 0.42s, visibility 0s 0.9s;
}

.ptb-hint {
  background: rgb(255 255 255 / 0.14);
  transition: background-color 0.2s;
}

.ptb-open .ptb-cover {
  visibility: hidden;
  opacity: 0;
  transform: rotateY(-118deg);
}

.ptb:not(.ptb-open) .ptb-cover {
  transition: transform 0.8s cubic-bezier(0.3, 0, 0.2, 1), opacity 0.2s 0.1s, visibility 0s;
}

@media (hover: hover) {
  .ptb:not(.ptb-open) .ptb-cover:hover {
    transform: rotateY(-9deg);
  }

  .ptb-cover:hover .ptb-hint {
    background: rgb(255 255 255 / 0.24);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ptb .ptb-cover,
  .ptb:not(.ptb-open) .ptb-cover,
  .ptb:not(.ptb-open) .ptb-cover:hover {
    transform: none;
    transition: opacity 0.3s, visibility 0.3s;
  }

  .ptb .ptb-page > * {
    translate: none;
  }
}
</style>
