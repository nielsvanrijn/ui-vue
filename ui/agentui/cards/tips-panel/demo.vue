<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import TipsPanel from './TipsPanel.vue'
import type { Tip } from './TipsPanel.vue'
import TipsPanelKbd from './TipsPanelKbd.vue'

const tips: Tip[] = [
  { id: 'invite', title: 'Invite your team', description: 'Work on projects together and keep feedback in one place.', action: 'Invite', doneLabel: 'Invite sent' },
  { id: 'search', title: 'Quick search', description: 'Press ⌘K to jump to any page, project or setting.', action: 'Try it', doneLabel: 'Got it' },
  { id: 'digest', title: 'Weekly digest', description: 'Get a short summary of what changed every Monday morning.', action: 'Turn on', doneLabel: 'Turned on' },
  { id: 'slack', title: 'Connect Slack', description: 'Post an update to a channel when something needs your attention.', action: 'Connect', doneLabel: 'Connected' },
  { id: 'mobile', title: 'Mobile app', description: 'Check activity and approve requests while you\'re on the go.', action: 'Get the app', doneLabel: 'Link sent' },
  { id: 'pro', title: 'Ready for Pro?', description: 'Unlimited projects, priority support and advanced analytics.', action: 'See plans', doneLabel: 'Opened', primary: true },
  { id: 'theme', title: 'Dark mode', description: 'Switch the theme or follow your system setting automatically.', action: 'Switch', doneLabel: 'Switched' },
  { id: 'api', title: 'API keys', description: 'Automate your workflow and pull data into your own tools.', action: 'Create key', doneLabel: 'Key created' },
  { id: 'export', title: 'Export data', description: 'Download every project as CSV whenever you need a copy.', action: 'Export', doneLabel: 'Export started' },
]

// Close fades the panel out, then starts the demo over
const run = ref(0)
const closing = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
function close() {
  closing.value = true
  timer = setTimeout(() => { run.value++; closing.value = false }, 900)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="grid w-full place-items-center px-6 py-10">
    <TipsPanel
      :key="run"
      :tips="tips"
      class="tpc-demo"
      :class="closing && 'tpc-demo--closing'"
      style="max-width: 720px; --tpc-max-height: 330px"
      :on-close="close"
    >
      <template #description="{ tip }">
        <template v-if="tip.id === 'search'">
          Press <TipsPanelKbd>⌘K</TipsPanelKbd> to jump to any page, project or setting.
        </template>
        <template v-else>
          {{ tip.description }}
        </template>
      </template>
    </TipsPanel>
  </div>
</template>

<style>
.tpc-demo { transition: opacity 280ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1); }
.tpc-demo--closing { opacity: 0; transform: scale(0.98); pointer-events: none; }
</style>
