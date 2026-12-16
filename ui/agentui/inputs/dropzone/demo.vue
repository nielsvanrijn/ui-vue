<script setup lang="ts">
import Dropzone from './Dropzone.vue'
</script>

<template>
  <div class="flex justify-center">
    <Dropzone autoplay :accept="['.pdf', '.png', '.jpg', '.xlsx', '.mp4']" />
  </div>
</template>
