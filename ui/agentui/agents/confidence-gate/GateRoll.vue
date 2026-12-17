<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ value: string }>()

// Digits keyed from the right, so 9% → 10% rolls the ones and adds a tens column
const parts = computed(() => {
  const chars = [...props.value]
  return chars.map((c, i) => ({ c, key: chars.length - i, digit: /\d/.test(c) }))
})
</script>

<template>
  <span class="cgt-roll" aria-hidden="true">
    <template v-for="p in parts" :key="p.key">
      <span v-if="p.digit" class="cgt-roll-col">
        <span :style="{ transform: `translateY(calc(${-Number(p.c)} * 1lh))` }">
          <span v-for="d in 10" :key="d">{{ d - 1 }}</span>
        </span>
      </span>
      <span v-else>{{ p.c }}</span>
    </template>
  </span>
</template>
