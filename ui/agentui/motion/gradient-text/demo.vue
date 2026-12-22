<script setup lang="ts">
import { ref } from 'vue'
import GradientText from './GradientText.vue'

const run = ref(0)
</script>

<template>
  <div class="grtd grid justify-items-center gap-7 text-center">
    <h2 class="m-0 max-w-[672px] text-[56px]/[1.08] font-semibold tracking-[-0.035em] text-balance">
      Interfaces people actually <GradientText :key="run">feel.</GradientText>
    </h2>
    <button type="button" class="grtd-btn h-[30px] rounded-[9px] px-3 text-[12.5px]/[12.5px] font-medium" @click="run++">
      Replay
    </button>
  </div>
</template>

<style>
.grtd { color: #171717; }
.dark .grtd { color: #ededed; }
.grtd-btn { background: #fff; box-shadow: 0 0 0 1px #e5e5e5; cursor: pointer; }
.dark .grtd-btn { background: #232326; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08); }
</style>
