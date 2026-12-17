<script setup lang="ts">
import AgentTeam from './AgentTeam.vue'
import { man32, man75, woman44 } from '../../portraits'
</script>

<template>
  <div class="mx-auto w-full max-w-[560px]">
    <AgentTeam
      :members="[
        { role: 'Lead Researcher', avatar: woman44, tools: ['linkedin', 'hubspot'] },
        { role: 'Inbound Qualifier', avatar: man32, tools: ['hubspot', 'slack'] },
        { role: 'Outbound SDR', avatar: man75, tools: ['gmail', 'salesforce'] },
      ]"
    />
  </div>
</template>
