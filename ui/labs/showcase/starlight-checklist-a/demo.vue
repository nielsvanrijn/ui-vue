<script setup lang="ts">
import { ref } from 'vue'
import ConstellationChecklistA from './ConstellationChecklistA.vue'

const done = ref(['account'])
const items = [
  { id: 'account', label: 'Create your account' },
  { id: 'telescope', label: 'Pair a telescope' },
  { id: 'location', label: 'Set your viewing spot' },
  { id: 'alerts', label: 'Turn on clear-sky alerts' },
  { id: 'log', label: 'Log your first sighting' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[300px] min-[641px]:max-w-[400px]">
    <ConstellationChecklistA v-model="done" title="Set up your observatory" done-title="Ready to observe" :items="items" />
  </div>
</template>
