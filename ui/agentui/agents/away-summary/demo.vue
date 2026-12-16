<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AwaySummary, { type AwayItem } from './AwaySummary.vue'

// Fixed relation between "since" and "now", so the head reads the same on server and client
const now = Date.now()
const since = now - (2 * 60 + 14) * 60_000

const initial = (): AwayItem[] => [
  { id: 'ingest', title: 'Ingest pipeline', kind: 'needs-you', detail: 'Waiting on: Which queue – Kafka or SQS?' },
  { id: 'report', title: 'Weekly report', kind: 'needs-you', detail: 'Waiting on: Send it to Dana or the whole team?' },
  { id: 'billing', title: 'Billing sync', kind: 'failed', detail: 'Failed: rate limit on Stripe after 1,284 invoices' },
  { id: 'auth', title: 'Auth refactor', kind: 'done', detail: 'Opened PR #482 · on staging' },
  { id: 'usage', title: 'Usage page', kind: 'done', detail: 'Shipped to Northwind' },
  { id: 'docs', title: 'Evalkit docs', kind: 'done', detail: 'Published 14 pages' },
  { id: 'load', title: 'Load test', kind: 'done', detail: 'Passed at 20k events a minute' },
  { id: 'tests', title: 'Flaky tests', kind: 'done', detail: 'Quarantined 3 tests in checkout' },
]

const items = ref(initial())
const collapsed = ref(false)

const answers: Record<string, string> = {
  ingest: 'Answered: Kafka · deploying to staging',
  report: 'Answered: the whole team · sent',
  billing: 'Retried · synced all 3,900 invoices',
}

function resolve(id: string) {
  items.value = items.value.map(i => (i.id === id ? { ...i, kind: 'done', detail: answers[id] } : i))
}

function act(id: string) {
  if (id === 'billing') return new Promise<void>(done => setTimeout(() => (resolve(id), done()), 1200))
  if (answers[id]) resolve(id)
}

// The agent keeps working while you read: answers come in, the card folds, then it all starts over
const timers: ReturnType<typeof setTimeout>[] = []
function cycle() {
  timers.length = 0
  timers.push(
    setTimeout(() => resolve('ingest'), 2600),
    setTimeout(() => resolve('billing'), 5700),
    setTimeout(() => resolve('report'), 8600),
    setTimeout(() => (collapsed.value = true), 11000),
    setTimeout(() => {
      items.value = initial()
      collapsed.value = false
    }, 13300),
    setTimeout(cycle, 17200),
  )
}
onMounted(cycle)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto flex min-h-[592px] w-full max-w-[600px] flex-col justify-center gap-3.5">
    <p class="m-0 ml-auto max-w-[85%] rounded-2xl bg-black/5 px-3 py-2 text-[13px] leading-5 text-default dark:bg-white/7">
      Get ingest onto staging today – ping me if you need anything.
    </p>
    <div class="flex items-center gap-2.5 text-[13px] leading-5 text-default">
      <span class="aws-avatar grid size-5 shrink-0 grid-cols-3 content-center justify-center gap-[1.5px] rounded-md" aria-hidden="true">
        <i v-for="n in 9" :key="n" class="size-1 rounded-[1px] bg-[#a651f0]" :class="n % 2 === 0 && 'opacity-25'" />
      </span>
      <p class="m-0">On it. I’ll split it into tasks and keep going while you’re out.</p>
    </div>

    <AwaySummary v-model:collapsed="collapsed" :since="since" :now="now" :items="items" :on-action="act" />

    <div class="aws-input mt-0.5 flex h-12 items-center gap-2 rounded-[14px] pr-2.5 pl-3.5">
      <span class="flex-1 text-[13px] leading-5 text-highlighted/40">Reply to the agent…</span>
      <span class="grid size-7 place-items-center rounded-full bg-(--ui-text) opacity-25">
        <UIcon name="i-lucide-arrow-up" class="size-3.5 text-(--ui-bg)" />
      </span>
    </div>
  </div>
</template>

<style>
.aws-avatar,
.aws-input {
  background: var(--ui-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.05);
}
.aws-input { box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.05), 0 6px 18px -10px rgb(0 0 0 / 0.12); }
.dark .aws-avatar,
.dark .aws-input {
  background: #19191b;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
</style>
