<script setup lang="ts">
import { computed } from 'vue'
import ArtifactChips from '../app-shell/ArtifactChips.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import TaskRing from '../agent-tasks/TaskRing.vue'
import type { ThreadLabels, ThreadTaskDetail, ThreadTaskRef } from './thread'

// A task's tab in the work area: goal, where it is, steps, what happened, artifacts and what you decided
const props = defineProps<{
  task?: ThreadTaskRef
  detail?: ThreadTaskDetail
  labels: ThreadLabels
  loading?: boolean
}>()

const emit = defineEmits<{
  open: [name: string]
  show: []
}>()

const steps = computed(() => props.detail?.steps ?? [])
const done = computed(() => props.task?.steps?.done ?? steps.value.filter(s => s.done).length)
const total = computed(() => props.task?.steps?.total ?? steps.value.length)
</script>

<template>
  <div v-if="loading" class="grid gap-5 px-1 pt-1" aria-busy="true">
    <Skeleton width="60%" :height="12" />
    <div class="grid gap-2">
      <Skeleton width="92%" :height="10" />
      <Skeleton width="56%" :height="10" />
    </div>
    <div class="grid gap-3.5">
      <div v-for="w in [148, 168, 92, 120]" :key="w" class="flex items-center gap-3">
        <Skeleton :width="14" :height="14" radius="50%" /><Skeleton :width="w" :height="9" />
      </div>
    </div>
  </div>

  <EmptyState v-else-if="!task" bare tall :title="labels.noTask" :text="labels.noTaskText" icon="i-hugeicons-task-01" />

  <div v-else class="grid gap-5 px-1 pt-0.5 pb-4 text-[13px] text-(--as-text)">
    <div class="grid gap-2">
      <div class="flex items-center gap-2.5">
        <TaskRing :value="total ? done / total : 0" :done="task.done" />
        <h2 class="m-0 min-w-0 flex-1 truncate text-sm font-medium text-(--as-ink)" dir="auto">
          {{ task.title }}
        </h2>
        <span v-if="total" class="ath-num text-xs text-(--as-faint)">{{ done }}/{{ total }}</span>
      </div>
      <p class="m-0 text-(--as-muted)" dir="auto">
        {{ task.status }}
      </p>
      <p v-if="detail?.goal" class="m-0 mt-1 text-(--as-text)" dir="auto">
        {{ detail.goal }}
      </p>
    </div>

    <dl v-if="detail?.project || detail?.started" class="m-0 grid grid-cols-[76px_1fr] [&>*]:flex [&>*]:h-7 [&>*]:items-center">
      <template v-if="detail.project">
        <dt class="text-xs text-(--as-muted)">
          Project
        </dt>
        <dd class="m-0 text-(--as-ink)">
          {{ detail.project }}
        </dd>
      </template>
      <template v-if="detail.started">
        <dt class="text-xs text-(--as-muted)">
          Started
        </dt>
        <dd class="m-0 text-(--as-ink)">
          {{ detail.started }}
        </dd>
      </template>
    </dl>

    <section v-if="steps.length" class="grid gap-2" aria-label="Steps">
      <h3 class="m-0 text-xs font-medium text-(--as-muted)">
        Steps
      </h3>
      <ol class="m-0 grid list-none gap-0.5 p-0">
        <li v-for="(s, i) in steps" :key="i" class="flex h-7 items-center gap-2.5" :class="s.done ? 'text-(--as-muted)' : 'text-(--as-ink)'">
          <span class="ath-step" :data-done="s.done || undefined" aria-hidden="true">
            <UIcon v-if="s.done" name="i-hugeicons-tick-02" class="size-2.5" />
          </span>
          <span class="min-w-0 flex-1 truncate" dir="auto">{{ s.label }}<span class="sr-only">{{ s.done ? ', done' : '' }}</span></span>
        </li>
      </ol>
    </section>

    <section v-if="detail?.history?.length" class="grid gap-2" aria-label="So far">
      <h3 class="m-0 text-xs font-medium text-(--as-muted)">
        So far
      </h3>
      <ul class="m-0 grid list-none gap-1.5 p-0">
        <li v-for="h in detail.history" :key="h" class="flex gap-2.5" dir="auto">
          <span class="mt-2 size-1 shrink-0 rounded-full bg-(--as-faint)" aria-hidden="true" />{{ h }}
        </li>
      </ul>
    </section>

    <section v-if="detail?.artifacts?.length" class="grid gap-2" aria-label="Artifacts">
      <h3 class="m-0 text-xs font-medium text-(--as-muted)">
        Artifacts
      </h3>
      <ArtifactChips :names="detail.artifacts" @open="emit('open', $event)" />
    </section>

    <section v-if="detail?.decided?.length" class="grid gap-2" aria-label="Decided">
      <h3 class="m-0 text-xs font-medium text-(--as-muted)">
        Decided
      </h3>
      <ul class="m-0 grid list-none gap-1.5 p-0">
        <li v-for="d in detail.decided" :key="d" class="flex items-center gap-2.5 text-(--as-ink)" dir="auto">
          <UIcon name="i-hugeicons-tick-02" class="size-3.5 shrink-0 text-(--as-file-sheet)" />{{ d }}
        </li>
      </ul>
    </section>

    <div>
      <button type="button" class="ath-link -ml-1.5" @click="emit('show')">
        {{ labels.showInTasks }}
        <UIcon name="i-hugeicons-arrow-right-01" class="ml-1 size-3.5" />
      </button>
    </div>
  </div>
</template>

<style>
.ath-step {
  display: grid;
  place-items: center;
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.2px var(--as-faint);
}
.ath-step[data-done] {
  background: var(--as-accent);
  box-shadow: none;
  color: var(--as-main);
}
</style>
