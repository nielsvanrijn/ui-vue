<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import type { VanishMessage } from './VanishBubbleB.vue'
import VanishChatB from './VanishChatB.vue'

const after = ref(10)
const messages = ref<VanishMessage[]>([
  { id: 1, text: 'Did you book the place for her birthday?', ttl: 6 },
  { id: 2, text: 'Yes! Saturday at eight, the rooftop on Keizersgracht.', mine: true, ttl: 10 },
  { id: 3, text: 'Perfect. She still has no idea.', ttl: 14 },
  { id: 4, text: 'Let\'s keep it that way.', mine: true, ttl: 18 },
])

const replies = ['Got it, my lips are sealed.', 'Gone before anyone sees it.', 'Noted. What message?']
let count = 0
let timer: ReturnType<typeof setTimeout> | undefined

function reply() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    messages.value = [...messages.value, { id: `reply-${count}`, text: replies[count++ % replies.length]!, ttl: after.value }]
  }, 1400)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex w-full justify-center">
    <VanishChatB v-model:messages="messages" v-model:after="after" name="Noor Haddad" @send="reply" />
  </div>
</template>
