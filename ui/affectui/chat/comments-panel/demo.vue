<script setup lang="ts">
import { ref } from 'vue'
import CommentsPanel, { type PanelComment } from './CommentsPanel.vue'

const minutes = (m: number) => Date.now() - m * 60_000
const comments = ref<PanelComment[]>([
  { id: 'c1', author: { name: 'Mara Lindqvist' }, createdAt: minutes(2), text: '/edit Rename every “customers” to “members” on the pricing page.' },
  { id: 'c2', author: { name: 'Jonas Weber' }, createdAt: minutes(5), text: 'Should we mention the launch discount in the hero too?' },
  { id: 'c3', author: { name: 'Lena Hart' }, createdAt: minutes(11), text: 'The new illustrations look great on mobile.' },
  { id: 'c4', author: { name: 'Theo Brandt' }, createdAt: minutes(18), text: '/edit Shorten every FAQ answer to two sentences.' },
  { id: 'c5', author: { name: 'Sofia Marin' }, createdAt: minutes(26), text: 'Can we ship this before Friday?' },
])
const open = ref(true)
const runEdit = () => new Promise<void>(resolve => setTimeout(resolve, 1200))
</script>

<template>
  <div class="mx-auto flex min-h-110 w-full max-w-100 items-center justify-center py-8">
    <CommentsPanel
      v-if="open"
      :comments="comments"
      :current-user="{ name: 'Noah Keller' }"
      :on-run-edit="runEdit"
      :on-close="() => (open = false)"
    />
    <UButton v-else label="Show comments" icon="i-lucide-message-square" color="neutral" variant="outline" @click="open = true" />
  </div>
</template>
