<script setup lang="ts">
import { ref } from 'vue'
import HabitAppScreen from './HabitAppScreen.vue'
import ScreenStateBar from '../../../agentui/screens/_demo/ScreenStateBar.vue'
import type { HabitMoment } from './data'

const moment = ref<HabitMoment>('halfway')
</script>

<template>
  <ScreenStateBar
    v-model="moment"
    :options="[{ value: 'new', label: 'New day' }, { value: 'halfway', label: 'Halfway' }, { value: 'almost', label: 'Last glass' }]"
  >
    <HabitAppScreen :key="moment" :moment="moment" />
  </ScreenStateBar>
</template>
