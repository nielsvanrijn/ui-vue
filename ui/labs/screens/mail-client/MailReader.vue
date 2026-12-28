<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import MailPoster from './MailPoster.vue'
import { LABELS, firstName, initials, type Mail, type MailEvent } from './data'

const props = defineProps<{
  mail: Mail
  /** Place in the list, from 1 */
  at: number
  total: number
  canArchive?: boolean
  /** In the archive or the trash */
  canReturn?: boolean
  forever?: boolean
}>()

const emit = defineEmits<{
  'archive': []
  'remove': []
  'return': []
  'star': []
  'unread': []
  'step': [by: 1 | -1]
  'reply': [text: string]
  'edit': []
  'rsvp': [reply: MailEvent['reply']]
}>()

const TAKES = ['A', 'B', 'C'] as const
const RSVP = [{ value: 'yes', label: 'Going' }, { value: 'maybe', label: 'Maybe' }, { value: 'no', label: 'Can’t make it' }] as const

const own = computed(() => props.mail.folder === 'sent' || props.mail.folder === 'drafts')
const label = computed(() => LABELS.find(l => l.id === props.mail.label))
const person = computed(() => own.value ? props.mail.to || 'Nobody yet' : props.mail.from)

const writing = ref(false)
const text = ref('')
const unfolded = ref(new Set<number>())
const saved = ref(new Set<string>())
const pick = ref<string>()
const box = useTemplateRef<HTMLTextAreaElement>('box')
const starter = useTemplateRef<HTMLButtonElement>('starter')
const scroller = useTemplateRef<HTMLElement>('scroller')

watch(() => props.mail.id, () => {
  writing.value = false
  text.value = ''
  unfolded.value = new Set()
  pick.value = undefined
  scroller.value?.scrollTo({ top: 0 })
})

async function reply(start?: string) {
  writing.value = true
  if (start !== undefined) text.value = start
  await nextTick()
  box.value?.focus({ preventScroll: true })
  scroller.value?.scrollTo({ top: scroller.value.scrollHeight })
}

// The box takes the focus with it when it closes
watch(writing, now => !now && starter.value?.focus({ preventScroll: true }), { flush: 'post' })

function choose(take: string) {
  pick.value = take
  reply(`Hi ${firstName(props.mail.from)},\n\nLet’s go with ${take}. `)
}

async function send() {
  const words = text.value.trim()
  if (!words) return box.value?.focus()
  emit('reply', words)
  writing.value = false
  text.value = ''
  await nextTick()
  scroller.value?.scrollTo({ top: scroller.value.scrollHeight })
}

function toggle(set: Set<unknown>, value: unknown) {
  if (!set.delete(value)) set.add(value)
}

defineExpose({ reply })
</script>

<template>
  <article class="marram-read flex h-full flex-col" :aria-label="mail.subject">
    <div class="flex h-14 shrink-0 items-center gap-0.5 border-b border-default px-4" role="group" aria-label="Message actions">
      <button v-if="canArchive" type="button" class="marram-tool" title="Archive (E)" @click="emit('archive')">
        <UIcon name="i-lucide-archive" class="size-4.5" />
        Archive
      </button>
      <button v-if="canReturn" type="button" class="marram-tool" @click="emit('return')">
        <UIcon name="i-lucide-inbox" class="size-4.5" />
        Move to inbox
      </button>
      <button type="button" class="marram-tool marram-hot" title="Delete (Del)" @click="emit('remove')">
        <UIcon name="i-lucide-trash-2" class="size-4.5" />
        {{ forever ? 'Delete forever' : 'Delete' }}
      </button>
      <span class="mx-2 h-5 w-px bg-accented" />
      <button type="button" class="marram-icon size-9" :aria-pressed="!!mail.starred" aria-label="Star" title="Star (S)" @click="emit('star')">
        <UIcon name="i-lucide-star" class="size-4.5" :class="mail.starred && 'marram-star'" />
      </button>
      <button v-if="!own" type="button" class="marram-icon size-9" :aria-pressed="!!mail.unread" aria-label="Unread" :title="mail.unread ? 'Mark as read (U)' : 'Mark as unread (U)'" @click="emit('unread')">
        <UIcon :name="mail.unread ? 'i-lucide-mail-open' : 'i-lucide-mail'" class="size-4.5" />
      </button>
      <span class="ml-auto pr-2 text-xs text-dimmed tabular-nums">{{ at }} of {{ total }}</span>
      <button type="button" class="marram-icon size-9" aria-label="Previous message" title="Previous (K)" :disabled="at <= 1" @click="emit('step', -1)">
        <UIcon name="i-lucide-chevron-up" class="size-4.5" />
      </button>
      <button type="button" class="marram-icon size-9" aria-label="Next message" title="Next (J)" :disabled="at >= total" @click="emit('step', 1)">
        <UIcon name="i-lucide-chevron-down" class="size-4.5" />
      </button>
    </div>

    <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto">
      <div :key="mail.id" class="marram-read-in mx-auto w-full max-w-[680px] px-6 pt-9 pb-10">
        <div class="flex items-start gap-3">
          <h1 class="text-[24px]/8 font-semibold tracking-[-0.02em] text-balance text-highlighted">
            {{ mail.subject || 'No subject' }}
          </h1>
          <span v-if="label" class="mt-1.5 ml-auto flex h-6 shrink-0 items-center gap-1.5 rounded-md bg-elevated px-2 text-xs text-toned">
            <span class="size-2 rounded-[2.5px]" :style="{ background: label.hue }" />{{ label.label }}
          </span>
        </div>

        <div v-if="mail.earlier" class="mt-6 space-y-1.5">
          <div v-for="(note, i) in mail.earlier" :key="i" class="rounded-xl border border-default">
            <button type="button" class="marram-read-fold flex h-11 w-full items-center gap-3 rounded-xl px-4 text-left text-[13px]" :aria-expanded="unfolded.has(i)" @click="toggle(unfolded, i)">
              <span class="shrink-0 font-medium text-default">{{ note.from }}</span>
              <span class="min-w-0 flex-1 truncate text-dimmed">{{ unfolded.has(i) ? '' : note.body[0] }}</span>
              <span class="shrink-0 text-xs text-dimmed">{{ note.time }}</span>
            </button>
            <div v-if="unfolded.has(i)" class="space-y-3 px-4 pt-1 pb-4 text-sm/6 text-toned">
              <p v-for="(p, n) in note.body" :key="n">
                {{ p }}
              </p>
            </div>
          </div>
        </div>

        <header class="mt-7 flex items-center gap-3">
          <span class="marram-row-face size-10 shrink-0 rounded-full text-center text-sm/10 font-semibold" :style="{ '--mcr-hue': mail.hue }" aria-hidden="true">{{ initials(person) }}</span>
          <div class="min-w-0">
            <p class="truncate text-sm/5 font-semibold text-highlighted">
              {{ own ? `To ${person}` : mail.from }}
            </p>
            <p class="truncate text-[13px]/5 text-muted">
              {{ mail.folder === 'drafts' ? 'Draft, not sent yet' : mail.email }}
            </p>
          </div>
          <span class="ml-auto shrink-0 text-[13px] text-dimmed">{{ mail.day === 'Earlier' ? mail.time : `${mail.day}, ${mail.time}` }}</span>
        </header>

        <div class="mt-6 space-y-4 text-[15px]/6.5 text-default">
          <p v-for="(p, i) in mail.body" :key="i" class="text-pretty">
            {{ p }}
          </p>
        </div>

        <div v-if="mail.posters" class="mt-7 grid grid-cols-3 gap-4" role="group" aria-label="Poster proofs">
          <button v-for="t in TAKES" :key="t" type="button" class="marram-read-poster group text-left" :aria-pressed="pick === t" :aria-label="`Choose poster ${t}`" @click="choose(t)">
            <span class="marram-read-sheet block overflow-hidden rounded-md"><MailPoster :take="t" /></span>
            <span class="mt-2.5 flex items-center justify-between text-[13px]">
              <span class="font-medium text-highlighted">{{ t }}</span>
              <span class="text-muted">{{ pick === t ? 'Chosen' : 'Choose' }}</span>
            </span>
          </button>
        </div>

        <div v-if="mail.event" class="mt-7 flex items-center gap-4 rounded-2xl border border-default p-4">
          <div class="marram-read-date w-16 shrink-0 overflow-hidden rounded-xl text-center">
            <div class="py-1 text-xs font-semibold">
              {{ mail.event.month }}
            </div>
            <div class="py-2 text-2xl/7 font-semibold text-highlighted tabular-nums">
              {{ mail.event.date }}
            </div>
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm/5 font-semibold text-highlighted">
              {{ mail.event.title }}
            </p>
            <p class="mt-0.5 text-[13px]/5 text-muted">
              {{ mail.event.when }}
            </p>
            <p class="text-[13px]/5 text-muted">
              {{ mail.event.where }}
            </p>
          </div>
          <div class="flex gap-1.5" role="group" aria-label="Your answer">
            <button v-for="r in RSVP" :key="r.value" type="button" class="marram-soft" :aria-pressed="mail.event.reply === r.value" @click="emit('rsvp', mail.event.reply === r.value ? undefined : r.value)">
              {{ r.label }}
            </button>
          </div>
        </div>

        <ul v-if="mail.files" class="mt-7 grid grid-cols-2 gap-3">
          <li v-for="f in mail.files" :key="f.name" class="flex items-center gap-3 rounded-xl border border-default py-2.5 pr-2.5 pl-3">
            <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-elevated text-toned"><UIcon :name="f.icon" class="size-4.5" /></span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[13px]/5 font-medium text-highlighted">{{ f.name }}</span>
              <span class="block text-xs/4 text-muted">{{ saved.has(f.name) ? 'Saved to Files' : f.size }}</span>
            </span>
            <button type="button" class="marram-icon size-8" :aria-pressed="saved.has(f.name)" :aria-label="`Save ${f.name}`" title="Save to Files" @click="toggle(saved, f.name)">
              <UIcon :name="saved.has(f.name) ? 'i-lucide-check' : 'i-lucide-download'" class="size-4" :class="saved.has(f.name) && 'marram-accent'" />
            </button>
          </li>
        </ul>

        <div v-for="(note, i) in mail.replies" :key="`r${i}`" class="mt-7 border-t border-default pt-6">
          <p class="flex justify-between text-[13px]">
            <span class="font-semibold text-highlighted">You</span><span class="text-dimmed">{{ note.time }}</span>
          </p>
          <p v-for="(p, n) in note.body" :key="n" class="mt-3 text-[15px]/6.5 whitespace-pre-line text-default">
            {{ p }}
          </p>
        </div>

        <div v-if="mail.folder === 'drafts'" class="mt-8">
          <button type="button" class="marram-solid" @click="emit('edit')">
            <UIcon name="i-lucide-pen-line" class="size-4" />
            Continue writing
          </button>
        </div>
        <div v-else-if="writing" class="marram-read-box mt-8 rounded-2xl border border-accented" @keydown.esc.prevent.stop="writing = false">
          <textarea
            ref="box"
            v-model="text"
            rows="4"
            class="block w-full resize-none bg-transparent px-4 pt-3.5 text-sm/6 text-default outline-none"
            :aria-label="`Reply to ${person}`"
            :placeholder="`Reply to ${firstName(person)}`"
            @keydown.enter.meta.prevent="send"
            @keydown.enter.ctrl.prevent="send"
          />
          <div class="flex items-center gap-2 p-3">
            <button type="button" class="marram-solid" :disabled="!text.trim()" @click="send">
              <UIcon name="i-lucide-send" class="size-4" />
              Send
            </button>
            <button type="button" class="marram-soft" @click="writing = false">
              Cancel
            </button>
          </div>
        </div>
        <button v-else ref="starter" type="button" class="marram-soft mt-8 h-9!" title="Reply (R)" @click="reply()">
          <UIcon name="i-lucide-reply" class="size-4" />
          Reply to {{ firstName(person) }}
        </button>
      </div>
    </div>
  </article>
</template>

<style>
.marram-read {
  --icon-stroke: 1.75;
}

.marram-read-in {
  animation: marram-read-in 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
}

@keyframes marram-read-in {
  from { opacity: 0; translate: 0 5px; }
}

.marram-read-fold:hover {
  background: var(--mc-hover);
}

.marram-read-sheet {
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08), 0 10px 22px -12px rgb(0 0 0 / 0.45);
  transition: translate 0.25s cubic-bezier(0.2, 0.7, 0.2, 1), box-shadow 0.25s;
}

.marram-read-poster:hover .marram-read-sheet {
  translate: 0 -3px;
}

.marram-read-poster[aria-pressed="true"] .marram-read-sheet {
  box-shadow: 0 0 0 3px var(--mc-panel), 0 0 0 5px var(--mc-accent);
}

.marram-read-poster:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 6px;
  border-radius: 6px;
}

.marram-read-fold:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: -1px;
}

.marram-read-date {
  background: var(--ui-bg-elevated);
}

.marram-read-date > :first-child {
  color: var(--mc-on-accent);
  background: var(--mc-accent);
}

.marram-read-box:focus-within {
  border-color: var(--mc-accent);
}

@media (prefers-reduced-motion: reduce) {
  .marram-read-in {
    animation: none;
  }

  .marram-read-sheet {
    transition: none;
  }
}
</style>
