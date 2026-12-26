<script setup lang="ts">
import { usePagination, type PaginationIndicatorProps } from './pagination'

const props = withDefaults(defineProps<PaginationIndicatorProps>(), { page: undefined, size: 'md', siblingCount: 1 })
const emit = defineEmits<{ 'update:page': [page: number] }>()

const { items, select } = usePagination(props, emit)
const sizes = {
  md: { root: 'gap-2', framed: 'p-2', button: 'h-1.5 after:-inset-x-1.5 after:-inset-y-2' },
  lg: { root: 'gap-3', framed: 'p-3', button: 'h-2 after:-inset-x-2 after:-inset-y-3' },
}
</script>

<template>
  <!-- No intrinsic width: the lines share the width given by a class or the parent -->
  <nav
    aria-label="Pagination Navigation"
    class="flex h-max"
    :class="[sizes[size].root, framed && [sizes[size].framed, 'rounded-full bg-default/90 backdrop-blur']]"
  >
    <template v-for="(item, index) in items" :key="index">
      <button
        v-if="item.type === 'page'"
        type="button"
        role="listitem"
        :aria-current="item.isCurrent ? 'page' : undefined"
        :aria-label="`Page ${item.value}`"
        class="relative w-full cursor-pointer rounded-full outline-primary after:absolute focus-visible:outline-2 focus-visible:outline-offset-2"
        :class="[sizes[size].button, item.isCurrent ? 'bg-primary dark:bg-(--ui-color-neutral-300)' : 'bg-accented']"
        @click="select(item.value)"
      />
      <span v-else aria-hidden="true" />
    </template>
  </nav>
</template>
