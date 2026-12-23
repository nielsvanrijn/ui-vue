<script setup lang="ts">
import ThinkingState from '../../chat/thinking-state/ThinkingState.vue'
import { visibleBlocks, type ChatBlock, type ChatMessage } from './chat'

// The conversation of the AI Chat screens: your messages as bubbles on the right, answers as plain
// text that thinks first and then types in. Named blocks ({ slot: 'agents' }) render the `block-<name>` slot.
const props = withDefaults(defineProps<{
  messages: ChatMessage[]
  /** Pause between two thinking steps, in ms */
  stepMs?: number
  /** New messages rise in: `true` 12px over 480ms with the answer 160ms later, `'quick'` 8px over 420ms */
  rise?: boolean | 'quick'
  /** Off: the messages already there when the thread mounts don't rise, only later ones */
  riseInitial?: boolean
  /** Id of an answer still coming in: a caret blinks after its text and `assistant-head` gets `streaming` */
  streaming?: string
}>(), { stepMs: 650, rise: false, riseInitial: true, streaming: undefined })

const emit = defineEmits<{
  /** An answer finished thinking and starts to type */
  thought: [id: string]
}>()

defineSlots<{
  /** Above an answer, e.g. who is speaking */
  'assistant-head'?: (p: { message: ChatMessage, streaming: boolean }) => unknown
  [name: `block-${string}`]: (p: { message: ChatMessage }) => unknown
}>()

function part(text: string, shown?: number) {
  if (shown === undefined) return { done: text, fresh: [] as string[] }
  const w = text.split(/\s+/).filter(Boolean)
  const head = Math.max(0, shown - 3)
  return { done: w.slice(0, head).join(' '), fresh: w.slice(head, shown) }
}
function listPart(items: string[], shown?: number) {
  if (shown === undefined) return items
  const out: string[] = []
  let left = shown
  for (const li of items) {
    if (left <= 0) break
    const w = li.split(/\s+/).filter(Boolean)
    out.push(w.slice(0, left).join(' '))
    left -= w.length
  }
  return out
}
const still = new Set(props.riseInitial ? [] : props.messages.map(m => m.id))
const text = (b: ChatBlock) => ('p' in b ? b.p : 'h' in b ? b.h : '')
function caretAt(m: ChatMessage) {
  if (m.id !== props.streaming) return -1
  const blocks = visibleBlocks(m)
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i]!.block
    if ('p' in b || 'h' in b) return i
  }
  return -1
}
</script>

<template>
  <div class="asct flex flex-col gap-[22px]" :data-rise="rise || undefined">
    <template v-for="m in messages" :key="m.id">
      <p v-if="m.role === 'user'" class="asct-user m-0 max-w-[85%] self-end" :data-still="still.has(m.id) || undefined" dir="auto">
        <span class="sr-only">You said: </span>{{ m.text }}
      </p>
      <div v-else class="asct-answer flex min-w-0 flex-col items-start gap-3.5" :data-still="still.has(m.id) || undefined">
        <slot name="assistant-head" :message="m" :streaming="m.id === streaming" />
        <div v-if="m.thinking?.length" class="-my-1 -ml-2 self-stretch">
          <ThinkingState :steps="m.thinking" done-label="Ready" :step-ms="stepMs" collapse-on-done :collapse-delay="0" @done="emit('thought', m.id)" />
        </div>
        <span v-else-if="m.worked" class="asct-worked -my-1 flex items-center gap-2.5">
          <span class="asct-mark" aria-hidden="true"><i v-for="i in 9" :key="i" /></span>
          {{ m.worked }}
        </span>
        <template v-for="({ block: b, shown }, i) in visibleBlocks(m)" :key="i">
          <p v-if="'p' in b || 'h' in b" class="m-0" :class="'h' in b && 'font-semibold'" dir="auto">
            <template v-if="shown === undefined">{{ text(b) }}</template>
            <template v-else>
              {{ part(text(b), shown).done }}
              <span v-for="(w, j) in part(text(b), shown).fresh" :key="`${shown}-${j}`" class="asct-fresh">{{ `${w} ` }}</span>
            </template>
            <span v-if="i === caretAt(m)" class="asct-caret" aria-hidden="true" />
          </p>
          <ul v-else-if="'ul' in b" class="asct-list m-0 -mt-1.5 flex list-disc flex-col gap-0.5 pl-5">
            <li v-for="(li, j) in listPart(b.ul, shown)" :key="j">
              {{ li }}
            </li>
          </ul>
          <slot v-else-if="'slot' in b" :name="`block-${b.slot}`" :message="m" />
        </template>
      </div>
    </template>
  </div>
</template>

<style>
.asct[data-rise] > .asct-user {
  animation: asct-rise 480ms var(--as-ease) backwards;
}
.asct[data-rise] > .asct-answer {
  animation: asct-rise 480ms var(--as-ease) 160ms backwards;
}
.asct[data-rise="quick"] > .asct-user,
.asct[data-rise="quick"] > .asct-answer {
  --asct-rise: 8px;
  animation: asct-rise 420ms cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
@keyframes asct-rise {
  from {
    opacity: 0;
    transform: translateY(var(--asct-rise, 12px));
  }
}
.asct[data-rise] > [data-still] {
  animation: none;
}
.asct-caret {
  display: inline-block;
  width: 2px;
  height: 1.05em;
  margin-left: 3px;
  border-radius: 1px;
  vertical-align: -0.16em;
  background: currentColor;
  animation: asct-caret 1.1s ease-in-out infinite;
}
@keyframes asct-caret {
  0%, 100% { opacity: 0.6; }
  50% { opacity: 0.12; }
}
.asct {
  color: var(--as-ink);
  font-size: 14px;
  line-height: 22.4px;
}
.asct-user {
  padding: 8px 14px;
  border-radius: 12px;
  background: var(--as-chip);
  color: var(--as-ink);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.asct-worked {
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
  line-height: 19.2px;
  padding: 7px 0;
}
.asct-mark {
  display: grid;
  grid-template-columns: repeat(3, 3px);
  gap: 1.5px;
  width: 15px;
  justify-content: center;
}
.asct-mark i {
  width: 3px;
  height: 3px;
  border-radius: 0.75px;
  background: rgba(0, 96, 226, 0.765);
}
.asct .ths-chev {
  opacity: 0;
  transition: opacity 150ms;
}
.asct .ths-head:hover .ths-chev,
.asct .ths-head:focus-visible .ths-chev {
  opacity: 1;
}
.asct-fresh {
  animation: asct-in 420ms ease-out backwards;
}
@keyframes asct-in {
  from {
    opacity: 0.25;
  }
}
@media (prefers-reduced-motion: reduce) {
  .asct-fresh,
  .asct-caret,
  .asct[data-rise] > * {
    animation: none;
  }
}
</style>
