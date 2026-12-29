<script setup lang="ts">
import { computed } from 'vue'
import type { DecisionDocument } from './decisions'

const props = defineProps<{ content: DecisionDocument, readonly?: boolean }>()
/** Ids of the changes turned down */
const rejected = defineModel<string[]>('rejected', { required: true })

const ids = computed(() => props.content.sections.flatMap(s => s.text.flatMap(t => (typeof t === 'string' ? [] : [t.id]))))
const kept = computed(() => ids.value.filter(id => !rejected.value.includes(id)).length)
const isKept = (id: string) => !rejected.value.includes(id)

function toggle(id: string) {
  if (props.readonly) return
  rejected.value = isKept(id) ? [...rejected.value, id] : rejected.value.filter(x => x !== id)
}
</script>

<template>
  <article class="dcs-card rounded-[10px]" :aria-label="content.title">
    <header class="dcs-doc-head flex items-center justify-between gap-x-4 py-3 text-[13px]/5">
      <p class="m-0 flex min-w-0 flex-wrap gap-x-2">
        <span class="font-medium text-(--as-ink)" dir="auto">{{ content.title }}</span>
        <span v-if="content.meta" class="text-(--as-muted)" dir="auto">{{ content.meta }}</span>
      </p>
      <span v-if="ids.length" dir="ltr" class="shrink-0 text-(--as-muted) tabular-nums" aria-live="polite">{{ kept }} of {{ ids.length }} {{ ids.length === 1 ? 'change' : 'changes' }} kept</span>
    </header>
    <div class="dcs-doc grid gap-7 text-[15px]/[26px] text-(--as-ink)">
      <section v-for="(s, i) in content.sections" :key="i">
        <h3 v-if="s.heading" class="m-0 mb-1.5 text-[15px]/6 font-medium" dir="auto">
          {{ s.heading }}
        </h3>
        <!-- A change is an inline span, not a button: long ones have to wrap with the text -->
        <p class="m-0" dir="auto">
          <template v-for="(t, k) in s.text" :key="k">
            <template v-if="typeof t === 'string'">{{ t }}</template>
            <span
              v-else
              class="dcs-change"
              role="button"
              :tabindex="readonly ? undefined : 0"
              :aria-pressed="isKept(t.id)"
              :aria-disabled="readonly || undefined"
              :title="readonly ? undefined : isKept(t.id) ? 'Turn this change down' : 'Take this change'"
              @click="toggle(t.id)"
              @keydown.enter.prevent="!$event.repeat && toggle(t.id)"
              @keydown.space.prevent="!$event.repeat && toggle(t.id)"
            ><del v-if="t.remove">{{ t.remove }}</del>{{ t.remove && t.insert ? ' ' : '' }}<ins v-if="t.insert">{{ t.insert }}</ins></span>
          </template>
        </p>
      </section>
    </div>
  </article>
</template>

<style>
.dcs-doc-head { margin: 0 20px; box-shadow: inset 0 -0.5px 0 var(--as-line); }
.dcs-doc { padding: 28px 48px 40px; }
.dcs-change { cursor: pointer; border-radius: 4px; outline: none; }
.dcs-change[aria-disabled] { cursor: default; }
.dcs-change :is(ins, del) { padding: 2px 3px; border-radius: 4px; text-decoration-line: none; -webkit-box-decoration-break: clone; box-decoration-break: clone; transition: background-color 180ms, color 180ms, box-shadow 140ms; }
.dcs-change ins { background: var(--dcs-green-soft); color: var(--dcs-green); }
.dcs-change del { background: var(--dcs-red-soft); color: var(--dcs-red); text-decoration-line: line-through; }
.dcs-change[aria-pressed="false"] del { background: var(--as-chip); color: var(--as-ink); text-decoration-line: none; }
.dcs-change[aria-pressed="false"] ins { background: none; color: var(--as-muted); text-decoration-line: line-through; }
.dcs-change:hover:not([aria-disabled]) :is(ins, del) { box-shadow: 0 0 0 0.5px var(--as-line-strong); }
.dcs-change:focus-visible :is(ins, del) { box-shadow: 0 0 0 2px var(--as-focus); }
@container dcs (max-width: 679px) {
  .dcs-doc { padding: 28px 28px 32px; }
}
@media (prefers-reduced-motion: reduce) {
  .dcs-change :is(ins, del) { transition: none; }
}
</style>
