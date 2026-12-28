<script setup lang="ts">
import { ref } from 'vue'
import LasersEngraveCardB from './LasersEngraveCardB.vue'

const name = ref('Ada Lindqvist')
const color = ref('#ffb84e')
</script>

<template>
  <div class="stage-bleed lcb-sky grid min-h-(--stage-h-p) place-items-center px-4 min-[641px]:min-h-(--stage-h)">
    <LasersEngraveCardB v-model="name" v-model:color="color" title="Observatory" detail="Founding member" number="No. 0214" />
  </div>
</template>

<style>
.lcb-sky {
  background:
    radial-gradient(60% 55% at 26% 26%, rgb(130 120 230 / 0.36), transparent 70%),
    radial-gradient(50% 60% at 80% 62%, rgb(96 160 226 / 0.32), transparent 70%);
}
.dark .lcb-sky {
  background:
    radial-gradient(55% 55% at 28% 28%, rgb(88 78 160 / 0.3), transparent 70%),
    radial-gradient(50% 60% at 78% 62%, rgb(60 96 150 / 0.24), transparent 70%),
    #0c0c0f;
}
</style>
