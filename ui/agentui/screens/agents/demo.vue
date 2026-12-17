<script setup lang="ts">
import { ref } from 'vue'
import AgentsScreen from './AgentsScreen.vue'
import { SAMPLE_AGENTS } from './agents'

const active = ref('Agents')
</script>

<template>
  <AgentsScreen :agents="SAMPLE_AGENTS" :active="active" @navigate="active = $event" />
</template>
