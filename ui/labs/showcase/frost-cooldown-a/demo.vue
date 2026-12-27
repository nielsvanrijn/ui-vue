<script setup lang="ts">
import { ref } from 'vue'
import FrostCooldownButtonA from './FrostCooldownButtonA.vue'

const code = ref<number[]>([])
const sent = ref(1)

function resend() {
  return new Promise<void>(resolve => setTimeout(() => {
    sent.value++
    code.value = []
    resolve()
  }, 500))
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-80 flex-col items-center text-center">
    <span class="grid size-12 place-items-center rounded-2xl bg-elevated">
      <UIcon name="i-lucide-message-square-lock" class="size-6 text-highlighted" />
    </span>
    <h3 class="mt-5 text-xl/7 font-semibold tracking-tight text-highlighted">Check your phone</h3>
    <p class="mt-1.5 text-sm/5 text-muted">
      {{ sent > 1 ? 'We sent a new code' : 'We sent a code' }} to +31 6 •••• 1840
    </p>
    <UPinInput v-model="code" type="number" :length="6" size="xl" otp class="mt-7" aria-label="Six-digit code" />
    <FrostCooldownButtonA :cooldown="12" :action="resend" class="mt-8" />
  </div>
</template>
