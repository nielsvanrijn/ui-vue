<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import PsychicDeployDockB, { type DockEnvironment, type DockRelease, type DockValue } from './PsychicDeployDockB.vue'

const releases: DockRelease[] = [
  { id: 'r3', version: '2.14.0', title: 'Bulk edit in tables', meta: 'main · 12 minutes ago' },
  { id: 'r2', version: '2.13.4', title: 'Fix time zones in exports', meta: 'main · yesterday' },
]

const environments: DockEnvironment[] = [
  { id: 'preview', name: 'Preview', icon: 'i-lucide-eye', color: '#6366f1' },
  { id: 'staging', name: 'Staging', icon: 'i-lucide-flask-conical', color: '#8b5cf6' },
  { id: 'production', name: 'Production', icon: 'i-lucide-globe', color: '#c026d3' },
]

const live = ref<DockValue>({ production: 'r2' })

let timer: ReturnType<typeof setTimeout> | undefined
const deploy = () => new Promise<void>((resolve) => {
  timer = setTimeout(resolve, 3200)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-110">
    <PsychicDeployDockB v-model="live" :releases="releases" :environments="environments" :action="deploy" />
    <p class="mt-5 text-center text-xs text-balance text-muted">
      Drag a release onto an environment, or pick one and then the other
    </p>
  </div>
</template>
