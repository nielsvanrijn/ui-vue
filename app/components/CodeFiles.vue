<script setup lang="ts">
const props = defineProps<{ entry: CatalogEntry }>()

// Loaded when the Code tab opens, so the sources are in neither the page nor its payload
const files = shallowRef<SourceFile[]>()
const failed = ref(false)
let run = 0
async function load() {
  const id = ++run
  files.value = undefined
  failed.value = false
  try {
    const loaded = await sourcesFor(props.entry)
    if (id === run) files.value = loaded
  }
  catch {
    if (id === run) failed.value = true
  }
}
onMounted(load)
watch(() => props.entry, load)

const copied = ref<string | null>(null)
async function copy(file: SourceFile) {
  await navigator.clipboard.writeText(file.code)
  copied.value = file.name
  setTimeout(() => (copied.value = null), 1400)
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="failed" role="alert" class="flex items-center gap-3 rounded-lg border border-default p-4 text-sm text-muted">
      The source could not be loaded.
      <UButton label="Try again" color="neutral" variant="outline" size="xs" @click="load" />
    </div>
    <div v-else-if="!files" role="status" aria-label="Loading the source" class="overflow-hidden rounded-lg border border-default">
      <div class="h-9 border-b border-default bg-elevated/50" />
      <div class="h-[32rem]" />
    </div>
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
