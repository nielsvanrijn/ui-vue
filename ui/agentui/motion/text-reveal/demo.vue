<script setup lang="ts">
import { ref } from 'vue'
import TextReveal from './TextReveal.vue'

const run = ref(0)
</script>

<template>
  <div class="trvd grid justify-items-center gap-7 text-center">
    <div :key="run" class="grid max-w-[460px] gap-3.5">
      <TextReveal as="h2" text="Words that arrive one at a time." class="text-[44px]/[1.1] text-balance font-semibold tracking-[-0.03em]" />
      <TextReveal
        text="Each word fades in out of a soft blur and rises into place, so a sentence reads like it is being spoken."
        :stagger="22"
        :delay="260"
        class="text-base/[1.55] text-[#8f8f8f]"
      />
    </div>
    <button type="button" class="trvd-btn h-[30px] rounded-[9px] px-3 text-[12.5px]/[12.5px] font-medium" @click="run++">
      Replay
    </button>
  </div>
</template>

<style>
.trvd { color: #171717; }
.dark .trvd { color: #ededed; }
.trvd-btn { background: #fff; box-shadow: 0 0 0 1px #e5e5e5; cursor: pointer; }
.dark .trvd-btn { background: #232326; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08); }
</style>
