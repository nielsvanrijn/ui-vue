<script setup lang="ts">
// The palette and its search data load on first use, or when the pointer or focus reaches the button
const load = () => import('./SiteSearch.vue')
const SiteSearch = defineAsyncComponent(load)
const warm = () => void load().catch(() => {})

const open = ref(false)
const used = ref(false)
const loading = ref(false)
async function show() {
  loading.value = true
  // A failed download leaves the button ready for another try
  const ready = await load().then(() => true, () => false)
  loading.value = false
  if (!ready) return
  used.value = true
  open.value = true
}

function onKey(e: KeyboardEvent) {
  if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return
  // The Command Menu demo uses the same shortcut
  if (!open.value && document.querySelector('[data-preview-stage] .cmk')) return
  e.preventDefault()
  if (open.value) open.value = false
  else show()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <UButton
    color="neutral"
    variant="outline"
    size="sm"
    :icon="loading ? 'i-lucide-loader-circle' : 'i-lucide-search'"
    aria-label="Search all components"
    aria-haspopup="dialog"
    aria-keyshortcuts="Meta+K Control+K"
    class="hidden w-48 text-muted sm:flex"
    :ui="{ leadingIcon: loading ? 'animate-spin' : '' }"
    @pointerenter="warm"
    @focus="warm"
    @click="show"
  >
    Search
    <span class="ms-auto flex gap-0.5">
      <UKbd value="meta" size="sm" />
      <UKbd value="K" size="sm" />
    </span>
  </UButton>
  <UButton
    color="neutral"
    variant="ghost"
    :icon="loading ? 'i-lucide-loader-circle' : 'i-lucide-search'"
    aria-label="Search all components"
    aria-haspopup="dialog"
    class="sm:hidden"
    :ui="{ leadingIcon: loading ? 'animate-spin' : '' }"
    @pointerenter="warm"
    @focus="warm"
    @click="show"
  />
  <SiteSearch v-if="used" v-model:open="open" />
</template>
