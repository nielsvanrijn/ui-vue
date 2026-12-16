<script lang="ts">
import type { SourceLogo } from './source-map'

// Outline glyphs on a tile get a stroke near 1px at 12–16px; `solid` fills the first shape white and draws the rest in the tile colour
const cache = new Map<string, (svg: string) => string>()
function glyph(solid?: string) {
  const key = solid ?? ''
  if (!cache.has(key)) {
    cache.set(key, (svg: string) => {
      if (!solid) return svg.replace(/stroke-width="[\d.]+"/g, 'stroke-width="3.2"')
      let first = true
      return svg.replace(/<(path|rect|circle)\b/g, (m) => {
        if (!first) return `${m} stroke="${solid}"`
        first = false
        return `${m} fill="#fff"`
      })
    })
  }
  return cache.get(key)!
}
</script>

<script setup lang="ts">
defineProps<{
  logo: SourceLogo
  /** 16px in a header tile, 12px in a chip */
  small?: boolean
}>()
</script>

<template>
  <span
    v-if="logo.tile"
    class="relative grid shrink-0 place-items-center"
    :class="[small ? 'size-3 rounded-[3px]' : 'size-4 rounded-[4px]', logo.color && 'smp-badge-logo']"
    :style="{ background: logo.tile, color: logo.color }"
  >
    <UIcon v-if="logo.color" :name="logo.icon ?? 'i-lucide-file-text'" class="relative" :class="small ? 'size-[8.5px]' : 'size-[11.33px]'" />
    <UIcon v-else :name="logo.icon ?? 'i-lucide-file-text'" mode="svg" :customize="glyph(logo.solid ? logo.tile : undefined)" class="text-white" :class="small ? 'size-[7.5px]' : 'size-2.5'" />
  </span>
  <UIcon v-else :name="logo.icon ?? 'i-lucide-file-text'" class="shrink-0" :class="small ? 'size-3' : 'smp-muted size-4'" />
</template>

<style>
/* A badge-shaped logo (a filled square with cut-outs) shows white through its cut-outs */
.smp-badge-logo::before { content: ''; position: absolute; inset: 16.67%; border-radius: 12.5%; background: #fff; }
</style>
