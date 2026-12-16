<script setup lang="ts">
import { ref } from 'vue'
import CommentsPanel, { type PanelComment } from './CommentsPanel.vue'
import { man32, man46, man75, woman26, woman44, woman68 } from '../../portraits'

const minutes = (m: number) => Date.now() - m * 60_000
const comments = ref<PanelComment[]>([
  { id: 'c1', author: { name: 'Mara Lindqvist', avatar: woman44 }, createdAt: minutes(2), text: '/edit Rename every “customers” to “members” on the pricing page.' },
  { id: 'c2', author: { name: 'Jonas Weber', avatar: man32 }, createdAt: minutes(5), text: 'Should we mention the launch discount in the hero too?' },
  { id: 'c3', author: { name: 'Lena Hart', avatar: woman68 }, createdAt: minutes(11), text: 'The new illustrations look great on mobile.' },
  { id: 'c4', author: { name: 'Theo Brandt', avatar: man75 }, createdAt: minutes(18), text: '/edit Shorten every FAQ answer to two sentences.' },
  { id: 'c5', author: { name: 'Sofia Marin', avatar: woman26 }, createdAt: minutes(26), text: 'Can we ship this before Friday?' },
])
const runEdit = () => new Promise<void>(resolve => setTimeout(resolve, 1100))
// The original's demo leaves the panel open on close
const close = () => {}
</script>

<template>
  <div class="mx-auto flex min-h-[430px] w-full max-w-100 items-center justify-center">
    <CommentsPanel
      :comments="comments"
      :current-user="{ name: 'Noah Keller', avatar: man46 }"
      :on-run-edit="runEdit"
      :on-close="close"
    />
  </div>
</template>
