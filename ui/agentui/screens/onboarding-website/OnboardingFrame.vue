<script setup lang="ts">
import OnboardingDashboard from './OnboardingDashboard.vue'
import type { DashboardState, OnboardingLayout } from './onboarding'

withDefaults(defineProps<{
  title: string
  subtitle?: string
  step?: number
  steps?: number
  /** Shows Back in the top bar */
  back?: boolean
  email?: string
  product?: string
  layout?: OnboardingLayout
  dashboard?: DashboardState
}>(), {
  step: 1,
  steps: 4,
  back: false,
  email: 'alex@northwind.com',
  product: 'Lumen',
  layout: undefined,
  dashboard: () => ({}),
})
const emit = defineEmits<{ back: [], logout: [] }>()
defineSlots<{ default?: () => unknown, logo?: () => unknown }>()
</script>

<template>
  <div class="ob-root">
    <header class="ob-top">
      <span class="ob-logo" role="img" :aria-label="product">
        <slot name="logo"><span class="ob-logo-tile">{{ product.charAt(0) }}</span></slot>
      </span>
      <button v-if="back" type="button" class="ob-chip-btn" @click="emit('back')">
        <UIcon name="i-hugeicons-arrow-left-02" class="size-3.5 text-(--ob-faint)" />Back
      </button>
      <span class="ob-account">Logged in as <b>{{ email }}</b></span>
      <button type="button" class="ob-chip-btn" @click="emit('logout')">
        <UIcon name="i-hugeicons-logout-03" class="size-3.5 text-(--ob-faint)" />Log out
      </button>
    </header>

    <OnboardingDashboard v-bind="dashboard" :layout="layout" />

    <main class="ob-main">
      <div class="ob-step">
        <div class="ob-dashes" role="img" :aria-label="`Step ${step} of ${steps}`">
          <i v-for="i in steps" :key="i" :data-on="i <= step || undefined" />
        </div>
        <h1 class="ob-title">{{ title }}</h1>
        <p v-if="subtitle" class="ob-sub">{{ subtitle }}</p>
        <div class="ob-body">
          <slot />
        </div>
      </div>
    </main>

    <footer class="ob-foot">
      <span>© {{ new Date().getFullYear() }} {{ product }}</span>
      <a href="#terms">Terms</a>
      <a href="#privacy">Privacy</a>
    </footer>
  </div>
</template>

<style>
.ob-root {
  --ob-bg: #fff;
  --ob-page: #f8f8f8;
  --ob-card: #fff;
  --ob-ink: rgba(0, 0, 0, 0.88);
  --ob-muted: rgba(0, 0, 0, 0.61);
  --ob-faint: rgba(0, 0, 0, 0.45);
  --ob-line: rgba(0, 0, 0, 0.06);
  --ob-sk: rgba(0, 0, 0, 0.05);
  --ob-tint: rgba(0, 0, 0, 0.02);
  --ob-dark: rgba(0, 0, 0, 0.88);
  --ob-on-dark: #fcfcfc;
  --ob-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ob-shadow-firm: 0 0 0 0.5px rgba(0, 0, 0, 0.14), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 2px 6px 0 rgba(0, 0, 0, 0.06);
  --ob-blue: #0190fe;
  --ob-purple: #a651f0;
  --ob-pink: #ee3e9e;
  --ob-red: #d93a2b;
  --ob-green: #1e8a4f;
  --ob-focus: rgba(0, 96, 226, 0.7);
  --ob-glow: 0.4;
  position: relative;
  display: grid;
  grid-template-rows: 56px minmax(0, 1fr) 48px;
  width: 100%;
  height: 100%;
  overflow: hidden;
  container-type: inline-size;
  background: var(--ob-bg);
  color: var(--ob-ink);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
:where(.dark, [data-theme="dark"]) .ob-root {
  --ob-bg: #0f0f10;
  --ob-page: #0e0e10;
  --ob-card: #18181a;
  --ob-ink: rgba(255, 255, 255, 0.92);
  --ob-muted: rgba(255, 255, 255, 0.6);
  --ob-faint: rgba(255, 255, 255, 0.42);
  --ob-line: rgba(255, 255, 255, 0.07);
  --ob-sk: rgba(255, 255, 255, 0.06);
  --ob-tint: rgba(255, 255, 255, 0.016);
  --ob-dark: rgba(255, 255, 255, 0.92);
  --ob-on-dark: #111;
  --ob-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.3);
  --ob-shadow-firm: 0 0 0 0.5px rgba(255, 255, 255, 0.18), 0 2px 6px 0 rgba(0, 0, 0, 0.4);
  --ob-blue: #4fb0fe;
  --ob-purple: #b98af0;
  --ob-pink: #f06db5;
  --ob-red: #ff8a7a;
  --ob-green: #7dcf9f;
  --ob-focus: rgba(77, 141, 255, 0.8);
  --ob-glow: 0.22;
}
.ob-root :focus-visible {
  outline: 2px solid var(--ob-focus);
  outline-offset: 2px;
}
.ob-top {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 20px 0 24px;
}
.ob-logo {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  margin-right: 4px;
}
.ob-logo-tile {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: var(--ob-dark);
  color: var(--ob-on-dark);
  font-size: 12px;
  font-weight: 600;
}
.ob-account {
  margin-left: auto;
  color: var(--ob-faint);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}
.ob-account b {
  color: var(--ob-muted);
  font-weight: 400;
}
.ob-chip-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  background: var(--ob-card);
  box-shadow: var(--ob-shadow);
  font-weight: 500;
  white-space: nowrap;
  transition: box-shadow 0.16s;
}
.ob-chip-btn:hover {
  box-shadow: var(--ob-shadow-firm);
}
.ob-main {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 50%;
  min-height: 0;
  padding: 24px 40px;
  overflow-y: auto;
}
.ob-step {
  display: grid;
  justify-items: center;
  width: 100%;
  max-width: 440px;
  text-align: center;
}
.ob-dashes {
  display: flex;
  gap: 4px;
  margin-bottom: 20px;
}
.ob-dashes i {
  width: 16px;
  height: 3px;
  border-radius: 2px;
  background: var(--ob-line);
  transition: background-color 0.3s;
}
.ob-dashes i[data-on] {
  background: var(--ob-ink);
}
.ob-title {
  font-size: 24px;
  font-weight: 500;
  line-height: 32px;
  letter-spacing: -0.01em;
  text-wrap: balance;
}
.ob-sub {
  margin-top: 6px;
  color: var(--ob-muted);
  text-wrap: balance;
}
.ob-body {
  width: 100%;
  margin-top: 28px;
  text-align: left;
}
.ob-foot {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 24px;
  color: var(--ob-faint);
  font-size: 12px;
  line-height: 16px;
}
.ob-foot a:hover {
  color: var(--ob-ink);
}
/* Primary full-width button of the form steps */
.ob-go {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 36px;
  padding: 0 14px;
  border-radius: 8px;
  background: var(--ob-dark);
  color: var(--ob-on-dark);
  font-weight: 500;
  transition: opacity 0.16s;
}
.ob-go:hover {
  opacity: 0.9;
}
.ob-go:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
@container (max-width: 900px) {
  .ob-top {
    padding-inline: 16px;
  }
  .ob-main {
    width: 100%;
    padding-inline: 20px;
  }
  .ob-root .obd-preview {
    display: none;
  }
  .ob-account {
    display: none;
  }
  .ob-top > .ob-chip-btn:last-child {
    margin-left: auto;
  }
}
</style>
