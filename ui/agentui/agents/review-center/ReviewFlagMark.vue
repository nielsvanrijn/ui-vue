<script setup lang="ts">
import { computed, inject } from 'vue'
import { FLAGS } from './review-center'

const props = defineProps<{ flagKey: string, text: string, code?: boolean }>()
const ctx = inject(FLAGS)!
const active = computed(() => ctx.active.value === props.flagKey)
</script>

<template>
  <mark
    :ref="(el) => ctx.register(flagKey, el as Element | null)"
    class="rvc-flag"
    :class="code ? 'px-px' : '-mx-px px-0.5'"
    :data-active="active || undefined"
    tabindex="0"
    :aria-label="`${text} – the agent is unsure`"
    :aria-describedby="active ? ctx.noteId : undefined"
    @pointerenter="ctx.show(flagKey)"
    @pointerleave="ctx.hide(flagKey)"
    @focus="ctx.show(flagKey)"
    @blur="ctx.hide(flagKey)"
  >{{ text }}</mark>
</template>
