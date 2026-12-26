<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import FireworksOpus1 from './FireworksOpus1.vue'

const done = ref(false)
const published = ref(false)
const sessions = ref(3)
const GOAL = 5
const pop = useTemplateRef<InstanceType<typeof FireworksOpus1>>('pop')
const publish = useTemplateRef<InstanceType<typeof FireworksOpus1>>('publish')
const goal = useTemplateRef<InstanceType<typeof FireworksOpus1>>('goal')

function onPublish() {
  if (published.value) {
    published.value = false
    return
  }
  published.value = true
  publish.value?.trigger()
}

function log() {
  if (sessions.value >= GOAL) {
    sessions.value = 0
    return
  }
  sessions.value++
  if (sessions.value === GOAL) goal.value?.trigger()
}
</script>

<template>
  <div class="flex flex-col items-center gap-28">
    <div class="flex flex-wrap items-center justify-center gap-x-12 gap-y-8">
      <FireworksOpus1 ref="pop" preset="pop" color="var(--ui-success)" target="button">
        <UCheckbox v-model="done" size="lg" label="Mark complete" color="success" @update:model-value="v => v === true && pop?.trigger()" />
      </FireworksOpus1>

      <FireworksOpus1 ref="publish">
        <UButton
          :label="published ? 'Published' : 'Publish'"
          :icon="published ? 'i-lucide-check' : 'i-lucide-rocket'"
          :color="published ? 'neutral' : 'primary'"
          :variant="published ? 'outline' : 'solid'"
          @click="onPublish"
        />
      </FireworksOpus1>
    </div>

    <FireworksOpus1 ref="goal" preset="celebrate" :spread="180">
      <div class="w-64 rounded-xl border border-default bg-elevated/50 p-4">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Weekly goal</span>
          <span class="text-xs tabular-nums text-muted">{{ sessions }} / {{ GOAL }}</span>
        </div>
        <UProgress :model-value="sessions" :max="GOAL" size="sm" :color="sessions >= GOAL ? 'success' : 'primary'" class="mt-3" />
        <UButton
          :label="sessions >= GOAL ? 'Start a new week' : 'Log a session'"
          size="sm"
          color="neutral"
          variant="soft"
          block
          class="mt-4"
          @click="log"
        />
      </div>
    </FireworksOpus1>
  </div>
</template>
