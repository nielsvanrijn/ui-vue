<script lang="ts">
export interface WritingMessage { id: number, role: 'user' | 'assistant', text: string }

const SAMPLES: [RegExp, string][] = [
  [/polish|email/i, 'I fixed two typos, split the long second paragraph and moved your main ask to the first line, so it\'s the first thing they read.'],
  [/short/i, 'Here\'s a tighter version: “Thanks for the quick turnaround – the new draft reads much better. Let\'s ship it Friday.”'],
  [/tone/i, 'I softened the opening and swapped the direct ask for a question, so it sounds friendly but still clear about the deadline.'],
  [/reply|draft/i, 'Hi Sam, thanks for the update! Thursday works for me – I\'ll bring the revised numbers so we can decide on the spot.'],
  [/remind|friendly|nudge/i, 'Hi team, just a friendly nudge: the report is due this Friday. If anything is holding you up, let me know today and we\'ll sort it out together. Thanks!'],
]

function sampleReply(message: string) {
  return SAMPLES.find(([re]) => re.test(message))?.[1]
    ?? 'Got it. Here\'s a first draft – tell me if it should sound more formal, shorter or more playful, and I\'ll adjust it.'
}

// Minimal Web Speech API typing – not in lib.dom everywhere
interface SpeechResultList { length: number, [i: number]: { isFinal: boolean, 0: { transcript: string } } }
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { resultIndex: number, results: SpeechResultList }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface WritingAssistantProps {
  /** Assistant name on top */
  name?: string
  /** Line under the name */
  tagline?: string
  /** Line on the welcome screen */
  greeting?: string
  /** Chips that send themselves as a message */
  suggestions?: string[]
  placeholder?: string
  /** Placeholder while dictating */
  listeningLabel?: string
  /** Your answer for a message; a sample writer is used by default */
  respond?: (message: string) => string | Promise<string>
  /** "auto" uses the browser's speech recognition when available, "simulate" always plays a sample take */
  speech?: 'auto' | 'simulate'
  /** Sentence used for simulated dictation */
  dictation?: string
}

const props = withDefaults(defineProps<WritingAssistantProps>(), {
  name: 'Quill',
  tagline: 'Your writing companion.',
  greeting: 'What should we write?',
  suggestions: () => ['Polish my email', 'Make it shorter', 'Fix the tone', 'Draft a reply'],
  placeholder: 'Ask anything…',
  listeningLabel: 'Listening…',
  speech: 'auto',
  dictation: 'Write a friendly reminder that the report is due on Friday',
})

const uid = useId()
const messages = ref<WritingMessage[]>([])
const draft = ref('')
const writing = ref(false)
const streaming = ref(false)
const listening = ref(false)
const announce = ref('')
const chatting = computed(() => messages.value.length > 0)

const field = ref<HTMLTextAreaElement>()
const list = ref<HTMLElement>()
const reduced = ref(false)
let seq = 0
let run = 0
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}
const wait = (ms: number) => new Promise<void>(r => later(r, ms))

function scrollDown() {
  nextTick(() => list.value?.scrollTo({ top: list.value.scrollHeight }))
}

async function send(text = draft.value) {
  const message = text.trim()
  if (!message || writing.value || streaming.value) return
  stopListening(false)
  draft.value = ''
  messages.value.push({ id: ++seq, role: 'user', text: message })
  scrollDown()
  const mine = ++run
  writing.value = true
  let reply: string
  try {
    const [r] = await Promise.all([Promise.resolve(props.respond ? props.respond(message) : sampleReply(message)), wait(700)])
    reply = String(r)
  }
  catch {
    reply = 'Something went wrong – try again.'
  }
  if (mine !== run) return
  writing.value = false
  const msg: WritingMessage = { id: ++seq, role: 'assistant', text: '' }
  messages.value.push(msg)
  const live = messages.value[messages.value.length - 1]!
  if (reduced.value) {
    live.text = reply
  }
  else {
    streaming.value = true
    const words = reply.split(/(\s+)/)
    for (const w of words) {
      if (mine !== run) return
      live.text += w
      if (w.trim()) {
        scrollDown()
        await wait(38)
      }
    }
    streaming.value = false
  }
  announce.value = reply
  scrollDown()
}

function reset() {
  run++
  stopListening(false)
  for (const t of timers) clearTimeout(t)
  timers.clear()
  messages.value = []
  draft.value = ''
  writing.value = false
  streaming.value = false
  announce.value = ''
  field.value?.focus()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send()
  }
}

// The field grows up to four lines (20px each), then scrolls
function fit() {
  const el = field.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 88)}px`
}
watch(draft, () => nextTick(fit))

// Dictation
let rec: Recognition | undefined
let simRun = 0
function startListening() {
  if (writing.value || streaming.value) return
  listening.value = true
  const Ctor = props.speech === 'auto'
    ? (window as unknown as { SpeechRecognition?: new () => Recognition, webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition
    : undefined
  if (Ctor) {
    try {
      const base = draft.value ? `${draft.value.trimEnd()} ` : ''
      let final = ''
      rec = new Ctor()
      rec.lang = document.documentElement.lang || navigator.language
      rec.interimResults = true
      rec.continuous = false
      rec.onresult = (e) => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]!
          if (r.isFinal) final += r[0].transcript
          else interim += r[0].transcript
        }
        draft.value = base + final + interim
      }
      rec.onerror = () => {
        rec = undefined
        simulate()
      }
      rec.onend = () => {
        if (!rec) return
        rec = undefined
        if (listening.value) finishListening()
      }
      rec.start()
      return
    }
    catch {
      rec = undefined
    }
  }
  simulate()
}

async function simulate() {
  const mine = ++simRun
  draft.value = ''
  const words = props.dictation.split(' ')
  await wait(260)
  for (let i = 0; i < words.length; i++) {
    if (mine !== simRun || !listening.value) return
    draft.value = words.slice(0, i + 1).join(' ')
    if (i < words.length - 1) await wait(170)
  }
  await wait(670)
  if (mine === simRun && listening.value) finishListening()
}

function finishListening() {
  listening.value = false
  if (draft.value.trim()) later(() => send(), 450)
}

function stopListening(finish = true) {
  if (!listening.value) return
  simRun++
  const r = rec
  rec = undefined
  r?.abort()
  if (finish) finishListening()
  else listening.value = false
}

function toggleMic() {
  if (listening.value) stopListening(true)
  else startListening()
}

let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)
onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
})
onBeforeUnmount(() => {
  run++
  simRun++
  rec?.abort()
  for (const t of timers) clearTimeout(t)
  mq?.removeEventListener('change', onMq)
})

defineExpose({ send, reset })
</script>

<template>
  <section class="wac relative flex h-[401px] w-full max-w-[380px] flex-col overflow-hidden" :aria-labelledby="`${uid}-name`">
    <header class="flex shrink-0 items-center justify-between gap-3 py-3 pr-3 pl-4">
      <div class="min-w-0">
        <h3 :id="`${uid}-name`" class="m-0 flex items-center gap-1.5 text-[13px]/5 font-medium text-(--wac-title)">
          <svg viewBox="0 0 16 16" class="size-4 shrink-0" aria-hidden="true">
            <defs>
              <linearGradient :id="`${uid}-g`" x1="2" y1="2" x2="14" y2="14" gradientUnits="userSpaceOnUse">
                <stop stop-color="var(--wac-pink)" />
                <stop offset="0.5" stop-color="var(--wac-violet)" />
                <stop offset="1" stop-color="var(--wac-blue)" />
              </linearGradient>
            </defs>
            <path :fill="`url(#${uid}-g)`" d="M8 1.5q.6 3.9 4.5 4.5-3.9.6-4.5 4.5-.6-3.9-4.5-4.5 3.9-.6 4.5-4.5Z" />
            <path :fill="`url(#${uid}-g)`" d="M12.25 10q.27 1.73 2 2-1.73.27-2 2-.27-1.73-2-2 1.73-.27 2-2Z" />
          </svg>
          <span class="truncate">{{ name }}</span>
        </h3>
        <p class="m-0 truncate text-xs/4 text-(--wac-muted)">
          {{ tagline }}
        </p>
      </div>
      <button
        type="button"
        class="wac-new grid size-[22.4px] shrink-0 place-items-center rounded-md text-(--wac-icon)"
        :data-on="chatting || undefined"
        :tabindex="chatting ? 0 : -1"
        :aria-hidden="!chatting || undefined"
        aria-label="New chat"
        @click="reset"
      >
        <svg viewBox="0 0 24 24" class="size-[12.8px]" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </header>

    <div class="relative flex min-h-0 flex-1 flex-col">
      <div class="wac-glow pointer-events-none absolute inset-0 overflow-hidden" :data-quiet="chatting || undefined" aria-hidden="true">
        <span class="wac-blob wac-blob-a" />
        <span class="wac-blob wac-blob-b" />
        <span class="wac-blob wac-blob-c" />
      </div>

      <div class="relative flex min-h-0 flex-1 flex-col justify-end">
        <div v-if="!chatting" class="wac-in p-4">
          <p class="m-0 text-[15px]/6 font-medium text-(--wac-title)">
            {{ greeting }}
          </p>
          <div v-if="suggestions.length" class="mt-3 flex flex-wrap gap-1.5">
            <button v-for="s in suggestions" :key="s" type="button" class="wac-chip" @click="send(s)">
              {{ s }}
            </button>
          </div>
        </div>
        <div v-else ref="list" class="wac-list flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-3.5" aria-live="polite" aria-relevant="additions">
          <div class="mt-auto" />
          <p
            v-for="m in messages"
            :key="m.id"
            class="wac-in m-0 text-[13px]/5 break-words whitespace-pre-wrap text-(--wac-ink)"
            :class="m.role === 'user' ? 'ml-auto max-w-[85%] rounded-[10px] bg-(--wac-bubble) px-2.5 py-1.5' : 'pr-5'"
          >
            {{ m.text }}
          </p>
          <p v-if="writing" class="wac-in m-0 text-[13px]/5" role="status" aria-label="Writing">
            <span class="wac-shimmer">Writing…</span>
          </p>
        </div>
      </div>

      <form class="relative flex shrink-0 items-end gap-1 pt-1.5 pr-2.5 pb-2.5 pl-4" @submit.prevent="send()">
        <div class="mr-1 min-w-0 flex-1">
          <textarea
            ref="field"
            v-model="draft"
            rows="1"
            class="wac-field block max-h-[88px] min-h-7 w-full resize-none bg-transparent py-1 text-[13px]/5 outline-none"
            :class="listening ? 'text-(--wac-muted)' : 'text-(--wac-title)'"
            :placeholder="listening ? listeningLabel : placeholder"
            aria-label="Message"
            @keydown="onKey"
          />
        </div>
        <button
          type="button"
          class="wac-mic relative grid size-7 shrink-0 place-items-center rounded-md"
          :data-on="listening || undefined"
          :aria-pressed="listening"
          :aria-label="listening ? 'Stop dictation' : 'Dictate'"
          @click="toggleMic"
        >
          <span class="wac-ring absolute inset-0 rounded-md" aria-hidden="true" />
          <span v-if="listening" class="flex h-3 w-2.5 items-center justify-between" aria-hidden="true">
            <i v-for="n in 3" :key="n" class="wac-bar" :style="{ animationDelay: `${(1 - n) * 0.35}s` }" />
          </span>
          <svg v-else viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3.5a3 3 0 0 0-3 3V11a3 3 0 0 0 6 0V6.5a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v3.5" />
          </svg>
        </button>
        <button
          v-if="draft.trim() && !listening"
          type="submit"
          class="wac-send grid size-7 shrink-0 place-items-center rounded-md"
          aria-label="Send"
          :aria-disabled="writing || streaming || undefined"
        >
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>
        </button>
      </form>
    </div>
    <span class="sr-only" role="status">{{ announce }}</span>
  </section>
</template>

<style>
.wac {
  --wac-card: #fff;
  --wac-ink: rgb(0 0 0 / 0.88);
  --wac-title: #000;
  --wac-muted: rgb(0 0 0 / 0.61);
  --wac-icon: rgb(0 0 0 / 0.447);
  --wac-hint: rgb(0 0 0 / 0.27);
  --wac-line: rgb(0 0 0 / 0.06);
  --wac-bubble: rgb(0 0 0 / 0.06);
  --wac-hover: rgb(0 0 0 / 0.05);
  --wac-accent: rgb(0 96 226);
  --wac-send: rgb(0 0 0 / 0.88);
  --wac-send-ink: #fcfcfc;
  --wac-pink: #ee3e9e;
  --wac-violet: #a651f0;
  --wac-blue: #4fb0fe;
  --wac-blob-opacity: 0.13;
  --wac-ease: cubic-bezier(0.22, 1, 0.36, 1);
  background: var(--wac-card);
  border-radius: 10px;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: var(--wac-ink);
}
.dark .wac,
[data-theme='dark'] .wac {
  --wac-card: #1c1c1e;
  --wac-ink: rgb(255 255 255 / 0.9);
  --wac-title: #fff;
  --wac-muted: rgb(255 255 255 / 0.62);
  --wac-icon: rgb(255 255 255 / 0.5);
  --wac-hint: rgb(255 255 255 / 0.3);
  --wac-line: rgb(255 255 255 / 0.08);
  --wac-bubble: rgb(255 255 255 / 0.08);
  --wac-hover: rgb(255 255 255 / 0.07);
  --wac-accent: rgb(77 141 255);
  --wac-send: rgb(255 255 255 / 0.92);
  --wac-send-ink: #161618;
  --wac-pink: #f06db5;
  --wac-violet: #b98af0;
  --wac-blue: #4fb0fe;
  --wac-blob-opacity: 0.14;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  -webkit-font-smoothing: antialiased;
}
.wac header { border-bottom: 1px solid var(--wac-line); }

.wac-new {
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms, background-color 160ms, color 160ms;
}
.wac-new[data-on] { opacity: 1; pointer-events: auto; }
.wac-new:hover { background: var(--wac-hover); color: var(--wac-ink); }
.wac-new:focus-visible, .wac-chip:focus-visible, .wac-mic:focus-visible, .wac-send:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}

.wac-glow { transition: opacity 600ms; }
.wac-glow[data-quiet] { opacity: 0.4; }
.wac-blob {
  position: absolute;
  border-radius: 50%;
  opacity: var(--wac-blob-opacity);
  filter: blur(36px);
  will-change: transform;
}
.wac-blob-a { left: -18%; top: 54%; width: 58%; height: 40%; background: var(--wac-pink); animation: wac-drift-a 6s ease-in-out infinite alternate; }
.wac-blob-b { left: 62%; top: 46%; width: 54%; height: 42%; background: var(--wac-violet); animation: wac-drift-b 7s ease-in-out infinite alternate; }
.wac-blob-c { left: 22%; top: 82%; width: 62%; height: 40%; background: var(--wac-blue); animation: wac-drift-c 5.5s ease-in-out infinite alternate; }
@keyframes wac-drift-a { 50% { transform: translate(55%, -22%) scale(1.25); } 100% { transform: translate(20%, 14%) scale(0.85); } }
@keyframes wac-drift-b { 50% { transform: translate(-55%, 24%) scale(0.85); } 100% { transform: translate(-22%, -16%) scale(1.25); } }
@keyframes wac-drift-c { 50% { transform: translate(-45%, -26%) scale(1.2); } 100% { transform: translate(30%, -10%) scale(0.88); } }

.wac-in { animation: wac-in 340ms var(--wac-ease) both; }
@keyframes wac-in { from { opacity: 0; transform: translateY(6px); } }

.wac-chip {
  height: 28px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--wac-muted);
  background: color-mix(in srgb, var(--wac-card) 70%, transparent);
  box-shadow: inset 0 0 0 0.5px var(--wac-line);
  cursor: pointer;
  transition: background-color 160ms, color 160ms, transform 160ms;
}
.wac-chip:hover { background: var(--wac-card); color: var(--wac-ink); }
.wac-chip:active { transform: scale(0.97); }

.wac-list {
  overscroll-behavior: contain;
  mask-image: linear-gradient(transparent, #000 16px, #000 calc(100% - 12px), transparent);
}
.wac-shimmer {
  color: transparent;
  background: linear-gradient(90deg, var(--wac-hint) 0%, var(--wac-hint) 35%, var(--wac-ink) 50%, var(--wac-hint) 65%, var(--wac-hint) 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: wac-sweep 1.6s linear infinite;
}
.dark .wac-shimmer { --wac-hint: rgb(255 255 255 / 0.35); }
@keyframes wac-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }

.wac-field::placeholder { color: var(--wac-hint); }
.wac-field { scrollbar-width: none; }

.wac-mic {
  color: var(--wac-icon);
  cursor: pointer;
  transition: background-color 200ms, color 160ms, transform 160ms;
}
.wac-mic:hover { background: var(--wac-hover); color: var(--wac-ink); }
.wac-mic[data-on] { background: color-mix(in srgb, var(--wac-accent) 8%, transparent); color: var(--wac-accent); }
.dark .wac-mic[data-on] { background: color-mix(in srgb, var(--wac-accent) 14%, transparent); color: var(--wac-blue); }
.wac-mic:active, .wac-send:active { transform: scale(0.94); }
.wac-ring { opacity: 0; }
.wac-mic[data-on] .wac-ring { opacity: 1; animation: wac-ring 1.6s ease-out infinite; }
@keyframes wac-ring {
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--wac-accent) 30%, transparent); }
  to { box-shadow: 0 0 0 7px transparent; }
}
.wac-bar {
  width: 2px;
  height: 12px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--wac-accent) 76%, transparent);
  animation: wac-wave 1.1s ease-in-out infinite;
}
.dark .wac-bar { background: var(--wac-blue); }
@keyframes wac-wave { 0%, 100% { transform: scaleY(0.35); } 50% { transform: scaleY(1); } }

.wac-send {
  background: var(--wac-send);
  color: var(--wac-send-ink);
  cursor: pointer;
  animation: wac-pop 280ms var(--wac-ease);
  transition: transform 160ms, opacity 160ms;
}
.wac-send:hover { opacity: 0.88; }
.wac-send[aria-disabled='true'] { opacity: 0.4; cursor: default; }
@keyframes wac-pop { from { opacity: 0; transform: scale(0.6); } }

@media (prefers-reduced-motion: reduce) {
  .wac-blob, .wac-shimmer, .wac-in, .wac-send, .wac-mic[data-on] .wac-ring { animation: none; }
  .wac-bar { animation: none; transform: scaleY(0.7); }
  .wac-shimmer { color: var(--wac-hint); background: none; }
}
</style>
