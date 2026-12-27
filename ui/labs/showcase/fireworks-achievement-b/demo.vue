<script setup lang="ts">
import { computed, ref } from 'vue'
import LevelBadgeB from './LevelBadgeB.vue'

const names = ['Conversationalist', 'Storyteller', 'Night owl', 'Local', 'Poet']
const rewards = ['Podcasts', 'Short stories', 'Late-night radio', 'Slang pack', 'Poetry corner']

const total = ref({ level: 11, xp: 1290 })
const goal = computed(() => 1500 + (total.value.level - 11) * 100)
const at = (list: string[], level: number) => list[(level - 11) % list.length]!

function earn(amount: number) {
  const { level, xp } = total.value
  total.value = xp + amount >= goal.value
    ? { level: level + 1, xp: xp + amount - goal.value }
    : { level, xp: xp + amount }
}
</script>

<template>
  <section class="mx-auto flex w-full max-w-92 flex-col items-center rounded-3xl bg-default p-5 ring ring-default">
    <header class="mb-16 flex w-full items-center gap-3">
      <span class="grid size-10 shrink-0 place-items-center rounded-full bg-elevated">
        <UIcon name="i-lucide-languages" class="size-5 text-toned" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium text-highlighted">Italian</p>
        <p class="text-xs text-muted">Unit 4, asking the way</p>
      </div>
      <span class="flex items-center gap-1.5 text-sm font-medium tabular-nums text-default">
        <UIcon name="i-lucide-flame" class="size-4 text-warning" />43 days
      </span>
    </header>

    <LevelBadgeB :level="total.level" :xp="total.xp" :goal="goal" :title="at(names, total.level)">
      <template #reward="{ level }">
        <UBadge icon="i-lucide-lock-open" :label="`${at(rewards, level)} unlocked`" color="primary" variant="soft" size="lg" class="rounded-full px-3" />
      </template>
    </LevelBadgeB>

    <div class="mt-5 grid w-full grid-cols-2 gap-2.5">
      <UButton color="neutral" variant="outline" size="lg" block class="rounded-xl" @click="earn(120)">
        Lesson <span class="font-normal text-muted">+120</span>
      </UButton>
      <UButton color="neutral" size="lg" block class="rounded-xl" @click="earn(400)">
        Final quiz <span class="font-normal opacity-70">+400</span>
      </UButton>
    </div>
  </section>
</template>
