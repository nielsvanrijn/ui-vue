<script setup lang="ts">
import { ref } from 'vue'
import LiquidTicketA from './LiquidTicketA.vue'

const used = ref<Date>()
const details = [
  { label: 'Date', value: 'Sat 16 January' },
  { label: 'Doors', value: '19:30' },
  { label: 'Seat', value: 'Row F, 12' },
  { label: 'Name', value: 'Noor Visser' },
]

const admit = () => new Promise<void>((resolve, reject) => {
  setTimeout(() => navigator.onLine ? resolve() : reject(new Error('Offline')), 500)
})
</script>

<template>
  <div class="mx-auto w-full max-w-88">
    <LiquidTicketA v-model:used="used" title="The long night" subtitle="Ida Maren, piano" place="Old Pump House, Hall 2" :details="details" :admit="admit" />
    <p class="mt-5 h-6 text-center text-sm/6">
      <button v-if="used" type="button" class="cursor-pointer rounded-sm text-muted underline decoration-(--ui-border-accented) underline-offset-4 outline-offset-4 outline-(--ui-bg-inverted) hover:text-default focus-visible:outline-2" @click="used = undefined">
        Make it valid again
      </button>
    </p>
  </div>
</template>
