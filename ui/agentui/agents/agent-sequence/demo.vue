<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import AgentSequence from './AgentSequence.vue'
import type { SeqMessage, SeqParticipant } from './sequence'

const participants: SeqParticipant[] = [
  { id: 'you', name: 'You', kind: 'person', description: 'Started the run from chat.' },
  { id: 'lead', name: 'Lead', kind: 'agent', mark: '000111011', model: 'Claude Opus', description: 'Plans the work and hands it out.' },
  { id: 'research', name: 'Researcher', kind: 'agent', mark: '111010101', model: 'Claude Sonnet', description: 'Reads code and finds causes.' },
  { id: 'coder', name: 'Coder', kind: 'agent', mark: '101101010', model: 'GPT-5', description: 'Writes the fix and ships a preview.' },
  { id: 'github', name: 'GitHub', kind: 'tool', logo: 'i-simple-icons-github', description: 'Code search, branches and pull requests.' },
  { id: 'vercel', name: 'Vercel', kind: 'tool', logo: 'i-simple-icons-vercel', description: 'Preview deployments.' },
]

const RUN: SeqMessage[] = [
  { id: 'm1', from: 'you', to: 'lead', label: 'Fix the checkout crash', at: 0, detail: 'Checkout crashes when the cart is empty – see Sentry issue CHK-311.' },
  { id: 'm2', from: 'lead', to: 'lead', label: 'Plan: find, patch, preview', at: 2_000, detail: '1. Find the cause\n2. Patch it on a branch\n3. Ship a preview' },
  { id: 'm3', from: 'lead', to: 'research', label: 'Find the cause', at: 3_000, frame: 'par' },
  { id: 'm4', from: 'lead', to: 'coder', label: 'Prepare a branch', at: 3_200, frame: 'par' },
  { id: 'm5', from: 'research', to: 'github', label: 'search_code("emptyCart")', at: 5_000, frame: 'par', detail: '{ "query": "emptyCart", "repo": "shop/web" }' },
  { id: 'm6', from: 'github', to: 'research', label: '3 matches', kind: 'reply', replyTo: 'm5', at: 6_000, frame: 'par', detail: 'cart.ts:42, cart.test.ts:18, checkout.tsx:97' },
  { id: 'm7', from: 'coder', to: 'lead', label: 'fix/empty-cart ready', kind: 'reply', replyTo: 'm4', at: 8_000, frame: 'par' },
  { id: 'm8', from: 'research', to: 'lead', label: 'Null total in cart.ts:42', kind: 'reply', replyTo: 'm3', at: 11_000, frame: 'par', detail: 'cart.total is null when items is empty; checkout reads total.amount.' },
  { id: 'm9', from: 'lead', to: 'coder', label: 'Guard empty carts', at: 12_000 },
  { id: 'm10', from: 'coder', to: 'vercel', label: 'deploy_preview()', at: 31_000, frame: 'retry' },
  { id: 'm11', from: 'vercel', to: 'coder', label: 'Build failed', kind: 'reply', replyTo: 'm10', status: 'failed', at: 49_000, frame: 'retry', detail: 'Type error: Property \'amount\' does not exist on type \'never\'.' },
  { id: 'm12', from: 'coder', to: 'vercel', label: 'deploy_preview()', at: 52_000, frame: 'retry' },
  { id: 'm13', from: 'vercel', to: 'coder', label: 'Preview ready', kind: 'reply', replyTo: 'm12', at: 68_000, frame: 'retry', detail: 'https://shop-git-fix-empty-cart.vercel.app' },
  { id: 'm14', from: 'coder', to: 'lead', label: 'PR #482 opened', kind: 'reply', replyTo: 'm9', at: 70_000 },
  { id: 'm15', from: 'lead', to: 'you', label: 'Fixed – PR #482 ready to merge', kind: 'reply', replyTo: 'm1', at: 72_000 },
]

const messages = ref<SeqMessage[]>([])
let timer: ReturnType<typeof setTimeout> | undefined
// The next message waits until the diagram is in view
const host = ref<HTMLElement>()
const onScreen = useOnScreen(host)
let held = false
watch(onScreen, (on) => {
  if (!on || !held) return
  held = false
  step()
})

// The two parallel hand-offs follow each other quickly
const gapAfter = (n: number) => (n === 2 || n === 3 ? 450 : 900)

function step() {
  if (!onScreen.value) return void (held = true)
  const n = messages.value.length
  if (n < RUN.length) {
    messages.value = RUN.slice(0, n + 1)
    timer = setTimeout(step, n + 1 < RUN.length ? gapAfter(n + 1) : 4300)
  }
  else {
    messages.value = []
    timer = setTimeout(step, 900)
  }
}
onMounted(() => (timer = setTimeout(step, 500)))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div ref="host" class="mx-auto min-h-[700px] max-w-[760px]">
    <AgentSequence title="Fix the checkout crash" :participants="participants" :messages="messages" />
  </div>
</template>
