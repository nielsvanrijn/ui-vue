<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import HandoffRequest, { type HandoffAgent } from './HandoffRequest.vue'

const AGENTS: HandoffAgent[] = [
  { id: 'claude', name: 'Claude', logo: 'i-logos-claude-icon' },
  { id: 'chatgpt', name: 'ChatGPT', logo: 'i-simple-icons-openai' },
  { id: 'gemini', name: 'Gemini', logo: 'i-logos-google-gemini-icon' },
  { id: 'atlas', name: 'Atlas' },
]
const QUEUE = [
  { customer: 'Nora Lindqvist', topic: 'Delivery', ticket: 5310, channel: 'Email', channelIcon: 'i-logos-google-gmail', waited: 192 },
  { customer: 'Sam Okafor', topic: 'Refund', ticket: 5307, channel: 'Live chat', channelIcon: undefined, waited: 46 },
  { customer: 'Ilse Moreau', topic: 'Account', ticket: 5298, channel: 'Slack', channelIcon: 'i-logos-slack-icon', waited: 78 },
]

const at = ref(0)
// Set again on the client, so the clock starts where the demo wants it
const since = ref(0)
const taken = ref(false)
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(ms: number, fn: () => void) {
  const id = setTimeout(() => {
    timers.delete(id)
    fn()
  }, ms)
  timers.add(id)
}
function show(i: number) {
  at.value = i % QUEUE.length
  since.value = Date.now() - QUEUE[at.value]!.waited * 1000
}
onMounted(() => show(0))
onBeforeUnmount(() => timers.forEach(clearTimeout))

const wait = () => new Promise<void>(resolve => later(900, resolve))
async function handBack() {
  await wait()
  later(1500, () => !taken.value && show(at.value + 1))
}
</script>

<template>
  <HandoffRequest
    v-model:taken="taken"
    :customer="QUEUE[at]!.customer"
    :topic="QUEUE[at]!.topic"
    :ticket="QUEUE[at]!.ticket"
    :channel="QUEUE[at]!.channel"
    :channel-icon="QUEUE[at]!.channelIcon"
    :waiting-since="since"
    :agents="AGENTS"
    @take-over="wait"
    @hand-back="handBack"
  />
</template>
