<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import TokenBudget, { type BudgetModel, type BudgetRun } from './TokenBudget.vue'

const models: BudgetModel[] = [
  { id: 'opus', name: 'Opus 5.5' },
  { id: 'gpt', name: 'GPT-5' },
  { id: 'gemini', name: 'Gemini Pro' },
  { id: 'haiku', name: 'Haiku 5.5' },
]

// A research agent: Opus runs heavy, Haiku light, now and then one blows through the limit
const PATTERN: [string, number][] = [
  ['gemini', 187104], ['opus', 157528], ['opus', 176892], ['opus', 154570], ['gpt', 190898], ['haiku', 68688],
  ['haiku', 99101], ['opus', 186099], ['opus', 150608], ['haiku', 62717], ['haiku', 117684], ['opus', 216735],
  ['opus', 222316], ['opus', 371000], ['gpt', 172539], ['opus', 204793], ['haiku', 135708], ['gpt', 166847],
  ['gpt', 140675], ['gpt', 124492], ['opus', 203454], ['opus', 163108], ['opus', 157583], ['haiku', 104347],
  ['opus', 215340], ['opus', 168577], ['opus', 217684], ['opus', 153175], ['gpt', 120809], ['gpt', 179124],
  ['opus', 198488], ['opus', 151612], ['gpt', 121869], ['gemini', 123878], ['opus', 170976], ['gpt', 186211],
  ['opus', 169749], ['haiku', 116121], ['haiku', 81914], ['gpt', 135374], ['gemini', 156746], ['opus', 177729],
  ['haiku', 123934], ['gpt', 121925], ['opus', 220809], ['haiku', 103621], ['gemini', 136490], ['haiku', 96758],
  ['gemini', 124715], ['gpt', 161434], ['gpt', 131970], ['gemini', 126836], ['gpt', 162941], ['haiku', 97818],
  ['gpt', 166679], ['opus', 187159], ['gemini', 182695], ['opus', 165954], ['opus', 180463], ['opus', 215842],
  ['gpt', 168186], ['gpt', 134258], ['gpt', 147762], ['opus', 180351], ['haiku', 80017], ['opus', 202784],
  ['opus', 152896], ['gpt', 184927], ['gpt', 294014], ['opus', 166847], ['gpt', 343112], ['opus', 195474],
  ['gpt', 147427], ['gemini', 178621], ['gpt', 182528], ['opus', 327631], ['haiku', 61368], ['opus', 164469],
  ['gpt', 174363], ['gpt', 182997], ['gpt', 158482], ['opus', 166170], ['opus', 201021], ['opus', 191504],
]
const COUNT = 26
function run(n: number): BudgetRun {
  // After the list, keep cycling its later part
  const [model, tokens] = PATTERN[n < PATTERN.length ? n : COUNT + ((n - COUNT) % (PATTERN.length - COUNT))]!
  return { id: String(n), label: `Run #${1200 + n}`, model, tokens }
}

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
