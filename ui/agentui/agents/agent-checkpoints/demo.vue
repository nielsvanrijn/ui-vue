<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentCheckpoints, { type Checkpoint } from './AgentCheckpoints.vue'

const STRIPE = 'stripe'
const GITHUB = 'i-simple-icons-github'

const run: Checkpoint[] = [
  { id: 'c1', title: 'Read the brief', icon: 'i-logos-slack-icon', at: 9_000, cost: 0.02 },
  { id: 'c2', parent: 'c1', title: 'Scaffolded the pricing page', icon: GITHUB, files: 4, at: 30_000, cost: 0.06 },
  { id: 'c3', parent: 'c2', title: 'Wrote the plan copy', icon: 'i-simple-icons-notion', files: 1, at: 47_000, cost: 0.05 },
  { id: 'c4', parent: 'c3', title: 'Built the pricing table', icon: 'i-logos-figma', files: 3, at: 81_000, cost: 0.11 },
  { id: 'c5', parent: 'c4', title: 'Added Stripe checkout', icon: STRIPE, files: 5, at: 122_000, cost: 0.14 },
  { id: 'c6', parent: 'c5', title: 'Tests failing – 4 of 12', icon: GITHUB, status: 'failed', at: 148_000, cost: 0.04 },
]
const retry: Checkpoint[] = [
  { id: 'c7', parent: 'c4', title: 'Switched to Stripe Elements', icon: STRIPE, files: 3, at: 186_000, cost: 0.12 },
  { id: 'c8', parent: 'c7', title: 'Tests pass – 12 of 12', icon: GITHUB, at: 210_000, cost: 0.04 },
  { id: 'c9', parent: 'c8', title: 'Opened the pull request', icon: GITHUB, files: 1, at: 221_000, cost: 0.03 },
]

const STEP = 1430
const checkpoints = ref<Checkpoint[]>([])
const timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))

// Every loop gets fresh ids, so its rows animate in again
let loop = 0
const own = (c: Checkpoint): Checkpoint => ({ ...c, id: `${c.id}-${loop}`, parent: c.parent && `${c.parent}-${loop}` })

// Each checkpoint lands with a short working shimmer, then settles on its own status
function land(c: Checkpoint) {
  checkpoints.value = [...checkpoints.value, { ...c, status: 'running' }]
  later(720, () => {
    checkpoints.value = checkpoints.value.map(x => (x.id === c.id ? { ...x, status: c.status ?? 'done' } : x))
  })
}

function play() {
  timers.forEach(clearTimeout)
  timers.length = 0
  checkpoints.value = []
  loop++
  land(own(run[0]!))
  run.slice(1).forEach((c, i) => later(STEP * (i + 1), () => land(own(c))))
  let t = STEP * 5 + 1470
  retry.forEach((c) => {
    later(t, () => land(own(c)))
    t += STEP
  })
  later(t - STEP + 5100, play)
}

function rewind(from: Checkpoint) {
  timers.forEach(clearTimeout)
  timers.length = 0
  later(9000, play)
  checkpoints.value = checkpoints.value.map(c => (c.status === 'running' ? { ...c, status: 'done' } : c))
  land({ id: `r${Date.now()}`, parent: from.id, title: 'Switched to Stripe Elements', icon: STRIPE, at: Math.max(...checkpoints.value.map(c => c.at ?? 0)) + 20_000, cost: 0.12 })
}

onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto max-w-[480px]">
    <AgentCheckpoints :checkpoints="checkpoints" task="Ship the pricing page" :on-rewind="rewind">
      <template #icon="{ checkpoint }">
        <span v-if="checkpoint.icon === STRIPE" class="grid size-[11px] place-items-center rounded-[2px] bg-[#635bff]">
          <UIcon name="i-simple-icons-stripe" class="size-[6.5px] text-white" />
        </span>
        <UIcon v-else :name="checkpoint.icon ?? 'i-lucide-circle-dot'" class="size-[11px]" />
      </template>
    </AgentCheckpoints>
  </div>
</template>
