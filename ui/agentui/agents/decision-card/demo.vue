<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import DecisionCard, { type Decision, type DecisionAnswer } from './DecisionCard.vue'

const all: Decision[] = [
  {
    id: 'queue',
    task: 'Ingest pipeline',
    question: 'Which queue should the ingest service use?',
    options: [
      { id: 'kafka', title: 'Kafka', summary: 'A durable log – a day of events to replay after a bad deploy', recommended: true },
      { id: 'sqs', title: 'SQS', summary: 'Managed, nothing to run – but no replay' },
      { id: 'pg', title: 'Postgres queue', summary: 'The database you already have – won\'t keep up with the bursts' },
      { id: 'nats', title: 'NATS JetStream', summary: 'Light, with replay – a smaller community' },
    ],
  },
  {
    id: 'empty',
    task: 'Client dashboard',
    kind: 'pick',
    question: 'Which empty state for the dashboard?',
    options: [
      { id: 'illustration', title: 'Illustration', blocks: 'illustration' },
      { id: 'checklist', title: 'Setup checklist', blocks: 'checklist', recommended: true },
      { id: 'sample', title: 'Sample data', blocks: 'chart' },
    ],
  },
  {
    id: 'update',
    task: 'Weekly update',
    kind: 'approval',
    question: 'Send the weekly update to Northwind?',
    facts: [
      { label: 'To', value: 'Dana Reyes, Northwind' },
      { label: 'Subject', value: 'Week 45: ingest is live, dashboard in review' },
      { label: 'Body', value: 'Ingest runs on staging and took Tuesday\'s spike without losing an event...' },
    ],
  },
]

const open = ref<Decision[]>([...all])
const said = ref('Three tasks wait on you – everything else keeps running.')
const composer = ref<HTMLTextAreaElement>()
const touched = ref(false)

function onDecide(id: string, a: DecisionAnswer) {
  const d = open.value.find(x => x.id === id)
  if (a === 'approve') said.value = 'Approved – on it.'
  else if (a === 'decline') said.value = 'Declined – I\'ll leave it.'
  else if ('text' in a) said.value = `“${a.text}” – on it.`
  else said.value = `${d?.options?.find(o => o.id === a.option)?.title ?? 'Done'} – on it.`
  open.value = open.value.filter(x => x.id !== id)
  if (!open.value.length && touched.value) composer.value?.focus()
}

// Answers each decision on its own until someone takes over
let timer: ReturnType<typeof setTimeout> | undefined
function step() {
  if (touched.value) return
  const d = open.value[0]
  if (!d) return
  const pick = d.options?.find(o => o.recommended) ?? d.options?.[0]
  onDecide(d.id, d.kind === 'approval' ? 'approve' : { option: pick!.id })
  timer = setTimeout(open.value.length ? step : restart, open.value.length ? 3400 : 2600)
}
function restart() {
  open.value = [...all]
  said.value = 'Three tasks wait on you – everything else keeps running.'
  timer = setTimeout(step, 3400)
}
onMounted(() => (timer = setTimeout(step, 3100)))
onBeforeUnmount(() => clearTimeout(timer))
function takeOver() {
  touched.value = true
  clearTimeout(timer)
}
</script>

<template>
  <div class="dcd mx-auto flex min-h-[530px] w-full max-w-[600px] flex-col justify-center" @pointerdown="takeOver" @keydown="takeOver">
    <p class="dcd-said m-0 mb-4 flex h-5 items-center gap-2 px-3 text-[13px] leading-5" aria-live="polite">
      <span class="dcd-mark" aria-hidden="true">
        <i v-for="i in 9" :key="i" :class="{ 'opacity-25': i % 2 === 0 }" />
      </span>
      <span class="min-w-0 truncate">{{ said }}</span>
    </p>

    <div>
      <DecisionCard :decisions="open" @decide="onDecide" />
    </div>

    <!-- A plain stand-in for the chat composer -->
    <div class="dcd-composer mt-2 rounded-2xl px-2.5 pt-3.5 pb-2.5">
      <textarea ref="composer" rows="2" placeholder="Ask for anything…" class="block h-10 w-full resize-none bg-transparent px-1 text-[13px] leading-5 text-highlighted outline-none" />
      <div class="mt-3.5 flex h-7 items-center">
        <button type="button" class="dcd-btn size-7" aria-label="Add">
          <UIcon name="i-lucide-plus" class="dcd-thin size-4" />
        </button>
        <button type="button" class="dcd-btn dcd-soft ml-1 h-7 gap-1.5 pr-2.5 pl-2">
          <UIcon name="i-lucide-hand" class="size-4" />
          <span>Request approval</span>
        </button>
        <span class="flex-1" />
        <button type="button" class="dcd-btn h-7 gap-1 pr-1.5 pl-2">
          <span class="dcd-strong">Auto</span>
          <UIcon name="i-hugeicons-arrow-down-01" class="dcd-thin mx-px size-3.5" />
        </button>
        <button type="button" class="dcd-btn ml-1 size-7" aria-label="Dictate">
          <UIcon name="i-hugeicons-mic-01" class="dcd-thin size-4" />
        </button>
        <button type="button" class="dcd-btn dcd-send ml-1.5 size-7" disabled aria-label="Send">
          <UIcon name="i-hugeicons-arrow-up-02" class="size-4" />
        </button>
      </div>
    </div>
  </div>
</template>

<style>
.dcd { --dcd-icon: 45%; --dcd-soft: 45%; --dcd-strong: 88%; --dcd-send: 6%; --dcd-send-icon: 27%; --dcd-card: var(--ui-bg); --dcd-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05); }
.dark .dcd { --dcd-icon: 50%; --dcd-soft: 46%; --dcd-strong: 90%; --dcd-send: 8%; --dcd-send-icon: 30%; --dcd-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%); --dcd-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4); }
.dcd-said { color: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent); }
.dcd-mark {
  display: grid;
  flex-shrink: 0;
  grid-template-columns: repeat(3, 4px);
  gap: 1.5px;
  width: 20px;
  height: 20px;
  padding: 3px;
  border-radius: 6px;
  background: var(--dcd-card);
  box-shadow: var(--dcd-ring);
}
.dcd-mark i { height: 4px; border-radius: 1px; background: #a651f0; }
.dcd-composer { background: var(--dcd-card); box-shadow: var(--dcd-ring); }
.dcd-composer textarea::placeholder { color: color-mix(in oklab, var(--ui-text-highlighted) 36%, transparent); }
.dcd-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  font-size: 13px;
  line-height: 20px;
  color: color-mix(in oklab, var(--ui-text-highlighted) var(--dcd-icon), transparent);
  transition: background-color 160ms ease, color 160ms ease;
}
.dcd-btn:not(:disabled):hover { background: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent); }
.dcd-soft span { color: color-mix(in oklab, var(--ui-text-highlighted) var(--dcd-soft), transparent); }
.dcd-strong { color: color-mix(in oklab, var(--ui-text-highlighted) var(--dcd-strong), transparent); }
.dcd-thin { --icon-stroke: 1.6; }
.dcd-send { --icon-stroke: 1.8; background: color-mix(in oklab, var(--ui-text-highlighted) var(--dcd-send), transparent); color: color-mix(in oklab, var(--ui-text-highlighted) var(--dcd-send-icon), transparent); }
</style>
