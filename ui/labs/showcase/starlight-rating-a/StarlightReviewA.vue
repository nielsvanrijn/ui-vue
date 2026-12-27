<script lang="ts">
export interface StarlightReview {
  rating: number
  comment: string
}

const STAR = 'M12 3.1l2.75 5.58 6.15.9-4.45 4.33 1.05 6.13L12 17.15l-5.5 2.89 1.05-6.13L3.1 9.58l6.15-.9z'
/** Time between two stars lighting up, in ms */
const STEP = 65
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import Starlight from '../../effects/starlight/Starlight.vue'

const props = withDefaults(defineProps<{
  title?: string
  /** Shown under the title until a star is chosen */
  hint?: string
  /** One word or phrase per star, lowest first; shown while hovering and once rated */
  labels?: string[]
  /** Comment placeholder before rating */
  placeholder?: string
  /** Comment placeholder per rating, lowest first */
  prompts?: string[]
  commentLabel?: string
  maxlength?: number
  submitLabel?: string
  /** Shows the review as sent and locks it; the parent sets it once the review is saved */
  submitted?: boolean
  submittedLabel?: string
  loading?: boolean
  disabled?: boolean
  /** Any CSS colour for the dust; defaults to starlight gold */
  color?: string
}>(), {
  title: 'How was it?',
  hint: 'Tap a star to rate',
  labels: () => ['Not for me', 'Could be better', 'It was okay', 'Really good', 'Out of this world'],
  placeholder: 'Add a few words (optional)',
  prompts: () => ['What went wrong?', 'What should we fix first?', 'What would have made it great?', 'What did you like most?', 'Tell us the best part!'],
  commentLabel: 'Your review',
  maxlength: 280,
  submitLabel: 'Post review',
  submitted: false,
  submittedLabel: 'Thanks for your review',
  loading: false,
  disabled: false,
  color: undefined,
})

const rating = defineModel<number>({ default: 0 })
const comment = defineModel<string>('comment', { default: '' })

const emit = defineEmits<{
  /** A star was chosen */
  rate: [rating: number]
  submit: [review: StarlightReview]
}>()

defineSlots<{
  /** Above the title, e.g. a photo or avatar of what is being rated */
  media?: () => unknown
  title?: () => unknown
}>()

const name = useId()
const light = useTemplateRef<InstanceType<typeof Starlight>>('light')
const card = useTemplateRef<HTMLElement>('card')
const field = useTemplateRef<HTMLElement>('field')
const stars = useTemplateRef<HTMLElement[]>('stars')

const count = computed(() => props.labels.length)
const hovered = ref(0)
/** Restarts the pop of the stars on every new rating */
const run = ref(0)
const locked = computed(() => props.disabled || props.submitted || props.loading)
const shown = computed(() => hovered.value || rating.value)
const word = computed(() => props.labels[shown.value - 1] ?? props.hint)

let timers: ReturnType<typeof setTimeout>[] = []
function stopTimers() {
  timers.forEach(clearTimeout)
  timers = []
}
onBeforeUnmount(stopTimers)

function centreOf(value: number) {
  const box = stars.value?.[value - 1]?.getBoundingClientRect()
  return box && { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

function rate(value: number) {
  hovered.value = 0
  rating.value = value
  run.value++
  emit('rate', value)
  celebrate(value)
}

// The dust falls on the comment field; only a full score leaves the card and lands on its top edge
function celebrate(value: number) {
  stopTimers()
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const full = value === count.value
  for (let i = calm ? value : 1; i <= value; i++) {
    timers.push(setTimeout(() => {
      light.value?.trigger(centreOf(i), { preset: 'twinkle', target: field.value ?? undefined, intensity: i === value ? 1.1 : 0.4 })
    }, calm ? 0 : (i - 1) * STEP))
  }
  if (full) {
    timers.push(setTimeout(() => {
      light.value?.trigger(centreOf(value), { preset: 'wish', target: card.value ?? undefined, intensity: 1.5 })
    }, calm ? 0 : value * STEP + 60))
  }
}

function submit() {
  if (!rating.value || locked.value) return
  emit('submit', { rating: rating.value, comment: comment.value.trim() })
}
</script>

<template>
  <Starlight ref="light" :color="color" :spread="110" class="w-full">
    <div ref="card" class="w-full rounded-2xl border border-default bg-default p-5 shadow-sm min-[641px]:p-6">
      <form class="flex flex-col" @submit.prevent="submit">
        <div v-if="$slots.media" class="mb-4 flex justify-center">
          <slot name="media" />
        </div>

        <fieldset class="min-w-0" :disabled="locked">
          <legend class="w-full text-center text-base font-semibold text-balance text-highlighted">
            <slot name="title">
              {{ title }}
            </slot>
          </legend>
          <p class="mt-1 text-center text-sm transition-colors" :class="shown ? 'font-medium text-highlighted' : 'text-muted'" aria-hidden="true">
            {{ word }}
          </p>

          <div class="mt-4 flex justify-center" @pointerleave="hovered = 0">
            <label
              v-for="(label, i) in labels"
              :key="i"
              class="sra-star relative flex size-12 items-center justify-center rounded-xl"
              :class="locked ? 'cursor-default' : 'cursor-pointer'"
              @pointerenter="$event.pointerType === 'mouse' && !locked && (hovered = i + 1)"
            >
              <input
                type="radio"
                class="peer sr-only"
                :name="name"
                :value="i + 1"
                :checked="rating === i + 1"
                @change="rate(i + 1)"
              >
              <span class="sr-only">{{ i + 1 }} of {{ count }} stars, {{ label }}</span>
              <span class="pointer-events-none absolute inset-0.5 rounded-xl peer-focus-visible:ring-2 peer-focus-visible:ring-warning" />
              <span ref="stars" class="flex size-9" aria-hidden="true">
                <svg
                  :key="i < rating ? run : 0"
                  viewBox="0 0 24 24"
                  class="size-full overflow-visible"
                  :class="{ 'sra-pop': run && i < rating }"
                  :style="{ '--sra-delay': `${i * STEP}ms` }"
                >
                  <path :d="STAR" class="sra-base" />
                  <path :d="STAR" class="sra-fill" :data-on="i < shown || undefined" :data-preview="(hovered > 0 && i < hovered && i >= rating) || undefined" />
                </svg>
              </span>
            </label>
          </div>
        </fieldset>

        <div ref="field" class="mt-3 rounded-lg">
          <UTextarea
            v-model="comment"
            :aria-label="commentLabel"
            :placeholder="prompts[rating - 1] ?? placeholder"
            :rows="3"
            :maxlength="maxlength"
            :readonly="submitted"
            :disabled="disabled"
            size="lg"
            class="w-full"
            :ui="{ base: 'resize-none rounded-lg' }"
          />
        </div>

        <UButton
          type="submit"
          size="lg"
          block
          class="mt-3"
          :color="submitted ? 'success' : 'neutral'"
          :variant="submitted ? 'soft' : 'solid'"
          :icon="submitted ? 'i-lucide-check' : undefined"
          :label="submitted ? submittedLabel : submitLabel"
          :loading="loading"
          :disabled="disabled || !rating"
          :aria-disabled="submitted || undefined"
        />
        <span class="sr-only" role="status">{{ submitted ? submittedLabel : '' }}</span>
      </form>
    </div>
  </Starlight>
</template>

<style>
.sra-star path {
  stroke-width: 1.7;
  stroke-linejoin: round;
}

.sra-base {
  fill: color-mix(in oklab, var(--ui-text-dimmed) 12%, transparent);
  stroke: color-mix(in oklab, var(--ui-text-dimmed) 55%, transparent);
}

.sra-fill {
  fill: var(--ui-warning);
  stroke: var(--ui-warning);
  opacity: 0;
  transform: scale(0.6);
  transform-origin: 50% 54%;
  transition: opacity 0.16s, transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.sra-fill[data-on] {
  opacity: 1;
  transform: none;
}

.sra-fill[data-preview] {
  opacity: 0.45;
}

.sra-star svg {
  transition: transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@media (hover: hover) {
  .sra-star:hover input:enabled ~ span svg {
    transform: scale(1.1);
  }
}

.sra-star:active input:enabled ~ span svg {
  transform: scale(0.88);
}

.sra-pop {
  animation: sra-pop 0.46s cubic-bezier(0.3, 0.7, 0.3, 1) var(--sra-delay) backwards;
}

.sra-pop .sra-fill {
  animation: sra-light 0.2s ease-out var(--sra-delay) backwards;
}

@keyframes sra-pop {
  0% { transform: scale(0.82); }
  40% { transform: scale(1.24) rotate(-7deg); }
  72% { transform: scale(0.96) rotate(2deg); }
  100% { transform: none; }
}

@keyframes sra-light {
  from { opacity: 0; transform: scale(0.5); }
}

@media (prefers-reduced-motion: reduce) {
  .sra-star svg,
  .sra-star:hover svg,
  .sra-fill {
    transition: none;
    transform: none !important;
  }

  .sra-pop,
  .sra-pop .sra-fill {
    animation: none;
  }
}
</style>
