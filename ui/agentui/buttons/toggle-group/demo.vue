<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import ToggleGroup from './ToggleGroup.vue'

const id = useId()
const status = ref<string[] | string | null>(['running', 'needs'])
const format = ref<string[] | string | null>(['bold'])
const groupBy = ref<string[] | string | null>('agent')

// The filters flip through one round on their own, unless someone touches the card first
const steps = ['failed', 'running', 'failed', 'running']
let at = 0
let timer: ReturnType<typeof setInterval> | undefined
function flip(v: string) {
  const cur = Array.isArray(status.value) ? status.value : []
  const order = ['running', 'needs', 'done', 'failed']
  status.value = order.filter(x => (x === v ? !cur.includes(x) : cur.includes(x)))
}
function stopDemo() {
  clearInterval(timer)
  timer = undefined
}
onMounted(() => {
  timer = setInterval(() => {
    flip(steps[at]!)
    if (++at >= steps.length) stopDemo()
  }, 1300)
})
onBeforeUnmount(stopDemo)
</script>

<template>
  <div class="grid w-full grid-cols-[minmax(0,1fr)] place-items-center px-[clamp(0px,(100%-440px)/2,24px)] py-[55px]">
    <div class="tgld" @pointerdown="stopDemo" @keydown="stopDemo">
      <div class="tgld__row">
        <span :id="`${id}-status`" class="tgld__label">Show runs</span>
        <ToggleGroup
          v-model="status"
          :aria-labelledby="`${id}-status`"
          :items="[
            { value: 'running', label: 'Running' },
            { value: 'needs', label: 'Needs you' },
            { value: 'done', label: 'Done' },
            { value: 'failed', label: 'Failed' },
          ]"
        />
      </div>
      <div class="tgld__row">
        <span :id="`${id}-format`" class="tgld__label">Prompt formatting</span>
        <ToggleGroup
          v-model="format"
          :aria-labelledby="`${id}-format`"
          size="sm"
          variant="tray"
          :items="[
            { value: 'bold', icon: 'i-hugeicons-text-bold', ariaLabel: 'Bold' },
            { value: 'italic', icon: 'i-hugeicons-text-italic', ariaLabel: 'Italic' },
            { value: 'code', icon: 'i-hugeicons-code', ariaLabel: 'Code' },
            { value: 'list', icon: 'i-hugeicons-left-to-right-list-bullet', ariaLabel: 'List' },
          ]"
        />
      </div>
      <div class="tgld__row">
        <span :id="`${id}-group`" class="tgld__label">Group by · press again for none</span>
        <ToggleGroup
          v-model="groupBy"
          :aria-labelledby="`${id}-group`"
          type="single"
          size="sm"
          :items="[
            { value: 'agent', label: 'Agent' },
            { value: 'model', label: 'Model' },
            { value: 'day', label: 'Day' },
          ]"
        />
      </div>
    </div>
  </div>
</template>

<style>
.tgld {
  display: grid;
  width: 440px;
  max-width: 100%;
  padding: 4px 20px;
  box-sizing: border-box;
  border-radius: 10px;
  font-size: 13px;
  background: #ffffff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .tgld {
  background: #1c1c1e;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.tgld__row { display: grid; justify-items: start; gap: 8px; padding: 16px 0; }
.tgld__row + .tgld__row { border-top: 1px solid rgba(0, 0, 0, 0.06); }
.dark .tgld__row + .tgld__row { border-top-color: rgba(255, 255, 255, 0.08); }
.tgld__label { font-size: 12px; font-weight: 500; line-height: 16px; color: rgba(0, 0, 0, 0.45); }
.dark .tgld__label { color: rgba(255, 255, 255, 0.46); }
</style>
