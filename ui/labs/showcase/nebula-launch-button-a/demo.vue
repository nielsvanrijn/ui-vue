<script setup lang="ts">
import { ref } from 'vue'
import NebulaLaunchButtonA, { type LaunchReport } from './NebulaLaunchButtonA.vue'

const broken = ref(false)
const live = ref(false)

const STEPS = ['Building', 'Running checks', 'Shifting traffic']

async function deploy(report: LaunchReport) {
  for (const [i, step] of STEPS.entries()) {
    report(i / STEPS.length + 0.08, step)
    await new Promise(resolve => setTimeout(resolve, 650))
    report((i + 0.7) / STEPS.length)
    await new Promise(resolve => setTimeout(resolve, 650))
    if (broken.value && i === 1) throw new Error('Health check failed')
  }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-md flex-col items-center gap-24">
    <div class="relative z-20 text-center">
      <p class="text-sm text-muted">
        acme-web, production
      </p>
      <h3 class="mt-1.5 text-2xl font-semibold tracking-tight text-highlighted">
        {{ live ? 'v4.2.0 is out' : 'v4.2.0 is ready to ship' }}
      </h3>
      <p class="mt-2 text-sm text-muted tabular-nums">
        {{ live ? 'Serving all traffic' : '12 commits since v4.1.7' }}
      </p>
    </div>

    <NebulaLaunchButtonA label="Deploy to production" done-label="v4.2.0 is live" error-label="Checks failed, retry" :action="deploy" @done="live = true" />

    <USwitch v-model="broken" size="sm" color="neutral" label="Let the checks fail" class="relative z-20" />
  </div>
</template>
