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
    }, 3000)
    return
  }
  diff.value?.highlight(i)
  timer = setTimeout(() => {
    diff.value?.[PLAN[i]!](i)
    timer = setTimeout(() => play(i + 1), 600)
  }, 1100)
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
  <div class="idf-stage flex justify-center py-16" @pointerdown.capture="takeOver" @keydown.capture="takeOver">
    <InlineDiff
      ref="diff"
      class="w-full max-w-[520px]"
      label="Suggested by AI · Make it shorter"
      :original="original"
      :suggested="suggested"
    />
  </div>
</template>

<style>
.idf-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
</style>
