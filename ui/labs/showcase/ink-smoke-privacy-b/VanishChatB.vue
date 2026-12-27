<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import VanishBubbleB, { type VanishMessage } from './VanishBubbleB.vue'

const props = withDefaults(defineProps<{
  /** Who the conversation is with */
  name: string
  avatar?: string
  /** Choices for the time a message stays, in seconds; 0 is off */
  times?: number[]
  /** Any CSS colour for the smoke; defaults to that of the bubble */
  color?: string
  /** Amount of smoke, 0–2 */
  intensity?: number
  placeholder?: string
  emptyTitle?: string
  emptyText?: string
}>(), {
  avatar: undefined,
  times: () => [5, 10, 30, 0],
  color: undefined,
  intensity: 1,
  placeholder: 'Message',
  emptyTitle: 'Nothing left to read',
  emptyText: 'Messages here vanish once they are read.',
})

/** The messages still there; one that has gone up in smoke is taken out */
const messages = defineModel<VanishMessage[]>('messages', { default: () => [] })
/** Seconds a new message stays after it is read; 0 keeps it */
const after = defineModel<number>('after', { default: 10 })

const emit = defineEmits<{
  send: [message: VanishMessage]
  /** The moment to erase the message for good */
  vanish: [message: VanishMessage]
}>()

const id = useId()
const draft = ref('')
/** What is on screen: the messages, and those of which only the smoke is left */
const rows = ref<{ message: VanishMessage, gone: boolean }[]>(messages.value.map(message => ({ message, gone: false })))
const view = useTemplateRef<HTMLElement>('view')
const list = useTemplateRef<HTMLElement>('list')
const full = ref(false)
const announcement = ref('')

const options = computed(() => props.times.map(value => ({ value, label: value ? value < 60 ? `${value} s` : `${Math.round(value / 60)} min` : 'Off' })))
const status = computed(() => after.value ? 'Vanish mode is on' : 'Messages stay')
const empty = computed(() => rows.value.every(r => r.gone))

watch(messages, (now) => {
  const known = new Set(rows.value.map(r => r.message.id))
  const ids = new Set(now.map(m => m.id))
  rows.value = [
    ...rows.value.filter(r => r.gone || ids.has(r.message.id)),
    ...now.filter(m => !known.has(m.id)).map(message => ({ message, gone: false })),
  ]
  if (now.some(m => !known.has(m.id))) nextTick(() => view.value?.scrollTo({ top: view.value.scrollHeight }))
}, { deep: true })

function gone(row: { message: VanishMessage, gone: boolean }, held: boolean) {
  row.gone = true
  announcement.value = 'A message vanished'
  emit('vanish', row.message)
  messages.value = messages.value.filter(m => m.id !== row.message.id)
  if (held) nextTick(() => ([...list.value?.querySelectorAll<HTMLElement>('.ipb-timer') ?? []].at(-1) ?? list.value)?.focus({ preventScroll: true }))
}

let sent = 0
function send() {
  const text = draft.value.trim()
  if (!text) return
  const message: VanishMessage = { id: `${id}-${++sent}`, text, mine: true, ttl: after.value }
  draft.value = ''
  messages.value = [...messages.value, message]
  emit('send', message)
}

// Only scroll when it has to: a scrolling box would cut off the smoke
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(() => {
    if (view.value && list.value) full.value = list.value.offsetHeight > view.value.clientHeight
  })
  if (list.value) observer.observe(list.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <section class="ipb w-full max-w-96 rounded-3xl border border-default" :aria-labelledby="`${id}-name`">
    <header class="relative z-20 flex items-center gap-3 border-b border-default px-4 py-3">
      <UAvatar :src="avatar" :alt="name" size="md" />
      <div class="min-w-0 flex-1">
        <h3 :id="`${id}-name`" class="truncate text-sm/5 font-semibold text-highlighted">
          {{ name }}
        </h3>
        <p class="truncate text-xs/4 text-muted">
          {{ status }}
        </p>
      </div>
      <USelect v-model="after" :items="options" icon="i-lucide-timer" size="sm" color="neutral" variant="soft" class="shrink-0 tabular-nums" aria-label="Messages vanish after" />
    </header>

    <div ref="view" class="relative h-80" :class="full && 'overflow-y-auto overscroll-contain'">
      <div class="absolute inset-0 grid place-content-center px-8 text-center transition-opacity" :class="empty ? 'delay-700 duration-700' : 'opacity-0 duration-200'" :aria-hidden="!empty || undefined">
        <p class="text-sm/5 font-medium text-highlighted">
          {{ emptyTitle }}
        </p>
        <p class="text-sm/5 text-pretty text-muted">
          {{ emptyText }}
        </p>
      </div>
      <div ref="list" class="relative flex min-h-full flex-col justify-end px-4 pt-4 pb-2 outline-none" :class="full && 'overflow-clip'" role="log" tabindex="-1" :aria-label="`Conversation with ${name}`">
        <ul>
          <VanishBubbleB v-for="row in rows" :key="row.message.id" :message="row.message" :color="color" :intensity="intensity" @gone="gone(row, $event)" @clear="rows = rows.filter(r => r !== row)" />
        </ul>
      </div>
    </div>

    <form class="relative z-20 flex items-center gap-2 px-3 pb-3" @submit.prevent="send">
      <UInput v-model="draft" :placeholder="placeholder" :aria-label="placeholder" size="lg" color="neutral" variant="soft" class="flex-1" :ui="{ base: 'rounded-full px-4' }" autocomplete="off" />
      <UButton type="submit" icon="i-lucide-arrow-up" aria-label="Send" size="lg" color="neutral" class="rounded-full" :disabled="!draft.trim()" />
    </form>
    <p class="sr-only" role="status">
      {{ announcement }}
    </p>
  </section>
</template>

<style>
.ipb {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 16px 40px -20px rgb(0 0 0 / 0.16);
}
</style>
