<script setup lang="ts">
export interface FeaturedIconProps {
  /** Iconify name; the `icon` slot overrides it */
  icon?: string
  /** sm 32px · md 40px · lg 48px · xl 56px (outline: the icon's own size, rings around it) */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** The modern and modern-neue themes are only styled for gray */
  color?: 'brand' | 'gray' | 'success' | 'warning' | 'error'
  /** From a tinted circle to a solid, outlined or skeuomorphic surface */
  theme?: 'light' | 'gradient' | 'dark' | 'outline' | 'modern' | 'modern-neue'
}

withDefaults(defineProps<FeaturedIconProps>(), {
  size: 'sm',
  color: 'brand',
  theme: 'light',
})
defineSlots<{ default?: () => unknown, icon?: () => unknown }>()
</script>

<template>
  <div class="ufi" data-featured-icon :data-size="size" :data-color="color" :data-theme="theme">
    <span v-if="$slots.icon" class="ufi-icon"><slot name="icon" /></span>
    <UIcon v-else-if="icon" :name="icon" class="ufi-icon" />
    <slot />
  </div>
</template>

<style>
.ufi {
  position: relative;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: var(--ufi-box);
  height: var(--ufi-box);
  /* Tints per colour: soft surface and its icon, halo fill and line, solid, icon on a plain surface */
  --ufi-soft: var(--ufi-p100);
  --ufi-soft-fg: var(--ufi-p600);
  --ufi-tint: var(--ufi-p50);
  --ufi-tint-line: var(--ufi-p200);
  --ufi-solid: var(--ufi-p600);
  --ufi-fg: var(--ufi-p600);
  --ufi-outline: var(--ufi-fg);
}
.dark .ufi {
  --ufi-soft: var(--ufi-p600);
  --ufi-soft-fg: var(--ufi-p200);
  --ufi-tint: var(--ufi-p950);
  --ufi-tint-line: var(--ufi-p800);
  --ufi-fg: var(--ufi-p500);
}
.ufi[data-color="brand"] { --ufi-p50: var(--ui-color-primary-50); --ufi-p100: var(--ui-color-primary-100); --ufi-p200: var(--ui-color-primary-200); --ufi-p500: var(--ui-color-primary-500); --ufi-p600: var(--ui-color-primary-600); --ufi-p800: var(--ui-color-primary-800); --ufi-p950: var(--ui-color-primary-950); }
.ufi[data-color="error"] { --ufi-p50: var(--ui-color-error-50); --ufi-p100: var(--ui-color-error-100); --ufi-p200: var(--ui-color-error-200); --ufi-p500: var(--ui-color-error-500); --ufi-p600: var(--ui-color-error-600); --ufi-p800: var(--ui-color-error-800); --ufi-p950: var(--ui-color-error-950); }
.ufi[data-color="warning"] { --ufi-p50: var(--ui-color-warning-50); --ufi-p100: var(--ui-color-warning-100); --ufi-p200: var(--ui-color-warning-200); --ufi-p500: var(--ui-color-warning-500); --ufi-p600: var(--ui-color-warning-600); --ufi-p800: var(--ui-color-warning-800); --ufi-p950: var(--ui-color-warning-950); }
.ufi[data-color="success"] { --ufi-p50: var(--ui-color-success-50); --ufi-p100: var(--ui-color-success-100); --ufi-p200: var(--ui-color-success-200); --ufi-p500: var(--ui-color-success-500); --ufi-p600: var(--ui-color-success-600); --ufi-p800: var(--ui-color-success-800); --ufi-p950: var(--ui-color-success-950); }
/* Gray takes its own steps of the neutral scale */
.ufi[data-color="gray"] {
  --ufi-soft: var(--ui-color-neutral-100);
  --ufi-soft-fg: var(--ui-color-neutral-500);
  --ufi-tint: var(--ui-color-neutral-50);
  --ufi-tint-line: var(--ui-color-neutral-200);
  --ufi-solid: var(--ui-color-neutral-600);
  --ufi-fg: var(--ui-color-neutral-700);
  --ufi-outline: var(--ui-color-neutral-600);
}
.dark .ufi[data-color="gray"] {
  --ufi-soft: var(--ui-color-neutral-800);
  --ufi-soft-fg: var(--ui-color-neutral-200);
  --ufi-tint: var(--ui-color-neutral-900);
  --ufi-tint-line: var(--ui-color-neutral-700);
  --ufi-fg: var(--ui-color-neutral-300);
  --ufi-outline: var(--ui-color-neutral-400);
}

.ufi[data-size="sm"] { --ufi-box: 32px; --ufi-icon: 16px; --ufi-r: 6px; --icon-stroke: 2.25; }
.ufi[data-size="md"] { --ufi-box: 40px; --ufi-icon: 20px; --ufi-r: 8px; }
.ufi[data-size="lg"] { --ufi-box: 48px; --ufi-icon: 24px; --ufi-r: 10px; }
.ufi[data-size="xl"] { --ufi-box: 56px; --ufi-icon: 28px; --ufi-r: 12px; }

.ufi-icon {
  position: relative;
  z-index: 1;
  display: flex;
  width: var(--ufi-icon);
  height: var(--ufi-icon);
}
.ufi::before,
.ufi::after {
  position: absolute;
  box-sizing: border-box;
}

.ufi[data-theme="light"] {
  border-radius: 9999px;
  background: var(--ufi-soft);
  color: var(--ufi-soft-fg);
}

.ufi[data-theme="gradient"] {
  border-radius: 9999px;
  color: #fff;
}
.ufi[data-theme="gradient"]::before {
  content: "";
  inset: 0;
  border: 1px solid var(--ufi-tint-line);
  border-radius: 9999px;
  background: var(--ufi-tint);
  mask-image: linear-gradient(#000, transparent);
}
.ufi[data-theme="gradient"]::after {
  content: "";
  width: var(--ufi-core);
  height: var(--ufi-core);
  border-radius: 9999px;
  background: var(--ufi-solid);
}
.ufi[data-theme="gradient"][data-size="sm"] { --ufi-core: 24px; }
.ufi[data-theme="gradient"][data-size="md"] { --ufi-core: 28px; --ufi-icon: 16px; }
.ufi[data-theme="gradient"][data-size="lg"] { --ufi-core: 32px; --ufi-icon: 20px; }
.ufi[data-theme="gradient"][data-size="xl"] { --ufi-core: 40px; --ufi-icon: 20px; }

.ufi[data-theme="dark"] {
  border-radius: var(--ufi-r);
  background: var(--ufi-solid);
  color: #fff;
  box-shadow: var(--shadow-xs-skeuomorphic);
}
.ufi[data-theme="dark"]::before {
  content: "";
  inset: 1px;
  border: 1px solid color-mix(in srgb, var(--ufi-tint-line) 12%, transparent);
  border-radius: calc(var(--ufi-r) - 1px);
  mask-image: linear-gradient(#000, transparent);
}

.ufi[data-theme="modern"] {
  border-radius: var(--ufi-r);
  background: var(--ui-bg);
  color: var(--ufi-fg);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented), var(--shadow-xs-skeuomorphic);
}

.ufi[data-theme="modern-neue"] {
  border-radius: calc(var(--ufi-r) + 2px);
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px currentColor;
}
.dark .ufi[data-theme="modern-neue"] { background: var(--ui-bg-muted); }
.ufi[data-theme="modern-neue"][data-color="gray"] {
  color: var(--ufi-fg);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
}
.ufi[data-theme="modern-neue"]::before {
  content: "";
  inset: 4px;
  border-radius: calc(var(--ufi-r) - 2px);
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.1),
    0 1px 2px rgba(0, 0, 0, 0.1),
    0 3px 3px rgba(0, 0, 0, 0.09),
    1px 8px 5px rgba(0, 0, 0, 0.05),
    2px 21px 6px rgba(0, 0, 0, 0),
    0 0 0 1px rgba(0, 0, 0, 0.08),
    1px 13px 5px rgba(0, 0, 0, 0.01),
    inset 0 -2px 2px rgba(0, 0, 0, 0.13);
}
.dark .ufi[data-theme="modern-neue"]::before {
  box-shadow:
    0 0 0 1px var(--ui-border),
    0 1px 2px rgba(0, 0, 0, 0.1),
    0 3px 3px rgba(0, 0, 0, 0.09),
    1px 8px 5px rgba(0, 0, 0, 0.05),
    2px 21px 6px rgba(0, 0, 0, 0),
    0 0 0 1px rgba(0, 0, 0, 0.08),
    1px 13px 5px rgba(0, 0, 0, 0.01),
    inset 0 -2px 2px rgba(0, 0, 0, 0.13);
}

/* The box is the icon; two rings at 30% and 10% sit around it */
.ufi[data-theme="outline"] {
  --ufi-box: var(--ufi-icon);
  color: var(--ufi-outline);
}
.ufi[data-theme="outline"]::before,
.ufi[data-theme="outline"]::after {
  content: "";
  border: 2px solid color-mix(in srgb, var(--ufi-outline) 30%, transparent);
  border-radius: 9999px;
}
.ufi[data-theme="outline"]::before { width: calc(var(--ufi-icon) + 8px); height: calc(var(--ufi-icon) + 8px); }
.ufi[data-theme="outline"]::after {
  width: calc(var(--ufi-icon) + 18px);
  height: calc(var(--ufi-icon) + 18px);
  border-color: color-mix(in srgb, var(--ufi-outline) 10%, transparent);
}
</style>
