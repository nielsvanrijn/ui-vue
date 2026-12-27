<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import ConfirmPhrase from './ConfirmPhrase.vue'

const value = ref('')
const field = useTemplateRef<InstanceType<typeof ConfirmPhrase>>('field')
let timer: ReturnType<typeof setTimeout> | undefined

// The demo starts over a little after each confirmation
function onConfirm() {
  clearTimeout(timer)
  timer = setTimeout(() => field.value?.reset(), 2600)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-[260px] rounded-xl min-[400px]:max-w-sm border border-default bg-elevated/50 p-5">
    <div class="flex items-start gap-3">
      <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-5 shrink-0 text-error" />
      <div>
        <h3 class="text-sm font-semibold text-highlighted">
          Delete repository
        </h3>
        <p class="mt-1 text-sm text-muted">
          This removes the code, issues and history for good.
        </p>
      </div>
    </div>

    <ConfirmPhrase
      ref="field"
      v-model="value"
      phrase="ui-vue/labs"
      description="Letters must match exactly."
      confirm-label="Delete repository"
      class="mt-5"
      @confirm="onConfirm"
    />
  </div>
</template>
