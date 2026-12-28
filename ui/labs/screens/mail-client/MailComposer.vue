<script lang="ts">
export interface Draft { to: string, subject: string, body: string }
</script>

<script setup lang="ts">
import { nextTick, onMounted, reactive, ref, useId, useTemplateRef } from 'vue'

const props = defineProps<{ draft?: Draft }>()
const emit = defineEmits<{
  send: [draft: Draft]
  /** Closed with text in it; the screen keeps it as a draft */
  close: [draft: Draft]
  discard: []
}>()

const id = useId()
const form = reactive<Draft>({ to: '', subject: '', body: '', ...props.draft })
const missing = ref(false)
const to = useTemplateRef<HTMLInputElement>('to')
const body = useTemplateRef<HTMLTextAreaElement>('body')

onMounted(() => nextTick(() => (form.to ? body : to).value?.focus({ preventScroll: true })))

function send() {
  if (!form.to.trim()) {
    missing.value = true
    to.value?.focus()
    return
  }
  emit('send', { ...form })
}
</script>

<template>
  <section
    role="dialog"
    aria-label="New message"
    class="marram-pen absolute right-5 bottom-5 z-30 flex h-[440px] w-[500px] flex-col rounded-2xl border border-default"
    @keydown.esc.prevent.stop="emit('close', { ...form })"
    @keydown.enter.meta.prevent="send"
    @keydown.enter.ctrl.prevent="send"
  >
    <header class="flex h-12 shrink-0 items-center pr-2.5 pl-5">
      <h2 class="text-sm font-semibold text-highlighted">
        {{ draft ? 'Edit draft' : 'New message' }}
      </h2>
      <button type="button" class="marram-icon ml-auto size-8" aria-label="Save and close" title="Save and close (Esc)" @click="emit('close', { ...form })">
        <UIcon name="i-lucide-x" class="size-4" />
      </button>
    </header>
    <div class="flex items-center border-y border-default px-5">
      <label :for="`${id}-to`" class="w-15 shrink-0 text-[13px] text-dimmed">To</label>
      <input
        :id="`${id}-to`"
        ref="to"
        v-model="form.to"
        class="h-10 min-w-0 flex-1 bg-transparent text-[13.5px] text-default outline-none"
        autocomplete="off"
        :aria-invalid="missing || undefined"
        :aria-describedby="missing ? `${id}-miss` : undefined"
        @input="missing = false"
      >
      <span v-if="missing" :id="`${id}-miss`" class="text-xs text-error" role="alert">Add a recipient</span>
    </div>
    <div class="flex items-center border-b border-default px-5">
      <label :for="`${id}-subject`" class="w-15 shrink-0 text-[13px] text-dimmed">Subject</label>
      <input :id="`${id}-subject`" v-model="form.subject" class="h-10 min-w-0 flex-1 bg-transparent text-[13.5px] text-default outline-none" autocomplete="off">
    </div>
    <textarea ref="body" v-model="form.body" aria-label="Message" class="min-h-0 flex-1 resize-none bg-transparent px-5 py-4 text-sm/6 text-default outline-none" />
    <footer class="flex items-center gap-2 px-4 pb-4">
      <button type="button" class="marram-solid" @click="send">
        <UIcon name="i-lucide-send" class="size-4" />
        Send
      </button>
      <button type="button" class="marram-icon marram-hot ml-auto size-9" aria-label="Discard" title="Discard" @click="emit('discard')">
        <UIcon name="i-lucide-trash-2" class="size-4.5" />
      </button>
    </footer>
  </section>
</template>

<style>
.marram-pen {
  background: var(--mc-raised);
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.06), 0 24px 60px -16px rgb(0 0 0 / 0.35);
  --icon-stroke: 1.75;
}
</style>
