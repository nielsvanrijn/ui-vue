<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import AgentOpsSidebar, { type AgentOpsAgent } from './AgentOpsSidebar.vue'
import { woman68 } from '../../portraits'

const nav = [
  { id: 'agents', label: 'Agents', agent: true, meta: 8 },
  { id: 'runs', label: 'Runs', icon: 'i-hugeicons-play-list' },
  { id: 'approvals', label: 'Approvals', icon: 'i-hugeicons-checkmark-badge-01', badge: 2 },
  { id: 'schedules', label: 'Schedules', icon: 'i-hugeicons-calendar-03', meta: 5 },
]
const agents = ref<AgentOpsAgent[]>([
  {
    id: 'leads', name: 'Lead scorer', on: true, busy: true, runs: 214,
    tools: [
      { id: 'gmail', name: 'Gmail', icon: 'i-logos-google-gmail' },
      { id: 'hubspot', name: 'HubSpot', icon: 'i-simple-icons-hubspot', color: '#ff5c35' },
      { id: 'slack', name: 'Slack', icon: 'i-logos-slack-icon' },
    ],
  },
  {
    id: 'invoices', name: 'Invoice filer', on: false, runs: 38, color: 'rgba(19, 179, 160, 0.9)',
    tools: [
      { id: 'stripe', name: 'Stripe', icon: 'i-selfhst-stripe' },
      { id: 'notion', name: 'Notion', icon: 'i-simple-icons-notion' },
    ],
  },
])
const hours = ref([3, 2, 2, 1, 2, 4, 7, 11, 15, 17, 16, 14, 17, 19, 18, 16, 14, 12, 10, 8, 6, 5, 4, 2])
const current = ref('')
const crumb = computed(() => (nav.some(n => n.id === current.value) ? 'Acme' : 'Agents'))
const title = computed(() => [...nav.map(n => ({ id: n.id, name: n.label })), ...agents.value].find(i => i.id === current.value)?.name ?? agents.value[0]!.name)

function setOn(id: string, on: boolean) {
  agents.value = agents.value.map(a => (a.id === id ? { ...a, on, busy: on } : a))
}

// Every few seconds a run comes in from an agent that is on; the hour fills up, then empties again
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let timer: ReturnType<typeof setInterval> | undefined
let step = 0
onMounted(() => {
  timer = setInterval(() => {
    if (!onScreen.value) return
    const on = agents.value.filter(a => a.on)
    if (!on.length) return
    const id = on[step++ % on.length]!.id
    agents.value = agents.value.map(a => (a.id === id ? { ...a, runs: a.runs! + 1 } : a))
    const now = hours.value.at(-1)!
    hours.value = [...hours.value.slice(0, -1), now >= 14 ? 2 : now + 1]
  }, 3600)
})
onBeforeUnmount(() => clearInterval(timer))

const noop = () => {}
</script>

<template>
  <div ref="root" class="aosb-demo">
    <div class="aosb-demo-app">
      <AgentOpsSidebar
        v-model:current="current"
        :workspace="{ name: 'Acme', logo: 'i-lucide-asterisk' }"
        :search="{ label: 'Find an agent', shortcut: '/', onOpen: noop }"
        :nav="nav"
        :agents="agents"
        :on-toggle-agent="setOn"
        :on-filter-agents="noop"
        :activity="{ hours, retries: [9], status: { label: 'Healthy', tone: 'ok' } }"
        :user="{ name: 'Nora Lind', detail: 'Ops lead', avatar: woman68, onSettings: noop }"
      />
      <div class="aosb-demo-main" aria-hidden="true">
        <p>{{ crumb }}</p>
        <h3>{{ title }}</h3>
        <span v-for="(w, i) in [92, 84, 88, 60, 0, 90, 76, 82, 48]" :key="i" :style="{ width: `${w}%` }" />
      </div>
    </div>
  </div>
</template>

<style>
.aosb-demo { container-type: inline-size; }
.aosb-demo-app {
  --aosb-demo-ink: rgba(0, 0, 0, 0.88);
  --aosb-demo-faint: rgba(0, 0, 0, 0.45);
  --aosb-demo-bar: rgba(0, 0, 0, 0.05);
  display: flex;
  gap: 8px;
  box-sizing: border-box;
  width: 760px;
  height: 800px;
  margin-inline: auto;
  padding: 8px;
  overflow: hidden;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -12px rgba(0, 0, 0, 0.08);
  mask-image: linear-gradient(90deg, #000 432px, transparent);
  zoom: 0.72;
}
.aosb-demo-app:dir(rtl) { mask-image: linear-gradient(-90deg, #000 432px, transparent); }
.dark .aosb-demo-app {
  --aosb-demo-ink: rgba(255, 255, 255, 0.92);
  --aosb-demo-faint: rgba(255, 255, 255, 0.46);
  --aosb-demo-bar: rgba(255, 255, 255, 0.06);
  background: #0f0f0f;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 8px 24px -12px rgba(0, 0, 0, 0.6);
}
.aosb-demo-main { flex: 1 1 0; min-width: 0; padding: 28px; }
.aosb-demo-main p { margin: 0; color: var(--aosb-demo-faint); font-size: 12px; line-height: 16px; }
.aosb-demo-main h3 { margin: 4px 0 24px; overflow: hidden; color: var(--aosb-demo-ink); font-size: 22px; font-weight: 500; line-height: 30px; letter-spacing: -0.44px; text-overflow: ellipsis; white-space: nowrap; }
.aosb-demo-main span { display: block; height: 8px; margin-bottom: 12px; border-radius: 4px; background: var(--aosb-demo-bar); }
/* Phones: only the sidebar, a little larger */
@container (width < 560px) {
  .aosb-demo-app { width: max-content; min-width: 0; mask-image: none !important; zoom: 0.8; }
  .aosb-demo-main { display: none; }
}
</style>
