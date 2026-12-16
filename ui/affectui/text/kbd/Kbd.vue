<script setup lang="ts">
import { computed, onMounted, ref, useSlots } from 'vue'
import { describeKey, detectMac, type KbdPlatform } from './keys'

export interface KbdProps {
  /**
   * One key or a combo, e.g. "esc" or ["mod", "K"]. Named keys: mod, cmd, ctrl, alt (option), shift, enter, esc, tab,
   * space, backspace, delete, up, down, left, right, pageup, pagedown, home, end – anything else is shown as it is.
   * Leave it out to show the slot as one plain key.
   */
  keys?: string | readonly string[]
  /** sm: 16px high, 10.5px text – in menus and hints · md: 20px high, 12px text – in lists and help */
  size?: 'sm' | 'md'
  /** Draw the keys for a Mac (⌘ ⌥ ⇧) or for Windows and Linux (Ctrl, Alt, Shift) – detected when left out */
  platform?: KbdPlatform
}

const props = withDefaults(defineProps<KbdProps>(), { size: 'sm' })
defineSlots<{ default?: () => unknown }>()
const slots = useSlots()

// "other" on the server and during hydration, then the real platform
const mac = ref(false)
onMounted(() => (mac.value = detectMac()))

const os = computed<KbdPlatform>(() => (props.platform === 'mac' || props.platform === 'other' ? props.platform : mac.value ? 'mac' : 'other'))
const parts = computed(() => {
  const list = props.keys == null ? [] : typeof props.keys === 'string' ? [props.keys] : [...props.keys]
  return list.filter(k => typeof k === 'string' && k.trim() !== '').map(k => describeKey(k, os.value))
})
</script>

<template>
  <kbd
    v-if="parts.length || slots.default"
    class="akbd"
    :data-size="size === 'md' ? 'md' : 'sm'"
    :data-os="os"
  >
    <template v-if="parts.length">
      <!-- The glyphs are for the eye; the spelled-out names for screen readers ("Command Shift P") -->
      <span class="akbd-keys" aria-hidden="true">
        <span v-for="(p, i) in parts" :key="i" class="akbd-key" :data-glyph="p.glyph ? '' : undefined">{{ p.label }}</span>
      </span>
      <span class="akbd-sr">{{ parts.map(p => p.spoken).join(' ') }}</span>
    </template>
    <slot v-else />
  </kbd>
</template>

<style>
/* The chip takes its tint from the text around it, so it reads on white, in dark mode and on a dark button alike */
.akbd {
  --akbd-bg: color-mix(in srgb, currentColor 7%, transparent);
  --akbd-edge: color-mix(in srgb, currentColor 6%, transparent);
  --h: 16px;
  --pad: 4px;

  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: var(--h);
  height: var(--h);
  margin: 0;
  padding: 0 var(--pad);
  border-radius: 4px;
  background: var(--akbd-bg);
  box-shadow: inset 0 0 0 0.5px var(--akbd-edge);
  font-family: "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 10.5px;
  font-weight: 500;
  font-style: normal;
  line-height: 1;
  letter-spacing: 0.02em;
  white-space: nowrap;
  vertical-align: middle;
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
  user-select: none;
}
.dark .akbd {
  --akbd-bg: color-mix(in srgb, currentColor 10%, transparent);
  --akbd-edge: color-mix(in srgb, currentColor 8%, transparent);
}
.akbd[data-size="md"] {
  --h: 20px;
  --pad: 5px;
  border-radius: 5px;
  font-size: 12px;
}

/* A combo sits in one chip: ⌘K close together, "Ctrl K" with a small space – left to right even in RTL text */
.akbd-keys {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  direction: ltr;
  unicode-bidi: isolate;
}
.akbd[data-os="other"] .akbd-keys { gap: 3px; }
/* ⌘ ⇧ ⌥ and arrows look small next to letters in most fonts */
.akbd-key[data-glyph] { font-size: 1.1em; }

.akbd-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

/* Windows high contrast: the tint is dropped, an edge keeps the chip visible */
@media (forced-colors: active) {
  .akbd { border: 1px solid CanvasText; }
}
</style>
