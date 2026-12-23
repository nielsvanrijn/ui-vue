<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import ChatComposer from '../../chat/chat-composer/ChatComposer.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { cutRich, parseRich, type PaneMessage } from './pane'

// The narrow chat of the AI Chat screens that work beside a pane: "Assistant" bar, the thread
// (your bubbles, the assistant's words as they arrive, blocks from the `block` slot) and the composer.
const props = withDefaults(defineProps<{
  messages: PaneMessage[]
  placeholder?: string
  /** The mark twinkles */
  busy?: boolean
  /** Gray lines instead of the thread */
  loading?: boolean
  /** The assistant's 3 × 3 mark, row by row */
  mark?: number[]
}>(), {
  placeholder: 'Ask anything or use / for commands…',
})

const emit = defineEmits<{
  send: [text: string]
  history: []
  newChat: []
}>()

defineSlots<{
  /** Below a message that names a block */
  block?: (p: { message: PaneMessage }) => unknown
  /** After the messages, e.g. suggestions */
  after?: () => unknown
}>()

const scroller = useTemplateRef<HTMLElement>('scroller')
const content = useTemplateRef<HTMLElement>('content')
function toBottom() {
  const el = scroller.value
  if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
}
watch(() => props.messages.map(m => `${m.id}:${m.shown}:${m.block}`).join('|'), () => {
  follow = true
  nextTick(toBottom)
})

// Blocks and slot content grow without a new message, so follow the content's height too,
// unless the reader scrolled up
let follow = true
let lastTop = 0
function onScroll() {
  const el = scroller.value
  if (!el) return
  if (el.scrollTop < lastTop - 2) follow = false
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 32) follow = true
  lastTop = el.scrollTop
}
let ro: ResizeObserver | undefined
onMounted(() => {
  let first = true
  ro = new ResizeObserver(() => {
    if (!first && follow) toBottom()
    first = false
  })
  if (content.value) ro.observe(content.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <section class="aqp flex h-full min-h-0 flex-col" aria-label="Chat">
    <header class="aqp-head">
      <span class="aqp-tile"><PixelMark :cells="mark" color="rgba(77, 141, 255, 0.85)" :twinkle="busy" /></span>
      <b class="min-w-0 flex-1 truncate font-medium text-(--as-strong)">Assistant</b>
      <span class="flex gap-0.5">
        <UTooltip text="History">
          <button type="button" class="aqp-icon" aria-label="History" @click="emit('history')">
            <UIcon name="i-hugeicons-clock-01" class="size-[15px]" />
          </button>
        </UTooltip>
        <UTooltip text="New chat">
          <button type="button" class="aqp-icon" aria-label="New chat" @click="emit('newChat')">
            <UIcon name="i-hugeicons-pencil-edit-02" class="size-[15px]" />
          </button>
        </UTooltip>
      </span>
    </header>

    <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto" @scroll.passive="onScroll">
      <div ref="content">
      <div v-if="loading" class="flex flex-col gap-4 px-4 pt-[18px]" aria-busy="true" aria-label="Loading the chat">
        <Skeleton :width="220" :height="28" :radius="10" class="self-end" />
        <div class="flex flex-col gap-2.5">
          <Skeleton width="84%" :height="9" :radius="5" />
          <Skeleton width="72%" :height="9" :radius="5" />
          <Skeleton width="78%" :height="9" :radius="5" />
          <Skeleton width="46%" :height="9" :radius="5" />
        </div>
      </div>
      <div v-else class="aqp-thread" role="log" aria-live="polite" :aria-busy="busy || undefined" aria-label="Conversation">
        <template v-for="m in messages" :key="m.id">
          <p v-if="m.role === 'user'" class="aqp-user aqp-msg" dir="auto">
            <span class="sr-only">You said: </span>{{ m.text }}
          </p>
          <div v-else class="aqp-msg flex min-w-0 flex-col gap-2.5">
            <p v-if="m.text" class="aqp-text" dir="auto">
              <template v-for="(part, i) in cutRich(parseRich(m.text), m.shown)" :key="i">
                <b v-if="part.kind === 'b'" class="font-semibold text-(--as-strong)">{{ part.text }}</b>
                <code v-else-if="part.kind === 'code'" class="aqp-code">{{ part.text }}</code>
                <template v-else>{{ part.text }}</template>
              </template>
              <span v-if="m.shown !== undefined" class="aqp-caret" aria-hidden="true" />
            </p>
            <slot v-if="m.block && m.shown === undefined" name="block" :message="m" />
          </div>
        </template>
        <slot name="after" />
      </div>
      </div>
    </div>

    <div class="shrink-0 px-3 pb-3">
      <ChatComposer plus-menu="full" class="aqp-composer max-w-none!" :placeholder="placeholder" :tray="false" @send="emit('send', $event)" />
    </div>
  </section>
</template>

<style>
.aqp {
  color: var(--as-text);
  font-size: 13px;
}
.aqp-head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 10px 0 16px;
  box-shadow: inset 0 -0.5px 0 var(--as-line);
}
.aqp-tile {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.aqp-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-muted);
}
.aqp-icon:hover {
  background: var(--as-hover);
  color: var(--as-ink);
}
.aqp-icon:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -2px;
}
.aqp-thread {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px 16px 12px;
}
.aqp-user {
  align-self: flex-end;
  max-width: 296px;
  margin: 0;
  padding: 8px 12px;
  border-radius: 12px 12px 4px;
  background: var(--as-chip);
  color: var(--as-ink);
  line-height: 20px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.aqp-text {
  margin: 0;
  color: var(--as-ink);
  line-height: 20px;
  overflow-wrap: anywhere;
}
.aqp-code {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--as-chip);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
}
.aqp-msg {
  animation: aqp-rise 260ms var(--as-ease) both;
}
.aqp-caret {
  display: inline-block;
  width: 6px;
  height: 13px;
  margin-left: 2px;
  border-radius: 1px;
  background: rgb(77, 141, 255);
  vertical-align: -2px;
  animation: aqp-blink 900ms steps(2) infinite;
}
@keyframes aqp-rise {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
@keyframes aqp-blink {
  50% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .aqp-msg,
  .aqp-caret {
    animation: none;
  }
}
/* Rings for the keyboard only, never on the composer */
.aqp-composer :focus-visible {
  outline: none;
}
</style>
