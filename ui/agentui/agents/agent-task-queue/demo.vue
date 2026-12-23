<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentTaskQueue, { type TaskQueueJob } from './AgentTaskQueue.vue'

const POOL: TaskQueueJob[] = [
  { id: 'refund', title: 'Refund order #4821', text: 'The parcel came back damaged. Check the return photos, refund $84.20 to the card and tell Arjun when it lands.', icon: 'i-lucide-receipt', eta: 28, tools: 4 },
  { id: 'late', title: 'Reply about a late delivery', text: 'Maya\'s order is three days late. Look up the carrier scan and answer with a new date and a 10% code.', icon: 'i-lucide-mail', eta: 25, tools: 2 },
  { id: 'address', title: 'Update a shipping address', text: 'Sofia moved before her order shipped. Change the address with the carrier and confirm by email.', icon: 'i-lucide-truck', eta: 40, tools: 3 },
  { id: 'policy', title: 'Summarize the refund policy', text: 'Turn the six-page policy into a short help-center answer the chat can quote from.', icon: 'i-lucide-file-text', eta: 20, tools: 1 },
  { id: 'cancel', title: 'Cancel a subscription', text: 'Ben wants to stop his plan at the end of the month. Cancel, keep his data and send the receipt.', icon: 'i-lucide-credit-card', eta: 35, tools: 3 },
  { id: 'sizing', title: 'Answer a sizing question', text: 'Lena is between an M and an L for the rain jacket. Compare her past orders with the size chart.', icon: 'i-lucide-message-square', eta: 18, tools: 2 },
  { id: 'invoice', title: 'Resend invoice #1093', text: 'Tomás never got his invoice. Find it, check the email on file and send it again as a PDF.', icon: 'i-lucide-send', eta: 15, tools: 2 },
  { id: 'pickup', title: 'Book a return pickup', text: 'Ines is sending back two pairs of shoes. Book a courier for Thursday and print the label.', icon: 'i-lucide-truck', eta: 30, tools: 3 },
]
// Every job takes the same few seconds to watch; its clock shows the job's own eta
const JOB = 3600
const TICK = 100
// How long the check stays before the job leaves, in ms
const BEAT = 900
// Refills cycle through the jobs after the first three
const REFILL = 3

const jobs = ref<TaskQueueJob[]>(POOL.slice(0, 3))
// Ticks into the front job
const ticks = ref(0)
const progress = computed(() => Math.min(1, (ticks.value * TICK) / JOB))
const done = ref(7)
const held = ref(false)
let next = 0
let beat = 0
let timer: ReturnType<typeof setInterval> | undefined

function tick() {
  if (!jobs.value[0]) return
  if (progress.value < 1) {
    if (!held.value) ticks.value++
    beat = 0
    return
  }
  if (held.value || ++beat < BEAT / TICK) return
  // Done: the front job leaves, the next one starts and new ones join at the back
  const list = jobs.value.slice(1)
  while (list.length < 3) {
    const job = POOL[REFILL + (next % (POOL.length - REFILL))]!
    list.push({ ...job, id: `${job.id}-${next++}` })
  }
  jobs.value = list
  done.value++
  ticks.value = 0
  beat = 0
}

onMounted(() => {
  timer = setInterval(tick, TICK)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="-m-6 flex min-h-[400px] items-start justify-center px-4 pt-[47px] sm:-m-10 sm:min-h-[520px] sm:pt-[71px]">
    <AgentTaskQueue
      label="Support queue"
      :agent="{ id: 'lumen', name: 'Lumen' }"
      :jobs="jobs"
      :progress="progress"
      :elapsed="progress * (jobs[0]?.eta ?? 20)"
      :done="done"
      @jobs-change="list => (jobs = list)"
      @hold-change="h => (held = h)"
    />
  </div>
</template>
