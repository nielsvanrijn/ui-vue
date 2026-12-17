<script setup lang="ts">
import { KIND_LABEL, type CardFace, type WfKind } from './workflow'

defineProps<{
  kind: WfKind
  icon: string
  title: string
  face: CardFace
  /** Run state of this node in the current test run */
  run?: 'running' | 'done' | 'failed'
  /** Chip text once done, e.g. "318ms" */
  runText?: string
}>()
</script>

<template>
  <span class="wfb-kind" :data-kind="kind" aria-hidden="true">{{ KIND_LABEL[kind] }}</span>
  <span class="wfb-node__head">
    <span class="wfb-tile" aria-hidden="true"><UIcon :name="icon" class="size-3.5" /></span>
    <b class="wfb-node__title" :title="title" dir="auto">{{ title }}</b>
    <span v-if="run === 'running'" :key="'r'" class="wfb-chip wfb-chip--pop" data-tone="accent">
      <span class="wfb-spin" aria-hidden="true" />Running
    </span>
    <span v-else-if="run === 'done'" :key="'d'" class="wfb-chip wfb-chip--pop" data-tone="ok">
      <UIcon name="i-hugeicons-tick-02" class="size-2.5" />{{ runText }}
    </span>
    <span v-else-if="run === 'failed'" :key="'f'" class="wfb-chip wfb-chip--pop" data-tone="warn">
      <UIcon name="i-hugeicons-cancel-01" class="size-2.5" />Failed
    </span>
    <span v-else class="wfb-chip" :data-tone="face.chip.tone">{{ face.chip.text }}</span>
  </span>
  <span class="wfb-node__line" :data-warn="face.warn || undefined" :title="face.line" dir="auto">{{ face.line }}</span>
  <span class="wfb-well">
    <span v-if="face.files" class="wfb-well__row" :title="face.files.join(', ')">
      <span v-for="f in face.files" :key="f" class="wfb-file" :title="f">
        <svg viewBox="0 0 12 12" class="size-3 shrink-0" aria-hidden="true"><path d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z" fill="currentColor" opacity="0.45" /><path d="M7.2 1v1.8c0 .55.45 1 1 1H10" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.6" /></svg>
        <span class="truncate">{{ f }}</span>
      </span>
    </span>
    <span v-else-if="face.tags" class="wfb-well__row">
      <span v-for="t in face.tags" :key="t.label" class="wfb-tag" :data-model="t.model || undefined" :title="t.model ? `Model: ${t.label}` : t.label" dir="auto">
        <UIcon v-if="t.model" name="i-hugeicons-sparkles" class="size-2.5" />{{ t.label }}
      </span>
    </span>
    <code v-else class="wfb-mono" :title="face.mono">{{ face.mono }}</code>
  </span>
</template>
