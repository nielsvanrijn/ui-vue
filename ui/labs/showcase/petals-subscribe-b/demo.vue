<script setup lang="ts">
import { ref } from 'vue'
import PetalsLetterB from './PetalsLetterB.vue'

const subscribed = ref(false)
const email = ref('')
const cadence = ref('weekly')
const subscribe = () => new Promise<void>(resolve => setTimeout(resolve, 900))
</script>

<template>
  <div class="mx-auto w-full max-w-88 px-3.5 min-[641px]:px-0">
    <PetalsLetterB
      v-model="subscribed"
      v-model:email="email"
      v-model:cadence="cadence"
      title="The garden letter"
      description="What to sow, what to prune and what to leave alone."
      placeholder="mila@example.com"
      done-title="Welcome to the garden"
      :cadences="[
        { value: 'weekly', label: 'Every Sunday', detail: 'Jobs for the week', first: 'this Sunday' },
        { value: 'monthly', label: 'Once a month', detail: 'The long version', first: 'on the first of the month' },
      ]"
      :issues="[
        { title: 'Prune roses in the cold', detail: '6 min', href: '#prune' },
        { title: 'A pond in an old sink', detail: '4 min', href: '#pond' },
      ]"
      :subscribe="subscribe"
    />
  </div>
</template>
