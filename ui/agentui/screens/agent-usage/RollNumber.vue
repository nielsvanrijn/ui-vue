<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** The formatted number, e.g. "€270.82" */
  value: string
}>()

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
// Keyed from the right, so the ones keep their place when the number grows a digit
const chars = computed(() => [...props.value].map((c, i, all) => ({ c, key: all.length - i, digit: /\d/.test(c) ? +c : -1 })))
</script>

<!-- Digits roll like an odometer: only the ones that change move -->
<template>
  <span class="agu-roll">
    <span class="sr-only">{{ value }}</span>
    <span class="agu-roll__track" aria-hidden="true">
      <template v-for="ch in chars" :key="ch.key">
        <span v-if="ch.digit >= 0" class="agu-roll__c">
          <span class="agu-roll__n" :style="{ transform: `translateY(${-ch.digit * 10}%)` }">
            <span v-for="d in DIGITS" :key="d">{{ d }}</span>
          </span>
        </span>
        <span v-else>{{ ch.c }}</span>
      </template>
    </span>
  </span>
</template>

<style>
.agu-roll { display: inline-block; white-space: nowrap; font-variant-numeric: tabular-nums; }
.agu-roll__track { display: inline-flex; }
.agu-roll__c {
  display: inline-block;
  height: 1lh;
  overflow: hidden;
  mask-image: linear-gradient(transparent, #000 12%, #000 88%, transparent);
}
.agu-roll__n { display: flex; flex-direction: column; transition: transform 700ms cubic-bezier(0.22, 1, 0.36, 1); }
@media (prefers-reduced-motion: reduce) {
  .agu-roll__n { transition: none; }
}
</style>
