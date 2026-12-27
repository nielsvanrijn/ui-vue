<script setup lang="ts">
import { ref } from 'vue'
import PetalsSubscribeA from './PetalsSubscribeA.vue'

const email = ref('')
const round = ref(0)
const joined = ref(false)
const subscribe = () => new Promise<void>(resolve => setTimeout(resolve, 900))

function again() {
  email.value = ''
  joined.value = false
  round.value++
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-108 flex-col px-2 min-[641px]:px-0">
    <h3 class="text-3xl/9 font-semibold tracking-tight text-balance text-highlighted">
      One long read, every Thursday
    </h3>
    <p class="mt-2.5 text-base/6 text-pretty text-muted">
      Essays on gardens, cities and the people who look after them.
    </p>
    <PetalsSubscribeA :key="round" v-model="email" class="mt-9" placeholder="mila@example.com" hint="Free. Leave whenever you like." :subscribe="subscribe" @subscribed="joined = true" />
    <UButton class="mt-2 ml-2.5 self-start transition-opacity" :class="!joined && 'invisible opacity-0'" label="Use another address" size="sm" color="neutral" variant="link" @click="again" />
  </div>
</template>
