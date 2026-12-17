<script setup lang="ts">
import { ref } from 'vue'
import AgentSkillsScreen from './AgentSkillsScreen.vue'
import { SAMPLE_SKILLS } from './skills'

const active = ref('Skills')
</script>

<template>
  <AgentSkillsScreen :skills="SAMPLE_SKILLS" :active="active" @navigate="active = $event" />
</template>
