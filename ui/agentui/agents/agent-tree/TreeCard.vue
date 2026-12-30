<script setup lang="ts">
import { computed, inject, type Component } from 'vue'
import { climbing, sameCard, STATUS, toolIcon, treeKey, type TreeAgent } from './tree'

const props = defineProps<{ id: string, depth: number, pos: number, size: number }>()

const { byId, folded, windowId, clickable, select, toggleFold, resolve, timeOf, costOf } = inject(treeKey)!
// What it looks like, without what runs on; a card that is leaving keeps what it last showed
const a = computed<TreeAgent>((old) => {
  const next = byId.value.get(props.id)
  return next && !(old && sameCard(old, next)) ? next : old!
})
const current = computed<TreeAgent>(old => byId.value.get(props.id) ?? old!)
const cost = computed(() => costOf(current.value))
const time = computed(() => timeOf(current.value))
const climbs = computed(() => climbing(current.value))
</script>

<template>
  <div
    class="agt-card agt-tile flex h-full flex-col rounded-lg px-2.5 pt-2.5 pb-2 outline-none"
    :class="[
      (a.status === 'queued' || a.status === 'stopped') && 'opacity-60',
      clickable && 'cursor-pointer focus-visible:ring-2 focus-visible:ring-primary',
    ]"
    role="treeitem"
    :aria-label="`${a.name}, ${STATUS[a.status].label}`"
    :aria-level="depth + 1"
    :aria-posinset="pos"
    :aria-setsize="size"
    :aria-expanded="a.children?.length ? !folded.has(a.id) : undefined"
    :tabindex="clickable ? 0 : undefined"
    @click="select(a)"
    @keydown.enter="select(a, $event)"
  >
    <div class="flex h-7.5 items-start gap-2">
      <span class="agt-tile mt-1 grid size-5.5 shrink-0 place-items-center rounded-md text-highlighted" aria-hidden="true">
        <UIcon v-if="a.avatar && toolIcon(a.avatar)" :name="toolIcon(a.avatar)!.icon" class="size-[13px]" :style="{ color: toolIcon(a.avatar)!.color }" />
        <component :is="(a.avatar as Component)" v-else-if="a.avatar" class="size-[13px]" />
        <UIcon v-else name="i-lucide-bot" class="size-[13px]" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[13px] leading-4 font-medium text-highlighted" :title="a.name">{{ a.name }}</span>
        <span v-if="a.model" class="agt-dim block truncate text-[11px] leading-3.5">{{ a.model }}</span>
      </span>
      <UPopover
        v-if="a.status === 'waiting' || a.status === 'failed'"
        :open="windowId === a.id"
        :content="{ align: 'end', sideOffset: 6 }"
        @update:open="(o: boolean) => (windowId = o ? a.id : null)"
      >
        <button
          type="button"
          class="flex h-4.5 shrink-0 cursor-pointer items-center gap-1 rounded-[4px] pr-1.5 pl-1 text-[11px] leading-4 font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-current"
          :class="STATUS[a.status].cls"
          :aria-expanded="windowId === a.id"
          @click.stop
          @keydown.enter.stop
        >
          <UIcon :name="STATUS[a.status].icon" class="agt-status size-3" />{{ STATUS[a.status].label }}
        </button>
        <template #content>
          <div class="w-64 p-3 text-[12px]" role="dialog" :aria-label="`${a.name} – ${STATUS[a.status].label}`">
            <p class="m-0 mb-1 font-medium text-highlighted">{{ a.name }}</p>
            <p class="m-0 mb-3 text-muted">{{ a.status === 'waiting' ? (a.ask ?? 'Waiting for your answer.') : (a.error ?? 'Something went wrong.') }}</p>
            <div v-if="a.status === 'waiting'" class="flex gap-2">
              <UButton label="Approve" size="xs" @click="resolve(a, 'approve')" />
              <UButton label="Reject" size="xs" color="neutral" variant="outline" @click="resolve(a, 'reject')" />
            </div>
            <div v-else class="flex gap-2">
              <UButton label="Retry" icon="i-lucide-rotate-ccw" size="xs" @click="resolve(a, 'retry')" />
              <UButton label="Dismiss" size="xs" color="neutral" variant="outline" @click="resolve(a, 'dismiss')" />
            </div>
          </div>
        </template>
      </UPopover>
      <span v-else class="flex h-4.5 shrink-0 items-center gap-1 rounded-[4px] pr-1.5 pl-1 text-[11px] leading-4 font-medium whitespace-nowrap" :class="STATUS[a.status].cls">
        <svg v-if="a.status === 'running'" class="size-3 animate-[spin_.9s_linear_infinite]" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-opacity=".25" stroke-width="2.5" /><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg>
        <UIcon v-else :name="STATUS[a.status].icon" class="agt-status size-3" :class="a.status === 'done' && 'agt-status-done'" />{{ STATUS[a.status].label }}
      </span>
    </div>

    <p class="agt-muted m-0 mx-[-2px] mt-1 mb-[-3px] line-clamp-2 px-0.5 pt-0.5 pb-[3px] text-[12px] leading-4" :title="a.task">
      <span v-if="a.tools?.length" class="mr-1.5 inline-flex -space-x-1 align-top" aria-hidden="true">
        <span v-for="(t, k) in a.tools.slice(0, 3)" :key="k" class="agt-tile grid size-4 place-items-center rounded-[4px]">
          <UIcon v-if="toolIcon(t)" :name="toolIcon(t)!.icon" class="size-2.5" :class="!toolIcon(t)!.color && 'text-highlighted'" :style="{ color: toolIcon(t)!.color }" />
          <component :is="(t as Component)" v-else class="size-2.5" />
        </span>
      </span>{{ a.task }}
    </p>

    <div class="mt-auto flex h-5 items-center text-[11px] leading-4 tabular-nums">
      <span v-if="current.cost !== undefined || a.children?.length" class="agt-cost font-medium"><span :class="climbs && 'agt-shine'">{{ cost }}</span></span>
      <span v-if="time" class="agt-dim whitespace-pre"> · {{ time }}</span>
      <button
        v-if="a.children?.length"
        type="button"
        class="agt-dim ml-auto flex h-5 cursor-pointer items-center gap-0.5 rounded-[5px] pr-1 pl-1.5 text-[11px] leading-5 font-medium outline-none hover:bg-elevated focus-visible:ring-2 focus-visible:ring-primary"
        :aria-label="`${folded.has(a.id) ? 'Show' : 'Hide'} ${a.children.length} sub-agent${a.children.length === 1 ? '' : 's'} of ${a.name}`"
        :aria-expanded="!folded.has(a.id)"
        @click.stop="toggleFold(a)"
        @keydown.enter.stop
      >
        {{ folded.has(a.id) ? '+' : '' }}{{ a.children.length }}
        <UIcon name="i-hugeicons-arrow-down-01" class="agt-chev size-3 transition-transform duration-300" :class="folded.has(a.id) && '-rotate-90'" />
      </button>
    </div>
  </div>
</template>
