<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import ModelFit, { type FitModel } from './ModelFit.vue'

const models: FitModel[] = [
  { id: 'llama-8b', name: 'Llama 3.1', params: 8, context: '128K', icon: 'i-simple-icons-meta', color: '#0467df' },
  { id: 'qwen-14b', name: 'Qwen 2.5', params: 14, context: '128K', icon: 'i-simple-icons-qwen', color: '#6950ef' },
  { id: 'mistral-24b', name: 'Mistral Small 3', params: 24, context: '32K', icon: 'i-selfhst-mistral-ai' },
  { id: 'gemma-27b', name: 'Gemma 2', params: 27, context: '8K', icon: 'i-simple-icons-googlegemini', color: '#1c6aff' },
  { id: 'deepseek-32b', name: 'DeepSeek R1', params: 32, context: '128K', icon: 'i-logos-deepseek-icon', color: '#4d6bfe' },
  { id: 'llama-70b', name: 'Llama 3.3', params: 70, context: '128K', icon: 'i-simple-icons-meta', color: '#0467df' },
]

// Walks the quantizations on its own until someone picks one
const ORDER = ['q4', 'q8', 'f16', 'q8']
const quant = ref('q4')
let step = 0
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let timer: ReturnType<typeof setInterval> | undefined
const stop = () => clearInterval(timer)
onMounted(() => {
  timer = setInterval(() => {
    if (!onScreen.value) return
    step = (step + 1) % ORDER.length
    quant.value = ORDER[step]!
  }, 2600)
})
onBeforeUnmount(stop)
</script>

<template>
  <div ref="root" class="mfit-stage stage-bleed grid min-h-[520px] place-items-center rounded-lg px-6 py-12 sm:px-[45px]" @pointerdown="stop" @keydown="stop">
    <div class="w-full max-w-[520px]">
      <ModelFit
        v-model:quant="quant"
        :models="models"
        :machine="{ name: 'MacBook Pro', detail: 'M3 Max', total: 36, free: 28, icon: 'i-simple-icons-apple' }"
      />
    </div>
  </div>
</template>

<style>
.dark .mfit-stage { background: #1f1f21; }
</style>
