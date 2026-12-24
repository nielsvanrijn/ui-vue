<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser } from '../app-shell/shell'
import type { Account } from './data'

export interface AccountsDatabaseScreenProps {
  accounts?: Account[]
  workspace?: string
  user?: ShellUser
  /** Rows per page */
  pageSize?: number
  /** Gray rows */
  loading?: boolean
  /** No accounts yet */
  empty?: boolean
}

export const ACCOUNTS_NAV: ShellNavItem[] = [{ label: 'Research agent', icon: 'i-hugeicons-ai-search' }]
export const ACCOUNTS_GROUPS: ShellGroup[] = [
  {
    label: 'Database',
    items: [
      { label: 'Accounts', icon: 'i-hugeicons-building-03' },
      { label: 'People', icon: 'i-hugeicons-user-group' },
      { label: 'Investors', icon: 'i-hugeicons-coins-01' },
    ],
  },
  {
    label: 'Signals',
    items: [
      { label: 'Launches', icon: 'i-hugeicons-rocket-01' },
      { label: 'Lists', icon: 'i-hugeicons-left-to-right-list-bullet' },
      { label: 'Dashboards', icon: 'i-hugeicons-dashboard-square-02' },
    ],
  },
]

type SortKey = 'name' | 'signal' | 'people' | 'found' | 'fit'
const AGENT_DOTS = [1, 0, 1, 0, 1, 0, 1, 1, 1]
const RING = 2 * Math.PI * 6
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import type { WorkAreaTab } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import FilterMenu from '../../inputs/filter-menu/FilterMenu.vue'
import type { FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'
import { COMPANIES, DEFAULT_ACCOUNTS, SIGNALS, clampFit, fitWord, growthText, hoursAgo, signalLine, signalOf } from './data'
import type { AccountSignal } from './data'

const props = withDefaults(defineProps<AccountsDatabaseScreenProps>(), {
  accounts: () => DEFAULT_ACCOUNTS,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  pageSize: 12,
})
const emit = defineEmits<{ navigate: [label: string], open: [account: Account] }>()

const active = ref('Accounts')
const company = ref(COMPANIES[0]!.name)
const companyItems = computed(() => [COMPANIES.map(c => ({
  label: c.name,
  icon: c.icon,
  type: 'checkbox' as const,
  checked: c.name === company.value,
  onUpdateChecked: () => { company.value = c.name },
}))])
const companyIcon = computed(() => COMPANIES.find(c => c.name === company.value)?.icon)

// Messy data: duplicate ids get a suffix so every row has its own key and tab
const rows = computed(() => {
  if (props.empty) return []
  const seen = new Map<string, number>()
  return props.accounts.map((a, i) => {
    const base = a.id || `row-${i}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return { ...a, key: n ? `${base}~${n}` : base, name: a.name?.trim() || 'Unnamed' }
  })
})
type Row = (typeof rows.value)[number]

const filter = ref<FilterValue>({})
const filterGroups = computed(() => [
  { id: 'signal', label: 'Signal', options: (Object.keys(SIGNALS) as AccountSignal[]).map(id => ({ id, label: SIGNALS[id].label })) },
  { id: 'country', label: 'Country', options: [...new Set(rows.value.map(r => r.country).filter(Boolean))].sort().map(c => ({ id: c, label: c })) },
])
const picked = computed(() => Object.values(filter.value).reduce((n, v) => n + v.length, 0))

const sortKey = ref<SortKey>('found')
const sortDesc = ref(true)
function sortBy(key: SortKey) {
  if (sortKey.value === key) sortDesc.value = !sortDesc.value
  else {
    sortKey.value = key
    sortDesc.value = key !== 'name' && key !== 'signal'
  }
}
// "Descending" reads newest first for Found, biggest first for numbers
function value(r: Row, key: SortKey): number | string {
  if (key === 'name') return r.name.toLowerCase()
  if (key === 'signal') return signalOf(r.signal)?.label ?? '~'
  if (key === 'found') return -(r.found ?? Infinity)
  return r[key] ?? -Infinity
}
const sorted = computed(() => {
  const s = filter.value.signal ?? []
  const c = filter.value.country ?? []
  const list = rows.value.filter(r => (!s.length || s.includes(r.signal ?? '')) && (!c.length || c.includes(r.country)))
  const dir = sortDesc.value ? -1 : 1
  return list.slice().sort((a, b) => {
    const x = value(a, sortKey.value)
    const y = value(b, sortKey.value)
    return (x < y ? -1 : x > y ? 1 : 0) * dir
  })
})
const ariaSort = (key: SortKey) => (sortKey.value === key ? (sortDesc.value ? 'descending' : 'ascending') : undefined)

const page = ref(0)
const pages = computed(() => Math.max(1, Math.ceil(sorted.value.length / props.pageSize)))
watch([sorted, pages], () => { if (page.value >= pages.value) page.value = pages.value - 1 })
const view = computed(() => sorted.value.slice(page.value * props.pageSize, (page.value + 1) * props.pageSize))
const from = computed(() => (sorted.value.length ? page.value * props.pageSize + 1 : 0))
const to = computed(() => Math.min(sorted.value.length, (page.value + 1) * props.pageSize))

// Rows: one tab stop, arrows move
const focusKey = ref<string>()
const rowEls = new Map<string, HTMLElement>()
const tabStop = computed(() => (view.value.some(r => r.key === focusKey.value) ? focusKey.value : view.value[0]?.key))
function moveTo(i: number) {
  const r = view.value[Math.max(0, Math.min(view.value.length - 1, i))]
  if (!r) return
  focusKey.value = r.key
  rowEls.get(r.key)?.focus()
}
function onRowKey(e: KeyboardEvent, r: Row) {
  const i = view.value.findIndex(x => x.key === r.key)
  if (e.key === 'ArrowDown') moveTo(i + 1)
  else if (e.key === 'ArrowUp') moveTo(i - 1)
  else if (e.key === 'Home') moveTo(0)
  else if (e.key === 'End') moveTo(view.value.length - 1)
  else if (e.key === 'Enter' || e.key === ' ') openRow(r)
  else return
  e.preventDefault()
}

// Work area: one tab per account, an empty "Account" tab when none is open
const tabs: WorkAreaTab[] = [{ id: 'none', title: 'Account', icon: 'i-hugeicons-building-03' }]
const wa = useWorkArea({ tabs, defaultTabs: ['none'], newTab: false })

// The original's phone layout follows the shell's width (640px and below), not this page's
const root = useTemplateRef<HTMLElement>('root')
const phone = ref(false)
let shellRo: ResizeObserver | undefined
onMounted(() => {
  const shell = root.value?.closest('.as-root')
  if (!shell) return
  shellRo = new ResizeObserver(([e]) => (phone.value = !!e && e.contentRect.width <= 640))
  shellRo.observe(shell)
})
onBeforeUnmount(() => shellRo?.disconnect())
function openRow(r: Row) {
  focusKey.value = r.key
  if (!tabs.some(t => t.id === r.key)) tabs.push({ id: r.key, title: r.name, icon: 'i-hugeicons-building-03' })
  wa.show(r.key)
  const none = wa.tabs.value.find(t => t.id === 'none')
  if (none) wa.close(none.key)
}
const byKey = (key: string) => rows.value.find(r => r.key === key)
const listed = ref<Set<string>>(new Set())
function toggleList(key: string) {
  const next = new Set(listed.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  listed.value = next
}

const ringDash = (fit?: number) => `${((clampFit(fit) ?? 0) / 100) * RING} ${RING}`
const num = (n?: number) => (n == null || Number.isNaN(n) ? '–' : n.toLocaleString('en-US'))
// Where each mark of the empty Account tab lands as they fan out
const FAN = [{ '--x': '-32px', '--y': '4px', '--r': '-12deg' }, { '--x': '0px', '--y': '-2px', '--r': '0deg' }, { '--x': '32px', '--y': '4px', '--r': '12deg' }]
const emptyMarks = computed(() => [1, 0, 5].map(i => DEFAULT_ACCOUNTS[i]!.logo!))
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="ACCOUNTS_NAV"
    :groups="ACCOUNTS_GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Account"
    :panel-width="{ default: 380 }"
    @navigate="active = $event; emit('navigate', $event)"
  >
    <div ref="root" class="adb" :data-phone="phone || undefined">
      <header class="adb-head">
        <h1 class="adb-path">
          <span class="text-(--as-muted)">Accounts</span>
          <i aria-hidden="true">/</i>
          <span>Database</span>
        </h1>
      </header>

      <div class="adb-tools">
        <UDropdownMenu :items="companyItems" :content="{ align: 'start', sideOffset: 6 }" :ui="{ content: 'as-vars min-w-48' }">
          <button type="button" class="adb-company">
            <span class="adb-company-mark" aria-hidden="true"><UIcon :name="companyIcon ?? 'i-hugeicons-hexagon-01'" class="size-3" /></span>
            <span dir="auto" class="truncate">{{ company }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
          </button>
        </UDropdownMenu>
        <i class="adb-sep" aria-hidden="true" />
        <UPopover :content="{ align: 'start', sideOffset: 6 }" :ui="{ content: 'as-vars bg-transparent shadow-none ring-0' }">
          <button type="button" class="adb-tool" :class="{ 'adb-tool-on': picked }">
            <UIcon name="i-hugeicons-filter" class="size-[15px] text-(--as-muted)" />
            {{ picked ? `Filter · ${picked}` : 'Filter' }}
            <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
          </button>
          <template #content>
            <FilterMenu v-model="filter" :groups="filterGroups" title="Filter" :hints="false" />
          </template>
        </UPopover>
      </div>

      <div class="adb-scroll">
        <table class="adb-table" :aria-label="`Accounts for ${company}`">
          <colgroup>
            <col class="adb-col-num">
            <col class="adb-col-name">
            <col class="adb-col-signal">
            <col class="adb-col-people">
            <col class="adb-col-found">
            <col class="adb-col-fit">
          </colgroup>
          <thead>
            <tr>
              <th class="adb-num">#</th>
              <th v-for="c in ([['name', 'Company'], ['signal', 'Signal'], ['people', 'People'], ['found', 'Found'], ['fit', 'Fit']] as const)" :key="c[0]" :aria-sort="ariaSort(c[0])" :class="{ 'adb-right': c[0] === 'people', 'adb-found': c[0] === 'found' }">
                <button type="button" class="adb-sort" :data-on="sortKey === c[0] || undefined" :disabled="loading" @click="sortBy(c[0])">
                  {{ c[1] }}
                  <UIcon name="i-hugeicons-arrow-down-01" class="adb-sort-icon" :data-up="sortKey === c[0] && !sortDesc || undefined" />
                </button>
              </th>
            </tr>
          </thead>

          <tbody v-if="loading" aria-hidden="true">
            <tr v-for="n in 10" :key="n" class="adb-row">
              <td class="adb-num"><Skeleton :width="12" :height="8" radius="4px" /></td>
              <td><span class="adb-co"><Skeleton :width="34" :height="34" radius="9px" /><span class="grid gap-2"><Skeleton :width="70 + (n * 13) % 40" :height="8" radius="4px" /><Skeleton :width="50" :height="6" radius="3px" /></span></span></td>
              <td><Skeleton :width="80" :height="8" radius="4px" /></td>
              <td class="adb-right"><span class="grid justify-items-end gap-2"><Skeleton :width="34" :height="8" radius="4px" /><Skeleton :width="80" :height="6" radius="3px" /></span></td>
              <td class="adb-found"><Skeleton :width="50" :height="8" radius="4px" /></td>
              <td><Skeleton :width="34" :height="8" radius="4px" /></td>
            </tr>
          </tbody>

          <tbody v-else-if="!view.length">
            <tr>
              <td colspan="6" class="adb-empty">
                <EmptyState
                  bare
                  tall
                  icon="i-hugeicons-building-03"
                  :title="rows.length ? 'No accounts match' : 'No accounts yet'"
                  :text="rows.length ? 'Clear the filter to see every account.' : 'The research agent adds companies here as it finds them.'"
                >
                  <template v-if="rows.length" #action>
                    <button type="button" class="adb-tool" @click="filter = {}">Clear filter</button>
                  </template>
                </EmptyState>
              </td>
            </tr>
          </tbody>

          <tbody v-else>
            <tr
              v-for="(r, i) in view"
              :key="r.key"
              :ref="el => { if (el) rowEls.set(r.key, el as HTMLElement); else rowEls.delete(r.key) }"
              class="adb-row"
              :tabindex="tabStop === r.key ? 0 : -1"
              :aria-current="wa.tabs.value.some(t => t.id === r.key && wa.active.value === t.key) || undefined"
              @click="openRow(r)"
              @focus="focusKey = r.key"
              @keydown="onRowKey($event, r)"
            >
              <td class="adb-num">{{ from + i }}</td>
              <td>
                <span class="adb-co">
                  <span class="adb-logo" aria-hidden="true">
                    <UIcon v-if="r.logo" :name="r.logo.icon" class="size-[18px]" :style="{ color: r.logo.color }" />
                    <span v-else>{{ r.name.charAt(0).toUpperCase() }}</span>
                  </span>
                  <span class="adb-co-text">
                    <b dir="auto" :title="r.name">{{ r.name }}</b>
                    <small dir="auto" :title="r.country">{{ r.country || '–' }}</small>
                  </span>
                </span>
              </td>
              <td>
                <span v-if="signalOf(r.signal)" class="adb-tag" :data-tone="signalOf(r.signal)!.tone">{{ signalOf(r.signal)!.label }}</span>
                <span v-else class="text-(--as-muted)">–</span>
              </td>
              <td class="adb-right">
                <span class="adb-people">
                  <b>{{ num(r.people) }}</b>
                  <small dir="auto">{{ growthText(r.growth) }}</small>
                </span>
              </td>
              <td class="adb-found">
                <span class="adb-found-in">
                  <span class="adb-mark" aria-hidden="true"><i v-for="(on, k) in AGENT_DOTS" :key="k" :data-on="on || undefined" /></span>
                  {{ hoursAgo(r.found) }}
                </span>
              </td>
              <td>
                <span v-if="clampFit(r.fit) != null" class="adb-fit" role="img" :aria-label="`Fit ${clampFit(r.fit)} of 100`">
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                    <circle cx="8" cy="8" r="6" class="adb-ring-track" />
                    <circle cx="8" cy="8" r="6" class="adb-ring" :stroke-dasharray="ringDash(r.fit)" transform="rotate(-90 8 8)" />
                  </svg>
                  <b>{{ clampFit(r.fit) }}</b>
                </span>
                <span v-else class="text-(--as-muted)">–</span>
              </td>
            </tr>
          </tbody>
        </table>

        <nav v-if="!loading && sorted.length" class="adb-pager" aria-label="Pages">
          <span dir="auto" aria-live="polite"><b>{{ from }}–{{ to }}</b> of {{ sorted.length }} accounts</span>
          <span class="adb-pager-nav">
            <span>Page {{ page + 1 }} of {{ pages }}</span>
            <button type="button" class="adb-pager-btn" aria-label="Previous page" :disabled="page === 0" @click="page--"><UIcon name="i-hugeicons-arrow-left-01" class="size-3.5" /></button>
            <button type="button" class="adb-pager-btn" aria-label="Next page" :disabled="page >= pages - 1" @click="page++"><UIcon name="i-hugeicons-arrow-right-01" class="size-3.5" /></button>
          </span>
        </nav>
      </div>
    </div>

    <template #tab="{ tab }">
      <template v-if="byKey(tab.id)">
        <div v-for="a in [byKey(tab.id)!]" :key="a.key" class="adb-panel" role="region" :aria-label="a.name">
          <div class="adb-panel-body">
            <div class="adb-panel-who">
              <span class="adb-logo adb-logo-lg" aria-hidden="true">
                <UIcon v-if="a.logo" :name="a.logo.icon" class="size-[22px]" :style="{ color: a.logo.color }" />
                <span v-else>{{ a.name.charAt(0).toUpperCase() }}</span>
              </span>
              <h2 dir="auto">{{ a.name }}</h2>
              <p dir="auto">{{ [a.industry, a.country].filter(Boolean).join(' · ') }}</p>
              <div class="adb-panel-chips">
                <span v-if="signalOf(a.signal)" class="adb-tag" :data-tone="signalOf(a.signal)!.tone">{{ signalOf(a.signal)!.label }}</span>
                <span v-if="clampFit(a.fit) != null" class="adb-fit" role="img" :aria-label="`Fit ${clampFit(a.fit)} of 100`">
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                    <circle cx="8" cy="8" r="6" class="adb-ring-track" />
                    <circle cx="8" cy="8" r="6" class="adb-ring" :stroke-dasharray="ringDash(a.fit)" transform="rotate(-90 8 8)" />
                  </svg>
                  <b>{{ clampFit(a.fit) }}</b>
                  <small>{{ fitWord(clampFit(a.fit)) }}</small>
                </span>
              </div>
            </div>

            <section class="adb-agent">
              <header>
                <span class="adb-mark" aria-hidden="true"><i v-for="(on, k) in AGENT_DOTS" :key="k" :data-on="on || undefined" /></span>
                <b>Research agent</b>
                <small>{{ hoursAgo(a.found) }}</small>
              </header>
              <p>
                {{ signalLine(a) }}.
                <template v-if="a.people != null && a.industry">With {{ num(a.people) }} people in {{ a.industry }}, </template>
                <template v-if="fitWord(clampFit(a.fit))">it's a {{ fitWord(clampFit(a.fit))!.toLowerCase() }} for your ideal customer.</template>
              </p>
            </section>

            <section class="adb-section">
              <h3>Details</h3>
              <dl class="adb-fields">
                <div><dt><UIcon name="i-hugeicons-globe-02" class="size-3.5" />Website</dt><dd><span v-if="a.domain" class="adb-link">{{ a.domain }}</span><template v-else>–</template></dd></div>
                <div><dt><UIcon name="i-hugeicons-briefcase-01" class="size-3.5" />Industry</dt><dd>{{ a.industry ?? '–' }}</dd></div>
                <div><dt><UIcon name="i-hugeicons-location-01" class="size-3.5" />Headquarters</dt><dd>{{ a.country || '–' }}</dd></div>
                <div><dt><UIcon name="i-hugeicons-user-group" class="size-3.5" />People</dt><dd>{{ num(a.people) }}</dd></div>
                <div><dt><UIcon name="i-hugeicons-chart-increase" class="size-3.5" />Growth</dt><dd><span dir="auto" :class="{ 'adb-down': (a.growth ?? 0) < 0 }">{{ growthText(a.growth) }}</span></dd></div>
                <div><dt><UIcon name="i-hugeicons-money-03" class="size-3.5" />Funding</dt><dd>{{ a.stage ?? '–' }}</dd></div>
                <div><dt><UIcon name="i-hugeicons-calendar-03" class="size-3.5" />Founded</dt><dd>{{ a.founded ?? '–' }}</dd></div>
              </dl>
            </section>

            <section class="adb-section">
              <h3>Activity</h3>
              <ol class="adb-activity">
                <li><i data-on aria-hidden="true" /><span>{{ signalLine(a) }}</span><small>{{ hoursAgo(a.found) }}</small></li>
                <li v-if="clampFit(a.fit) != null"><i aria-hidden="true" /><span>Scored the fit at {{ clampFit(a.fit) }} of 100</span><small>{{ hoursAgo(a.found) }}</small></li>
                <li><i aria-hidden="true" /><span>Added the account to the database</span><small>{{ hoursAgo(a.added ?? (a.found ?? 0) + 24) }}</small></li>
              </ol>
            </section>
          </div>

          <div class="adb-panel-foot">
            <button type="button" class="adb-btn" :aria-pressed="listed.has(a.key)" @click="toggleList(a.key)">
              <UIcon :name="listed.has(a.key) ? 'i-hugeicons-tick-02' : 'i-hugeicons-add-01'" class="size-3.5" />
              {{ listed.has(a.key) ? 'On a list' : 'Add to list' }}
            </button>
            <button type="button" class="adb-btn adb-btn-primary" @click="emit('open', a)">Open account</button>
          </div>
        </div>
      </template>

      <div v-else class="adb-none">
        <span class="adb-none-marks" aria-hidden="true">
          <span v-for="(m, i) in emptyMarks" :key="i" class="adb-logo" :style="FAN[i]"><UIcon :name="m.icon" class="size-4" :style="{ color: m.color }" /></span>
        </span>
        <b>No account open</b>
        <p>Pick a row to see what the agent found, the company's details and its activity.</p>
      </div>
    </template>
  </AppShell>
</template>

<style>
/* Phone-wide shell: no # and Found columns, shorter rows */
.adb[data-phone] .adb-head .adb-path { font-size: 14px; }
.adb[data-phone] .adb-scroll { padding: 0 16px 20px; }
.adb[data-phone] .adb-table { min-width: 600px; }
.adb[data-phone] .adb-table td { height: 60px; }
.adb[data-phone] .adb-col-name { width: 35.5%; }
.adb[data-phone] .adb-col-signal { width: 27%; }
.adb[data-phone] .adb-col-people { width: 25.5%; }
.adb[data-phone] :is(.adb-num, .adb-found, .adb-col-num, .adb-col-found) { display: none; }
.adb { display: flex; flex-direction: column; height: 100%; min-height: 0; font-size: 13px; color: var(--as-text); }
.adb-head { display: flex; align-items: center; height: 48px; flex-shrink: 0; padding: 0 56px 0 calc(20px + var(--as-lead, 0px)); }
.adb-path { display: flex; gap: 6px; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--as-ink); }
.adb-path i { font-style: normal; color: var(--as-faint); }
.adb-tools { display: flex; align-items: center; gap: 10px 12px; padding: 4px 20px 12px; flex-shrink: 0; }
.adb-company { display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 10px 0 6px; border-radius: 7px; background: var(--as-card); box-shadow: var(--as-shadow-card); font-weight: 500; color: var(--as-strong); }
.adb-company-mark { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 5px; background: #000; color: #fff; }
:where(.dark, [data-theme='dark']) .adb-company-mark { background: transparent; }
.adb-sep { width: 1px; height: 20px; background: var(--as-line-strong); }
.adb-tool { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border-radius: 6px; background: var(--as-chip); font-weight: 500; color: var(--as-ink); }
.adb-tool:hover, .adb-tool-on { background: var(--as-chip-hover); }

.adb-scroll { flex: 1; min-height: 0; overflow: auto; padding: 0 20px 20px; }
.adb-table { width: 100%; min-width: 680px; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
.adb-table th { position: sticky; top: 0; z-index: 1; height: 36px; padding: 0 14px; background: var(--as-tray); font-size: 12px; font-weight: 500; text-align: left; white-space: nowrap; color: var(--as-muted); }
.adb-table th:first-child { border-radius: 8px 0 0 8px; }
.adb-table th:last-child { border-radius: 0 8px 8px 0; }
.adb-table td { height: 64px; padding: 0 14px; border-bottom: 1px solid var(--as-line); color: var(--as-ink); }
.adb-table .adb-num { color: var(--as-muted); }
/* 208 / 157 / 148 / 116px at 746px wide, shrinking together down to the 680px minimum */
.adb-col-num { width: 45px; }
.adb-col-name { width: 33.07%; }
.adb-col-signal { width: 24.96%; }
.adb-col-people { width: 23.53%; }
.adb-col-found { width: 18.44%; }
.adb-col-fit { width: 72px; }
.adb-right { text-align: right !important; }
.adb-sort { display: inline-flex; align-items: center; gap: 4px; height: 24px; margin: 0 -6px; padding: 0 6px; border-radius: 5px; font-weight: 500; transition: color 0.14s, background-color 0.14s; }
.adb-sort:hover { background: var(--as-hover); color: var(--as-ink); }
.adb-sort[data-on] { color: var(--as-ink); }
.adb-right .adb-sort { flex-direction: row-reverse; }
.adb-sort-icon { width: 12px; height: 12px; opacity: 0; transition: opacity 0.14s; }
.adb-sort[data-on] .adb-sort-icon { opacity: 1; }
.adb-sort:hover .adb-sort-icon { opacity: 0.6; }
.adb-sort[data-on]:hover .adb-sort-icon { opacity: 1; }
.adb-sort-icon[data-up] { transform: rotate(180deg); }
.adb-sort:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }

.adb-row { cursor: default; outline: none; }
.adb-row td { transition: background-color 0.14s ease; }
.adb-row:hover td, .adb-row[aria-current] td { background: var(--as-hover); }
.adb-row:hover td:first-child, .adb-row[aria-current] td:first-child { border-radius: 8px 0 0 8px; }
.adb-row:hover td:last-child, .adb-row[aria-current] td:last-child { border-radius: 0 8px 8px 0; }
.adb-row:focus-visible td { box-shadow: inset 0 2px 0 var(--as-focus), inset 0 -2px 0 var(--as-focus); }
.adb-row:focus-visible td:first-child { box-shadow: inset 2px 2px 0 var(--as-focus), inset 0 -2px 0 var(--as-focus); }
.adb-row:focus-visible td:last-child { box-shadow: inset -2px 2px 0 var(--as-focus), inset 0 -2px 0 var(--as-focus); }
.adb-co { display: flex; align-items: center; gap: 12px; min-width: 0; }
.adb-logo { display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: 9px; background: var(--as-card); box-shadow: var(--as-shadow-card); font-size: 14px; font-weight: 600; color: var(--as-strong); }
.adb-logo-lg { width: 44px; height: 44px; border-radius: 11px; }
.adb-co-text { display: grid; gap: 2px; min-width: 0; }
.adb-co-text b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; line-height: 18px; color: var(--as-strong); }
.adb-co-text small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 17px; color: var(--as-muted); }
.adb-people { display: grid; gap: 2px; justify-items: end; }
.adb-people b { font-weight: 500; color: var(--as-strong); }
.adb-people small { font-size: 12px; color: var(--as-muted); white-space: nowrap; }
.adb-found-in { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; white-space: nowrap; color: var(--as-muted); }
.adb-fit { display: inline-flex; align-items: center; gap: 6px; line-height: 16px; }
.adb-fit b { font-weight: 500; color: var(--as-strong); }
.adb-fit small { font-size: 12px; color: var(--as-muted); }
.adb-ring-track, .adb-ring { fill: none; stroke-width: 2.2; }
.adb-ring-track { stroke: var(--as-line-strong); }
.adb-ring { stroke: #0070d6; stroke-linecap: round; }
.adb-empty { height: auto !important; padding: 48px 0 !important; border-bottom: 0 !important; }

.adb-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; place-content: center; width: 16px; height: 16px; flex-shrink: 0; }
.adb-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: rgb(0 96 226 / 0.78); opacity: 0; }
.adb-mark i[data-on] { opacity: 1; }
:where(.dark, [data-theme='dark']) .adb-mark i { background: rgb(77 141 255 / 0.85); }

.adb-tag { display: inline-flex; align-items: center; height: 22px; padding: 1px 8px 0; border-radius: 5px; font-size: 12px; font-weight: 500; line-height: 16px; white-space: nowrap; --adb-c: #0190fe; color: color-mix(in srgb, var(--adb-c) 82%, #000); background: color-mix(in srgb, var(--adb-c) 10%, transparent); }
.adb-tag[data-tone='green'] { --adb-c: #13b3a0; }
.adb-tag[data-tone='pink'] { --adb-c: #ee3e9e; }
.adb-tag[data-tone='orange'] { --adb-c: #f28a2e; }
.adb-tag[data-tone='purple'] { --adb-c: #a651f0; }
.adb-tag[data-tone='cyan'] { --adb-c: #14b3f0; }
.adb-tag[data-tone='gray'] { color: var(--as-muted); background: var(--as-chip); }
:where(.dark, [data-theme='dark']) .adb-tag:not([data-tone='gray']) { color: var(--adb-c); background: color-mix(in srgb, var(--adb-c) 16%, transparent); }

.adb-pager { display: flex; align-items: center; gap: 12px; padding-top: 14px; color: var(--as-muted); }
.adb-pager b { font-weight: 500; color: var(--as-ink); }
.adb-pager-nav { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
.adb-pager-nav > span { margin-right: 6px; }
.adb-pager-btn { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 7px; background: var(--as-chip); color: var(--as-ink); }
.adb-pager-btn:hover:not(:disabled) { background: var(--as-chip-hover); }
.adb-pager-btn:disabled { color: var(--as-faint); opacity: 0.6; }

/* Work area */
[role='tabpanel']:has(> .adb-panel), [role='tabpanel']:has(> .adb-none) { display: flex; flex-direction: column; }
.adb-panel { display: flex; flex: 1; flex-direction: column; font-size: 13px; }
.adb-panel-body { padding: 12px 12px 20px; }
.adb-panel-who { display: grid; gap: 2px; padding-bottom: 18px; }
.adb-panel-who h2 { margin-top: 12px; font-size: 16px; font-weight: 600; line-height: 22px; color: var(--as-strong); }
.adb-panel-who p { color: var(--as-muted); }
.adb-panel-chips { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
.adb-agent { padding: 12px 14px; border-radius: 10px; background: var(--as-chip); }
.adb-agent header { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.adb-agent header b { font-weight: 500; color: var(--as-ink); }
.adb-agent header small { margin-left: auto; font-size: 12px; color: var(--as-muted); }
.adb-agent p { margin-top: 7px; line-height: 20px; color: var(--as-ink); }
.adb-section { padding-top: 20px; }
.adb-section h3 { margin-bottom: 8px; font-size: 12px; font-weight: 500; color: var(--as-muted); }
.adb-fields > div { display: grid; grid-template-columns: 128px 1fr; gap: 12px; padding: 7px 0; }
.adb-fields dt { display: flex; align-items: center; gap: 8px; color: var(--as-muted); }
.adb-fields dd { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 20px; color: var(--as-ink); }
.adb-link { color: #0070d6; }
.adb-down { color: #e5484d; }
.adb-activity { display: grid; }
.adb-activity li { position: relative; display: grid; grid-template-columns: 16px 1fr auto; align-items: center; gap: 8px; padding: 7px 0; line-height: 20px; color: var(--as-ink); }
.adb-activity li i { justify-self: center; width: 6px; height: 6px; border-radius: 50%; background: var(--as-line-strong); }
.adb-activity li i[data-on] { background: #0070d6; }
.adb-activity li + li::before { content: ''; position: absolute; left: 7.5px; top: -10px; height: 20px; width: 1px; background: var(--as-line); }
.adb-activity small { font-size: 12px; color: var(--as-muted); }
.adb-panel-foot { position: sticky; bottom: -14px; display: flex; gap: 8px; margin: auto -14px -14px; padding: 18px 26px 19px; border-top: 1px solid var(--as-line); background: var(--as-card); }
.adb-btn { display: inline-flex; flex: 1; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 7px; background: var(--as-chip); font-weight: 500; color: var(--as-ink); }
.adb-btn:hover { background: var(--as-chip-hover); }
.adb-btn-primary { background: var(--as-strong); color: var(--as-main); }
.adb-btn-primary:hover { background: var(--as-strong); opacity: 0.88; }

.adb-none { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 24px; text-align: center; }
.adb-none-marks { position: relative; width: 120px; height: 46px; margin-bottom: 10px; }
.adb-none-marks .adb-logo {
  position: absolute;
  top: 5px;
  left: 42px;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 2px 6px -2px rgba(0, 0, 0, 0.14);
  transform: translate(var(--x), var(--y)) rotate(var(--r));
  animation: adb-fan 620ms cubic-bezier(0.34, 1.45, 0.5, 1) both;
}
.adb-none-marks .adb-logo:nth-child(2) { z-index: 1; }
:where(.dark, [data-theme="dark"]) .adb-none-marks .adb-logo { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 2px 6px -2px rgba(0, 0, 0, 0.5); }
@keyframes adb-fan { from { transform: translateY(6px); } }
.adb-none b { font-weight: 500; color: var(--as-strong); }
.adb-none p { max-width: 260px; line-height: 19px; color: var(--as-muted); }

@media (prefers-reduced-motion: reduce) {
  .adb-row td, .adb-sort, .adb-sort-icon { transition: none; }
  .adb-none-marks .adb-logo { animation: none; }
}
</style>
