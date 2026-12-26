<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import FireEmbersOpus3 from './FireEmbersOpus3.vue'

const lit = ref(false)
const streak = ref(6)
const button = useTemplateRef<InstanceType<typeof FireEmbersOpus3>>('button')
const card = useTemplateRef<InstanceType<typeof FireEmbersOpus3>>('card')
const checkedIn = ref(false)

// The longer the streak, the hotter the card smoulders
const heat = computed(() => streak.value ? Math.min(1, 0.15 + streak.value / 14) : 0)

function ship() {
  button.value?.trigger()
}

function checkIn() {
  if (checkedIn.value) return
  streak.value++
  checkedIn.value = true
  card.value?.trigger(undefined, { preset: 'blaze', intensity: 0.6 + heat.value })
}

function miss() {
  if (!streak.value) return
  streak.value = 0
  checkedIn.value = false
  card.value?.trigger(undefined, { preset: 'douse' })
}
</script>

<template>
  <div class="flex flex-col items-center gap-14">
    <div class="flex flex-wrap items-center justify-center gap-12">
      <FireEmbersOpus3 :trigger-on="lit" :preset="lit ? 'ignite' : 'douse'" target="button">
        <USwitch v-model="lit" size="xl" label="Pilot light" />
      </FireEmbersOpus3>

      <FireEmbersOpus3 ref="button" preset="flare">
        <UButton label="Ship it" icon="i-lucide-rocket" color="neutral" variant="outline" @click="ship" />
      </FireEmbersOpus3>
    </div>

    <FireEmbersOpus3 ref="card" :smoulder="heat">
      <div class="w-64 rounded-xl border border-default bg-elevated/50 p-4">
        <div class="flex items-center gap-3">
          <UIcon name="i-lucide-flame" class="size-8 shrink-0" :class="streak ? 'text-warning' : 'text-dimmed'" />
          <div>
            <div class="text-sm font-medium text-highlighted tabular-nums">
              {{ streak }}-day streak
            </div>
            <div class="text-xs text-muted">
              {{ checkedIn ? 'Done for today' : streak ? 'Keep it burning' : 'Start a new streak' }}
            </div>
          </div>
        </div>
        <div class="mt-4 flex gap-2">
          <UButton :label="checkedIn ? 'Checked in' : 'Check in'" size="sm" color="neutral" variant="soft" block :disabled="checkedIn" @click="checkIn" />
          <UButton label="Miss a day" size="sm" color="neutral" variant="ghost" @click="miss" />
        </div>
      </div>
    </FireEmbersOpus3>
  </div>
</template>
