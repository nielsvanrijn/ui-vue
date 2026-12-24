<script lang="ts">
import type { BrMeasure, BrPeriod, BrRegion, BrTab, BrView } from './regions'

export type { BrMeasure, BrPeriod, BrRegion, BrTab, BrView }
export type BrFilter = 'tags' | 'topics' | 'platforms'

const NAV = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Answer Engine Insights', icon: 'i-hugeicons-zap' },
  { label: 'My Website', icon: 'i-hugeicons-globe-02' },
  { label: 'Conversations', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Actions', icon: 'i-hugeicons-target-02' },
]

/** ←/→/Home/End over a row of buttons: focus and pick the next one */
function rove(e: KeyboardEvent, pick: (el: HTMLElement) => void) {
  const list = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(':scope > button')]
  const i = list.indexOf(document.activeElement as HTMLElement)
  const to = e.key === 'ArrowRight' ? (i + 1) % list.length : e.key === 'ArrowLeft' ? (i - 1 + list.length) % list.length : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1
  if (to < 0) return
  e.preventDefault()
  list[to]!.focus()
  pick(list[to]!)
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
import Flag from './Flag.vue'
import { COUNTRIES, VIEWS } from './countries'
import type { MapCountry } from './countries'
import { MEASURES, PERIODS, PLATFORMS, REGIONS, TABS, TAGS, TOPICS, pct, short, signedPct } from './regions'

const props = withDefaults(defineProps<{
  /** The heading */
  brand?: string
  /** One row per country; `id` is its ISO numeric code */
  regions?: BrRegion[]
  /** The count on the answers button */
  answers?: number
  /** The date in the country card */
  date?: string
  defaultTab?: BrTab
  /** The choices in the filter menus */
  tags?: string[]
  topics?: string[]
  platforms?: string[]
  /** A grey map and grey rows */
  loading?: boolean
  /** No answers yet */
  empty?: boolean
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
}>(), {
  brand: 'Brand',
  regions: () => REGIONS,
  answers: 5600,
  date: 'Nov 23',
  defaultTab: 'Regions',
  tags: () => TAGS,
  topics: () => TOPICS,
  platforms: () => PLATFORMS,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})
const emit = defineEmits<{
  navigate: [label: string]
  tab: [tab: BrTab]
  period: [period: BrPeriod]
  filter: [kind: BrFilter, values: string[]]
  /** The answers button */
  answers: []
  /** A pick from the More menu */
  more: [action: string]
}>()

const id = useId()
const tab = ref<BrTab>(props.defaultTab)
function pickTab(t: BrTab) {
  tab.value = t
  emit('tab', t)
}
const period = ref<BrPeriod>('7d')
function pickPeriod(p: BrPeriod) {
  period.value = p
  emit('period', p)
}

// Filters
const picked = ref<Record<BrFilter, string[]>>({ tags: [], topics: [], platforms: [] })
const FILTERS = computed(() => [
  { kind: 'tags' as const, label: 'Tags', icon: 'i-hugeicons-tag-01', options: props.tags },
  { kind: 'topics' as const, label: 'Topics', icon: 'i-hugeicons-hashtag', options: props.topics },
  { kind: 'platforms' as const, label: 'Platforms', icon: 'i-hugeicons-layers-01', options: props.platforms },
])
function setFilter(kind: BrFilter, values: string[]) {
  picked.value[kind] = values
  emit('filter', kind, values)
}
const filterItems = (kind: BrFilter, icon: string, options: string[]): DropdownMenuItem[] => {
  const now = picked.value[kind]
  const items: DropdownMenuItem[] = options.map(o => ({
    label: o,
    icon: o === 'Competitors' ? 'i-hugeicons-target-02' : icon,
    type: 'checkbox',
    checked: now.includes(o),
    onSelect: () => setFilter(kind, now.includes(o) ? now.filter(v => v !== o) : [...now, o]),
  }))
  if (now.length) items.push({ label: 'Clear', icon: 'i-hugeicons-settings-02', divider: true, onSelect: () => setFilter(kind, []) })
  return items
}
const moreItems: DropdownMenuItem[] = [
  { label: 'Export CSV', icon: 'i-hugeicons-layers-01', onSelect: () => emit('more', 'export') },
  { label: 'Copy link', icon: 'i-hugeicons-arrow-up-right-01', onSelect: () => emit('more', 'copy') },
  { label: 'Report settings', icon: 'i-hugeicons-settings-02', onSelect: () => emit('more', 'settings') },
]

// Measure and rows
const measure = ref<BrMeasure>('visibility')
const measureInfo = computed(() => MEASURES.find(m => m.value === measure.value)!)
const rows = computed(() => (props.empty ? [] : [...props.regions].sort((a, b) => b[measure.value] - a[measure.value])))
const byId = computed(() => new Map(rows.value.map(r => [r.id, r])))
const range = computed(() => {
  const vals = rows.value.map(r => r[measure.value])
  return { min: Math.min(...vals), max: Math.max(...vals) }
})
const shading = ref(true)
function tone(r: BrRegion) {
  const { min, max } = range.value
  return shading.value ? 0.25 + 0.55 * (max > min ? (r[measure.value] - min) / (max - min) : 1) : 0.55
}
const rowLabel = (r: BrRegion) => `${r.name}: ${measureInfo.value.long} ${pct(r[measure.value])}, ${signedPct(r.change[measure.value])} on the period before`

// Hover and the country card
const hot = ref<string | null>(null)
const hotRegion = computed(() => (hot.value ? byId.value.get(hot.value) : undefined))
const hotCountry = computed(() => (hot.value ? COUNTRIES.find(c => c.id === hot.value) : undefined))
function onLand(c: MapCountry) {
  if (!props.loading && byId.value.has(c.id)) hot.value = c.id
  else hot.value = null
}

// The view box jumps between views, as on the original
const view = ref<BrView | 'africa' | 'oceania'>('world')
const box = computed(() => VIEWS[view.value])
const viewBox = computed(() => box.value.map(n => +n.toFixed(2)).join(' '))

const VIEW_ITEMS: { value: BrView, label: string, icon: string }[] = [
  { value: 'world', label: 'World', icon: 'i-hugeicons-globe-02' },
  { value: 'americas', label: 'Americas', icon: 'i-hugeicons-location-01' },
  { value: 'europe', label: 'Europe', icon: 'i-hugeicons-location-01' },
  { value: 'asia', label: 'Asia', icon: 'i-hugeicons-location-01' },
]
const configItems = computed<DropdownMenuItem[]>(() => [
  ...VIEW_ITEMS.map(v => ({ label: v.label, icon: v.icon, type: 'radio' as const, checked: view.value === v.value, onSelect: () => { view.value = v.value } })),
  { label: 'Shading on', description: 'Deeper blue for higher values', icon: 'i-hugeicons-layers-01', type: 'checkbox', checked: shading.value, divider: true, onSelect: () => { shading.value = !shading.value } },
])
function zoomTo(r: BrRegion) {
  const region = COUNTRIES.find(c => c.id === r.id)?.region
  const target = region && region !== 'other' ? region : 'world'
  view.value = view.value === target ? 'world' : target
}

// Card position: the country's point, mapped through the current view box
const stage = useTemplateRef<HTMLElement>('stage')
const size = ref({ w: 0, h: 0, x: 0, y: 0 })
let ro: ResizeObserver | undefined
onMounted(() => {
  const svg = stage.value?.querySelector('svg')
  if (!svg) return
  // The svg sits at the stage's padding (4px, 8px); see .br-svg
  const measureSvg = () => (size.value = { w: svg.clientWidth, h: svg.clientHeight, x: 4, y: 8 })
  ro = new ResizeObserver(measureSvg)
  ro.observe(svg)
  measureSvg()
})
onBeforeUnmount(() => ro?.disconnect())
const tipAt = computed(() => {
  const c = hotCountry.value
  if (!c || !size.value.w) return undefined
  const [vx, vy, vw, vh] = box.value as [number, number, number, number]
  const s = Math.min(size.value.w / vw, size.value.h / vh)
  const x = size.value.x + (size.value.w - vw * s) / 2 + (c.at[0] - vx) * s
  const y = size.value.y + (size.value.h - vh * s) / 2 + (c.at[1] - vy) * s
  // Flip to the left side near the right edge; keep it inside vertically
  const flip = x + 18 + 236 > size.value.x + size.value.w
  return { left: `${x}px`, top: `${Math.min(Math.max(y, 70), size.value.y + size.value.h - 70)}px`, flip }
})

// The list is one Tab stop; arrows move through it
const list = useTemplateRef<HTMLElement>('list')
const cursor = ref(0)
watch(rows, () => (cursor.value = Math.min(cursor.value, Math.max(0, rows.value.length - 1))))
function onListKey(e: KeyboardEvent) {
  const n = rows.value.length
  const to = e.key === 'ArrowDown' ? Math.min(n - 1, cursor.value + 1) : e.key === 'ArrowUp' ? Math.max(0, cursor.value - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (to < 0) return
  e.preventDefault()
  cursor.value = to
  const btn = list.value?.querySelectorAll<HTMLElement>('li > .br-row')[to]
  btn?.focus()
  btn?.scrollIntoView({ block: 'nearest' })
}
function onRowFocus(i: number, r: BrRegion) {
  cursor.value = i
  hot.value = r.id
}
</script>

<template>
  <AppShell active="Answer Engine Insights" :workspace="workspace" :user="user" :nav="NAV" @navigate="emit('navigate', $event)">
    <div class="br" :aria-busy="loading || undefined">
      <header>
        <h1 class="br-title">
          {{ brand }}
        </h1>
        <div class="br-tabsrow">
          <div class="br-tabs" role="tablist" :aria-label="`${brand} insights`" @keydown="rove($event, el => pickTab(el.textContent!.trim() as BrTab))">
            <button
              v-for="t in TABS"
              :key="t"
              type="button"
              role="tab"
              :aria-selected="tab === t"
              :tabindex="tab === t ? 0 : -1"
              @click="pickTab(t)"
            >
              {{ t }}
            </button>
          </div>
          <div class="br-tabsrow__end">
            <DropdownMenu click-focus="item" :items="moreItems" align="end" aria-label="More">
              <template #trigger="{ triggerProps }">
                <button type="button" class="br-icon" aria-label="More" v-bind="triggerProps">
                  <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
                </button>
              </template>
            </DropdownMenu>
            <button type="button" class="br-btn" @click="emit('answers')">
              <span class="br-num">{{ short(answers) }}</span> answers
              <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5" />
            </button>
          </div>
        </div>
      </header>

      <div class="br-bar">
        <div class="br-seg" role="radiogroup" aria-label="Period" @keydown="rove($event, el => pickPeriod(el.dataset.value as BrPeriod))">
          <button
            v-for="p in PERIODS"
            :key="p.value"
            type="button"
            role="radio"
            :data-value="p.value"
            :aria-checked="period === p.value"
            :tabindex="period === p.value ? 0 : -1"
            @click="pickPeriod(p.value)"
          >
            {{ p.label }}
          </button>
        </div>
        <div class="br-filters">
          <DropdownMenu
            v-for="f in FILTERS"
            click-focus="item"
            :key="f.kind"
            :title="f.label"
            align="end"
            :items="filterItems(f.kind, f.icon, f.options)"
          >
            <template #trigger="{ triggerProps }">
              <button type="button" class="br-btn" v-bind="triggerProps">
                <UIcon :name="f.icon" class="size-[15px]" />
                <span>{{ f.label }}</span>
                <span v-if="picked[f.kind].length" class="br-count">{{ picked[f.kind].length }}</span>
                <UIcon name="i-hugeicons-arrow-down-01" class="size-3" />
              </button>
            </template>
          </DropdownMenu>
        </div>
      </div>

      <section class="br-card" aria-label="Regions">
        <div class="br-map" :data-shade="shading || undefined" :data-state="loading ? 'loading' : empty ? 'empty' : undefined">
          <div class="br-map__bar">
            <DropdownMenu click-focus="item" title="Chart config" :items="configItems">
              <template #trigger="{ triggerProps }">
                <button type="button" class="br-btn" v-bind="triggerProps">
                  Chart config
                  <UIcon name="i-hugeicons-arrow-down-01" class="size-3" />
                </button>
              </template>
            </DropdownMenu>
          </div>
          <div ref="stage" class="br-map__stage" :data-zoomed="view !== 'world' || undefined">
            <svg
              class="br-svg"
              :viewBox="viewBox"
              role="img"
              :aria-label="loading ? 'World map, loading' : `World map, ${measureInfo.long.toLowerCase()} by country`"
              @pointerleave="hot = null"
            >
              <path
                v-for="c in COUNTRIES"
                :key="c.id"
                class="br-land"
                :d="c.d"
                :data-has="!loading && byId.has(c.id) ? '' : undefined"
                :data-hot="hot === c.id ? '' : undefined"
                :style="!loading && byId.has(c.id) ? { '--v': tone(byId.get(c.id)!) } : undefined"
                @pointerenter="onLand(c)"
              />
            </svg>
            <div
              v-if="hotRegion && tipAt"
              class="br-tip"
              role="status"
              :data-flip="tipAt.flip || undefined"
              :style="{ left: tipAt.left, top: tipAt.top }"
            >
              <div class="br-tip__head">
                <Flag :code="hotRegion.flag" />
                <b class="truncate">{{ hotRegion.name }}</b>
                <span>{{ date }}</span>
              </div>
              <dl>
                <div v-for="m in MEASURES" :key="m.value" :data-on="m.value === measure || undefined">
                  <dt>{{ m.long }}</dt>
                  <dd class="br-num">
                    {{ pct(hotRegion[m.value]) }}
                  </dd>
                </div>
              </dl>
            </div>
            <div v-if="empty && !loading" class="br-map__empty">
              <EmptyState bare title="No answers yet" text="Once your prompts run in a few countries, they show up here." />
            </div>
          </div>
          <div v-if="!loading && !empty && rows.length" class="br-legend" aria-hidden="true">
            <span>Low</span><i /><span>{{ pct(range.max) }}</span>
          </div>
        </div>

        <div class="br-side">
          <div class="br-seg br-seg--full" role="radiogroup" aria-label="Measure" @keydown="rove($event, el => (measure = el.dataset.value as BrMeasure))">
            <button
              v-for="m in MEASURES"
              :key="m.value"
              type="button"
              role="radio"
              :data-value="m.value"
              :aria-checked="measure === m.value"
              :tabindex="measure === m.value ? 0 : -1"
              @click="measure = m.value"
            >
              {{ m.label }}
            </button>
          </div>
          <div ref="list" class="br-list">
            <div class="br-row br-row--head" aria-hidden="true">
              <span>Region</span><span>{{ measureInfo.label }}</span>
            </div>
            <ul v-if="loading" :aria-label="`Regions by ${measureInfo.long.toLowerCase()}, loading`">
              <li v-for="i in 8" :key="i" class="br-row br-row--skel">
                <span class="br-row__name">
                  <Skeleton :width="16" :height="11" :radius="2.5" />
                  <Skeleton :width="[88, 64, 56, 80, 48, 60, 72, 54][i - 1]" :height="8" :radius="4" />
                </span>
                <Skeleton :width="56" :height="8" :radius="4" />
              </li>
            </ul>
            <div v-else-if="!rows.length" class="br-list__empty">
              <EmptyState bare title="No regions yet" text="Countries show up as answers come in from them." />
            </div>
            <ul v-else :id="`${id}-rows`" :aria-label="`Regions by ${measureInfo.long.toLowerCase()}`" @keydown="onListKey">
              <li v-for="(r, i) in rows" :key="r.id">
                <button
                  type="button"
                  class="br-row"
                  :tabindex="i === cursor ? 0 : -1"
                  :aria-label="rowLabel(r)"
                  :data-on="hot === r.id || undefined"
                  @pointerenter="hot = r.id"
                  @pointerleave="hot = null"
                  @focus="onRowFocus(i, r)"
                  @blur="hot = null"
                  @click="cursor = i; zoomTo(r)"
                >
                  <span class="br-row__name">
                    <Flag :code="r.flag" />
                    <span class="truncate" dir="auto" :title="r.name">{{ r.name }}</span>
                  </span>
                  <span class="br-row__nums">
                    <span class="br-num br-val">{{ pct(r[measure]) }}</span>
                    <span class="br-num br-delta" :data-dir="r.change[measure] < 0 ? 'down' : 'up'">{{ signedPct(r.change[measure]) }}</span>
                  </span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </AppShell>
</template>

<style>
.br {
  --br-up: #12a150;
  --br-down: #e5484d;
  --br-acc: 0 96 226;
  --br-land: rgba(0, 0, 0, 0.07);
  --br-tabline: rgba(0, 0, 0, 0.1);
  --br-tip-ring: rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
  padding: 28px 32px 24px;
  container-type: inline-size;
}
:where(.dark, [data-theme="dark"]) .br {
  --br-up: #3dd68c;
  --br-down: #ff6369;
  --br-acc: 77 141 255;
  --br-land: rgba(255, 255, 255, 0.09);
  --br-tabline: rgba(255, 255, 255, 0.14);
  --br-tip-ring: rgba(255, 255, 255, 0.14);
}
.br-title {
  margin-bottom: 10px;
  color: var(--as-strong);
  font-size: 24px;
  font-weight: 500;
  line-height: 32px;
  letter-spacing: -0.01em;
}
.br-tabsrow {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  box-shadow: inset 0 -0.5px 0 var(--br-tabline);
}
.br-tabs {
  display: flex;
  flex: 1;
  gap: 20px;
  min-width: 0;
  overflow: hidden;
}
.br-tabs button {
  position: relative;
  flex: none;
  height: 40px;
  color: var(--as-muted);
  transition: color 0.15s ease;
}
.br-tabs button:hover {
  color: var(--as-ink);
}
.br-tabs button[aria-selected="true"] {
  color: var(--as-strong);
  font-weight: 500;
}
.br-tabs button[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 1.5px;
  border-radius: 1px;
  background: currentColor;
}
.br-tabsrow__end {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 6px;
}
.br-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-muted);
  transition: background-color 0.14s ease, color 0.14s ease;
}
.br-icon:hover,
.br-icon[aria-expanded="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.br-btn {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-weight: 500;
  white-space: nowrap;
  transition: box-shadow 0.14s ease;
}
.br-btn .iconify {
  color: var(--as-muted);
}
.br-btn:hover,
.br-btn[aria-expanded="true"] {
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.05);
}
:where(.dark, [data-theme="dark"]) .br-btn:hover,
:where(.dark, [data-theme="dark"]) .br-btn[aria-expanded="true"] {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4);
}
.br-count {
  display: grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  background: rgb(var(--br-acc) / 0.1);
  color: rgb(var(--br-acc));
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.br-num {
  font-variant-numeric: tabular-nums;
}
.br-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 28px;
}
.br-filters {
  display: flex;
  gap: 8px;
}
.br-seg {
  display: flex;
  gap: 2px;
}
.br-seg button {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  color: var(--as-muted);
  white-space: nowrap;
}
.br-seg button:hover {
  color: var(--as-ink);
}
.br-seg button[aria-checked="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
  font-weight: 500;
}
.br-seg--full button {
  flex: 1 1 0;
}

/* Card: map on the left, ranked list on the right */
.br-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  height: 636px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.br-map {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 14px;
}
.br-map__bar {
  position: relative;
  z-index: 3;
  display: flex;
  gap: 8px;
}
.br-map__stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.br-map__stage[data-zoomed] {
  mask-image: linear-gradient(90deg, #000 calc(100% - 48px), transparent);
}
.br-svg {
  position: absolute;
  inset: 8px 4px 28px;
  width: calc(100% - 8px);
  height: calc(100% - 36px);
}
.br-land {
  fill: var(--br-land);
  stroke: var(--as-card);
  stroke-width: 0.6px;
  vector-effect: non-scaling-stroke;
  transition: fill 0.26s ease, opacity 0.2s ease;
}
.br-land[data-has] {
  fill: rgb(var(--br-acc) / var(--v));
}
.br-svg:has([data-hot]) .br-land[data-has] {
  opacity: 0.55;
}
.br-svg:has([data-hot]) .br-land[data-hot] {
  opacity: 1;
  fill: rgb(var(--br-acc) / 0.9);
  stroke: rgb(var(--br-acc));
  stroke-width: 1.2px;
}
.br-map[data-state="loading"] .br-svg {
  animation: br-breathe 1.6s ease-in-out infinite;
}
@keyframes br-breathe {
  50% { opacity: 0.5; }
}
.br-map__empty {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
}
.br-legend {
  position: absolute;
  bottom: 14px;
  left: 18px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--as-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.br-legend i {
  width: 88px;
  height: 6px;
  border-radius: 3px;
  background: linear-gradient(90deg, rgb(var(--br-acc) / 0.18), rgb(var(--br-acc) / 0.8));
}
.br-map:not([data-shade]) .br-legend i {
  background: rgb(var(--br-acc) / 0.55);
}

/* Country card */
.br-tip {
  position: absolute;
  z-index: 2;
  width: 236px;
  padding: 10px 12px 8px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--br-tip-ring), 0 8px 24px -8px rgba(0, 0, 0, 0.18);
  pointer-events: none;
  transform: translate(18px, -50%);
  animation: br-in 0.14s ease both;
}
@keyframes br-in {
  from {
    opacity: 0;
  }
}
.br-tip[data-flip] {
  transform: translate(calc(-100% - 18px), -50%);
}
.br-tip__head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  box-shadow: inset 0 -0.5px 0 var(--as-line);
}
.br-tip__head b {
  flex: 1;
  color: var(--as-strong);
  font-weight: 500;
}
.br-tip__head span {
  color: var(--as-muted);
  font-size: 12px;
}
.br-tip dl {
  margin-top: 6px;
}
.br-tip dl div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
  color: var(--as-muted);
  font-size: 12px;
}
.br-tip dl div[data-on] {
  color: var(--as-ink);
}
.br-tip dl div[data-on] dd {
  color: var(--as-strong);
  font-weight: 500;
}
.br-tip dd {
  color: var(--as-ink);
}

/* Ranked list */
.br-side {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 14px 14px 6px;
  box-shadow: inset 0.5px 0 0 var(--br-tabline);
}
.br-list {
  flex: 1;
  min-height: 0;
  margin-top: 10px;
  overflow: auto;
  scrollbar-width: none;
}
.br-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  height: 40px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-ink);
  text-align: left;
  transition: background-color 0.12s ease;
}
li + li > .br-row,
li + li.br-row {
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.br-row[data-on] {
  background: var(--as-hover);
  box-shadow: none;
}
li:has(> .br-row[data-on]) + li > .br-row {
  box-shadow: none;
}
.br-row--head {
  position: sticky;
  top: 0;
  z-index: 1;
  height: 28px;
  background: var(--as-card);
  color: var(--as-muted);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.br-row__name {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.br-row__nums {
  display: flex;
  flex: none;
  gap: 12px;
}
.br-val {
  width: 44px;
  color: var(--as-strong);
  text-align: right;
}
.br-delta {
  width: 50px;
  text-align: right;
}
.br-delta[data-dir="up"] {
  color: var(--br-up);
}
.br-delta[data-dir="down"] {
  color: var(--br-down);
}
.br-list__empty {
  padding: 32px 8px;
}
/* Clear the shell's sidebar button */
.as-root[data-narrow] .br {
  padding-top: 56px;
}
@container (max-width: 639px) {
  .br-card {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto;
    height: auto;
  }
  /* Stacked, the map keeps its proportions */
  .br-map__stage {
    flex: none;
    height: calc(45.2cqw + 12px);
  }
  .br-side {
    box-shadow: inset 0 0.5px 0 var(--br-tabline);
  }
  .br-list {
    max-height: 360px;
  }
}
/* The original also stacks whenever the shell is narrow */
.as-root[data-narrow] .br-card {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto auto;
  height: auto;
}
.as-root[data-narrow] .br-map__stage {
  flex: none;
  height: calc(45.2cqw + 12px);
}
.as-root[data-narrow] .br-side {
  box-shadow: inset 0 0.5px 0 var(--br-tabline);
}
.as-root[data-narrow] .br-list {
  max-height: 360px;
}
@container (max-width: 533px) {
  .br-bar {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    height: auto;
  }
}
/* Phone widths: the actions get their own row above the tabs, filters share the width.
   The container's padding can't change here, so the children reach into it. */
@container (max-width: 482px) {
  .br {
    gap: 12px;
  }
  .br > * {
    margin-inline: -20px;
  }
  .br > header {
    margin-top: -4px;
  }
  .br-title {
    margin-bottom: 8px;
  }
  .br-tabsrow {
    flex-wrap: wrap;
    row-gap: 22px;
    height: auto;
    box-shadow: none;
  }
  .br-tabsrow__end {
    order: -1;
    justify-content: flex-end;
    width: 100%;
    padding-bottom: 0;
  }
  .br-tabs {
    flex-basis: 100%;
    box-shadow: inset 0 -0.5px 0 var(--br-tabline);
  }
  .br-filters {
    align-self: stretch;
  }
  .br-filters > * {
    flex: 1;
    min-width: 0;
  }
  .br-filters .br-btn {
    justify-content: center;
    width: 100%;
  }
  .br-bar {
    margin-top: -4px;
  }
  .br-map {
    padding: 10px;
  }
  .br .br-card .br-map__stage {
    height: calc(45.2cqw + 30px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .br-land,
  .br-btn,
  .br-icon,
  .br-row {
    transition: none;
  }
  .br-map[data-state="loading"] .br-svg,
  .br-tip {
    animation: none;
  }
}
</style>
