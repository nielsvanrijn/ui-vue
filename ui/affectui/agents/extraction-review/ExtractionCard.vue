<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import ExtractionMark from './ExtractionMark.vue'
import SourceLogo from './SourceLogo.vue'
import { display, kindOf, type FailureReason, type ReviewDoc, type ReviewField, type ReviewModel } from './extraction'

const props = defineProps<{
  doc: ReviewDoc
  field: ReviewField | null
  reading: boolean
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
  if (props.reading || !props.field) return { label: 'Reading…', class: 'bg-elevated text-muted' }
  if (props.flagged) return { label: 'Marked wrong', class: 'bg-red-500/10 text-red-600 dark:text-red-400' }
  if (kind.value === 'lookup') return { label: 'Looked up', class: 'bg-blue-500/10 text-blue-600 dark:text-blue-400' }
  if (kind.value === 'input') return { label: 'From input', class: 'bg-elevated text-muted' }
  return { label: 'Not in input', class: 'bg-elevated text-muted' }
})
const announce = computed(() => (props.field && !props.reading ? `${props.field.label}: ${kind.value === 'empty' ? 'not in input' : value.value}, ${badge.value.label.toLowerCase()}` : ''))

defineExpose({ focusWrong: () => wrongBtn.value?.focus() })
</script>

<template>
  <div class="p-3" @keydown.esc="form && ($event.preventDefault(), closeForm())">
    <span class="sr-only" aria-live="polite">{{ announce }}</span>
    <div class="flex min-w-0 items-center gap-2">
      <template v-if="field">
        <span class="inline-flex h-[22px] min-w-0 items-center truncate rounded-md bg-elevated px-2 font-mono text-[11px] text-highlighted" :title="field.label">{{ field.label }}</span>
        <span class="shrink-0 font-mono text-[10.5px] text-dimmed">{{ field.type }}</span>
      </template>
      <span class="ml-auto inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[11px] leading-[18px] font-medium" :class="badge.class">{{ badge.label }}</span>
    </div>

    <!-- Placeholders in their final size while the field is read -->
    <div v-if="reading || !field" class="erv-swap" aria-hidden="true">
      <div class="mt-4 h-5 w-28 rounded-md bg-elevated" />
      <div class="mt-5 h-3 w-24 rounded bg-elevated/70" />
      <div class="mt-2.5 grid gap-2.5 rounded-[10px] bg-elevated/50 p-2.5 ring ring-default">
        <div class="h-3.5 w-4/5 rounded bg-elevated" />
        <div class="h-3.5 w-3/5 rounded bg-elevated" />
      </div>
      <div class="mt-3 grid grid-cols-2 gap-2">
        <div class="h-8 rounded-lg bg-elevated/70" />
        <div class="h-8 rounded-lg bg-elevated/70" />
      </div>
    </div>

    <div v-else :key="`${doc.id}-${field.id}-${form}`" class="erv-swap">
      <p
        class="m-0 mt-3 truncate text-[18px] leading-6 font-medium tracking-[-0.18px]"
        :class="kind === 'empty' ? 'text-dimmed' : flagged ? 'text-dimmed line-through' : 'text-highlighted'"
        :title="value"
      >
        {{ kind === 'empty' ? 'Empty' : value }}
      </p>

      <form v-if="form" class="mt-3 grid gap-3" @submit.prevent="save">
        <label class="grid gap-1.5">
          <span class="text-[12px] text-muted">Right value</span>
          <input
            ref="rightInput"
            v-model="right"
            :placeholder="value"
            class="erv-input h-9 w-full rounded-lg bg-default px-3 text-sm text-highlighted ring ring-accented outline-none transition-shadow focus:ring-(--ui-border-inverted)/50"
          >
        </label>
        <div class="grid gap-1.5">
          <span :id="`${id}-why`" class="text-[12px] text-muted">What went wrong</span>
          <div role="radiogroup" :aria-labelledby="`${id}-why`" class="flex flex-wrap gap-1.5">
            <button
              v-for="(r, i) in reasons"
              :key="r.label"
              ref="reasonEls"
              type="button"
              role="radio"
              :aria-checked="i === reasonIndex"
              :tabindex="i === reasonIndex ? 0 : -1"
              class="h-7 rounded-md px-2.5 text-[12px] outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              :class="i === reasonIndex ? 'bg-default text-highlighted ring ring-(--ui-text-dimmed)' : 'bg-elevated text-muted hover:text-default'"
              @click="reasonIndex = i"
              @keydown="onReasonKey($event, i)"
            >
              {{ r.label }}
            </button>
          </div>
        </div>
        <div class="flex items-start gap-2.5 rounded-[10px] bg-elevated/50 p-2.5 text-[12px] text-toned ring ring-default">
          <ExtractionMark :id="model.id" :size="10" class="mt-1" />
          <span>{{ lesson }}</span>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" class="h-8 rounded-lg bg-default px-3 text-[12px] font-medium text-highlighted ring ring-default outline-none hover:bg-elevated/50 focus-visible:ring-2 focus-visible:ring-blue-500/50" @click="closeForm">
            Cancel
          </button>
          <button type="submit" class="h-8 rounded-lg bg-inverted px-3 text-[12px] font-medium text-inverted outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:ring-offset-1">
            Save as failure case
          </button>
        </div>
      </form>

      <template v-else>
        <p class="m-0 mt-3 text-[11.5px] leading-4 text-muted">Where it came from</p>
        <p v-if="kind === 'empty'" class="m-0 mt-1.5 text-[12px] text-toned">
          Not in the input and not looked up – left empty instead of guessed.
        </p>
        <ul v-else class="erv-trail relative m-0 mt-2 grid list-none gap-2 rounded-[10px] bg-elevated/50 p-2.5 text-[12px] leading-[18px] ring ring-default">
          <template v-if="kind === 'input'">
            <li class="relative flex min-w-0 items-center gap-2">
              <span class="erv-tile"><SourceLogo v-if="doc.source" v-bind="doc.source" :size="12" /></span>
              <span class="truncate text-muted" :title="doc.title"><b class="font-medium text-highlighted">{{ doc.source?.name ?? 'Input' }}</b> · {{ doc.title }}</span>
            </li>
            <li class="relative flex min-w-0 items-center gap-2">
              <span class="erv-tile font-serif text-sm text-dimmed">“</span>
              <span class="truncate text-highlighted" :title="field.quote">{{ field.quote }}</span>
            </li>
          </template>
          <template v-else>
            <li class="relative flex min-w-0 items-center gap-2">
              <span class="erv-tile"><ExtractionMark :id="model.id" :size="9" /></span>
              <span class="truncate text-muted"><b class="font-medium text-highlighted">{{ model.name }}</b> looked it up</span>
            </li>
            <li v-if="field.from?.call" class="relative flex min-w-0 items-center gap-2">
              <span class="erv-tile"><UIcon name="i-lucide-code" class="size-3 text-muted" /></span>
              <code class="truncate font-mono text-[11px] text-highlighted" :title="field.from.call">{{ field.from.call }}</code>
            </li>
            <li class="relative flex min-w-0 items-center gap-2">
              <span class="erv-tile"><SourceLogo :name="field.from!.source" :icon="field.from!.icon" :color="field.from!.color" :solid="field.from!.solid" :size="12" /></span>
              <span class="truncate text-muted" :title="field.from?.record"><b class="font-medium text-highlighted">{{ field.from!.source }}</b> returned {{ field.from?.record ?? value }}</span>
            </li>
          </template>
        </ul>

        <div v-if="kind !== 'empty'" class="mt-3">
          <div v-if="flagged" class="flex h-8 items-center justify-center gap-2 rounded-lg bg-red-500/10 text-[12px] font-medium text-red-600 dark:text-red-400">
            <UIcon name="i-lucide-flag" class="size-3.5" /> Saved as a failure case
          </div>
          <div v-else-if="confirmed" class="flex h-8 items-center justify-center gap-2 rounded-lg bg-green-500/10 text-[12px] font-medium text-green-700 dark:text-green-400">
            <UIcon name="i-lucide-check" class="size-3.5" /> Looks right
          </div>
          <div v-else class="grid grid-cols-2 gap-2">
            <button type="button" class="erv-btn" @click="emit('confirm')">
              <UIcon name="i-lucide-check" class="size-3.5 text-muted" /> Looks right
            </button>
            <button ref="wrongBtn" type="button" class="erv-btn" @click="openForm">
              <UIcon name="i-lucide-flag" class="size-3.5 text-muted" /> Mark as wrong
            </button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style>
.erv-tile {
  position: relative; z-index: 1;
  display: grid; place-items: center; flex-shrink: 0;
  width: 20px; height: 20px; border-radius: 6px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
}
.erv-trail::before {
  content: ''; position: absolute; left: 20px; top: 22px; bottom: 22px;
  width: 1px; background: var(--ui-border-accented);
}
.erv-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: 32px; border-radius: 8px;
  font-size: 12px; font-weight: 500; color: var(--ui-text-highlighted);
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  outline: none;
  transition: background-color 150ms;
}
.erv-btn:hover { background: color-mix(in oklab, var(--ui-bg-elevated) 50%, var(--ui-bg)); }
.erv-btn:focus-visible { box-shadow: 0 0 0 2px color-mix(in oklab, #3b82f6 50%, transparent); }
.erv-input::placeholder { text-decoration: line-through; color: var(--ui-text-dimmed); }
.erv-swap { animation: erv-swap 260ms ease-out; }
@keyframes erv-swap { from { opacity: 0; transform: translateY(2px); } }
@media (prefers-reduced-motion: reduce) {
  .erv-swap { animation: none; }
}
</style>
