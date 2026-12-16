<script setup lang="ts">
const groups = categoriesOf()
</script>

<template>
  <UPageBody>
    <UPageHeader
      title="ui-vue"
      description="A collection of Vue components I come across, rebuilt on Nuxt UI. Every component works in Nuxt and in plain Vue with @nuxt/ui/vite."
    />

    <section v-for="group in groups" :key="group.key" class="mt-10">
      <h2 class="mb-4 text-sm font-semibold text-muted">
        {{ group.collection }} · {{ group.category }}
      </h2>
      <UPageGrid>
        <UPageCard
          v-for="entry in group.entries"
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
    </section>
  </UPageBody>
</template>
