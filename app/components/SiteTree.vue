<script setup lang="ts">
import type { TreeItem } from '@nuxt/ui'
import { NuxtLink } from '#components'

interface NavNode extends TreeItem {
  key: string
  to?: string
  meta?: string
  children?: NavNode[]
}

const route = useRoute()

const itemKey = (collection: string, slug: string) => `i:${collection}/${slug}`

const tree = computed<NavNode[]>(() =>
  collections.map((c) => {
    const leaf = (e: CatalogEntry): NavNode => ({ key: itemKey(c.id, e.slug), label: e.name, to: `/${c.id}/${e.slug}` })
    return {
      key: `c:${c.id}`,
      label: c.name,
      icon: c.icon ?? 'i-lucide-library',
      children: [
        { key: `o:${c.id}`, label: 'Overview', icon: 'i-lucide-layout-grid', to: `/${c.id}` },
        ...treeOf(c.id).map(cat => ({
          key: `k:${c.id}/${cat.name}`,
          label: cat.name,
          icon: categoryIcon(cat.name),
          meta: String(cat.count),
          children: [
            ...cat.groups.map(g => ({ key: `g:${c.id}/${cat.name}/${g.name}`, label: g.name, meta: String(g.entries.length), children: g.entries.map(leaf) })),
            ...cat.entries.map(leaf),
          ],
        })),
      ],
    }
  }),
)

const query = ref('')
const words = computed(() => queryWords(query.value))

/** Items need one word in their own name, the rest may be in the branches above; a branch found by name alone stays whole */
function narrow(list: NavNode[], above: string): NavNode[] {
  return list.flatMap((n) => {
    const own = normalize(n.label ?? '')
    const all = `${above} ${own}`
    const found = words.value.every(w => all.includes(w)) && words.value.some(w => own.includes(w))
    if (!n.children) return found && n.key.startsWith('i:') ? [n] : []
    const children = narrow(n.children, all)
    if (children.length) return [{ ...n, meta: n.meta && String(leavesOf(children).length), children }]
    return found ? [n] : []
  })
}
const leavesOf = (list: NavNode[]): NavNode[] => list.flatMap(n => (n.children ? leavesOf(n.children) : n.key.startsWith('i:') ? [n] : []))
const branchesOf = (list: NavNode[]): string[] => list.flatMap(n => (n.children ? [n.key, ...branchesOf(n.children)] : []))

const items = computed(() => (words.value.length ? narrow(tree.value, '') : tree.value))
const results = computed(() => leavesOf(items.value))

// Keys of every node by route, with the keys of its ancestors
const index = computed(() => {
  const map = new Map<string, { node: NavNode, ancestors: string[] }>()
  const walk = (list: NavNode[], trail: string[]) => {
    for (const n of list) {
      if (n.to) map.set(n.to, { node: n, ancestors: trail })
      if (n.children) walk(n.children, [...trail, n.key])
    }
  }
  walk(tree.value, [])
  return map
})

const current = computed(() => index.value.get(route.path.replace(/\/$/, '') || '/'))

// Derived from the route alone, so server and client render the same first tree
const expanded = ref<string[]>([...new Set([...collections.map(c => `c:${c.id}`), ...(current.value?.ancestors ?? [])])])
watch(() => current.value?.ancestors, (keys) => {
  const add = (keys ?? []).filter(k => !expanded.value.includes(k))
  if (add.length) expanded.value = [...expanded.value, ...add]
})

// A filtered tree opens in full; its own folding is dropped with the filter
const unfolded = ref<string[]>([])
watch(words, () => (unfolded.value = words.value.length ? branchesOf(items.value) : []), { flush: 'sync' })
const shown = computed({
  get: () => (words.value.length ? unfolded.value : expanded.value),
  set: keys => words.value.length ? (unfolded.value = keys) : (expanded.value = keys),
})

// Bring the current page's row into view inside the scrolling aside, without moving the page
const root = useTemplateRef<{ $el: HTMLElement }>('root')
function reveal() {
  const row = root.value?.$el.querySelector<HTMLElement>('[aria-current="page"]')
  let box = row?.parentElement
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement
  if (!row || !box) return
  const r = row.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  // The filter covers the top of the box
  if (r.top < b.top + 64 || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 3
}
onMounted(() => nextTick(reveal))
watch(() => route.path, () => nextTick(reveal))

function clear() {
  query.value = ''
  nextTick(reveal)
}
function onFilterKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && query.value) {
    // Only clears; the menu drawer around it stays open
    e.preventDefault()
    e.stopPropagation()
    clear()
  }
  else if (e.key === 'Enter' && !e.isComposing && words.value.length && results.value[0]?.to) navigateTo(results.value[0].to)
  else if (e.key === 'ArrowDown') {
    e.preventDefault()
    root.value?.$el.querySelector<HTMLElement>('[role="treeitem"]')?.focus()
  }
}

// Selection follows the route: links navigate, branches only open and close
function onSelect(e: { preventDefault: () => void, detail: { originalEvent: Event } }, item: NavNode) {
  e.preventDefault()
  const keyboard = e.detail.originalEvent instanceof KeyboardEvent
  if (item.to) {
    if (keyboard) navigateTo(item.to)
  }
  else if (keyboard) {
    shown.value = shown.value.includes(item.key) ? shown.value.filter(k => k !== item.key) : [...shown.value, item.key]
  }
}
</script>

<template>
  <div>
    <div class="sticky top-0 z-10 bg-(--stn-bg,var(--aui-page)) px-2.5 pt-4 pb-3">
      <UInput
        v-model="query"
        icon="i-lucide-search"
        placeholder="Filter components"
        aria-label="Filter components"
        size="sm"
        class="w-full"
        :ui="{ base: 'text-base min-[861px]:text-xs', trailing: 'pe-0.5' }"
        autocomplete="off"
        spellcheck="false"
        @keydown="onFilterKey"
      >
        <template v-if="query" #trailing>
          <UButton icon="i-lucide-x" color="neutral" variant="link" size="xs" aria-label="Clear the filter" @click="clear" />
        </template>
      </UInput>
      <p class="sr-only" role="status">
        <template v-if="words.length">{{ results.length }} {{ results.length === 1 ? 'item' : 'items' }}</template>
      </p>
    </div>
    <UTree
      v-if="items.length"
      ref="root"
      v-model:expanded="shown"
      :items="items"
      :model-value="current?.node"
      :get-key="(i: NavNode) => i.key"
      color="neutral"
      size="sm"
      :on-select="onSelect"
      :ui="{ listWithChildren: 'ms-3.5' }"
      aria-label="Components"
    >
      <template #item-wrapper="{ item, selected }">
        <component
          :is="item.to ? NuxtLink : 'div'"
          :to="item.to"
          :aria-current="selected && item.to ? 'page' : undefined"
          :class="item.children ? 'stn stn-branch' : 'stn'"
        >
          <UIcon v-if="item.icon" :name="item.icon" class="stn-icon" />
          <span class="truncate">{{ item.label }}</span>
          <span v-if="item.meta" class="stn-meta">{{ item.meta }}</span>
        </component>
      </template>
    </UTree>
    <p v-else class="px-2.5 py-2 text-xs break-words text-muted">
      Nothing matches “{{ query.trim() }}”.
    </p>
  </div>
</template>

<style>
/* One short class per row: the open rows are in the HTML of every page */
.stn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  /* Leaves line up with the labels behind a chevron */
  padding: 6px 10px 6px 30px;
  font-size: 12px;
  line-height: 16px;
  color: var(--ui-text-muted);
  cursor: pointer;
  user-select: none;
  outline: none;
  transition: color 150ms cubic-bezier(0.4, 0, 0.2, 1);
}
.stn::before {
  content: "";
  position: absolute;
  inset: 1px 0;
  z-index: -1;
  border-radius: 6px;
  transition: background-color 150ms cubic-bezier(0.4, 0, 0.2, 1);
}
@media (hover: hover) {
  .stn:hover { color: var(--ui-text-highlighted); }
  .stn:hover::before { background: color-mix(in oklab, var(--ui-bg-elevated) 50%, transparent); }
}
.stn:focus-visible::before { outline: 3px solid color-mix(in oklab, var(--ui-bg-inverted) 25%, transparent); }
.stn[data-selected] { font-weight: 500; color: var(--ui-text-highlighted); }
.stn[data-selected]::before { background: var(--ui-bg-elevated); }
.stn-branch { padding-inline-start: 10px; }
/* Lucide's chevron-right, as a mask so the path is not repeated per row */
.stn-branch::after {
  content: "";
  order: -1;
  flex: none;
  width: 14px;
  height: 14px;
  background: var(--ui-text-dimmed);
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='none' stroke='%23000' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='m9 18 6-6-6-6'/%3E%3C/svg%3E") center / contain no-repeat;
  transition: rotate 200ms cubic-bezier(0.4, 0, 0.2, 1);
}
.stn-branch[data-expanded]::after { rotate: 90deg; }
.stn-icon { flex: none; width: 16px; height: 16px; color: var(--ui-text-dimmed); }
.stn-meta { margin-inline-start: auto; color: var(--ui-text-dimmed); font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  .stn-branch::after { transition: none; }
}
</style>
