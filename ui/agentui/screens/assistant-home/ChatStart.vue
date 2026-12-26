<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import ChatThread from './ChatThread.vue'
import { promptReply, useChatThread } from './chat'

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
const dock = useTemplateRef<HTMLElement>('dock')

// Leaving the start: title and prompts fade out, then the chat mounts and the composer glides down
const leaving = ref(false)
let leaveTimer: ReturnType<typeof setTimeout> | undefined
function ask(text: string) {
  if (props.loading) {
    pending.value = text
    return
  }
  const r = promptReply(text)
  if (phase.value === 'chat') return send(text, r.blocks, r.steps)
  if (leaving.value) return
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const from = composer.value?.getBoundingClientRect().top
  leaving.value = true
  leaveTimer = setTimeout(() => {
    leaving.value = false
    phase.value = 'chat'
    send(text, r.blocks, r.steps)
    nextTick(() => {
      const to = dock.value?.getBoundingClientRect().top
      if (from !== undefined && to !== undefined && !still)
        dock.value?.animate([{ transform: `translateY(${from - to}px)` }, { transform: 'none' }], { duration: 720, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
    })
  }, still ? 0 : 180)
}
onBeforeUnmount(() => clearTimeout(leaveTimer))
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
  clearTimeout(leaveTimer)
  leaving.value = false
  stop()
  phase.value = 'start'
  messages.value = []
}
function focus() {
  composer.value?.querySelector('textarea')?.focus()
}
defineExpose({ ask, reset, focus })
</script>

<template>
  <section v-if="phase === 'start'" class="ascst flex min-h-full flex-col justify-center py-16">
    <div class="ascst-in flex w-full flex-col items-center px-6" :data-wide="wide || undefined">
      <h1 class="ascst-title ascst-fade m-0 text-center" :data-leaving="leaving || undefined">
        <slot name="title" />
      </h1>
      <div ref="composer" class="ascst-composer mt-[30px] w-full max-w-[672px]">
        <ChatComposer class="max-w-none!" :placeholder="placeholder" :apps-loading="loading" plus-menu="full" @send="ask" />
      </div>
      <div class="ascst-fade ascst-below w-full" :class="wide ? 'mt-7 max-w-[880px]' : 'mt-[18px] flex justify-center'" :data-leaving="leaving || undefined">
        <slot name="below" :ask="ask" />
      </div>
    </div>
  </section>

  <section v-else class="flex h-full flex-col">
    <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto px-8 pt-16 pb-6">
      <ChatThread class="mx-auto max-w-[672px]" :messages="messages" :step-ms="700" rise role="log" aria-live="polite" :aria-busy="busy" aria-label="Conversation" @thought="thought" />
    </div>
    <div ref="dock" class="shrink-0 px-8 pb-6">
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
.ascst-fade {
  transition: opacity 180ms ease, transform 180ms ease;
}
.ascst-title[data-leaving] {
  opacity: 0;
  transform: translateY(-8px);
}
.ascst-below[data-leaving] {
  opacity: 0;
  transform: translateY(8px);
}
/* Phone widths: smaller title, tighter gutters */
.ascst {
  container: ascst / inline-size;
}
/* Phone widths: the shell sets data-tight at 600px and below */
.as-root[data-tight] .ascst-in:not([data-wide]) {
  padding-inline: 12px;
}
.as-root[data-tight] .ascst-in[data-wide] {
  margin-top: -8px;
}
.as-root[data-tight] .ascst-title {
  font-size: 23px;
  line-height: 29px;
  letter-spacing: -0.575px;
}
.as-root[data-tight] .ascst-composer {
  margin-top: 22px;
}
@media (prefers-reduced-motion: reduce) {
  .ascst-fade {
    transition: none;
  }
}
</style>
