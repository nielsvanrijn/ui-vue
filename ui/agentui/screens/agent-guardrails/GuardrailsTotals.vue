<script lang="ts">
export const BUCKETS = ['passed', 'flagged', 'redacted', 'asked', 'blocked'] as const
export type Bucket = typeof BUCKETS[number]
const LABEL: Record<Bucket, string> = { passed: 'Passed', flagged: 'Flagged', redacted: 'Redacted', asked: 'Asked you', blocked: 'Blocked' }
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

// Getters, so the count of passed checks redraws this part alone
const props = defineProps<{ passed: () => number | undefined, caught: () => Record<Bucket, number>, waiting: number }>()
const emit = defineEmits<{ waiting: [] }>()

const keys = computed(() => BUCKETS.filter(k => k !== 'passed' || props.passed() != null))
const counts = computed(() => ({ ...props.caught(), passed: props.caught().passed + (props.passed() ?? 0) }))
const total = computed(() => keys.value.reduce((n, k) => n + counts.value[k], 0))

// One more passed check moves the bar less than a pixel; only a catch is worth a glide
const glides = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => BUCKETS.map(k => props.caught()[k]).join(), () => {
  glides.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (glides.value = false), 550)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <p class="m-0 flex h-5 items-center gap-2 text-(--as-muted)">
    <b class="font-medium text-(--as-ink) tabular-nums">{{ total.toLocaleString('en-US') }}</b>
    {{ keys.includes('passed') ? 'checks' : 'catches' }} in the last hour
    <button v-if="waiting" type="button" class="agd-ring agd-needs ml-auto flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium" @click="emit('waiting')">
      {{ waiting }} need{{ waiting === 1 ? 's' : '' }} you
    </button>
  </p>
  <span class="flex h-1.5 gap-0.5 overflow-hidden rounded-[3px]" aria-hidden="true" :data-glides="glides || undefined">
    <i
      v-for="k in keys"
      v-show="counts[k]"
      :key="k"
      class="agd-seg block h-full min-w-1 rounded-[1.5px]"
      :data-k="k"
      :style="{ flexGrow: counts[k] }"
    />
  </span>
  <ul class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs/[18.5px] text-(--as-muted)">
    <li v-for="k in keys" :key="k" class="flex items-center gap-1.5">
      <i class="agd-seg block size-1.5 rounded-[2px]" :data-k="k" aria-hidden="true" />{{ LABEL[k] }}
      <span class="text-(--as-ink) tabular-nums">{{ counts[k].toLocaleString('en-US') }}</span>
    </li>
  </ul>
</template>
