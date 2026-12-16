<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { DecisionFlag, DecisionText } from './decision-tree'

const props = defineProps<{ text: DecisionText }>()
const id = useId()
const parts = computed<(string | DecisionFlag)[]>(() => (typeof props.text === 'string' ? [props.text] : props.text))
const shown = ref<number | null>(null)
</script>

<template>
  <span>
    <template v-for="(p, i) in parts" :key="i">
      <template v-if="typeof p === 'string'">{{ p }}</template>
      <span
        v-else
        class="dct-flag"
        tabindex="0"
        data-dct-flag
        :aria-describedby="`${id}-${i}`"
        @mouseenter="shown = i"
        @mouseleave="shown = null"
        @focus="shown = i"
        @blur="shown = null"
        @keydown.esc.stop="shown = null"
      >{{ p.text }}<span :id="`${id}-${i}`" role="tooltip" class="dct-note" :data-show="shown === i || undefined">
        {{ p.note }}<span v-if="p.source" class="mt-0.5 block text-dimmed">{{ p.source }}</span>
      </span></span>
    </template>
  </span>
</template>
