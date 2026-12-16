<script setup lang="ts">
import { ref } from 'vue'
import ModelRouter, { type RouterModel, type RouterPolicy, type RouterStrategy } from './ModelRouter.vue'

const models: RouterModel[] = [
  { id: 'opus', name: 'Claude Opus 5.5', provider: 'Anthropic', logo: 'i-logos-claude-icon', p95: 2.16, cost: 0.0126 },
  { id: 'gpt', name: 'GPT-5.5', provider: 'OpenAI', logo: 'i-simple-icons-openai', p95: 1.34, cost: 0.0048 },
  { id: 'flash', name: 'Gemini 3 Flash', provider: 'Google', logo: 'i-simple-icons-googlegemini', logoColor: '#3b6cf6', p95: 0.64, cost: 0.0007 },
  { id: 'grok', name: 'Grok 5 Fast', provider: 'xAI', logo: 'i-selfhst-grok', p95: 1.09, cost: 0.0019 },
]

const strategies: RouterStrategy[] = [
  { id: 'cost', label: 'Cost', shares: { opus: 6, gpt: 21, flash: 49, grok: 24 } },
  { id: 'balanced', label: 'Balanced', shares: { opus: 17, gpt: 42, flash: 27, grok: 14 } },
  { id: 'quality', label: 'Quality', shares: { opus: 58, gpt: 30, flash: 8, grok: 4 } },
]

const live = ref<RouterPolicy>({ strategy: 'balanced', fallback: { enabled: true, from: 'opus', to: 'gpt' } })
const version = ref(14)

function deploy(policy: RouterPolicy) {
  return new Promise<void>(resolve => setTimeout(() => {
    live.value = policy
    version.value++
    resolve()
  }, 800))
}
</script>

<template>
  <div class="mx-auto w-full max-w-[480px] py-10">
    <ModelRouter
      :models="models"
      :strategies="strategies"
      :live="live"
      :version="version"
      environment="chat-prod"
      :on-deploy="deploy"
    >
      <!-- The Grok mark is black-only; invert it on dark -->
      <template #logo="{ model }">
        <UIcon v-if="model.logo" :name="model.logo" class="size-3.5" :class="model.id === 'grok' && 'dark:invert'" :style="{ color: model.logoColor }" />
      </template>
    </ModelRouter>
  </div>
</template>
