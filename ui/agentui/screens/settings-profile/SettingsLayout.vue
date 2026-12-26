<script setup lang="ts">
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { SETTINGS_GROUPS, settingsToast, type SettingsUser } from './settings'
import type { ShellGroup } from '../app-shell/shell'

withDefaults(defineProps<{
  /** Label of the open settings page, e.g. "Profile" */
  active: string
  /** The page's heading */
  title: string
  /** The line under the heading; the `description` slot overrides it */
  description?: string
  user?: SettingsUser
  /** The sidebar's lists; Personal and Workspace by default */
  groups?: ShellGroup[]
  /** The label the back button emits as navigate */
  backLabel?: string
  /** Max width of the page column in px */
  width?: number
}>(), {
  user: () => ({ name: 'Alex Morgan', email: 'alex@acme.com' }),
  groups: () => SETTINGS_GROUPS,
  backLabel: 'Back to app',
  width: 760,
})

const emit = defineEmits<{
  /** A settings page from the sidebar or search, or "Back to app" */
  navigate: [label: string]
  /** An item of the account menu, e.g. "Log out" */
  menu: [label: string]
}>()

defineSlots<{
  default?: () => unknown
  description?: () => unknown
  /** Actions at the end of the title row, e.g. a docs link */
  actions?: () => unknown
}>()

</script>

<template>
  <div class="sl-root relative h-full w-full">
    <AppShell
      :active="active"
      back="Settings"
      :user="user"
      :nav="[]"
      :groups="groups"
      :side-cards="false"
      @back="emit('navigate', backLabel)"
      @navigate="emit('navigate', $event)"
      @menu="emit('menu', $event)"
    >
      <!-- Container queries measure the page's outer width, as the original's do -->
      <div class="sl-box">
        <div class="as-page sl-page" :style="{ maxWidth: `${width}px` }">
          <!-- Actions sit beside the heading and its line, as on the original -->
          <div v-if="$slots.actions" class="sl-title-row">
            <div class="min-w-0">
              <h1 class="as-page-title">
                {{ title }}
              </h1>
              <p v-if="$slots.description || description" class="as-page-sub">
                <slot name="description">
                  {{ description }}
                </slot>
              </p>
            </div>
            <slot name="actions" />
          </div>
          <template v-else>
            <h1 class="as-page-title">
              {{ title }}
            </h1>
            <p v-if="$slots.description || description" class="as-page-sub sl-intro">
              <slot name="description">
                {{ description }}
              </slot>
            </p>
          </template>
          <slot />
        </div>
      </div>
      <template #overlay>
        <ShellToast v-if="settingsToast" :key="settingsToast.id" :icon="settingsToast.type === 'error' ? 'i-hugeicons-alert-circle' : undefined">{{ settingsToast.title }}</ShellToast>
      </template>
    </AppShell>
  </div>
</template>

<style>
.sl-root {
  --sl-tile: #fff;
  --sl-tile-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --sl-note: rgba(0, 0, 0, 0.02);
  --sl-ok: #1e8a4f;
  --sl-ok-bg: rgba(95, 200, 138, 0.1);
  --sl-pill: rgba(0, 0, 0, 0.04);
  --sl-danger: #f04438;
  --sl-danger-line: rgba(240, 68, 56, 0.35);
  --sl-danger-hover: rgba(240, 68, 56, 0.06);
  --sl-code: rgba(0, 0, 0, 0.04);
}
:where(.dark, [data-theme="dark"]) .sl-root {
  --sl-tile: #2a2a2e;
  --sl-tile-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px rgba(0, 0, 0, 0.05);
  --sl-note: rgba(255, 255, 255, 0.03);
  --sl-ok: #5fc88a;
  --sl-ok-bg: rgba(125, 207, 159, 0.12);
  --sl-pill: rgba(255, 255, 255, 0.06);
  --sl-danger: #ff6b5f;
  --sl-danger-hover: rgba(240, 68, 56, 0.1);
  --sl-code: rgba(255, 255, 255, 0.06);
}

.sl-box {
  container-type: inline-size;
}
/* Title with actions at its end */
.sl-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

/* Section heading: a title, a muted line, actions at the end */
.sl-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-top: 36px;
}
.sl-head h2 {
  margin: 0;
  color: var(--as-strong);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.sl-head p {
  max-width: 620px;
  margin: 2px 0 0;
  color: var(--as-muted);
  line-height: 20px;
}

/* A card of rows */
.sl-card {
  margin-top: 12px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.sl-intro + .sl-card,
.sl-intro + .sl-note,
.sl-title-row + .sl-card,
.sl-title-row + .sl-note {
  margin-top: 24px;
}
.sl-card + .sl-card {
  margin-top: 8px;
}
.sl-note + .sl-card {
  margin-top: 16px;
}

.sl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  min-height: 60px;
  box-sizing: border-box;
  padding: 10px 12px 10px 16px;
}
.sl-row[data-size="sm"] {
  min-height: 52px;
}
.sl-row[data-size="md"] {
  min-height: 56px;
}
.sl-card > * + * {
  box-shadow: inset 0 0.5px 0 0 var(--as-line);
}
.sl-row-text {
  display: grid;
  min-width: 0;
}
.sl-row-lead {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.sl-row-title {
  overflow: hidden;
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sl-row-desc {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.sl-row-control {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
}

/* An info line on a faint tray */
.sl-note {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 24px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--sl-note);
  box-shadow: inset 0 0 0 0.5px var(--as-line);
  line-height: 20px;
}
.sl-note > .iconify {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--as-muted);
}

.sl-tile {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--sl-tile);
  box-shadow: var(--sl-tile-shadow);
  color: var(--as-muted);
}
.sl-tile[data-size="sm"] {
  width: 28px;
  height: 28px;
  border-radius: 8px;
}
.sl-tile > .iconify {
  width: 16px;
  height: 16px;
}

.sl-pill {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 20px;
  box-sizing: border-box;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--sl-pill);
  color: var(--as-muted);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 18px;
}
.sl-pill[data-size="sm"] {
  height: 18px;
  line-height: 16px;
}
.sl-pill[data-tone="ok"] {
  background: var(--sl-ok-bg);
  color: var(--sl-ok);
}

.sl-code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--sl-code);
  color: var(--as-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
}

.sl-link {
  color: var(--as-text);
  text-decoration: underline;
  text-decoration-color: var(--as-line-strong);
  text-underline-offset: 3px;
}
.sl-link:hover {
  color: var(--as-ink);
}

/* Danger zone buttons: red text on a red hairline */
.sl-danger {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px 0 10px;
  border-radius: 8px;
  box-shadow: inset 0 0 0 0.5px var(--sl-danger-line);
  color: var(--sl-danger);
  font-weight: 500;
  transition: background-color 140ms;
}
.sl-danger:hover {
  background: var(--sl-danger-hover);
}
.sl-danger > .iconify {
  width: 16px;
  height: 16px;
}
/* The solid red button that acts once asked, with Cancel beside it */
.sl-confirm {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sl-danger-go {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 30px;
  padding: 0 12px;
  border-radius: 8px;
  background: #f04438;
  color: #fff;
  font-weight: 500;
  transition: background-color 140ms, opacity 140ms;
}
.sl-danger-go:hover:not(:disabled) {
  background: #d92d20;
}
.sl-danger-go:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Icon-only button inside a row, e.g. remove */
.sl-icon-btn {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: var(--as-muted);
}
.sl-icon-btn:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.sl-icon-btn > .iconify {
  width: 16px;
  height: 16px;
}

/* Status pill: rises in, holds, drops out */

/* Rows that appear with their switch rise in */
.sl-rise {
  animation: sl-rise 260ms var(--as-ease) backwards;
}
@keyframes sl-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sl-rise {
    animation: none;
  }
}

/* Narrow pages: tighter rows, each control moves under its label */
@container (max-width: 600px) {
  .sl-row {
    gap: 10px;
    padding: 12px 14px;
  }
  .sl-row:not([data-inline]) {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .sl-row:not([data-inline]) > .sl-row-control > :is(.tfc, .selc) {
    flex: 1;
    width: auto !important;
  }
  .sl-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
}
</style>
