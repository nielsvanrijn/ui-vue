<script setup lang="ts">
import { computed } from 'vue'
import ExtractionMark from './ExtractionMark.vue'
import SourceLogo from './SourceLogo.vue'
import { FIELD_COLORS, display, kindOf, segments, type ReviewDoc, type ReviewField, type ReviewModel } from './extraction'

const props = defineProps<{
  doc: ReviewDoc
  model: ReviewModel
  /** How many fields have filled */
  filled: number
  /** The field being read right now */
  reading: number | null
  selected: string | null
  /** A field pointed at – the rest fades */
  pointed: string | null
  /** Fields marked wrong, with the right value when one was given */
  flags: Record<string, { right?: string }>
}>()
const emit = defineEmits<{ select: [field: ReviewField], point: [id: string | null] }>()

const parts = computed(() => segments(props.doc.text, props.doc.fields))
const rows = computed(() => props.doc.fields.map((field, i) => {
  const kind = kindOf(field, props.doc.text)
  const filled = i < props.filled
  const source = kind === 'input' ? props.doc.source?.name ?? 'the input' : field.from?.source
  const value = display(field.value)
  return {
    field,
    i,
    kind,
    filled,
    reading: props.reading === i,
    color: FIELD_COLORS[i % FIELD_COLORS.length]!,
    label: `${field.label}: ${kind === 'empty' ? 'not in input' : `${value}, ${kind === 'input' ? 'from the input' : `looked up in ${source}`}`}${props.flags[field.id] ? ', marked wrong' : ''}`,
  }
}))
const found = computed(() => rows.value.filter(r => r.kind === 'input').length)
const done = computed(() => props.filled >= props.doc.fields.length)
const dim = (id: string) => !!props.pointed && props.pointed !== id
</script>

<template>
  <div class="erv-map flex items-center gap-12 @max-[639px]:flex-col @max-[639px]:items-stretch @max-[639px]:gap-3">
    <section data-erv-input class="min-w-0 flex-1 rounded-xl bg-default shadow-xs ring ring-default">
      <header class="flex items-center gap-2.5 px-3 pt-3 pb-2">
        <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-default ring ring-default">
          <SourceLogo v-if="doc.source" v-bind="doc.source" :size="16" />
          <UIcon v-else name="i-lucide-file-text" class="size-4 text-muted" />
        </span>
        <span class="min-w-0">
          <span class="block truncate text-[13px] leading-4 font-medium text-highlighted" :title="doc.source?.name ?? doc.title">{{ doc.source?.name ?? doc.title }}</span>
          <span class="block text-[12px] leading-4 text-muted">Input</span>
        </span>
      </header>
      <div class="mx-1.5 mb-1.5 rounded-[10px] bg-elevated/50 p-3.5 ring ring-default">
        <h4 class="m-0 truncate text-[12px] leading-[18px] font-medium text-highlighted" :title="doc.title">{{ doc.title }}</h4>
        <p v-if="doc.meta" class="m-0 mt-0.5 truncate text-[11px] leading-4 text-dimmed">{{ doc.meta }}</p>
        <p class="erv-text m-0 mt-3 max-h-60 overflow-auto text-[12px] leading-5 whitespace-pre-line text-toned" tabindex="-1">
          <template v-for="(s, k) in parts" :key="k">
            <span
              v-if="s.field"
              :data-erv-mark="s.field.id"
              class="erv-word rounded-[3px] box-decoration-clone"
              :class="[
                (s.index! < filled || reading === s.index) && FIELD_COLORS[s.index! % FIELD_COLORS.length]!.mark,
                reading === s.index && ['ring-1', FIELD_COLORS[s.index! % FIELD_COLORS.length]!.ring],
                (selected === s.field.id && s.index! < filled) && 'text-highlighted',
                dim(s.field.id) && 'opacity-40',
              ]"
              @pointerenter="s.index! < filled && emit('point', s.field.id)"
              @pointerleave="emit('point', null)"
            >{{ s.text }}</span>
            <template v-else>{{ s.text }}</template>
          </template>
        </p>
      </div>
    </section>

    <section data-erv-out class="w-[363px] shrink-0 rounded-xl bg-default shadow-xs ring ring-default @max-[639px]:w-auto">
      <header class="flex items-center gap-2.5 px-3 pt-3 pb-2">
        <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-default ring ring-default">
          <ExtractionMark :id="model.id" :working="!done" :size="12" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-[13px] leading-4 font-medium text-highlighted">{{ model.name }}</span>
          <span class="block truncate text-[12px] leading-4 text-muted">{{ model.subtitle ?? 'Typed output' }}</span>
        </span>
        <span
          class="inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[11px] leading-[18px] font-medium"
          :class="done ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' : 'bg-elevated text-muted'"
        >{{ done ? `${found}/${doc.fields.length} from input` : 'Reading…' }}</span>
      </header>
      <div class="mx-1.5 mb-1.5 rounded-[10px] bg-elevated/50 ring ring-default">
        <button
          v-for="r in rows"
          :key="r.field.id"
          type="button"
          :data-erv-field="r.field.id"
          :aria-pressed="selected === r.field.id"
          :aria-label="r.filled ? r.label : `${r.field.label}: reading`"
          :disabled="!r.filled && !r.reading"
          class="erv-row relative flex h-9 w-full items-center gap-2 rounded-lg px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 disabled:cursor-default"
          :class="[
            selected === r.field.id ? 'z-1 -mx-px w-[calc(100%+2px)] bg-default shadow-xs ring ring-default' : 'hover:bg-default/60',
            dim(r.field.id) && 'opacity-40',
          ]"
          @click="emit('select', r.field)"
          @pointerenter="r.filled && emit('point', r.field.id)"
          @pointerleave="emit('point', null)"
          @focus="r.filled && emit('point', r.field.id)"
          @blur="emit('point', null)"
        >
          <span
            class="inline-flex h-5 max-w-36 shrink-0 items-center truncate rounded-md px-2 font-mono text-[11px] leading-5 transition-colors duration-300"
            :class="r.filled && r.kind === 'input' ? r.color.chip : 'bg-elevated text-muted'"
            :title="r.field.label"
          >{{ r.field.label }}</span>
          <span class="shrink-0 font-mono text-[10.5px] text-dimmed @max-[420px]:hidden">{{ r.field.type }}</span>
          <template v-if="r.filled">
            <span
              v-if="r.kind !== 'empty'"
              class="erv-value ml-auto min-w-0 truncate text-[12px] leading-5 font-medium tabular-nums"
              :class="flags[r.field.id] ? 'text-dimmed line-through' : 'text-highlighted'"
              :title="display(r.field.value)"
            >{{ display(r.field.value) }}</span>
            <span v-if="flags[r.field.id]?.right" class="erv-value shrink-0 truncate text-[12px] leading-5 font-medium text-highlighted">{{ flags[r.field.id]!.right }}</span>
            <span
              v-if="r.kind === 'empty'"
              class="ml-auto inline-flex h-[22px] shrink-0 items-center rounded-md px-2 text-[11px] text-muted ring ring-default bg-default"
            >Not in input</span>
            <span
              v-else
              class="inline-flex h-[22px] w-[72px] shrink-0 items-center gap-1 rounded-md px-1 text-[11px]"
              :class="[
                flags[r.field.id] ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-default text-muted',
                !flags[r.field.id] && (r.kind === 'lookup' ? 'erv-dashed' : 'ring ring-default'),
              ]"
            >
              <SourceLogo v-if="r.kind === 'lookup'" :name="r.field.from!.source" :icon="r.field.from!.icon" :color="r.field.from!.color" :solid="r.field.from!.solid" :size="12" />
              <SourceLogo v-else-if="doc.source" v-bind="doc.source" :size="12" />
              <span class="truncate">{{ r.kind === 'lookup' ? r.field.from!.source : 'Input' }}</span>
            </span>
          </template>
          <span v-else class="ml-auto h-1.5 w-20 shrink-0 rounded-full bg-elevated" :class="r.reading && 'erv-shimmer'" />
        </button>
      </div>
    </section>
  </div>
</template>

<style>
.erv-dashed { outline: 1px dashed var(--ui-border-accented); outline-offset: -1px; }
.erv-word, .erv-row { transition: opacity 200ms ease, background-color 300ms ease, box-shadow 200ms ease; }
.erv-value { animation: erv-blur-in 360ms ease-out; }
.erv-shimmer {
  background: linear-gradient(90deg, var(--ui-bg-elevated) 30%, var(--ui-bg-accented) 50%, var(--ui-bg-elevated) 70%);
  background-size: 300% 100%;
  animation: erv-shimmer 1.2s linear infinite;
}
@keyframes erv-blur-in { from { opacity: 0; filter: blur(4px); } }
@keyframes erv-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .erv-value, .erv-shimmer { animation: none; }
}
</style>
