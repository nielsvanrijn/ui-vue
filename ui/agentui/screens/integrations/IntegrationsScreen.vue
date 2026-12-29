<script lang="ts">
export interface Integration {
  id: string
  name: string
  description: string
  section: string
  /** Iconify name of the logo */
  icon: string
  /** Brand colour behind a white glyph; without it the logo sits on a card */
  bg?: string
  /** Glyph colour for a one-colour logo on a card */
  color?: string
  official?: boolean
  connected?: boolean
  /** Folded behind the section's "… and N more" button until it is opened */
  more?: boolean
}

const INTEGRATIONS: Integration[] = [
  { id: 'slack', name: 'Slack', section: 'Popular', icon: 'i-logos-slack-icon', official: true, connected: true, description: 'Get alerts in your channels and act on them without leaving the conversation.' },
  { id: 'notion', name: 'Notion', section: 'Popular', icon: 'i-logos-notion-icon', official: true, description: 'Turn records into pages and keep project docs in sync both ways.' },
  { id: 'linear', name: 'Linear', section: 'Popular', icon: 'i-simple-icons-linear', bg: '#5e6ad2', official: true, description: 'Create issues from customer feedback and track them to release.' },
  { id: 'figma', name: 'Figma', section: 'Popular', icon: 'i-logos-figma', official: true, description: 'Preview designs inline and link frames to the work they belong to.' },
  { id: 'github', name: 'GitHub', section: 'Popular', icon: 'i-simple-icons-github', bg: '#171717', official: true, description: 'Link pull requests and see deploy status next to every task.' },
  { id: 'hubspot', name: 'HubSpot', section: 'Popular', icon: 'i-simple-icons-hubspot', color: '#ff5c35', official: true, description: 'Keep contacts, companies and deals matched across both tools.' },
  { id: 'stripe', name: 'Stripe', section: 'Popular', icon: 'i-simple-icons-stripe', bg: '#635bff', official: true, more: true, description: 'Sync customers, invoices and subscriptions in real time.' },
  { id: 'zapier', name: 'Zapier', section: 'Popular', icon: 'i-simple-icons-zapier', bg: '#ff4f00', official: true, more: true, description: 'Connect 6,000 apps with no-code workflows and triggers.' },
  { id: 'airtable', name: 'Airtable', section: 'Popular', icon: 'i-logos-airtable', more: true, description: 'Mirror bases as tables and keep fields in sync automatically.' },
  { id: 'jira', name: 'Jira', section: 'Popular', icon: 'i-logos-jira', more: true, description: 'Sync issues, statuses and assignees with your Jira projects.' },
  { id: 'google-drive', name: 'Google Drive', section: 'Google', icon: 'i-logos-google-drive', description: 'Pick files from Drive and preview them without downloading.' },
  { id: 'google-calendar', name: 'Google Calendar', section: 'Google', icon: 'i-logos-google-calendar', description: 'See upcoming meetings with every contact in one timeline.' },
  { id: 'google-analytics', name: 'Google Analytics', section: 'Google', icon: 'i-logos-google-analytics', description: 'Attribute signups to the campaigns and pages that brought them.' },
  { id: 'zoom', name: 'Zoom', section: 'Communication', icon: 'i-simple-icons-zoom', bg: '#0b5cff', description: 'Start meetings from any record and save the recording link.' },
  { id: 'discord', name: 'Discord', section: 'Communication', icon: 'i-simple-icons-discord', bg: '#5865f2', description: 'Post updates to community channels when something ships.' },
  { id: 'intercom', name: 'Intercom', section: 'Communication', icon: 'i-simple-icons-intercom', bg: '#1f8ded', description: 'See conversations next to the customer and reply from one place.' },
  { id: 'calendly', name: 'Calendly', section: 'Communication', icon: 'i-simple-icons-calendly', bg: '#006bff', description: 'Log booked meetings and the answers people gave when booking.' },
  { id: 'typeform', name: 'Typeform', section: 'Communication', icon: 'i-simple-icons-typeform', bg: '#262627', description: 'Create records from form answers the moment they come in.' },
  { id: 'dropbox', name: 'Dropbox', section: 'Communication', icon: 'i-logos-dropbox', description: 'Attach files from Dropbox and keep shared folders linked.' },
  { id: 'mixpanel', name: 'Mixpanel', section: 'Communication', icon: 'i-simple-icons-mixpanel', bg: '#7856ff', more: true, description: 'Send product events and build reports from real usage.' },
  { id: 'make', name: 'Make', section: 'Communication', icon: 'i-simple-icons-make', bg: '#6d00cc', more: true, description: 'Build visual multi-step automations with branches and filters.' },
  { id: 'paddle', name: 'Paddle', section: 'Communication', icon: 'i-simple-icons-paddle', bg: '#fddd35', more: true, description: 'Handle checkout, tax and subscriptions as merchant of record.' },
]

// How long connecting takes before the check shows
const CONNECT_MS = 1100
// The toast's whole life: rise in, wait, fade out
const TOAST_MS = 2200
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import Button from '../../buttons/button/Button.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import SkeletonLoading from '../../feedback/skeleton/SkeletonLoading.vue'
import SectionTabs from '../files/SectionTabs.vue'
import IntegrationLogo from './IntegrationLogo.vue'

const props = withDefaults(defineProps<{
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
  /** Gray rows in the shape of the integrations while data loads; wins over empty */
  loading?: boolean
  /** No integrations at all: the list gives way to an empty state */
  empty?: boolean
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})
const emit = defineEmits<{
  navigate: [label: string]
  connect: [id: string]
  disconnect: [id: string]
  /** The request form was sent with this tool name */
  request: [name: string]
}>()

const connected = ref(new Set(INTEGRATIONS.filter(i => i.connected).map(i => i.id)))
const pending = ref(new Set<string>())
const timers = new Set<ReturnType<typeof setTimeout>>()

const toast = ref<{ id: number, text: string }>()
let toastTimer: ReturnType<typeof setTimeout> | undefined
function notify(text: string) {
  toast.value = { id: (toast.value?.id ?? 0) + 1, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = undefined), TOAST_MS)
}

function toggle(item: Integration) {
  if (pending.value.has(item.id)) return
  if (connected.value.has(item.id)) {
    connected.value.delete(item.id)
    emit('disconnect', item.id)
    notify(`${item.name} disconnected`)
    return
  }
  pending.value.add(item.id)
  const t = setTimeout(() => {
    timers.delete(t)
    pending.value.delete(item.id)
    connected.value.add(item.id)
    emit('connect', item.id)
    notify(`${item.name} connected`)
  }, CONNECT_MS)
  timers.add(t)
}

const tab = ref('all')
const query = ref('')
const opened = ref(new Set<string>())
const filtering = computed(() => tab.value !== 'all' || !!query.value.trim())
// A new key re-mounts the sections, so a tab or search change plays the rise again
const listKey = computed(() => `${tab.value}|${query.value}`)

const sections = computed(() => {
  if (props.empty) return []
  const q = query.value.trim().toLowerCase()
  const order: string[] = []
  for (const i of INTEGRATIONS) if (!order.includes(i.section)) order.push(i.section)
  return order.map((title) => {
    const all = INTEGRATIONS.filter(i => i.section === title)
      .filter(i => tab.value === 'all' || (tab.value === 'connected') === connected.value.has(i.id))
      .filter(i => !q || `${i.name} ${i.description}`.toLowerCase().includes(q))
    const folded = filtering.value || opened.value.has(title) ? [] : all.filter(i => i.more)
    return { title, rows: all.filter(i => !folded.includes(i)), folded }
  }).filter(s => s.rows.length || s.folded.length)
})

function moreLabel(items: Integration[]) {
  const names = items.slice(0, 2).map(i => i.name)
  return items.length > 2 ? `${names.join(', ')} and ${items.length - 2} more` : names.join(' and ')
}

// Request form
const requestOpen = ref(false)
const requestName = ref('')
const anchor = useTemplateRef<HTMLElement>('anchor')
async function openRequest() {
  requestOpen.value = true
  await nextTick()
  anchor.value?.querySelector<HTMLInputElement>('input')?.focus()
}
function sendRequest() {
  const name = requestName.value.trim()
  if (!name) return
  emit('request', name)
  requestName.value = ''
  requestOpen.value = false
}
function onPointer(e: PointerEvent) {
  if (requestOpen.value && !anchor.value?.contains(e.target as Node)) requestOpen.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && requestOpen.value) {
    requestOpen.value = false
    anchor.value?.querySelector<HTMLElement>('button')?.focus()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointer)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointer)
  document.removeEventListener('keydown', onKey)
  timers.forEach(clearTimeout)
  clearTimeout(toastTimer)
})
</script>

<template>
  <AppShell
    active="Integrations"
    :workspace="workspace"
    :user="user"
    :projects="['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']"
    @navigate="emit('navigate', $event)"
  >
    <div class="int">
    <div class="int-page">
      <h1 class="as-page-title">
        Integrations
      </h1>
      <p class="as-page-sub">
        Connect the tools your team already uses and work with them right in the chat.
      </p>

      <div class="int-bar">
        <SectionTabs v-model="tab" label="Integrations" :tabs="[{ id: 'all', label: 'All' }, { id: 'connected', label: 'Connected' }, { id: 'available', label: 'Available' }]" />
        <div class="int-bar__end flex items-center gap-1.5">
          <TextField v-model="query" size="sm" type="search" placeholder="Search integrations" class="w-[254px]">
            <template #prefix>
              <UIcon name="i-hugeicons-search-01" class="size-4" />
            </template>
          </TextField>
          <span ref="anchor" class="relative flex">
            <Button size="sm" icon="i-hugeicons-add-01" :aria-expanded="requestOpen" aria-haspopup="dialog" @click="requestOpen ? (requestOpen = false) : openRequest()">
              Request
            </Button>
            <Transition name="int-pop">
              <div v-if="requestOpen" class="int-request" role="dialog" aria-label="Request an integration">
                <form class="int-request__form" @submit.prevent="sendRequest">
                  <b class="font-medium text-(--as-ink)">Request an integration</b>
                  <span class="text-[12.5px] text-(--as-muted)">Which tool should we add next?</span>
                  <TextField v-model="requestName" placeholder="e.g. Pipedrive" aria-label="Tool name" class="int-request__field" />
                  <Button type="submit" size="sm" class="w-full" :disabled="!requestName.trim()">
                    Send request
                  </Button>
                </form>
              </div>
            </Transition>
          </span>
        </div>
      </div>

      <SkeletonLoading v-if="loading" label="Loading integrations">
        <section v-for="(n, s) in [3, 2]" :key="s" class="int-section" :data-first="s === 0 || undefined" aria-hidden="true">
          <div class="py-1"><Skeleton :width="[128, 96][s]" :height="12" :radius="5" /></div>
          <div class="int-grid">
            <div v-for="i in n * 2" :key="i" class="int-row">
              <Skeleton :width="30" :height="30" :radius="8" />
              <span class="grid flex-1 gap-3">
                <Skeleton :width="[88, 112, 72, 96, 120, 80][i - 1]" :height="10" :radius="4" />
                <Skeleton :width="[200, 168, 216, 152, 184, 192][i - 1]" :height="8" :radius="4" />
              </span>
              <Skeleton :width="28" :height="28" :radius="8" />
            </div>
          </div>
        </section>
      </SkeletonLoading>
      <EmptyState
        v-else-if="empty"
        icon="i-hugeicons-plug-01"
        title="No integrations yet"
        text="The tools you can connect show up here – ask for the one your team uses."
        class="mt-6"
      >
        <template #action>
          <Button variant="secondary" size="sm" icon="i-hugeicons-add-01" @click="openRequest">
            Request integration
          </Button>
        </template>
      </EmptyState>
      <EmptyState
        v-else-if="!sections.length"
        icon="i-hugeicons-search-01"
        title="No integrations found"
        :text="query.trim() ? `Nothing matches “${query.trim()}” – try another name, or ask us to add it.` : 'Nothing here yet – try another tab.'"
        class="int-rise mt-6"
      >
        <template v-if="query.trim()" #action>
          <Button variant="secondary" size="sm" @click="query = ''">
            Clear search
          </Button>
        </template>
      </EmptyState>
      <div v-else :key="listKey">
        <section v-for="(s, si) in sections" :key="s.title" class="int-section int-rise" :data-first="si === 0 || undefined" :style="{ animationDelay: `${si * 0.035}s` }">
          <h2 class="int-section__title">
            {{ s.title }}
          </h2>
          <div class="int-grid">
            <div v-for="item in s.rows" :key="item.id" class="int-row" :class="item.more && 'int-rise'">
              <IntegrationLogo :icon="item.icon" :bg="item.bg" :color="item.color" />
              <span class="int-row__text">
                <span class="int-row__name">
                  <span class="truncate" :title="item.name">{{ item.name }}</span>
                  <span v-if="item.official" class="grid shrink-0 text-(--as-faint)" title="Official">
                    <UIcon name="i-hugeicons-checkmark-badge-01" class="size-3.5" />
                  </span>
                </span>
                <span class="int-row__desc" :title="item.description">{{ item.description }}</span>
              </span>
              <button
                type="button"
                class="int-add"
                :data-state="pending.has(item.id) ? 'busy' : connected.has(item.id) ? 'on' : 'off'"
                :aria-label="`${connected.has(item.id) ? 'Disconnect' : 'Connect'} ${item.name}`"
                :aria-busy="pending.has(item.id) || undefined"
                :title="connected.has(item.id) ? 'Connected – click to disconnect' : 'Connect'"
                @click="toggle(item)"
              >
                <svg v-if="pending.has(item.id)" class="int-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                  <path d="M12 3a9 9 0 1 1-9 9" />
                </svg>
                <UIcon v-else :key="connected.has(item.id) ? 'on' : 'off'" :name="connected.has(item.id) ? 'i-hugeicons-tick-02' : 'i-hugeicons-add-01'" class="int-icon-pop size-[15px]" />
              </button>
            </div>
          </div>
          <button v-if="s.folded.length" type="button" class="int-more" :aria-label="`Show ${moreLabel(s.folded)}`" @click="opened.add(s.title)">
            <span class="int-more__logos" aria-hidden="true">
              <IntegrationLogo v-for="item in s.folded.slice(0, 3)" :key="item.id" :icon="item.icon" :bg="item.bg" :color="item.color" small />
            </span>
            {{ moreLabel(s.folded) }}
            <UIcon name="i-hugeicons-arrow-right-01" class="size-3.5 text-(--as-faint)" />
          </button>
        </section>
      </div>
    </div>
    </div>

    <template #overlay>
      <ShellToast v-if="toast" :key="toast.id">{{ toast.text }}</ShellToast>
    </template>
  </AppShell>
</template>

<style>
.int {
  container: int / inline-size;
}
.int-page {
  width: min(957px, 100% - 64px);
  margin: 0 auto;
  padding: 40px 0 64px;
  container: int-page / inline-size;
}
.as-root[data-narrow] .int-page {
  width: min(957px, 100% - 48px);
}
.int-bar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 14px -16px 0;
  padding: 26px 16px 12px;
  background: var(--as-main);
}
.int-request {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  transform-origin: top right;
  z-index: 30;
  width: 260px;
  padding: 14px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
}
.int-request__form {
  display: grid;
  gap: 6px;
}
.int-request__field {
  margin: 6px 0 4px;
}
.int-pop-enter-active {
  transition: opacity 0.22s var(--as-ease), transform 0.22s var(--as-ease);
}
.int-pop-enter-from {
  opacity: 0;
  transform: scale(0.96) translateY(-4px);
}
.int-icon-pop {
  animation: int-icon-pop 0.26s var(--as-ease);
}
@keyframes int-icon-pop {
  from { opacity: 0; transform: scale(0.6); }
}
@keyframes int-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
.int-rise {
  animation: int-rise 0.42s var(--as-ease) backwards;
}
.int-section {
  margin-top: 46px;
}
.int-section[data-first] {
  margin-top: 38px;
}
.int-section__title {
  color: var(--as-ink);
  font-size: 15px;
  font-weight: 500;
  line-height: 20px;
}
.int-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 32px;
  margin-top: 12px;
}
.int-row {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 58px;
  margin: 0 -8px;
  padding: 0 8px;
  border-radius: 12px;
}
.int-row:hover {
  background: #fafafa;
}
:where(.dark, [data-theme="dark"]) .int-row:hover {
  background: #18181b;
}
.int-row__text {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}
.int-row__name {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  color: var(--as-ink);
  font-size: 14px;
  font-weight: 500;
  line-height: 19px;
}
.int-row__desc {
  overflow: hidden;
  color: var(--as-muted);
  line-height: 18px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.int-add {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
  transition: box-shadow 0.14s ease, background-color 0.16s ease, color 0.16s ease;
}
.int-add[data-state="off"]:hover {
  box-shadow: 0 0 0 1px var(--as-line-strong), 0 1px 2px rgba(0, 0, 0, 0.05);
  color: var(--as-ink);
}
.int-add[data-state="on"] {
  background: var(--as-ink);
  box-shadow: none;
  color: var(--as-main);
}
.int-add[data-state="on"]:hover {
  background: #3a3a3a;
}
:where(.dark, [data-theme="dark"]) .int-add[data-state="on"] {
  color: #111113;
}
:where(.dark, [data-theme="dark"]) .int-add[data-state="on"]:hover {
  background: #d4d4d8;
}
@keyframes int-spin {
  to {
    transform: rotate(360deg);
  }
}
.int-spin {
  width: 14px;
  height: 14px;
  animation: int-spin 0.8s linear infinite;
}
.int-more {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  margin-top: 8px;
  padding: 4px 8px 4px 4px;
  border-radius: 10px;
  color: var(--as-text);
  transition: background-color 0.14s ease;
}
.int-more:hover {
  background: var(--as-chip);
}
.int-more__logos {
  display: flex;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
@container int-page (max-width: 709px) {
  .int-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* Phone widths: search gets its own row under the tabs */
.as-root[data-tight] .int-page {
  width: calc(100% - 32px);
  padding: 52px 0 48px;
}
.as-root[data-tight] .int-bar {
  flex-wrap: wrap;
  row-gap: 10px;
}
.as-root[data-tight] .int-bar__end {
  display: contents;
}
.as-root[data-tight] .int-bar__end > :first-child {
  order: 1;
  width: 100%;
}
.as-root[data-tight] .int-section[data-first] {
  margin-top: 28px;
}
@media (prefers-reduced-motion: reduce) {
  .int-rise, .int-icon-pop { animation: none; }
  .int-pop-enter-active, .int-add, .int-more { transition: none; }
}
</style>
