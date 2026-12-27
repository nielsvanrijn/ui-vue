<script setup lang="ts">
const route = useRoute()
const collection = computed(() => findCollection(String(route.params.collection)))

if (!collection.value) {
  throw createError({ statusCode: 404, statusMessage: 'Collection not found', fatal: true })
}

const categories = computed(() => (collection.value ? treeOf(collection.value.id) : []))
const progress = computed(() => collection.value && progressOf(collection.value.id))
const anchor = categoryAnchor
const total = computed(() => categories.value.reduce((n, c) => n + c.count, 0))

// Kept per collection, so the back button returns to the same filtered list
const query = useState(`filter:${String(route.params.collection)}`, () => '')
const docs = computed(() => new Map(catalog.filter(e => e.collection === collection.value?.id)
  .map(e => [e.slug, searchDoc(e.name, `${e.category} ${e.group ?? ''}`, e.description)])))
const shown = computed<CategoryTree[]>(() => {
  const words = queryWords(query.value)
  if (!words.length) return categories.value
  const keep = (list: CatalogEntry[]) => list.filter(e => scoreDoc(docs.value.get(e.slug)!, words) > 0)
  return categories.value.map((c) => {
    const entries = keep(c.entries)
    const groups = c.groups.map(g => ({ ...g, entries: keep(g.entries) })).filter(g => g.entries.length)
    return { ...c, entries, groups, count: entries.length + groups.reduce((n, g) => n + g.entries.length, 0) }
  }).filter(c => c.count)
})
const found = computed(() => shown.value.reduce((n, c) => n + c.count, 0))

// A link to a category that the filter hides clears the filter
function showAnchor() {
  const id = route.hash.slice(1)
  if (!id || shown.value.some(c => anchor(c.name) === id) || !categories.value.some(c => anchor(c.name) === id)) return
  query.value = ''
  nextTick(() => document.getElementById(id)?.scrollIntoView())
}
onMounted(showAnchor)
watch(() => route.hash, showAnchor)

useHead({ title: () => collection.value?.name })
</script>

<template>
  <UPageBody v-if="collection" :class="collection.theme">
    <UPageHeader :title="collection.name" :description="collection.description" headline="Collection">
      <template #links>
        <UButton
          v-if="collection.source"
          :to="collection.source.url"
          target="_blank"
          :label="`Visit ${collection.source.name}`"
          trailing-icon="i-lucide-arrow-up-right"
          color="neutral"
          variant="outline"
          size="sm"
        />
      </template>
    </UPageHeader>

    <CollectionNotice :collection="collection" class="mt-6" />

    <CatalogProgress v-if="progress" :progress="progress" />

    <div class="mt-8">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <UInput
          v-model="query"
          icon="i-lucide-search"
          :placeholder="`Filter ${total} items`"
          :aria-label="`Filter ${collection.name}`"
          class="w-full sm:w-64"
          :ui="{ base: 'text-base sm:text-sm', trailing: 'pe-1' }"
          autocomplete="off"
          spellcheck="false"
          @keydown.esc="query = ''"
        >
          <template v-if="query" #trailing>
            <UButton icon="i-lucide-x" color="neutral" variant="link" size="sm" aria-label="Clear the filter" @click="query = ''" />
          </template>
        </UInput>
        <p class="text-xs text-muted tabular-nums" role="status">
          <template v-if="query.trim()">
            {{ found }} of {{ total }} items
          </template>
        </p>
      </div>
      <nav v-if="shown.length" class="mt-3 flex flex-wrap gap-1.5" aria-label="Categories">
        <UButton
          v-for="c in shown"
          :key="c.name"
          :to="`#${anchor(c.name)}`"
          :icon="categoryIcon(c.name)"
          color="neutral"
          variant="soft"
          size="xs"
        >
          {{ c.name }} <span class="text-dimmed tabular-nums">{{ c.count }}</span>
        </UButton>
      </nav>
      <div v-else class="mt-6 grid justify-items-center gap-3 rounded-[10px] border border-dashed border-default px-6 py-14 text-center">
        <UIcon name="i-lucide-search-x" class="size-6 text-dimmed" />
        <p class="max-w-full break-words text-sm text-muted">
          Nothing in {{ collection.name }} matches “{{ query.trim() }}”.
        </p>
        <UButton label="Clear the filter" color="neutral" variant="outline" size="sm" @click="query = ''" />
      </div>
    </div>

    <section v-for="c in shown" :id="anchor(c.name)" :key="c.name" class="mt-10 scroll-mt-24">
      <h2 class="mb-4 flex items-center gap-2 text-sm font-semibold text-highlighted">
        <UIcon :name="categoryIcon(c.name)" class="size-4 text-dimmed" />
        {{ c.name }}
        <span class="font-normal text-dimmed">{{ c.count }}</span>
      </h2>

      <template v-for="list in [{ name: '', entries: c.entries }, ...c.groups]" :key="list.name">
        <div v-if="list.entries.length" :class="list.name && 'mt-6'">
          <h3 v-if="list.name" class="mb-3 text-xs font-medium text-muted">
            {{ list.name }}
          </h3>
          <UPageGrid>
            <ItemCard v-for="entry in list.entries" :key="entry.slug" :entry="entry" />
          </UPageGrid>
        </div>
      </template>
    </section>
  </UPageBody>
</template>
