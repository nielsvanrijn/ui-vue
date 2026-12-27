<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import StarlightReviewA from './StarlightReviewA.vue'

const rating = ref(0)
const comment = ref('')
const loading = ref(false)
const submitted = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

// Pretends to save, then starts the demo over
function save() {
  loading.value = true
  timer = setTimeout(() => {
    loading.value = false
    submitted.value = true
    timer = setTimeout(() => {
      submitted.value = false
      rating.value = 0
      comment.value = ''
    }, 3200)
  }, 700)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-[300px] min-[641px]:max-w-[380px]">
    <StarlightReviewA
      v-model="rating"
      v-model:comment="comment"
      title="How was your stay at Casa Luna?"
      :loading="loading"
      :submitted="submitted"
      @submit="save"
    >
      <template #media>
        <span class="flex items-center gap-2 rounded-full border border-default bg-elevated/50 py-1 pr-3 pl-1 text-xs text-muted">
          <span class="flex size-6 items-center justify-center rounded-full bg-inverted text-inverted">
            <UIcon name="i-lucide-moon-star" class="size-3.5" />
          </span>
          Lisbon, 3 nights
        </span>
      </template>
    </StarlightReviewA>
  </div>
</template>
