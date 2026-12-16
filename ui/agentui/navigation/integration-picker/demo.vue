<script setup lang="ts">
import IntegrationPicker from './IntegrationPicker.vue'

// The back button only shows with a handler; in the demo it has nowhere to go
function back() {}
</script>

<template>
  <div class="grid w-full justify-items-center">
    <IntegrationPicker class="max-w-[660px]" app-name="ui-vue" :on-back="back" />
  </div>
</template>
