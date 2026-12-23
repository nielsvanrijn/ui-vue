<script lang="ts">
import type { PromptTurn } from './prompt-history'

export type { PromptTurn, PromptTurnStatus } from './prompt-history'

const MARK_COLORS = ['var(--prh-m1)', 'var(--prh-m2)', 'var(--prh-m3)', 'var(--prh-m4)', 'var(--prh-m5)', 'var(--prh-m6)']
// Past this many prompts the list scrolls inside the card
const MAX_ROWS = 14

function dollars(n: number) {
  return `$${n.toFixed(2)}`
}

function describe(t: PromptTurn, version: number | undefined, left: boolean, action: string) {
  const parts = [t.prompt.trim() || 'Empty prompt']
  if (version) parts.push(`version ${version}`)
  if (t.status === 'writing') parts.push('writing')
  if (t.status === 'failed') parts.push('failed')
  if (t.status === 'stopped') parts.push('stopped')
  if (t.files?.length) parts.push(`${t.files.length} ${t.files.length === 1 ? 'file' : 'files'}: ${t.files.map(f => f.replace(/\/$/, '')).join(', ')}`)
  if (left) parts.push('a version you left')
  return parts.join(', ') + (action ? ` – ${action}` : '')
}
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import PromptHistoryMark from './PromptHistoryMark.vue'
import { FILE_ICONS, ROW, fileKind, laneX, layout, linkPath, rowY, splitName } from './prompt-history'

export interface PromptHistoryProps {
  /** In the order they were asked – pass them again whenever one is added or changes */
  turns: PromptTurn[]
  /** Id of the turn you're on – the last turn by default */
  head?: string
  /** A prompt was edited – add a new turn with the same parent and the new text. Without it, the prompts have no Edit */
  onEdit?: (turn: PromptTurn, prompt: string) => void
  /** A version left behind was opened – move head to its last turn. Without it, those prompts have no Open */
  onOpen?: (turn: PromptTurn) => void
  /** Shows the edit box on a turn with this text, without taking focus – to play an edit back */
  draft?: { id: string, text: string } | null
  /** The agent that answers – every answer gets its own pixel mark from its id and the turn's */
  agent?: { id: string, name: string }
  /** What the chat is about, next to the title */
  chat?: string
  /** An Iconify name of your own for a file – return nothing to keep the built-in logo */
  fileIcon?: (name: string) => string | undefined
  formatCost?: (amount: number) => string
  title?: string
}

const props = withDefaults(defineProps<PromptHistoryProps>(), {
  agent: () => ({ id: 'assistant', name: 'Assistant' }),
  formatCost: dollars,
  title: 'Prompt history',
  draft: null,
})

const id = useId()
const view = computed(() => layout(props.turns, props.head))
const rows = computed(() => view.value.rows)
const railWidth = computed(() => laneX(view.value.lanes - 1) + 14)
const total = computed(() => props.turns.reduce((s, t) => s + (Number.isFinite(t.cost) ? t.cost! : 0), 0))
const countText = computed(() => `${props.turns.length} ${props.turns.length === 1 ? 'prompt' : 'prompts'}`)

const links = computed(() => rows.value.filter(r => r.parentRow >= 0).map(r => ({
  id: r.turn.id,
  d: linkPath(r, rows.value[r.parentRow]!),
  on: r.onPath,
  branch: r.lane !== rows.value[r.parentRow]!.lane,
})))

// Editing: our own box, or a draft played back from outside
const editing = ref<{ id: string, text: string } | null>(null)
const box = computed(() => editing.value ?? props.draft)
const original = computed(() => props.turns.find(t => t.id === box.value?.id)?.prompt ?? '')
const changed = computed(() => !!box.value && box.value.text.trim() !== '' && box.value.text !== original.value)

const listEl = ref<HTMLOListElement>()
const inputEl = ref<HTMLInputElement>()
const focusRow = ref(-1)
const activeRow = computed(() => (focusRow.value >= 0 && focusRow.value < rows.value.length ? focusRow.value : view.value.head))

function buttonAt(i: number) {
  return listEl.value?.querySelector<HTMLButtonElement>(`[data-row="${i}"]`) ?? undefined
}
function focusAt(i: number) {
  const n = rows.value.length
  if (!n) return
  focusRow.value = Math.max(0, Math.min(n - 1, i))
  nextTick(() => buttonAt(focusRow.value)?.focus())
}

function activate(i: number) {
  const r = rows.value[i]
  if (!r) return
  if (!r.onPath) {
    props.onOpen?.(r.turn)
    return
  }
  if (!props.onEdit) return
  editing.value = { id: r.turn.id, text: r.turn.prompt }
  focusRow.value = i
  nextTick(() => {
    inputEl.value?.focus()
    inputEl.value?.select()
  })
}

function closeBox(restore = true) {
  const at = rows.value.findIndex(r => r.turn.id === box.value?.id)
  editing.value = null
  if (restore && at >= 0) focusAt(at)
}

let awaitParent: string | undefined | null = null
let awaitCount = 0
function send() {
  if (!editing.value || !changed.value || !props.onEdit) return
  const turn = props.turns.find(t => t.id === editing.value!.id)
  if (!turn) return
  awaitParent = turn.parent
  awaitCount = props.turns.length
  props.onEdit(turn, editing.value.text)
  editing.value = null
}

// After sending, focus moves to the new version
watch(() => props.turns.length, (n) => {
  if (awaitParent === null || n <= awaitCount) return
  const at = props.turns.findLastIndex(t => t.parent === awaitParent)
  awaitParent = null
  if (at >= 0) focusAt(at)
})

function onListKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement).tagName === 'INPUT') return
  const n = rows.value.length
  const map: Record<string, number> = { ArrowDown: activeRow.value + 1, ArrowUp: activeRow.value - 1, Home: 0, End: n - 1 }
  if (e.key in map) {
    e.preventDefault()
    focusAt(map[e.key]!)
  }
}

function onInputKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    send()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeBox()
  }
}

function iconFor(name: string) {
  return props.fileIcon?.(name) ?? FILE_ICONS[fileKind(name)]
}

function markColor(i: number) {
  return MARK_COLORS[i % MARK_COLORS.length]!
}

// Keeps the turn you're on in view once the list scrolls
const scrolls = computed(() => rows.value.length > MAX_ROWS)
watch(() => [view.value.head, rows.value.length], () => {
  if (!scrolls.value) return
  nextTick(() => {
    const el = listEl.value
    if (!el) return
    const top = view.value.head * ROW
    if (top < el.scrollTop) el.scrollTop = top
    else if (top + ROW > el.scrollTop + el.clientHeight - 10) el.scrollTop = top + ROW - el.clientHeight + 10
  })
}, { flush: 'post' })

const mounted = ref(false)
onMounted(() => requestAnimationFrame(() => (mounted.value = true)))
</script>

<template>
  <div class="prh @container w-full min-w-0" role="group" :aria-labelledby="`${id}-title`">
    <div class="prh-card">
      <header class="flex items-center gap-2 pt-3 pr-4 pb-1.5 pl-3.5">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" class="prh-icon shrink-0" aria-hidden="true">
          <path d="M5 2.5v11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".45" />
          <path d="M5 8c0 2 1.6 2.6 3.2 2.6H9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".45" />
          <rect x="2.75" y="2.75" width="4.5" height="4.5" rx="1" fill="currentColor" />
          <rect x="9" y="8.35" width="4.5" height="4.5" rx="1" fill="currentColor" />
        </svg>
        <span :id="`${id}-title`" class="prh-title shrink-0 truncate" :title="title">{{ title }}</span>
        <span class="prh-muted min-w-0 flex-1 truncate @max-[479px]:invisible" :title="chat">{{ chat }}</span>
        <span class="prh-small shrink-0 tabular-nums" aria-live="polite">
          {{ countText }}<span v-if="view.versions > 1" class="@max-[479px]:hidden"> · {{ view.versions }} versions</span> · {{ formatCost(total) }}
        </span>
      </header>

      <ol
        ref="listEl"
        class="prh-list relative m-0 list-none pb-2.5"
        :class="scrolls && 'overflow-y-auto'"
        :style="{ height: `${Math.min(rows.length, MAX_ROWS) * 30 + 10}px` }"
        :aria-label="title"
        @keydown="onListKey"
      >
        <svg class="pointer-events-none absolute top-0 left-0" :width="railWidth" :height="rows.length * 30" aria-hidden="true">
          <path
            v-for="l in links"
            :key="l.id"
            :d="l.d"
            pathLength="1"
            class="prh-link"
            :data-on="l.on || undefined"
            :data-branch="l.branch || undefined"
            :data-anim="mounted || undefined"
          />
          <circle
            v-for="r in rows"
            :key="r.turn.id"
            :cx="laneX(r.lane)"
            :cy="rowY(r.index)"
            :r="r.index === view.head ? 4.5 : 3.5"
            class="prh-dot"
            :data-on="r.onPath || undefined"
            :data-head="r.index === view.head || undefined"
          />
        </svg>

        <li
          v-for="r in rows"
          :key="r.turn.id"
          class="prh-row flex h-[30px] items-center gap-2 pr-3.5"
          :style="{ paddingLeft: `${railWidth + 2}px` }"
          :data-left="!r.onPath || undefined"
        >
          <PromptHistoryMark class="prh-fade" :seed="`${agent.id}:${r.turn.id}`" :color="markColor(r.index)" :working="r.turn.status === 'writing'" />

          <form
            v-if="box?.id === r.turn.id"
            class="prh-edit -ml-1.5 -mr-1 flex h-[26px] min-w-0 flex-1 items-center gap-1 pr-[3px] pl-1.5"
            @submit.prevent="send"
          >
            <input
              ref="inputEl"
              :value="box.text"
              :readonly="!editing"
              aria-label="Edit the prompt"
              class="prh-input h-full min-w-0 flex-1 bg-transparent outline-none"
              @input="editing && (editing.text = ($event.target as HTMLInputElement).value)"
              @keydown="onInputKey"
              @blur="editing && !changed && closeBox(false)"
            >
            <button type="submit" class="prh-send" aria-label="Send as a new version" :aria-disabled="(editing && !changed) || undefined">
              <svg viewBox="0 0 12 12" width="12" height="12" fill="none" aria-hidden="true"><path d="M6 10V2.4M2.8 5.4 6 2.2l3.2 3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </form>

          <template v-else>
            <button
              type="button"
              class="prh-prompt prh-fade group -ml-1.5 inline-flex h-[26px] min-w-0 items-center gap-1.5 px-1.5"
              :data-row="r.index"
              :tabindex="r.index === activeRow ? 0 : -1"
              :title="r.turn.prompt"
              :aria-label="describe(r.turn, r.version, !r.onPath, r.onPath ? (onEdit ? 'edit' : '') : (onOpen ? 'open' : ''))"
              :aria-current="r.index === view.head ? 'step' : undefined"
              @click="activate(r.index)"
              @focus="focusRow = r.index"
            >
              <span class="prh-text truncate" :data-writing="r.turn.status === 'writing' || undefined" :data-empty="!r.turn.prompt.trim() || undefined">{{ r.turn.prompt.trim() || 'Empty prompt' }}</span>
              <span v-if="r.onPath ? onEdit : onOpen" class="prh-hint shrink-0" aria-hidden="true">
                <svg v-if="r.onPath" viewBox="0 0 12 12" width="12" height="12" fill="none"><path d="M7.6 2.3 9.7 4.4M2 10l.5-2.3 5.6-5.6a1 1 0 0 1 1.4 0l.7.7a1 1 0 0 1 0 1.4L4.6 9.8Z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
                <svg v-else viewBox="0 0 12 12" width="12" height="12" fill="none"><path d="M3 2.5v4.2c0 1.2 1 2.1 2.1 2.1H9.5M7.6 6.8 9.6 8.8l-2 2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </span>
            </button>

            <span class="prh-meta prh-fade ml-auto flex shrink-0 items-center gap-2.5 pl-1">
              <span v-if="r.version" class="prh-chip @max-[479px]:hidden" :title="`Version ${r.version}`">v{{ r.version }}</span>
              <span v-if="r.turn.status === 'failed'" class="prh-chip" data-tone="failed">Failed</span>
              <span v-else-if="r.turn.status === 'stopped'" class="prh-chip">Stopped</span>
              <span
                v-if="r.turn.files?.length"
                class="prh-tag"
                :data-writing="r.turn.status === 'writing' || undefined"
                :title="r.turn.files.map(f => f.replace(/\/$/, '')).join('\n')"
              >
                <span class="flex gap-0.5">
                  <span v-for="(f, k) in r.turn.files.slice(0, 3)" :key="k" class="grid size-3.5 place-items-center">
                    <UIcon v-if="iconFor(f)" :name="iconFor(f)!" class="size-3.5" />
                    <svg v-else-if="fileKind(f) === 'folder'" viewBox="0 0 16 13" width="14" height="11.4" aria-hidden="true">
                      <defs>
                        <linearGradient :id="`${id}-fb`" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3e9fdf" /><stop offset="1" stop-color="#2b88d2" /></linearGradient>
                        <linearGradient :id="`${id}-ff`" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#74c9f9" /><stop offset="1" stop-color="#5bb6ee" /></linearGradient>
                      </defs>
                      <path d="M1.6 0h3.8c.55 0 .9.15 1.3.5l.75.65c.3.25.6.35 1 .35h5.95A1.6 1.6 0 0 1 16 3.1v8.3a1.6 1.6 0 0 1-1.6 1.6H1.6A1.6 1.6 0 0 1 0 11.4V1.6A1.6 1.6 0 0 1 1.6 0Z" :fill="`url(#${id}-fb)`" />
                      <rect y="2.5" width="16" height="10.5" rx="1.6" :fill="`url(#${id}-ff)`" />
                      <rect x=".3" y="2.65" width="15.4" height=".4" rx=".2" fill="#fff" opacity=".28" />
                      <rect y="10.6" width="16" height=".35" fill="#fff" opacity=".22" />
                      <rect y="11.4" width="16" height=".35" fill="#fff" opacity=".16" />
                    </svg>
                    <span v-else-if="fileKind(f) === 'pdf'" class="prh-pdf"><UIcon name="i-simple-icons-adobeacrobatreader" /></span>
                    <svg v-else viewBox="0 0 12 14" width="12" height="14" fill="none" aria-hidden="true">
                      <path d="M2 .5h5.2L11 4.3v8a1.2 1.2 0 0 1-1.2 1.2H2A1.2 1.2 0 0 1 .8 12.3V1.7A1.2 1.2 0 0 1 2 .5Z" class="prh-page" />
                      <path d="M7 .7v2.9c0 .5.4.9.9.9h2.9" class="prh-page-fold" />
                    </svg>
                  </span>
                </span>
                <span class="flex min-w-0 @max-[479px]:hidden">
                  <span class="max-w-[120px] truncate">{{ splitName(r.turn.files[0]!)[0] }}</span>
                  <span class="shrink-0">{{ splitName(r.turn.files[0]!)[1] }}</span>
                </span>
                <span v-if="r.turn.files.length > 1" class="prh-plus">+{{ r.turn.files.length - 1 }}</span>
              </span>
              <span v-if="r.turn.cost != null && Number.isFinite(r.turn.cost)" class="prh-cost w-9 text-right tabular-nums @max-[479px]:hidden">{{ formatCost(r.turn.cost) }}</span>
            </span>
          </template>
        </li>
      </ol>
    </div>
  </div>
</template>

<style>
.prh {
  --prh-focus: rgb(0 96 226 / 0.7);
  --prh-bg: #fff;
  --prh-text: rgb(0 0 0 / 0.88);
  --prh-strong: #000;
  --prh-soft: rgb(0 0 0 / 0.61);
  --prh-muted: rgb(0 0 0 / 0.45);
  --prh-faint: rgb(0 0 0 / 0.27);
  --prh-fill: rgb(0 0 0 / 0.043);
  --prh-chip-bg: rgb(0 0 0 / 0.05);
  --prh-tag-bg: rgb(245 245 245);
  --prh-line: rgb(0 0 0 / 0.12);
  --prh-link: rgb(131 199 254);
  --prh-head: rgb(0 112 214);
  --prh-dim: 0.5;
  --prh-send: #000;
  --prh-send-text: #fff;
  --prh-red: rgb(214 45 45);
  --prh-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --prh-m1: rgb(0 96 226 / 0.78);
  --prh-m2: rgb(166 81 240);
  --prh-m3: rgb(19 179 160);
  --prh-m4: rgb(242 138 46);
  --prh-m5: rgb(238 62 158);
  --prh-m6: rgb(95 200 138);
  --prh-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  font-size: 13px;
  line-height: 20px;
  color: var(--prh-soft);
}
:is(.dark, [data-theme='dark']) .prh {
  --prh-focus: rgb(77 141 255 / 0.8);
  --prh-bg: rgb(28 28 31);
  --prh-text: rgb(255 255 255 / 0.9);
  --prh-strong: #fff;
  --prh-soft: rgb(255 255 255 / 0.62);
  --prh-muted: rgb(255 255 255 / 0.45);
  --prh-faint: rgb(255 255 255 / 0.28);
  --prh-fill: rgb(255 255 255 / 0.06);
  --prh-chip-bg: rgb(255 255 255 / 0.07);
  --prh-tag-bg: rgb(42 42 44);
  --prh-line: rgb(255 255 255 / 0.16);
  --prh-link: rgb(1 144 254);
  --prh-head: rgb(79 176 254);
  --prh-send: #fff;
  --prh-send-text: #000;
  --prh-red: rgb(248 113 113);
  --prh-m1: rgb(77 141 255 / 0.85);
  --prh-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
}

.prh-card { background: var(--prh-bg); border-radius: 12px; box-shadow: var(--prh-shadow); }
.prh-icon { color: var(--prh-muted); }
.prh-title { font-weight: 500; color: var(--prh-strong); }
.prh-muted { color: var(--prh-muted); }
.prh-small { font-size: 12px; line-height: 16px; color: var(--prh-muted); }
.prh-list { transition: height 0.24s var(--prh-ease); scrollbar-width: thin; }

.prh-link { fill: none; stroke: var(--prh-line); stroke-width: 1.5px; transition: stroke 0.24s; }
.prh-link[data-on] { stroke: var(--prh-link); }
.prh-link[data-anim] { stroke-dasharray: 1; animation: prh-draw 0.26s var(--prh-ease) backwards; }
.prh-link[data-anim][data-branch] { animation-duration: 0.46s; }
.prh-dot {
  fill: var(--prh-bg); stroke: var(--prh-line); stroke-width: 1.5px;
  transform-box: fill-box; transform-origin: center;
  transition: fill 0.24s, stroke 0.24s, r 0.24s var(--prh-ease);
  animation: prh-pop 0.2s var(--prh-ease) backwards;
}
.prh-dot[data-on] { fill: var(--prh-link); stroke: var(--prh-bg); }
.prh-dot[data-head] { fill: var(--prh-head); }

.prh-row { color: var(--prh-text); transition: padding-left 0.26s var(--prh-ease); animation: prh-rise 0.22s var(--prh-ease) backwards; }
.prh-fade { transition: opacity 0.24s; }
.prh-row[data-left] .prh-fade { opacity: var(--prh-dim); }

.prh-prompt { border-radius: 7px; outline: none; cursor: pointer; transition: background-color 0.15s; }
.prh-prompt:hover, .prh-prompt:focus-visible { background: var(--prh-fill); }
.prh-prompt:focus-visible { outline: 2px solid var(--prh-focus); outline-offset: 2px; }
.prh-text { font-weight: 500; color: var(--prh-text); }
.prh-text[data-empty] { font-weight: 400; font-style: italic; color: var(--prh-muted); }
.prh-text[data-writing] {
  color: transparent;
  background: linear-gradient(90deg, var(--prh-muted) 0%, var(--prh-muted) 35%, var(--prh-text) 50%, var(--prh-muted) 65%, var(--prh-muted) 100%) 0 0 / 300% 100%;
  -webkit-background-clip: text; background-clip: text;
  animation: prh-shimmer 1.6s linear infinite;
}
.prh-hint { color: var(--prh-muted); opacity: 0; transform: translateX(-3px); transition: opacity 0.15s, transform 0.15s; }
.prh-prompt:hover .prh-hint, .prh-prompt:focus-visible .prh-hint { opacity: 1; transform: none; }

.prh-meta { font-size: 12px; line-height: 16px; color: var(--prh-muted); }
.prh-chip {
  font-size: 11px; line-height: 18px; font-weight: 500; padding: 0 6px; margin-right: -4px; border-radius: 5px;
  color: var(--prh-soft); background: var(--prh-chip-bg); font-variant-numeric: tabular-nums;
  animation: prh-blur-in 0.32s var(--prh-ease) 0.16s backwards;
}
.prh-chip[data-tone='failed'] { color: var(--prh-red); background: color-mix(in srgb, var(--prh-red) 10%, transparent); }
.prh-tag {
  position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 5px; height: 22px; min-width: 0; padding: 0 7px 0 3px;
  border-radius: 6px; font-weight: 500; color: var(--prh-soft); background: var(--prh-tag-bg);
  animation: prh-blur-in 0.32s var(--prh-ease) backwards;
}
.prh-tag[data-writing]::after {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.55) 50%, transparent 70%) -100% 0 / 200% 100% no-repeat;
  animation: prh-sweep 1.4s ease-in-out infinite;
}
:is(.dark, [data-theme='dark']) .prh-tag[data-writing]::after { background-image: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.12) 50%, transparent 70%); }
.prh-plus, .prh-cost { color: var(--prh-faint); }
.prh-pdf { display: grid; place-items: center; width: 11.7px; height: 11.7px; border-radius: 2.9px; background: #b30b00; color: #fff; font-size: 6.5px; }
.prh-page { fill: var(--prh-bg); stroke: var(--prh-muted); stroke-width: 1; }
.prh-page-fold { stroke: var(--prh-muted); stroke-width: 1; }

.prh-edit {
  border-radius: 7px; background: var(--prh-fill);
  box-shadow: inset 0 0 0 0.5px transparent; transition: box-shadow 0.15s, background-color 0.15s;
  animation: prh-blur-in 0.2s var(--prh-ease) backwards;
}
.prh-edit:focus-within { box-shadow: inset 0 0 0 0.5px var(--prh-line); }
.prh-input { font-weight: 500; color: var(--prh-text); }
.prh-send {
  display: grid; place-items: center; width: 20px; height: 20px; flex-shrink: 0; border-radius: 5px;
  color: var(--prh-send-text); background: var(--prh-send); outline: none; cursor: pointer;
  transition: opacity 0.15s, transform 0.15s;
}
.prh-send:active { transform: scale(0.94); }
.prh-send[aria-disabled] { opacity: 0.25; cursor: default; }
.prh-send:focus-visible { outline: 2px solid var(--prh-focus); outline-offset: 2px; }

@keyframes prh-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes prh-pop { from { transform: scale(0.4); } }
@keyframes prh-rise { from { opacity: 0; transform: translateY(4px); } }
@keyframes prh-blur-in { from { opacity: 0; filter: blur(4px); } }
@keyframes prh-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes prh-sweep { to { background-position: 200% 0; } }

@media (prefers-reduced-motion: reduce) {
  .prh *, .prh *::after { transition: none !important; animation: none !important; }
  .prh-text[data-writing] { color: var(--prh-muted); background: none; }
}
</style>
