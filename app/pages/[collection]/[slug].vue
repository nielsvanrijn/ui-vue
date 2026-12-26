<script setup lang="ts">
const route = useRoute()
const entry = computed(() => findEntry(String(route.params.collection), String(route.params.slug)))

if (!entry.value) {
  throw createError({ statusCode: 404, statusMessage: 'Component not found', fatal: true })
}

const collection = computed(() => entry.value && findCollection(entry.value.collection))
const stage = computed(() => ({ ...collection.value?.stage, ...entry.value?.stage }))
const demo = computed(() => entry.value && demoFor(entry.value))
const { data: files } = await useAsyncData(
  () => `sources:${entry.value?.dir}`,
  () => (entry.value ? sourcesFor(entry.value) : Promise.resolve([])),
)

// Previous and next follow the sidebar's order within the collection
const neighbours = computed(() => {
  const list = entry.value ? orderOf(entry.value.collection) : []
  const i = list.findIndex(e => e.slug === entry.value?.slug)
  return { prev: i > 0 ? list[i - 1] : undefined, next: i >= 0 ? list[i + 1] : undefined }
})
const linkTo = (e: CatalogEntry) => `/${e.collection}/${e.slug}`

// The title below names the item itself
const crumbs = computed(() => {
  const e = entry.value
  if (!e) return []
  const base = `/${e.collection}`
  return [
    { label: collection.value?.name ?? e.collection, to: base },
    { label: e.category, to: `${base}#${categoryAnchor(e.category)}` },
    ...(e.group ? [{ label: e.group }] : []),
  ]
})

const copied = ref<string | null>(null)
async function copy(file: SourceFile) {
  await navigator.clipboard.writeText(file.code)
  copied.value = file.name
  setTimeout(() => (copied.value = null), 1400)
}

useHead({ title: () => entry.value?.name })
</script>

<template>
  <!-- The original's doc column: at most 894px, centred in the content column -->
  <UPageBody v-if="entry" class="mx-auto w-full max-w-[894px]" :class="collection?.theme">
    <UPageHeader :title="entry.name" :description="entry.description">
      <template #headline>
        <UBreadcrumb :items="crumbs" class="min-w-0" />
      </template>
      <template #links>
        <UBadge v-if="entry.tier === 'pro'" label="Own build from the public docs" color="neutral" variant="subtle" />
        <div class="flex gap-1">
          <UTooltip :text="neighbours.prev?.name ?? ''" :disabled="!neighbours.prev">
            <UButton
              icon="i-lucide-arrow-left"
              color="neutral"
              variant="outline"
              size="sm"
              :to="neighbours.prev && linkTo(neighbours.prev)"
              :disabled="!neighbours.prev"
              :aria-label="neighbours.prev ? `Previous: ${neighbours.prev.name}` : 'No previous item'"
            />
          </UTooltip>
          <UTooltip :text="neighbours.next?.name ?? ''" :disabled="!neighbours.next">
            <UButton
              icon="i-lucide-arrow-right"
              color="neutral"
              variant="outline"
              size="sm"
              :to="neighbours.next && linkTo(neighbours.next)"
              :disabled="!neighbours.next"
              :aria-label="neighbours.next ? `Next: ${neighbours.next.name}` : 'No next item'"
            />
          </UTooltip>
        </div>
      </template>
    </UPageHeader>

    <UTabs :items="[{ label: 'Preview', slot: 'preview' as const }, { label: 'Code', slot: 'code' as const }]" variant="link" class="mt-6">
      <template #preview>
        <ScreenStage v-if="entry.category === 'Screens'">
          <component :is="demo" v-if="demo" />
        </ScreenStage>
        <DemoStage v-else :block="entry.category === 'Blocks'" v-bind="stage">
          <component :is="demo" v-if="demo" />
        </DemoStage>
      </template>

      <template #code>
        <div class="space-y-6">
          <div v-for="file in files" :key="file.name" class="overflow-hidden rounded-lg border border-default">
            <div class="flex items-center justify-between border-b border-default bg-elevated/50 px-3 py-1.5">
              <code class="text-xs text-muted">{{ file.name }}</code>
              <UButton
                :icon="copied === file.name ? 'i-lucide-check' : 'i-lucide-copy'"
                :aria-label="`Copy ${file.name}`"
                color="neutral"
                variant="ghost"
                size="xs"
                @click="copy(file)"
              />
            </div>
            <pre class="max-h-[32rem] overflow-auto p-4 text-xs leading-relaxed"><code>{{ file.code }}</code></pre>
          </div>
        </div>
      </template>
    </UTabs>

    <nav v-if="neighbours.prev || neighbours.next" aria-label="Previous and next" class="mt-12 grid gap-3 sm:grid-cols-2">
      <NuxtLink
        v-if="neighbours.prev"
        :to="linkTo(neighbours.prev)"
        class="group flex flex-col gap-1 rounded-lg border border-default p-4 transition-colors hover:bg-elevated/50"
      >
        <span class="flex items-center gap-1.5 text-xs text-muted">
          <UIcon name="i-lucide-arrow-left" class="size-3.5 transition-transform group-hover:-translate-x-0.5" />
          Previous
        </span>
        <span class="text-sm font-medium text-highlighted">{{ neighbours.prev.name }}</span>
      </NuxtLink>
      <NuxtLink
        v-if="neighbours.next"
        :to="linkTo(neighbours.next)"
        class="group flex flex-col items-end gap-1 rounded-lg border border-default p-4 text-right transition-colors hover:bg-elevated/50 sm:col-start-2"
      >
        <span class="flex items-center gap-1.5 text-xs text-muted">
          Next
          <UIcon name="i-lucide-arrow-right" class="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
        <span class="text-sm font-medium text-highlighted">{{ neighbours.next.name }}</span>
      </NuxtLink>
    </nav>
  </UPageBody>
</template>
