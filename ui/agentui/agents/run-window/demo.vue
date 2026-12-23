<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import RunWindow from './RunWindow.vue'

// Now runs from 08:40 to 10:19 at five minutes a second, then starts over
const FROM = 8 * 60 + 40
const TO = 10 * 60 + 19

const win = ref<[number, number]>([9 * 60, 10 * 60])
const now = ref(FROM)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    now.value = now.value >= TO ? FROM : now.value + 1
  }, 200)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="rwn-stage -m-6 grid min-h-[520px] place-items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <div class="w-full max-w-[500px]">
      <RunWindow
        title="Nightly reindex"
        :range="[8 * 60 + 30, 11 * 60 + 30]"
        :start="win[0]"
        :end="win[1]"
        :now="now"
        :on-change="(s, e) => (win = [s, e])"
        :agent="{ id: 'indexer', name: 'Indexer' }"
        label="Reindex search"
        :on-action="() => {}"
      />
    </div>
  </div>
</template>

<style>
.dark .rwn-stage { background: #1f1f21; }
</style>
