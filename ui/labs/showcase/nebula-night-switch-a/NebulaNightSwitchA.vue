<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import Nebula from '../../effects/nebula/Nebula.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  /** Accessible name of the switch */
  label?: string
  size?: 'md' | 'lg' | 'xl'
  /** Any CSS colour for the gas; defaults to violet, rose, teal and gold */
  color?: string
  /** Brightness of the galaxy, 0–2 */
  intensity?: number
  /** Room in px round the switch for the galaxy */
  spread?: number
  disabled?: boolean
}>(), {
  label: 'Night mode',
  size: 'lg',
  color: undefined,
  intensity: 1.7,
  spread: 130,
  disabled: false,
})

const on = defineModel<boolean>({ default: false })

const emit = defineEmits<{ change: [on: boolean] }>()

const HEIGHT = { md: 32, lg: 44, xl: 60 }
const height = computed(() => HEIGHT[props.size])

const nebula = useTemplateRef<InstanceType<typeof Nebula>>('nebula')
const moonSpot = useTemplateRef<HTMLElement>('moonSpot')
const sunSpot = useTemplateRef<HTMLElement>('sunSpot')
const sun = useTemplateRef<HTMLElement>('sun')
let gulp: Animation | undefined
let frame = 0

function toggle() {
  if (props.disabled) return
  on.value = !on.value
  emit('change', on.value)
}

// The gas takes its palette from the page, so wait until the app has applied the new theme
watch(on, async (night) => {
  await nextTick()
  cancelAnimationFrame(frame)
  gulp?.cancel()
  frame = requestAnimationFrame(() => {
    const target = (night ? moonSpot.value : sunSpot.value) ?? undefined
    nebula.value?.trigger(undefined, { preset: night ? 'galaxy' : 'collapse', target })
    // The sun swells as the last gas reaches it
    if (!night && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gulp = sun.value?.animate({ scale: [1, 1.16, 1] }, { duration: 520, delay: 1420, easing: 'ease-in-out' })
    }
  })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  gulp?.cancel()
})
</script>

<template>
  <Nebula ref="nebula" :color="color" :intensity="intensity" :spread="spread" :disabled="disabled">
    <button
      v-bind="$attrs"
      type="button"
      role="switch"
      :aria-checked="on"
      :aria-label="label"
      :disabled="disabled"
      class="nsa relative shrink-0 cursor-pointer rounded-full outline-offset-4 outline-(--ui-text-highlighted) focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50"
      :class="{ 'nsa-on': on }"
      :style="{ '--nsa-h': `${height}px` }"
      @click="toggle"
    >
      <span class="nsa-track absolute inset-0 overflow-hidden rounded-full" aria-hidden="true">
        <span class="nsa-night absolute inset-0" />
        <span class="nsa-stars absolute inset-0" />
        <span class="nsa-cloud nsa-cloud-far" />
        <span class="nsa-cloud" />
      </span>
      <span class="nsa-rim pointer-events-none absolute inset-0 rounded-full" aria-hidden="true" />
      <!-- Where the thumb rests: the galaxy forms round one, the collapse falls into the other -->
      <span ref="sunSpot" class="nsa-spot nsa-spot-sun" aria-hidden="true" />
      <span ref="moonSpot" class="nsa-spot nsa-spot-moon" aria-hidden="true" />
      <span class="nsa-thumb" aria-hidden="true">
        <span ref="sun" class="nsa-sun absolute inset-0 rounded-full" />
        <span class="nsa-moon absolute inset-0 rounded-full" />
      </span>
    </button>
  </Nebula>
</template>

<style>
.nsa {
  --nsa-gap: calc(var(--nsa-h) * 0.1);
  --nsa-thumb: calc(var(--nsa-h) * 0.8);
  --nsa-ease: cubic-bezier(0.34, 1.3, 0.5, 1);
  width: calc(var(--nsa-h) * 2.05);
  height: var(--nsa-h);
}

.nsa-track {
  background: linear-gradient(180deg, #3f97e0, #a5d8f8);
}

.nsa-night {
  background: radial-gradient(120% 160% at 78% 50%, #3b2a78 0%, #17123c 45%, #090818 100%);
  opacity: 0;
  transition: opacity 0.6s ease;
}

.nsa-rim {
  box-shadow:
    inset 0 1px 3px rgb(0 0 0 / 0.28),
    inset 0 0 0 1px rgb(0 0 0 / 0.08),
    0 1px 0 rgb(255 255 255 / 0.12);
}

.nsa-stars {
  opacity: 0;
  translate: 0 -40%;
  background:
    radial-gradient(circle at 16% 34%, #fff 0 0.8px, transparent 1.4px),
    radial-gradient(circle at 27% 68%, #ffd9a8 0 1px, transparent 1.7px),
    radial-gradient(circle at 38% 26%, #cfc4ff 0 0.7px, transparent 1.3px),
    radial-gradient(circle at 46% 58%, #fff 0 0.6px, transparent 1.2px),
    radial-gradient(circle at 11% 60%, #a9ecf5 0 0.6px, transparent 1.2px),
    radial-gradient(circle at 34% 48%, #fff 0 0.5px, transparent 1px);
  transition: opacity 0.4s ease, translate 0.7s var(--nsa-ease);
}

.nsa-cloud {
  position: absolute;
  right: 12%;
  bottom: -12%;
  width: calc(var(--nsa-h) * 0.72);
  height: calc(var(--nsa-h) * 0.4);
  border-radius: 999px;
  background: #fff;
  box-shadow:
    calc(var(--nsa-h) * -0.2) calc(var(--nsa-h) * 0.1) 0 calc(var(--nsa-h) * -0.02) #fff,
    calc(var(--nsa-h) * 0.12) calc(var(--nsa-h) * -0.14) 0 calc(var(--nsa-h) * -0.05) #fff,
    calc(var(--nsa-h) * 0.36) calc(var(--nsa-h) * 0.04) 0 #fff;
  transition: translate 0.7s var(--nsa-ease);
}

.nsa-cloud-far {
  right: 16%;
  bottom: 8%;
  opacity: 0.4;
  transition-duration: 0.9s;
}

.nsa-spot,
.nsa-thumb {
  position: absolute;
  top: var(--nsa-gap);
  left: var(--nsa-gap);
  width: var(--nsa-thumb);
  height: var(--nsa-thumb);
  border-radius: 999px;
}

.nsa-spot-moon {
  left: calc(100% - var(--nsa-gap) - var(--nsa-thumb));
}

.nsa-thumb {
  /* Above the canvas, so the thumb stays crisp in the middle of the gas */
  z-index: 20;
  transition: translate 0.55s var(--nsa-ease), scale 0.2s ease;
}

.nsa-sun {
  background: radial-gradient(circle at 36% 30%, #fff3c4, #ffd25e 45%, #f7a531);
  box-shadow:
    0 0 calc(var(--nsa-h) * 0.3) rgb(255 214 110 / 0.75),
    0 1px 3px rgb(120 70 0 / 0.35);
  transition: opacity 0.45s ease;
}

.nsa-moon {
  background:
    radial-gradient(circle at 62% 30%, rgb(120 112 160 / 0.5) 0 11%, transparent 12.5%),
    radial-gradient(circle at 34% 56%, rgb(120 112 160 / 0.45) 0 15%, transparent 16.5%),
    radial-gradient(circle at 66% 70%, rgb(120 112 160 / 0.38) 0 8%, transparent 9.5%),
    radial-gradient(circle at 36% 28%, #fff, #dcd6f2 55%, #a79fce);
  box-shadow: 0 0 calc(var(--nsa-h) * 0.26) rgb(196 180 255 / 0.55), 0 1px 3px rgb(0 0 0 / 0.5);
  opacity: 0;
  rotate: -80deg;
  transition: opacity 0.45s ease, rotate 0.8s var(--nsa-ease);
}

.nsa-on .nsa-night,
.nsa-on .nsa-stars,
.nsa-on .nsa-moon {
  opacity: 1;
}

.nsa-on .nsa-stars {
  translate: 0 0;
}

.nsa-on .nsa-cloud {
  translate: 0 260%;
}

.nsa-on .nsa-thumb {
  translate: calc(var(--nsa-h) * 1.05) 0;
}

.nsa-on .nsa-sun {
  opacity: 0;
}

.nsa-on .nsa-moon {
  rotate: 0deg;
}

.nsa:active:not(:disabled) .nsa-thumb {
  scale: 0.9;
}

@media (prefers-reduced-motion: reduce) {
  .nsa *,
  .nsa:active:not(:disabled) .nsa-thumb {
    transition-duration: 0.01s;
    scale: none;
  }
}
</style>
