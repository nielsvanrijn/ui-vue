<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import ElectricSparks from '../../effects/electric-sparks/ElectricSparks.vue'
import type { SparksBurst } from '../../effects/electric-sparks/useSparks'
import Frost from '../../effects/frost/Frost.vue'

/** Sparks and ice on the element in the slot */
const props = withDefaults(defineProps<{
  frozen?: boolean
  /** Any CSS colour for the sparks */
  color?: string
  /** Amount of ice, 0–2; less keeps what is under it easier to read */
  ice?: number
  /** Room in px for the ice around the element */
  spread?: number
}>(), { frozen: false, color: 'var(--ui-primary)', ice: 1, spread: 64 })

defineSlots<{
  default?: () => unknown
  /** Stays above the ice, e.g. the button that thaws it */
  above?: () => unknown
}>()

/** Ms a press counts as the origin: a request is sent first, and only then sparks */
const PRESS = 2500

const inner = useTemplateRef<HTMLElement>('inner')
const frost = useTemplateRef<InstanceType<typeof Frost>>('frost')
const electric = useTemplateRef<InstanceType<typeof ElectricSparks>>('electric')
const icy = ref(false)
const sparking = ref(false)

let press: { x: number, y: number, at: number } | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}
const origin = () => press && performance.now() - press.at < PRESS ? press : undefined
const target = () => inner.value?.firstElementChild as HTMLElement | undefined

async function spark(burst?: SparksBurst) {
  await nextTick()
  electric.value?.trigger(origin(), { target: target(), ...burst })
}

async function chill(on: boolean) {
  await nextTick()
  frost.value?.trigger(origin(), { target: target(), preset: on ? 'freeze' : 'thaw' })
}
watch(() => props.frozen, chill)
onMounted(() => props.frozen && chill(true))

defineExpose({ spark })
</script>

<template>
  <div class="relative isolate min-w-0" :class="{ 'z-10': icy || sparking }" @pointerdown.capture="onPointerDown">
    <ElectricSparks ref="electric" :color="color" class="flex!" @start="sparking = true" @end="sparking = false">
      <Frost ref="frost" hold :intensity="ice" :spread="spread" class="flex! w-full" @start="icy = true" @end="icy = false">
        <div ref="inner" class="w-full min-w-0">
          <slot />
        </div>
      </Frost>
    </ElectricSparks>
    <div v-if="$slots.above" class="pointer-events-none absolute inset-0 z-20 *:pointer-events-auto">
      <slot name="above" />
    </div>
  </div>
</template>
