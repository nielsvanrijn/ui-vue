<script setup lang="ts">
// An Iconify mark in one colour, optionally on a rounded tile
defineProps<{ icon: string, color?: string, tile?: string }>()
</script>

<template>
  <span v-if="tile" class="grid size-full place-items-center rounded-[3px]" :style="{ background: tile }" aria-hidden="true">
    <UIcon :name="icon" class="size-[70%]" :style="{ color: color ?? '#fff' }" />
  </span>
  <UIcon v-else :name="icon" class="size-full" :style="{ color }" aria-hidden="true" />
</template>
