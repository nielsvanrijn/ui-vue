<script setup lang="ts">
import { computed } from 'vue'
import { resolveLanguage, tokenize } from '../../text/code-block/highlight'
import { parseDiff, type DecisionCode } from './decisions'

const props = defineProps<{ content: DecisionCode }>()

const files = computed(() => props.content.files.map((f) => {
  const lines = parseDiff(f.diff)
  const lang = resolveLanguage(f.path.split('.').pop())
  return {
    path: f.path,
    add: lines.filter(l => l.type === 'add').length,
    remove: lines.filter(l => l.type === 'remove').length,
    lines: lines.map(l => ({ ...l, tokens: tokenize(l.text, lang) })),
  }
}))
const SIGN = { add: '+', remove: '−', same: '', gap: '' }
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-3">
    <section v-for="f in files" :key="f.path" class="dcs-card overflow-hidden rounded-[10px]" :aria-label="f.path">
      <header class="dcs-line-b flex h-10 items-center justify-between gap-3 px-4 text-[13px]">
        <span class="min-w-0 truncate text-(--as-ink)" :title="f.path" dir="ltr">{{ f.path }}</span>
        <span class="flex shrink-0 gap-2 tabular-nums" dir="ltr">
          <span class="dcs-add"><span class="sr-only">Lines added: </span>+{{ f.add }}</span>
          <span class="dcs-remove"><span class="sr-only">Lines removed: </span>−{{ f.remove }}</span>
        </span>
      </header>
      <div class="dcs-code dcs-ring-in overflow-x-auto py-2 font-mono text-[12.5px]/[22px]" dir="ltr" tabindex="0" role="group" :aria-label="`${f.path}, code`">
        <div class="w-max min-w-full">
          <div v-for="(l, i) in f.lines" :key="i" class="dcs-diff flex" :data-type="l.type">
            <span class="dcs-n w-11 shrink-0 pr-0 text-right tabular-nums select-none" aria-hidden="true">{{ l.n }}</span>
            <span class="dcs-n w-5 shrink-0 text-center select-none" aria-hidden="true">{{ SIGN[l.type] }}</span>
            <component :is="l.type === 'add' ? 'ins' : l.type === 'remove' ? 'del' : 'span'" class="pr-4 whitespace-pre no-underline text-(--as-ink)"><span v-for="([kind, text], k) in l.tokens" :key="k" :data-tok="kind ?? undefined">{{ text }}</span></component>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style>
.dcs-n { color: var(--as-muted); }
.dcs-add, .dcs-diff[data-type="add"] .dcs-n { color: var(--dcs-green); }
.dcs-remove, .dcs-diff[data-type="remove"] .dcs-n { color: var(--dcs-red); }
.dcs-diff[data-type="add"] { background: var(--dcs-green-soft); }
.dcs-diff[data-type="remove"] { background: var(--dcs-red-soft); }
.dcs-diff[data-type="gap"] { height: 9px; margin-bottom: 8px; border-bottom: 0.5px solid var(--as-line); }
.dcs-code [data-tok="kw"], .dcs-code [data-tok="lit"] { color: var(--dcs-tok-word); }
.dcs-code [data-tok="str"] { color: var(--dcs-tok-text); }
.dcs-code [data-tok="com"] { color: var(--as-text); }
</style>
