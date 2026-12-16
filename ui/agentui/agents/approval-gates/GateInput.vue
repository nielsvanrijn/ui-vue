<script setup lang="ts">
import { INPUT_LABEL, type ApprovalGate } from './gates'

defineProps<{ gate: ApprovalGate }>()
</script>

<template>
  <div v-if="gate.diff?.length">
    <span class="gate-label block">{{ INPUT_LABEL.file }}</span>
    <div class="gate-well mt-1.5 max-h-32 overflow-auto rounded-lg" tabindex="0" :aria-label="`Diff of ${gate.action}`">
      <div v-for="d in gate.diff" :key="d.file" class="pt-1.5 pb-1">
        <span class="block px-2.5 font-mono text-[11px] leading-4 text-(--g-dim)">{{ d.file }}</span>
        <pre class="m-0 mt-1 font-mono text-[11.5px] leading-[18px]"><span
          v-for="(l, i) in d.lines"
          :key="i"
          class="block pl-2"
          :class="l.type === 'add' ? 'bg-(--g-add-bg) text-(--g-add)' : l.type === 'del' ? 'bg-(--g-del-bg) text-(--g-del)' : 'text-(--g-text)'"
        ><span aria-hidden="true" class="inline-block w-3.5 select-none">{{ l.type === 'add' ? '+' : l.type === 'del' ? '−' : '' }}</span><span class="sr-only">{{ l.type === 'add' ? 'Added:' : l.type === 'del' ? 'Removed:' : '' }}</span>{{ l.text }}</span></pre>
      </div>
    </div>
  </div>
  <div v-else-if="gate.input">
    <span class="gate-label block">{{ INPUT_LABEL[gate.kind] }}</span>
    <pre
      class="gate-well m-0 mt-1.5 max-h-32 overflow-auto rounded-lg px-2.5 py-2 whitespace-pre-wrap text-(--g-text)"
      :class="gate.kind === 'tool' ? 'font-mono text-[11.5px] leading-[18px]' : 'font-sans text-[12px] leading-[18px]'"
      tabindex="0"
      :aria-label="INPUT_LABEL[gate.kind]"
    >{{ gate.input }}</pre>
  </div>
</template>
