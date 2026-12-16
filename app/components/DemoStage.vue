<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'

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
  <!-- The original's preview is 520px (400px on phones) and sets a taller height per tall demo, so this
       grows only when a demo needs it. Padding stays at 24/40px: demos bleed their own backgrounds
       into it with -m-6 / sm:-m-10. -->
  <div
    ref="stage"
    class="relative grid min-h-[400px] place-items-center overflow-hidden rounded-[18px] border border-default bg-(--aui-stage) p-6 sm:min-h-[520px] sm:p-10"
  >
    <div ref="content" class="relative w-[round(down,100%,2px)] min-w-0">
      <slot />
    </div>
  </div>
</template>
