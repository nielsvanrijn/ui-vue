<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import Wireframe from '../inbox/Wireframe.vue'
import type { InboxWireframe } from '../inbox/inbox'
import type { ThreadAnswer, ThreadDecision, ThreadLabels } from './thread'

const props = defineProps<{
  decision: ThreadDecision
  index: number
  total: number
  labels: ThreadLabels
}>()

const emit = defineEmits<{
  /** `label` is what shows as your answer; `keyboard` when it came from a key */
  decide: [answer: ThreadAnswer, label: string, keyboard: boolean]
  later: []
  page: [delta: number]
}>()

const qid = useId()
const kind = computed(() => props.decision.kind ?? (props.decision.facts ? 'approval' : props.decision.options?.some(o => o.wireframe) ? 'pick' : 'decision'))

interface Row { id: string, title: string, summary?: string, recommended?: boolean, wireframe?: InboxWireframe, answer: ThreadAnswer }
const rows = computed<Row[]>(() => {
  if (kind.value === 'approval') {
    return [
      { id: 'approve', title: props.labels.approve, answer: 'approve' },
      { id: 'decline', title: props.labels.decline, answer: 'decline' },
    ]
  }
  return (props.decision.options ?? []).slice(0, 5).map(o => ({ ...o, answer: { option: o.id } }))
})

const active = ref(0)
const own = ref('')
const root = useTemplateRef<HTMLElement>('root')
const ownInput = useTemplateRef<HTMLInputElement>('ownInput')
watch(() => props.decision.id, () => {
  active.value = 0
  own.value = ''
})

function rowEls() {
  return [...(root.value?.querySelectorAll<HTMLElement>('[data-ath-row]') ?? [])]
}
function focusRow(i: number) {
  active.value = Math.max(0, Math.min(rows.value.length - 1, i))
  nextTick(() => rowEls()[active.value]?.focus())
}

function answer(i: number, keyboard = false) {
  const r = rows.value[i]
  if (!r) return
  emit('decide', r.answer, r.title, keyboard)
}
function sendOwn(keyboard = false) {
  const text = own.value.trim()
  if (!text) return
  emit('decide', { text }, text, keyboard)
}

/** A number key: rows 1–n, the one after the last goes to "Something else…" */
function key(n: number) {
  if (n <= rows.value.length) answer(n - 1, true)
  else if (n === rows.value.length + 1) ownInput.value?.focus()
}

function onRowKey(e: KeyboardEvent, i: number) {
  const tiles = kind.value === 'pick'
  const prev = tiles ? ['ArrowLeft', 'ArrowUp'] : ['ArrowUp']
  const next = tiles ? ['ArrowRight', 'ArrowDown'] : ['ArrowDown']
  if (prev.includes(e.key)) focusRow(i - 1)
  else if (next.includes(e.key)) {
    if (i === rows.value.length - 1) ownInput.value?.focus()
    else focusRow(i + 1)
  }
  else if (e.key === 'Home') focusRow(0)
  else if (e.key === 'End') focusRow(rows.value.length - 1)
  else if (e.key === 'Enter' || e.key === ' ') answer(i, true)
  else return
  e.preventDefault()
}
function onOwnKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault()
    sendOwn(true)
  }
  else if (e.key === 'ArrowUp' && !own.value) {
    e.preventDefault()
    focusRow(rows.value.length - 1)
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('later')
  }
}

defineExpose({ key, focus: () => focusRow(active.value) })
</script>

<template>
  <div ref="root" class="ath-dock" role="group" :aria-labelledby="qid" @keydown="onKey">
    <div class="ath-dock-head">
      <span class="ath-badge">{{ labels.needsYou }}</span>
      <span class="ath-dock-task" dir="auto">{{ decision.task }}</span>
      <span class="ml-auto flex items-center gap-1">
        <span v-if="total > 1" class="ath-dock-pager">
          <button type="button" class="ath-dock-page" aria-label="Previous decision" @click="emit('page', -1)">
            <UIcon name="i-hugeicons-arrow-left-01" class="size-3.5" />
          </button>
          <span class="ath-num" aria-live="polite">{{ index + 1 }} of {{ total }}</span>
          <button type="button" class="ath-dock-page" aria-label="Next decision" @click="emit('page', 1)">
            <UIcon name="i-hugeicons-arrow-right-01" class="size-3.5" />
          </button>
        </span>
        <button type="button" class="ath-link" aria-keyshortcuts="Escape" @click="emit('later')">{{ labels.later }}</button>
      </span>
    </div>
    <p :id="qid" class="ath-dock-q" dir="auto">
      {{ decision.question }}
    </p>

    <dl v-if="kind === 'approval' && decision.facts?.length" class="ath-dock-facts">
      <template v-for="f in decision.facts" :key="f.label">
        <dt>{{ f.label }}</dt>
        <dd dir="auto">
          {{ f.value }}
        </dd>
      </template>
    </dl>

    <div class="ath-dock-rows" :data-tiles="kind === 'pick' || undefined" role="listbox" :aria-labelledby="qid" :aria-orientation="kind === 'pick' ? 'horizontal' : 'vertical'">
      <button
        v-for="(r, i) in rows"
        :key="r.id"
        type="button"
        role="option"
        class="ath-opt"
        data-ath-row
        :aria-selected="active === i"
        :aria-keyshortcuts="String(i + 1)"
        :tabindex="active === i ? 0 : -1"
        @click="answer(i)"
        @focus="active = i"
        @keydown="onRowKey($event, i)"
      >
        <span v-if="kind === 'pick'" class="ath-tile" aria-hidden="true">
          <span class="ath-tile-screen"><Wireframe :kind="r.wireframe ?? 'illustration'" /></span>
          <span v-if="r.recommended" class="ath-tag absolute top-1.5 right-1.5">{{ labels.recommended }}</span>
        </span>
        <span class="ath-opt-row">
          <span class="ath-opt-num ath-num" aria-hidden="true">{{ i + 1 }}</span>
          <span class="ath-opt-text">
            <span class="ath-opt-title" dir="auto">{{ r.title }}</span>
            <span v-if="r.summary && kind !== 'pick'" class="ath-opt-summary" dir="auto">{{ r.summary }}</span>
          </span>
          <span v-if="r.recommended && kind !== 'pick'" class="ath-tag">{{ labels.recommended }}</span>
          <span v-if="r.recommended && kind === 'pick'" class="sr-only">, {{ labels.recommended }}</span>
        </span>
      </button>
    </div>

    <div class="ath-own">
      <span class="ath-opt-num ath-num" aria-hidden="true">{{ rows.length + 1 }}</span>
      <input
        ref="ownInput"
        v-model="own"
        class="ath-own-input"
        :placeholder="labels.somethingElse"
        :aria-label="`Your own answer: ${decision.question}`"
        :aria-keyshortcuts="String(rows.length + 1)"
        dir="auto"
        @keydown="onOwnKey"
      >
      <button type="button" class="ath-own-send" :data-on="own.trim() ? '' : undefined" aria-label="Send" :aria-disabled="!own.trim() || undefined" @click="sendOwn()">
        <UIcon name="i-hugeicons-arrow-up-02" class="size-3.5" />
      </button>
    </div>
  </div>
</template>

<style>
.ath-dock {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 8px;
  padding: 10px 8px 6px;
  border-radius: 16px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
  font-size: 13px;
}
.ath-dock-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 24px;
  padding: 0 4px;
}
.ath-badge {
  flex: none;
  padding: 0 6px;
  border-radius: 4px;
  background: rgba(242, 138, 46, 0.14);
  color: #b85f00;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
}
:where(.dark, [data-theme="dark"]) .ath-badge {
  background: rgba(251, 106, 0, 0.145);
  color: #ffb35c;
}
.ath-dock-task {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--as-muted);
  font-size: 12px;
}
.ath-dock-pager {
  display: flex;
  align-items: center;
  gap: 2px;
  color: var(--as-muted);
  font-size: 12px;
}
.ath-dock-page {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--as-muted);
}
.ath-dock-page:hover { background: var(--as-hover); color: var(--as-ink); }
.ath-link {
  display: flex;
  align-items: center;
  height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  color: var(--as-text);
  font-size: 12px;
  font-weight: 500;
}
.ath-link:hover { background: var(--as-hover); color: var(--as-ink); }
.ath-dock-q {
  margin: 0;
  padding: 0 4px;
  color: var(--as-ink);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.ath-dock-facts {
  display: grid;
  grid-template-columns: 64px 1fr;
  row-gap: 4px;
  margin: 2px 0 4px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--as-hover);
  font-size: 12.5px;
  line-height: 18px;
}
.ath-dock-facts dt { color: var(--as-muted); }
.ath-dock-facts dd { margin: 0; color: var(--as-ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ath-dock-rows {
  display: grid;
}
.ath-dock-rows[data-tiles] {
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  grid-auto-flow: column;
  gap: 8px;
  margin: 0 -4px 4px;
}
.ath-opt {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 4px 8px 4px 4px;
  border-radius: 8px;
  text-align: start;
  cursor: pointer;
  transition: background-color 150ms;
}
.ath-opt:hover,
.ath-opt:focus-visible {
  background: var(--as-hover);
}
.ath-dock-rows[data-tiles] .ath-opt {
  gap: 6px;
  padding: 0 0 2px;
}
.ath-dock-rows[data-tiles] .ath-opt:hover { background: none; }
.ath-tile {
  position: relative;
  display: grid;
  place-items: center;
  height: 92px;
  border-radius: 8px;
  background: var(--as-chip);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
  transition: box-shadow 150ms, background-color 150ms;
}
.ath-opt:hover .ath-tile { background: var(--as-chip-hover); }
.ath-tile-screen {
  display: block;
  width: 120px;
  height: 80px;
  border-radius: 6px;
  background: var(--as-main);
}
.ath-opt-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
}
.ath-dock-rows[data-tiles] .ath-opt-row { min-height: 22px; padding-left: 2px; }
.ath-opt-num {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
}
.ath-opt-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.ath-opt-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--as-ink);
  font-weight: 500;
  line-height: 20px;
}
.ath-opt-summary {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.ath-tag {
  flex: none;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
}
.ath-dock-rows[data-tiles] .ath-tag { background: var(--as-card); }
.ath-own {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 2px 4px;
  border-radius: 8px;
}
.ath-own-input {
  flex: 1;
  min-width: 0;
  height: 28px;
  background: transparent;
  color: var(--as-ink);
  font-size: 13px;
  outline: none;
}
.ath-own-input::placeholder { color: var(--as-faint); }
.ath-own-input:focus-visible { outline: none; box-shadow: none; }
.ath-own-send {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: var(--as-chip);
  color: var(--as-faint);
  opacity: 0;
  transition: opacity 150ms, background-color 150ms;
}
.ath-own-send[data-on] {
  opacity: 1;
  background: var(--as-strong);
  color: var(--as-main);
}
.ath-own:focus-within .ath-own-send { opacity: 1; }
</style>
