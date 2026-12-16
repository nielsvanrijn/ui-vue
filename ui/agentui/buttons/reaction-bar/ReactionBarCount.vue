<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps<{ text: string }>()
const outer = ref<HTMLElement>()
const inner = ref<HTMLElement>()
const smooth = ref(false)

function fit() {
  if (outer.value && inner.value) outer.value.style.width = `${inner.value.offsetWidth}px`
}
onMounted(() => {
  fit()
  requestAnimationFrame(() => (smooth.value = true))
})
watch(() => props.text, () => nextTick(fit))

// Keyed by position from the end, so only changed digits roll in
const digits = computed(() => props.text.split('').map((d, i) => ({ d, key: `${props.text.length - i}-${d}` })))
</script>

<template>
  <span ref="outer" class="rbc-count" :data-smooth="smooth || undefined" aria-hidden="true">
    <span ref="inner" class="rbc-digits"><span v-for="x in digits" :key="x.key" class="rbc-digit">{{ x.d }}</span></span>
  </span>
</template>
