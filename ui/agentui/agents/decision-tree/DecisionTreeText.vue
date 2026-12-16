<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { DecisionFlag, DecisionText } from './decision-tree'

const props = defineProps<{ text: DecisionText, inert?: boolean }>()
const id = useId()
const parts = computed<(string | DecisionFlag)[]>(() => (typeof props.text === 'string' ? [props.text] : props.text))
const shown = ref<number | null>(null)
</script>

<template>
  <span>
    <template v-for="(p, i) in parts" :key="i">
      <template v-if="typeof p === 'string'">{{ p }}</template>
      <mark
        v-else
        class="dct-flag"
        :tabindex="inert ? -1 : 0"
        data-dct-flag
        :data-shown="shown === i || undefined"
        :aria-describedby="`${id}-${i}`"
        @mouseenter="shown = i"
        @mouseleave="shown = null"
        @focus="shown = i"
        @blur="shown = null"
        @keydown.esc.stop="shown = null"
      >{{ p.text }}<span v-if="shown === i" :id="`${id}-${i}`" role="tooltip" class="dct-note">
        <span class="dct-note-head"><UIcon name="i-lucide-triangle-alert" class="size-3" />Agent's note</span>
        <span class="dct-note-text">{{ p.note }}</span>
        <span v-if="p.source" class="dct-note-src">{{ p.source }}</span>
      </span><span v-else :id="`${id}-${i}`" class="sr-only">{{ p.note }}</span></mark>
    </template>
  </span>
</template>
