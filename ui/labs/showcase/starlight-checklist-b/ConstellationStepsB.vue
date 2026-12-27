<script lang="ts">
export interface ConstellationStep {
  title: string
  description?: string
  /** Label of the step's button */
  action?: string
  icon?: string
}

/** Where the stars stand in the gutter, in px */
const PLACES = [16, 42, 24, 46, 14, 36]
const GUTTER = 60
/** Time for the thread to reach the next star and the panels to settle, in ms */
const TRAVEL = 460
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import Starlight from '../../effects/starlight/Starlight.vue'

const props = withDefaults(defineProps<{
  steps: ConstellationStep[]
  title?: string
  /** The last star, lit once every step is done */
  goal?: string
  goalDescription?: string
  /** Label for steps without an `action` */
  actionLabel?: string
  /** The buttons only emit `action`; the parent moves `v-model` on when the work is done */
  manual?: boolean
  /** Shows the current step's button as busy, for `manual` */
  loading?: boolean
  /** Any CSS colour for the dust; defaults to starlight gold */
  color?: string
}>(), {
  title: undefined,
  goal: 'All done',
  goalDescription: undefined,
  actionLabel: 'Mark as done',
  manual: false,
  loading: false,
  color: undefined,
})

/** Number of steps done, which is also the index of the current one */
const current = defineModel<number>({ default: 0 })

const emit = defineEmits<{
  /** The button of a step was pressed */
  action: [step: ConstellationStep, index: number]
  /** Every step is done and the last star is lit */
  complete: []
}>()

defineSlots<{
  /** Content of the open step, above its button */
  step?: (props: { step: ConstellationStep, index: number }) => unknown
  /** Content under the goal once it is reached */
  goal?: () => unknown
}>()

const id = useId()
const light = useTemplateRef<InstanceType<typeof Starlight>>('light')
const card = useTemplateRef<HTMLElement>('card')
const stars = useTemplateRef<HTMLElement[]>('stars')
const panels = useTemplateRef<HTMLElement[]>('panels')

const nodes = computed(() => [
  ...props.steps.map(step => ({ step, title: step.title, description: step.description, goal: false })),
  { step: undefined, title: props.goal, description: props.goalDescription, goal: true },
].map((node, i, all) => ({ ...node, x: PLACES[i % PLACES.length]!, next: i < all.length - 1 ? PLACES[(i + 1) % PLACES.length]! : undefined })))

/** The star the light has reached; runs behind `current` while the thread is drawn */
const reached = ref(current.value)
const finished = computed(() => reached.value >= props.steps.length)

let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

function centre(i: number) {
  const box = stars.value?.[i]?.getBoundingClientRect()
  return box && { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

watch(current, async (now, before) => {
  clearTimeout(timer)
  // The panels are about to move, away from under the dust on them
  light.value?.clear()
  if (now <= before) {
    reached.value = now
    return
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const hadFocus = !!card.value?.contains(document.activeElement)
  light.value?.trigger(centre(now - 1), { preset: 'twinkle', intensity: 0.55 })
  await nextTick()
  if (hadFocus) panels.value?.[now]?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true })
  timer = setTimeout(() => arrive(now), calm ? 0 : TRAVEL)
})

// The star hops from the thread onto the panel that is next; the last one draws a figure around the card
function arrive(i: number) {
  reached.value = i
  if (i < props.steps.length) {
    light.value?.trigger(centre(i), { preset: 'wish', target: panels.value?.[i], intensity: 0.9 })
    return
  }
  light.value?.trigger(centre(i), { preset: 'twinkle', target: card.value ?? undefined, intensity: 0.8 })
  light.value?.trigger(undefined, { preset: 'constellation', target: card.value ?? undefined, intensity: 1.3 })
  emit('complete')
}

function act(step: ConstellationStep, i: number) {
  emit('action', step, i)
  if (!props.manual) current.value = i + 1
}
</script>

<template>
  <Starlight ref="light" :color="color" :spread="110" class="w-full">
    <section ref="card" :aria-labelledby="title ? `${id}-title` : undefined" class="w-full rounded-2xl border border-default bg-default p-4 shadow-sm min-[641px]:p-5">
      <header v-if="title" class="mb-3 flex items-baseline justify-between gap-3 px-1">
        <h3 :id="`${id}-title`" class="text-base font-semibold text-highlighted">
          {{ title }}
        </h3>
        <span class="shrink-0 text-sm text-muted tabular-nums" role="status">{{ Math.min(current, steps.length) }} of {{ steps.length }}</span>
      </header>

      <ol>
        <li
          v-for="(node, i) in nodes"
          :key="i"
          class="scs-node relative flex"
          :data-state="i < reached || (node.goal && finished) ? 'done' : i === reached ? 'current' : 'todo'"
          :aria-current="i === current && !node.goal ? 'step' : undefined"
        >
          <svg
            v-if="node.next !== undefined"
            class="absolute top-5.5 left-0 h-full overflow-visible"
            :viewBox="`0 0 ${GUTTER} 100`"
            :width="GUTTER"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <line :x1="node.x" y1="0" :x2="node.next" y2="100" class="scs-guide" />
            <line :x1="node.x" y1="0" :x2="node.next" y2="100" class="scs-line" :data-on="i < current || undefined" />
          </svg>
          <span class="relative shrink-0" :style="{ width: `${GUTTER}px` }" aria-hidden="true">
            <span ref="stars" class="scs-star absolute top-5.5 size-0" :style="{ left: `${node.x}px` }">
              <span class="scs-halo" />
              <span class="scs-gap" />
              <svg viewBox="-12 -12 24 24" class="scs-glint"><path d="M0-12C.8-3.4 3.4-.8 12 0 3.4.8.8 3.4 0 12-.8 3.4-3.4.8-12 0-3.4-.8-.8-3.4 0-12z" /></svg>
            </span>
          </span>

          <div
            ref="panels"
            class="scs-panel min-w-0 flex-1 rounded-xl border"
            :class="i === current && !node.goal ? 'my-1 border-default bg-elevated/50' : 'border-transparent'"
          >
            <component
              :is="i < current && !node.goal ? 'button' : 'div'"
              :type="i < current && !node.goal ? 'button' : undefined"
              class="flex min-h-10.5 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium outline-none"
              :class="[
                i === current || (node.goal && current >= steps.length) ? 'text-highlighted' : 'text-muted',
                i < current && !node.goal ? 'cursor-pointer hover:text-highlighted focus-visible:ring-2 focus-visible:ring-warning' : '',
              ]"
              :data-focus="node.goal || undefined"
              :tabindex="node.goal ? -1 : undefined"
              @click="i < current && !node.goal && (current = i)"
            >
              <span class="min-w-0 flex-1">{{ node.title }}</span>
              <span v-if="i < current && !node.goal" class="sr-only">, done. Go back to this step</span>
              <UIcon v-if="node.step?.icon" :name="node.step.icon" class="size-4 shrink-0 text-dimmed" aria-hidden="true" />
            </component>

            <div class="scs-fold" :data-open="i === current || undefined" :inert="i !== current">
              <div class="min-h-0 overflow-hidden">
                <div class="px-3 pb-3 text-sm" :class="{ 'pb-1': node.goal }">
                  <slot v-if="node.goal" name="goal">
                    <p v-if="node.description" class="text-pretty text-muted">
                      {{ node.description }}
                    </p>
                  </slot>
                  <template v-else-if="node.step">
                    <slot name="step" :step="node.step" :index="i">
                      <p v-if="node.description" class="text-pretty text-muted">
                        {{ node.description }}
                      </p>
                    </slot>
                    <UButton
                      class="mt-3"
                      size="sm"
                      color="neutral"
                      :label="node.step.action ?? actionLabel"
                      :loading="loading && i === current"
                      data-focus
                      @click="act(node.step, i)"
                    />
                  </template>
                </div>
              </div>
            </div>
          </div>
        </li>
      </ol>
    </section>
  </Starlight>
</template>

<style>
.scs-guide,
.scs-line {
  vector-effect: non-scaling-stroke;
  stroke-linecap: round;
}

.scs-guide {
  stroke: var(--ui-text-dimmed);
  stroke-dasharray: 0.5 5;
}

.scs-line {
  stroke: var(--ui-warning);
  stroke-width: 1.5;
  clip-path: inset(0 -4px 100%);
  transition: clip-path 0.2s;
}

.scs-line[data-on] {
  clip-path: inset(0 -4px 0);
  transition: clip-path 0.46s cubic-bezier(0.5, 0, 0.4, 1);
}

.scs-star > * {
  position: absolute;
  translate: -50% -50%;
}

.scs-gap {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--ui-bg);
}

.scs-glint {
  width: 12px;
  height: 12px;
  max-width: none;
  overflow: visible;
  fill: var(--ui-text-dimmed);
  transition: width 0.4s cubic-bezier(0.2, 1.5, 0.4, 1), height 0.4s cubic-bezier(0.2, 1.5, 0.4, 1), fill 0.2s;
}

.scs-halo {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(closest-side, color-mix(in oklab, var(--ui-warning) 40%, transparent), transparent);
  opacity: 0;
  z-index: 1;
  transition: opacity 0.4s;
}

.scs-node:not([data-state='todo']) .scs-glint {
  width: 20px;
  height: 20px;
  fill: var(--ui-warning);
}

.scs-node[data-state='current'] .scs-glint {
  width: 26px;
  height: 26px;
}

.scs-node[data-state='current'] .scs-halo {
  animation: scs-breathe 2.8s ease-in-out infinite;
}

.scs-node[data-state='done'] .scs-halo {
  opacity: 0.45;
}

@keyframes scs-breathe {
  0%, 100% { opacity: 0.4; }
  50% { opacity: 1; }
}

.scs-panel {
  transition: background-color 0.3s, border-color 0.3s, margin 0.36s cubic-bezier(0.3, 0.8, 0.3, 1);
}

.scs-fold {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.36s cubic-bezier(0.3, 0.8, 0.3, 1), opacity 0.2s;
}

.scs-fold[data-open] {
  grid-template-rows: 1fr;
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .scs-line,
  .scs-line[data-on],
  .scs-glint,
  .scs-panel,
  .scs-fold {
    transition: none;
  }

  .scs-node[data-state='current'] .scs-halo {
    animation: none;
    opacity: 0.8;
  }
}
</style>
