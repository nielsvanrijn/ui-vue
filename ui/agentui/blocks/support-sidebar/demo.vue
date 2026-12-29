<script setup lang="ts">
import { computed, ref } from 'vue'
import { man32, woman10, woman26, woman71 } from '../../portraits'
import SupportSidebar, { type SupportGroup, type SupportItem } from './SupportSidebar.vue'

const nav: SupportItem[] = [
  { id: 'inbox', label: 'Inbox', icon: 'i-hugeicons-inbox', badge: 12 },
  { id: 'mine', label: 'Assigned to me', icon: 'i-hugeicons-user', meta: 5 },
  { id: 'mentions', label: 'Mentions', icon: 'i-hugeicons-at', dot: true },
  { id: 'drafts', label: 'Agent drafts', agent: { id: 'drafts', busy: true }, meta: 6 },
]
const groups: SupportGroup[] = [
  {
    id: 'views',
    label: 'Views',
    items: [{
      id: 'all',
      label: 'All conversations',
      icon: 'i-hugeicons-message-01',
      children: [
        { id: 'open', label: 'Open', icon: 'i-hugeicons-tag-01', meta: 24 },
        { id: 'snoozed', label: 'Snoozed', icon: 'i-hugeicons-clock-01', meta: 8 },
        { id: 'waiting', label: 'Waiting on customer', icon: 'i-hugeicons-hourglass', meta: 5 },
      ],
    }],
  },
  {
    id: 'channels',
    label: 'Channels',
    items: [
      { id: 'email', label: 'Email', tile: { icon: 'i-logos-google-gmail' }, dot: true },
      { id: 'slack', label: 'Slack Connect', tile: { icon: 'i-logos-slack-icon' }, meta: 3 },
      { id: 'web', label: 'Website chat', tile: { icon: 'i-hugeicons-bubble-chat', color: '#6a50df' }, meta: 7 },
    ],
  },
  {
    id: 'team',
    label: 'Team',
    items: [
      { id: 'ines', label: 'Ines Halvorsen', person: { avatar: woman26, presence: 'online' }, meta: 4 },
      { id: 'ruben', label: 'Ruben Achterberg', person: { avatar: man32, presence: 'away' }, meta: 2 },
      { id: 'yara', label: 'Yara Lindqvist', person: { avatar: woman71, presence: 'offline' } },
    ],
  },
]

const current = ref('inbox')
const title = computed(() => {
  const all = [...nav, ...groups.flatMap(g => g.items.flatMap(i => [i, ...(i.children ?? [])]))]
  return all.find(i => i.id === current.value)?.label
})
</script>

<template>
  <div class="spsd">
    <div class="spsd-app">
      <SupportSidebar
        v-model:current="current"
        :workspace="{ name: 'Tidewell', logo: 'i-hugeicons-sailboat-offshore' }"
        :nav="nav"
        :groups="groups"
        :sla="{ label: 'First reply', value: '4m median', onTime: 41, atRisk: 3, breached: 1, onClick: () => {} }"
        :user="{ name: 'Noor Castellan', detail: 'Support lead', avatar: woman10, onSettings: () => {} }"
        @search="() => {}"
      />
      <div class="spsd-page" aria-hidden="true">
        <span class="spsd-crumb">Support</span>
        <span class="spsd-title">{{ title }}</span>
        <i v-for="(w, n) in [270, 247, 257, 176, 264, 223, 241, 141]" :key="n" :style="{ width: `${w}px` }" />
      </div>
    </div>
  </div>
</template>

<style>
.spsd { container-type: inline-size; }
.spsd-app {
  zoom: 0.8;
  width: fit-content;
  height: 800px;
  margin-inline: auto;
  padding: 8px;
  border-radius: 16px;
  background: #f8f8f8;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.05), 0 8px 24px -12px rgb(0 0 0 / 0.08);
}
.dark .spsd-app { background: #131313; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.05), 0 8px 24px -12px rgb(0 0 0 / 0.5); }
.spsd-page { display: none; }
@container (width >= 560px) {
  .spsd-app { display: flex; gap: 8px; width: 760px; zoom: 0.72; -webkit-mask-image: linear-gradient(to right, #000 45%, transparent); mask-image: linear-gradient(to right, #000 45%, transparent); }
  [dir="rtl"] .spsd-app { -webkit-mask-image: linear-gradient(to left, #000 45%, transparent); mask-image: linear-gradient(to left, #000 45%, transparent); }
  .spsd-page { display: block; flex: 1; min-width: 0; padding: 28px; overflow: hidden; border-radius: 14px; background: #fff; box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08); }
  .dark .spsd-page { background: #1c1c1c; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1); }
}
.spsd-crumb { display: block; font-size: 12px; line-height: 16px; color: var(--ui-text-muted); }
.spsd-title { display: block; margin: 6px 0 24px; font-size: 22px; font-weight: 500; line-height: 28px; letter-spacing: -0.02em; white-space: nowrap; color: var(--ui-text); }
.spsd-page i { display: block; height: 8px; margin-bottom: 12px; border-radius: 4px; background: rgb(0 0 0 / 0.05); }
.dark .spsd-page i { background: rgb(255 255 255 / 0.06); }
.spsd-page i:nth-of-type(4) { margin-bottom: 32px; }
</style>
