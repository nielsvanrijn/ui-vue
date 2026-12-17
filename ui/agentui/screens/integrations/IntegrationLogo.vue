<script setup lang="ts">
defineProps<{
  /** Iconify name of the logo */
  icon: string
  /** Brand colour behind a white glyph; without it the logo sits on a card */
  bg?: string
  /** Glyph colour for a one-colour logo on a card */
  color?: string
  /** 20px tile, as in the "… and N more" button */
  small?: boolean
}>()
</script>

<template>
  <span class="int-logo" :data-small="small || undefined" :data-brand="bg ? '' : undefined" :style="{ background: bg, color }">
    <UIcon :name="icon" class="int-logo__glyph" />
  </span>
</template>

<style>
.int-logo {
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.int-logo[data-brand] {
  box-shadow: none;
  color: #fff;
}
.int-logo__glyph {
  width: 17px;
  height: 17px;
}
.int-logo[data-small] {
  width: 20px;
  height: 20px;
  border-radius: 6px;
}
.int-logo[data-small]:not([data-brand]) {
  box-shadow: 0 0 0 0.5px var(--as-line-strong);
}
.int-logo[data-small] .int-logo__glyph {
  width: 12px;
  height: 12px;
}
</style>
