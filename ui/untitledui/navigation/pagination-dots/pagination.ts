import { computed, ref, watch, type Ref } from 'vue'

export interface PaginationIndicatorProps {
  /** Total number of pages */
  total: number
  /** Current page (1-based), for `v-model:page` */
  page?: number
  /** Initial page when `page` is not bound */
  defaultPage?: number
  /** Pages shown on each side of the current one before the list collapses */
  siblingCount?: number
  size?: 'md' | 'lg'
  /** On a rounded translucent card, for use over images */
  framed?: boolean
}

export type PaginationItem = { type: 'page', value: number, isCurrent: boolean } | { type: 'ellipsis', key: number }

const range = (start: number, end: number) => Array.from({ length: end - start + 1 }, (_, i) => i + start)

export function paginationItems(total: number, page: number, siblingCount: number): PaginationItem[] {
  const pageItem = (value: number): PaginationItem => ({ type: 'page', value, isCurrent: value === page })
  if (siblingCount * 2 + 5 >= total) return range(1, total).map(pageItem)

  const left = Math.max(page - siblingCount, 1)
  const right = Math.min(page + siblingCount, total)
  const showLeft = left > 2
  const showRight = right < total - 1
  const edgeCount = siblingCount * 2 + 3

  if (!showLeft && showRight)
    return [...range(1, edgeCount).map(pageItem), { type: 'ellipsis', key: edgeCount + 1 }, pageItem(total)]
  if (showLeft && !showRight)
    return [pageItem(1), { type: 'ellipsis', key: total - edgeCount }, ...range(total - edgeCount + 1, total).map(pageItem)]
  return [pageItem(1), { type: 'ellipsis', key: left - 1 }, ...range(left, right).map(pageItem), { type: 'ellipsis', key: right + 1 }, pageItem(total)]
}

/** Controlled when `page` is bound, otherwise starts at `defaultPage` */
export function usePagination(props: PaginationIndicatorProps, emit: (e: 'update:page', page: number) => void) {
  const inner: Ref<number> = ref(props.page ?? props.defaultPage ?? 1)
  watch(() => props.page, (p) => { if (p !== undefined) inner.value = p })
  const current = computed(() => props.page ?? inner.value)
  const items = computed(() => paginationItems(props.total, current.value, props.siblingCount ?? 1))
  function select(page: number) {
    inner.value = page
    emit('update:page', page)
  }
  return { items, select }
}
