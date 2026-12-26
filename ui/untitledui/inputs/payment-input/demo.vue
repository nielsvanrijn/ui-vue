<script setup lang="ts">
import PaymentInput from './PaymentInput.vue'
</script>

<template>
  <PaymentInput
    class="mx-auto max-w-xs"
    required
    label="Card number"
    placeholder="0000 0000 0000 0000"
    hint="This is a hint text to help user."
    tooltip="This is a tooltip"
  />
</template>
