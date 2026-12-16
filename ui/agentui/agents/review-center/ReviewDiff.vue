<script setup lang="ts">
import { computed } from 'vue'
import ReviewFlagMark from './ReviewFlagMark.vue'
import { parseDiff, type ReviewText } from './review-center'

const props = defineProps<{ diff: ReviewText, start?: number, prefix: string }>()
const lines = computed(() => parseDiff(props.diff, props.start ?? 1))
const digits = computed(() => Math.max(2, ...lines.value.map(l => String(l.num ?? '').length)))
</script>

<template>
  <div class="overflow-x-auto pt-2 pb-0.5 font-mono text-[13px]/5">
    <div class="w-max min-w-full">
      <span v-for="(l, i) in lines" :key="i" class="rvc-line flex" :data-kind="l.kind">
        <span
          class="relative shrink-0 pr-[0.6em] pl-[1.2em] text-right text-(--rvc-code-dim) tabular-nums select-none"
          :style="{ width: `calc(1.8em + ${digits}ch)` }"
          aria-hidden="true"
        ><span v-if="l.kind === 'add' || l.kind === 'del'" class="absolute left-1 text-[11px]" :class="l.kind === 'add' ? 'text-(--rvc-add)' : 'text-(--rvc-del)'">{{ l.kind === 'add' ? '+' : '−' }}</span>{{ l.num ?? '' }}</span>
        <span v-if="l.kind === 'add' || l.kind === 'del'" class="sr-only">{{ l.kind === 'add' ? 'Added: ' : 'Removed: ' }}</span>
        <span class="px-[0.6em] whitespace-pre" :class="l.kind === 'hunk' ? 'text-(--rvc-code-dim)' : 'text-(--rvc-code)'">
          <template v-for="(s, k) in l.segs" :key="k">
            <ReviewFlagMark v-if="s.flag != null" :flag-key="`${prefix}:${s.flag}`" :text="s.text" code />
            <span v-else :data-tone="s.tone">{{ s.text }}</span>
          </template>
        </span>
      </span>
    </div>
  </div>
</template>
