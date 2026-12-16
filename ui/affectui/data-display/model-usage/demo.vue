<script setup lang="ts">
import ModelUsage, { type UsageCompany, type UsageModel, type UsageValues } from './ModelUsage.vue'

// What each model's usage went into, as parts of its usage
function model(id: string, name: string, usage: Required<UsageValues>, mix: Record<string, number>): UsageModel {
  const tasks: Record<string, UsageValues> = {}
  for (const [k, f] of Object.entries(mix)) tasks[k] = { tokens: usage.tokens * f, cost: usage.cost * f, requests: Math.round(usage.requests * f) }
  return { id, name, usage, tasks }
}

const companies: UsageCompany[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    logo: 'i-logos-claude-icon',
    models: [
      model('sonnet', 'Claude Sonnet 5.5', { tokens: 2_180_000, cost: 6.54, requests: 838 }, { search: 0.22, analyze: 0.18, code: 0.44, test: 0.16 }),
      model('opus', 'Claude Opus 5.5', { tokens: 1_240_000, cost: 18, requests: 477 }, { search: 0.25, analyze: 0.27, code: 0.34, test: 0.14 }),
      model('haiku', 'Claude Haiku 5.5', { tokens: 640_000, cost: 1.5, requests: 410 }, { search: 0.36, analyze: 0.2, code: 0.3, test: 0.14 }),
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    logo: 'i-simple-icons-openai',
    models: [
      model('gpt', 'GPT-5.5', { tokens: 1_520_000, cost: 15.2, requests: 585 }, { search: 0.42, analyze: 0.3, code: 0.16, test: 0.12 }),
      model('gpt-mini', 'GPT-5.5 mini', { tokens: 900_000, cost: 0.62, requests: 620 }, { search: 0.6, analyze: 0.2, code: 0.1, test: 0.1 }),
      model('gpt-pro', 'GPT-5.5 Pro', { tokens: 340_000, cost: 8.8, requests: 96 }, { analyze: 0.7, search: 0.1, code: 0.2 }),
    ],
  },
  {
    id: 'google',
    name: 'Google',
    logo: 'i-simple-icons-googlegemini',
    logoColor: '#3b6cf6',
    models: [
      model('flash', 'Gemini 3 Flash', { tokens: 1_260_000, cost: 0.3, requests: 890 }, { search: 0.66, analyze: 0.2, code: 0.04, test: 0.1 }),
      model('gemini-pro', 'Gemini 3 Pro', { tokens: 720_000, cost: 5.9, requests: 240 }, { search: 0.3, analyze: 0.4, code: 0.18, test: 0.12 }),
    ],
  },
  {
    id: 'xai',
    name: 'xAI',
    logo: 'i-selfhst-grok',
    models: [
      model('grok', 'Grok 5', { tokens: 540_000, cost: 3.2, requests: 260 }, { search: 0.5, analyze: 0.32, test: 0.18 }),
      model('grok-fast', 'Grok 5 Fast', { tokens: 420_000, cost: 0.3, requests: 330 }, { search: 0.59, analyze: 0.23, test: 0.18 }),
    ],
  },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[570px] py-10">
    <ModelUsage :companies="companies" :previous="{ tokens: 7_070_000, cost: 61, requests: 4300 }">
      <!-- The Grok mark is black only; invert it on dark -->
      <template #logo="{ company }">
        <UIcon v-if="company.logo" :name="company.logo" class="size-4 shrink-0" :class="company.id === 'xai' && 'dark:invert'" :style="{ color: company.logoColor }" />
      </template>
    </ModelUsage>
  </div>
</template>
