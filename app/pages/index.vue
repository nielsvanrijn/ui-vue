<template>
  <UPageBody>
    <UPageHeader
      title="ui-vue"
      description="Vue components I come across, rebuilt on Nuxt UI. Every component works in Nuxt and in plain Vue with @nuxt/ui/vite. Pick a collection to browse it."
    />

    <div class="mt-8 grid items-start gap-5 md:grid-cols-2">
      <CollectionCard v-for="c in collections" :key="c.id" :collection="c" />

      <div class="grid min-h-48 place-items-center self-stretch rounded-[10px] border border-dashed border-default p-6 text-center">
        <div>
          <UIcon name="i-lucide-folder-plus" class="size-6 text-dimmed" />
          <p class="mt-2 text-sm font-medium text-highlighted">
            More collections later
          </p>
          <p class="mt-1 text-sm text-muted">
            Each source gets its own folder under ui/.
          </p>
        </div>
      </div>
    </div>
  </UPageBody>
</template>
