<script setup lang="ts">
import { ref } from 'vue'
import AgentsRoadmapScreen from './AgentsRoadmapScreen.vue'
import { SAMPLE_LANES } from './lanes'

const active = ref('Roadmap')
</script>

<template>
  <AgentsRoadmapScreen :lanes="SAMPLE_LANES" :active="active" :on-action="() => {}" @navigate="active = $event" />
</template>
