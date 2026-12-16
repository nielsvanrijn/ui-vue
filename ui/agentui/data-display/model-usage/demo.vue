<script setup lang="ts">
import ModelUsage, { type UsageCompany, type UsageModel } from './ModelUsage.vue'

type Triple = [tokens: number, cost: number, requests: number]

// Each model's tasks follow its company's mix, per measure
function company(id: string, name: string, logo: string, models: [string, string, Triple][], tasks: Record<string, Triple>, logoColor?: string): UsageCompany {
  const totals = [0, 1, 2].map(i => Object.values(tasks).reduce((n, t) => n + t[i]!, 0))
  const list: UsageModel[] = models.map(([mid, mname, [tokens, cost, requests]]) => ({
    id: mid,
    name: mname,
    usage: { tokens, cost, requests },
    tasks: Object.fromEntries(Object.entries(tasks).map(([k, t]) => [k, {
      tokens: tokens * t[0] / totals[0]!,
      cost: cost * t[1] / totals[1]!,
      requests: requests * t[2] / totals[2]!,
    }])),
  }))
  return { id, name, logo, logoColor, models: list }
}

const companies: UsageCompany[] = [
  company('anthropic', 'Anthropic', 'i-logos-claude-icon', [
    ['sonnet', 'Claude Sonnet 5.5', [2_180_000, 6.54, 838]],
    ['opus', 'Claude Opus 5.5', [1_240_000, 18.6, 477]],
    ['haiku', 'Claude Haiku 5.5', [640_000, 0.51, 246]],
  ], { search: [1_010_000, 4.41, 388], analyze: [846_000, 6.44, 325], code: [1_590_000, 10.71, 610], test: [622_000, 4.1, 240] }),
  company('openai', 'OpenAI', 'i-simple-icons-openai', [
    ['gpt', 'GPT-5.5', [1_520_000, 15.2, 585]],
    ['gpt-mini', 'GPT-5.5 mini', [930_000, 0.56, 358]],
    ['gpt-pro', 'GPT-5.5 Pro', [310_000, 9.3, 119]],
  ], { search: [1_110_000, 4.95, 425], analyze: [749_000, 11.83, 288], code: [625_000, 8.11, 241], test: [279_000, 0.17, 107] }),
  company('google', 'Google', 'i-simple-icons-googlegemini', [
    ['flash', 'Gemini 3 Flash', [1_160_000, 0.46, 446]],
    ['gemini-pro', 'Gemini 3 Pro', [820_000, 5.74, 315]],
  ], { search: [1_260_000, 2.67, 483], analyze: [492_000, 3.44, 189], code: [0, 0, 0], test: [232_000, 0.09, 89] }, '#3b6cf6'),
  company('xai', 'xAI', 'i-selfhst-grok', [
    ['grok', 'Grok 5', [540_000, 3.24, 208]],
    ['grok-fast', 'Grok 5 Fast', [420_000, 0.21, 162]],
  ], { search: [522_000, 1.75, 201], analyze: [270_000, 1.62, 104], code: [0, 0, 0], test: [168_000, 0.08, 65] }),
]
</script>

<template>
  <div class="mx-auto w-full max-w-[560px] py-10">
    <ModelUsage :companies="companies" :previous="{ tokens: 7_070_000, cost: 61, requests: 2800 }">
      <!-- The Grok mark is black only; invert it on dark -->
      <template #logo="{ company: c }">
        <UIcon v-if="c.logo" :name="c.logo" class="size-[13px] shrink-0" :class="c.id === 'xai' && 'dark:invert'" :style="{ color: c.logoColor }" />
      </template>
    </ModelUsage>
  </div>
</template>
