<script setup lang="ts">
import { computed } from 'vue'
import FinderDocIcon from './FinderDocIcon.vue'
import FinderFolderIcon from './FinderFolderIcon.vue'
import { countAll, extOf, STATUS_DOT, STATUS_LABEL, summary, typeName, type FinderAgent, type FinderItem } from './finder'

const props = defineProps<{
  /** The selection, or the open folder when nothing is selected */
  item: FinderItem | null
  roots: FinderAgent[]
  title?: string
  subtitle?: string
}>()
defineSlots<{ logo?: (props: { logo: string }) => unknown }>()

const run = computed(() => countAll(props.roots))
const rows = computed<{ label: string, value: string, dot?: string, logo?: string, folder?: boolean, tone?: string }[]>(() => {
  const it = props.item
  if (!it) {
    return [
      { label: 'Agents', value: String(run.value.agents) },
      { label: 'Tool calls', value: String(run.value.calls) },
      ...(run.value.failed ? [{ label: 'Failed calls', value: String(run.value.failed), dot: STATUS_DOT.failed, tone: 'text-[#ff453a]' }] : []),
      { label: 'Tokens', value: run.value.tokens.toLocaleString('en-US') },
      ...(run.value.cost ? [{ label: 'Cost', value: `$${run.value.cost.toFixed(2)}` }] : []),
    ]
  }
  if (it.kind === 'agent') {
    const a = it.agent
    return [
      ...(a.status ? [{ label: 'Status', value: STATUS_LABEL[a.status], dot: STATUS_DOT[a.status] }] : []),
      ...(a.model ? [{ label: 'Model', value: a.model, logo: a.logo }] : []),
      ...(a.tokens != null ? [{ label: 'Tokens', value: a.tokens.toLocaleString('en-US') }] : []),
      ...(a.cost != null ? [{ label: 'Cost', value: `$${a.cost.toFixed(2)}` }] : []),
      ...(a.updated ? [{ label: 'Updated', value: a.updated }] : []),
    ]
  }
  const f = it.file
  return [
    ...(f.tool ? [{ label: 'Tool', value: f.tool, logo: f.logo }] : []),
    { label: 'Result', value: f.failed ? 'Failed' : 'Succeeded', dot: f.failed ? STATUS_DOT.failed : STATUS_DOT.done },
    ...(f.duration ? [{ label: 'Duration', value: f.duration }] : []),
    { label: 'Called by', value: it.agent.name, folder: true },
    ...(f.updated ? [{ label: 'Updated', value: f.updated }] : []),
  ]
})
</script>

<template>
  <div class="grid content-start gap-3 px-4 pt-5 pb-3 text-center">
    <div class="grid justify-items-center gap-3">
      <template v-if="item?.kind === 'file'">
        <FinderDocIcon :label="extOf(item.file)" :failed="item.file.failed" size="lg">
          <slot v-if="item.file.logo" name="logo" :logo="item.file.logo">
            <UIcon :name="item.file.logo" class="size-6" />
          </slot>
        </FinderDocIcon>
      </template>
      <template v-else>
        <FinderFolderIcon class="h-16 w-20" :seed="item?.agent.id ?? 'root'" :running="item?.agent.status === 'running'" />
        <span v-if="item?.agent.status === 'running'" class="block h-1 w-18 overflow-hidden rounded-full bg-accented">
          <span v-if="item.agent.progress != null" class="block h-full rounded-full bg-[#0a84ff] transition-[width] duration-700" :style="{ width: `${Math.round(item.agent.progress * 100)}%` }" />
          <span v-else class="afd-indeterminate block h-full w-1/3 rounded-full bg-[#0a84ff]" />
        </span>
      </template>
    </div>
    <div class="grid gap-0.5">
      <p class="m-0 text-[15px] font-semibold break-words text-highlighted">{{ item ? item.name : title }}</p>
      <p class="m-0 text-xs text-dimmed">
        <template v-if="!item">{{ roots.length }} {{ roots.length === 1 ? 'agent' : 'agents' }}, {{ roots.filter(a => a.status === 'running').length }} running</template>
        <template v-else-if="item.kind === 'agent'">Agent · {{ summary(item.agent) }}</template>
        <template v-else>{{ typeName(item.file) }}<template v-if="item.file.size"> · {{ item.file.size }}</template></template>
      </p>
    </div>
    <p v-if="!item ? subtitle : item.kind === 'agent' ? item.agent.task : item.file.detail" class="m-0 text-xs leading-4 text-muted">
      {{ !item ? subtitle : item.kind === 'agent' ? item.agent.task : item.file.detail }}
    </p>
    <div class="grid text-left text-xs">
      <p class="m-0 border-b border-default pb-1.5 text-xs font-semibold text-highlighted">
        {{ !item ? 'This run' : item.kind === 'agent' ? 'Information' : 'Tool call' }}
      </p>
      <dl class="m-0 grid">
        <div v-for="row in rows" :key="row.label" class="flex min-w-0 items-center justify-between gap-3 border-b border-default py-1 last:border-b-0">
          <dt class="shrink-0 text-dimmed">{{ row.label }}</dt>
          <dd class="m-0 flex min-w-0 items-center gap-1.5 text-highlighted tabular-nums" :class="row.tone">
            <span v-if="row.dot" class="size-1.5 shrink-0 rounded-full" :class="row.dot" />
            <slot v-if="row.logo" name="logo" :logo="row.logo">
              <UIcon :name="row.logo" class="size-3.5 shrink-0" />
            </slot>
            <FinderFolderIcon v-if="row.folder" class="h-3 w-3.5 shrink-0" :seed="row.value" plain />
            <span class="truncate">{{ row.value }}</span>
          </dd>
        </div>
      </dl>
    </div>
  </div>
</template>
