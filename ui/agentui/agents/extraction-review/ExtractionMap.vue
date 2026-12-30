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
    <section data-erv-input class="erv-card min-w-0 flex-1 p-1.5">
      <header class="erv-head">
        <span class="erv-tile erv-tile--head">
          <SourceLogo v-if="doc.source" v-bind="doc.source" :size="16" />
          <UIcon v-else name="i-lucide-file-text" class="size-4" />
        </span>
        <span class="erv-who">
          <b :title="doc.source?.name ?? doc.title">{{ doc.source?.name ?? doc.title }}</b>
          <span>Input</span>
        </span>
      </header>
      <div class="erv-paper mt-2 px-3.5 pt-3 pb-3.5">
        <h4 class="m-0 truncate text-[12px] leading-[18px] font-medium text-(--erv-t1)" :title="doc.title">{{ doc.title }}</h4>
        <p v-if="doc.meta" class="m-0 truncate text-[11px] leading-4 text-(--erv-t3)">{{ doc.meta }}</p>
        <p class="erv-text m-0 mt-2.5 max-h-60 overflow-auto text-[12px] leading-5 whitespace-pre-line" tabindex="-1">
          <template v-for="(s, k) in parts" :key="k">
            <mark
              v-if="s.field"
              :data-erv-mark="s.field.id"
              class="erv-word"
              :class="{ 'erv-word--on': s.index! < filled, 'erv-word--sel': s.index! < filled && selected === s.field.id, 'erv-word--dim': dim(s.field.id) }"
              :style="{ '--c': FIELD_COLORS[s.index! % FIELD_COLORS.length] }"
              @pointerenter="s.index! < filled && emit('point', s.field.id)"
              @pointerleave="emit('point', null)"
            >{{ s.text }}</mark>
            <template v-else>{{ s.text }}</template>
          </template>
        </p>
      </div>
    </section>

    <section data-erv-out class="erv-card grid w-[363px] shrink-0 gap-2 p-1.5 @max-[639px]:w-auto">
      <header class="erv-head">
        <span class="erv-tile erv-tile--head">
          <ExtractionMark :id="model.id" :working="!done" :size="16" />
        </span>
        <span class="erv-who flex-1">
          <b>{{ model.name }}</b>
          <span>{{ model.subtitle ?? 'Typed output' }}</span>
        </span>
        <span class="erv-tag" :class="done && 'erv-tag--blue'">{{ done ? `${found}/${doc.fields.length} from input` : 'Reading…' }}</span>
      </header>
      <ul class="erv-paper m-0 grid list-none gap-0.5 p-0.5">
        <li v-for="r in rows" :key="r.field.id">
          <button
            type="button"
            :data-erv-field="r.field.id"
            :aria-pressed="selected === r.field.id"
            :aria-label="r.filled ? r.label : `${r.field.label}: reading`"
            :disabled="!r.filled && !r.reading"
            class="erv-row"
            :class="{ 'erv-row--on': selected === r.field.id, 'erv-row--dim': dim(r.field.id) }"
            @click="emit('select', r.field)"
            @pointerenter="r.filled && emit('point', r.field.id)"
            @pointerleave="emit('point', null)"
            @focus="r.filled && emit('point', r.field.id)"
            @blur="emit('point', null)"
          >
            <code
              class="erv-key"
              :class="r.filled && r.kind === 'input' && 'erv-key--on'"
              :style="{ '--c': r.color }"
              :title="r.field.label"
            >{{ r.field.label }}</code>
            <span class="erv-type @max-[420px]:hidden">{{ r.field.type }}</span>
            <template v-if="r.filled">
              <span class="min-w-0 flex-1 truncate text-right text-[12px] leading-5 font-medium">
                <span
                  v-if="r.kind !== 'empty'"
                  class="erv-value"
                  :class="flags[r.field.id] ? 'text-(--erv-t4) line-through' : 'text-(--erv-t1)'"
                  :title="display(r.field.value)"
                >{{ display(r.field.value) }}</span>
                <span v-if="flags[r.field.id]?.right" class="erv-value ml-1.5 text-(--erv-t1)">{{ flags[r.field.id]!.right }}</span>
              </span>
              <span v-if="r.kind === 'empty'" class="erv-from erv-from--empty">Not in input</span>
              <span
                v-else
                class="erv-from"
                :class="flags[r.field.id] ? 'erv-from--flag' : r.kind === 'lookup' && 'erv-from--lookup'"
              >
                <SourceLogo v-if="r.kind === 'lookup'" :name="r.field.from!.source" :icon="r.field.from!.icon" :color="r.field.from!.color" :solid="r.field.from!.solid" :size="12" />
                <SourceLogo v-else-if="doc.source" v-bind="doc.source" :size="12" />
                <span class="truncate">{{ r.kind === 'lookup' ? r.field.from!.source : 'Input' }}</span>
              </span>
            </template>
            <span v-else class="erv-skel" />
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style>
.erv-head { display: flex; align-items: center; gap: 10px; padding: 6px 6px 2px; min-width: 0; }
.erv-who { display: grid; min-width: 0; font-size: 12px; line-height: 16px; color: var(--erv-t3); }
.erv-who > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.erv-who > b { font-size: 13px; font-weight: 500; color: var(--erv-hi); }
.erv-text { color: var(--erv-t2); }
.erv-word {
  padding: 1px 0; border-radius: 3px; color: inherit; background: transparent;
  box-decoration-break: clone; -webkit-box-decoration-break: clone;
  transition: opacity 200ms ease, color 300ms ease, background-color 300ms ease, box-shadow 300ms ease;
}
.erv-word--on { color: var(--erv-t1); background: color-mix(in srgb, var(--c) 13%, transparent); }
.erv-word--sel { background: color-mix(in srgb, var(--c) 24%, transparent); box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--c) 45%, transparent); }
.erv-word--dim, .erv-row--dim { opacity: 0.4; }
.erv-row {
  position: relative; display: flex; align-items: center; gap: 6px;
  width: 100%; height: 34px; padding: 0 10px; border-radius: 6px;
  text-align: left; outline: none;
  transition: opacity 200ms ease, background-color 220ms ease-out, box-shadow 220ms ease-out;
}
.erv-row:disabled { cursor: default; }
.erv-row:not(.erv-row--on):not(:disabled):hover { background: color-mix(in srgb, var(--erv-card) 50%, transparent); }
.erv-row--on { z-index: 1; background: var(--erv-card); box-shadow: var(--erv-shadow); }
.erv-row:focus-visible { box-shadow: 0 0 0 2px color-mix(in oklab, #3b82f6 50%, transparent); }
.erv-from {
  display: flex; align-items: center; gap: 4px; flex-shrink: 0;
  width: 72px; height: 20px; padding: 0 6px 0 4px; border-radius: 5px;
  font-size: 11px; line-height: 20px; color: var(--erv-t3);
  box-shadow: var(--erv-pill-ring);
  animation: erv-from 280ms 140ms cubic-bezier(0.25, 0.46, 0.45, 0.94) backwards;
}
.erv-from--lookup { color: var(--erv-t2); box-shadow: none; outline: 1px dashed var(--erv-dash); outline-offset: -1px; }
.erv-from--flag { color: var(--erv-red); background: var(--erv-red-bg); box-shadow: none; }
.erv-from--empty { width: auto; margin-left: auto; padding: 0 6px; }
.erv-value { display: inline-block; animation: erv-value 380ms cubic-bezier(0.25, 0.46, 0.45, 0.94); }
.erv-skel {
  position: relative; overflow: hidden;
  margin: 0 6px 0 auto; width: 64px; height: 8px; border-radius: 4px;
}
.erv-skel::before {
  content: ""; position: absolute; inset: 0 auto 0 0; width: 300%;
  background: linear-gradient(90deg, var(--erv-fill) 30%, color-mix(in srgb, var(--erv-fill) 40%, transparent) 50%, var(--erv-fill) 70%);
  animation: erv-shimmer 1.4s linear infinite;
}
@keyframes erv-value { from { opacity: 0; filter: blur(6px); transform: translateY(6px); } }
@keyframes erv-from { from { opacity: 0; } }
@keyframes erv-shimmer { from { transform: translateX(-66.6667%); } to { transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .erv-value, .erv-from { animation: none; }
  .erv-skel::before { animation: none; }
}
</style>
