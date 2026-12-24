<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea, type ShellChat } from '../app-shell/shell'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import ChatStart from './ChatStart.vue'
import { CHAT_CHATS, CHAT_NAV, CHAT_PROJECTS, QUICK_PROMPTS, START_ARTIFACTS, START_SOURCES, greeting, type ScreenUser } from './chat'

withDefaults(defineProps<{
  workspace?: string
  user?: ScreenUser
  /** Quick prompts show placeholders; sending waits until it's off */
  loading?: boolean
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  loading: false,
})

const emit = defineEmits<{
  /** A sidebar item, project or chat */
  navigate: [label: string]
}>()

const active = ref('New chat')
const wa = useWorkArea({ newTab: { sources: START_SOURCES }, artifacts: START_ARTIFACTS, editable: true }, false)
const start = useTemplateRef<InstanceType<typeof ChatStart>>('start')

// Set on mount so the server and the browser agree on the time of day
const hello = ref('')
onMounted(() => {
  hello.value = `${greeting(new Date().getHours())}! What's next on your list?`
})

function go(label: string) {
  active.value = label
  if (label === 'New chat') start.value?.reset()
  emit('navigate', label)
}
function openChat(c: ShellChat) {
  active.value = c.title
  emit('navigate', c.title)
}
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="CHAT_NAV"
    :projects="CHAT_PROJECTS"
    :chats="CHAT_CHATS"
    :work-area="wa"
    :default-open-folders="['Q3 Campaign']"
    @navigate="go"
    @open-chat="openChat"
  >
    <ChatStart ref="start" :loading="loading">
      <template #title>
        <span :class="!hello && 'invisible'">{{ hello || 'Hello' }}</span>
      </template>
      <template #below="{ ask }">
        <div class="ash-chips flex max-w-[610px] flex-wrap justify-center gap-x-2 gap-y-[7px]" :aria-busy="loading || undefined">
          <template v-if="loading">
            <Skeleton v-for="(q, i) in QUICK_PROMPTS" :key="q.label" class="ash-chip-skel" :data-i="i" :width="[140, 128, 140, 104, 124, 116, 112][i]" :height="32" :radius="16" />
          </template>
          <button v-for="(q, i) in QUICK_PROMPTS" v-else :key="q.label" type="button" class="ash-chip" :data-i="i" :title="q.label" @click="ask(q.label)">
            <UIcon :name="q.icon" class="size-[15px] shrink-0" />
            <span class="truncate">{{ q.label }}</span>
          </button>
        </div>
      </template>
    </ChatStart>
  </AppShell>
</template>

<style>
.ash-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  max-width: 100%;
  padding: 0 12px 0 11px;
  border-radius: 16px;
  color: var(--as-text);
  font-size: 12px;
  transition: background-color 150ms, color 150ms;
}
.ash-chip:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
/* Narrower pages show fewer quick prompts */
@container ascst (max-width: 696px) {
  .ash-chips {
    display: grid;
    grid-template-columns: repeat(3, auto);
    justify-items: center;
  }
  :is(.ash-chip, .ash-chip-skel)[data-i="6"] {
    display: none;
  }
}
@container ascst (max-width: 484px) {
  .ash-chips {
    grid-template-columns: repeat(2, auto);
  }
  :is(.ash-chip, .ash-chip-skel):is([data-i="4"], [data-i="5"]) {
    display: none;
  }
}
</style>
