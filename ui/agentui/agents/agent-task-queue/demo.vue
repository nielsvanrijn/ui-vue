<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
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
// Simulated seconds per real second, so a job takes a few seconds to watch
const SPEED = 7.5
const TICK = 100
// How long the check stays before the job leaves, in ms
const BEAT = 1000

const jobs = ref<TaskQueueJob[]>(POOL.slice(0, 3))
const elapsed = ref(0)
const done = ref(7)
const held = ref(false)
let next = 3
let finishedAt = 0
let timer: ReturnType<typeof setInterval> | undefined

function tick() {
  const front = jobs.value[0]
  if (!front) return
  if (elapsed.value < (front.eta ?? 20)) {
    if (!held.value) elapsed.value = Math.min(front.eta ?? 20, elapsed.value + (SPEED * TICK) / 1000)
    finishedAt = 0
    return
  }
  finishedAt ||= Date.now()
  if (Date.now() - finishedAt < BEAT || held.value) return
  // Done: the front job leaves, the next one starts and new ones join at the back
  const list = jobs.value.slice(1)
  while (list.length < 3) {
    const job = POOL[next % POOL.length]!
    list.push({ ...job, id: `${job.id}-${next++}` })
  }
  jobs.value = list
  done.value++
  elapsed.value = 0
  finishedAt = 0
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
      :progress="jobs[0] ? elapsed / (jobs[0].eta ?? 20) : 0"
      :elapsed="elapsed"
      :done="done"
      @jobs-change="list => (jobs = list)"
      @hold-change="h => (held = h)"
    />
  </div>
</template>
