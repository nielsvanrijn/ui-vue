<script setup lang="ts">
import { ref } from 'vue'
import AgentCoordinationScreen from './AgentCoordinationScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import { useSampleTeam } from './sample'

const state = ref<'data' | 'loading' | 'empty'>('data')
const { goal, tasks, assign, approve, sendBack, start } = useSampleTeam()

function onGoal(text: string) {
  state.value = 'data'
  start(text)
}
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentCoordinationScreen
      :goal="goal"
      :tasks="tasks"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
      @goal="onGoal"
      @assign="assign"
      @approve="approve"
      @send-back="sendBack"
    />
  </ScreenStateBar>
</template>
