<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { woman85 } from '../../portraits'
import ResearchSidebar, { type ResearchItem } from './ResearchSidebar.vue'

const nav: ResearchItem[] = [
  { id: 'sources', label: 'Sources', icon: 'i-hugeicons-book-02', meta: 126 },
  { id: 'projects', label: 'Projects', icon: 'i-hugeicons-folder-01', action: { label: 'New project' } },
  { id: 'alerts', label: 'Alerts', icon: 'i-hugeicons-notification-01', badge: 2 },
]
const pages: ResearchItem[] = [
  { id: 'notes', label: 'Interview notes', icon: 'i-hugeicons-note-01', meta: 12 },
  { id: 'evidence', label: 'Evidence board', icon: 'i-hugeicons-workflow-square-03', meta: 27 },
  { id: 'survey', label: 'Survey results', icon: 'i-hugeicons-note-01', meta: 4 },
  { id: 'ask', label: 'Ask this project', agent: true, shortcut: '⌘J' },
]
const history: ResearchItem[] = [
  { id: 'h1', label: 'Shade trees and heat stress', meta: '8m' },
  { id: 'h2', label: 'Rain gardens, year one', meta: '2h' },
  { id: 'h3', label: 'Night cooling in courtyards', meta: '1d' },
  { id: 'h4', label: 'Green roofs and upkeep', meta: '3d' },
  { id: 'h5', label: 'Pocket parks pilot', meta: '1w' },
]
const current = ref('notes')
const deep = ref(true)
const title = computed(() => [...nav, ...pages, ...history].find(i => i.id === current.value)?.label)

// Starting a brief keeps the agent's mark busy for a moment
const busy = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
function start() {
  busy.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (busy.value = false), 4000)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="rsbd">
    <div class="rsbd-app">
      <ResearchSidebar
        v-model:current="current"
        v-model:deep-research="deep"
        :brand="{ name: 'Fieldnote', logo: 'i-hugeicons-telescope-01' }"
        :primary="{ label: 'Start a brief', shortcut: '⌘N', busy, onClick: start }"
        :nav="nav"
        :notebook="{ title: 'Cooler cities', items: pages }"
        :history="{ label: 'Recent', items: history, onShowAll: () => {} }"
        :model="{ name: 'Opus 5.6', logo: 'i-logos-claude-icon', onClick: () => {} }"
        :sources="{
          count: 126,
          apps: [
            { name: 'Zotero', icon: 'i-selfhst-zotero' },
            { name: 'Google Drive', icon: 'i-logos-google-drive' },
            { name: 'Web', icon: 'i-hugeicons-globe-02', color: '#0190fe' },
          ],
          onClick: () => {},
        }"
        :user="{ name: 'Mirte Valkenburg', detail: 'Climate lab', avatar: woman85, onClick: () => {} }"
        @search="() => {}"
      />
      <div class="rsbd-page" aria-hidden="true">
        <span class="rsbd-crumb">Cooler cities</span>
        <span class="rsbd-title">{{ title }}</span>
        <i v-for="(w, n) in [270, 247, 257, 176, 264, 223, 241, 141]" :key="n" :style="{ width: `${w}px` }" />
      </div>
    </div>
  </div>
</template>

<style>
.rsbd { container-type: inline-size; }
.rsbd-app {
  zoom: 0.8;
  width: fit-content;
  height: 800px;
  margin-inline: auto;
  padding: 8px;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.05), 0 8px 24px -12px rgb(0 0 0 / 0.08);
}
.dark .rsbd-app { background: #0f0f0f; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.05), 0 8px 24px -12px rgb(0 0 0 / 0.5); }
.rsbd-page { display: none; }
@container (width >= 560px) {
  .rsbd-app { display: flex; gap: 8px; width: 760px; zoom: 0.72; -webkit-mask-image: linear-gradient(to right, #000 45%, transparent); mask-image: linear-gradient(to right, #000 45%, transparent); }
  [dir="rtl"] .rsbd-app { -webkit-mask-image: linear-gradient(to left, #000 45%, transparent); mask-image: linear-gradient(to left, #000 45%, transparent); }
  .rsbd-page { display: block; flex: 1; min-width: 0; padding: 28px; overflow: hidden; }
}
.rsbd-crumb { display: block; font-size: 12px; line-height: 16px; color: var(--ui-text-muted); }
.rsbd-title { display: block; margin: 6px 0 24px; font-size: 22px; font-weight: 500; line-height: 28px; letter-spacing: -0.02em; white-space: nowrap; color: var(--ui-text); }
.rsbd-page i { display: block; height: 8px; margin-bottom: 12px; border-radius: 4px; background: rgb(0 0 0 / 0.05); }
.dark .rsbd-page i { background: rgb(255 255 255 / 0.06); }
.rsbd-page i:nth-of-type(4) { margin-bottom: 32px; }
</style>
