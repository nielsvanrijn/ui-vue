<script setup lang="ts">
import ProjectFlow from './ProjectFlow.vue'
import { man32, man75, woman44 } from '../../portraits'
</script>

<template>
  <div class="mx-auto w-[600px] max-w-full [--ui-pf-fade:var(--aui-stage)]">
    <ProjectFlow :avatars="[man75, man32, woman44]" />
  </div>
</template>
