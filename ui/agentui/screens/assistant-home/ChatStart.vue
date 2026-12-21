<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import ChatThread from './ChatThread.vue'
import { SAMPLE_STEPS, sampleAnswer, useChatThread } from './chat'

// The start page of the AI Chat screens: a title, the composer and whatever sits under it; sending
// turns it into a chat with the composer at the bottom. Sending waits while `loading` is on.
const props = withDefaults(defineProps<{
  loading?: boolean
  placeholder?: string
  /** Width of the column under the composer */
  wide?: boolean
}>(), {
  loading: false,
  placeholder: 'Help me brainstorm ideas for…',
})

defineSlots<{
  title?: () => unknown
  below?: (p: { ask: (text: string) => void }) => unknown
}>()

const { messages, busy, send, thought, stop } = useChatThread()
const phase = ref<'start' | 'chat'>('start')
const pending = ref<string>()
const scroller = useTemplateRef<HTMLElement>('scroller')
const composer = useTemplateRef<HTMLElement>('composer')

function ask(text: string) {
  if (props.loading) {
    pending.value = text
    return
  }
  phase.value = 'chat'
  send(text, sampleAnswer(text), SAMPLE_STEPS)
}
watch(() => props.loading, (v) => {
  if (!v && pending.value) {
    ask(pending.value)
    pending.value = undefined
  }
})
watch(messages, () => nextTick(() => {
  const el = scroller.value
  if (el) el.scrollTop = el.scrollHeight
}), { deep: true })

function reset() {
  phase.value = 'start'
  messages.value = []
}
function focus() {
  composer.value?.querySelector('textarea')?.focus()
}
defineExpose({ ask, reset, focus })
</script>

<template>
  <section v-if="phase === 'start'" class="flex min-h-full flex-col items-center justify-center px-8 py-16">
    <h1 class="ascst-title m-0 text-center">
      <slot name="title" />
    </h1>
    <div ref="composer" class="mt-[30px] w-full max-w-[672px]">
      <ChatComposer class="max-w-none!" :placeholder="placeholder" :apps-loading="loading" @send="ask" />
    </div>
    <div class="w-full" :class="wide ? 'mt-7 max-w-[880px]' : 'mt-[18px] flex justify-center'">
      <slot name="below" :ask="ask" />
    </div>
  </section>

  <section v-else class="flex h-full flex-col">
    <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto px-8 pt-16 pb-6">
      <ChatThread class="mx-auto max-w-[672px]" :messages="messages" role="log" aria-live="polite" :aria-busy="busy" aria-label="Conversation" @thought="thought" />
    </div>
    <div class="shrink-0 px-8 pb-6">
      <ChatComposer class="mx-auto max-w-[672px]!" placeholder="Reply…" :tray="false" :busy="busy" @send="ask" @stop="stop" />
    </div>
  </section>
</template>

<style>
.ascst-title {
  color: var(--as-ink);
  font-size: 28px;
  font-weight: 500;
  line-height: 34px;
  letter-spacing: -0.7px;
}
</style>
