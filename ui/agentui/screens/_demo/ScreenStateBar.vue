<script setup lang="ts" generic="T extends string">
import { inject, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, type Ref } from 'vue'
import type { SegmentOption } from '../../navigation/segmented-control/SegmentedControl.vue'

// Demo chrome for screens: the screen above, a 52px strip below with the demo's states and,
// as on the original's full-screen page, a Light / Dark switch for the page's colour mode.
// Like the original's, the switches look the same in both modes and centre under the page panel.
defineProps<{ options: SegmentOption<T>[] }>()
const state = defineModel<T>({ required: true })
defineSlots<{ default?: () => unknown }>()

type Theme = 'light' | 'dark'
const THEMES: SegmentOption<Theme>[] = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]
// Unknown until mounted, so the first render matches the server's
const theme = ref<Theme>()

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

// Radio group keys: arrows and Home / End move and select, the checked option is the tab stop
function onKey(e: KeyboardEvent, options: SegmentOption<string>[], current: string | undefined, pick: (v: string) => void) {
  const enabled = options.filter(o => !o.disabled)
  const i = enabled.findIndex(o => o.value === current)
  const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: enabled.length - 1 }[e.key]
  if (next === undefined || !enabled.length) return
  e.preventDefault()
  const target = enabled[(next + enabled.length) % enabled.length]!
  pick(target.value)
  const group = e.currentTarget as HTMLElement
  nextTick(() => group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}

// Set by the docs site's screen stage: in full screen the exit button joins this row
const screen = inject<{ full: Ref<boolean>, hasBar: Ref<boolean>, exit: () => void } | undefined>('ui-vue:screen-full', undefined)

const root = useTemplateRef<HTMLElement>('root')
const bar = useTemplateRef<HTMLElement>('bar')
const shift = ref(0)
let classObserver: MutationObserver | undefined
let sizeObserver: ResizeObserver | undefined

// Centre under the shell's page panel; layout px, so the docs stage's scaling doesn't matter
function measure() {
  const main = root.value?.querySelector<HTMLElement>('.as-main')
  const strip = bar.value
  if (!main || !strip) return
  const s = strip.getBoundingClientRect()
  const m = main.getBoundingClientRect()
  const scale = s.width / strip.offsetWidth || 1
  shift.value = Math.round((m.left + m.width / 2 - (s.left + s.width / 2)) / scale)
}

onMounted(() => {
  if (screen) screen.hasBar.value = true
  theme.value = read()
  // Follows the page when its own colour toggle changes the mode
  classObserver = new MutationObserver(() => (theme.value = read()))
  classObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  sizeObserver = new ResizeObserver(measure)
  if (root.value) sizeObserver.observe(root.value)
  const main = root.value?.querySelector<HTMLElement>('.as-main')
  if (main) sizeObserver.observe(main)
  measure()
})
onBeforeUnmount(() => {
  if (screen) screen.hasBar.value = false
  classObserver?.disconnect()
  sizeObserver?.disconnect()
})
</script>

<template>
  <div ref="root" class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <slot />
    </div>
    <div ref="bar" class="flex h-[52px] shrink-0 items-center justify-center">
      <div class="flex gap-1.5" :style="shift ? { transform: `translateX(${shift}px)` } : undefined">
        <div role="radiogroup" aria-label="Demo state" class="ssb-group" @keydown="onKey($event, options, state, v => (state = v as T))">
          <button
            v-for="o in options"
            :key="o.value"
            type="button"
            role="radio"
            class="ssb-opt"
            :aria-checked="o.value === state"
            :aria-label="o.ariaLabel"
            :tabindex="o.value === state ? 0 : -1"
            :disabled="o.disabled"
            @click="state = o.value"
          >
            {{ o.label ?? o.value }}
          </button>
        </div>
        <div role="radiogroup" aria-label="Theme" class="ssb-group" @keydown="onKey($event, THEMES, theme, v => setTheme(v as Theme))">
          <button
            v-for="o in THEMES"
            :key="o.value"
            type="button"
            role="radio"
            class="ssb-opt"
            :aria-checked="o.value === theme"
            :tabindex="o.value === (theme ?? 'light') ? 0 : -1"
            @click="setTheme(o.value)"
          >
            {{ o.label }}
          </button>
        </div>
        <div v-if="screen?.full.value" class="ssb-group">
          <button type="button" class="ssb-opt inline-flex items-center" aria-label="Exit full screen" title="Exit full screen" @click="screen.exit()">
            <UIcon name="i-lucide-minimize-2" class="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
/* Fixed colours: the original's switches don't follow the colour mode */
.ssb-group {
  display: flex;
  flex: none;
  gap: 2px;
  padding: 3px;
  border-radius: 9px;
  background: #e4e4e7;
  font-family: -apple-system, system-ui, "Segoe UI", sans-serif;
  font-size: 12px;
  font-weight: 500;
  line-height: 12px;
}
.ssb-opt {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  color: #52525b;
  white-space: nowrap;
  cursor: pointer;
}
.ssb-opt[aria-checked="true"] {
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
  color: #18181b;
}
.ssb-opt:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ssb-opt:focus-visible {
  outline: 2px solid #18181b;
  outline-offset: 1px;
}
</style>
