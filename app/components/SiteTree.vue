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

const items = computed<NavNode[]>(() =>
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

// Keys of every node by route, with the keys of its ancestors
const index = computed(() => {
  const map = new Map<string, { node: NavNode, ancestors: string[] }>()
  const walk = (list: NavNode[], trail: string[]) => {
    for (const n of list) {
      if (n.to) map.set(n.to, { node: n, ancestors: trail })
      if (n.children) walk(n.children, [...trail, n.key])
    }
  }
  walk(items.value, [])
  return map
})

const current = computed(() => index.value.get(route.path.replace(/\/$/, '') || '/'))

// Derived from the route alone, so server and client render the same first tree
const expanded = ref<string[]>([...new Set([...collections.map(c => `c:${c.id}`), ...(current.value?.ancestors ?? [])])])
watch(() => current.value?.ancestors, (keys) => {
  const add = (keys ?? []).filter(k => !expanded.value.includes(k))
  if (add.length) expanded.value = [...expanded.value, ...add]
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
  if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 3
}
onMounted(() => nextTick(reveal))
watch(() => route.path, () => nextTick(reveal))

// Selection follows the route: links navigate, branches only open and close
function onSelect(e: { preventDefault: () => void, detail: { originalEvent: Event } }, item: NavNode) {
  e.preventDefault()
  const keyboard = e.detail.originalEvent instanceof KeyboardEvent
  if (item.to) {
    if (keyboard) navigateTo(item.to)
  }
  else if (keyboard) {
    expanded.value = expanded.value.includes(item.key) ? expanded.value.filter(k => k !== item.key) : [...expanded.value, item.key]
  }
}
</script>

<template>
  <UTree
    ref="root"
    v-model:expanded="expanded"
    :items="items"
    :model-value="current?.node"
    :get-key="(i: NavNode) => i.key"
    color="neutral"
    size="sm"
    :on-select="onSelect"
    :ui="{ listWithChildren: 'ms-3.5' }"
    aria-label="Components"
  >
    <template #item-wrapper="{ item, expanded: open, selected, ui }">
      <component
        :is="item.to ? NuxtLink : 'div'"
        :to="item.to"
        :aria-current="selected && item.to ? 'page' : undefined"
        :class="[ui.link({ selected, disabled: false }), 'cursor-pointer', selected ? 'text-highlighted font-medium before:bg-elevated' : 'text-muted hover:text-default hover:before:bg-elevated/50']"
      >
        <UIcon v-if="item.children" name="i-lucide-chevron-right" :class="['size-3.5 shrink-0 text-dimmed transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-90']" />
        <span v-else class="size-3.5 shrink-0" />
        <UIcon v-if="item.icon" :name="item.icon" :class="ui.linkLeadingIcon({ class: 'size-4 text-dimmed' })" />
        <span :class="ui.linkLabel()">{{ item.label }}</span>
        <span v-if="item.meta" :class="ui.linkTrailing({ class: 'text-xs tabular-nums text-dimmed' })">{{ item.meta }}</span>
      </component>
    </template>
  </UTree>
</template>
