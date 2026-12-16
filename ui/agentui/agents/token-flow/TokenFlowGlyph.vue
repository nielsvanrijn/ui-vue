<script lang="ts">
export type Glyph =
  | { type: 'icon', name: string, color: string }
  | { type: 'avatar', src: string }
  | { type: 'mark', color: string }
  | { type: 'file', ext: string, color: string }
  | { type: 'logo', name?: string, letter: string, color?: string }

// The pixel mark: five lit dots of a 3×3 grid
const MARK = [0, 1, 0, 1, 0, 1, 1, 0, 1]
</script>

<script setup lang="ts">
withDefaults(defineProps<{ glyph: Glyph, size?: number, twinkle?: boolean }>(), { size: 16 })
</script>

<template>
  <UIcon v-if="glyph.type === 'icon'" :name="glyph.name" mode="svg" class="tfl-icon shrink-0" :style="{ width: `${size}px`, height: `${size}px`, color: glyph.color }" />
  <img v-else-if="glyph.type === 'avatar'" :src="glyph.src" alt="" class="tfl-avatar shrink-0 rounded-full object-cover" :style="{ width: `${size + 2}px`, height: `${size + 2}px` }">
  <span v-else-if="glyph.type === 'mark'" class="tfl-mark shrink-0" :data-twinkle="twinkle || undefined" :style="{ '--tfl-mark': glyph.color, '--d': `${Math.round(size / 5)}px`, width: `${size}px`, height: `${size}px` }">
    <i v-for="(o, i) in MARK" :key="i" :style="{ opacity: o ? undefined : 0 }" :data-on="o ? i : undefined" />
  </span>
  <svg v-else-if="glyph.type === 'file'" class="tfl-file shrink-0" viewBox="0 0 16 20" :width="size" :height="size * 1.25" aria-hidden="true">
    <path d="M3.25 1.25h6.35l4.15 4.15v12.1a1.25 1.25 0 0 1-1.25 1.25h-9.25a1.25 1.25 0 0 1-1.25-1.25v-15a1.25 1.25 0 0 1 1.25-1.25Z" />
    <path class="tfl-fold" d="M9.6 1.25v3.2c0 .52.43.95.95.95h3.2" />
    <text x="7.75" y="16.15" text-anchor="middle" :fill="glyph.color">{{ glyph.ext.toUpperCase().slice(0, 4) }}</text>
  </svg>
  <span v-else class="tfl-logo grid shrink-0 place-items-center" :style="{ width: `${size + 10}px`, height: `${size + 10}px` }">
    <UIcon v-if="glyph.name" :name="glyph.name" :style="{ width: `${size}px`, height: `${size}px`, color: glyph.color }" />
    <span v-else class="text-[11px] font-medium text-black">{{ glyph.letter }}</span>
  </span>
</template>
