<script lang="ts">
import type { DataColumn, DataRow, TagTone } from '../../data-display/data-table/DataTable.vue'

export interface CrmCompany {
  /** Picks the logo (notion, linear, figma …); unknown ids show the first letter */
  id: string
  name: string
  category: string
  domain: string
  owner: string
  value: number
  stage: string
  /** Last contact, as shown */
  contact: string
}

export type CrmView = 'Company CRM' | 'Deals' | 'Contacts' | 'Renewals'

const COMPANIES: CrmCompany[] = [
  { id: 'notion', name: 'Notion', category: 'Productivity', domain: 'notion.so', owner: 'Mara Klein', value: 48000, stage: 'Negotiation', contact: 'Today' },
  { id: 'linear', name: 'Linear', category: 'Planning', domain: 'linear.app', owner: 'Jonas Weber', value: 12500, stage: 'Proposal', contact: 'Yesterday' },
  { id: 'figma', name: 'Figma', category: 'Design', domain: 'figma.com', owner: 'Mara Klein', value: 86000, stage: 'Won', contact: 'Mar 6' },
  { id: 'stripe', name: 'Stripe', category: 'Payments', domain: 'stripe.com', owner: 'Lea Braun', value: 124000, stage: 'Qualified', contact: 'Mar 5' },
  { id: 'shopify', name: 'Shopify', category: 'E-commerce', domain: 'shopify.com', owner: 'Jonas Weber', value: 9800, stage: 'New', contact: 'Mar 4' },
  { id: 'vercel', name: 'Vercel', category: 'Developer Tools', domain: 'vercel.com', owner: 'Lea Braun', value: 62000, stage: 'Proposal', contact: 'Mar 3' },
  { id: 'airtable', name: 'Airtable', category: 'Productivity', domain: 'airtable.com', owner: 'Mara Klein', value: 37500, stage: 'Qualified', contact: 'Mar 1' },
  { id: 'hubspot', name: 'HubSpot', category: 'CRM', domain: 'hubspot.com', owner: 'Tom Fischer', value: 21000, stage: 'New', contact: 'Feb 27' },
  { id: 'clickup', name: 'ClickUp', category: 'Planning', domain: 'clickup.com', owner: 'Tom Fischer', value: 6400, stage: 'Lost', contact: 'Feb 25' },
  { id: 'webflow', name: 'Webflow', category: 'Design', domain: 'webflow.com', owner: 'Lea Braun', value: 18900, stage: 'Negotiation', contact: 'Feb 24' },
]

const LOGOS: Record<string, { icon: string, color: string }> = {
  notion: { icon: 'i-simple-icons-notion', color: '#171717' },
  linear: { icon: 'i-simple-icons-linear', color: '#5e6ad2' },
  figma: { icon: 'i-simple-icons-figma', color: '#f24e1e' },
  stripe: { icon: 'i-simple-icons-stripe', color: '#635bff' },
  shopify: { icon: 'i-simple-icons-shopify', color: '#5fc88a' },
  vercel: { icon: 'i-simple-icons-vercel', color: '#171717' },
  airtable: { icon: 'i-simple-icons-airtable', color: '#18bfff' },
  hubspot: { icon: 'i-simple-icons-hubspot', color: '#ff7a59' },
  clickup: { icon: 'i-simple-icons-clickup', color: '#a651f0' },
  webflow: { icon: 'i-simple-icons-webflow', color: '#0190fe' },
}

const VIEWS: { id: CrmView, logo: string, bg: string, empty: { icon: string, title: string, text: string, action: string } }[] = [
  { id: 'Company CRM', logo: 'i-simple-icons-hubspot', bg: '#ff7a59', empty: { icon: 'i-hugeicons-building-03', title: 'No companies yet', text: 'Companies you add or import show up here with owner, stage and value.', action: 'Add company' } },
  { id: 'Deals', logo: 'i-simple-icons-stripe', bg: '#635bff', empty: { icon: 'i-hugeicons-dollar-02', title: 'No deals yet', text: 'Deals show up here with their stage and value once you add your first company.', action: 'Add company' } },
  { id: 'Contacts', logo: 'i-simple-icons-airtable', bg: '#18bfff', empty: { icon: 'i-hugeicons-user-multiple', title: 'No contacts yet', text: 'The people you talk to at each company show up here.', action: 'Add contact' } },
  { id: 'Renewals', logo: 'i-simple-icons-notion', bg: '#171717', empty: { icon: 'i-hugeicons-refresh', title: 'No renewals coming up', text: 'Contracts up for renewal show up here with their date and health.', action: 'Add company' } },
]

const USD: Intl.NumberFormatOptions = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }

const COLUMNS: Record<CrmView, DataColumn[]> = {
  'Company CRM': [
    { key: 'name', label: 'Company', icon: 'i-hugeicons-text-align-left', type: 'title', width: '16%' },
    { key: 'category', label: 'Category', icon: 'i-hugeicons-sale-tag-02', type: 'tag', width: '14%' },
    { key: 'domain', label: 'Domain', icon: 'i-hugeicons-link-01', type: 'link', width: '14%' },
    { key: 'owner', label: 'Owner', icon: 'i-hugeicons-user', width: '12%' },
    { key: 'value', label: 'Value', icon: 'i-hugeicons-dollar-02', type: 'number', align: 'start', width: '12%' },
    { key: 'stage', label: 'Stage', icon: 'i-hugeicons-kanban', type: 'tag', width: '12%' },
    { key: 'contact', label: 'Last contact', icon: 'i-hugeicons-calendar-03' },
  ],
  'Deals': [
    { key: 'deal', label: 'Deal', icon: 'i-hugeicons-text-align-left', type: 'title', width: '22%' },
    { key: 'stage', label: 'Stage', icon: 'i-hugeicons-kanban', type: 'tag', width: '13%' },
    { key: 'amount', label: 'Amount', icon: 'i-hugeicons-dollar-02', type: 'number', align: 'start', width: '13%', format: USD },
    { key: 'probability', label: 'Probability', icon: 'i-hugeicons-target-02', type: 'number', align: 'start', width: '12%', format: v => `${v}%` },
    { key: 'close', label: 'Close date', icon: 'i-hugeicons-calendar-03', width: '13%' },
    { key: 'owner', label: 'Owner', icon: 'i-hugeicons-user' },
  ],
  'Contacts': [
    { key: 'name', label: 'Name', icon: 'i-hugeicons-user', type: 'title', width: '18%' },
    { key: 'company', label: 'Company', icon: 'i-hugeicons-building-03', width: '14%' },
    { key: 'role', label: 'Role', icon: 'i-hugeicons-sale-tag-02', type: 'tag', width: '16%' },
    { key: 'email', label: 'Email', icon: 'i-hugeicons-link-01', width: '22%' },
    { key: 'owner', label: 'Owner', icon: 'i-hugeicons-user-multiple', width: '13%' },
    { key: 'contact', label: 'Last contact', icon: 'i-hugeicons-calendar-03' },
  ],
  'Renewals': [
    { key: 'name', label: 'Account', icon: 'i-hugeicons-text-align-left', type: 'title', width: '18%' },
    { key: 'plan', label: 'Plan', icon: 'i-hugeicons-sale-tag-02', type: 'tag', width: '13%' },
    { key: 'seats', label: 'Seats', icon: 'i-hugeicons-user-multiple', type: 'number', align: 'start', width: '10%' },
    { key: 'arr', label: 'ARR', icon: 'i-hugeicons-dollar-02', type: 'number', align: 'start', width: '14%', format: USD },
    { key: 'renews', label: 'Renews', icon: 'i-hugeicons-calendar-03', width: '14%' },
    { key: 'health', label: 'Health', icon: 'i-hugeicons-analytics-01', type: 'tag', width: '13%' },
    { key: 'owner', label: 'Owner', icon: 'i-hugeicons-user' },
  ],
}

const TONES: Record<string, TagTone> = {
  'Productivity': 'gray', 'Planning': 'blue', 'Design': 'pink', 'Payments': 'violet', 'E-commerce': 'amber', 'Developer Tools': 'gray', 'CRM': 'blue',
  'New': 'gray', 'Qualified': 'blue', 'Proposal': 'violet', 'Negotiation': 'amber', 'Won': 'green', 'Lost': 'pink',
  'Founder': 'violet', 'Head of Ops': 'gray', 'VP Sales': 'blue', 'Procurement': 'amber', 'Head of Design': 'pink',
  'Team': 'gray', 'Business': 'blue', 'Enterprise': 'violet',
  'Healthy': 'green', 'Watch': 'amber', 'At risk': 'pink',
}

const PROBABILITY: Record<string, number> = { New: 10, Qualified: 30, Proposal: 50, Negotiation: 70, Won: 100, Lost: 0 }
const CLOSE = ['Apr 12', 'Apr 30', 'Mar 2', 'May 15', 'Jun 1', 'Apr 18', 'May 3', 'Jun 20', 'Feb 28', 'Apr 25']
const PEOPLE = ['Nina Hartmann', 'Omar Haddad', 'Sofia Lind', 'Daniel Okafor', 'Clara Wenzel', 'Ravi Mehta', 'Elena Rossi', 'Jakob Berg', 'Mei Tanaka', 'Lucas Moreau']
const ROLES = ['Founder', 'Head of Ops', 'VP Sales', 'Procurement', 'Head of Design']
const RENEWS = ['May 1', 'Jun 14', 'Jul 3', 'Aug 22', 'Sep 9', 'Oct 1', 'Nov 18', 'Dec 5', 'Jan 12', 'Feb 2']
const HEALTH = ['Healthy', 'Healthy', 'At risk', 'Healthy', 'Watch', 'Healthy', 'Healthy', 'At risk', 'Healthy', 'Watch']

const at = <T,>(list: T[], i: number) => list[i % list.length]!
const tier = (value: number) => (value >= 50000 ? 'Enterprise' : value >= 15000 ? 'Business' : 'Team')

/** The four tables, all built from the same companies */
function rowsFor(view: CrmView, companies: CrmCompany[]): DataRow[] {
  return companies.map((c, i) => {
    const base = { id: `${c.id}-${i}`, company: c.id }
    if (view === 'Deals') {
      return { ...base, deal: `${c.name} – ${c.value >= 50000 ? 'Enterprise' : 'Team'} plan`, stage: c.stage, amount: c.value, probability: PROBABILITY[c.stage] ?? 0, close: at(CLOSE, i), owner: c.owner }
    }
    if (view === 'Contacts') {
      const name = at(PEOPLE, i)
      return { ...base, name, company: c.name, role: at(ROLES, i), email: `${name.split(' ')[0]!.toLowerCase()}@${c.domain}`, owner: c.owner, contact: c.contact, initials: name.split(' ').map(p => p[0]).join('') }
    }
    if (view === 'Renewals') {
      return { ...base, name: c.name, plan: tier(c.value), seats: Math.round(c.value / 900), arr: c.value, renews: at(RENEWS, i), health: at(HEALTH, i), owner: c.owner }
    }
    return { ...base, name: c.name, category: c.category, domain: c.domain, owner: c.owner, value: c.value, stage: c.stage, contact: c.contact }
  })
}

// Skeleton bar widths per row, so the gray rows don't all line up
const SKELETON = [62, 48, 54, 40, 66, 50, 58, 44, 64, 52]
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import Button from '../../buttons/button/Button.vue'
import DataTable from '../../data-display/data-table/DataTable.vue'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'

const props = withDefaults(defineProps<{
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
  /** Gray rows under the real column heads while data loads */
  loading?: boolean
  /** No companies yet: the open view shows its own empty state */
  empty?: boolean
  /** Companies behind all four tables */
  companies?: CrmCompany[]
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  companies: () => COMPANIES,
})
const emit = defineEmits<{
  navigate: [label: string]
  /** The empty state's button, with the open view */
  add: [view: CrmView]
  favorite: [on: boolean]
  newView: []
  allViews: []
}>()

const tab = ref<CrmView>('Company CRM')
const current = computed(() => VIEWS.find(v => v.id === tab.value)!)
const rows = computed(() => rowsFor(tab.value, props.companies))

const ROLES_MENU = [
  { label: 'Head of Sales', icon: 'i-hugeicons-chart-line-data-01' },
  { label: 'Account executive', icon: 'i-hugeicons-briefcase-01' },
  { label: 'Partner manager', icon: 'i-hugeicons-user-multiple' },
]
const role = ref('Head of Sales')
const roleItems = computed<DropdownMenuItem[]>(() =>
  ROLES_MENU.map(r => ({ ...r, checked: role.value === r.label, onSelect: () => (role.value = r.label) })),
)
const starred = ref(false)
const toast = ref<{ n: number, text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined
function toggleStar() {
  starred.value = !starred.value
  emit('favorite', starred.value)
  toast.value = { n: (toast.value?.n ?? 0) + 1, text: starred.value ? 'Added to favorites' : 'Removed from favorites' }
  clearTimeout(toastTimer)
  // Matches the length of the crm-toast animation
  toastTimer = setTimeout(() => (toast.value = null), 2200)
}
onBeforeUnmount(() => clearTimeout(toastTimer))

const tabEls = ref<HTMLElement[]>([])
// The selected tab's fill slides; until it is measured the tab paints its own
const fill = ref<{ x: number, w: number } | null>(null)
watch([tabEls, tab], () => {
  const el = tabEls.value[VIEWS.findIndex(v => v.id === tab.value)]
  fill.value = el ? { x: el.offsetLeft, w: el.offsetWidth } : null
}, { flush: 'post', deep: true })
function onTabKey(e: KeyboardEvent, i: number) {
  const n = VIEWS.length
  const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (to < 0) return
  e.preventDefault()
  tab.value = VIEWS[to]!.id
  tabEls.value[to]?.focus()
}

const logoOf = (row: DataRow) => LOGOS[String(row.id).replace(/-\d+$/, '')]
</script>

<template>
  <AppShell
    active="Companies"
    :workspace="workspace"
    :user="user"
    :nav="[
      { label: 'Home', icon: 'i-hugeicons-home-01' },
      { label: 'Companies', icon: 'i-hugeicons-building-03', count: 284 },
      { label: 'Contacts', icon: 'i-hugeicons-user-multiple' },
      { label: 'Deals', icon: 'i-hugeicons-dollar-02' },
      { label: 'Reports', icon: 'i-hugeicons-analytics-01' },
    ]"
    :groups="[{ label: 'Pipelines', items: [
      { label: 'New business', icon: 'i-hugeicons-target-02' },
      { label: 'Renewals', icon: 'i-hugeicons-refresh' },
      { label: 'Partnerships', icon: 'i-hugeicons-user-multiple' },
    ] }]"
    @navigate="emit('navigate', $event)"
  >
    <div class="crm">
      <header class="crm-top">
        <span class="crm-path">
          <UIcon name="i-hugeicons-folder-01" class="size-[15px]" />
          <span>Sales</span>
          <i aria-hidden="true">/</i>
          <DropdownMenu :items="roleItems" title="Views" :width="192" aria-label="Views">
            <template #trigger="{ triggerProps }">
              <button type="button" class="crm-view" v-bind="triggerProps">
                {{ role }}
                <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px]" />
              </button>
            </template>
          </DropdownMenu>
        </span>
        <button type="button" class="as-icon-btn crm-star" :aria-label="starred ? 'Remove from favorites' : 'Add to favorites'" :aria-pressed="starred" @click="toggleStar">
          <UIcon name="i-hugeicons-star" class="size-[15px]" />
        </button>
      </header>

      <nav class="crm-tabs" aria-label="Open views">
        <button type="button" class="as-icon-btn crm-tool" aria-label="New view" @click="emit('newView')">
          <UIcon name="i-hugeicons-file-add" class="size-4" />
        </button>
        <button type="button" class="as-icon-btn crm-tool" aria-label="All views" @click="emit('allViews')">
          <UIcon name="i-hugeicons-grid-view" class="size-4" />
        </button>
        <span class="crm-sep" aria-hidden="true" />
        <span class="crm-tablist" role="tablist" aria-label="Views" :data-fill="fill ? '' : undefined">
          <span v-if="fill" class="crm-fill" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" aria-hidden="true" />
          <button
            v-for="(v, i) in VIEWS"
            :id="`crm-tab-${i}`"
            :key="v.id"
            ref="tabEls"
            type="button"
            role="tab"
            class="crm-tab"
            :aria-selected="tab === v.id"
            aria-controls="crm-panel"
            :tabindex="tab === v.id ? 0 : -1"
            @click="tab = v.id"
            @keydown="onTabKey($event, i)"
          >
            <span class="crm-tab__logo" :style="{ background: v.bg }"><UIcon :name="v.logo" class="size-[11px]" /></span>
            {{ v.id }}
          </button>
        </span>
      </nav>

      <div id="crm-panel" class="crm-panel" role="tabpanel" :aria-labelledby="`crm-tab-${VIEWS.indexOf(current)}`">
        <EmptyState
          v-if="empty && !loading"
          tall
          bare
          :icon="current.empty.icon"
          :title="current.empty.title"
          :text="current.empty.text"
          class="crm-empty"
        >
          <template #action>
            <Button variant="secondary" size="sm" icon="i-hugeicons-add-01" @click="emit('add', tab)">
              {{ current.empty.action }}
            </Button>
          </template>
        </EmptyState>

        <table v-else-if="loading" class="crm-skel" :aria-label="`${tab}, loading`" aria-busy="true">
          <colgroup>
            <col style="width: 40px">
            <col v-for="col in COLUMNS[tab]" :key="col.key" :style="{ width: typeof col.width === 'number' ? `${col.width}px` : col.width }">
          </colgroup>
          <thead>
            <tr>
              <th />
              <th v-for="col in COLUMNS[tab]" :key="col.key">
                <span class="crm-skel__head">
                  <UIcon v-if="col.icon" :name="col.icon" class="size-3 opacity-80" />
                  {{ col.label }}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(w, r) in SKELETON" :key="r">
              <td />
              <td v-for="(col, c) in COLUMNS[tab]" :key="col.key">
                <span v-if="col.type === 'title'" class="flex items-center gap-2">
                  <Skeleton :width="16" :height="16" :radius="4" />
                  <Skeleton :width="Math.round(48 + (w % 40))" :height="8" :radius="4" />
                </span>
                <Skeleton
                  v-else
                  :width="col.type === 'tag' ? Math.round(36 + ((w + c * 7) % 32)) : Math.round(36 + ((w * (c + 2)) % 58))"
                  :height="col.type === 'tag' ? 20 : 8"
                  :radius="col.type === 'tag' ? 5 : 4"
                />
              </td>
            </tr>
          </tbody>
        </table>

        <KeepAlive v-else>
          <DataTable
            :key="tab"
            class="crm-table crm-rise"
            :title="tab"
            :columns="COLUMNS[tab]"
            :rows="rows"
            :tag-tones="TONES"
            :header="false"
            :column-icon-size="15"
          >
            <template #logo="{ row }">
              <span v-if="tab === 'Contacts'" class="crm-avatar">{{ row.initials }}</span>
              <span v-else-if="logoOf(row)" class="crm-logo">
                <UIcon :name="logoOf(row)!.icon" class="size-4" :style="{ color: logoOf(row)!.color }" />
              </span>
              <span v-else class="crm-logo crm-logo--letter">{{ String(row.name ?? row.deal ?? '?').charAt(0) }}</span>
            </template>
          </DataTable>
        </KeepAlive>
      </div>
      <div v-if="toast" :key="toast.n" class="crm-toast" role="status">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 14 8.5 17.5 19 6.5" /></svg>
        {{ toast.text }}
      </div>
    </div>
  </AppShell>
</template>

<style>
:where(.dark, [data-theme="dark"]) .crm .crm-avatar {
  color: #4fb0fe;
}
.crm {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 100%;
  padding-bottom: 12px;
}
.crm-top {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 48px;
  padding: 0 16px 0 20px;
}
.crm-path {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--as-muted);
}
.crm-path i {
  color: var(--as-faint);
  font-style: normal;
}
.crm-view {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  margin-left: -6px;
  padding: 0 6px;
  border-radius: 7px;
  color: var(--as-ink);
  font-weight: 500;
  transition: background-color 0.14s ease;
}
.crm-view:hover {
  background: var(--as-hover);
}
.crm-star {
  width: 26px;
  height: 26px;
}
.crm-star[aria-pressed="true"] {
  color: #e8b000;
}
.crm-toast {
  position: absolute;
  bottom: 20px;
  left: 50%;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px 0 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.88);
  color: #fff;
  font-size: 13px;
  translate: -50%;
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.35);
  pointer-events: none;
  animation: crm-toast 2.2s var(--as-ease) both;
}
:where(.dark, [data-theme="dark"]) .crm-toast {
  background: rgba(255, 255, 255, 0.9);
  color: rgb(17 17 19);
}
@keyframes crm-toast {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.96);
  }
  12%,
  85% {
    opacity: 1;
    transform: none;
  }
  to {
    opacity: 0;
    transform: translateY(6px);
  }
}
.crm-tabs {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  height: 44px;
  padding: 0 14px 12px;
}
.crm-tool {
  width: 28px;
  height: 28px;
}
.crm-sep {
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: var(--as-line);
}
.crm-tablist {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
}
.crm-tab {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px 0 10px;
  border-radius: 9px;
  color: var(--as-muted);
  font-weight: 500;
  transition: color 0.2s ease;
}
.crm-tab:hover {
  color: var(--as-text);
}
.crm-tab[aria-selected="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.crm-tablist[data-fill] > .crm-tab {
  position: relative;
  background: none;
}
.crm-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 32px;
  border-radius: 9px;
  background: var(--as-chip);
  transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), width 0.38s cubic-bezier(0.32, 0.72, 0, 1);
}
/* Each view's table rises in when it opens */
.crm-rise {
  animation: crm-rise 0.38s var(--as-ease) both;
}
@keyframes crm-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .crm-rise,
  .crm-toast {
    animation: none;
  }
  .crm-fill {
    transition: none;
  }
}
.crm-tab__logo {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  color: #fff;
}
.crm-panel {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  margin: 0 12px;
  overflow: auto;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.crm-empty {
  flex: 1;
}
/* The panel is the card: the table's own title row, frame and fill go */
.crm-panel .crm-table {
  --dtc-card: var(--as-card);
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.crm-logo,
.crm-avatar {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 5px;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08);
}
.crm-logo--letter {
  background: var(--as-chip);
  box-shadow: none;
  color: var(--as-muted);
  font-size: 9px;
  font-weight: 600;
}
.crm-avatar {
  border-radius: 50%;
  background: rgb(79 176 254 / 0.16);
  box-shadow: none;
  color: #0b7fd8;
  font-size: 7px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.crm-skel {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
.crm-skel th {
  height: 36px;
  padding: 0 6px;
  text-align: left;
}
.crm-skel__head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 6px;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
}
.crm-skel td {
  height: 40px;
  padding: 0 12px;
  border-top: 1px solid var(--as-line);
}
.crm-skel tbody tr:last-child td {
  border-bottom: 1px solid var(--as-line);
}
.crm-skel td:first-child {
  padding: 0;
}
</style>
