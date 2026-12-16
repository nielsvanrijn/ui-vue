<script setup lang="ts">
import SourceLogo from './SourceLogo.vue'
import type { FailureCase, ReviewModel } from './extraction'

defineProps<{ cases: FailureCase[], model: ReviewModel, fresh: string[] }>()
</script>

<template>
  <section class="w-full max-w-[720px] rounded-xl bg-default shadow-xs ring ring-default" aria-labelledby="erv-cases-title">
    <header class="flex items-start gap-3 px-3 pt-3 pb-2.5">
      <div class="min-w-0 flex-1">
        <h4 id="erv-cases-title" class="m-0 text-[13px] leading-[17px] font-medium text-highlighted">Failure cases</h4>
        <p class="m-0 truncate text-[12px] leading-[17px] text-muted">{{ model.name }} reads these before every lookup</p>
      </div>
      <span class="mt-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-elevated px-1.5 text-[11px] font-medium text-muted tabular-nums">{{ cases.length }}</span>
    </header>
    <TransitionGroup
      v-if="cases.length"
      tag="ul"
      name="erv-case"
      class="erv-cases m-0 mx-1.5 mb-1.5 grid max-h-[148px] list-none overflow-auto rounded-[10px] bg-elevated/50 p-1 ring ring-default"
      tabindex="0"
      aria-label="Failure cases"
    >
      <li
        v-for="c in cases"
        :key="c.id"
        class="flex h-7 min-w-0 items-center gap-2 px-1.5 text-[12px] leading-[18px]"
        :title="c.lesson"
      >
        <span class="erv-tile">
          <SourceLogo :name="c.source" v-bind="c.logo" :size="12" />
        </span>
        <span class="min-w-0 shrink truncate font-mono text-[11px] text-highlighted" :title="c.field">{{ c.field }}</span>
        <span class="min-w-0 shrink-[2] truncate text-red-400/80 line-through @max-[479px]:hidden dark:text-red-400/70">{{ c.wrong }}</span>
        <template v-if="c.right">
          <UIcon name="i-lucide-arrow-right" class="size-3 shrink-0 text-dimmed" />
          <span class="min-w-0 truncate font-medium text-highlighted">{{ c.right }}</span>
        </template>
        <span class="ml-auto shrink-0 pl-2 text-[11px] tabular-nums" :class="fresh.includes(c.id) ? 'text-blue-600 dark:text-blue-400' : 'text-muted'">
          <template v-if="fresh.includes(c.id)">New</template>
          <template v-else><span class="@max-[479px]:hidden">Avoided </span>{{ c.avoided ?? 0 }}×</template>
        </span>
        <span class="sr-only">{{ c.reason }}: {{ c.lesson }}</span>
      </li>
    </TransitionGroup>
    <p v-else class="m-0 px-3 pb-3 text-[12px] text-dimmed">
      Nothing marked wrong yet
    </p>
  </section>
</template>

<style>
.erv-cases:focus-visible { outline: 2px solid color-mix(in oklab, #3b82f6 50%, transparent); outline-offset: 2px; }
.erv-case-enter-active { transition: opacity 260ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.erv-case-enter-from { opacity: 0; transform: translateY(-8px); }
.erv-case-move { transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
@media (prefers-reduced-motion: reduce) {
  .erv-case-enter-active, .erv-case-move { transition: none; }
}
</style>
