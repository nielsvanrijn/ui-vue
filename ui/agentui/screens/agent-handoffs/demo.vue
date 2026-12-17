<script setup lang="ts">
import { ref } from 'vue'
import AgentHandoffsScreen from './AgentHandoffsScreen.vue'
import { SAMPLE_LANES, SAMPLE_STEPS, SAMPLE_TASKS } from './handoffs'

const active = ref('Runs')
</script>

<template>
  <AgentHandoffsScreen
    title="Ship the billing fix"
    run-id="1284"
    :lanes="SAMPLE_LANES"
    :tasks="SAMPLE_TASKS"
    :steps="SAMPLE_STEPS"
    :active="active"
    @navigate="active = $event"
  />
</template>
