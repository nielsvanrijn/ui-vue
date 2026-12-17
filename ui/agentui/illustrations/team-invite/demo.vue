<script setup lang="ts">
import { man32, man75, woman44 } from '../../portraits'
import TeamInvite from './TeamInvite.vue'
</script>

<template>
  <div class="mx-auto w-full max-w-[560px]">
    <TeamInvite
      :avatars="[
        { src: woman44, name: 'Maya' },
        { src: man32, name: 'Jonas' },
        { src: man75, name: 'Leo' },
      ]"
    />
  </div>
</template>
