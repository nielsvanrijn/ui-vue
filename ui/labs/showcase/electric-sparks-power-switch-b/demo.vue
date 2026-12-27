<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import ElectricBreakerB from './ElectricBreakerB.vue'

const services = ref([
  { label: 'Checkout', on: true, tripped: false, load: 0.46 },
  { label: 'Search', on: false, tripped: false, load: 0.31 },
  { label: 'Emails', on: true, tripped: false, load: 0.18 },
])
const checkout = computed(() => services.value[0]!)
const live = computed(() => services.value.filter(s => s.on).length)

const spiking = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

function spike() {
  spiking.value = true
  timer = setInterval(() => {
    checkout.value.load = Math.min(1, checkout.value.load + 0.035)
    if (checkout.value.load >= 1 || !checkout.value.on) calm()
  }, 160)
}

function calm() {
  clearInterval(timer)
  spiking.value = false
  // After the breaker has seen the full load
  timer = setTimeout(() => checkout.value.load = 0.46, 60)
}

onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-92 rounded-3xl border border-default bg-muted p-5 shadow-xs">
    <div class="flex items-baseline justify-between">
      <p class="text-sm font-medium text-highlighted">
        Production traffic
      </p>
      <p class="text-[13px] text-muted tabular-nums">
        {{ live }} of {{ services.length }} live
      </p>
    </div>

    <div class="my-6 flex justify-between gap-2">
      <ElectricBreakerB v-for="s in services" :key="s.label" v-model="s.on" v-model:tripped="s.tripped" :label="s.label" :load="s.load" />
    </div>

    <div class="flex min-h-8 items-center justify-between gap-4">
      <p class="text-[13px]/4.5 text-muted">
        {{ checkout.tripped ? 'Checkout was cut off. Flip it to let traffic back in.' : 'A breaker cuts a service off when it overloads.' }}
      </p>
      <UButton size="sm" color="neutral" variant="outline" label="Send a spike" class="shrink-0" :disabled="spiking || !checkout.on" @click="spike" />
    </div>
  </div>
</template>
