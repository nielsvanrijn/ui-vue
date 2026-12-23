<script setup lang="ts" generic="T extends string">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import type { SegmentOption } from '../../navigation/segmented-control/SegmentedControl.vue'

// Demo chrome for screens: the screen above, a 52px bar below with the demo's states and,
// as on the original's full-screen page, a Light / Dark switch for the page's colour mode.
defineProps<{ options: SegmentOption<T>[] }>()
const state = defineModel<T>({ required: true })
defineSlots<{ default?: () => unknown }>()

type Theme = 'light' | 'dark'
const THEMES: SegmentOption<Theme>[] = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]
// Unknown until mounted, so the first render matches the server's
const theme = ref<Theme>()
let observer: MutationObserver | undefined

const read = (): Theme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')

// Same class and storage key as @nuxtjs/color-mode; the docs site syncs its own state from the class
function setTheme(value: Theme) {
  theme.value = value
  const html = document.documentElement
  html.classList.remove(value === 'dark' ? 'light' : 'dark')
  html.classList.add(value)
  try {
    localStorage.setItem('nuxt-color-mode', value)
  }
  catch {}
}

onMounted(() => {
  theme.value = read()
  // Follows the page when its own colour toggle changes the mode
  observer = new MutationObserver(() => (theme.value = read()))
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <slot />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center gap-1.5">
      <SegmentedControl v-model="state" size="sm" variant="tray" aria-label="Demo state" :options="options" />
      <!-- Remounts once the mode is known, so the pill doesn't glide there on load -->
      <SegmentedControl
        :key="theme ? 'known' : 'unknown'"
        :model-value="theme"
        size="sm"
        variant="tray"
        aria-label="Theme"
        :options="THEMES"
        @update:model-value="setTheme"
      />
    </div>
  </div>
</template>
