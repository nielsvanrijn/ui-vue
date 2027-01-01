<script lang="ts">
import type { Theme, ThemeSwitchVariant } from './theme-transition'

/** The icon in light and in dark */
const FACES: Record<ThemeSwitchVariant, [light: string, dark: string]> = {
  reveal: ['i-hugeicons-sun-03', 'i-hugeicons-moon-02'],
  eclipse: ['i-hugeicons-eclipse', 'i-hugeicons-moon-eclipse'],
  split: ['i-hugeicons-contrast', 'i-hugeicons-moon-star'],
  rise: ['i-hugeicons-sunrise', 'i-hugeicons-moonset'],
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{
  /** The current theme */
  theme: Theme
  /** Names the page transition and sets the icons with their small move */
  variant?: ThemeSwitchVariant
  /** Accessible name; "Switch to dark mode" or "Switch to light mode" by default */
  label?: string
  /** A 38px square without the text */
  iconOnly?: boolean
}>(), {
  variant: 'reveal',
  label: undefined,
  iconOnly: false,
})
const emit = defineEmits<{
  /** Pressed: the opposite theme, the variant and the button, to run the page transition with */
  themeChange: [next: Theme, variant: ThemeSwitchVariant, trigger: HTMLElement]
}>()

const next = computed<Theme>(() => props.theme === 'light' ? 'dark' : 'light')

/** The stored theme usually arrives just after mount. That correction does not animate, later changes do */
const settled = ref(false)
let frame = 0
onMounted(() => {
  frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => (settled.value = true))))
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <button
    type="button"
    class="arc-ths-button relative inline-flex flex-none cursor-pointer touch-manipulation items-center justify-center gap-2 border text-[13px]/[18.85px] font-medium whitespace-nowrap text-highlighted outline-offset-2 outline-(--arc-accent-strong)/72 select-none focus-visible:outline-2"
    :class="[iconOnly ? 'size-9.5 rounded-xl' : 'h-8 rounded-[13px] px-3', settled && 'arc-ths-settled']"
    :data-variant="variant"
    :data-theme="theme"
    :aria-label="label ?? `Switch to ${next} mode`"
    :aria-pressed="theme === 'dark'"
    @click="emit('themeChange', next, variant, $event.currentTarget as HTMLElement)"
  >
    <span class="grid size-5 flex-none place-items-center text-(--arc-link)" aria-hidden="true">
      <!-- Both stay mounted, so a second press turns the swap around -->
      <span v-for="(icon, i) in FACES[variant]" :key="icon" class="arc-ths-face col-start-1 row-start-1 grid" :data-face="i ? 'dark' : 'light'">
        <UIcon :name="icon" class="size-4" />
      </span>
    </span>
    <span v-if="!iconOnly">Switch theme</span>
  </button>
</template>

<style>
.arc-ths-button {
  --icon-stroke: 1.6;
  --arc-ths-step: black;
  --arc-ths-by: 9%;
  --arc-ths-edge: 45%;
  border-color: color-mix(in oklab, var(--ui-border) var(--arc-ths-edge), var(--ui-bg));
  background: var(--ui-bg);
  -webkit-tap-highlight-color: transparent;
  transition: color 0.14s var(--arc-ease-standard), background 0.14s var(--arc-ease-standard), border-color 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring);
}
.dark .arc-ths-button { --arc-ths-step: white; --arc-ths-by: 8%; --arc-ths-edge: 65%; }
.arc-ths-button:active { transform: scale(0.97); background: color-mix(in oklab, var(--ui-bg) calc(100% - var(--arc-ths-by) / 2), var(--arc-ths-step)); }
@media (hover: hover) and (pointer: fine) {
  .arc-ths-button:hover {
    border-color: color-mix(in oklab, var(--ui-border) calc(100% - var(--arc-ths-by)), var(--arc-ths-step));
    background: color-mix(in oklab, var(--ui-bg) calc(100% - var(--arc-ths-by) / 2), var(--arc-ths-step));
  }
}
/* A 44px target for a finger, without growing */
@media (pointer: coarse) {
  .arc-ths-button::after { position: absolute; inset: min(0px, (100% - 44px) / 2); content: ''; }
}

.arc-ths-button[data-variant='reveal'] { --arc-ths-hide: rotate(-30deg) scale(0.75); }
.arc-ths-button[data-variant='eclipse'] { --arc-ths-hide: translateX(5px) scale(0.8); }
.arc-ths-button[data-variant='split'] { --arc-ths-hide: scaleX(0.75); }
.arc-ths-button[data-variant='rise'] { --arc-ths-hide: translateY(6px); }
.arc-ths-button[data-theme='light'] [data-face='dark'],
.arc-ths-button[data-theme='dark'] [data-face='light'] { opacity: 0; transform: var(--arc-ths-hide); }
@media (prefers-reduced-motion: no-preference) {
  .arc-ths-settled .arc-ths-face { transition: transform 0.24s var(--arc-ease-spring), opacity 0.14s var(--arc-ease-standard); }
}
@media (prefers-reduced-motion: reduce) {
  .arc-ths-button { transition: none; }
}

/* The page transition. Only while theme-transition.ts runs one, so other view transitions keep their own look */
html[data-arc-theme]::view-transition-group(root) { animation: none; }
html[data-arc-theme]::view-transition-image-pair(root) { isolation: auto; }
html[data-arc-theme]::view-transition-old(root) { animation: none; mix-blend-mode: normal; }
html[data-arc-theme]::view-transition-new(root) { mix-blend-mode: normal; }
html[data-arc-theme='split']::view-transition-new(root) { animation: arc-ths-split 0.38s var(--arc-ease-standard) both; }
html[data-arc-theme='rise']::view-transition-new(root) { animation: arc-ths-rise 0.36s var(--arc-ease-standard) both; }
@keyframes arc-ths-split {
  from { clip-path: inset(49% 0); }
  to { clip-path: inset(0); }
}
@keyframes arc-ths-rise {
  from { clip-path: inset(100% 0 0); }
  to { clip-path: inset(0); }
}
</style>
