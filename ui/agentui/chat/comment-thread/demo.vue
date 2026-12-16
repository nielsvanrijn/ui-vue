<script setup lang="ts">
import { markRaw } from 'vue'
import AssistantMark from './AssistantMark.vue'
import CommentThread, { type ThreadAuthor, type ThreadMessage } from './CommentThread.vue'
import { woman6, woman71 } from '../../portraits'

const atlas: ThreadAuthor = { name: 'Atlas', avatar: markRaw(AssistantMark), assistant: true }
const lena: ThreadAuthor = { name: 'Lena Lindqvist', avatar: woman71 }
const me: ThreadAuthor = { name: 'Sofia Marin', avatar: woman6 }

const t = Date.now()
const messages: ThreadMessage[] = [
  { id: 'c1', author: lena, createdAt: t - 3 * 60_000, text: '/edit Rename every “customers” to “members” on the pricing page.' },
  {
    id: 'c2',
    author: atlas,
    createdAt: t - 60_000,
    text: '',
    status: 'Edit completed',
    details: ['Renamed 12 mentions in 3 sections', 'Kept “customer support” as it is', 'Left the legal pages untouched'],
  },
]

const answers = [
  'Done – I also updated the meta description.',
  'Good catch. I\'ll leave a note for the copy review.',
  'On it. You\'ll see the change in a minute.',
]
let next = 0

// Mentioning @Atlas gets an answer after a short think; any other reply is just posted
function reply(text: string) {
  if (!/@atlas/i.test(text)) return
  const answer = answers[next++ % answers.length]!
  return new Promise<ThreadMessage>(resolve => setTimeout(() => resolve({
    id: `a-${Date.now()}`,
    author: atlas,
    createdAt: Date.now(),
    text: answer,
  }), 1400))
}
</script>

<template>
  <div class="flex min-h-[520px] w-full items-center justify-center px-4 py-16">
    <CommentThread
      :messages="messages"
      :current-user="me"
      :assistant="atlas"
      :on-reply="reply"
      :on-close="() => {}"
      style="--ctc-min-height: 290px"
    />
  </div>
</template>
