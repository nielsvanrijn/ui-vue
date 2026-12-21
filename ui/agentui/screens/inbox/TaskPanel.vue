<script lang="ts">
import type { InboxTaskStatus } from './inbox'

const STATUS: Record<InboxTaskStatus, string> = { waiting: 'Waiting on you', running: 'Running', done: 'Done', paused: 'Paused' }
</script>

<script setup lang="ts">
import { computed } from 'vue'
import ArtifactChips from '../app-shell/ArtifactChips.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { agoLong, type InboxItem, type InboxLabels, type InboxTask } from './inbox'

const props = defineProps<{
  name?: string
  task?: InboxTask
  /** Done items of this task */
  decided: InboxItem[]
  now: number
  labels: InboxLabels
  loading?: boolean
}>()

const emit = defineEmits<{
  open: [name: string]
}>()

const steps = computed(() => props.task?.steps ?? [])
const doneSteps = computed(() => steps.value.filter(s => s.state === 'done').length)
const stepWord = (s: string | undefined) => (s === 'done' ? ', done' : s === 'waiting' ? ', waiting on you' : s === 'running' ? ', in progress' : '')
</script>

<template>
  <div v-if="loading" class="grid gap-5 px-1 pt-1" aria-busy="true">
    <div class="grid gap-2">
      <Skeleton width="92%" :height="10" />
      <Skeleton width="56%" :height="10" />
    </div>
    <div class="grid gap-[18px] pt-1">
      <div v-for="w in [112, 72, 80]" :key="w" class="grid grid-cols-[76px_1fr] items-center">
        <span class="text-xs text-(--as-muted)">{{ ['Status', 'Project', 'Started'][[112, 72, 80].indexOf(w)] }}</span>
        <Skeleton :width="w" :height="9" />
      </div>
    </div>
    <div class="grid gap-2.5">
      <h3 class="m-0 text-xs font-medium text-(--as-muted)">
        Steps
      </h3>
      <div class="ibt-steps -mx-2.5 grid gap-[18px] rounded-[10px] px-2.5 py-2">
        <div v-for="w in [148, 168, 92, 120]" :key="w" class="flex items-center gap-3">
          <Skeleton :width="14" :height="14" radius="50%" /><Skeleton :width="w" :height="9" />
        </div>
      </div>
    </div>
  </div>

  <EmptyState v-else-if="!task" class="ibt-empty flex-1" bare tall :title="labels.noTask" :text="labels.noTaskText" icon="i-hugeicons-check-list" />

  <div v-else class="grid gap-5 px-1 pt-0.5 pb-4 text-[13px]">
    <div class="grid gap-5">
      <p v-if="task.goal" class="m-0 text-[13px]/5 text-(--as-text)" dir="auto">
        {{ task.goal }}
      </p>
      <dl class="m-0 grid grid-cols-[76px_1fr] [&>*]:flex [&>*]:h-[30px] [&>*]:items-center">
        <template v-if="task.status">
          <dt class="text-xs text-(--as-muted)">
            Status
          </dt>
          <dd class="m-0 gap-1.5 text-(--as-ink)">
            <span class="ibt-pie" :data-status="task.status" :style="{ '--p': steps.length ? doneSteps / steps.length : 0 }" aria-hidden="true" />
            {{ STATUS[task.status] }}
            <span v-if="steps.length" class="text-(--as-faint) tabular-nums">{{ doneSteps }}/{{ steps.length }}</span>
          </dd>
        </template>
        <template v-if="task.project">
          <dt class="text-xs text-(--as-muted)">
            Project
          </dt>
          <dd class="m-0 text-(--as-ink)">
            {{ task.project }}
          </dd>
        </template>
        <template v-if="task.started">
          <dt class="text-xs text-(--as-muted)">
            Started
          </dt>
          <dd class="m-0 text-(--as-ink)">
            {{ task.started }}
          </dd>
        </template>
      </dl>
    </div>

    <section v-if="steps.length" class="grid gap-2.5" aria-label="Steps">
      <h3 class="m-0 text-xs font-medium text-(--as-muted)">
        Steps
      </h3>
      <ol class="ibt-steps -mx-2.5 m-0 grid list-none rounded-[10px] px-2.5 py-1">
        <li v-for="(s, i) in steps" :key="i" class="ibt-step relative flex h-7 items-center gap-3" :data-state="s.state ?? 'todo'">
          <span class="ibt-dot" aria-hidden="true">
            <UIcon v-if="s.state === 'done'" name="i-hugeicons-tick-02" class="size-2.5" />
          </span>
          <span class="min-w-0 flex-1 truncate" dir="auto">{{ s.label }}<span class="sr-only">{{ stepWord(s.state) }}</span></span>
          <span v-if="s.state === 'waiting'" class="ibt-needs rounded-[5px] px-1.5 text-[11px]/[18px] font-medium" aria-hidden="true">Needs you</span>
        </li>
      </ol>
    </section>

    <section v-if="task.artifacts?.length" class="grid gap-2.5" aria-label="Artifacts">
      <h3 class="m-0 flex gap-1.5 text-xs font-medium text-(--as-muted)">
        Artifacts <span class="font-normal text-(--as-faint) tabular-nums">{{ task.artifacts.length }}</span>
      </h3>
      <ArtifactChips :names="task.artifacts" @open="emit('open', $event)" />
    </section>

    <section v-if="decided.length" class="grid gap-2.5" aria-label="Decided">
      <h3 class="m-0 text-xs font-medium text-(--as-muted)">
        Decided
      </h3>
      <ul class="ibt-decided -mx-2.5 m-0 grid list-none gap-1 rounded-[10px] p-1">
        <li v-for="d in decided" :key="d.id" class="flex gap-2.5 rounded-lg px-2.5 py-2">
          <UIcon name="i-hugeicons-tick-02" class="mt-[3px] size-3.5 shrink-0 text-[#5fc88a]" />
          <span class="grid min-w-0">
            <span class="truncate text-(--as-ink)" dir="auto">{{ d.question }}</span>
            <span class="truncate text-xs text-(--as-muted)">{{ d.done!.answer }} · {{ agoLong(now - d.done!.at) }}</span>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style>
.ibt-steps, .ibt-decided { background: var(--as-hover); box-shadow: 0 0 0 0.5px var(--as-line-soft); }
.ibt-step { color: var(--as-muted); }
.ibt-step[data-state="waiting"], .ibt-step[data-state="running"] { color: var(--as-ink); }
.ibt-step + .ibt-step::before {
  content: "";
  position: absolute;
  left: 6.5px;
  top: -7px;
  height: 14px;
  width: 1px;
  background: var(--as-line-strong);
}
.ibt-dot {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.2px var(--as-faint);
  background: var(--as-card);
}
[data-state="done"] > .ibt-dot { background: var(--as-accent); box-shadow: none; color: var(--as-card); }
[data-state="waiting"] > .ibt-dot { box-shadow: inset 0 0 0 1.5px #f2a15c; }
[data-state="running"] > .ibt-dot { box-shadow: inset 0 0 0 1.5px var(--as-accent); }
.ibt-needs { color: #b85f00; background: rgba(242, 138, 46, 0.14); }
.dark .ibt-needs { color: #ffb35c; background: rgba(242, 138, 46, 0.16); }
.ibt-pie {
  flex: none;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.2px var(--as-muted);
  background: conic-gradient(var(--as-muted) calc(var(--p) * 360deg), transparent 0) content-box;
  padding: 2.5px;
}
.ibt-empty { padding-bottom: 40px; }
</style>
