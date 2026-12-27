<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AchievementToastA, { type AchievementRarity } from './AchievementToastA.vue'

interface Goal {
  goal: string
  action: string
  title: string
  description: string
  icon: string
  points: number
  rarity: AchievementRarity
}

const goals: Goal[] = [
  { goal: 'Run your first 5K', action: 'Log run', title: 'Off the couch', description: 'First 5K, in 28:41', icon: 'i-lucide-footprints', points: 50, rarity: 'rare' },
  { goal: 'Seven days in a row', action: 'Check in', title: 'On a roll', description: 'A full week without a gap', icon: 'i-lucide-flame', points: 150, rarity: 'epic' },
  { goal: 'Finish a marathon', action: 'Finish', title: 'The whole way', description: '42.2 km in 4:12', icon: 'i-lucide-trophy', points: 500, rarity: 'legendary' },
]

const week = [3.2, 5, 0, 6.4, 4.1, 8, 5.2]
const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const current = ref(goals[2]!)
const open = ref(false)

async function unlock(goal: Goal) {
  open.value = false
  await nextTick()
  current.value = goal
  open.value = true
}

let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => (timer = setTimeout(() => unlock(goals[2]!), 700)))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto flex w-full max-w-100 flex-col items-center gap-6">
    <section class="w-full rounded-3xl bg-default p-5 ring ring-default">
      <div class="flex items-end justify-between gap-6">
        <div>
          <p class="text-sm text-muted">This week</p>
          <p class="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-highlighted">31.9 <span class="text-base font-normal tracking-normal text-muted">km</span></p>
        </div>
        <div class="flex items-end gap-2" aria-hidden="true">
          <div v-for="(km, i) in week" :key="i" class="flex flex-col items-center gap-1.5">
            <span class="w-3.5 rounded-full" :class="km ? 'bg-primary' : 'bg-accented'" :style="{ height: `${8 + km * 5}px` }" />
            <span class="text-[11px]/none text-muted">{{ days[i] }}</span>
          </div>
        </div>
      </div>
      <ul class="mt-5 divide-y divide-default border-t border-default">
        <li v-for="goal in goals" :key="goal.goal" class="flex items-center gap-3 py-3 last:pb-0">
          <UIcon :name="goal.icon" class="size-4.5 shrink-0 text-muted" />
          <span class="min-w-0 flex-1 truncate text-sm text-default">{{ goal.goal }}</span>
          <UButton :label="goal.action" :aria-label="`${goal.action}: ${goal.goal}`" size="sm" color="neutral" variant="soft" class="rounded-full px-3" @click="unlock(goal)" />
        </li>
      </ul>
    </section>

    <AchievementToastA
      v-model:open="open"
      :title="current.title"
      :description="current.description"
      :icon="current.icon"
      :points="current.points"
      :rarity="current.rarity"
    />
  </div>
</template>
