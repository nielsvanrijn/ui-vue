<script setup lang="ts">
import { ref } from 'vue'
import AgentPermissionsScreen from './AgentPermissionsScreen.vue'
import { SAMPLE_RULES } from './permissions'

const active = ref('Permissions')
</script>

<template>
  <AgentPermissionsScreen :rules="SAMPLE_RULES" :active="active" @navigate="active = $event" />
</template>
