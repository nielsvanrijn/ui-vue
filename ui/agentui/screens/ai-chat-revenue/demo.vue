<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import RevenueChatScreen from './RevenueChatScreen.vue'

// Like the original's preview: switch between the data, loading and empty states; with data it asks one follow-up on its own
const states = ['Data', 'Loading', 'Empty'] as const
const state = ref<typeof states[number]>('Data')
const screen = ref<InstanceType<typeof RevenueChatScreen>>()
let touched = false
let timer: ReturnType<typeof setTimeout> | undefined

function follow() {
  clearTimeout(timer)
  touched = false
  if (state.value !== 'Data') return
  timer = setTimeout(() => {
    if (!touched) screen.value?.ask('Split it by region')
  }, 1500)
}
onMounted(follow)
watch(state, follow, { flush: 'post' })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="relative h-full w-full" @pointerdown="touched = true" @keydown="touched = true">
    <RevenueChatScreen
      ref="screen"
      :key="state"
      :user="{ name: 'Alex Morgan', email: 'alex@acme.com' }"
      :loading="state === 'Loading'"
      :empty="state === 'Empty'"
    />
    <div class="absolute bottom-3 left-1/2 z-50 flex -translate-x-1/2 gap-0.5 rounded-lg bg-elevated p-0.5 shadow-sm ring ring-default" role="radiogroup" aria-label="Preview state">
      <UButton
        v-for="s in states"
        :key="s"
        :label="s"
        size="xs"
        color="neutral"
        :variant="state === s ? 'solid' : 'ghost'"
        role="radio"
        :aria-checked="state === s"
        @click.stop="state = s"
        @pointerdown.stop
      />
    </div>
  </div>
</template>
