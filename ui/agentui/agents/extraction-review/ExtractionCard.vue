<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import ExtractionMark from './ExtractionMark.vue'
import SourceLogo from './SourceLogo.vue'
import { display, kindOf, type FailureReason, type ReviewDoc, type ReviewField, type ReviewModel } from './extraction'

const props = defineProps<{
  doc: ReviewDoc
  field: ReviewField | null
  model: ReviewModel
  reasons: FailureReason[]
  /** Saved as a failure case */
  flagged: boolean
  confirmed: boolean
}>()
const emit = defineEmits<{
  save: [o: { right: string, reason: FailureReason, lesson: string }]
  confirm: []
}>()

const id = useId()
const kind = computed(() => (props.field ? kindOf(props.field, props.doc.text) : 'empty'))
const value = computed(() => display(props.field?.value))
const sourceName = computed(() => (kind.value === 'lookup' ? props.field?.from?.source : props.doc.source?.name) ?? 'the input')

// The form replaces the card's content in place
const form = ref(false)
const right = ref('')
const reasonIndex = ref(0)
const wrongBtn = ref<HTMLButtonElement>()
const rightInput = ref<HTMLInputElement>()
const reasonEls = ref<HTMLButtonElement[]>([])
watch(() => [props.field?.id, props.doc.id], () => (form.value = false))

function openForm() {
  right.value = ''
  reasonIndex.value = 0
  form.value = true
  nextTick(() => rightInput.value?.focus())
}
function closeForm() {
  form.value = false
  nextTick(() => wrongBtn.value?.focus())
}
const reason = computed(() => props.reasons[reasonIndex.value] ?? props.reasons[0]!)
const lesson = computed(() => (props.field ? reason.value.lesson(props.field.label, sourceName.value) : ''))
function save() {
  if (!reason.value) return
  emit('save', { right: right.value.trim(), reason: reason.value, lesson: lesson.value })
  form.value = false
}
function onReasonKey(e: KeyboardEvent, i: number) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  e.preventDefault()
  const n = props.reasons.length
  reasonIndex.value = (i + step + n) % n
  nextTick(() => reasonEls.value[reasonIndex.value]?.focus())
}

const badge = computed(() => {
  if (props.flagged) return { label: 'Marked wrong', class: 'erv-tag--red' }
  if (kind.value === 'lookup') return { label: 'Looked up', class: 'erv-tag--blue' }
  if (kind.value === 'input') return { label: 'From input', class: '' }
  return { label: 'Not in input', class: '' }
})
const announce = computed(() => (props.field ? `${props.field.label}: ${kind.value === 'empty' ? 'not in input' : value.value}, ${badge.value.label.toLowerCase()}` : ''))

defineExpose({ focusWrong: () => wrongBtn.value?.focus() })
</script>

<template>
  <div class="p-3" @keydown.esc="form && ($event.preventDefault(), closeForm())">
    <span class="sr-only" aria-live="polite">{{ announce }}</span>
    <div v-if="field" :key="`${doc.id}-${field.id}-${form}`" class="erv-swap">
      <div class="flex min-w-0 items-center gap-1.5">
        <code class="erv-key min-w-0 text-(--erv-t1)!" :title="field.label">{{ field.label }}</code>
        <span class="erv-type min-w-0 flex-1 truncate">{{ field.type }}</span>
        <span class="erv-tag" :class="badge.class">{{ badge.label }}</span>
      </div>

      <p
        class="m-0 mt-2.5 mb-3.5 truncate text-[18px] leading-6 font-medium tracking-[-0.18px]"
        :class="kind === 'empty' || flagged ? 'text-(--erv-t4)' : 'text-(--erv-hi)'"
        :title="value"
      >
        <span :class="flagged && 'line-through'">{{ kind === 'empty' ? 'Empty' : value }}</span>
      </p>

      <form v-if="form" class="grid" @submit.prevent="save">
        <label class="grid">
          <span class="erv-label mb-1.5">Right value</span>
          <input
            ref="rightInput"
            v-model="right"
            :placeholder="value"
            class="erv-input"
          >
        </label>
        <span :id="`${id}-why`" class="erv-label mt-2.5 mb-1.5">What went wrong</span>
        <div role="radiogroup" :aria-labelledby="`${id}-why`" class="flex flex-wrap gap-1">
          <button
            v-for="(r, i) in reasons"
            :key="r.label"
            ref="reasonEls"
            type="button"
            role="radio"
            :aria-checked="i === reasonIndex"
            :tabindex="i === reasonIndex ? 0 : -1"
            class="erv-chip"
            @click="reasonIndex = i"
            @keydown="onReasonKey($event, i)"
          >
            {{ r.label }}
          </button>
        </div>
        <p class="erv-paper m-0 mt-3 flex items-start gap-2 px-2.5 py-2 text-[12px] leading-[17px]">
          <ExtractionMark :id="model.id" :size="16" class="mt-px" />
          <span>{{ lesson }}</span>
        </p>
        <div class="mt-3 flex justify-end gap-1.5">
          <button type="button" class="erv-btn" @click="closeForm">
            Cancel
          </button>
          <button type="submit" class="erv-btn erv-btn--primary">
            Save as failure case
          </button>
        </div>
      </form>

      <template v-else>
        <p class="erv-label m-0 mb-1.5">Where it came from</p>
        <p v-if="kind === 'empty'" class="m-0 text-[12px] leading-[18px]">
          Not in the input and not looked up – left empty instead of guessed.
        </p>
        <ol v-else class="erv-trail erv-paper m-0 grid list-none gap-2 p-2.5 text-[12px] leading-[18px]">
          <template v-if="kind === 'input'">
            <li>
              <span class="erv-tile"><SourceLogo v-if="doc.source" v-bind="doc.source" :size="12" /></span>
              <span class="truncate" :title="doc.title"><b>{{ doc.source?.name ?? 'Input' }}</b> · {{ doc.title }}</span>
            </li>
            <li>
              <span class="erv-tile erv-tile--quote">“</span>
              <q class="truncate text-(--erv-t1) before:content-none after:content-none" :title="field.quote">{{ field.quote }}</q>
            </li>
          </template>
          <template v-else>
            <li>
              <span class="erv-tile"><ExtractionMark :id="model.id" :size="16" /></span>
              <span class="truncate"><b>{{ model.name }}</b> looked it up</span>
            </li>
            <li v-if="field.from?.call">
              <span class="erv-tile"><UIcon name="i-lucide-code" class="size-3" /></span>
              <code class="truncate erv-mono text-[11px] text-(--erv-t1)" :title="field.from.call">{{ field.from.call }}</code>
            </li>
            <li>
              <span class="erv-tile"><SourceLogo :name="field.from!.source" :icon="field.from!.icon" :color="field.from!.color" :solid="field.from!.solid" :size="12" /></span>
              <span class="truncate" :title="field.from?.record"><b>{{ field.from!.source }}</b> returned {{ field.from?.record ?? value }}</span>
            </li>
          </template>
        </ol>

        <div v-if="kind !== 'empty'" class="mt-3">
          <div v-if="flagged" class="erv-note erv-note--red">
            <UIcon name="i-lucide-flag" class="size-3.5" /> Saved as a failure case
          </div>
          <div v-else-if="confirmed" class="erv-note erv-note--green">
            <UIcon name="i-lucide-check" class="size-3.5" /> Looks right
          </div>
          <div v-else class="grid grid-cols-2 gap-1.5">
            <button type="button" class="erv-btn" @click="emit('confirm')">
              <UIcon name="i-lucide-check" class="size-3.5 text-(--erv-t3)" /> Looks right
            </button>
            <button ref="wrongBtn" type="button" class="erv-btn" @click="openForm">
              <UIcon name="i-lucide-flag" class="size-3.5 text-(--erv-t3)" /> Mark as wrong
            </button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style>
.erv-label { font-size: 11.5px; line-height: 16px; color: var(--erv-t3); }
.erv-trail li { display: flex; align-items: center; gap: 8px; min-width: 0; }
.erv-trail b { font-weight: 500; color: var(--erv-hi); }
.erv-tile--quote { padding-top: 5px; font-size: 15px; line-height: 15px; }
.erv-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 28px; padding: 0 10px; border-radius: 7px;
  font-size: 12px; line-height: 20px; font-weight: 500; color: var(--erv-t1);
  background: var(--erv-card); box-shadow: var(--erv-shadow);
  outline: none; transition: background-color 150ms;
}
.erv-btn:hover { background: color-mix(in srgb, var(--erv-fill), var(--erv-card)); }
.erv-btn:focus-visible { box-shadow: 0 0 0 2px color-mix(in oklab, #3b82f6 50%, transparent); }
.erv-btn--primary, .erv-btn--primary:hover { color: #fff; background: #171717; box-shadow: none; }
.dark .erv-btn--primary { color: #111113; background: #ededed; }
.dark .erv-btn--primary:hover { background: #fff; }
.erv-note {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  height: 28px; border-radius: 7px; font-size: 12px; font-weight: 500;
}
.erv-note--red { color: var(--erv-red); background: var(--erv-red-bg); }
.erv-note--green { color: var(--erv-green); background: var(--erv-green-bg); }
.erv-chip {
  height: 26px; padding: 0 8px; border-radius: 6px;
  font-size: 12px; line-height: 26px; color: var(--erv-t2); background: var(--erv-fill); outline: none;
}
.erv-chip:hover { color: var(--erv-t1); }
.erv-chip[aria-checked='true'] { color: var(--erv-hi); background: var(--erv-card); box-shadow: var(--erv-shadow), inset 0 0 0 1px var(--erv-ring-strong); }
.erv-chip:focus-visible { box-shadow: 0 0 0 2px color-mix(in oklab, #3b82f6 50%, transparent); }
.erv-input {
  height: 32px; width: 100%; padding: 0 10px; border-radius: 7px;
  font-size: 13px; line-height: 20px; color: var(--erv-t1); background: var(--erv-card);
  box-shadow: inset 0 0 0 1px var(--erv-dash); outline: none; transition: box-shadow 150ms;
}
.erv-input:focus { box-shadow: inset 0 0 0 1px var(--erv-ring-strong); }
.erv-input::placeholder { text-decoration: line-through; color: var(--erv-t4); }
.erv-swap { animation: erv-swap 380ms cubic-bezier(0.25, 0.46, 0.45, 0.94); }
@keyframes erv-swap { from { opacity: 0; filter: blur(6px); transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) {
  .erv-swap { animation: none; }
}
</style>
