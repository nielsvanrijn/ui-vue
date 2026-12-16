<script setup lang="ts">
import { inject } from 'vue'
import type { Entry } from './tree'
import { TREE } from './tree'

defineOptions({ name: 'TreeViewBranch' })
defineProps<{ entries: Entry[] }>()
const ctx = inject(TREE)!

function isOpen(e: Entry) {
  const o = e.kids !== null && ctx.open.value.has(e.id)
  if (o) ctx.seen.add(e.id)
  return o
}
function onRow(e: Entry) {
  if (e.node.disabled) return
  ctx.select(e)
  if (e.kids) ctx.setOpen(e.id, !ctx.open.value.has(e.id))
}
// The chevron only opens and closes – it doesn't select
function onChev(e: Entry) {
  if (!e.node.disabled) ctx.setOpen(e.id, !ctx.open.value.has(e.id))
}
</script>

<template>
  <li
    v-for="e in entries"
    :key="e.id"
    :ref="el => ctx.register(e.id, el as HTMLElement | null)"
    role="treeitem"
    class="tvc__item"
    :data-id="e.id"
    :aria-level="e.depth + 1"
    :aria-posinset="e.pos"
    :aria-setsize="e.size"
    :aria-expanded="e.kids ? isOpen(e) : undefined"
    :aria-selected="e.id === ctx.selected.value"
    :aria-disabled="e.node.disabled || undefined"
    :aria-labelledby="`${ctx.uid}-l${e.n}`"
    :aria-describedby="e.node.meta != null ? `${ctx.uid}-m${e.n}` : undefined"
    :tabindex="e.id === ctx.stop.value ? 0 : -1"
    @focus="$event.target === $event.currentTarget && ctx.focused(e.id)"
  >
    <!-- A disabled row takes no focus from a press – the focus stays where it was -->
    <div
      class="tvc__row"
      :style="{ '--tvc-d': e.depth }"
      @mousedown="e.node.disabled && $event.preventDefault()"
      @click="onRow(e)"
    >
      <span class="tvc__chev" aria-hidden="true" @click="e.kids && ($event.stopPropagation(), onChev(e))">
        <svg v-if="e.kids" width="12" height="12" viewBox="0 0 24 24" fill="none">
          <path d="M9 6c0 0 6 4.42 6 6s-6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>
      <span v-if="e.node.icon" class="tvc__icon" aria-hidden="true">
        <UIcon :name="(isOpen(e) && e.node.openIcon) || e.node.icon" mode="svg" />
      </span>
      <span :id="`${ctx.uid}-l${e.n}`" class="tvc__label" dir="auto" :title="e.node.label">{{ e.node.label }}</span>
      <span v-if="e.node.meta != null" :id="`${ctx.uid}-m${e.n}`" class="tvc__meta" dir="auto">{{ e.node.meta }}</span>
    </div>
    <div v-if="e.kids" class="tvc__fold" :data-open="isOpen(e) || undefined">
      <ul role="group" class="tvc__group" :style="{ '--tvc-d': e.depth + 1 }">
        <template v-if="isOpen(e) || ctx.seen.has(e.id)">
          <TreeViewBranch v-if="e.kids.length" :entries="e.kids" />
          <li v-else role="none" class="tvc__empty" :style="{ '--tvc-d': e.depth + 1 }">{{ ctx.emptyText.value }}</li>
        </template>
      </ul>
    </div>
  </li>
</template>
