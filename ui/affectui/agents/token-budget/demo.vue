<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import TokenBudget, { type BudgetModel, type BudgetRun } from './TokenBudget.vue'

const models: BudgetModel[] = [
  { id: 'opus', name: 'Opus 5.5' },
  { id: 'gpt', name: 'GPT-5' },
  { id: 'gemini', name: 'Gemini Pro' },
  { id: 'haiku', name: 'Haiku 5.5' },
]

// A research agent: Opus runs heavy, Haiku light, one run blows through the limit
const PATTERN: [string, number][] = [
  ['opus', 172], ['gpt', 186], ['haiku', 66], ['haiku', 98], ['opus', 180], ['opus', 148], ['haiku', 60], ['haiku', 115],
  ['opus', 212], ['opus', 218], ['opus', 371], ['gpt', 168], ['opus', 200], ['haiku', 130], ['gpt', 162], ['gpt', 136],
  ['gpt', 120], ['opus', 196], ['opus', 158], ['opus', 154], ['haiku', 104], ['opus', 212], ['opus', 164], ['opus', 212],
  ['opus', 176], ['gpt', 150], ['haiku', 84], ['opus', 190],
]
let next = 1190
function run(i: number): BudgetRun {
  const [model, k] = PATTERN[i % PATTERN.length]!
  const n = next++
  return { id: String(n), label: `Run #${n}`, model, tokens: k * 1000 + ((n * 7919) % 9000) }
}

const COUNT = 26
let cursor = 0
const runs = ref<BudgetRun[]>(Array.from({ length: COUNT }, () => run(cursor++)))

// A new run comes in every couple of seconds
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    runs.value = [...runs.value.slice(1), run(cursor++)]
  }, 2200)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="grid min-h-[420px] place-items-center py-10">
    <div class="w-full max-w-[500px]">
      <TokenBudget title="Research agent tokens" :runs="runs" :limit="250_000" :models="models" :on-action="() => {}" />
    </div>
  </div>
</template>
