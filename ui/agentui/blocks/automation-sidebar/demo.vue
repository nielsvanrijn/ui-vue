<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import AutomationSidebar, { type AutomationFlow, type AutomationRun } from './AutomationSidebar.vue'
import { man75 } from '../../portraits'

const nav = [
  { id: 'home', label: 'Home', icon: 'i-hugeicons-home-03' },
  { id: 'workflows', label: 'Workflows', icon: 'i-hugeicons-workflow-square-01', meta: 12 },
  { id: 'runs', label: 'Runs', icon: 'i-hugeicons-play-circle', live: true, badge: 2 },
  { id: 'connections', label: 'Connections', icon: 'i-hugeicons-plug-01', meta: 9 },
  { id: 'templates', label: 'Templates', icon: 'i-hugeicons-dashboard-square-01' },
]
const strip = (s: string) => [...s].map(c => ({ o: 'ok', x: 'failed', s: 'skipped', r: 'running' })[c] as AutomationRun)
const flows = ref<AutomationFlow[]>([
  { id: 'signups', label: 'New signup to HubSpot', apps: ['i-logos-google-gmail', 'i-simple-icons-hubspot'], runs: strip('ooooxoor') },
  { id: 'triage', label: 'Sort support emails', agent: { id: 'triage', busy: true }, runs: strip('ooooooor') },
  { id: 'refunds', label: 'Stripe refunds to Slack', apps: ['i-selfhst-stripe', 'i-logos-slack-icon'], runs: strip('ooosoooo') },
  { id: 'digest', label: 'Weekly notes to Notion', apps: ['i-simple-icons-notion', 'i-logos-slack-icon'], runs: strip('osooxxoo') },
  { id: 'invoices', label: 'Invoice sync', apps: ['i-selfhst-stripe', 'i-simple-icons-notion'], paused: true },
])
const current = ref('signups')
const crumb = computed(() => (nav.some(n => n.id === current.value) ? 'Acme' : 'Workflows'))
const title = computed(() => [...nav, ...flows.value].find(i => i.id === current.value)?.label)

// Runs land and the next one starts, on the two workflows that are busy
const used = ref(8420)
const NEXT: AutomationRun[] = ['ok', 'ok', 'skipped', 'ok', 'ok', 'failed', 'ok']
const BUSY = ['signups', 'triage']
let step = 0
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    if (!onScreen.value) return
    const id = BUSY[step % BUSY.length]
    const result = id === 'triage' ? 'ok' : NEXT[(step >> 1) % NEXT.length]!
    flows.value = flows.value.map(f => (f.id === id ? { ...f, runs: [...f.runs!.slice(-8, -1), result, 'running'] } : f))
    used.value = used.value >= 8990 ? 8420 : used.value + 1
    step++
  }, 4200)
})
onBeforeUnmount(() => clearInterval(timer))

const noop = () => {}
</script>

<template>
  <div ref="root" class="amsb-demo">
    <div class="amsb-demo-app">
      <AutomationSidebar
        v-model:current="current"
        :workspace="{ name: 'Acme', logo: 'i-lucide-asterisk', plan: 'Pro', onSwitch: noop }"
        :create="{ label: 'New workflow', onClick: noop }"
        :on-search="noop"
        :nav="nav"
        :flows="{ label: 'Pinned', items: flows, onAdd: noop }"
        :usage="{ label: 'Task runs', used, limit: 10_000, detail: 'Resets Jan 1', action: { label: 'Upgrade', onClick: noop } }"
        :user="{ name: 'Ruben Haas', detail: 'Ops lead', avatar: man75, onSettings: noop }"
      >
        <template #app="{ app }">
          <UIcon :name="app" :style="{ color: app === 'i-simple-icons-hubspot' ? '#ff5c35' : undefined }" />
        </template>
      </AutomationSidebar>
      <div class="amsb-demo-main" aria-hidden="true">
        <p>{{ crumb }}</p>
        <h3>{{ title }}</h3>
        <span v-for="(w, i) in [92, 84, 88, 60, 0, 90, 76, 82, 48]" :key="i" :style="{ width: `${w}%` }" />
      </div>
    </div>
  </div>
</template>

<style>
.amsb-demo { container-type: inline-size; }
.amsb-demo-app {
  --amsb-demo-panel: #fff;
  --amsb-demo-line: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04);
  --amsb-demo-ink: rgba(0, 0, 0, 0.88);
  --amsb-demo-faint: rgba(0, 0, 0, 0.45);
  --amsb-demo-bar: rgba(0, 0, 0, 0.05);
  display: flex;
  gap: 8px;
  box-sizing: border-box;
  width: 760px;
  height: 800px;
  margin-inline: auto;
  padding: 8px;
  overflow: hidden;
  border-radius: 16px;
  background: #f8f8f8;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -12px rgba(0, 0, 0, 0.08);
  mask-image: linear-gradient(90deg, #000 432px, transparent);
  zoom: 0.72;
}
.amsb-demo-app:dir(rtl) { mask-image: linear-gradient(-90deg, #000 432px, transparent); }
.dark .amsb-demo-app {
  --amsb-demo-panel: #1c1c1c;
  --amsb-demo-line: 0 0 0 0.5px rgba(255, 255, 255, 0.1);
  --amsb-demo-ink: rgba(255, 255, 255, 0.92);
  --amsb-demo-faint: rgba(255, 255, 255, 0.46);
  --amsb-demo-bar: rgba(255, 255, 255, 0.06);
  background: #141414;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 8px 24px -12px rgba(0, 0, 0, 0.6);
}
.amsb-demo-main { flex: 1 1 0; min-width: 0; padding: 28px; border-radius: 14px; background: var(--amsb-demo-panel); box-shadow: var(--amsb-demo-line); }
.amsb-demo-main p { margin: 0; color: var(--amsb-demo-faint); font-size: 12px; line-height: 16px; }
.amsb-demo-main h3 { margin: 4px 0 24px; overflow: hidden; color: var(--amsb-demo-ink); font-size: 22px; font-weight: 500; line-height: 30px; letter-spacing: -0.44px; text-overflow: ellipsis; white-space: nowrap; }
.amsb-demo-main span { display: block; height: 8px; margin-bottom: 12px; border-radius: 4px; background: var(--amsb-demo-bar); }
/* Phones: only the sidebar, a little larger */
@container (width < 560px) {
  .amsb-demo-app { width: max-content; min-width: 0; mask-image: none !important; zoom: 0.8; }
  .amsb-demo-main { display: none; }
}
</style>
