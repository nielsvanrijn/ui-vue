<script setup lang="ts">
import IPhoneMockup from '../../../untitledui/foundations/iphone-mockup/IPhoneMockup.vue'

/** A 375 × 812 live screen inside the drawn phone, with a status bar of its own */
defineProps<{ time: string, label: string, dark?: boolean }>()
</script>

<template>
  <section class="hkp relative h-[852px] w-[418px]" :aria-label="label">
    <span class="hkp-shade absolute inset-3 rounded-[70px]" aria-hidden="true" />
    <div class="absolute top-[19px] left-[21px] h-[812px] w-[375px] isolate overflow-hidden rounded-[50px] bg-default" :class="{ dark }">
      <slot />
      <div class="pointer-events-none absolute inset-x-0 top-0 z-40 flex h-11 items-center justify-between pr-5 pl-8 text-highlighted" aria-hidden="true">
        <span class="text-[15px]/5 font-semibold tracking-tight tabular-nums">{{ time }}</span>
        <span class="flex items-center gap-1">
          <UIcon name="i-lucide-signal" class="size-4" />
          <UIcon name="i-lucide-battery-medium" class="size-5" />
        </span>
      </div>
      <span class="pointer-events-none absolute bottom-2 left-1/2 z-40 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-inverted" aria-hidden="true" />
    </div>
    <IPhoneMockup class="hkp-frame pointer-events-none absolute inset-0 w-[418px]" aria-hidden="true" />
  </section>
</template>

<style>
/* Only the frame: its screen and drawn status bar make way for the live one */
.hkp-frame > g { display: none; }
.hkp { --icon-stroke: 2.25; }
.hkp-shade { box-shadow: 0 34px 60px -8px rgb(0 0 0 / 0.28); }
</style>
