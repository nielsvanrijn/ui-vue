<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import FrostComposerB from './FrostComposerB.vue'

const QUESTIONS = ['And if it rains?', 'Which bakery opens first?', 'Can we do it by bike?']
const ANSWERS = [
  'Then start at the market hall. It is covered, and the coffee is good.',
  'Vlam, at seven. Go before nine, the cardamom buns run out.',
  'Yes, it is 14 km and nearly flat. Keep the river on your left.',
]

interface Message { id: number, mine: boolean, text: string }
const messages = ref<Message[]>([
  { id: 0, mine: true, text: 'Plan a slow Saturday in Utrecht' },
  { id: 1, mine: false, text: 'Bakery, canal walk, lunch at the wharf, and a bookshop before the train home.' },
])
const draft = ref(QUESTIONS[0]!)
const timers: ReturnType<typeof setTimeout>[] = []
let turn = 0

function onSend(text: string) {
  const at = turn++ % ANSWERS.length
  messages.value.push({ id: turn * 2, mine: true, text })
  timers.push(setTimeout(() => {
    messages.value.push({ id: turn * 2 + 1, mine: false, text: ANSWERS[at]! })
  }, 600))
  // The next question is ready to send, so the limit is a few clicks away
  void nextTick(() => (draft.value = QUESTIONS[(at + 1) % QUESTIONS.length]!))
}
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto flex h-112 w-full max-w-112 flex-col">
    <div class="fcm-chat flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden pb-9" aria-live="polite">
      <p
        v-for="m in messages.slice(-5)"
        :key="m.id"
        class="max-w-[85%] shrink-0 text-sm/5.5"
        :class="m.mine ? 'self-end rounded-2xl bg-elevated px-3.5 py-2 text-highlighted' : 'self-start text-default'"
      >
        {{ m.text }}
      </p>
    </div>
    <FrostComposerB v-model="draft" :limit="3" :cooldown="12" class="mb-12" @send="onSend">
      <template #actions>
        <UButton icon="i-lucide-paperclip" color="neutral" variant="ghost" size="sm" aria-label="Attach a file" class="-ml-2" />
      </template>
    </FrostComposerB>
  </div>
</template>

<style>
.fcm-chat {
  mask-image: linear-gradient(transparent, #000 3rem);
}
</style>
