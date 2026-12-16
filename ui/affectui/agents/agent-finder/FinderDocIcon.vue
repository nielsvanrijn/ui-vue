<script setup lang="ts">
defineProps<{ label: string, failed?: boolean, size?: 'xs' | 'sm' | 'lg' }>()
</script>

<template>
  <span
    class="relative inline-grid shrink-0 place-items-center"
    :class="size === 'lg' ? 'h-19 w-14.5' : size === 'xs' ? 'h-4 w-3' : 'h-14 w-[42px]'"
    aria-hidden="true"
  >
    <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 42 56" preserveAspectRatio="none">
      <path d="M2.5 4.5A2.5 2.5 0 0 1 5 2h24l10.5 10.5V51.5A2.5 2.5 0 0 1 37 54H5a2.5 2.5 0 0 1-2.5-2.5z" class="fill-[#f6f6f7] stroke-black/12 dark:fill-[#3a3a3e] dark:stroke-white/10" stroke-width="0.8" vector-effect="non-scaling-stroke" />
      <path d="M29 2v8a2.5 2.5 0 0 0 2.5 2.5h8" class="fill-[#e4e4e7] stroke-black/12 dark:fill-[#4a4a4f] dark:stroke-white/10" stroke-width="0.8" vector-effect="non-scaling-stroke" />
    </svg>
    <template v-if="size !== 'xs'">
      <!-- The logo takes the tile's size, whatever size the slot gave it -->
      <span class="relative grid place-items-center text-highlighted" :class="[size === 'lg' ? '-mt-3 *:size-6!' : '-mt-2.5 *:size-5!', failed && 'text-[#ff453a]']">
        <slot />
      </span>
      <span
        class="absolute leading-none font-medium tracking-wide text-dimmed uppercase"
        :class="[size === 'lg' ? 'bottom-2 text-[9px]' : 'bottom-1.5 text-[7.5px]', failed && 'text-[#ff453a]']"
      >{{ label }}</span>
    </template>
  </span>
</template>
