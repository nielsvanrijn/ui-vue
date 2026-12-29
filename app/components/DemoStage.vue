<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { useOnScreen } from '../../ui/motion'
import { useRest } from '../utils/rest'
import type { StageMeta } from '../../ui/types'

const props = defineProps<StageMeta>()
// Three widths: desktop, tablet 641–860px (per item; blocks get a 28px top band) and up to 640px
// (per item, 52px 16px and 400px tall by default). The original's tablet tier stops at 760px.
function sides(pad: string) {
  const [t = '0px', r = t, b = t, l = r] = pad.trim().split(/\s+/)
  return [t, r, b, l]
}
const vars = computed(() => {
  const h = props.height ?? 520
  const pad = props.padding ?? (props.block ? '0px' : '45px')
  const narrow = props.block && !props.padding ? '28px 0px 0px' : pad
  const tablet = { height: props.tablet?.height ?? h, padding: props.tablet?.padding ?? narrow }
  const phone = props.block
    ? { height: props.phone?.height ?? tablet.height, padding: props.phone?.padding ?? tablet.padding }
    : { height: props.phone?.height ?? 400, padding: props.phone?.padding ?? '52px 16px' }
  const out: Record<string, string> = { '--stage-h': `${h}px`, '--stage-h-t': `${tablet.height}px`, '--stage-h-p': `${phone.height}px` }
  for (const [tier, value] of [['d', pad], ['t', tablet.padding], ['p', phone.padding]] as const)
    sides(value).forEach((v, i) => {
      // On phones the sides stay at 16px at most, tighter than the original, so demos get the width
      out[`--dst-${tier}${'trbl'[i]}`] = tier === 'p' && i % 2 ? `min(${v}, 16px)` : v
    })
  return out
})

// The docs layout and centring can put the stage and the demo on fractional pixels, which blurs text
// and hairlines. Nudge both onto whole pixels with layout offsets (a transform would resample and blur).
const stage = useTemplateRef<HTMLElement>('stage')
const content = useTemplateRef<HTMLElement>('content')
const onScreen = useOnScreen(stage)
useRest(stage, () => !onScreen.value)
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
  <!-- Like the original's preview: 520px tall and 45px padding unless the item sets its own (blocks have none),
       and an inset ring that takes no room and that artwork bleeding to the edge paints over.
       Demos that bleed to the edge put `stage-bleed` on their root. -->
  <div
    ref="stage"
    :data-preview-stage="block || align === 'start' ? 'top' : 'center'"
    class="dst relative isolate grid min-h-(--stage-h-p) overflow-hidden rounded-[var(--stage-radius,18px)] bg-(--aui-stage) shadow-[inset_0_0_0_1px_var(--ui-border)] min-[641px]:min-h-(--stage-h-t) min-[861px]:min-h-(--stage-h)"
    :class="[align === 'start' ? 'place-items-[start_center]' : 'place-items-center', clip && 'min-[641px]:h-(--stage-h-t) min-[861px]:h-(--stage-h)']"
    :style="vars"
  >
    <div ref="content" class="relative w-full supports-[width:round(down,1px,1px)]:w-[round(down,100%,2px)] min-w-0">
      <slot />
    </div>
  </div>
</template>

<style>
.dst { --dst-t: var(--dst-pt); --dst-r: var(--dst-pr); --dst-b: var(--dst-pb); --dst-l: var(--dst-pl); padding: var(--dst-t) var(--dst-r) var(--dst-b) var(--dst-l); }
@media (min-width: 641px) { .dst { --dst-t: var(--dst-tt); --dst-r: var(--dst-tr); --dst-b: var(--dst-tb); --dst-l: var(--dst-tl); } }
@media (min-width: 861px) { .dst { --dst-t: var(--dst-dt); --dst-r: var(--dst-dr); --dst-b: var(--dst-db); --dst-l: var(--dst-dl); } }
.dst .stage-bleed { margin: calc(-1 * var(--dst-t)) calc(-1 * var(--dst-r)) calc(-1 * var(--dst-b)) calc(-1 * var(--dst-l)); }
</style>
