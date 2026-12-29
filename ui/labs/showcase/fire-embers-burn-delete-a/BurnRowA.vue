<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { levelOf } from '../../../device'
import { useOnScreen } from '../../../motion'
import FireEmbers from '../../effects/fire-embers/FireEmbers.vue'
import { FIRE_SUPPORT } from '../../effects/fire-embers/support'
import { burnEdge, type BurnEdge } from './burn'

const props = defineProps<{
  /** Seconds the fire takes to cross the row */
  duration: number
  intensity: number
  color?: string
  /** Play the way back in, for a row that is restored */
  restored?: boolean
}>()

const emit = defineEmits<{
  /** The row has burned and its gap has closed */
  gone: []
  /** A restored row is whole again */
  back: []
}>()

/** Stretches of the front that burn, and the least time in ms between two pictures of it */
const FULL = { segments: 9, every: 0 }
const LIGHT = { segments: 6, every: 28 }
const look = shallowRef(FULL)
const row = useTemplateRef<HTMLElement>('row')
const front = useTemplateRef<HTMLElement[]>('front')
const fire = useTemplateRef<InstanceType<typeof FireEmbers>>('fire')

const state = ref<'idle' | 'burning' | 'closing' | 'opening'>(props.restored ? 'opening' : 'idle')
const height = ref<number | undefined>(props.restored ? 0 : undefined)
const edge = shallowRef<BurnEdge>()
/** 1 at full fire, fading as a restored row cools */
const glow = ref(1)
const seed = Math.random() * 100

const onScreen = useOnScreen(row)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

let raf = 0
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(timer)
})

/** Calls `step` with 0–1 every frame for `seconds` */
function run(seconds: number, step: (t: number) => void, done: () => void) {
  const start = performance.now()
  let last = 0
  const tick = (now: number) => {
    const t = Math.min(1, Math.max(0, now - start) / (seconds * 1000))
    if (t === 1 || now - last >= look.value.every) {
      last = now
      step(t)
    }
    if (t < 1) raf = requestAnimationFrame(tick)
    else done()
  }
  raf = requestAnimationFrame(tick)
}

function placeFront(e: BurnEdge, w: number, h: number) {
  front.value?.forEach((el, i) => {
    const { segments } = look.value
    const y = ((i + 0.5) / segments) * h
    el.style.transform = `translate(${Math.max(2, Math.min(w - 4, e.at(y))).toFixed(1)}px, ${(y - h / segments / 2).toFixed(1)}px)`
  })
}

function close() {
  state.value = 'closing'
  height.value = 0
  timer = setTimeout(() => emit('gone'), still() ? 0 : 320)
}

function burn() {
  const el = row.value
  if (!el || state.value === 'burning' || state.value === 'closing') return
  cancelAnimationFrame(raf)
  const { offsetWidth: w, offsetHeight: h } = el
  look.value = levelOf(FIRE_SUPPORT) === 'full' ? FULL : LIGHT
  state.value = 'burning'
  height.value = h
  glow.value = 1
  if (still()) {
    fire.value?.trigger(undefined, { target: el, preset: 'ignite' })
    timer = setTimeout(close, 450)
    return
  }
  if (!onScreen.value) return close()
  let fed = -1
  run(props.duration, (t) => {
    const e = burnEdge(w, h, t ** 1.15, seed)
    edge.value = e
    placeFront(e, w, h)
    // Bursts burn out by themselves, so the front is relit until just before it reaches the far end
    const beat = Math.floor(t * props.duration / 0.3)
    if (beat === fed || t > 0.8) return
    fed = beat
    front.value?.forEach(target => fire.value?.trigger(undefined, { target, preset: 'ignite', intensity: props.intensity }))
  }, () => {
    timer = setTimeout(close, 260)
  })
}

function settle() {
  edge.value = undefined
  height.value = undefined
  state.value = 'idle'
  nextTick(() => emit('back'))
}

// Out of view there is no fire to wait for
watch(onScreen, (on) => {
  if (on || (state.value !== 'burning' && state.value !== 'opening')) return
  cancelAnimationFrame(raf)
  clearTimeout(timer)
  if (state.value === 'burning') close()
  else settle()
})

onMounted(() => {
  const el = row.value
  if (!props.restored || !el) return
  const { offsetWidth: w, offsetHeight: h } = el
  if (still()) return settle()
  look.value = levelOf(FIRE_SUPPORT) === 'full' ? FULL : LIGHT
  edge.value = burnEdge(w, h, 1, seed)
  requestAnimationFrame(() => {
    if (state.value !== 'opening') return
    height.value = h
    run(0.75, (t) => {
      edge.value = burnEdge(w, h, 1 - (1 - (1 - t) ** 2.2), seed)
      glow.value = 1 - t * 0.6
    }, settle)
  })
})

defineExpose({ burn })
</script>

<template>
  <li class="bra relative" :class="height !== undefined && 'bra-moving'" :style="{ height: height === undefined ? undefined : `${height}px`, marginBottom: height === 0 ? '0px' : undefined }" :inert="state !== 'idle' || undefined">
    <FireEmbers ref="fire" :color="color" :spread="44" class="w-full">
      <div class="relative w-full">
        <div ref="row" class="relative w-full overflow-hidden rounded-xl" :style="edge && { clipPath: `path('${edge.clip}')` }" :class="state === 'closing' && 'opacity-0'">
          <slot :burn="burn" :burning="state === 'burning'" />
          <svg v-if="edge" class="bra-char pointer-events-none absolute inset-0 size-full" :style="{ opacity: glow, '--bra-hue': color ?? '#ff7a1a' }" fill="none" aria-hidden="true">
            <path v-for="n in 10" :key="n" :d="edge.line" stroke="#3b1a0a" :stroke-width="66 - n * 5" :opacity="0.02 + n * 0.013" />
            <path :d="edge.line" stroke="#0c0503" stroke-width="11" opacity="0.8" />
            <path :d="edge.line" class="bra-ember" stroke-width="4.5" />
            <path :d="edge.line" stroke="#ffe3a3" stroke-width="2" />
          </svg>
        </div>
        <span v-for="n in look.segments" :key="n" ref="front" class="pointer-events-none absolute top-0 left-0 w-0.5" :style="{ height: `${130 / look.segments}%` }" aria-hidden="true" />
      </div>
    </FireEmbers>
  </li>
</template>

<style>
.bra-moving {
  transition: height 0.32s cubic-bezier(0.3, 0.7, 0.2, 1), margin 0.32s cubic-bezier(0.3, 0.7, 0.2, 1);
}

.bra-char {
  stroke-linejoin: round;
}

.bra-ember {
  stroke: var(--bra-hue);
}

@media (prefers-reduced-motion: reduce) {
  .bra-moving {
    transition: none;
  }
}
</style>
