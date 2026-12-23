<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import type { StageMeta } from '../../ui/types'

const props = defineProps<StageMeta>()
const vars = computed(() => ({ '--stage-h': `${props.height ?? 520}px`, '--stage-pad': props.padding ?? (props.block ? '0px' : '45px') }))

// The docs layout and centring can put the stage and the demo on fractional pixels, which blurs text
// and hairlines. Nudge both onto whole pixels with layout offsets (a transform would resample and blur).
const stage = useTemplateRef<HTMLElement>('stage')
const content = useTemplateRef<HTMLElement>('content')
let observer: ResizeObserver | undefined

function snapTo(el: HTMLElement, x: 'marginLeft' | 'left') {
  const r = el.getBoundingClientRect()
  const left = r.left - (Number.parseFloat(el.style[x]) || 0)
  const top = r.top - (Number.parseFloat(el.style.top) || 0)
  el.style[x] = `${Math.round(left) - left}px`
  // An equal and opposite right margin shifts the stage without changing its width
  if (x === 'marginLeft') el.style.marginRight = `${left - Math.round(left)}px`
  el.style.top = `${Math.round(top) - top}px`
}

function snap() {
  // Stage first: the content is measured relative to where the stage ends up
  if (stage.value) snapTo(stage.value, 'marginLeft')
  if (content.value) snapTo(content.value, 'left')
}

onMounted(() => {
  snap()
  observer = new ResizeObserver(snap)
  observer.observe(document.documentElement)
  if (stage.value) observer.observe(stage.value)
  if (content.value) observer.observe(content.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <!-- Like the original's preview: 520px tall and 45px padding unless the item sets its own (from sm up; blocks
       have none), and an inset ring that takes no room and that artwork bleeding to the edge paints over.
       Demos that bleed to the edge use -m-6 sm:-m-[45px]. -->
  <div
    ref="stage"
    class="relative isolate grid min-h-[400px] overflow-hidden rounded-[18px] bg-(--aui-stage) shadow-[inset_0_0_0_1px_var(--ui-border)] sm:min-h-(--stage-h) sm:p-(--stage-pad)"
    :class="[align === 'start' ? 'place-items-[start_center]' : 'place-items-center', clip && 'sm:h-(--stage-h)', block ? 'p-(--stage-pad)' : 'p-6']"
    :style="vars"
  >
    <div ref="content" class="relative w-[round(down,100%,2px)] min-w-0">
      <slot />
    </div>
  </div>
</template>
