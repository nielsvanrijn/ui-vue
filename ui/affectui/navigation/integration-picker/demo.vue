<script setup lang="ts">
import IntegrationPicker from './IntegrationPicker.vue'

// The back button only shows with a handler; in the demo it has nowhere to go
function back() {}
</script>

<template>
  <div class="mx-auto w-full max-w-[660px] py-6">
    <IntegrationPicker app-name="affectUI" :on-back="back" />
  </div>
</template>
