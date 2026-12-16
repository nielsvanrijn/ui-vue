<script lang="ts">
export type Glyph =
  | { type: 'icon', name: string, color: string }
  | { type: 'avatar', src: string }
  | { type: 'mark', color: string }
  | { type: 'file', ext: string, color: string }
  | { type: 'logo', name?: string, letter: string }

// The pixel mark's dots, brighter toward the corner
const MARK = [0.27, 0.47, 0.74, 0.47, 0.74, 0.94, 0.74, 0.94, 1]
</script>

<script setup lang="ts">
withDefaults(defineProps<{ glyph: Glyph, size?: number, twinkle?: boolean }>(), { size: 16 })
</script>

<template>
  <UIcon v-if="glyph.type === 'icon'" :name="glyph.name" class="shrink-0" :style="{ width: `${size}px`, height: `${size}px`, color: glyph.color }" />
  <img v-else-if="glyph.type === 'avatar'" :src="glyph.src" alt="" class="tfl-avatar shrink-0 rounded-full object-cover" :style="{ width: `${size + 2}px`, height: `${size + 2}px` }">
  <span v-else-if="glyph.type === 'mark'" class="tfl-mark shrink-0" :data-twinkle="twinkle || undefined" :style="{ '--tfl-mark': glyph.color, '--d': `${Math.round(size / 5)}px` }">
    <i v-for="(o, i) in MARK" :key="i" :style="{ '--o': o, '--i': i }" />
  </span>
  <svg v-else-if="glyph.type === 'file'" class="tfl-file shrink-0" viewBox="0 0 16 20" :width="size" :height="size * 1.25" aria-hidden="true">
    <path d="M2.5 1h7.5l4 4v12.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 1 17.5v-15A1.5 1.5 0 0 1 2.5 1Z" />
    <path d="M10 1v3a1 1 0 0 0 1 1h3" />
    <text x="7.5" y="14.6" text-anchor="middle" :fill="glyph.color">{{ glyph.ext.toUpperCase().slice(0, 4) }}</text>
  </svg>
  <span v-else class="tfl-logo grid shrink-0 place-items-center" :style="{ width: `${size + 10}px`, height: `${size + 10}px` }">
    <UIcon v-if="glyph.name" :name="glyph.name" :style="{ width: `${size}px`, height: `${size}px` }" />
    <span v-else class="text-[11px] font-medium text-black">{{ glyph.letter }}</span>
  </span>
</template>
