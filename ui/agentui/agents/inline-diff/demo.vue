<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import InlineDiff from './InlineDiff.vue'
import type { InlineDiffHandle } from './InlineDiff.vue'

const original = 'Hi everyone, we are very excited to announce that the new dashboard is now available for all users. It loads a lot faster than before, and you can now export any report to CSV with just a single click. Let us know what you think!'
const suggested = 'Hi everyone, the new dashboard is now live for all users. It loads twice as fast, and you can now export any report to CSV in one click. Let us know what you think!'

const diff = ref<InlineDiffHandle>()
// The review the demo plays: each change is shown, then decided
const PLAN = ['accept', 'reject', 'accept', 'accept'] as const
let timer: ReturnType<typeof setTimeout> | undefined
let stopped = false

function play(i: number) {
  if (stopped) return
  if (i >= PLAN.length) {
    timer = setTimeout(() => {
      diff.value?.reset()
      timer = setTimeout(() => play(0), 900)
    }, 3260)
    return
  }
  diff.value?.highlight(i)
  timer = setTimeout(() => {
    diff.value?.[PLAN[i]!](i)
    timer = setTimeout(() => play(i + 1), 450)
  }, 1200)
}

// Any real interaction hands the demo over to the visitor
function takeOver() {
  stopped = true
  clearTimeout(timer)
}

onMounted(() => {
  timer = setTimeout(() => play(0), 900)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="idf-stage flex h-[350px] items-start justify-center pt-24 max-[761px]:h-[410px] max-[761px]:pt-[70px] max-[641px]:h-[396px]" @pointerdown.capture="takeOver" @keydown.capture="takeOver">
    <!-- Shown at 115%, so the 452px card fills 520px -->
    <InlineDiff
      ref="diff"
      class="idf-zoom w-[calc(520px/1.15)] max-w-full"
      label="Suggested by AI · Make it shorter"
      :original="original"
      :suggested="suggested"
    />
  </div>
</template>

<style>
.idf-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.idf-zoom { zoom: 1.15; }
</style>
