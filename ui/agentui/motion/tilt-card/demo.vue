<script setup lang="ts">
import { onMounted, ref } from 'vue'
import TiltCard from './TiltCard.vue'

const touch = ref(false)
onMounted(() => {
  touch.value = window.matchMedia('(hover: none)').matches
})
</script>

<template>
  <div class="flex flex-col items-center gap-7">
    <TiltCard gyro>
      <div class="tcd-card relative flex aspect-[1.586] w-[340px] max-w-full flex-col px-6 py-[22px] text-[13px]/[18.6px] text-white">
        <div class="flex h-5 items-center justify-between">
          <span class="text-[15px] font-medium tracking-[-0.01em]">Lumen <b class="font-semibold opacity-75">Pro</b></span>
          <UIcon name="i-lucide-nfc" class="size-5 opacity-80" />
        </div>
        <span class="tcd-chip relative mt-auto h-[30px] w-10 rounded-md" aria-hidden="true" />
        <div class="mt-3.5 text-[17px] font-medium tracking-[0.06em]">
          •••• •••• •••• 4821
        </div>
        <div class="mt-3 flex gap-7 text-[13px]">
          <div class="flex flex-col gap-0.5">
            <span class="text-[10px] font-medium tracking-[0.08em] uppercase opacity-65">Member</span>
            <span class="font-medium">Alex Morgan</span>
          </div>
          <div class="flex flex-col gap-0.5">
            <span class="text-[10px] font-medium tracking-[0.08em] uppercase opacity-65">Since</span>
            <span class="font-medium">10/26</span>
          </div>
        </div>
      </div>
    </TiltCard>
    <p class="m-0 text-[13px]/[1.4] text-[#8f8f8f]">
      {{ touch ? 'Tap the card, then tilt your phone' : 'Move your pointer over the card' }}
    </p>
  </div>
</template>

<style>
.tcd-card {
  background:
    radial-gradient(120% 90% at 100% 0, rgba(255, 255, 255, 0.22), transparent 55%),
    radial-gradient(90% 80% at 0 100%, rgba(124, 77, 255, 0.55), transparent 60%),
    linear-gradient(135deg, #2f6bff 0%, #4f5bff 45%, #7c4dff 100%);
}
.tcd-card::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
  pointer-events: none;
}
.tcd-chip {
  background: linear-gradient(135deg, #f3e2b3, #d9b86c 55%, #f1dca4);
  box-shadow: inset 0 0 0 1px rgba(120, 90, 30, 0.25);
}
/* Contact lines on the chip: a 3 by 3 grid */
.tcd-chip::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-image: linear-gradient(rgba(120, 90, 30, 0.3), rgba(120, 90, 30, 0.3)), linear-gradient(rgba(120, 90, 30, 0.3), rgba(120, 90, 30, 0.3)), linear-gradient(rgba(120, 90, 30, 0.3), rgba(120, 90, 30, 0.3)), linear-gradient(rgba(120, 90, 30, 0.3), rgba(120, 90, 30, 0.3));
  background-position: 0 33%, 0 67%, 33% 0, 67% 0;
  background-size: 100% 1px, 100% 1px, 1px 100%, 1px 100%;
  background-repeat: no-repeat;
}
</style>
