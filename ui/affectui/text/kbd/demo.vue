<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Kbd from './Kbd.vue'
import { detectMac, type KbdPlatform } from './keys'

const shortcuts: { action: string, keys: string[] }[] = [
  { action: 'Search runs and files', keys: ['mod', 'K'] },
  { action: 'New task', keys: ['C'] },
  { action: 'Run the agent', keys: ['mod', 'enter'] },
  { action: 'Stop the run', keys: ['mod', '.'] },
  { action: 'Approve and continue', keys: ['mod', 'shift', 'A'] },
  { action: 'Close the panel', keys: ['esc'] },
]

const os = ref<KbdPlatform>('other')
onMounted(() => (os.value = detectMac() ? 'mac' : 'other'))
</script>

<template>
  <div class="akbd-stage -m-6 grid min-h-[577px] place-items-center rounded-lg p-6 sm:-m-10 sm:p-10">
    <section class="akbd-card w-full max-w-[400px]" aria-labelledby="akbd-demo-title">
      <header class="akbd-card-head">
        <h3 id="akbd-demo-title" class="akbd-card-title">
          Keyboard shortcuts
        </h3>
        <div class="akbd-os" role="group" aria-label="Show keys for">
          <button type="button" :aria-pressed="os === 'mac'" @click="os = 'mac'">
            macOS
          </button>
          <button type="button" :aria-pressed="os === 'other'" @click="os = 'other'">
            Windows
          </button>
        </div>
      </header>
      <ul class="py-[6px]">
        <li v-for="s in shortcuts" :key="s.action" class="flex h-10 items-center justify-between gap-4 px-4">
          <span class="akbd-action">{{ s.action }}</span>
          <Kbd :keys="s.keys" size="md" :platform="os" class="akbd-list-key" />
        </li>
      </ul>
      <p class="akbd-foot">
        Press <Kbd keys="?" :platform="os" /> anytime to open this list
      </p>
    </section>
  </div>
</template>

<style>
.akbd-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.akbd-card {
  --c-ink: rgba(0, 0, 0, 0.88);
  --c-text: rgba(0, 0, 0, 0.61);
  --c-muted: rgba(0, 0, 0, 0.45);
  --c-line: rgba(0, 0, 0, 0.06);
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .akbd-card {
  --c-ink: rgba(255, 255, 255, 0.9);
  --c-text: rgba(255, 255, 255, 0.62);
  --c-muted: rgba(255, 255, 255, 0.46);
  --c-line: rgba(255, 255, 255, 0.08);
  background: #1b1b1e;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.dark .akbd-stage { background: #1f1f21; }
.akbd-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 48px; padding: 0 10px 0 16px; box-shadow: inset 0 -0.5px 0 var(--c-line); }
.akbd-card-title { font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.05em; text-transform: uppercase; color: var(--c-text); }
.akbd-os { display: flex; gap: 2px; padding: 2px; border-radius: 7px; background: color-mix(in srgb, var(--c-ink) 4.5%, transparent); }
.akbd-os button { height: 24px; padding: 0 8px; border-radius: 5px; font-size: 12px; line-height: 16px; color: var(--c-text); cursor: pointer; transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease; }
.akbd-os button:hover { color: var(--c-ink); }
.akbd-os button[aria-pressed="true"] { background: #fff; color: var(--c-ink); box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.06); }
.dark .akbd-os button[aria-pressed="true"] { background: rgba(255, 255, 255, 0.1); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08); }
.akbd-os button:focus-visible { outline: 2px solid rgba(0, 96, 226, 0.7); outline-offset: 1px; }
.akbd-action { font-size: 13px; line-height: 20px; color: var(--c-ink); }
.akbd-list-key { color: var(--c-text); }
.akbd-foot { display: flex; align-items: center; gap: 5px; height: 44px; padding: 0 16px; box-shadow: inset 0 0.5px 0 var(--c-line); font-size: 12px; line-height: 16px; color: var(--c-muted); }
</style>
