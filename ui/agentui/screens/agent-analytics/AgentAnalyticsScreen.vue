<script lang="ts">
import type { AanModel, AanProject, AanRange } from './usage'

export type { AanModel, AanProject, AanRange }

const TABS = ['Overview', 'Agents', 'Models', 'Runs', 'Tools'] as const
export type AanTab = typeof TABS[number] | 'Settings'

const NAV = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Model usage', icon: 'i-hugeicons-analytics-01' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle' },
  { label: 'Tools', icon: 'i-hugeicons-wrench-01' },
]

/** ←/→/Home/End over a row of buttons: focus and pick the next one */
function rove(e: KeyboardEvent, pick: (el: HTMLElement) => void) {
  const list = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')]
  const i = list.indexOf(document.activeElement as HTMLElement)
  const to = e.key === 'ArrowRight' ? (i + 1) % list.length : e.key === 'ArrowLeft' ? (i - 1 + list.length) % list.length : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1
  if (to < 0) return
  e.preventDefault()
  list[to]!.focus()
  pick(list[to]!)
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import TrendChart from '../../data-display/trend-chart/TrendChart.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { PROJECTS, RANGES, compact, dayLabels, money, pct, sampleModels, signed } from './usage'

const props = withDefaults(defineProps<{
  /** The project in the head; a click opens the switch to `projects` */
  project?: string
  projects?: AanProject[]
  /** The models over the period, or a function of the period. Left out: a sample that scales with the period */
  models?: AanModel[] | ((range: AanRange) => AanModel[])
  /** The last day of the period; the chart counts back from it */
  today?: Date
  /** Gray numbers, chart and rows */
  loading?: boolean
  /** No runs yet: dashes in the strip and a note in place of the chart */
  empty?: boolean
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
}>(), {
  project: 'Support Copilot',
  projects: () => PROJECTS,
  models: undefined,
  today: undefined,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})
const emit = defineEmits<{
  navigate: [label: string]
  tab: [tab: AanTab]
  range: [range: AanRange]
  export: [range: AanRange]
  project: [name: string]
  newProject: []
  /** The Runs and View all buttons */
  open: [what: 'runs' | 'models']
}>()

const range = ref<AanRange>('7d')
const models = computed(() => (typeof props.models === 'function' ? props.models(range.value) : props.models ?? sampleModels(range.value)))
const days = computed(() => Math.max(1, ...models.value.map(m => m.daily.length)))
const labels = ref<string[]>([])
// Dates come from the clock, so they are set on the client only
onMounted(() => {
  watch([days, () => props.today], () => (labels.value = dayLabels(days.value, props.today ?? new Date())), { immediate: true })
})
const chartLabels = computed(() => (labels.value.length === days.value ? labels.value : Array.from({ length: days.value }, (_, i) => (i === days.value - 1 ? 'Today' : ''))))

function pickRange(r: AanRange) {
  if (r === range.value) return
  range.value = r
  emit('range', r)
}

// Key figures
const totals = computed(() => {
  const ms = models.value
  const runs = ms.reduce((s, m) => s + m.runs, 0)
  const runsBefore = runs - ms.reduce((s, m) => s + m.change.runs, 0)
  const tokens = ms.reduce((s, m) => s + m.tokens, 0)
  const weight = (f: (m: AanModel) => number) => (runs ? ms.reduce((s, m) => s + f(m) * m.runs, 0) / runs : 0)
  const top = ms.reduce<AanModel | undefined>((best, m) => (!best || m.tokens > best.tokens ? m : best), undefined)
  return {
    runs,
    runsChange: runsBefore > 0 ? (runs - runsBefore) / runsBefore : 0,
    success: weight(m => m.success),
    successChange: weight(m => m.change.success ?? 0),
    tokens,
    tokensChange: ms.reduce((s, m) => s + m.change.tokens, 0),
    cost: ms.reduce((s, m) => s + m.cost, 0),
    top,
  }
})
const upDown = (n: number) => (n < 0 ? 'down' : 'up')

// Which lines show: all, a picked set from the legend, or one model picked from its row
const shown = ref<Set<string> | null>(null)
const hover = ref<string | null>(null)
watch(() => models.value.map(m => m.id).join(), () => {
  if (shown.value && ![...shown.value].every(id => models.value.some(m => m.id === id))) shown.value = null
})
const isShown = (id: string) => !shown.value || shown.value.has(id)
const solo = computed(() => (shown.value?.size === 1 ? [...shown.value][0]! : null))
function toggleLine(id: string) {
  const next = new Set(shown.value ?? models.value.map(m => m.id))
  if (next.has(id)) next.delete(id)
  else next.add(id)
  shown.value = next.size === models.value.length ? null : next
}
function soloLine(id: string) {
  shown.value = solo.value === id ? null : new Set([id])
}
const visible = computed(() => models.value.filter(m => isShown(m.id)))
const chartSeries = computed(() => visible.value.map(m => ({
  label: m.name,
  values: m.daily,
  color: m.color,
})))
const highlight = computed(() => (hover.value ? models.value.find(m => m.id === hover.value)?.name ?? null : null))
const chartTotal = computed(() => ({
  tokens: visible.value.reduce((s, m) => s + m.tokens, 0),
  change: visible.value.reduce((s, m) => s + m.change.tokens, 0),
}))
const maxRuns = computed(() => Math.max(1, ...models.value.map(m => m.runs)))
const maxTokens = computed(() => Math.max(1, ...models.value.map(m => m.tokens)))
const rowLabel = (m: AanModel) => `${m.name} by ${m.maker}: ${m.runs.toLocaleString('en-US')} runs, ${compact(m.tokens)} tokens, ${money(m.cost)}, ${pct(m.success)} succeeded, last used ${m.lastUsed}`

function onRowKey(e: KeyboardEvent, m: AanModel) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    soloLine(m.id)
    return
  }
  const rows = [...(e.currentTarget as HTMLElement).parentElement!.querySelectorAll<HTMLElement>('[data-row]')]
  const i = rows.indexOf(e.currentTarget as HTMLElement)
  const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : -1
  if (to < 0 || to >= rows.length || (e.key.startsWith('Arrow') && to === i)) return
  e.preventDefault()
  rows[to]!.focus()
}

// Tabs
const tab = ref<AanTab>('Models')
function pickTab(t: AanTab) {
  if (t !== 'Settings') tab.value = t
  emit('tab', t)
  if (t !== 'Models') showToast(t === 'Settings' ? 'Project settings open here' : `${t} opens here – this screen shows Models`)
}

// A short note on what a button would open, as in the original's preview
const toast = ref<{ n: number, text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined
function showToast(text: string) {
  toast.value = { n: (toast.value?.n ?? 0) + 1, text }
  clearTimeout(toastTimer)
  // Matches the length of the shell toast's animation
  toastTimer = setTimeout(() => (toast.value = null), 2200)
}
onBeforeUnmount(() => clearTimeout(toastTimer))

// The checked period's pill slides; until it is measured the button paints its own
const segEl = useTemplateRef<HTMLElement>('segEl')
const segFill = ref<{ x: number, w: number } | null>(null)
function measureSeg() {
  const b = segEl.value?.querySelector<HTMLElement>('[aria-checked="true"]')
  segFill.value = b ? { x: b.offsetLeft, w: b.offsetWidth } : null
}

// Project switch, drawn in place so it scales with the screen
const project = ref(props.project)
watch(() => props.project, p => (project.value = p))
const menuOpen = ref(false)
const menuAnchor = useTemplateRef<HTMLElement>('menuAnchor')
const menuItems = () => [...(menuAnchor.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
async function openMenu() {
  menuOpen.value = true
  await nextTick()
  ;(menuItems().find(el => el.getAttribute('aria-checked') === 'true') ?? menuItems()[0])?.focus()
}
function closeMenu(focus = true) {
  menuOpen.value = false
  if (focus) menuAnchor.value?.querySelector<HTMLElement>('button')?.focus()
}
function pickProject(name: string) {
  project.value = name
  emit('project', name)
  closeMenu()
}
function onMenuKey(e: KeyboardEvent) {
  const items = menuItems()
  const i = items.indexOf(document.activeElement as HTMLElement)
  const to = e.key === 'ArrowDown' ? (i + 1) % items.length : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
  if (to >= 0) {
    e.preventDefault()
    items[to]?.focus()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    closeMenu()
  }
  else if (e.key === 'Tab') closeMenu(false)
}
function onPointer(e: PointerEvent) {
  if (menuOpen.value && !menuAnchor.value?.contains(e.target as Node)) closeMenu(false)
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointer)
  watch([segEl, range], measureSeg, { flush: 'post', immediate: true })
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointer))

// The original's phone layout follows the shell's width (600px and below)
const root = useTemplateRef<HTMLElement>('root')
const phone = ref(false)
let shellRo: ResizeObserver | undefined
onMounted(() => {
  const shell = root.value?.closest('.as-root')
  if (!shell) return
  shellRo = new ResizeObserver(([e]) => (phone.value = !!e && e.contentRect.width <= 600))
  shellRo.observe(shell)
})
onBeforeUnmount(() => shellRo?.disconnect())
</script>

<template>
  <AppShell active="Model usage" :workspace="workspace" :user="user" :nav="NAV" @navigate="emit('navigate', $event)">
    <div ref="root" class="aan" :aria-busy="loading || undefined" :data-phone="phone || undefined">
      <header>
        <span ref="menuAnchor" class="relative flex">
          <button
            type="button"
            class="aan-project"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            @click="menuOpen ? closeMenu() : openMenu()"
          >
            <h1 class="truncate" :title="project">{{ project }}</h1>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0" />
          </button>
          <div v-if="menuOpen" class="aan-menu" role="menu" aria-label="Projects" @keydown="onMenuKey">
              <button
                v-for="p in projects"
                :key="p.name"
                type="button"
                role="menuitemradio"
                tabindex="-1"
                class="aan-menu__item"
                :aria-checked="p.name === project"
                @click="pickProject(p.name)"
              >
                <UIcon name="i-hugeicons-dashboard-square-01" class="aan-menu__icon" />
                <span class="grid min-w-0 flex-1 gap-px">
                  <span class="block truncate" :title="p.name">{{ p.name }}</span>
                  <span v-if="p.sub" class="block truncate text-xs/4 text-(--as-muted)">{{ p.sub }}</span>
                </span>
                <svg v-if="p.name === project" class="aan-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 14 8.5 17.5 19 6.5" pathLength="1" /></svg>
              </button>
              <span class="aan-menu__sep" role="separator" />
              <button type="button" role="menuitem" tabindex="-1" class="aan-menu__item" @click="emit('newProject'); closeMenu()">
                <UIcon name="i-hugeicons-add-01" class="aan-menu__icon" />
                New project
              </button>
            </div>
        </span>
        <div class="aan-tabsrow">
          <div class="aan-tabs" role="tablist" :aria-label="`${project} analytics`" @keydown="rove($event, el => pickTab(el.textContent!.trim() as AanTab))">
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
          <button type="button" class="aan-link" @click="pickTab('Settings')">
            <UIcon name="i-hugeicons-settings-02" class="size-[15px]" />
            Settings
          </button>
        </div>
      </header>

      <div class="aan-bar">
        <div ref="segEl" class="aan-seg" role="radiogroup" aria-label="Period" :data-fill="segFill ? '' : undefined" @keydown="rove($event, el => pickRange(el.dataset.value as AanRange))">
          <button
            v-for="r in RANGES"
            :key="r.value"
            type="button"
            role="radio"
            :data-value="r.value"
            :aria-checked="range === r.value"
            :tabindex="range === r.value ? 0 : -1"
            @click="pickRange(r.value)"
          >
            {{ r.label }}
          </button>
          <span v-if="segFill" class="aan-seg__fill" :style="{ width: `${segFill.w}px`, transform: `translateX(${segFill.x}px)` }" aria-hidden="true" />
        </div>
        <span class="flex-1" />
        <button type="button" class="aan-btn" @click="emit('export', range); showToast('model-usage.csv downloaded')">
          <UIcon name="i-hugeicons-download-04" class="size-[15px]" />
          Export
        </button>
        <button type="button" class="aan-btn" @click="emit('open', 'runs'); showToast('All runs open here')">
          Runs
          <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5" />
        </button>
      </div>

      <section class="aan-kpis" aria-label="This period in numbers">
        <div class="aan-kpi" :title="!loading && !empty ? totals.runs.toLocaleString('en-US') : undefined">
          <span class="aan-kpi__label">Agent runs<UIcon name="i-hugeicons-repeat" /></span>
          <Skeleton v-if="loading" :width="96" :height="12" :radius="6" class="my-[5px]" />
          <span v-else class="aan-kpi__value">
            <b>{{ empty ? '–' : compact(totals.runs) }}</b>
            <span v-if="!empty" class="aan-delta" :data-dir="upDown(totals.runsChange)">{{ signed(Math.round(totals.runsChange * 100), String) }}%</span>
          </span>
        </div>
        <div class="aan-kpi">
          <span class="aan-kpi__label">Success rate<UIcon name="i-hugeicons-checkmark-circle-02" /></span>
          <Skeleton v-if="loading" :width="96" :height="12" :radius="6" class="my-[5px]" />
          <span v-else class="aan-kpi__value">
            <b>{{ empty ? '–' : pct(totals.success) }}</b>
            <span v-if="!empty" class="aan-delta" :data-dir="upDown(totals.successChange)">{{ signed(totals.successChange, n => n.toFixed(1)) }}%</span>
          </span>
        </div>
        <div class="aan-kpi" :title="!loading && !empty ? `${totals.tokens.toLocaleString('en-US', { maximumFractionDigits: 0 })} tokens · ${money(totals.cost)}` : undefined">
          <span class="aan-kpi__label">Tokens used<UIcon name="i-hugeicons-coins-01" /></span>
          <Skeleton v-if="loading" :width="96" :height="12" :radius="6" class="my-[5px]" />
          <span v-else class="aan-kpi__value">
            <b>{{ empty ? '–' : compact(totals.tokens) }}</b>
            <span v-if="!empty" class="aan-delta" :data-dir="upDown(totals.tokensChange)">{{ signed(totals.tokensChange) }}</span>
          </span>
        </div>
        <div class="aan-kpi">
          <span class="aan-kpi__label">Most used model<UIcon name="i-hugeicons-ai-brain-01" /></span>
          <Skeleton v-if="loading" :width="96" :height="12" :radius="6" class="my-[5px]" />
          <span v-else class="aan-kpi__value">
            <b v-if="empty || !totals.top">–</b>
            <b v-else class="flex min-w-0 items-center gap-2">
              <UIcon v-if="totals.top.logo" :name="totals.top.logo" class="aan-logo" />
              <span class="truncate" :title="totals.top.name">{{ totals.top.name }}</span>
            </b>
          </span>
        </div>
      </section>

      <section class="aan-card" aria-label="Tokens by model">
        <header class="aan-card__head">
          <div class="min-w-0">
            <h2>Tokens by model</h2>
            <Skeleton v-if="loading" :width="120" :height="16" :radius="6" class="mt-1" />
            <p v-else-if="!empty" class="aan-total">
              <b>{{ Math.round(chartTotal.tokens).toLocaleString('en-US') }}</b>
              <span class="aan-delta" :data-dir="upDown(chartTotal.change)">{{ signed(chartTotal.change) }}</span>
            </p>
          </div>
          <button type="button" class="aan-btn" @click="emit('open', 'models'); showToast('Every model\'s usage opens here')">
            View all
            <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5" />
          </button>
        </header>

        <div v-if="loading" class="px-5 pt-[22px] pb-2">
          <Skeleton :height="260" :radius="6" />
        </div>
        <div v-else-if="empty" class="aan-empty">
          <EmptyState
            bare
            icon="i-hugeicons-analytics-01"
            title="No runs yet"
            text="Once this project's agents run, the tokens each model uses show up here day by day."
          />
        </div>
        <template v-else>
          <div class="aan-legend" role="group" aria-label="Show models">
            <button
              v-for="m in models"
              :key="m.id"
              type="button"
              :aria-pressed="isShown(m.id)"
              :style="{ '--c': m.color }"
              @click="toggleLine(m.id)"
              @pointerenter="hover = m.id"
              @pointerleave="hover = null"
              @focus="hover = m.id"
              @blur="hover = null"
            >
              <i aria-hidden="true" />
              <span class="truncate">{{ m.name }}</span>
            </button>
          </div>
          <div class="aan-chart">
            <TrendChart
              variant="area"
              label="Tokens by model, per day"
              :labels="chartLabels"
              :series="chartSeries"
              :format="compact"
              :height="280"
              :fill="{ opacity: 0.12, fade: 0.55 }"
              :steps="[1, 2.5, 5, 10]"
              :highlight="highlight"
              axis
              empty-text="No model shown"
            />
          </div>
        </template>

        <div v-if="!empty" class="aan-table" role="table" aria-label="Models">
          <div class="aan-row aan-row--head" role="row">
            <span role="columnheader">Model</span>
            <span role="columnheader">Runs</span>
            <span role="columnheader">Tokens</span>
            <span role="columnheader" data-num>Cost</span>
            <span role="columnheader" data-num>Success</span>
            <span role="columnheader">Last used</span>
          </div>
          <template v-if="loading">
            <div v-for="i in 5" :key="i" class="aan-row" role="row">
              <span class="flex items-center gap-2"><Skeleton :width="16" :height="16" :radius="4" /><Skeleton :width="[120, 96, 84, 110, 72][i - 1]" :height="8" :radius="4" /></span>
              <Skeleton :width="110" :height="8" :radius="4" />
              <Skeleton :width="110" :height="8" :radius="4" />
              <Skeleton :width="44" :height="8" :radius="4" />
              <Skeleton :width="40" :height="8" :radius="4" />
              <Skeleton :width="70" :height="8" :radius="4" />
            </div>
          </template>
          <div
            v-for="m in loading ? [] : models"
            :key="m.id"
            class="aan-row"
            role="row"
            tabindex="0"
            data-row
            :aria-label="rowLabel(m)"
            :data-solo="solo === m.id || undefined"
            :data-off="!isShown(m.id) || undefined"
            :style="{ '--c': m.color }"
            @click="soloLine(m.id)"
            @keydown="onRowKey($event, m)"
            @pointerenter="hover = m.id"
            @pointerleave="hover = null"
          >
            <span class="aan-cell-model" role="cell">
              <UIcon v-if="m.logo" :name="m.logo" class="aan-logo" />
              <b class="truncate" :title="m.name">{{ m.name }}</b>
              <small class="truncate">{{ m.maker }}</small>
            </span>
            <span class="aan-cell-bar" role="cell">
              <span class="aan-num">{{ compact(m.runs) }} <em :data-dir="upDown(m.change.runs)">{{ signed(m.change.runs) }}</em></span>
              <span class="aan-meter" aria-hidden="true"><i :style="{ width: `${(m.runs / maxRuns) * 100}%` }" /></span>
            </span>
            <span class="aan-cell-bar" role="cell">
              <span class="aan-num">{{ compact(m.tokens) }} <em :data-dir="upDown(m.change.tokens)">{{ signed(m.change.tokens) }}</em></span>
              <span class="aan-meter" aria-hidden="true"><i :style="{ width: `${(m.tokens / maxTokens) * 100}%` }" /></span>
            </span>
            <span class="aan-num" role="cell" data-num>{{ money(m.cost) }}</span>
            <span class="aan-num" role="cell" data-num>{{ pct(m.success) }}</span>
            <span class="aan-last truncate" role="cell" :title="m.lastUsed">{{ m.lastUsed }}</span>
          </div>
        </div>
      </section>
    </div>
    <template #overlay>
      <ShellToast v-if="toast" :key="toast.n">{{ toast.text }}</ShellToast>
    </template>
  </AppShell>
</template>

<style>
.aan {
  --aan-up: #12a150;
  --aan-down: #e5484d;
  --aan-tabline: rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 28px 28px;
  container-type: inline-size;
}
:where(.dark, [data-theme="dark"]) .aan {
  --aan-up: #3dd68c;
  --aan-down: #ff6369;
  --aan-tabline: rgba(255, 255, 255, 0.14);
}
.aan-project {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 28px;
  margin: 0 0 4px -6px;
  padding: 2px 6px;
  border-radius: 6px;
  color: var(--as-muted);
  transition: background-color 0.14s ease, color 0.12s ease;
}
.aan-project[aria-expanded="true"] {
  color: var(--as-ink);
}
.aan-project:hover,
.aan-project[aria-expanded="true"] {
  background: var(--as-chip);
}
.aan-project h1 {
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
  line-height: 24px;
}
.aan-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  display: grid;
  min-width: 190px;
  padding: 4px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 12px 32px -8px rgba(0, 0, 0, 0.18);
  transform-origin: top left;
  animation: aan-pop 220ms var(--as-ease) both;
}
:where(.dark, [data-theme="dark"]) .aan-menu {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
}
.aan-menu__item {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 32px;
  padding: 6px 10px;
  border-radius: 8px;
  line-height: 20px;
  color: var(--as-ink);
  text-align: left;
  outline: none;
}
.aan-menu__item:hover,
.aan-menu__item:focus {
  background: var(--as-chip);
}
.aan-menu__icon {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--as-muted);
}
.aan-menu__sep {
  height: 1px;
  margin: 6px;
  background: var(--as-line-strong);
}
.aan-tick {
  flex: none;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  animation: aan-tick 280ms var(--as-ease) 40ms both;
}
@keyframes aan-pop {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(-4px);
  }
}
@keyframes aan-tick {
  from {
    stroke-dashoffset: 1;
  }
}
.aan-tabsrow {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  box-shadow: inset 0 -0.5px 0 var(--aan-tabline);
}
.aan-tabs {
  display: flex;
  flex: 1;
  gap: 20px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.aan-tabs button {
  position: relative;
  flex: none;
  height: 40px;
  white-space: nowrap;
  color: var(--as-muted);
  outline: none;
  transition: color 0.14s ease;
}
.aan-tabs button:hover {
  color: var(--as-ink);
}
.aan-tabs button[aria-selected="true"] {
  color: var(--as-strong);
  font-weight: 500;
}
.aan-tabs button[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 1.5px;
  border-radius: 1px;
  background: currentColor;
}
.aan-link {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-muted);
}
.aan-link:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.aan-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}
.aan-seg {
  position: relative;
  display: flex;
  gap: 2px;
}
.aan-seg button {
  position: relative;
  z-index: 1;
  height: 28px;
  white-space: nowrap;
  padding: 0 10px;
  border-radius: 6px;
  color: var(--as-muted);
  outline: none;
  transition: color 0.2s ease;
}
.aan-seg[data-fill] button[aria-checked="true"] {
  background: none;
}
.aan-seg__fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 28px;
  border-radius: 6px;
  background: var(--as-chip);
  transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), width 0.38s cubic-bezier(0.32, 0.72, 0, 1);
}
.aan-seg button:hover {
  color: var(--as-ink);
}
.aan-seg button[aria-checked="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
  font-weight: 500;
}
.aan-btn {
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
}
.aan-btn .iconify {
  color: var(--as-muted);
}
.aan-btn:hover {
  background: color-mix(in srgb, var(--as-card), var(--as-ink) 3%);
}
.aan-kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 4px;
}
.aan-kpi,
.aan-card {
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.aan-kpi {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 12px 14px;
}
.aan-kpi__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.aan-kpi__label .iconify {
  width: 14px;
  height: 14px;
}
.aan-kpi__value,
.aan-total {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}
.aan-kpi__value b,
.aan-total b {
  overflow: hidden;
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
  line-height: 22px;
  font-variant-numeric: tabular-nums;
}
.aan-delta {
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.aan-delta[data-dir="up"],
.aan em[data-dir="up"] {
  color: var(--aan-up);
}
.aan-delta[data-dir="down"],
.aan em[data-dir="down"] {
  color: var(--aan-down);
}
.aan-logo {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--as-strong);
}
.aan-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 14px 0 16px;
}
.aan-card__head h2 {
  color: var(--as-ink);
  font-weight: 500;
  line-height: 20px;
}
.aan-total {
  margin-top: 2px;
}
.aan-empty {
  padding: 48px 0 62px;
}
.aan-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 10px 12px 0;
}
.aan-legend button {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 24px;
  padding: 0 4px;
  border-radius: 5px;
  color: var(--as-text);
  font-size: 12px;
  transition: opacity 0.16s;
}
.aan-legend button:hover {
  background: var(--as-hover);
}
.aan-legend i {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--c);
}
.aan-legend button[aria-pressed="false"] {
  opacity: 0.4;
}
.aan-legend button[aria-pressed="false"] i {
  background: transparent;
  box-shadow: inset 0 0 0 1.5px var(--c);
}
.aan-chart {
  padding: 8px 16px 4px 8px;
}
.aan-table {
  padding: 8px 12px 10px;
  font-variant-numeric: tabular-nums;
}
.aan-row {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) 76px 76px 110px;
  align-items: center;
  gap: 20px;
  height: 44px;
  padding: 0 8px;
  border-radius: 6px;
  box-shadow: inset 0 0.5px 0 var(--as-line);
  color: var(--as-ink);
  outline: none;
  transition: background-color 0.12s ease, opacity 0.2s ease;
}
.aan-row--head {
  height: 32px;
  box-shadow: none;
  color: var(--as-muted);
  font-size: 12px;
}
.aan-row [data-num] {
  text-align: right;
}
.aan-row[data-row] {
  cursor: pointer;
}
.aan-row[data-row]:hover,
.aan-row[data-solo] {
  background: var(--as-hover);
}
.aan-row[data-off] {
  opacity: 0.45;
}
.aan-cell-model {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.aan-cell-model b {
  color: var(--as-strong);
  font-weight: 500;
}
.aan-cell-model small {
  color: var(--as-muted);
  font-size: 12px;
}
.aan-cell-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.aan-num {
  flex: none;
  min-width: 74px;
  white-space: nowrap;
}
.aan-num em {
  font-size: 12px;
  font-style: normal;
}
.aan-meter {
  flex: 1;
  max-width: 120px;
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--as-chip);
}
.aan-meter i {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--c);
  opacity: 0.75;
  transition: width 0.6s var(--as-ease);
}
.aan-last {
  color: var(--as-muted);
}
@container (max-width: 766px) {
  .aan-row {
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) 70px;
  }
  .aan-row > :nth-child(n + 5) {
    display: none;
  }
}
/* Narrow shell: room for the open-sidebar button on top, two KPIs a row, four columns */
.as-root[data-narrow] .aan {
  padding-top: 56px;
}
.as-root[data-narrow] .aan-kpis {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.as-root[data-narrow] .aan-row {
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) 70px;
}
.as-root[data-narrow] .aan-row > :nth-child(n + 5) {
  display: none;
}
.as-root[data-narrow] .aan[data-phone] {
  gap: 12px;
  padding: 52px 12px 20px;
}
.as-root[data-narrow] .aan[data-phone] .aan-chart {
  padding: 8px 4px 4px 0;
}
.as-root[data-narrow] .aan[data-phone] .aan-row {
  grid-template-columns: minmax(0, 1fr) auto auto;
}
.as-root[data-narrow] .aan[data-phone] .aan-row > :nth-child(n + 4) {
  display: none;
}
@media (prefers-reduced-motion: reduce) {
  .aan-meter i,
  .aan-seg__fill {
    transition: none;
  }
  .aan-menu,
  .aan-tick {
    animation: none;
  }
}
</style>
