<script setup lang="ts">
import { computed, ref } from 'vue'
import { man46 } from '../../portraits'
import PlatformSidebar, { type PlatformNavItem, type PlatformSpace } from './PlatformSidebar.vue'

const nav: PlatformNavItem[] = [
  { id: 'models', label: 'Models', icon: 'i-hugeicons-ai-brain-01', meta: 12 },
  { id: 'knowledge', label: 'Knowledge bases', icon: 'i-hugeicons-database', meta: 6 },
  { id: 'deployments', label: 'Deployments', icon: 'i-hugeicons-server-stack-01', badge: 1 },
  { id: 'agents', label: 'Agents', agent: true, meta: 4 },
  { id: 'billing', label: 'Usage & billing', icon: 'i-hugeicons-pie-chart' },
]
const spaces = ref<PlatformSpace[]>([
  { id: 'production', label: 'Production', icon: 'i-lucide-rocket', gradient: 'ember', status: 'live', meta: 'v3.1' },
  { id: 'staging', label: 'Staging', icon: 'i-lucide-flask-conical', gradient: 'apricot', status: 'deploying' },
  { id: 'edge', label: 'Edge region', icon: 'i-lucide-cloud', gradient: 'ocean' },
  { id: 'sandbox', label: 'Sandbox', icon: 'i-lucide-box', gradient: 'iris' },
])
// Adding goes through the gradients in turn and draws the first letter
let added = 0
function add() {
  added++
  spaces.value = [...spaces.value, { id: `preview-${added}`, label: `Preview ${added}`, status: 'deploying' }]
}

const current = ref('production')
const mode = ref('home')
const unread = ref(3)
const title = computed(() => [...nav, ...spaces.value].find(i => i.id === current.value)?.label)
const crumb = computed(() => (nav.some(i => i.id === current.value) ? 'Platform' : 'Environments'))
</script>

<template>
  <div class="pfsd">
    <div class="pfsd-app">
      <PlatformSidebar
        v-model:current="current"
        v-model:mode="mode"
        :workspace="{ name: 'Kestrel', logo: 'i-hugeicons-layers-01', onSwitch: () => {} }"
        :modes="[{ id: 'home', label: 'Home' }, { id: 'ask', label: 'Ask', agent: true }]"
        :notifications="{ unread, onOpen: () => (unread = 0) }"
        :nav="nav"
        :spaces="{ label: 'Environments', items: spaces, onAdd: add }"
        :usage="{ label: 'GPU hours', detail: 'Dec', value: 0.62, onClick: () => {} }"
        :links="[{ id: 'docs', label: 'Documentation', icon: 'i-hugeicons-file-02' }, { id: 'support', label: 'Support', icon: 'i-hugeicons-help-circle' }]"
        :user="{ name: 'Joost Hemelrijk', detail: 'Platform admin', avatar: man46, onMenu: () => {} }"
        @search="() => {}"
      />
      <div class="pfsd-page" aria-hidden="true">
        <span class="pfsd-crumb">{{ crumb }}</span>
        <span class="pfsd-title">{{ title }}</span>
        <i v-for="(w, n) in [270, 247, 257, 176, 264, 223, 241, 141]" :key="n" :style="{ width: `${w}px` }" />
      </div>
    </div>
  </div>
</template>

<style>
.pfsd { container-type: inline-size; }
.pfsd-app {
  zoom: 0.8;
  width: fit-content;
  height: 800px;
  margin-inline: auto;
  overflow: hidden;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.05), 0 8px 24px -12px rgb(0 0 0 / 0.08);
}
.dark .pfsd-app { background: #0f0f0f; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.05), 0 8px 24px -12px rgb(0 0 0 / 0.5); }
.pfsd-page { display: none; }
@container (width >= 560px) {
  .pfsd-app { display: flex; width: 760px; zoom: 0.72; -webkit-mask-image: linear-gradient(to right, #000 45%, transparent); mask-image: linear-gradient(to right, #000 45%, transparent); }
  [dir="rtl"] .pfsd-app { -webkit-mask-image: linear-gradient(to left, #000 45%, transparent); mask-image: linear-gradient(to left, #000 45%, transparent); }
  .pfsd-page { display: block; flex: 1; min-width: 0; padding: 32px; overflow: hidden; }
}
.pfsd-crumb { display: block; font-size: 12px; line-height: 16px; color: var(--ui-text-muted); }
.pfsd-title { display: block; margin: 6px 0 24px; font-size: 22px; font-weight: 500; line-height: 28px; letter-spacing: -0.02em; white-space: nowrap; color: var(--ui-text); }
.pfsd-page i { display: block; height: 8px; margin-bottom: 12px; border-radius: 4px; background: rgb(0 0 0 / 0.05); }
.dark .pfsd-page i { background: rgb(255 255 255 / 0.06); }
.pfsd-page i:nth-of-type(4) { margin-bottom: 32px; }
</style>
