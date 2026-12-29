<script lang="ts">
export interface DirectoryApp {
  id: string
  name: string
  vendor: string
  description: string
  /** Category ids the app is listed under */
  categories: string[]
  /** Iconify name of the logo */
  logo: string
  /** Tile color behind the logo; leave empty for a plain card tile with a colored logo */
  tile?: string
  /** Color of a one-color logo on a plain tile */
  ink?: string
  essential?: boolean
  connected?: boolean
  verified?: boolean
}

export interface AppCategory {
  id: string
  label: string
  icon: string
}

export const sampleCategories: AppCategory[] = [
  { id: 'analytics', label: 'Analytics', icon: 'i-hugeicons-chart-line-data-01' },
  { id: 'automation', label: 'Automation', icon: 'i-hugeicons-workflow-square-10' },
  { id: 'billing', label: 'Billing', icon: 'i-hugeicons-credit-card' },
  { id: 'communication', label: 'Communication', icon: 'i-hugeicons-bubble-chat' },
  { id: 'crm', label: 'CRM', icon: 'i-hugeicons-user-group' },
  { id: 'design', label: 'Design', icon: 'i-hugeicons-paint-board' },
  { id: 'development', label: 'Development', icon: 'i-hugeicons-source-code' },
  { id: 'docs', label: 'Docs', icon: 'i-hugeicons-file-02' },
  { id: 'product', label: 'Product', icon: 'i-hugeicons-package' },
  { id: 'scheduling', label: 'Scheduling', icon: 'i-hugeicons-calendar-03' },
  { id: 'storage', label: 'Storage', icon: 'i-hugeicons-folder-01' },
]

const app = (id: string, name: string, vendor: string, description: string, categories: string[], logo: string, tile?: string, essential = false): DirectoryApp =>
  ({ id, name, vendor, description, categories, logo, tile, essential, verified: true })

export const sampleApps: DirectoryApp[] = [
  { ...app('slack', 'Slack', 'Slack', 'Get alerts in your channels and act on them without leaving the conversation.', ['communication'], 'i-logos-slack-icon', undefined, true), connected: true },
  app('notion', 'Notion', 'Notion', 'Turn records into pages and keep project docs in sync both ways.', ['docs'], 'i-logos-notion-icon', undefined, true),
  app('linear', 'Linear', 'Linear', 'Create issues from customer feedback and track them to release.', ['product'], 'i-simple-icons-linear', '#5e6ad2', true),
  app('figma', 'Figma', 'Figma', 'Preview designs inline and link frames to the work they belong to.', ['design'], 'i-logos-figma', undefined, true),
  app('github', 'GitHub', 'GitHub', 'Link pull requests and see deploy status next to every task.', ['development'], 'i-simple-icons-github', '#171717', true),
  app('stripe', 'Stripe', 'Stripe', 'Sync customers, invoices and subscriptions in real time.', ['billing'], 'i-simple-icons-stripe', '#635bff', true),
  app('zapier', 'Zapier', 'Zapier', 'Connect 6,000 apps with no-code workflows and triggers.', ['automation'], 'i-simple-icons-zapier', '#ff4f00', true),
  { ...app('hubspot', 'HubSpot', 'HubSpot', 'Keep contacts, companies and deals matched across both tools.', ['crm'], 'i-simple-icons-hubspot', undefined, true), ink: '#ff5c35' },
  app('zoom', 'Zoom', 'Zoom', 'Start meetings from any record and save the recording link.', ['communication', 'scheduling'], 'i-simple-icons-zoom', '#0b5cff'),
  app('discord', 'Discord', 'Discord', 'Post updates to community channels when something ships.', ['communication'], 'i-simple-icons-discord', '#5865f2'),
  app('calendly', 'Calendly', 'Calendly', 'Log booked meetings and the answers people gave when booking.', ['scheduling'], 'i-simple-icons-calendly', '#006bff'),
  app('gcal', 'Google Calendar', 'Google', 'See upcoming meetings with every contact in one timeline.', ['scheduling'], 'i-logos-google-calendar'),
  app('make', 'Make', 'Make', 'Build visual multi-step automations with branches and filters.', ['automation'], 'i-simple-icons-make', '#6d00cc'),
  app('mixpanel', 'Mixpanel', 'Mixpanel', 'Send product events and build reports from real usage.', ['analytics'], 'i-simple-icons-mixpanel', '#7856ff'),
  app('ga', 'Google Analytics', 'Google', 'Attribute signups to the campaigns and pages that brought them.', ['analytics'], 'i-logos-google-analytics'),
  app('paddle', 'Paddle', 'Paddle', 'Handle checkout, tax and subscriptions as merchant of record.', ['billing'], 'i-simple-icons-paddle', '#fddd35'),
  app('dropbox', 'Dropbox', 'Dropbox', 'Attach files from Dropbox and keep shared folders linked.', ['storage'], 'i-logos-dropbox'),
  app('gdrive', 'Google Drive', 'Google', 'Pick files from Drive and preview them without downloading.', ['docs', 'storage'], 'i-logos-google-drive'),
  app('typeform', 'Typeform', 'Typeform', 'Create records from form answers the moment they come in.', ['product'], 'i-simple-icons-typeform', '#262627'),
  app('jira', 'Jira', 'Atlassian', 'Sync issues, statuses and assignees with your Jira projects.', ['development', 'product'], 'i-logos-jira'),
  app('intercom', 'Intercom', 'Intercom', 'See conversations next to the customer and reply from one place.', ['communication', 'crm'], 'i-simple-icons-intercom', '#1f8ded'),
  app('airtable', 'Airtable', 'Airtable', 'Mirror bases as tables and keep fields in sync automatically.', ['storage'], 'i-logos-airtable'),
]

/** Light tiles get a dark logo, everything else white */
export function logoColor(tile?: string) {
  if (!tile) return undefined
  const hex = tile.replace('#', '')
  const [r, g, b] = [0, 2, 4].map(i => Number.parseInt(hex.slice(i, i + 2), 16))
  return (0.299 * r! + 0.587 * g! + 0.114 * b!) > 186 ? '#000' : '#fff'
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId } from 'vue'

const props = withDefaults(defineProps<{
  apps?: DirectoryApp[]
  categories?: AppCategory[]
  title?: string
  subtitle?: string
  /** Target of the Learn more link after the subtitle; leave empty to hide it */
  href?: string
}>(), {
  apps: () => sampleApps,
  categories: () => sampleCategories,
  title: 'Integrations',
  subtitle: 'Connect the tools your team already works in.',
  href: '#',
})

const emit = defineEmits<{
  /** After an app was connected or disconnected */
  toggle: [app: DirectoryApp, connected: boolean]
}>()

const uid = useId()
const query = ref('')
const category = ref('essentials')
type Show = 'all' | 'on' | 'off'
const show = ref<Show>('all')

const connected = reactive<Record<string, boolean>>(Object.fromEntries(props.apps.map(a => [a.id, !!a.connected])))
const busy = reactive<Record<string, boolean>>({})
const connectedCount = computed(() => props.apps.filter(a => connected[a.id]).length)

const nav = computed(() => [
  { id: 'essentials', label: 'Essentials', icon: 'i-hugeicons-star', count: props.apps.filter(a => a.essential).length },
  { id: 'all', label: 'All apps', icon: 'i-hugeicons-grid-view', count: props.apps.length },
  ...props.categories.map(c => ({ ...c, count: props.apps.filter(a => a.categories.includes(c.id)).length })),
])
const currentNav = computed(() => nav.value.find(n => n.id === category.value) ?? nav.value[0]!)

const results = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.apps.filter((a) => {
    if (q) {
      if (![a.name, a.vendor, a.description].some(t => t.toLowerCase().includes(q))) return false
    }
    else if (category.value === 'essentials' ? !a.essential : category.value !== 'all' && !a.categories.includes(category.value)) {
      return false
    }
    if (show.value === 'on' && !connected[a.id]) return false
    if (show.value === 'off' && connected[a.id]) return false
    return true
  })
})
const heading = computed(() => query.value.trim() ? 'Results' : currentNav.value.label)
const others = computed(() => props.apps.filter(a => !a.essential))
const showDiscover = computed(() => category.value === 'essentials' && !query.value.trim() && show.value === 'all' && others.value.length > 0)

const timers = new Set<ReturnType<typeof setTimeout>>()
function toggle(a: DirectoryApp) {
  if (busy[a.id]) return
  const next = !connected[a.id]
  busy[a.id] = true
  const t = setTimeout(() => {
    timers.delete(t)
    busy[a.id] = false
    connected[a.id] = next
    emit('toggle', a, next)
  }, next ? 1100 : 500)
  timers.add(t)
}

function pick(id: string) {
  category.value = id
  query.value = ''
}

/* Filter menu */
const shows: { id: Show, label: string, icon: string }[] = [
  { id: 'all', label: 'All apps', icon: 'i-hugeicons-grid-view' },
  { id: 'on', label: 'Connected', icon: 'i-hugeicons-link-04' },
  { id: 'off', label: 'Not connected', icon: 'i-hugeicons-unlink-04' },
]
const menuOpen = ref(false)
const filterBtn = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const filterRoot = ref<HTMLElement>()

function focusItem(i: number) {
  const items = menu.value?.querySelectorAll<HTMLElement>('[role="menuitemradio"]')
  if (!items?.length) return
  items[(i + items.length) % items.length]!.focus()
}
async function openMenu(at = shows.findIndex(s => s.id === show.value)) {
  menuOpen.value = true
  await nextTick()
  focusItem(at)
}
function closeMenu(refocus = true) {
  menuOpen.value = false
  if (refocus) filterBtn.value?.focus()
}
function onMenuKey(e: KeyboardEvent) {
  const items = [...(menu.value?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') focusItem(i + 1)
  else if (e.key === 'ArrowUp') focusItem(i - 1)
  else if (e.key === 'Home') focusItem(0)
  else if (e.key === 'End') focusItem(items.length - 1)
  else if (e.key === 'Escape') closeMenu()
  else if (e.key === 'Tab') closeMenu(false)
  else return
  if (e.key !== 'Tab') e.preventDefault()
}
function choose(s: Show) {
  show.value = s
  closeMenu()
}
function onBtnKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    openMenu(e.key === 'ArrowDown' ? 0 : shows.length - 1)
  }
}
function onOutside(e: PointerEvent) {
  if (menuOpen.value && !filterRoot.value?.contains(e.target as Node)) closeMenu(false)
}
// The results area glides to the height of the new list
const morph = ref<HTMLElement>()
const morphH = ref<number>()
let ro: ResizeObserver | undefined
onMounted(() => {
  document.addEventListener('pointerdown', onOutside)
  ro = new ResizeObserver(([e]) => { morphH.value = (e?.target as HTMLElement).offsetHeight })
  if (morph.value) ro.observe(morph.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onOutside)
  timers.forEach(clearTimeout)
})
</script>

<template>
  <section class="adc" :aria-labelledby="`${uid}-title`">
    <header class="adc__intro">
      <div>
        <h2 :id="`${uid}-title`" class="adc__title">{{ title }}</h2>
        <p v-if="subtitle || href" class="adc__subtitle">
          {{ subtitle }}
          <a v-if="href" :href="href" class="adc__link">Learn more<UIcon name="i-hugeicons-arrow-up-right-01" class="adc__i12" /></a>
        </p>
      </div>
      <span class="adc__meta">{{ connectedCount }} connected</span>
    </header>

    <div class="adc__tools">
      <label class="adc__search">
        <UIcon name="i-hugeicons-search-01" class="adc__i16" />
        <span class="sr-only">Search apps</span>
        <input v-model="query" type="search" placeholder="Search apps" autocomplete="off">
      </label>
      <div ref="filterRoot" class="adc__filter">
        <button
          ref="filterBtn"
          type="button"
          class="adc__btn adc__btn--tool"
          aria-haspopup="menu"
          :aria-expanded="menuOpen"
          :aria-controls="`${uid}-menu`"
          :data-active="show !== 'all' || undefined"
          @click="menuOpen ? closeMenu() : openMenu()"
          @keydown="onBtnKey"
        >
          <UIcon name="i-hugeicons-filter-horizontal" class="adc__i16 adc__dim" />
          Filter
        </button>
        <div
          v-if="menuOpen"
          :id="`${uid}-menu`"
          ref="menu"
          class="adc__menu"
          role="menu"
          aria-label="Show"
          @keydown="onMenuKey"
        >
          <button
            v-for="s in shows"
            :key="s.id"
            type="button"
            role="menuitemradio"
            :aria-checked="show === s.id"
            tabindex="-1"
            class="adc__menu-item"
            @click="choose(s.id)"
          >
            <UIcon :name="s.icon" class="adc__i16 adc__dim" />
            <span class="adc__grow">{{ s.label }}</span>
            <UIcon v-if="show === s.id" name="i-hugeicons-tick-02" class="adc__i16" />
          </button>
        </div>
      </div>
    </div>

    <div class="adc__layout">
      <nav class="adc__nav" aria-label="Categories">
        <button
          v-for="c in nav"
          :key="c.id"
          type="button"
          class="adc__nav-item"
          :aria-current="category === c.id && !query.trim() ? 'true' : undefined"
          @click="pick(c.id)"
        >
          <UIcon :name="c.icon" class="adc__i16 adc__nav-icon" />
          <span class="adc__grow adc__trunc">{{ c.label }}</span>
          <span class="adc__count">{{ c.count }}</span>
        </button>
      </nav>

      <div class="adc__main">
        <h3 class="adc__heading" aria-live="polite">
          <span>{{ heading }}</span>
          <span class="adc__count adc__count--soft">{{ results.length }}</span>
        </h3>

        <div class="adc__morph" :style="morphH != null ? { height: `${morphH}px` } : undefined">
        <div ref="morph">
        <ul v-if="results.length || showDiscover" class="adc__grid" :key="`${category}|${show}|${query.trim()}`">
          <li v-for="(a, i) in results" :key="a.id" class="adc__app" :style="{ '--n': i }">
            <div class="adc__app-head">
              <span class="adc__tile" :data-filled="a.tile ? '' : undefined" :style="a.tile ? { background: a.tile, color: logoColor(a.tile) } : { color: a.ink }">
                <UIcon :name="a.logo" class="adc__logo" />
              </span>
              <span class="adc__app-name">
                <span class="adc__name">
                  <span class="adc__trunc">{{ a.name }}</span>
                  <svg v-if="a.verified" class="adc__verified" viewBox="0 0 16 16" role="img" aria-label="Verified">
                    <path d="M8 .8l1.55 1.4 2.05-.44.64 2 2 .64-.44 2.05L15.2 8l-1.4 1.55.44 2.05-2 .64-.64 2-2.05-.44L8 15.2l-1.55-1.4-2.05.44-.64-2-2-.64.44-2.05L.8 8l1.4-1.55-.44-2.05 2-.64.64-2 2.05.44z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
                    <path d="m5.3 8.1 1.8 1.8 3.6-3.7" fill="none" stroke="var(--adc-on-accent)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </span>
                <span class="adc__vendor adc__trunc">By {{ a.vendor }}</span>
              </span>
            </div>
            <p class="adc__desc">{{ a.description }}</p>
            <button
              type="button"
              class="adc__connect"
              :data-on="connected[a.id] || undefined"
              :data-busy="busy[a.id] || undefined"
              :aria-busy="busy[a.id] || undefined"
              :aria-label="busy[a.id] ? (connected[a.id] ? `Disconnecting ${a.name}` : `Connecting ${a.name}`) : connected[a.id] ? `Disconnect ${a.name}` : `Connect ${a.name}`"
              @click="toggle(a)"
            >
              <span v-if="busy[a.id]" class="adc__connect-label">
                <UIcon name="i-hugeicons-loading-03" class="adc__i14 adc__spin" />{{ connected[a.id] ? 'Disconnecting' : 'Connecting' }}
              </span>
              <span v-else-if="connected[a.id]" class="adc__connect-label">
                <span class="adc__on"><UIcon name="i-hugeicons-link-04" class="adc__i14" />Connected</span>
                <span class="adc__off">Disconnect</span>
              </span>
              <span v-else class="adc__connect-label">Connect</span>
            </button>
          </li>

          <li v-if="showDiscover" class="adc__app adc__discover">
            <div class="adc__app-head">
              <span class="adc__app-name">
                <span class="adc__name">Discover more</span>
                <span class="adc__vendor">+{{ others.length }} apps</span>
              </span>
              <span class="adc__stack" aria-hidden="true">
                <span
                  v-for="o in others.slice(0, 3)"
                  :key="o.id"
                  class="adc__tile"
                  :data-filled="o.tile ? '' : undefined"
                  :style="o.tile ? { background: o.tile, color: logoColor(o.tile) } : { color: o.ink }"
                ><UIcon :name="o.logo" class="adc__logo" /></span>
              </span>
            </div>
            <button type="button" class="adc__btn adc__btn--small" @click="pick('all')">
              View all<UIcon name="i-hugeicons-arrow-right-01" class="adc__i14 adc__dim" />
            </button>
          </li>
        </ul>
        <p v-else class="adc__empty">No apps match{{ query.trim() ? ` “${query.trim()}”` : '' }}.</p>
        </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.adc {
  --adc-strong: #000;
  --adc-text: rgba(0, 0, 0, 0.88);
  --adc-soft: rgba(0, 0, 0, 0.61);
  --adc-muted: rgba(0, 0, 0, 0.45);
  --adc-faint: rgba(0, 0, 0, 0.27);
  --adc-fill: rgba(0, 0, 0, 0.04);
  --adc-nav-hover: rgba(0, 0, 0, 0.03);
  --adc-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 4px 10px -2px rgba(0, 0, 0, 0.08);
  --adc-card: #fff;
  --adc-tile: #fff;
  --adc-accent: #0070d6;
  --adc-on-accent: #fff;
  --adc-good: #1e8a4f;
  --adc-good-bg: rgba(95, 200, 138, 0.08);
  --adc-hair: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --adc-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 8px 24px -8px rgba(0, 0, 0, 0.16);
  container-type: inline-size;
  padding: 8px 0 16px;
  font-size: 13px;
  line-height: 20px;
  color: var(--adc-text);
}
.dark .adc, [data-theme="dark"] .adc {
  --adc-strong: #fff;
  --adc-text: rgba(255, 255, 255, 0.88);
  --adc-soft: rgba(255, 255, 255, 0.61);
  --adc-muted: rgba(255, 255, 255, 0.45);
  --adc-faint: rgba(255, 255, 255, 0.27);
  --adc-fill: rgba(255, 255, 255, 0.06);
  --adc-nav-hover: rgba(255, 255, 255, 0.04);
  --adc-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.5);
  --adc-card: #1c1c1e;
  --adc-tile: #2a2a2d;
  --adc-accent: #4fb0fe;
  --adc-on-accent: #0a0a0a;
  --adc-good: #5fc88a;
  --adc-good-bg: rgba(125, 207, 159, 0.12);
  --adc-hair: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --adc-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 8px 24px -8px rgba(0, 0, 0, 0.6);
}
.adc :where(h2, h3, p, ul) { margin: 0; padding: 0; }
.adc :where(ul) { list-style: none; }
.adc :where(button) { outline: none; }
.adc :where(button, a):focus-visible { box-shadow: 0 0 0 2px var(--adc-accent); }
.adc__i12 { width: 12px; height: 12px; flex: none; }
.adc__i14 { width: 14px; height: 14px; flex: none; }
.adc__i16 { width: 16px; height: 16px; flex: none; }
.adc__dim { color: var(--adc-muted); }
.adc__grow { flex: 1; min-width: 0; text-align: left; }
.adc__trunc { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.adc__intro { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; }
.adc__title { color: var(--adc-strong); font-size: 24px; line-height: 32px; font-weight: 500; letter-spacing: -0.01em; }
.adc__subtitle { margin-top: 4px; color: var(--adc-soft); }
.adc__link { display: inline-flex; align-items: center; gap: 2px; border-radius: 4px; font-weight: 500; color: var(--adc-accent); text-decoration: none; outline: none; }
.adc__link:hover { text-decoration: underline; text-underline-offset: 3px; }
.adc__meta { flex: none; padding-top: 6px; font-size: 12px; color: var(--adc-muted); }

.adc__tools { display: flex; gap: 8px; margin-top: 24px; }
.adc__search {
  display: flex; flex: 1; align-items: center; gap: 8px; height: 32px; padding: 0 10px; border-radius: 8px;
  background: var(--adc-fill); color: var(--adc-muted); cursor: text;
}
.adc__search:focus-within { box-shadow: 0 0 0 2px var(--adc-accent); }
.adc__search input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; outline: none; color: var(--adc-text); font: inherit; }
.adc__search input::placeholder { color: var(--adc-muted); }
.adc__search input::-webkit-search-cancel-button { display: none; }
.adc__filter { position: relative; }
.adc__btn {
  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 8px; cursor: pointer;
  font-weight: 500; color: var(--adc-text); background: var(--adc-card); box-shadow: var(--adc-hair); white-space: nowrap;
}
.adc__btn[data-active] .adc__dim { color: var(--adc-accent); }
.adc__btn--small { height: 28px; gap: 4px; padding: 0 8px 0 10px; border-radius: 6px; }
.adc__btn:focus-visible { box-shadow: var(--adc-hair), 0 0 0 2px var(--adc-accent); }
.adc__menu {
  position: absolute; z-index: 10; top: calc(100% + 6px); right: 0; width: 176px; padding: 4px; border-radius: 10px;
  background: var(--adc-card); box-shadow: var(--adc-pop); animation: adc-drop 0.18s cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.adc__menu-item {
  display: flex; align-items: center; gap: 8px; width: 100%; height: 28px; padding: 0 8px; border-radius: 6px; cursor: pointer; color: var(--adc-text);
}
.adc__menu-item[aria-checked="true"] { font-weight: 500; }
.adc__menu-item:hover, .adc__menu-item:focus-visible { background: var(--adc-fill); box-shadow: none; }

.adc__layout { display: flex; gap: 32px; margin-top: 24px; }
.adc__nav { display: flex; flex-direction: column; gap: 2px; flex: none; width: 184px; }
.adc__nav-item {
  display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 8px; border-radius: 6px; cursor: pointer; color: var(--adc-soft);
  transition: background-color 0.14s, color 0.14s;
}
.adc__nav-icon { color: var(--adc-muted); }
.adc__nav-item:hover { background: var(--adc-nav-hover); color: var(--adc-text); }
.adc__nav-item[aria-current] { background: var(--adc-fill); color: var(--adc-text); font-weight: 500; }
.adc__nav-item[aria-current] .adc__nav-icon { color: var(--adc-text); }
.adc__count { font-size: 12px; line-height: 16px; font-weight: 400; color: var(--adc-faint); font-variant-numeric: tabular-nums; }
.adc__count--soft { color: var(--adc-muted); }

.adc__main { flex: 1; min-width: 0; padding: 6px; margin: -6px; }
.adc__heading { display: flex; align-items: baseline; gap: 6px; margin-top: 4px; color: var(--adc-strong); font-size: 13px; line-height: 20px; font-weight: 500; }
.adc__grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.adc__app {
  display: flex; flex-direction: column; padding: 16px; border-radius: 12px; background: var(--adc-card); box-shadow: var(--adc-hair);
  animation: adc-in 0.42s cubic-bezier(0.22, 1, 0.36, 1) backwards; animation-delay: calc(min(var(--n, 0), 10) * 30ms);
}
.adc__app-head { display: flex; align-items: center; gap: 10px; }
.adc__tile {
  display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 8px;
  background: var(--adc-tile); box-shadow: var(--adc-hair);
}
.adc__tile[data-filled] { box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.06); }
.adc__logo { width: 18px; height: 18px; }
.adc__app-name { display: grid; flex: 1; min-width: 0; }
.adc__name { display: flex; align-items: center; gap: 4px; min-width: 0; font-weight: 500; color: var(--adc-strong); }
.adc__verified { width: 14px; height: 14px; flex: none; color: var(--adc-accent); }
.adc__vendor { font-size: 12px; line-height: 16px; color: var(--adc-muted); }
.adc__desc {
  margin-top: 12px; color: var(--adc-soft);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 40px;
}
.adc__connect {
  align-self: flex-start; display: inline-flex; align-items: center; height: 28px; margin-top: 16px; padding: 0 10px; border-radius: 6px;
  cursor: pointer; font-weight: 500; white-space: nowrap; overflow: hidden; color: var(--adc-text); background: var(--adc-card); box-shadow: var(--adc-hair);
  width: auto; interpolate-size: allow-keywords;
  transition: width 0.32s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.16s, color 0.16s, box-shadow 0.16s;
}
.adc__app, .adc__btn { transition: box-shadow 0.16s; }
.adc__app:hover, .adc__btn:hover, .adc__btn[aria-expanded="true"], .adc__connect:not([data-on]):hover { box-shadow: var(--adc-lift); }
.adc__morph { overflow: clip; overflow-clip-margin: 16px; transition: height 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
@supports not (overflow-clip-margin: 16px) {
  .adc__morph { overflow: visible; clip-path: inset(-16px); }
}
.adc__connect:focus-visible { box-shadow: var(--adc-hair), 0 0 0 2px var(--adc-accent); }
.adc__connect[data-busy] { cursor: progress; color: var(--adc-soft); }
.adc__connect[data-on] { color: var(--adc-good); background: var(--adc-good-bg); box-shadow: none; }
.adc__connect-label { display: inline-flex; align-items: center; gap: 6px; }
.adc__on { display: inline-flex; align-items: center; gap: 6px; }
.adc__off { display: none; }
.adc__connect[data-on]:not([data-busy]):is(:hover, :focus-visible) .adc__on { display: none; }
.adc__connect[data-on]:not([data-busy]):is(:hover, :focus-visible) .adc__off { display: inline; }
.adc__spin { animation: adc-spin 0.8s linear infinite; }

.adc__discover { gap: 16px; }
.adc__discover .adc__app-head { gap: 12px; }
.adc__stack { display: flex; margin-left: auto; }
.adc__stack .adc__tile { width: 24px; height: 24px; border-radius: 6px; box-shadow: 0 0 0 2px var(--adc-card); }
.adc__stack .adc__tile + .adc__tile { margin-left: -6px; }
.adc__stack .adc__logo { width: 14px; height: 14px; }
.adc__discover .adc__btn { align-self: flex-start; margin-top: auto; }
.adc__empty { margin-top: 12px; padding: 32px 16px; border-radius: 12px; text-align: center; color: var(--adc-muted); background: var(--adc-fill); }

@container (max-width: 819px) {
  .adc__layout { flex-direction: column; gap: 16px; }
  .adc__nav { flex-direction: row; width: auto; gap: 6px; overflow-x: auto; scrollbar-width: none; margin: -2px; padding: 2px; }
  .adc__nav-item { flex: none; box-shadow: var(--adc-hair); background: var(--adc-card); }
  .adc__nav-item[aria-current] { background: var(--adc-fill); box-shadow: none; }
  .adc__nav-item .adc__grow { flex: none; }
  .adc__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 559px) {
  .adc__grid { grid-template-columns: minmax(0, 1fr); }
  .adc__intro { flex-direction: column; gap: 0; }
  .adc__meta { padding-top: 4px; }
}
@media (pointer: coarse) {
  .adc__nav-item, .adc__menu-item, .adc__connect { min-height: 36px; }
}
@media (prefers-reduced-motion: reduce) {
  .adc__app, .adc__menu { animation: none; }
  .adc__connect, .adc__app, .adc__btn, .adc__nav-item, .adc__morph { transition: none; }
}
@keyframes adc-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes adc-drop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes adc-spin { to { transform: rotate(360deg); } }
</style>
