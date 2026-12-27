<script setup lang="ts">
import { ref } from 'vue'
import StreakCardA from './StreakCardA.vue'

const streak = ref(12)
const checked = ref(false)
const today = ref(3)

// Skipping ahead without a check-in breaks the streak
function nextDay() {
  if (!checked.value) streak.value = 0
  checked.value = false
  today.value = (today.value + 1) % 7
}
</script>

<template>
  <div class="flex w-full flex-col items-center gap-5 pt-10">
    <StreakCardA v-model:streak="streak" v-model:checked="checked" :today="today" title="Dutch lessons" />
    <UButton
      :label="checked || !streak ? 'Next day' : 'Skip today'"
      trailing-icon="i-lucide-arrow-right"
      size="sm"
      color="neutral"
      variant="ghost"
      @click="nextDay"
    />
  </div>
</template>
