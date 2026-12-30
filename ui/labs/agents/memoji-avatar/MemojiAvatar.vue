<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { levelOf, useLevel, watchPace } from '../../../device'
import { useTicker } from '../../../motion'
import type { Avatar } from './avatar'
import type { Stage } from './stage'
import { MEMOJI_SUPPORT } from './support'
import type { MemojiAvatarProps } from './types'

const props = withDefaults(defineProps<MemojiAvatarProps>(), {
  state: 'idle',
  size: 64,
  speed: 1,
  paused: false,
  label: 'Avatar',
})

const emit = defineEmits<{
  /** The model is loaded and shows */
  load: []
  /** The model could not be loaded or drawn; the `fallback` slot shows */
  error: [error: unknown]
}>()

defineSlots<{
  /** Instead of the avatar when it cannot be shown, e.g. without WebGL */
  fallback?: () => unknown
}>()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const level = useLevel(() => MEMOJI_SUPPORT)
const avatar = shallowRef<Avatar>()
const failed = ref(false)
const reduced = ref(false)

const still = computed(() => props.paused || !(props.speed > 0) || reduced.value)
const moving = computed(() => !!avatar.value && !still.value)
const busy = computed(() => props.state === 'working' || props.state === 'working-hard')
const fps = computed(() => busy.value && level.value === 'full' ? 60 : 30)
const box = computed(() => typeof props.size === 'number' ? `${props.size}px` : props.size)

let stage: Stage | undefined
let run = 0

function paint() {
  const el = canvas.value
  if (!el || !stage || !avatar.value) return
  const ratio = Math.min(level.value === 'full' ? 2 : 1.5, devicePixelRatio || 1)
  // A hidden ancestor measures 0: keep the last size rather than wipe the canvas
  const px = Math.round(el.clientWidth * ratio) || el.width
  if (el.width !== px || el.height !== px) el.width = el.height = px
  stage.draw(avatar.value.camera, el)
}

function close() {
  avatar.value?.dispose()
  avatar.value = undefined
  stage?.close()
  stage = undefined
}

async function open() {
  const mine = ++run
  close()
  failed.value = false
  try {
    // Loaded here, so three.js is not part of the page's own bundle
    const [{ loadModel, openStage }, { createAvatar }] = await Promise.all([import('./stage'), import('./avatar')])
    const model = await loadModel(props.src)
    if (mine !== run) return
    stage = openStage()
    const made = createAvatar(stage, model, props.state)
    if (still.value) made.settle()
    else made.update(0)
    avatar.value = made
    paint()
    emit('load')
  }
  catch (error) {
    if (mine !== run) return
    close()
    failed.value = true
    emit('error', error)
  }
}

const seen = useTicker(canvas, (dt) => {
  avatar.value?.update(Math.min(dt / 1000, 0.1) * props.speed)
  paint()
}, { fps, active: moving })

let motion: MediaQueryList | undefined
const readMotion = () => (reduced.value = !!motion?.matches)

let unwatch: (() => void) | undefined

onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', readMotion)
  readMotion()
  if (levelOf(MEMOJI_SUPPORT) === 'off') {
    failed.value = true
    return
  }
  watch(() => props.src, open, { immediate: true })
  watch(() => [props.state, still.value, box.value], () => {
    avatar.value?.setState(props.state)
    if (still.value) avatar.value?.settle()
    paint()
  }, { flush: 'post' })
  watch(() => moving.value && seen.value && fps.value === 60, (fast) => {
    unwatch?.()
    unwatch = fast ? watchPace() : undefined
  }, { immediate: true })
})
onBeforeUnmount(() => {
  run++
  motion?.removeEventListener('change', readMotion)
  unwatch?.()
  close()
})
</script>

<template>
  <span class="relative inline-block shrink-0 align-middle" :style="{ width: box, height: box }" role="img" :aria-label="`${label}, ${state.replace('-', ' ')}`">
    <slot v-if="failed" name="fallback">
      <span class="grid size-full place-items-center rounded-full bg-elevated text-dimmed">
        <UIcon name="i-lucide-bot" class="size-1/2" />
      </span>
    </slot>
    <canvas v-show="!failed" ref="canvas" width="0" height="0" class="block size-full transition-opacity duration-300" :class="!avatar && 'opacity-0'" />
  </span>
</template>
