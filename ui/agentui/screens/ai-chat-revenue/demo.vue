<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import RevenueChatScreen from './RevenueChatScreen.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'

// With data it asks one follow-up on its own
const state = ref<'data' | 'loading' | 'empty'>('data')
const screen = ref<InstanceType<typeof RevenueChatScreen>>()
let touched = false
let timer: ReturnType<typeof setTimeout> | undefined

function follow() {
  clearTimeout(timer)
  touched = false
  if (state.value !== 'data') return
  timer = setTimeout(() => {
    if (!touched) screen.value?.ask('Split it by region')
  }, 1500)
}
onMounted(follow)
watch(state, follow, { flush: 'post' })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1" @pointerdown="touched = true" @keydown="touched = true">
      <RevenueChatScreen
        ref="screen"
        :key="state"
        :user="{ name: 'Alex Morgan', email: 'alex@acme.com' }"
        :loading="state === 'loading'"
        :empty="state === 'empty'"
      />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center">
      <SegmentedControl
        v-model="state"
        size="sm"
        variant="tray"
        aria-label="Demo state"
        :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
      />
    </div>
  </div>
</template>
