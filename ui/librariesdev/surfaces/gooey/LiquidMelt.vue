<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { followedElement, useInPage, useLiquid } from './hooks'
import { IMAGE_MELT_DEFAULTS, type ImageMeltOptions } from './imageMelt'

const props = defineProps<{ melt?: ImageMeltOptions & { src?: string } }>()

const { imageMelt } = useLiquid()
const host = useTemplateRef<HTMLSpanElement>('host')
const key = Symbol('melt')
let hostElement: HTMLSpanElement | null = null

function register() {
  const el = followedElement(hostElement)
  const { src: given, ...tuning } = props.melt ?? {}
  const img = el instanceof HTMLImageElement ? el : el?.querySelector('img')
  const src = given ?? img?.src
  if (el && !src && process.env.NODE_ENV !== 'production') console.warn('[gooey] effect="melt" needs a picture: put an <img> in the item or pass :melt="{ src }".')
  imageMelt.set(key, el && src ? { el, src, opts: { ...IMAGE_MELT_DEFAULTS, ...tuning } } : null)
}

useInPage(() => host.value, () => {
  const el = hostElement = host.value!
  const resize = new ResizeObserver(register)
  const read = () => {
    resize.disconnect()
    for (const child of el.children) resize.observe(child)
    register()
  }
  read()
  const content = new MutationObserver(read)
  content.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] })
  return () => {
    resize.disconnect()
    content.disconnect()
    imageMelt.set(key, null)
  }
})

watch(() => JSON.stringify(props.melt), register, { flush: 'post' })
</script>

<template>
  <span ref="host" style="display: contents"><slot /></span>
</template>
