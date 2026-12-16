<script setup lang="ts">
import { ref } from 'vue'
import Dropzone from './Dropzone.vue'

const zone = ref<InstanceType<typeof Dropzone>>()
</script>

<template>
  <div class="mx-auto grid w-full max-w-[520px] justify-items-center gap-3 py-8">
    <Dropzone ref="zone" autoplay :accept="['.pdf', '.png', '.jpg', '.xlsx', '.mp4']" />
    <UButton label="Play again" icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" size="sm" @click="zone?.play()" />
  </div>
</template>
