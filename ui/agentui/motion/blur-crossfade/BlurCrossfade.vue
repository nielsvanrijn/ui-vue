<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

export interface BlurCrossfadeProps {
  /** Key of the current content: changing it starts the swap */
  id: string | number
  /** Length of the swap and the size morph in ms */
  duration?: number
  /** Blur in px at the outer ends of the fade */
  blur?: number
  /** Which sides glide to the new size; "both" makes the box as wide as its content */
  morph?: 'height' | 'both' | 'none'
  /** Root element: span inside buttons and other inline content */
  as?: 'div' | 'span'
}

const props = withDefaults(defineProps<BlurCrossfadeProps>(), {
  duration: 420,
  blur: 10,
  morph: 'height',
  as: 'div',
})
defineSlots<{ default?: () => unknown }>()

const root = ref<HTMLElement>()
const layer = ref<HTMLElement>()
const swapping = ref(false)
let leaving: HTMLElement | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function finish() {
  clearTimeout(timer)
  leaving?.remove()
  leaving = undefined
  const el = root.value
  if (el) {
    el.style.removeProperty('transition')
    el.style.removeProperty('height')
    el.style.removeProperty('width')
  }
  layer.value?.classList.remove('bcf-in')
  swapping.value = false
}
onBeforeUnmount(finish)

// Runs before the DOM updates, so the old content can still be copied and measured
watch(() => props.id, async () => {
  const el = root.value
  const current = layer.value
  if (!el || !current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  // Quick changes stay clean: only the latest leaving copy is kept
  const from = el.getBoundingClientRect()
  const oldWidth = current.getBoundingClientRect().width
  const copy = current.cloneNode(true) as HTMLElement
  finish()

  await nextTick()
  if (!root.value) return
  const to = el.getBoundingClientRect()

  copy.className = 'bcf-layer bcf-out'
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('inert', '')
  copy.style.width = `${oldWidth}px`
  el.append(copy)
  leaving = copy
  swapping.value = true
  // Restart the entrance on every swap
  layer.value?.classList.remove('bcf-in')
  void el.offsetWidth
  layer.value?.classList.add('bcf-in')

  if (props.morph !== 'none') {
    const ease = `${props.duration}ms cubic-bezier(0.22, 1, 0.36, 1)`
    el.style.height = `${from.height}px`
    if (props.morph === 'both') el.style.width = `${from.width}px`
    void el.offsetWidth
    el.style.transition = `height ${ease}, width ${ease}`
    el.style.height = `${to.height}px`
    if (props.morph === 'both') el.style.width = `${to.width}px`
  }
  timer = setTimeout(finish, props.duration)
}, { flush: 'pre' })
</script>

<template>
  <component
    :is="as"
    ref="root"
    class="bcf"
    :class="`bcf-${morph}`"
    :data-busy="swapping || undefined"
    :style="{ '--bcf-duration': `${duration}ms`, '--bcf-blur': `${blur}px` }"
  >
    <component :is="as" ref="layer" class="bcf-layer">
      <slot />
    </component>
  </component>
</template>

<style>
.bcf { position: relative; }
.bcf-both { display: inline-block; vertical-align: top; }
.bcf-both > .bcf-layer { display: inline-block; white-space: nowrap; }
/* Clip only during the swap, so shadows and focus rings show otherwise */
.bcf[data-busy] { overflow: hidden; }

.bcf-in { animation: bcf-in var(--bcf-duration) cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.bcf-out {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  animation: bcf-out calc(var(--bcf-duration) * 0.8) ease-in forwards;
}

@keyframes bcf-in {
  from { opacity: 0; filter: blur(var(--bcf-blur)); transform: scale(0.98); }
}
@keyframes bcf-out {
  to { opacity: 0; filter: blur(var(--bcf-blur)); transform: scale(1.02); }
}
</style>
