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
  /** White tile with the logo in its own color */
  plain?: boolean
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
  { id: 'vercel', name: 'Vercel', domain: 'vercel.com', category: 'Developer tools', color: '#000000', icon: 'i-simple-icons-vercel', description: 'Follow deployments, previews and failed builds without switching tabs.', features: ['Deployment status', 'Preview links in threads', 'Build failure alerts'] },
  { id: 'clickup', name: 'ClickUp', domain: 'clickup.com', category: 'Project management', plain: true, icon: 'i-logos-clickup-icon', description: 'Create tasks, assign owners and track due dates across your spaces.', features: ['Create and assign tasks', 'Due date reminders', 'Sync across spaces'] },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import IntegrationPickerLogo from './IntegrationPickerLogo.vue'

export interface IntegrationPickerProps {
  integrations?: Integration[]
  /** Your product's name in the title, e.g. "affectUI + Linear" */
  appName?: string
  /** Iconify name of your product's mark on the black tile */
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
  appName: 'affectUI',
  appIcon: 'i-lucide-squares-unite',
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

// Bumped on each connect, so the arrows turn once
const turns = ref(0)
function toggle(id = selectedId.value) {
  if (!id) return
  const next = !isOn(id)
  on.value = { ...on.value, [id]: next }
  if (next) turns.value++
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
  <div ref="root" class="itp @container w-full min-w-0 overflow-hidden rounded-xl bg-default text-[13px]/5 text-default" @keydown="onKey">
    <!-- Search -->
    <div class="itp-head flex h-[47px] items-center gap-2 px-3">
      <button v-if="onBack" type="button" class="itp-icon-btn" aria-label="Back" @click="onBack">
        <UIcon name="i-lucide-chevron-left" class="size-4" />
      </button>
      <span class="itp-chip shrink-0">{{ t.title }}</span>
      <input
        :id="`${uid}-q`"
        ref="input"
        v-model="query"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        class="min-w-0 flex-1 bg-transparent text-[13px] text-highlighted outline-none placeholder:text-dimmed"
        :placeholder="t.search"
        :aria-label="t.search"
        aria-expanded="true"
        aria-autocomplete="list"
        :aria-controls="`${uid}-list`"
        :aria-activedescendant="selected ? optionId(selected.id) : undefined"
      >
      <kbd class="itp-kbd shrink-0 px-1.5" aria-hidden="true">{{ isMac ? '⌘' : 'Ctrl ' }}/</kbd>
    </div>

    <div class="itp-body grid">
      <!-- List -->
      <div ref="listEl" class="itp-list overflow-y-auto p-1">
        <div :id="`${uid}-list`" role="listbox" :aria-label="t.title">
          <div v-for="g in groups" :key="g.key" role="group" :aria-labelledby="`${uid}-g-${g.key}`">
            <div :id="`${uid}-g-${g.key}`" class="itp-group px-2 pt-2 pb-1.5" role="presentation">
              {{ g.label }}
            </div>
            <div
              v-for="it in g.items"
              :id="optionId(it.id)"
              :key="it.id"
              :data-id="it.id"
              role="option"
              :aria-selected="it.id === selectedId"
              class="itp-row flex h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2"
              :data-active="it.id === selectedId || undefined"
              @click="select(it.id)"
              @dblclick="toggle(it.id)"
            >
              <slot name="logo" :integration="it" size="sm">
                <IntegrationPickerLogo :integration="it" size="sm" />
              </slot>
              <span class="grid min-w-0 flex-1">
                <span class="truncate text-[13px]/5 text-highlighted">{{ it.name }}</span>
                <span class="truncate text-xs text-muted">{{ it.category }}</span>
              </span>
            </div>
          </div>
        </div>
        <p v-if="!flat.length" class="m-0 px-2 pt-2 text-xs text-muted">
          No {{ t.title.toLowerCase() }} match <span class="font-medium text-highlighted">“{{ query }}”</span>
        </p>
      </div>

      <!-- Details -->
      <div class="itp-detail min-w-0 overflow-y-auto" aria-live="polite">
        <template v-if="selected">
          <div class="itp-scene relative mx-2 mt-2 h-[104px] overflow-hidden rounded-[10px]" :data-on="selectedOn || undefined" :data-paused="!visible || undefined" aria-hidden="true">
            <svg class="absolute top-1/2 left-1/2 size-[260px] -translate-1/2 overflow-visible" viewBox="-130 -130 260 260">
              <circle class="itp-ring" r="45" />
              <circle class="itp-ring" r="100.75" />
              <circle v-if="selectedOn" class="itp-pulse" r="45" />
            </svg>
            <div class="absolute inset-0 flex items-center justify-center gap-[17px]">
              <span class="itp-tile itp-tile--app">
                <slot name="app-icon"><UIcon :name="appIcon" class="size-6" /></slot>
              </span>
              <span :key="`${turns}`" class="itp-arrows" :data-on="selectedOn || undefined" :data-turn="turns > 0 && selectedOn || undefined">
                <UIcon name="i-lucide-arrow-right-left" class="size-4" />
              </span>
              <span :key="selected.id" class="itp-swap">
                <slot name="logo" :integration="selected" size="lg">
                  <IntegrationPickerLogo :integration="selected" size="lg" />
                </slot>
              </span>
            </div>
          </div>

          <div :key="selected.id" class="itp-text px-[17px] pt-3 pb-4">
            <div class="flex items-center gap-3">
              <h3 :id="`${uid}-title`" class="m-0 min-w-0 flex-1 truncate text-[15px]/6 font-medium text-highlighted">
                {{ appName }} + {{ selected.name }}
              </h3>
              <button
                v-if="action === 'explore'"
                type="button"
                role="switch"
                class="itp-switch"
                :aria-checked="selectedOn"
                :aria-label="`${selectedOn ? t.disconnect : t.connect} ${selected.name}`"
                @click="toggle()"
              >
                <span class="itp-thumb" />
              </button>
            </div>
            <div class="flex h-5 items-center gap-1.5 text-xs text-muted">
              <span class="truncate">{{ selected.domain }}</span>
              <span v-if="selectedOn" class="itp-badge">Connected</span>
            </div>
            <p class="m-0 mt-1.5 text-[13px]/5 text-toned">
              {{ selected.description }}
            </p>
            <ul v-if="selected.features.length" class="itp-features m-0 mt-2.5 list-none p-0">
              <li v-for="f in selected.features" :key="f" class="flex h-[22px] items-center gap-2 text-[13px] text-toned">
                <UIcon name="i-lucide-check" class="size-3.5 shrink-0 text-dimmed" />
                <span class="truncate">{{ f }}</span>
              </li>
            </ul>
            <button
              v-if="action === 'explore'"
              type="button"
              class="itp-btn mt-6"
              @click="emit('explore', selected.id)"
            >
              {{ t.explore }}
              <UIcon name="i-lucide-chevron-right" class="size-3.5 text-muted" />
            </button>
            <button
              v-else
              type="button"
              class="itp-btn mt-6"
              :data-tone="selectedOn ? undefined : 'solid'"
              @click="toggle()"
            >
              {{ selectedOn ? t.disconnect : t.connect }}
            </button>
          </div>
        </template>
        <p v-else class="m-0 grid h-full place-items-center p-6 text-center text-xs text-dimmed">
          Pick {{ t.title === 'Integrations' ? 'an integration' : 'one' }} to see what it does
        </p>
      </div>
    </div>

    <!-- Footer -->
    <div class="itp-foot flex h-10 items-center gap-2 px-3 text-xs text-muted">
      <span class="itp-dot" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate">{{ connectedCount }} of {{ integrations.length }} connected</span>
      <span class="itp-hints flex items-center gap-1.5" aria-hidden="true">
        <kbd class="itp-kbd w-5"><UIcon name="i-lucide-arrow-up" class="size-3" /></kbd>
        <kbd class="itp-kbd w-5"><UIcon name="i-lucide-arrow-down" class="size-3" /></kbd>
        <span class="ms-0.5 me-2.5">to move</span>
        <kbd class="itp-kbd w-5"><UIcon name="i-lucide-corner-down-left" class="size-3" /></kbd>
        <span class="ms-0.5">to switch</span>
      </span>
    </div>
  </div>
</template>

<style>
.itp {
  --ui-text-toned: #545454;
  --ui-itp-line: #f0f0f0;
  --ui-itp-active: #f0f0f0;
  --ui-itp-hover: #f7f7f7;
  --ui-itp-scene: #fbfbfb;
  --ui-itp-scene-line: #ececec;
  --ui-itp-on: #3a80e0;
  --ui-itp-off: #e5e5e5;
  --ui-itp-pulse: #3a80e0;
  --ui-itp-ok: #1e8a4f;
  --ui-itp-ok-bg: #f2fbf6;
  --itp-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow: 0 0 0 1px #e8e8e8, 0 1px 2px rgb(0 0 0 / 0.04);
}
.dark .itp,
[data-theme='dark'] .itp {
  --ui-bg: #1c1c1e;
  --ui-text-highlighted: #f5f5f5;
  --ui-text-toned: #c4c4c6;
  --ui-text-muted: #9f9fa0;
  --ui-text-dimmed: #77777a;
  --ui-itp-line: #2e2e30;
  --ui-itp-active: #2e2e30;
  --ui-itp-hover: #262628;
  --ui-itp-scene: #202022;
  --ui-itp-scene-line: #313133;
  --ui-itp-on: #4ca9f4;
  --ui-itp-off: #3a3a3c;
  --ui-itp-pulse: #4ca9f4;
  --ui-itp-ok: #5fc88a;
  --ui-itp-ok-bg: #2a3530;
  box-shadow: 0 0 0 1px #2e2e30;
  -webkit-font-smoothing: antialiased;
}
.itp-head { border-bottom: 1px solid var(--ui-itp-line); }
.itp-icon-btn {
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  margin-inline-start: 0.125rem;
  border-radius: 0.375rem;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.itp-icon-btn:hover { background: var(--ui-itp-hover); color: var(--ui-text-highlighted); }
.itp-chip {
  display: inline-flex;
  align-items: center;
  height: 1.25rem;
  padding: 0 0.375rem;
  border-radius: 0.375rem;
  background: var(--ui-itp-active);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-text-toned);
}
.itp-kbd {
  display: inline-grid;
  place-items: center;
  height: 1.25rem;
  border-radius: 0.375rem;
  box-shadow: inset 0 0 0 1px var(--ui-border);
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-text-muted);
}
.dark .itp-kbd { box-shadow: inset 0 0 0 1px #383839; }
.itp-body { grid-template-columns: 280px minmax(0, 1fr); height: 357px; }
.itp-list { border-inline-end: 1px solid var(--ui-itp-line); overscroll-behavior: contain; }
.itp-group { font-size: 10px; line-height: 1rem; font-weight: 500; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ui-text-muted); }
.itp-row { transition: background-color 70ms ease; }
.itp-row:hover { background: var(--ui-itp-hover); }
.itp-row[data-active] { background: var(--ui-itp-active); }
.itp-scene { background: var(--ui-itp-scene); box-shadow: inset 0 0 0 1px var(--ui-itp-scene-line); }
.itp-ring { fill: none; stroke: var(--ui-itp-scene-line); stroke-width: 0.5; }
.itp-pulse {
  fill: none;
  stroke: var(--ui-itp-pulse);
  stroke-width: 1;
  transform-origin: 0 0;
  animation: itp-pulse 2.6s cubic-bezier(0.2, 0.6, 0.35, 1) infinite;
}
.itp-scene[data-paused] .itp-pulse { animation-play-state: paused; }
@keyframes itp-pulse {
  from { transform: scale(1); opacity: 0.22; }
  to { transform: scale(2.9); opacity: 0; }
}
.itp-tile {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.1), 0 4px 10px -4px rgb(0 0 0 / 0.12);
}
.itp-tile--app { background: #000; color: #fff; }
.itp-arrows { display: grid; color: var(--ui-text-dimmed); transition: color 200ms ease; }
.itp-arrows[data-on] { color: var(--ui-itp-on); }
.itp-arrows[data-turn] { animation: itp-turn 480ms var(--itp-ease); }
@keyframes itp-turn { from { transform: rotate(-180deg); } }
.itp-swap { display: grid; animation: itp-swap 220ms var(--itp-ease); }
@keyframes itp-swap { from { opacity: 0; filter: blur(4px); transform: translateY(4px); } }
.itp-text { animation: itp-fade 180ms ease; }
@keyframes itp-fade { from { opacity: 0.35; transform: translateY(1px); } }
.itp-switch {
  position: relative;
  flex-shrink: 0;
  width: 32px;
  height: 18px;
  border-radius: 999px;
  background: var(--ui-itp-off);
  cursor: pointer;
  transition: background-color 160ms ease;
}
.itp-switch[aria-checked='true'] { background: var(--ui-itp-on); }
.itp-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transition: transform 180ms var(--itp-ease);
}
.itp-switch[aria-checked='true'] .itp-thumb { transform: translateX(14px); }
.itp-switch:focus-visible, .itp-btn:focus-visible, .itp-icon-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.itp-badge {
  display: inline-flex;
  align-items: center;
  height: 1rem;
  padding: 0 0.3125rem;
  border-radius: 0.25rem;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-itp-ok);
  background: var(--ui-itp-ok-bg);
}
.itp-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 1.75rem;
  padding: 0 0.5rem 0 0.625rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px #ebebeb, 0 1px 2px rgb(0 0 0 / 0.05);
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-highlighted);
  cursor: pointer;
  transition: background-color 120ms ease;
}
.itp-btn:hover { background: var(--ui-itp-hover); }
.itp-btn[data-tone='solid'] { padding: 0 0.75rem; background: var(--ui-text-highlighted); color: var(--ui-bg); box-shadow: none; }
.dark .itp-btn { box-shadow: 0 0 0 1px #303030; }
.dark .itp-btn[data-tone='solid'] { box-shadow: none; }
.itp-foot { border-top: 1px solid var(--ui-itp-line); }
.itp-dot { width: 7px; height: 7px; margin-inline: 0.125rem; border-radius: 2px; background: var(--ui-itp-ok); }
@container (max-width: 559px) {
  .itp-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: 200px auto; height: auto; }
  .itp-list { border-inline-end: 0; border-bottom: 1px solid var(--ui-itp-line); }
  .itp-hints { display: none; }
}
@container (max-width: 399px) {
  .itp-features { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .itp *, .itp *::before { transition: none !important; animation: none !important; }
}
</style>
