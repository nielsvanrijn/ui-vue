<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import type { DecisionAnswer, DecisionItem } from './decisions'

const props = defineProps<{
  item: DecisionItem
  /** The answer just given, while the button shows what happened */
  sent?: DecisionAnswer['verdict']
}>()
const note = defineModel<string>('note', { required: true })
const emit = defineEmits<{ answer: [verdict: DecisionAnswer['verdict']] }>()

const field = useTemplateRef<HTMLTextAreaElement>('field')
defineExpose({ focus: () => field.value?.focus() })

const wrote = computed(() => !!note.value.trim())
const second = computed(() => (wrote.value ? 'changes' : 'secondary'))
const CHANGES = { label: 'Ask for changes', done: 'Asked' }
const secondWord = computed(() => {
  if (props.sent === 'changes') return CHANGES.done
  if (props.sent === 'secondary') return props.item.secondary.done
  return wrote.value ? CHANGES.label : props.item.secondary.label
})
// Every word a button can show sits in it from the start, so its width never changes
const secondWords = computed(() => [...new Set([props.item.secondary.label, props.item.secondary.done, CHANGES.label, CHANGES.done])])

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.repeat) return
  // On touch devices Return is a new line and the button sends
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) return
  e.preventDefault()
  if (wrote.value) emit('answer', 'changes')
}
</script>

<template>
  <div class="dcs-card dcs-answer rounded-[14px] pt-3 pr-2 pb-2 pl-2" :data-sent="sent">
    <div class="dcs-grow dcs-note mx-1.5 grid text-[13px]/5" :data-text="`${note}\n`">
      <textarea
        ref="field"
        v-model="note"
        class="dcs-note-field resize-none bg-transparent text-(--as-ink) outline-none"
        rows="1"
        dir="auto"
        placeholder="What should be different?"
        aria-label="Your own words"
        aria-keyshortcuts="R"
        :readonly="!!sent"
        @keydown="onKey"
      />
    </div>
    <div class="dcs-actions mt-2 flex justify-end gap-1.5">
      <button
        type="button"
        class="dcs-btn dcs-btn2 dcs-ring"
        :data-on="sent && sent !== 'primary' || undefined"
        :data-off="sent === 'primary' || undefined"
        :aria-disabled="!!sent || undefined"
        :title="`${secondWord} (D)`"
        :aria-label="secondWord"
        aria-keyshortcuts="D"
        @click="!sent && emit('answer', second)"
      >
        <span v-for="w in secondWords" :key="w" class="dcs-word" :data-shown="w === secondWord || undefined" aria-hidden="true">{{ w }}</span>
      </button>
      <button
        type="button"
        class="dcs-btn dcs-btn1 dcs-ring"
        :data-on="sent === 'primary' || undefined"
        :data-off="sent && sent !== 'primary' || undefined"
        :aria-disabled="!!sent || undefined"
        :title="`${item.primary.label} (A)`"
        :aria-label="sent === 'primary' ? item.primary.done : item.primary.label"
        aria-keyshortcuts="A"
        @click="!sent && emit('answer', 'primary')"
      >
        <span class="dcs-word" :data-shown="sent !== 'primary' || undefined" aria-hidden="true">{{ item.primary.label }}</span>
        <span class="dcs-word flex items-center gap-[5px]" :data-shown="sent === 'primary' || undefined" aria-hidden="true">
          <svg viewBox="0 0 14 14" class="dcs-tick size-3.5 shrink-0"><path d="M2.8 7.5 5.7 10.3 11.3 4" pathLength="1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>{{ item.primary.done }}
        </span>
      </button>
    </div>
  </div>
</template>

<style>
.dcs-note > *, .dcs-note::after { max-height: 160px; }
.dcs-note::after { overflow: hidden; }
.dcs-note-field { overflow-y: auto; transition: opacity 200ms; }
.dcs-note-field::placeholder { color: var(--as-faint); }
.dcs-answer[data-sent] .dcs-note-field { opacity: 0.45; }
.dcs-btn { display: grid; place-items: center; height: 32px; padding: 0 12px; border-radius: 8px; font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background-color 140ms, opacity 200ms; }
.dcs-btn1 { background: var(--as-ink); color: var(--as-card); }
.dcs-btn1:hover { background: color-mix(in srgb, var(--as-ink) 88%, transparent); }
.dcs-btn2 { background: var(--as-chip); color: var(--as-ink); }
.dcs-btn2:hover { background: var(--as-chip-hover); }
.dcs-btn[data-off] { opacity: 0.45; }
.dcs-btn[aria-disabled] { cursor: default; }
.dcs-word { grid-area: 1 / 1; opacity: 0; filter: blur(3px); translate: 0 4px; transition: opacity 180ms, filter 180ms, translate 260ms var(--as-ease); }
.dcs-word[data-shown] { opacity: 1; filter: none; translate: 0; }
.dcs-tick path { stroke-dasharray: 1; stroke-dashoffset: 1; }
.dcs-word[data-shown] .dcs-tick path { stroke-dashoffset: 0; transition: stroke-dashoffset 280ms 80ms var(--as-ease); }
@container dcs (max-width: 679px) {
  .dcs-actions { display: grid; grid-template-columns: 1fr 1fr; }
}
@media (hover: none) and (pointer: coarse) {
  .dcs-btn { height: 44px; border-radius: 10px; }
  .dcs-note { font-size: 16px; line-height: 22px; }
  .dcs-note > *, .dcs-note::after { max-height: 176px; }
}
@media (prefers-reduced-motion: reduce) {
  .dcs-word, .dcs-word[data-shown] .dcs-tick path { filter: none; translate: 0; transition: none; }
}
</style>
