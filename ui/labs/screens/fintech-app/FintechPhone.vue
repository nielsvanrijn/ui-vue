<script setup lang="ts">
import { computed } from 'vue'
import IPhoneMockup from '../../../untitledui/foundations/iphone-mockup/IPhoneMockup.vue'

const props = withDefaults(defineProps<{
  /** 1 draws the phone at 419 × 853, with a 376 × 818 screen */
  scale?: number
  /** Colour of the status bar */
  ink?: string
  /** Colour of the home indicator, which often lies on another surface */
  indicator?: string
}>(), {
  scale: 1,
  ink: 'var(--ui-text-highlighted)',
  indicator: 'var(--ui-text-highlighted)',
})

defineSlots<{ default?: () => unknown }>()

const W = 419
const H = 854
const box = computed(() => ({ width: `${W * props.scale}px`, height: `${H * props.scale}px` }))
</script>

<template>
  <div class="relative shrink-0" :style="box">
    <div class="ftp absolute top-0 left-0 origin-top-left" :style="{ width: `${W}px`, height: `${H}px`, transform: `scale(${scale})` }">
      <div class="isolate absolute top-[18px] left-[21px] h-[818px] w-[376px] overflow-clip rounded-[42px]">
        <slot />
      </div>
      <!-- The mockup's own screen is see-through, so it frames the live one underneath -->
      <IPhoneMockup
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 w-full transition-colors duration-300"
        :style="{ '--uim-screen': 'transparent', '--ftp-indicator': indicator, 'color': ink }"
      />
    </div>
  </div>
</template>

<style>
.ftp::before {
  content: '';
  position: absolute;
  inset: 4px;
  border-radius: 74px;
  box-shadow: 0 2px 6px rgb(30 8 24 / 0.18), 0 36px 70px -18px rgb(30 8 24 / 0.42);
}

/* The home indicator is the mockup's last bar inside the screen */
.ftp .uim > g > rect:last-child {
  fill: var(--ftp-indicator);
  transition: fill 0.3s;
}
</style>
