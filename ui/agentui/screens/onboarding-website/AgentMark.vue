<script setup lang="ts">
withDefaults(defineProps<{
  /** All nine dots in the text colour: the person asking in the test chat */
  full?: boolean
}>(), { full: false })

const PATTERN = [1, 0, 1, 1, 1, 1, 0, 1, 0]
</script>

<template>
  <span class="obm-mark" :data-full="full || undefined" aria-hidden="true">
    <i v-for="(on, i) in PATTERN" :key="i" :data-on="full || on ? '' : undefined" />
  </span>
</template>

<style>
.obm-mark {
  --obm-dot: rgba(0, 96, 226, 0.78);
  display: grid;
  flex: none;
  grid-template-columns: repeat(3, 3px);
  gap: 1.5px;
  place-content: center;
  width: 16px;
  height: 16px;
}
:where(.dark, [data-theme="dark"]) .obm-mark {
  --obm-dot: rgba(77, 141, 255, 0.85);
}
.obm-mark[data-full] {
  --obm-dot: var(--ob-ink, currentColor);
}
.obm-mark i {
  width: 3px;
  height: 3px;
  border-radius: 0.75px;
  background: var(--obm-dot);
  opacity: 0;
  transition: opacity 0.24s;
}
.obm-mark i[data-on] {
  opacity: 1;
}
</style>
