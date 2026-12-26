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
    <UPageHeader :title="entry.name" :description="entry.description" :headline="entry.category">
      <template #links>
        <UBadge v-if="entry.tier === 'pro'" label="Own build from the public docs" color="neutral" variant="subtle" />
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
  </UPageBody>
</template>
