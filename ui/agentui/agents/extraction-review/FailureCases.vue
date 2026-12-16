<script setup lang="ts">
import SourceLogo from './SourceLogo.vue'
import type { FailureCase, ReviewModel } from './extraction'

defineProps<{ cases: FailureCase[], model: ReviewModel, fresh: string[] }>()
</script>

<template>
  <section class="erv-card grid w-full max-w-[720px] gap-2.5 p-3" aria-labelledby="erv-cases-title">
    <header class="flex items-center gap-2 px-0.5">
      <div class="erv-who erv-who--cases flex-1">
        <b id="erv-cases-title">Failure cases</b>
        <span>{{ model.name }} reads these before every lookup</span>
      </div>
      <span class="erv-tag tabular-nums">{{ cases.length }}</span>
    </header>
    <TransitionGroup
      v-if="cases.length"
      tag="ul"
      name="erv-case"
      class="erv-cases erv-paper m-0 grid max-h-[148px] list-none overflow-auto p-0.5"
      tabindex="0"
      aria-label="Failure cases"
    >
      <li
        v-for="c in cases"
        :key="c.id"
        class="flex h-7 min-w-0 shrink-0 items-center gap-2 px-2 text-[12px] leading-[18px]"
        :title="c.lesson"
      >
        <span class="erv-tile">
          <SourceLogo :name="c.source" v-bind="c.logo" :size="12" />
        </span>
        <span class="flex min-w-0 flex-1 items-center gap-[5px]">
          <code class="min-w-0 shrink truncate erv-mono text-[11px] text-(--erv-t1)" :title="c.field">{{ c.field }}</code>
          <s class="erv-strike min-w-0 shrink-[2] truncate @max-[479px]:hidden">{{ c.wrong }}</s>
          <template v-if="c.right">
            <UIcon name="i-lucide-arrow-right" class="size-2.5 shrink-0 text-(--erv-t4)" />
            <b class="min-w-0 truncate font-medium text-(--erv-hi)">{{ c.right }}</b>
          </template>
        </span>
        <span class="shrink-0 pl-1.5 text-[11px] tabular-nums" :class="fresh.includes(c.id) ? 'text-(--erv-blue)' : 'text-(--erv-t3)'">
          <template v-if="fresh.includes(c.id)">New</template>
          <template v-else><span class="@max-[479px]:hidden">Avoided </span>{{ c.avoided ?? 0 }}×</template>
        </span>
        <span class="sr-only">{{ c.reason }}: {{ c.lesson }}</span>
      </li>
    </TransitionGroup>
    <p v-else class="m-0 px-0.5 text-[12px] text-(--erv-t4)">
      Nothing marked wrong yet
    </p>
  </section>
</template>

<style>
.erv-who--cases { line-height: 17px; }
.erv-strike { color: var(--erv-t4); text-decoration-color: var(--erv-strike); }
.erv-cases:focus-visible { outline: 2px solid color-mix(in oklab, #3b82f6 50%, transparent); outline-offset: 2px; }
.erv-case-enter-active { transition: opacity 260ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.erv-case-enter-from { opacity: 0; transform: translateY(-8px); }
.erv-case-move { transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
@media (prefers-reduced-motion: reduce) {
  .erv-case-enter-active, .erv-case-move { transition: none; }
}
</style>
