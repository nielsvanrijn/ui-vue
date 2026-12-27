<script setup lang="ts">
import { ref } from 'vue'
import BurnNoteB, { type BurnNoteState } from './BurnNoteB.vue'

const state = ref<BurnNoteState>('sealed')
</script>

<template>
  <div class="flex w-full flex-col items-center gap-5 pt-12">
    <BurnNoteB v-model:state="state" secret="tulip-Harbor-49-violin" title="Staging password" description="From Noor. Opens once, then burns." />
    <UButton
      label="Send another"
      icon="i-lucide-rotate-ccw"
      size="sm"
      color="neutral"
      variant="ghost"
      :class="state !== 'burned' && 'invisible'"
      @click="state = 'sealed'"
    />
  </div>
</template>
