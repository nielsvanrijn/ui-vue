<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ThinkingLoader from './ThinkingLoader.vue'

const phases = ['Thinking', 'Searching the web', 'Reading 12 sources', 'Comparing pricing', 'Writing response']
const INTERVAL = 2000
const HOLD = 2600

const done = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

// Walk the phases, settle on "Thought for …", then ask again
function cycle() {
  done.value = false
  timer = setTimeout(() => {
    done.value = true
    timer = setTimeout(cycle, HOLD)
  }, phases.length * INTERVAL)
}

onMounted(cycle)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="tl-chat mx-auto grid w-full max-w-[420px] gap-[18px] py-[82px]">
    <p class="m-0 justify-self-end rounded-[10px_10px_4px_10px] bg-black/4 px-3 py-2 text-[13px]/5 text-black/88 dark:bg-white/8 dark:text-white/90">
      Which CRM fits a 10-person sales team best?
    </p>
    <div>
      <ThinkingLoader :phases="phases" :interval="INTERVAL" :done="done" />
    </div>
  </div>
</template>
