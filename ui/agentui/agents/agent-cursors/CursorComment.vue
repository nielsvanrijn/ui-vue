<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CursorAgent, DocComment } from './cursors'

const props = defineProps<{
  comment: DocComment
  agent?: CursorAgent
  x: number
  y: number
  pageW: number
  pageH: number
  canReply?: boolean
  canResolve?: boolean
  faded?: boolean
}>()
const emit = defineEmits<{ resolve: [], reply: [text: string] }>()
defineSlots<{ avatar?: (props: { agent: CursorAgent }) => unknown }>()

const hover = ref(false)
const inside = ref(false)
const draft = ref('')
const open = computed(() => props.comment.open || hover.value || inside.value)
const left = computed(() => props.x > props.pageW - 280)
const up = computed(() => props.y > props.pageH - 150)

function send() {
  const text = draft.value.trim()
  if (!text) return
  emit('reply', text)
  draft.value = ''
}
function focusOut(e: FocusEvent) {
  const root = e.currentTarget as HTMLElement
  if (!root.contains(e.relatedTarget as Node | null)) inside.value = false
}
</script>

<template>
  <div
    class="acu-comment absolute top-0 left-0"
    :data-acu-comment="comment.id"
    :class="open ? 'z-30' : 'z-10'"
    :style="{ transform: `translate(${x}px, ${y}px)`, opacity: faded && !open ? 0.4 : 1 }"
    @mouseenter="hover = true"
    @mouseleave="hover = false"
    @focusin="inside = true"
    @focusout="focusOut"
  >
    <button
      type="button"
      class="acu-pin acu-flag grid size-7 place-items-center rounded-full rounded-bl-[4px] outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :data-open="open || undefined"
      :aria-label="`Comment from ${agent?.name ?? 'an agent'}: ${comment.text}`"
      :aria-expanded="open"
    >
      <slot v-if="agent" name="avatar" :agent="agent">
        <UIcon v-if="agent.avatar" :name="agent.avatar" class="size-3.5" />
        <span v-else class="text-[11px] font-semibold">{{ agent.name[0] }}</span>
      </slot>
    </button>
    <Transition name="acu-window">
      <div
        v-if="open"
        role="dialog"
        :aria-label="`Comment from ${agent?.name ?? 'an agent'}`"
        class="acu-window acu-flag absolute grid w-64 gap-2 rounded-xl p-3 text-[13px] shadow-lg"
        :class="[left ? 'right-0' : 'left-0', up ? 'bottom-0' : 'top-0']"
        :style="{ transformOrigin: `${up ? 'bottom' : 'top'} ${left ? 'right' : 'left'}` }"
      >
        <div class="flex items-center gap-2">
          <span class="grid size-4 place-items-center">
            <slot v-if="agent" name="avatar" :agent="agent">
              <UIcon v-if="agent.avatar" :name="agent.avatar" class="size-3.5" />
            </slot>
          </span>
          <span class="font-medium">{{ agent?.name }}</span>
          <span class="acu-muted ml-auto text-xs">now</span>
        </div>
        <p class="min-h-5 leading-5 break-words">
          {{ comment.text }}<span v-if="comment.open" class="acu-type-caret" aria-hidden="true" />
        </p>
        <div v-if="canReply || canResolve" class="flex items-center gap-2">
          <input
            v-if="canReply"
            v-model="draft"
            type="text"
            placeholder="Reply"
            aria-label="Reply"
            class="acu-reply h-8 min-w-0 flex-1 rounded-lg px-2.5 text-[13px] outline-none"
            @keydown.enter.prevent="send"
          >
          <button
            v-if="canResolve"
            type="button"
            class="acu-resolve ml-auto grid size-8 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Resolve"
            @click="emit('resolve')"
          >
            <UIcon name="i-lucide-check" class="size-4" />
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
