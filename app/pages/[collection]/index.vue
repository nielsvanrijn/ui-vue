<script setup lang="ts">
const route = useRoute()
const collection = computed(() => findCollection(String(route.params.collection)))

if (!collection.value) {
  throw createError({ statusCode: 404, statusMessage: 'Collection not found', fatal: true })
}

const categories = computed(() => (collection.value ? treeOf(collection.value.id) : []))
const progress = computed(() => collection.value && progressOf(collection.value.id))
const anchor = (name: string) => name.toLowerCase().replace(/\W+/g, '-')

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

    <nav class="mt-8 flex flex-wrap gap-1.5" aria-label="Categories">
      <UButton
        v-for="c in categories"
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

    <section v-for="c in categories" :id="anchor(c.name)" :key="c.name" class="mt-10 scroll-mt-24">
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
            <UPageCard
              v-for="entry in list.entries"
              :key="entry.slug"
              :title="entry.name"
              :description="entry.description"
              :to="`/${entry.collection}/${entry.slug}`"
            >
              <template v-if="entry.tier === 'pro'" #leading>
                <UBadge label="Own build" color="neutral" variant="subtle" size="sm" />
              </template>
            </UPageCard>
          </UPageGrid>
        </div>
      </template>
    </section>
  </UPageBody>
</template>
