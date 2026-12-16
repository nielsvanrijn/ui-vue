<script setup lang="ts">
import { markRaw } from 'vue'
import AssistantMark from './AssistantMark.vue'
import CommentThread, { type ThreadAuthor, type ThreadMessage } from './CommentThread.vue'

const atlas: ThreadAuthor = { name: 'Atlas', avatar: markRaw(AssistantMark), assistant: true }
const lena: ThreadAuthor = { name: 'Lena Lindqvist' }
const me: ThreadAuthor = { name: 'You' }

// Whole minutes, so the server and the browser render the same timestamps
const t = Math.floor(Date.now() / 60_000) * 60_000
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

// Mentioning @Atlas gets an answer after a short think; any other reply is just posted
function reply(text: string) {
  if (!/@atlas/i.test(text)) return
  return new Promise<ThreadMessage>(resolve => setTimeout(() => resolve({
    id: `a-${Date.now()}`,
    author: atlas,
    createdAt: Date.now(),
    text: '',
    status: 'Edit completed',
    details: ['Updated the pricing page as asked', 'Checked the other pages for the same wording'],
  }), 1800))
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
