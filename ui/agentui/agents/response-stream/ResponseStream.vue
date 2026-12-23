<script lang="ts">
export type ResponseStatus = 'streaming' | 'stopped' | 'failed' | 'done'

export interface ResponseSteer {
  id: string
  text: string
  /** A steer bends the answer now; a queued message becomes the next answer */
  kind: 'steer' | 'queued'
}

export interface ResponseBend {
  /** Character offset in `text` where a steer bent the answer */
  at: number
  /** What it was steered with */
  text?: string
}

export interface ResponseAgent {
  /** Picks its pixel mark */
  id: string
  name: string
  color?: string
}

type Word = { at: number, text: string }
type Block =
  | { type: 'p', key: string, words: Word[] }
  | { type: 'code', key: string, lang: string, code: string }
  | { type: 'bend', key: string, text?: string }

const FOLD = 3

/** A trailing half word waits until it is whole */
function whole(text: string) {
  if (!text || /\s$/.test(text)) return text
  const cut = text.search(/\S+$/)
  return cut <= 0 ? '' : text.slice(0, cut)
}

/** Paragraphs and ``` fences of one stretch of text, as words with their offsets */
function parse(text: string, offset: number, key: string): Block[] {
  const out: Block[] = []
  const fence = /```([\w-]*)\n?([\s\S]*?)(?:```|$)/g
  let last = 0
  const prose = (from: number, to: number) => {
    const chunk = text.slice(from, to)
    let at = 0
    for (const para of chunk.split(/\n{2,}/)) {
      const start = chunk.indexOf(para, at)
      at = start + para.length
      const words: Word[] = []
      para.replace(/\S+/g, (w, i: number) => {
        words.push({ at: offset + from + start + i, text: w })
        return w
      })
      if (words.length) out.push({ type: 'p', key: `${key}-p${offset + from + start}`, words })
    }
  }
  for (let m = fence.exec(text); m; m = fence.exec(text)) {
    prose(last, m.index)
    out.push({ type: 'code', key: `${key}-c${offset + m.index}`, lang: m[1] ?? '', code: (m[2] ?? '').replace(/\n$/, '') })
    last = m.index + m[0].length
    if (!m[0]) fence.lastIndex++
  }
  prose(last, text.length)
  return out
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import StreamMark from './StreamMark.vue'

export interface ResponseStreamProps {
  /** The answer so far – keep appending while it streams */
  text: string
  status: ResponseStatus
  /** What went wrong, in one sentence – shown when failed */
  error?: string
  steer?: ResponseSteer[]
  bends?: ResponseBend[]
  agent?: ResponseAgent
  /** Time and tokens in the done footer */
  meta?: { tokens?: number, ms?: number }
  /** Esc stops a streaming answer, unless focus is in a text field */
  escToStop?: boolean
  onStop?: () => void
  onContinue?: () => void
  onRetry?: () => void
  /** Called once the stopped answer has faded out */
  onDismiss?: () => void
  /** The × on a chip – without it chips have none */
  onRemoveSteer?: (id: string) => void
  onCopy?: (text: string) => void
  /** The Regenerate button shows only with it */
  onRegenerate?: () => void
}

const props = withDefaults(defineProps<ResponseStreamProps>(), {
  steer: () => [],
  bends: () => [],
  agent: () => ({ id: 'assistant', name: 'Assistant' }),
  escToStop: true,
})

const streaming = computed(() => props.status === 'streaming')
const shown = computed(() => (streaming.value ? whole(props.text) : props.text))

const blocks = computed<Block[]>(() => {
  const text = shown.value
  const cuts = props.bends.filter(b => b.at > 0 && b.at < text.length).sort((a, b) => a.at - b.at)
  const out: Block[] = []
  let from = 0
  cuts.forEach((b, i) => {
    out.push(...parse(text.slice(from, b.at), from, `s${i}`))
    out.push({ type: 'bend', key: `bend-${b.at}`, text: b.text })
    from = b.at
  })
  out.push(...parse(text.slice(from), from, `s${cuts.length}`))
  return out
})
const lastBlock = computed(() => blocks.value.at(-1))

/* ---------- Words coming in ---------- */

// Words there on mount stand still; only later ones blur in
const settledAt = ref(Number.POSITIVE_INFINITY)
const fresh = (at: number) => at >= settledAt.value

/* ---------- Chips ---------- */

const unfolded = ref(false)
const chips = computed(() => {
  const firstQueued = props.steer.find(s => s.kind === 'queued')?.id
  return props.steer.map(s => ({ ...s, tag: s.kind === 'steer' ? 'Steer' : s.id === firstQueued ? 'Next' : 'Queued' }))
})
const visibleChips = computed(() => (unfolded.value || chips.value.length <= FOLD ? chips.value : chips.value.slice(0, FOLD)))

/* ---------- Actions ---------- */

const leaving = ref(false)
let leaveTimer: ReturnType<typeof setTimeout> | undefined
function dismiss() {
  if (leaving.value) return
  leaving.value = true
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  leaveTimer = setTimeout(() => props.onDismiss?.(), still ? 0 : 320)
}
watch(() => props.status, (s) => {
  if (s === 'streaming') leaving.value = false
})

const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  try {
    await navigator.clipboard?.writeText(props.text)
  }
  catch {}
  props.onCopy?.(props.text)
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = false), 1500)
}

function onWindowKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !streaming.value || !props.escToStop || !props.onStop) return
  const t = e.target as HTMLElement | null
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
  props.onStop()
}

/* ---------- Announcements ---------- */

// Whole sentences only, never word by word
const spoken = ref('')
let spokenUpTo = 0
watch(() => [props.text, props.status] as const, ([text, status]) => {
  if (text.length < spokenUpTo) spokenUpTo = 0
  const rest = text.slice(spokenUpTo)
  const m = status === 'streaming' ? rest.match(/^[\s\S]*[.!?:](?=\s)/) : rest.trim() ? [rest] : null
  const said = m?.[0]
  if (said) {
    spoken.value = said.trim()
    spokenUpTo += said.length
  }
})
const statusText = computed(() => ({
  streaming: 'Writing an answer',
  stopped: 'Answer stopped',
  failed: `Answer failed${props.error ? ` – ${props.error}` : ''}`,
  done: 'Answer finished',
})[props.status])

const metaText = computed(() => {
  const parts: string[] = []
  if (props.meta?.ms != null) parts.push(props.meta.ms < 60000 ? `${(props.meta.ms / 1000).toFixed(1)}s` : `${Math.floor(props.meta.ms / 60000)}m ${Math.round((props.meta.ms % 60000) / 1000)}s`)
  if (props.meta?.tokens != null) parts.push(`${props.meta.tokens.toLocaleString('en-US')} tokens`)
  return parts.join(' · ')
})

onMounted(() => {
  settledAt.value = shown.value.length
  window.addEventListener('keydown', onWindowKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKey)
  clearTimeout(leaveTimer)
  clearTimeout(copyTimer)
})
</script>

<template>
  <article
    class="rst @container min-w-0 text-[13px] leading-5 text-(--rst-text)"
    :data-leaving="leaving || undefined"
    :aria-label="`${agent.name} answer`"
    :aria-busy="streaming"
  >
    <ul v-if="chips.length" class="m-0 mb-3 flex list-none flex-col gap-1 p-0" aria-label="Sent while it writes">
      <li v-for="c in visibleChips" :key="c.id" class="rst-chip flex h-7 min-w-0 items-center gap-2 rounded-[7px] pr-0.5 pl-2">
        <UIcon :name="c.kind === 'steer' ? 'i-lucide-corner-up-right' : 'i-lucide-clock'" class="size-3.5 shrink-0 text-(--rst-icon)" />
        <span class="rst-tag shrink-0 rounded-[5px] px-1.5 text-xs leading-5 font-medium" :data-kind="c.tag === 'Steer' ? 'steer' : 'queued'">{{ c.tag }}</span>
        <span class="min-w-0 flex-1 truncate text-(--rst-muted)" dir="auto" :title="c.text">{{ c.text }}</span>
        <button
          v-if="onRemoveSteer"
          type="button"
          class="rst-x grid size-[22px] shrink-0 place-items-center rounded-[5px]"
          :aria-label="`Remove “${c.text}”`"
          @click="onRemoveSteer(c.id)"
        >
          <UIcon name="i-lucide-x" class="size-3" />
        </button>
      </li>
      <li v-if="chips.length > FOLD">
        <button type="button" class="rst-more rounded-[5px] px-2 text-xs leading-6 text-(--rst-dimmed)" :aria-expanded="unfolded" @click="unfolded = !unfolded">
          {{ unfolded ? 'Show less' : `+ ${chips.length - FOLD} more` }}
        </button>
      </li>
    </ul>

    <header class="flex h-5 min-w-0 items-center gap-2">
      <StreamMark :id="agent.id" :color="agent.color ?? 'var(--rst-agent)'" :working="streaming" />
      <span class="min-w-0 truncate font-medium text-(--rst-strong)" :title="agent.name">{{ agent.name }}</span>
      <span v-if="streaming" class="shrink-0 text-xs text-(--rst-dimmed)">Writing</span>
    </header>

    <div class="mt-2 pl-6 @max-[360px]:pl-0">
      <p v-if="!blocks.length && streaming" class="m-0">
        <span class="rst-shimmer">Thinking</span>
      </p>
      <template v-for="b in blocks" :key="b.key">
        <p v-if="b.type === 'p'" class="m-0 break-words [&+*]:mt-2.5" dir="auto">
          <template v-for="(w, i) in b.words" :key="w.at">
            <span :class="fresh(w.at) && 'rst-word'">{{ w.text }}</span>{{ i < b.words.length - 1 ? ' ' : '' }}
          </template>
          <span v-if="streaming && b === lastBlock" class="rst-caret" aria-hidden="true" />
        </p>
        <pre
          v-else-if="b.type === 'code'"
          class="rst-code m-0 overflow-x-auto rounded-lg px-3 py-2.5 text-xs leading-[18px] [&+*]:mt-2.5"
        ><code :data-lang="b.lang || undefined">{{ b.code }}</code></pre>
        <div
          v-else
          class="my-2.5 flex h-4 min-w-0 items-center gap-1.5 text-[11px] leading-4 text-(--rst-dimmed)"
          role="separator"
          :aria-label="`Changed course${b.text ? `: ${b.text}` : ''}`"
        >
          <UIcon name="i-lucide-forward" class="size-3 shrink-0" />
          <span class="shrink-0 truncate" :title="b.text">Steered{{ b.text ? ` · ${b.text}` : '' }}</span>
          <span class="rst-dash h-0 min-w-6 flex-1" />
        </div>
      </template>
      <p v-if="streaming && blocks.length && lastBlock?.type !== 'p'" class="m-0">
        <span class="rst-caret" aria-hidden="true" />
      </p>

      <p v-if="status === 'failed' && error" class="m-0 mt-2! text-xs leading-[18px] text-(--rst-muted)">
        {{ error }}
      </p>
      <div v-if="status === 'stopped'" class="mt-2! flex h-4 items-center gap-2 text-[11px] leading-4 text-(--rst-dimmed)">
        <span>Stopped</span>
        <span class="h-px flex-1 bg-(--rst-rule)" />
      </div>
    </div>

    <footer class="mt-2.5 flex h-7 min-w-0 items-center gap-1.5 pl-6 @max-[360px]:h-auto @max-[360px]:flex-wrap @max-[360px]:pl-0">
      <button v-if="streaming && onStop" type="button" class="rst-btn" @click="onStop">
        <UIcon name="i-lucide-square" class="size-3.5" />
        Stop
        <kbd v-if="escToStop" class="rst-kbd">Esc</kbd>
      </button>
      <template v-else-if="status === 'stopped'">
        <button v-if="onContinue" type="button" class="rst-btn" @click="onContinue">
          <UIcon name="i-hugeicons-play" class="size-3.5" />
          Continue
        </button>
        <button type="button" class="rst-btn" @click="dismiss">
          <UIcon name="i-lucide-x" class="size-3.5" />
          Dismiss
        </button>
      </template>
      <template v-else-if="status === 'failed'">
        <span class="rst-failed inline-flex h-5 items-center gap-1 rounded-[5px] px-1.5 text-xs leading-4 font-medium">
          <UIcon name="i-lucide-circle-alert" class="size-3" />
          Failed
        </span>
        <button v-if="onRetry" type="button" class="rst-btn" @click="onRetry">
          <UIcon name="i-lucide-rotate-cw" class="size-3.5" />
          Retry
        </button>
      </template>
      <template v-else-if="status === 'done'">
        <button type="button" class="rst-icon" :aria-label="copied ? 'Copied' : 'Copy'" :title="copied ? 'Copied' : 'Copy'" @click="copy">
          <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-4" />
        </button>
        <button v-if="onRegenerate" type="button" class="rst-icon" aria-label="Regenerate" title="Regenerate" @click="onRegenerate">
          <UIcon name="i-lucide-rotate-cw" class="size-4" />
        </button>
        <span v-if="metaText" class="ml-1.5 text-xs text-(--rst-dimmed) tabular-nums">{{ metaText }}</span>
      </template>
    </footer>

    <span class="sr-only" aria-live="polite">{{ spoken }}</span>
    <span class="sr-only" role="status">{{ statusText }}</span>
  </article>
</template>

<style>
.rst {
  --rst-focus: rgb(0 96 226 / 0.7);
  --rst-bg: #fff;
  --rst-strong: #000;
  --rst-text: rgb(0 0 0 / 0.88);
  --rst-muted: rgb(0 0 0 / 0.61);
  --rst-dimmed: rgb(0 0 0 / 0.45);
  --rst-icon: rgb(0 0 0 / 0.45);
  --rst-rule: rgb(0 0 0 / 0.08);
  --rst-dash: rgb(0 0 0 / 0.28);
  --rst-hover: rgb(0 0 0 / 0.04);
  --rst-agent: rgb(0 96 226 / 0.78);
  --rst-steer: rgb(0 96 226 / 0.85);
  --rst-steer-bg: rgb(0 96 226 / 0.07);
  --rst-tag-bg: rgb(0 0 0 / 0.05);
  --rst-kbd-bg: rgb(0 0 0 / 0.03);
  --rst-kbd-ring: rgb(0 0 0 / 0.06);
  --rst-error: rgb(208 52 44);
  --rst-error-bg: rgb(240 68 56 / 0.1);
  --rst-code-bg: rgb(0 0 0 / 0.035);
  --rst-ring: rgb(0 96 226 / 0.6);
  --rst-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  -webkit-font-smoothing: antialiased;
  transition: opacity 300ms ease, filter 300ms ease;
}
:where(.dark, [data-theme="dark"]) .rst {
  --rst-focus: rgb(77 141 255 / 0.8);
  --rst-bg: #1c1c1e;
  --rst-btn: #2c2c2f;
  --rst-strong: #fff;
  --rst-text: rgb(255 255 255 / 0.9);
  --rst-muted: rgb(255 255 255 / 0.62);
  --rst-dimmed: rgb(255 255 255 / 0.46);
  --rst-icon: rgb(255 255 255 / 0.5);
  --rst-rule: rgb(255 255 255 / 0.08);
  --rst-dash: rgb(255 255 255 / 0.28);
  --rst-hover: rgb(255 255 255 / 0.06);
  --rst-agent: rgb(77 141 255 / 0.9);
  --rst-steer: rgb(120 170 255 / 0.95);
  --rst-steer-bg: rgb(77 141 255 / 0.14);
  --rst-tag-bg: rgb(255 255 255 / 0.08);
  --rst-kbd-bg: rgb(255 255 255 / 0.05);
  --rst-kbd-ring: rgb(255 255 255 / 0.08);
  --rst-error: rgb(255 138 122);
  --rst-error-bg: rgb(255 107 95 / 0.14);
  --rst-code-bg: rgb(255 255 255 / 0.05);
  --rst-ring: rgb(77 141 255 / 0.8);
  --rst-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.rst[data-leaving] { opacity: 0; filter: blur(2px); }

.rst-chip { background: var(--rst-bg); box-shadow: var(--rst-shadow); animation: rst-in 220ms ease-out backwards; }
.rst-tag[data-kind="steer"] { background: var(--rst-steer-bg); color: var(--rst-steer); }
.rst-tag[data-kind="queued"] { background: var(--rst-tag-bg); color: var(--rst-muted); }
.rst-x, .rst-more, .rst-icon { color: var(--rst-text); outline: none; transition: background-color 150ms ease; }
.rst-x:hover, .rst-more:hover, .rst-icon:hover { background: var(--rst-hover); }
.rst-x:focus-visible, .rst-more:focus-visible, .rst-icon:focus-visible, .rst-btn:focus-visible { outline: 2px solid var(--rst-focus); outline-offset: 2px; }
.rst-icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; }

.rst-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  white-space: nowrap;
  background: var(--rst-btn, var(--rst-bg));
  box-shadow: var(--rst-shadow);
  color: var(--rst-text);
  outline: none;
  transition: background-color 150ms ease;
}
.rst-btn:hover { background: color-mix(in srgb, var(--rst-btn, var(--rst-bg)) 94%, var(--rst-strong)); }
.rst-kbd {
  padding: 1px 5px;
  border-radius: 4px;
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  color: var(--rst-dimmed);
  background: var(--rst-kbd-bg);
  box-shadow: inset 0 0 0 0.5px var(--rst-kbd-ring);
}
.rst-failed { background: var(--rst-error-bg); color: var(--rst-error); }
.rst-code { background: var(--rst-code-bg); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.rst-dash { border-top: 1px dashed var(--rst-dash); }

/* The newest words come in from a light blur */
.rst-word { display: inline; animation: rst-word 180ms ease-out backwards; }
.rst-caret {
  display: inline-block;
  width: 2px;
  height: 15px;
  margin-left: 2px;
  vertical-align: -2px;
  border-radius: 1px;
  background: var(--rst-agent);
  box-shadow: 0 0 3px color-mix(in srgb, var(--rst-agent) 40%, transparent);
  animation: rst-breathe 1.1s ease-in-out infinite;
}
.rst-shimmer {
  color: transparent;
  background: linear-gradient(90deg, var(--rst-dimmed) 0, var(--rst-dimmed) 35%, var(--rst-strong) 50%, var(--rst-dimmed) 65%, var(--rst-dimmed)) 0 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: rst-shimmer 2s linear infinite;
}

@keyframes rst-word { from { opacity: 0; filter: blur(3px); } }
@keyframes rst-in { from { opacity: 0; transform: translateY(-2px); } }
@keyframes rst-breathe {
  0%, 100% { opacity: 1; box-shadow: 0 0 4px color-mix(in srgb, var(--rst-agent) 45%, transparent); }
  50% { opacity: 0.35; box-shadow: 0 0 0 transparent; }
}
@keyframes rst-shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}
@media (prefers-reduced-motion: reduce) {
  .rst-word, .rst-chip, .rst-caret, .rst-shimmer { animation: none; }
  .rst-shimmer { color: var(--rst-dimmed); background: none; }
  .rst { transition: none; }
}
</style>
