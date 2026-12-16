<script lang="ts">
export interface Integration {
  id: string
  name: string
  /** "linear.app" */
  domain: string
  /** Short line under the name, e.g. "Project management" */
  category: string
  description: string
  /** Capabilities, shown as a checked list */
  features: string[]
  /** SVG path data (24×24) of the logo */
  path?: string
  /** Iconify name of the logo, when there is no path */
  icon?: string
  /** Brand color – fills the tile, or colors the logo on a white tile with `plain` */
  color?: string
  /** Neutral tile with the logo in its own color */
  plain?: boolean
  /** Tile in the text color with the logo in the background color, e.g. Vercel */
  inverted?: boolean
  connected?: boolean
}

export interface IntegrationPickerLabels {
  title?: string
  search?: string
  explore?: string
  connect?: string
  disconnect?: string
}

export const sampleIntegrations: Integration[] = [
  { id: 'linear', name: 'Linear', domain: 'linear.app', category: 'Project management', color: '#5e6ad2', icon: 'i-simple-icons-linear', connected: true, description: 'Turn requests from chat into issues and keep their status in sync both ways.', features: ['Create issues from any message', 'Two-way status sync', 'Link issues to customers'] },
  { id: 'notion', name: 'Notion', domain: 'notion.so', category: 'Docs & wiki', plain: true, icon: 'i-simple-icons-notion', connected: true, description: 'Search your workspace while you write and save answers as pages.', features: ['Search pages and databases', 'Save answers as pages', 'Keep docs in sync'] },
  { id: 'stripe', name: 'Stripe', domain: 'stripe.com', category: 'Payments', color: '#635bff', icon: 'i-simple-icons-stripe', connected: true, description: 'See customers, invoices and subscriptions next to every conversation.', features: ['Customer and invoice lookup', 'Subscription changes as events', 'Revenue per account'] },
  { id: 'figma', name: 'Figma', domain: 'figma.com', category: 'Design', plain: true, icon: 'i-logos-figma', description: 'Preview frames where you talk about them and link designs to their tasks.', features: ['Live frame previews', 'Comment threads in one place', 'Link frames to tasks'] },
  { id: 'hubspot', name: 'HubSpot', domain: 'hubspot.com', category: 'CRM', color: '#ff7a59', icon: 'i-simple-icons-hubspot', description: 'Keep contacts and deals current – notes and calls are logged for you.', features: ['Sync contacts and companies', 'Log activity on deals', 'Trigger workflows'] },
  { id: 'shopify', name: 'Shopify', domain: 'shopify.com', category: 'Commerce', color: '#95bf47', icon: 'i-simple-icons-shopify', description: 'Answer customer questions with the real order, product and stock in view.', features: ['Order and refund lookup', 'Low-stock alerts', 'Product catalog search'] },
  { id: 'airtable', name: 'Airtable', domain: 'airtable.com', category: 'Databases', plain: true, icon: 'i-logos-airtable', description: 'Read and update any base – rows and fields stay linked to your projects.', features: ['Read and write records', 'Watch views for changes', 'Map fields to properties'] },
  { id: 'webflow', name: 'Webflow', domain: 'webflow.com', category: 'Website', color: '#146ef5', icon: 'i-simple-icons-webflow', description: 'Publish CMS items and collect form submissions right from your workspace.', features: ['Publish CMS items', 'Collect form submissions', 'Schedule site updates'] },
  { id: 'vercel', name: 'Vercel', domain: 'vercel.com', category: 'Developer tools', inverted: true, icon: 'i-simple-icons-vercel', description: 'Follow deployments, previews and failed builds without switching tabs.', features: ['Deployment status', 'Preview links in threads', 'Build failure alerts'] },
  { id: 'clickup', name: 'ClickUp', domain: 'clickup.com', category: 'Project management', plain: true, icon: 'i-logos-clickup-icon', description: 'Create tasks, assign owners and track due dates across your spaces.', features: ['Create and assign tasks', 'Due date reminders', 'Sync across spaces'] },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import IntegrationPickerLogo from './IntegrationPickerLogo.vue'

export interface IntegrationPickerProps {
  integrations?: Integration[]
  /** Your product's name in the title, e.g. "ui-vue + Linear" */
  appName?: string
  /** Iconify name of your product's mark on the black tile; a two-square mark when left out */
  appIcon?: string
  /** Id of the integration that is picked first */
  defaultSelected?: string
  labels?: IntegrationPickerLabels
  /** explore: a switch connects, the button opens explore. connect: the button connects or disconnects */
  action?: 'explore' | 'connect'
  /** Shows the back button and runs on ← in an empty search */
  onBack?: () => void
  /** Runs on Esc in an empty search */
  onClose?: () => void
}

const props = withDefaults(defineProps<IntegrationPickerProps>(), {
  integrations: () => sampleIntegrations,
  appName: 'ui-vue',
  action: 'explore',
})
const emit = defineEmits<{
  toggle: [id: string, connected: boolean]
  explore: [id: string]
}>()
defineSlots<{
  /** Your product's mark on the black tile */
  'app-icon'?: () => unknown
  /** A service's logo, in the list (size 'sm') and on the tile ('lg') */
  'logo'?: (props: { integration: Integration, size: 'sm' | 'lg' }) => unknown
}>()

const uid = useId()
const t = computed(() => ({
  title: 'Integrations',
  search: 'Search integrations',
  explore: 'Explore integration',
  connect: 'Connect',
  disconnect: 'Disconnect',
  ...props.labels,
}))

// Connection state lives here; the groups keep the order they had when the list was given
const on = ref<Record<string, boolean>>({})
watch(() => props.integrations, (list) => {
  on.value = Object.fromEntries(list.map(i => [i.id, !!i.connected]))
}, { immediate: true })
const isOn = (id: string) => !!on.value[id]
const connectedCount = computed(() => props.integrations.filter(i => isOn(i.id)).length)

const query = ref('')
const matches = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? props.integrations.filter(i => `${i.name} ${i.category}`.toLowerCase().includes(q)) : props.integrations
})
const groups = computed(() => [
  { key: 'connected', label: 'Connected', items: matches.value.filter(i => i.connected) },
  { key: 'available', label: 'Available', items: matches.value.filter(i => !i.connected) },
].filter(g => g.items.length))
const flat = computed(() => groups.value.flatMap(g => g.items))

const selectedId = ref(props.defaultSelected ?? props.integrations[0]?.id ?? '')
// A search that hides the pick moves it to the first match
watch(flat, (list) => {
  if (list.length && !list.some(i => i.id === selectedId.value)) selectedId.value = list[0]!.id
})
const selected = computed(() => flat.value.find(i => i.id === selectedId.value) ?? null)
const selectedOn = computed(() => (selected.value ? isOn(selected.value.id) : false))

// Rows have fixed heights, so the sliding highlight's offset is plain arithmetic
const GROUP_H = 30
const ROW_H = 44
const highlightY = computed(() => {
  let y = 0
  for (const g of groups.value) {
    y += GROUP_H
    const i = g.items.findIndex(x => x.id === selectedId.value)
    if (i >= 0) return y + i * ROW_H
    y += g.items.length * ROW_H
  }
  return null
})

const listEl = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
function select(id: string) {
  selectedId.value = id
  nextTick(() => {
    listEl.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' })
  })
}
function move(step: number) {
  const list = flat.value
  if (!list.length) return
  const i = list.findIndex(x => x.id === selectedId.value)
  select(list[Math.min(list.length - 1, Math.max(0, i + step))]!.id)
}

function toggle(id = selectedId.value) {
  if (!id) return
  const next = !isOn(id)
  on.value = { ...on.value, [id]: next }
  emit('toggle', id, next)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') move(1)
  else if (e.key === 'ArrowUp') move(-1)
  else if (e.key === 'Enter') {
    if (e.target !== input.value && (e.target as HTMLElement).closest('button')) return
    toggle()
  }
  else if (e.key === 'Escape') {
    if (query.value) query.value = ''
    else if (props.onClose) props.onClose()
    else return
  }
  else if (e.key === 'ArrowLeft') {
    if (query.value || !props.onBack || (e.target !== input.value && e.target !== e.currentTarget)) return
    props.onBack()
  }
  else return
  e.preventDefault()
}

function onGlobalKey(e: KeyboardEvent) {
  if (e.key === '/' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    input.value?.focus()
  }
}

// The connected ring only runs while the picker is on screen
const root = ref<HTMLElement>()
const visible = ref(true)
let io: IntersectionObserver | undefined
const isMac = ref(true)
onMounted(() => {
  document.addEventListener('keydown', onGlobalKey)
  isMac.value = /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)
  if (root.value && 'IntersectionObserver' in window) {
    io = new IntersectionObserver(([e]) => { visible.value = !!e?.isIntersecting })
    io.observe(root.value)
  }
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onGlobalKey)
  io?.disconnect()
})

const optionId = (id: string) => `${uid}-o-${id}`
</script>

<template>
  <div ref="root" class="itp @container grid w-full min-w-0 overflow-hidden" @keydown="onKey">
    <!-- Search -->
    <div class="itp-head flex h-12 items-center gap-1.5 ps-2.5 pe-3">
      <button v-if="onBack" type="button" class="itp-icon-btn" aria-label="Back" @click="onBack">
        <svg viewBox="0 0 16 16" class="itp-stroke size-4"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
      </button>
      <label class="flex h-full min-w-0 flex-1 items-center gap-2" :class="onBack ? undefined : 'ps-0.5'">
        <span class="itp-chip shrink-0">{{ t.title }}</span>
        <input
          :id="`${uid}-q`"
          ref="input"
          v-model="query"
          type="text"
          role="combobox"
          autocomplete="off"
          spellcheck="false"
          class="itp-input min-w-0 flex-1"
          :placeholder="t.search"
          :aria-label="t.search"
          aria-expanded="true"
          aria-autocomplete="list"
          :aria-controls="`${uid}-list`"
          :aria-activedescendant="selected ? optionId(selected.id) : undefined"
        >
        <kbd class="itp-kbd shrink-0" aria-hidden="true">{{ isMac ? '⌘' : 'Ctrl ' }}/</kbd>
      </label>
    </div>

    <div class="itp-body grid">
      <!-- List -->
      <div ref="listEl" class="itp-list overflow-y-auto">
        <div :id="`${uid}-list`" class="relative" role="listbox" :aria-label="t.title">
          <span
            v-if="highlightY !== null"
            class="itp-highlight"
            :style="{ transform: `translateY(${highlightY}px)` }"
            aria-hidden="true"
          />
          <div v-for="g in groups" :key="g.key" class="relative" role="group" :aria-labelledby="`${uid}-g-${g.key}`">
            <div :id="`${uid}-g-${g.key}`" class="itp-group" role="presentation">
              {{ g.label }}
            </div>
            <div
              v-for="it in g.items"
              :id="optionId(it.id)"
              :key="it.id"
              :data-id="it.id"
              role="option"
              :aria-selected="it.id === selectedId"
              class="itp-row"
              :data-active="it.id === selectedId || undefined"
              @click="select(it.id)"
              @dblclick="toggle(it.id)"
            >
              <slot name="logo" :integration="it" size="sm">
                <IntegrationPickerLogo :integration="it" size="sm" />
              </slot>
              <span class="grid min-w-0">
                <b class="truncate font-normal">{{ it.name }}</b>
                <small class="itp-sub truncate">{{ it.category }}</small>
              </span>
            </div>
          </div>
        </div>
        <p v-if="!flat.length" class="itp-sub m-0 px-2 pt-2.5">
          No {{ t.title.toLowerCase() }} match <span class="itp-strong font-medium">“{{ query }}”</span>
        </p>
      </div>

      <!-- Details -->
      <section class="itp-detail flex min-w-0 flex-col overflow-y-auto" aria-live="polite">
        <template v-if="selected">
          <div class="itp-scene" :data-on="selectedOn || undefined" :data-paused="!visible || undefined" aria-hidden="true">
            <i class="itp-ring size-[90px]" />
            <i class="itp-ring size-[146px]" />
            <i class="itp-ring size-[202px]" />
            <i v-if="selectedOn" class="itp-pulse" />
            <span class="itp-tile itp-tile--app">
              <slot name="app-icon">
                <UIcon v-if="appIcon" :name="appIcon" class="size-[18px]" />
                <svg v-else viewBox="0 0 18 18" class="size-[18px]" fill="currentColor"><path fill-rule="evenodd" d="M7.5 0h9A1.5 1.5 0 0 1 18 1.5v9a1.5 1.5 0 0 1-1.5 1.5H12v4.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 0 16.5v-9A1.5 1.5 0 0 1 1.5 6H6V1.5A1.5 1.5 0 0 1 7.5 0ZM6 6h6v6H6Z" /></svg>
              </slot>
            </span>
            <span class="itp-arrows" :data-on="selectedOn || undefined">
              <svg viewBox="0 0 16 16" class="itp-stroke size-4"><path d="M3 6h10m-2.25-2.25L13 6l-2.25 2.25M13 10H3m2.25-2.25L3 10l2.25 2.25" /></svg>
            </span>
            <span :key="selected.id" class="itp-swap">
              <slot name="logo" :integration="selected" size="lg">
                <IntegrationPickerLogo :integration="selected" size="lg" />
              </slot>
            </span>
          </div>

          <div :key="selected.id" class="itp-text flex flex-1 flex-col px-4 pt-3 pb-4">
            <div class="flex h-10 items-start justify-between gap-3">
              <div class="grid min-w-0">
                <h3 :id="`${uid}-title`" class="itp-title truncate">
                  {{ appName }} + {{ selected.name }}
                </h3>
                <span class="itp-sub flex items-center gap-1.5">
                  <span class="truncate">{{ selected.domain }}</span>
                  <span v-if="selectedOn" class="itp-badge">Connected</span>
                </span>
              </div>
              <button
                v-if="action === 'explore'"
                type="button"
                role="switch"
                class="itp-switch"
                :aria-checked="selectedOn"
                :aria-label="`${selectedOn ? t.disconnect : t.connect} ${selected.name}`"
                @click="toggle()"
              />
            </div>
            <p class="itp-toned m-0 mt-2">
              {{ selected.description }}
            </p>
            <ul v-if="selected.features.length" class="itp-features itp-toned m-0 mt-2.5 mb-4 grid list-none gap-0.5 p-0">
              <li v-for="f in selected.features" :key="f" class="flex min-w-0 gap-2">
                <svg viewBox="0 0 24 24" class="itp-stroke mt-0.5 size-4 shrink-0"><path d="M20 6 9 17l-5-5" /></svg>
                <span class="truncate">{{ f }}</span>
              </li>
            </ul>
            <div>
              <button
                v-if="action === 'explore'"
                type="button"
                class="itp-btn"
                @click="emit('explore', selected.id)"
              >
                {{ t.explore }}
                <svg viewBox="0 0 24 24" class="itp-stroke size-4"><path d="m9 18 6-6-6-6" /></svg>
              </button>
              <button
                v-else
                type="button"
                class="itp-btn"
                :data-tone="selectedOn ? undefined : 'solid'"
                @click="toggle()"
              >
                {{ selectedOn ? t.disconnect : t.connect }}
              </button>
            </div>
          </div>
        </template>
        <p v-else class="itp-sub m-0 grid h-full place-items-center p-6 text-center">
          Pick {{ t.title === 'Integrations' ? 'an integration' : 'one' }} to see what it does
        </p>
      </section>
    </div>

    <!-- Footer -->
    <footer class="itp-foot itp-sub flex h-10 items-center justify-between gap-3 px-3">
      <span class="flex min-w-0 items-center gap-2">
        <i class="itp-dot" aria-hidden="true" />
        <span class="truncate tabular-nums">{{ connectedCount }} of {{ integrations.length }} connected</span>
      </span>
      <span class="itp-hints flex items-center gap-0.5" aria-hidden="true">
        <kbd class="itp-kbd">↑</kbd>
        <kbd class="itp-kbd">↓</kbd>
        <span class="ms-1 me-2">to move</span>
        <kbd class="itp-kbd">↵</kbd>
        <span class="ms-1">to switch</span>
      </span>
    </footer>
  </div>
</template>

<style>
.itp {
  --itp-bg: #fff;
  --itp-fg: rgb(0 0 0 / 0.88);
  --itp-strong: #000;
  --itp-toned: rgb(0 0 0 / 0.61);
  --itp-muted: rgb(0 0 0 / 0.45);
  --itp-icon: rgb(0 0 0 / 0.447);
  --itp-placeholder: rgb(0 0 0 / 0.3);
  --itp-line: rgb(0 0 0 / 0.06);
  --itp-fill: rgb(0 0 0 / 0.06);
  --itp-hover: rgb(0 0 0 / 0.03);
  --itp-key: rgb(0 0 0 / 0.1);
  --itp-on: rgb(0 96 226 / 0.765);
  --itp-off: rgb(0 0 0 / 0.12);
  --itp-arrow: rgb(0 0 0 / 0.3);
  --itp-ok: #1e8a4f;
  --itp-ok-bg: rgb(95 200 138 / 0.08);
  --itp-scene: rgb(0 0 0 / 0.016);
  --itp-scene-line: rgb(0 0 0 / 0.06);
  --itp-ring: rgb(0 0 0 / 0.06);
  --itp-lift: 0 1px 2px rgb(0 0 0 / 0.05), 0 8px 16px -8px rgb(0 0 0 / 0.18);
  --itp-ease: cubic-bezier(0.22, 1, 0.36, 1);
  grid-template-rows: auto minmax(0, 1fr) auto;
  border-radius: 10px;
  background: var(--itp-bg);
  color: var(--itp-fg);
  font-size: 13px;
  line-height: 20px;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .itp,
[data-theme='dark'] .itp {
  --itp-bg: #1c1c1e;
  --itp-fg: rgb(255 255 255 / 0.9);
  --itp-strong: #fff;
  --itp-toned: rgb(255 255 255 / 0.62);
  --itp-muted: rgb(255 255 255 / 0.46);
  --itp-icon: rgb(255 255 255 / 0.5);
  --itp-placeholder: rgb(255 255 255 / 0.3);
  --itp-line: rgb(255 255 255 / 0.08);
  --itp-fill: rgb(255 255 255 / 0.08);
  --itp-hover: rgb(255 255 255 / 0.04);
  --itp-key: rgb(255 255 255 / 0.12);
  --itp-on: rgb(79 176 254);
  --itp-off: rgb(255 255 255 / 0.14);
  --itp-arrow: rgb(255 255 255 / 0.3);
  --itp-ok: rgb(95 200 138);
  --itp-ok-bg: rgb(125 207 159 / 0.14);
  --itp-scene: rgb(255 255 255 / 0.02);
  --itp-scene-line: rgb(255 255 255 / 0.08);
  --itp-ring: rgb(255 255 255 / 0.07);
  --itp-lift: 0 1px 2px rgb(0 0 0 / 0.4), 0 10px 16px -8px rgb(0 0 0 / 0.6);
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.itp-strong { color: var(--itp-strong); }
.itp-toned { color: var(--itp-toned); }
.itp-sub { font-size: 12px; line-height: 16px; color: var(--itp-muted); }
.itp-head { border-bottom: 1px solid var(--itp-line); }
.itp-icon-btn {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--itp-icon);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.itp-icon-btn:hover { background: var(--itp-hover); color: var(--itp-fg); }
.itp-chip {
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--itp-fill);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--itp-toned);
}
.itp-input { background: transparent; color: var(--itp-fg); outline: none; }
.itp-input::placeholder { color: var(--itp-placeholder); }
.itp-stroke { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.itp-kbd {
  display: grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 0.5px var(--itp-key);
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--itp-muted);
}
.itp-body { grid-template-columns: 42.5% minmax(0, 1fr); height: 356px; }
.itp-list { padding: 0 4px 4px; border-inline-end: 1px solid var(--itp-line); overscroll-behavior: contain; }
.itp-group {
  padding: 10px 8px 4px;
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--itp-muted);
}
.itp-highlight {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 44px;
  border-radius: 6px;
  background: var(--itp-fill);
  transition: transform 90ms ease-out;
}
.itp-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  padding: 0 8px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 140ms ease;
}
.itp-row:not([data-active]):hover { background: var(--itp-hover); }
.itp-scene {
  position: relative;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 16px;
  height: 104px;
  margin: 8px 8px 0;
  overflow: hidden;
  border-radius: 8px;
  background: var(--itp-scene);
  box-shadow: inset 0 0 0 0.5px var(--itp-scene-line);
}
.itp-ring, .itp-pulse {
  position: absolute;
  top: 50%;
  left: 50%;
  border-radius: 50%;
  translate: -50% -50%;
  box-shadow: inset 0 0 0 0.5px var(--itp-ring);
}
.itp-pulse {
  width: 90px;
  height: 90px;
  box-shadow: inset 0 0 0 0.5px var(--itp-on);
  opacity: 0;
  animation: itp-pulse 2.8s var(--itp-ease) infinite;
}
.itp-scene[data-paused] .itp-pulse { animation-play-state: paused; }
@keyframes itp-pulse {
  from { opacity: 0.5; transform: scale(0.9); }
  to { opacity: 0; transform: scale(2.6); }
}
.itp-tile {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
}
.itp-tile--app { background: #000; color: #fff; box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.1), var(--itp-lift); }
.dark .itp-tile--app { box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.14), var(--itp-lift); }
.itp-arrows {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  color: var(--itp-arrow);
  transition: color 300ms ease, transform 500ms var(--itp-ease);
}
.itp-arrows[data-on] { color: var(--itp-on); transform: rotate(180deg); }
.itp-swap { position: relative; display: grid; animation: itp-swap 420ms var(--itp-ease); }
@keyframes itp-swap { from { opacity: 0; filter: blur(4px); transform: translateY(6px) scale(0.92); } }
.itp-text { animation: itp-in 360ms var(--itp-ease); }
@keyframes itp-in { from { opacity: 0; transform: translateY(4px); } }
.itp-title { margin: 0; font-size: 15px; line-height: 24px; font-weight: 500; color: var(--itp-strong); }
.itp-badge {
  flex-shrink: 0;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--itp-ok-bg);
  font-size: 11px;
  font-weight: 500;
  color: var(--itp-ok);
  animation: itp-in 260ms var(--itp-ease);
}
.itp-switch {
  position: relative;
  flex-shrink: 0;
  width: 32px;
  height: 18px;
  margin-top: 3px;
  border-radius: 6px;
  background: var(--itp-off);
  cursor: pointer;
  transition: background-color 220ms ease;
}
.itp-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.18);
  transition: transform 260ms var(--itp-ease);
}
.itp-switch[aria-checked='true'] { background: var(--itp-on); }
.itp-switch[aria-checked='true']::after { transform: translateX(14px); }
.itp-switch:focus-visible, .itp-btn:focus-visible, .itp-icon-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.itp-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  margin-top: 10px;
  padding: 0 6px 0 10px;
  border-radius: 6px;
  background: var(--itp-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  font-weight: 500;
  color: var(--itp-strong);
  cursor: pointer;
  transition: background-color 140ms ease;
}
.dark .itp-btn { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4); }
.itp-btn:hover { background: color-mix(in srgb, var(--itp-bg), var(--itp-strong) 4%); }
.itp-btn[data-tone='solid'] { padding: 0 10px; background: var(--itp-strong); color: var(--itp-bg); }
.itp-foot { border-top: 1px solid var(--itp-line); }
.itp-dot { flex-shrink: 0; width: 6px; height: 6px; border-radius: 2px; background: var(--itp-ok); }
@container (max-width: 559px) {
  .itp-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: 200px auto; height: auto; }
  .itp-list { border-inline-end: 0; border-bottom: 1px solid var(--itp-line); }
  .itp-hints { display: none; }
}
@container (max-width: 399px) {
  .itp-features { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .itp *, .itp *::after { transition: none !important; animation: none !important; }
}
</style>
