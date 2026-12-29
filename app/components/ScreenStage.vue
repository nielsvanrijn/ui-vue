<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, useTemplateRef, watch } from 'vue'
import { portalTargetInjectionKey } from '@nuxt/ui/composables'
import { useOnScreen } from '../../ui/motion'
import { useRest } from '../utils/rest'

// Screens are laid out on a fixed 1440 × 900 canvas and scaled down to the stage's width, so they
// render as on a desktop. Full screen drops the scaling and gives the screen the whole viewport.
const W = 1440
const H = 900

const stage = useTemplateRef<HTMLElement>('stage')
const portal = useTemplateRef<HTMLElement>('portal')
const scale = ref(0)
const full = ref(false)
const onScreen = useOnScreen(stage)
useRest(stage, () => !onScreen.value && !full.value)
let observer: ResizeObserver | undefined

// Menus, popovers, tooltips and modals of the screen teleport into the canvas, so they scale with it
provide(portalTargetInjectionKey, computed(() => portal.value ?? 'body'))

// A screen's ScreenStateBar shows the exit button in its own row, so it covers no screen content
const hasBar = ref(false)
// An open shell drawer has its close button where the corner button sits
const drawerOpen = ref(false)
provide('ui-vue:screen-full', { full, hasBar, drawerOpen, exit: () => (full.value = false) })

const canvasStyle = computed(() => full.value
  ? { width: '100%', height: '100%' }
  : { width: `${W}px`, height: `${H}px`, transform: `scale(${scale.value})` })

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !full.value || e.defaultPrevented) return
  const target = e.target instanceof Element ? e.target : null
  if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return
  if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return
  full.value = false
}

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry) scale.value = entry.contentRect.width / W
  })
  if (stage.value) observer.observe(stage.value)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onKey)
  document.documentElement.style.overflow = ''
})
watch(full, (v) => {
  document.documentElement.style.overflow = v ? 'hidden' : ''
})
</script>

<template>
  <div>
    <div class="mb-2 flex justify-end">
      <UButton
        :icon="full ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'"
        :label="full ? 'Exit full screen' : 'Full screen'"
        color="neutral"
        variant="ghost"
        size="xs"
        @click="full = !full"
      />
    </div>
    <div
      ref="stage"
      data-preview-stage
      class="relative rounded-[18px] bg-(--aui-stage) shadow-[inset_0_0_0_1px_var(--ui-border)]"
      :class="!full && 'overflow-hidden'"
      :style="{ aspectRatio: `${W} / ${H}` }"
    >
      <div
        v-if="scale || full"
        class="origin-top-left"
        :class="full ? 'fixed inset-0 z-[60] bg-(--aui-page)' : 'absolute top-0 left-0'"
        :style="canvasStyle"
      >
        <slot />
        <!-- Above the screen's own z-indexed layers; only its teleported children take pointer events -->
        <div ref="portal" class="pointer-events-none absolute inset-0 z-[100] *:pointer-events-auto" />
        <!-- Screens without a state bar: a small corner button -->
        <UButton
          v-if="full && !hasBar && !drawerOpen"
          icon="i-lucide-minimize-2"
          aria-label="Exit full screen"
          color="neutral"
          variant="soft"
          size="xs"
          class="fixed top-2.5 right-2.5 z-[61]"
          @click="full = false"
        />
      </div>
    </div>
  </div>
</template>
