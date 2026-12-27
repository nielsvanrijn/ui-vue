<script setup lang="ts">
import type { CommandPaletteGroup, CommandPaletteItem } from '@nuxt/ui'

interface Hit extends CommandPaletteItem {
  label: string
  /** Where it lives: collection, category and group */
  place: string
  text?: string
  still?: Preview
}

const open = defineModel<boolean>('open', { default: false })
const query = ref('')
const words = computed(() => queryWords(query.value))
const baseURL = useRuntimeConfig().app.baseURL
const LIMIT = 60

const items = catalog.map((e) => {
  const place = [findCollection(e.collection)?.name ?? e.collection, e.category, ...(e.group ? [e.group] : [])]
  return {
    doc: searchDoc(e.name, place.join(' '), e.description),
    hit: {
      label: e.name,
      place: place.join(' · '),
      text: e.description,
      icon: categoryIcon(e.category),
      still: previewOf(e, baseURL),
      to: `/${e.collection}/${e.slug}`,
    } as Hit,
  }
})

const places = collections.flatMap((c) => {
  const cats = treeOf(c.id)
  const total = cats.reduce((n, cat) => n + cat.count, 0)
  return [
    { doc: searchDoc(c.name, '', ''), top: true, hit: { label: c.name, place: `Collection · ${total} items`, icon: c.icon ?? 'i-lucide-library', to: `/${c.id}` } as Hit },
    ...cats.map(cat => ({
      doc: searchDoc(cat.name, c.name, ''),
      top: false,
      hit: { label: cat.name, place: `${c.name} · ${cat.count} items`, icon: categoryIcon(cat.name), to: `/${c.id}#${categoryAnchor(cat.name)}` } as Hit,
    })),
  ]
})

const matches = computed(() => (words.value.length
  ? items.map(i => ({ hit: i.hit, score: scoreDoc(i.doc, words.value) }))
      .filter(m => m.score)
      .sort((a, b) => b.score - a.score || a.hit.label.localeCompare(b.hit.label, 'en'))
      .map(m => m.hit)
  : []))

const groups = computed<CommandPaletteGroup[]>(() => {
  if (!words.value.length) {
    return [
      { id: 'collections', label: 'Collections', ignoreFilter: true, items: places.filter(p => p.top).map(p => p.hit) },
      { id: 'categories', label: 'Categories', ignoreFilter: true, items: places.filter(p => !p.top).map(p => p.hit) },
    ]
  }
  const phrase = words.value.join(' ')
  const near = places.filter(p => p.doc.name.startsWith(phrase)).slice(0, 4).map(p => p.hit)
  return [
    { id: 'places', label: 'Collections and categories', ignoreFilter: true, items: near },
    { id: 'items', label: 'Items', ignoreFilter: true, items: matches.value.slice(0, LIMIT) },
  ].filter(g => g.items?.length)
})

const status = computed(() => {
  const n = matches.value.length
  if (!words.value.length) return `${items.length} items in ${collections.length} collections`
  return n > LIMIT ? `First ${LIMIT} of ${n} items` : `${n} ${n === 1 ? 'item' : 'items'}`
})

// The name in pieces, with the typed words marked
function pieces(name = '') {
  const list = words.value.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!list.length) return [{ text: name, hit: false }]
  return name.split(new RegExp(`(${list.join('|')})`, 'gi')).map((text, i) => ({ text, hit: i % 2 === 1 })).filter(p => p.text)
}

function close() {
  open.value = false
}
// After a choice the new page keeps its scroll position: returning the focus would scroll back to it
let chosen = false
function choose() {
  chosen = true
  close()
}
function onCloseFocus(e: Event) {
  if (chosen) e.preventDefault()
}
watch(open, (v) => {
  if (!v) return
  query.value = ''
  chosen = false
})
</script>

<template>
  <!-- Above a screen demo in full screen (z-60). On phones it sits at the top, clear of the keyboard -->
  <UModal
    v-model:open="open"
    title="Search"
    description="Find a component by name, collection, category or description"
    :content="{ onCloseAutoFocus: onCloseFocus }"
    :ui="{
      overlay: 'z-[70]',
      content: 'z-[70] top-2 sm:top-[12vh] translate-y-0 w-[calc(100vw-1rem)] max-w-2xl h-[min(60dvh,30rem)] sm:h-[min(76dvh,34rem)]',
    }"
  >
    <template #content>
      <UCommandPalette
        v-model:search-term="query"
        :groups="groups"
        :fuse="{ resultLimit: LIMIT }"
        :input="{ fixed: true, autocomplete: 'off' }"
        placeholder="Search components"
        close
        class="h-full"
        :ui="{ content: 'flex-1', item: 'items-center gap-2.5' }"
        @update:model-value="choose"
        @update:open="close"
      >
        <template #item-leading="{ item }">
          <span class="grid h-10 w-16 shrink-0 place-items-center overflow-hidden rounded bg-(--aui-stage) ring ring-default">
            <template v-if="item.still">
              <img :src="item.still.light" alt="" class="size-full object-cover dark:hidden" loading="lazy" decoding="async">
              <img :src="item.still.dark" alt="" class="hidden size-full object-cover dark:block" loading="lazy" decoding="async">
            </template>
            <UIcon v-else-if="item.icon" :name="item.icon" class="size-4 text-dimmed" />
          </span>
        </template>
        <template #item-label="{ item }">
          <span class="text-highlighted"><template v-for="(p, i) in pieces(item.label)" :key="i"><mark v-if="p.hit" class="bg-primary/15 text-primary">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>{{ ' ' }}<span class="ms-1.5 text-xs text-dimmed">{{ item.place }}</span>
        </template>
        <template #item-description="{ item }">
          <span v-if="item.text" class="text-xs">{{ item.text }}</span>
        </template>
        <template #empty>
          <span class="break-words">Nothing matches “{{ query.trim() }}”.</span>
        </template>
        <template #footer>
          <div class="flex items-center justify-between gap-3 px-2 py-1 text-xs text-muted">
            <span role="status" class="tabular-nums">{{ status }}</span>
            <span class="hidden items-center gap-3 sm:flex" aria-hidden="true">
              <span class="flex items-center gap-1"><UKbd value="arrowup" size="sm" /><UKbd value="arrowdown" size="sm" /> Move</span>
              <span class="flex items-center gap-1"><UKbd value="enter" size="sm" /> Open</span>
              <span class="flex items-center gap-1"><UKbd value="escape" size="sm" /> Close</span>
            </span>
          </div>
        </template>
      </UCommandPalette>
    </template>
  </UModal>
</template>
