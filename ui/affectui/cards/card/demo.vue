<script setup lang="ts">
import { ref } from 'vue'
import Card from './Card.vue'
import CardContent from './CardContent.vue'
import CardFooter from './CardFooter.vue'
import CardHeader from './CardHeader.vue'

const stats = [
  { label: 'Tickets', value: '142' },
  { label: 'Resolved', value: '96%' },
  { label: 'Spent today', value: '$4.20' },
]
const modes = [
  { id: 'draft', title: 'Draft only', description: 'You send every reply' },
  { id: 'send', title: 'Send for me', description: 'Asks before refunds' },
]
const mode = ref('draft')

// The agent's mark: a 3×3 grid of dots, some fainter
const dots = [
  [0, 0, 1], [9, 0, 0.55],
  [0, 4.5, 1], [4.5, 4.5, 0.75], [9, 4.5, 1],
  [0, 9, 0.45], [4.5, 9, 1], [9, 9, 0.45],
]
</script>

<template>
  <div class="mx-auto grid w-full max-w-[400px] py-8">
    <Card>
      <CardHeader title="Support triage" description="Sorts new tickets and drafts the first reply">
        <template #icon>
          <span class="grid size-10 place-items-center rounded-lg bg-black/4 text-[#3b82f6] dark:bg-white/6 dark:text-[#4d7fd8]">
            <svg viewBox="0 0 12 12" class="size-3" aria-hidden="true">
              <rect v-for="([x, y, o], i) in dots" :key="i" :x="x" :y="y" width="3" height="3" rx="0.6" fill="currentColor" :opacity="o" />
            </svg>
          </span>
        </template>
        <template #action>
          <button type="button" aria-label="More" class="grid size-7 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary">
            <UIcon name="i-lucide-ellipsis" class="size-4" />
          </button>
        </template>
      </CardHeader>
      <CardContent>
        <dl class="m-0 grid grid-cols-3 gap-3">
          <div v-for="s in stats" :key="s.label" class="grid min-w-0">
            <dt class="text-xs text-muted">
              {{ s.label }}
            </dt>
            <dd class="m-0 text-[15px]/6 text-highlighted tabular-nums">
              {{ s.value }}
            </dd>
          </div>
        </dl>
      </CardContent>
      <CardFooter>
        Running · started 2 min ago
        <button type="button" class="ms-auto h-7 cursor-pointer rounded-md bg-default px-3 text-[13px]/5 font-medium text-highlighted shadow-xs ring ring-default transition-colors hover:bg-elevated/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:bg-elevated">
          Open
        </button>
      </CardFooter>
    </Card>

    <p id="card-demo-replies" class="mt-6 mb-2 text-[10px]/4 font-medium tracking-[0.05em] text-muted uppercase">
      Replies
    </p>
    <ul class="m-0 grid list-none grid-cols-2 gap-2 p-0" aria-labelledby="card-demo-replies">
      <Card v-for="m in modes" :key="m.id" as="li" interactive :selected="mode === m.id">
        <CardHeader :description="m.description" title-as="p">
          <template #title>
            <button type="button" :aria-pressed="mode === m.id" @click="mode = m.id">
              {{ m.title }}
            </button>
          </template>
        </CardHeader>
      </Card>
    </ul>
  </div>
</template>
