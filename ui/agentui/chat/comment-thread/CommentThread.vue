<script lang="ts">
import type { Component } from 'vue'

export interface ThreadAuthor {
  name: string
  /** A picture URL, or a component such as AssistantMark; falls back to initials */
  avatar?: string | Component
  assistant?: boolean
}

export interface ThreadMessage {
  id: string
  author: ThreadAuthor
  createdAt: Date | number
  text: string
  /** Assistant replies: a short status line that folds open to show these details */
  status?: string
  details?: string[]
}

function ago(time: number, now: number) {
  const s = Math.max(0, Math.round((now - time) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m}min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  if (d < 30) return `${d}d ago`
  return d < 365 ? `${Math.round(d / 30)}mo ago` : `${Math.round(d / 365)}y ago`
}

const count = new Intl.NumberFormat('en')
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import ThreadAvatar from './ThreadAvatar.vue'

const props = withDefaults(defineProps<{
  title?: string
  messages: ThreadMessage[]
  /** Author of new replies */
  currentUser: ThreadAuthor
  /** The assistant that answers – used for the thinking state */
  assistant?: ThreadAuthor
  /** Called with every new reply. Return a message (or a promise of one) to let the assistant answer; nothing to just post */
  onReply?: (text: string) => ThreadMessage | Promise<ThreadMessage | void> | void
  /** Shows a close button */
  onClose?: () => void
}>(), { title: 'Comment' })

const list = shallowRef<ThreadMessage[]>([...props.messages])
// Assistant replies that are there from the start come in a beat after the comment above them
const firstIds = new Set(props.messages.filter(m => m.author.assistant).map(m => m.id))
const open = ref(new Set<string>())
const draft = ref('')
const thinking = ref(false)
// Relative times need the client's clock, so they render after mount (server and client agree)
const now = ref<number | null>(null)
const scroller = ref<HTMLElement>()
const morph = ref<HTMLElement>()

let tick: ReturnType<typeof setInterval> | undefined
let ro: ResizeObserver | undefined
let frame = 0
onMounted(() => {
  now.value = Date.now()
  tick = setInterval(() => (now.value = Date.now()), 30_000)
  // The conversation glides to its new height; transitions switch on after the first measurement
  const o = morph.value
  const i = scroller.value
  if (!o || !i) return
  const sync = () => (o.style.height = `${i.offsetHeight}px`)
  sync()
  ro = new ResizeObserver(sync)
  ro.observe(i)
  frame = requestAnimationFrame(() => o.setAttribute('data-smooth', ''))
})
onBeforeUnmount(() => {
  clearInterval(tick)
  ro?.disconnect()
  cancelAnimationFrame(frame)
})

// Follow the conversation as it grows
watch([() => list.value.length, thinking], () => nextTick(() => scroller.value?.scrollTo({ top: scroller.value.scrollHeight, behavior: 'smooth' })))

// New messages keep the card at its height and the conversation scrolls up; folding details lets it grow again
function lockHeight(on: boolean) {
  const el = scroller.value
  if (el) el.style.maxHeight = on ? `${el.offsetHeight}px` : ''
}

async function send() {
  const text = draft.value.trim()
  if (!text || thinking.value) return
  draft.value = ''
  now.value = Date.now()
  lockHeight(true)
  list.value = [...list.value, { id: `m-${Date.now()}`, author: props.currentUser, createdAt: Date.now(), text }]
  const answer = props.onReply?.(text)
  if (!answer) return
  thinking.value = true
  try {
    const reply = await answer
    if (reply) list.value = [...list.value, { ...reply, createdAt: Date.now() }]
  }
  finally {
    thinking.value = false
    now.value = Date.now()
  }
}

function toggle(id: string) {
  lockHeight(false)
  const next = new Set(open.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  open.value = next
}

const isCommand = (t: string) => /^\/edit\b/i.test(t.trim())
</script>

<template>
  <section class="ctc" :aria-label="title">
    <header class="ctc__head">
      <h3 class="ctc__title" :title="title" dir="auto">
        {{ title }}
      </h3>
      <span class="ctc__count">{{ count.format(list.length) }} {{ list.length === 1 ? 'message' : 'messages' }}</span>
      <button v-if="onClose" type="button" class="ctc__icon-btn" aria-label="Close comment" @click="onClose">
        <svg viewBox="0 0 16 16" class="ctc__glyph" aria-hidden="true"><path d="m4.5 4.5 7 7M11.5 4.5l-7 7" /></svg>
      </button>
    </header>

    <!-- Only the conversation glides to its new height – the reply row below always stays in view -->
    <div ref="morph" class="ctc__morph">
      <div ref="scroller" class="ctc__scroll" aria-live="polite">
        <article v-for="m in list" :key="m.id" class="ctc__msg" :data-delayed="firstIds.has(m.id) || undefined">
          <div class="ctc__meta">
            <ThreadAvatar :author="m.author" />
            <span class="ctc__name" :title="m.author.name" dir="auto">{{ m.author.name }}</span>
            <time class="ctc__time" :datetime="now == null ? undefined : new Date(m.createdAt).toISOString()">{{ now == null ? '' : ago(+m.createdAt, now) }}</time>
          </div>
          <p v-if="m.text" class="ctc__text" dir="auto">
            <template v-if="isCommand(m.text)">
              <span class="ctc__command">/edit</span> {{ m.text.trim().replace(/^\/edit\s*/i, '') }}
            </template>
            <template v-else>
              {{ m.text }}
            </template>
          </p>
          <div v-if="m.status" class="ctc__status">
            <button
              type="button"
              class="ctc__status-btn"
              :aria-expanded="open.has(m.id)"
              :disabled="!m.details?.length"
              @click="toggle(m.id)"
            >
              <svg viewBox="0 0 16 16" class="ctc__check" aria-hidden="true">
                <path d="M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z" />
              </svg>
              <span class="ctc__status-text" :title="m.status" dir="auto">{{ m.status }}</span>
              <span v-if="m.details?.length" class="ctc__chevron">
                <svg viewBox="0 0 16 16" class="ctc__glyph" aria-hidden="true"><path d="m5 6.5 3 3 3-3" /></svg>
              </span>
            </button>
            <div v-if="m.details?.length" class="ctc__details" :data-open="open.has(m.id) || undefined" :inert="!open.has(m.id)">
              <ul>
                <li v-for="(d, i) in m.details" :key="i" dir="auto" :style="{ '--i': i }">
                  {{ d }}
                </li>
              </ul>
            </div>
          </div>
        </article>
        <article v-if="thinking && assistant" class="ctc__msg" :aria-label="`${assistant.name} is thinking`">
          <div class="ctc__meta">
            <ThreadAvatar :author="assistant" />
            <span class="ctc__name">{{ assistant.name }}</span>
          </div>
          <p class="ctc__text">
            <span class="ctc__thinking" data-text="Thinking…">Thinking…</span>
          </p>
        </article>
      </div>
    </div>

    <!-- The reply row lies right in the card – no own fill, no line above -->
    <form class="ctc__composer" @submit.prevent="send">
      <input
        v-model="draft"
        class="ctc__input"
        :placeholder="assistant ? `Reply, or ask @${assistant.name}…` : 'Add comment…'"
        aria-label="Reply"
      >
      <button type="submit" class="ctc__send" aria-label="Send reply" :disabled="!draft.trim() || thinking">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.5v-9M4.25 7.25 8 3.5l3.75 3.75" /></svg>
      </button>
    </form>
  </section>
</template>

<style>
/* Colors and motion as variables – override them on .ctc */
.ctc {
  --ctc-card: #fff;
  --ctc-strong: #000;
  --ctc-ink: rgba(0, 0, 0, 0.88);
  --ctc-text: rgba(0, 0, 0, 0.61);
  --ctc-muted: rgba(0, 0, 0, 0.45);
  --ctc-faint: rgba(0, 0, 0, 0.27);
  --ctc-icon: rgba(0, 0, 0, 0.447);
  --ctc-line: rgba(0, 0, 0, 0.06);
  --ctc-tree: rgba(0, 0, 0, 0.1);
  --ctc-fill: rgba(0, 0, 0, 0.06);
  --ctc-wash: rgba(0, 0, 0, 0.03);
  --ctc-solid: rgba(0, 0, 0, 0.88);
  --ctc-on-solid: #fcfcfc;
  --ctc-accent: rgba(0, 96, 226, 0.765);
  --ctc-ok: #1e8a4f;
  --ctc-shine: rgba(255, 255, 255, 0.82);
  --ctc-avatar-ring: rgba(0, 0, 0, 0.08);
  --ctc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ctc-focus: rgba(0, 96, 226, 0.7);
  --ctc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 420px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--ctc-card);
  box-shadow: var(--ctc-shadow);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--ctc-ink);
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
.dark .ctc {
  --ctc-card: #1c1c1e;
  --ctc-strong: #fff;
  --ctc-ink: rgba(255, 255, 255, 0.9);
  --ctc-text: rgba(255, 255, 255, 0.62);
  --ctc-muted: rgba(255, 255, 255, 0.46);
  --ctc-faint: rgba(255, 255, 255, 0.3);
  --ctc-icon: rgba(255, 255, 255, 0.5);
  --ctc-line: rgba(255, 255, 255, 0.08);
  --ctc-tree: rgba(255, 255, 255, 0.14);
  --ctc-fill: rgba(255, 255, 255, 0.08);
  --ctc-wash: rgba(255, 255, 255, 0.04);
  --ctc-solid: rgba(255, 255, 255, 0.92);
  --ctc-on-solid: #161618;
  --ctc-accent: #4fb0fe;
  --ctc-ok: #5fc88a;
  --ctc-shine: #fff;
  --ctc-avatar-ring: rgba(255, 255, 255, 0.1);
  --ctc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --ctc-focus: rgba(77, 141, 255, 0.8);
}
.ctc *, .ctc *::before, .ctc *::after { box-sizing: border-box; }
:where(.ctc) button {
  appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
:where(.ctc) svg { display: block; flex: none; }
.ctc button:focus-visible { outline: 2px solid var(--ctc-focus); outline-offset: 2px; }
.ctc__glyph { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }

.ctc__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 10px 10px 10px 16px;
  border-bottom: 0.5px solid var(--ctc-line);
}
/* A long title takes two lines at most – the count and close stay in place */
.ctc__title { display: -webkit-box; min-width: 0; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; margin: 0; font-size: 13px; font-weight: 500; line-height: 20px; color: var(--ctc-strong); }
.ctc__count { flex: none; margin-right: auto; white-space: nowrap; font-size: 12px; line-height: 16px; color: var(--ctc-muted); font-variant-numeric: tabular-nums; }
.ctc__icon-btn {
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--ctc-icon);
  transition: background-color 160ms ease, color 160ms ease;
}
.ctc__icon-btn:hover { background: var(--ctc-wash); color: var(--ctc-ink); }

.ctc__scroll {
  display: grid;
  gap: 16px;
  align-content: start;
  min-height: var(--ctc-min-height, 0px);
  max-height: var(--ctc-max-height, 340px);
  padding: 16px 16px 12px;
  overflow-y: auto;
  scrollbar-width: none;
  /* Soft edges at the top and towards the reply row, so nothing ends in a hard cut */
  mask-image: linear-gradient(transparent, #000 12px, #000 calc(100% - 10px), transparent);
}
.ctc__scroll::-webkit-scrollbar { display: none; }
/* Each message builds up piece by piece – the assistant's first reply a beat later */
.ctc__msg { --ctc-d: 0ms; min-width: 0; }
.ctc__msg[data-delayed] { --ctc-d: 700ms; }
.ctc__msg > * { animation: ctc-in 420ms var(--ctc-ease) backwards; animation-delay: var(--ctc-d); }
.ctc__msg > :nth-child(2) { animation-delay: calc(var(--ctc-d) + 80ms); }
.ctc__msg > :nth-child(3) { animation-delay: calc(var(--ctc-d) + 160ms); }
.ctc__meta { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ctc__avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  object-fit: cover;
  overflow: hidden;
}
img.ctc__avatar { box-shadow: 0 0 0 0.5px var(--ctc-avatar-ring); }
.ctc__avatar svg { width: 100%; height: 100%; }
.ctc__avatar--initials { background: var(--ctc-fill); font-size: 9px; font-weight: 500; line-height: 1; color: var(--ctc-text); }
.ctc__name { min-width: 0; overflow: hidden; font-size: 13px; font-weight: 500; line-height: 20px; white-space: nowrap; text-overflow: ellipsis; color: var(--ctc-strong); }
.ctc__time { flex: none; margin-left: auto; font-size: 12px; line-height: 16px; white-space: nowrap; color: var(--ctc-faint); font-variant-numeric: tabular-nums; }
/* Text and status line up with the name, not the avatar */
.ctc__text { margin: 4px 0 0 28px; font-size: 13px; line-height: 20px; overflow-wrap: anywhere; white-space: pre-line; text-align: start; color: var(--ctc-ink); }
.ctc__command {
  display: inline-block;
  margin-right: 1px;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--ctc-fill);
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
  color: var(--ctc-text);
}

.ctc__status { margin: 4px 0 0 22px; }
.ctc__status-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 28px;
  padding: 0 4px 0 6px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--ctc-ink);
  transition: background-color 160ms ease;
}
.ctc__status-btn:hover:not(:disabled) { background: var(--ctc-wash); }
.ctc__status-btn:disabled { cursor: default; }
.ctc__status-text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ctc__check { width: 16px; height: 16px; fill: var(--ctc-ok); }
.ctc__chevron { display: grid; flex: none; color: var(--ctc-icon); transition: transform 260ms var(--ctc-ease), color 160ms ease; }
.ctc__status-btn:hover .ctc__chevron { color: var(--ctc-ink); }
.ctc__status-btn[aria-expanded="true"] .ctc__chevron { transform: rotate(180deg); }
.ctc__details { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 320ms var(--ctc-ease); }
.ctc__details[data-open] { grid-template-rows: 1fr; }
.ctc__details ul { min-height: 0; overflow: hidden; margin: 0; padding: 0 0 0 28px; list-style: none; }
.ctc__details li {
  position: relative;
  margin-top: 4px;
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
  text-align: start;
  color: var(--ctc-text);
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity 160ms ease, transform 220ms var(--ctc-ease);
}
.ctc__details[data-open] li {
  opacity: 1;
  transform: none;
  transition-duration: 320ms, 420ms;
  transition-delay: calc(60ms + var(--i, 0) * 60ms);
}
/* Thin tree lines: down on the axis of the check icon, then a rounded turn right */
.ctc__details li:first-child { margin-top: 2px; }
.ctc__details li::before {
  content: "";
  position: absolute;
  left: -14.5px;
  top: -3px;
  width: 9px;
  height: 13.5px;
  border-left: 1px solid var(--ctc-tree);
  border-bottom: 1px solid var(--ctc-tree);
  border-bottom-left-radius: 5px;
}
.ctc__details li:first-child::before { top: -6px; height: 16.5px; }

/* "Thinking…": a lighter band sweeps across the gray text */
.ctc__thinking { position: relative; display: inline-block; color: var(--ctc-muted); }
.ctc__thinking::after {
  content: attr(data-text);
  content: attr(data-text) / "";
  position: absolute;
  inset: 0;
  white-space: nowrap;
  color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--ctc-shine) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat;
  -webkit-background-clip: text;
  background-clip: text;
  animation: ctc-sweep 1.4s linear infinite;
  pointer-events: none;
}

.ctc__composer { flex: none; display: flex; align-items: center; gap: 8px; margin: 0; padding: 4px 10px 10px 16px; }
.ctc__input {
  flex: 1;
  min-width: 0;
  height: 28px;
  margin: 0;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  color: var(--ctc-strong);
  caret-color: var(--ctc-accent);
}
.ctc__input::placeholder { color: var(--ctc-faint); opacity: 1; }
.ctc__send {
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--ctc-solid);
  color: var(--ctc-on-solid);
  transition: background-color 180ms ease, color 180ms ease, transform 160ms var(--ctc-ease);
}
.ctc__send:disabled { background: var(--ctc-fill); color: var(--ctc-faint); cursor: default; }
.ctc__send:not(:disabled):active { transform: scale(0.94); }
.ctc__send svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }

@keyframes ctc-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes ctc-sweep { from { background-position: 100% 0; } to { background-position: 0% 0; } }

.ctc__morph { flex: none; overflow: hidden; }
.ctc__morph[data-smooth] { transition: height 380ms var(--ctc-ease); }

@container (max-width: 340px) {
  .ctc__head { padding-left: 12px; }
  .ctc__scroll { padding-left: 12px; padding-right: 12px; }
  .ctc__composer { padding-left: 12px; }
}
@media (pointer: coarse) {
  .ctc__icon-btn, .ctc__send { width: 34px; height: 34px; }
  .ctc__status-btn { height: 34px; }
  .ctc__input { height: 34px; }
  .ctc__details li:first-child::before { top: -9px; height: 19.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .ctc__msg > *, .ctc__thinking::after { animation: none; }
  .ctc__details, .ctc__details li, .ctc__chevron, .ctc__morph[data-smooth] { transition: none; }
}
/* Text fields: no focus box while typing – also against global :focus-visible rules of the host page */
.ctc input:focus-visible { outline: none; }
</style>
