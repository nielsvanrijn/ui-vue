<script setup lang="ts">
import { ref } from 'vue'
import PlayButton from './PlayButton.vue'

const playing = ref(false)
</script>

<template>
  <button
    type="button"
    class="upb-demo group relative mx-auto flex aspect-video w-full max-w-140 items-center justify-center overflow-hidden rounded-lg"
    :aria-label="playing ? 'Pause video' : 'Play video'"
    @click="playing = !playing"
  >
    <PlayButton :playing="playing" />
  </button>
</template>

<style>
/* A stand-in video frame so the button's blur has something to soften */
.upb-demo {
  background:
    radial-gradient(circle at 50% 45%, #f3d9c9 0 14%, transparent 15%),
    radial-gradient(ellipse 22% 30% at 50% 88%, #f5ece8 0 99%, transparent 100%),
    radial-gradient(circle at 50% 38%, #2b211d 0 21%, transparent 22%),
    linear-gradient(90deg, #e9e3da 0 25%, #d9cfc2 25% 70%, #c99b6b 70% 74%, #efe9df 74%);
}
</style>
