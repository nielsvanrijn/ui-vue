<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 5 },
  { label: 'Tasks', icon: 'i-hugeicons-left-to-right-list-bullet' },
  { label: 'Memory', icon: 'i-hugeicons-brain-02' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Schedules', icon: 'i-hugeicons-calendar-03' },
    { label: 'Activity', icon: 'i-hugeicons-task-01' },
    { label: 'Usage', icon: 'i-hugeicons-analytics-01' },
    { label: 'Permissions', icon: 'i-hugeicons-shield-01' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]
const LEVELS = ['allow', 'ask', 'never'] as const
</script>

<script setup lang="ts">
import { computed, h, markRaw, nextTick, ref, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea, type ShellUser, type WorkAreaTab } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import LevelChoice from './LevelChoice.vue'
import AppMark from './AppMark.vue'
import {
  DEFAULT_LABELS, KIND_ICON, PRESET_ICON, PRESETS, presetLevel, SAMPLE_APPS,
  type PermissionApp, type PermissionKind, type PermissionLabels, type PermissionLevel, type PermissionPreset, type PermissionRule,
} from './permissions'

const props = withDefaults(defineProps<{
  apps?: PermissionApp[]
  rules: PermissionRule[]
  defaultApp?: string | null
  labels?: PermissionLabels
  workspace?: string
  user?: ShellUser
  loading?: boolean
  empty?: boolean
  /** Called with Connect app in the empty list; navigates to "Integrations" without it */
  onConnect?: () => void
  active?: string
}>(), { apps: () => SAMPLE_APPS, defaultApp: 'stripe', active: 'Permissions' })

const emit = defineEmits<{
  change: [rule: PermissionRule]
  preset: [preset: PermissionPreset]
  select: [appId: string]
  navigate: [label: string]
}>()

const L = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const levelLabels = computed(() => ({ allow: L.value.allow, ask: L.value.ask, never: L.value.never, mixed: L.value.mixed }))

// Local copy so every choice shows at once; a new rules prop replaces it
const rules = ref<PermissionRule[]>(props.rules.map(r => ({ ...r, defaultLevel: r.defaultLevel ?? r.level })))
watch(() => props.rules, (v) => { rules.value = v.map(r => ({ ...r, defaultLevel: r.defaultLevel ?? r.level })) })

const apps = computed(() => (props.empty ? [] : props.apps))
const live = ref('')

function counts(list: PermissionRule[]) {
  const c = { allow: 0, ask: 0, never: 0 }
  for (const r of list) c[r.level]++
  return c
}
const total = computed(() => counts(rules.value.filter(r => apps.value.some(a => a.id === r.app))))
const totalN = computed(() => total.value.allow + total.value.ask + total.value.never || 1)
const appRules = (id: string) => rules.value.filter(r => r.app === id)
const redLines = computed(() => rules.value.filter(r => r.locked && apps.value.some(a => a.id === r.app)))
const appOf = (id: string) => props.apps.find(a => a.id === id)

function summary(c: { allow: number, ask: number, never: number }) {
  const parts: string[] = []
  if (c.allow) parts.push(`${c.allow} on its own`)
  if (c.ask) parts.push(`asks before ${c.ask}`)
  if (c.never) parts.push(`never ${c.never}`)
  return parts.join(' · ') || 'Nothing yet'
}

// The preset that fits best: the one most rules already follow
const preset = computed<PermissionPreset>(() => {
  let best: PermissionPreset = 'balanced'
  let score = -1
  for (const p of PRESETS) {
    const s = rules.value.filter(r => !r.locked && presetLevel(r, p) === r.level).length
    if (s > score) {
      score = s
      best = p
    }
  }
  return best
})

function set(changed: PermissionRule[], message: string) {
  if (!changed.length) return
  const byId = new Map(changed.map(r => [r.id, r]))
  rules.value = rules.value.map(r => byId.get(r.id) ?? r)
  changed.forEach(r => emit('change', r))
  live.value = message
}
function pickPreset(p: PermissionPreset) {
  const moved = rules.value.filter(r => presetLevel(r, p) !== r.level).map(r => ({ ...r, level: presetLevel(r, p) }))
  set(moved, '')
  const c = counts(rules.value)
  live.value = `${L.value[p]}: ${c.allow} on its own, asks before ${c.ask}, never ${c.never}`
  emit('preset', p)
}
function pickRule(r: PermissionRule, level: PermissionLevel) {
  if (r.locked && level === 'allow') return
  set([{ ...r, level }], `${r.action}: ${levelLabels.value[level]}`)
}
function pickGroup(list: PermissionRule[], level: PermissionLevel, name: string) {
  const moved = list.filter(r => r.level !== level && !(r.locked && level === 'allow')).map(r => ({ ...r, level }))
  set(moved, `${name}: ${levelLabels.value[level]}`)
}

// Presets as one radiogroup: arrows pick
const presetEls = ref<HTMLElement[]>([])
function onPresetKey(e: KeyboardEvent) {
  const d = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0
  if (!d) return
  e.preventDefault()
  const i = (PRESETS.indexOf(preset.value) + d + PRESETS.length) % PRESETS.length
  pickPreset(PRESETS[i]!)
  nextTick(() => presetEls.value[i]?.focus())
}

// The open app on the right
const openId = ref<string | null>(props.defaultApp)
const current = computed(() => apps.value.find(a => a.id === openId.value) ?? null)
const tab: WorkAreaTab = { id: 'app', title: 'App', icon: 'i-hugeicons-dashboard-square-02' }
const wa = useWorkArea({ tabs: [tab], newTab: false }, !!props.defaultApp)
watch(current, (a) => {
  tab.title = a?.name ?? 'App'
  // The app's own 16px tile, as on the original's tab
  tab.icon = a ? markRaw(() => h(AppMark, { app: a, size: 16 })) : 'i-hugeicons-dashboard-square-02'
  for (const t of wa.tabs.value) {
    if (t.id === 'app') {
      t.title = tab.title
      t.icon = tab.icon
    }
  }
}, { immediate: true })
function openApp(a: PermissionApp) {
  openId.value = a.id
  wa.show('app')
  emit('select', a.id)
}

const GROUP_KINDS: PermissionKind[] = ['read', 'write', 'risky']
const groupLabel = (k: PermissionKind) => (k === 'read' ? L.value.reads : k === 'write' ? L.value.changes : L.value.care)
const groups = computed(() => {
  if (!current.value) return []
  const list = appRules(current.value.id)
  return GROUP_KINDS.map(k => ({ kind: k, label: groupLabel(k), rules: list.filter(r => (r.kind ?? 'write') === k) })).filter(g => g.rules.length)
})
const groupLevel = (list: PermissionRule[]): PermissionLevel | 'mixed' => (list.every(r => r.level === list[0]!.level) ? list[0]!.level : 'mixed')
const lately = computed(() => (current.value ? appRules(current.value.id).flatMap(r => (r.recent ?? []).map(e => ({ ...e, action: r.action }))) : []))

// Limit field: Enter saves, Esc puts the old amount back
const drafts = ref<Record<string, string>>({})
function limitText(r: PermissionRule) {
  return drafts.value[r.id] ?? String(r.limit?.value ?? '')
}
function saveLimit(r: PermissionRule) {
  const raw = drafts.value[r.id]
  if (raw == null || !r.limit) return
  const value = Math.max(0, Number(raw.replace(/[^\d.]/g, '')) || 0)
  const { [r.id]: _, ...rest } = drafts.value
  drafts.value = rest
  if (value !== r.limit.value) set([{ ...r, limit: { ...r.limit, value } }], `${r.action}: on its own up to ${value} ${r.limit.unit}`)
}
function onLimitKey(e: KeyboardEvent, r: PermissionRule) {
  if (e.key === 'Enter') {
    e.preventDefault()
    saveLimit(r)
    ;(e.target as HTMLInputElement).blur()
  }
  else if (e.key === 'Escape') {
    e.stopPropagation()
    const { [r.id]: _, ...rest } = drafts.value
    drafts.value = rest
    ;(e.target as HTMLInputElement).blur()
  }
}
function connect() {
  if (props.onConnect) props.onConnect()
  else emit('navigate', 'Integrations')
}
const appLabel = (a: PermissionApp) => `${a.name}${a.account ? `, ${a.account}` : ''}: ${summary(counts(appRules(a.id)))}`
const OUTCOME = { done: 'Done', approved: 'Approved', declined: 'Declined', blocked: 'Blocked' } as const
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="App"
    :panel-width="{ default: 400, min: 320, max: 540 }"
    :header="true"
    @navigate="emit('navigate', $event)"
  >
    <template #header-title>
      <h1 class="text-(--as-ink)">
        {{ L.permissions }}
      </h1>
    </template>
    <template #header-actions>
      <span />
    </template>

    <!-- Narrow page: tighter padding, the three levels stacked, apps without their summary -->
    <div class="@container">
    <div class="apm mx-auto grid max-w-[680px] gap-6 px-4 pt-4 pb-10 @min-[621px]:gap-7 @min-[621px]:px-6 @min-[621px]:pt-6 @min-[621px]:pb-12">
      <p class="-mb-2 leading-5 text-(--as-muted)">
        {{ L.intro }}
      </p>

      <section class="grid gap-2" aria-labelledby="apm-autonomy">
        <h2 id="apm-autonomy" class="text-xs/4 font-medium text-(--as-muted)">
          {{ L.autonomy }}
        </h2>
        <div class="apm-card rounded-[10px] p-1.5">
          <div class="apm-tiles relative grid grid-cols-1 gap-0.5 rounded-[9px] p-[3px] @min-[621px]:grid-cols-3" role="radiogroup" aria-labelledby="apm-autonomy" @keydown="onPresetKey">
            <span
              class="apm-thumb pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] hidden w-[calc((100%-10px)/3)] rounded-[7px] @min-[621px]:block"
              :style="{ transform: `translateX(calc(${PRESETS.indexOf(preset)} * (100% + 2px)))` }"
              aria-hidden="true"
            />
            <button
              v-for="p in PRESETS"
              :key="p"
              :ref="el => { if (el) presetEls[PRESETS.indexOf(p)] = el as HTMLElement }"
              type="button"
              role="radio"
              class="apm-tile apm-ring relative grid content-start gap-1 rounded-[7px] px-2.5 py-2 text-left @min-[621px]:px-3 @min-[621px]:pt-2.5 @min-[621px]:pb-3"
              :aria-checked="preset === p"
              :tabindex="preset === p ? 0 : -1"
              @click="pickPreset(p)"
            >
              <span class="flex items-center gap-2">
                <UIcon :name="PRESET_ICON[p]" class="size-4 shrink-0" :class="preset === p ? 'text-(--apm-allow)' : 'text-(--as-faint)'" />
                <span class="apm-tile-name leading-5 font-medium" :class="preset === p ? 'text-(--as-ink)' : 'text-(--as-text)'">{{ L[p] }}</span>
              </span>
              <span class="pl-6 text-xs/4 text-(--as-muted)">{{ L[`${p}Text` as 'cautiousText'] }}</span>
            </button>
          </div>
          <div class="mt-1.5 grid gap-2.5 px-2 pt-3 pb-2 shadow-[inset_0_0.5px_0_var(--as-line)]">
            <p class="leading-5 text-(--as-muted)">
              Does <b class="font-medium text-(--as-ink) tabular-nums">{{ total.allow }}</b> things on its own <span class="text-(--as-faint)">·</span> asks before <b class="font-medium text-(--as-ink) tabular-nums">{{ total.ask }}</b> <span class="text-(--as-faint)">·</span> never does <b class="font-medium text-(--as-ink) tabular-nums">{{ total.never }}</b>
            </p>
            <div class="flex h-1 gap-0.5" aria-hidden="true">
              <span v-for="l in LEVELS" :key="l" class="apm-seg rounded-[2px]" :data-level="l" :style="{ flexGrow: total[l] / totalN, flexBasis: 0 }" />
            </div>
          </div>
        </div>
      </section>

      <section class="grid gap-2" aria-labelledby="apm-apps">
        <h2 id="apm-apps" class="flex items-center gap-1.5 text-xs/4 font-medium text-(--as-muted)">
          {{ L.apps }}<span class="text-(--as-faint) tabular-nums">{{ apps.length || '' }}</span>
        </h2>
        <ul v-if="loading" class="apm-card grid rounded-[10px] p-1" aria-busy="true">
          <li v-for="i in 5" :key="i" class="flex h-[52px] items-center gap-3 px-2.5">
            <Skeleton :width="28" :height="28" :radius="7" />
            <span class="grid flex-1 gap-1.5"><Skeleton :width="90" :height="10" /><Skeleton :width="130" :height="8" /></span>
            <Skeleton :width="180" :height="8" />
          </li>
        </ul>
        <div v-else-if="!apps.length" class="apm-card rounded-[10px] p-6">
          <EmptyState bare icon="i-hugeicons-plug-01" title="No apps connected" text="Connect an app and what your agent may do there shows up here, action by action.">
            <template #action>
              <UButton label="Connect app" color="neutral" size="sm" @click="connect" />
            </template>
          </EmptyState>
        </div>
        <ul v-else class="apm-card grid rounded-[10px] p-1">
          <li v-for="(a, i) in apps" :key="a.id">
            <button
              type="button"
              class="apm-app apm-ring flex h-[52px] w-full items-center gap-3 rounded-[7px] px-2.5 text-left"
              :class="i > 0 && 'apm-sep'"
              :aria-label="appLabel(a)"
              :aria-current="openId === a.id || undefined"
              @click="openApp(a)"
            >
              <AppMark :app="a" :size="28" />
              <span class="grid w-[200px] min-w-0 @max-[620px]:w-auto @max-[620px]:flex-1">
                <span class="truncate leading-5 font-medium text-(--as-ink)" dir="auto" :title="a.name">{{ a.name }}</span>
                <span v-if="a.account" class="truncate text-xs/4 text-(--as-faint)" dir="auto" :title="a.account">{{ a.account }}</span>
              </span>
              <span class="flex min-w-0 flex-1 items-center justify-end gap-2.5 @max-[620px]:flex-none">
                <span class="flex h-1 w-9 shrink-0 gap-0.5" aria-hidden="true">
                  <template v-for="l in LEVELS" :key="l">
                    <span v-if="counts(appRules(a.id))[l]" class="apm-seg rounded-[2px]" :data-level="l" :style="{ flexGrow: counts(appRules(a.id))[l], flexBasis: 0 }" />
                  </template>
                </span>
                <span class="apm-words truncate text-xs text-(--as-muted) @max-[620px]:hidden">{{ summary(counts(appRules(a.id))) }}</span>
              </span>
              <UIcon name="i-hugeicons-arrow-right-01" class="size-3 shrink-0 text-(--as-faint)" />
            </button>
          </li>
        </ul>
      </section>

      <section v-if="loading || redLines.length" class="grid gap-2" aria-labelledby="apm-red">
        <h2 id="apm-red" class="flex items-center gap-1.5 text-xs/4 font-medium text-(--as-muted)">
          <UIcon name="i-hugeicons-unavailable" class="size-3.5" />{{ L.locked }}
        </h2>
        <p class="-mt-1 mb-0.5 text-xs/4 text-(--as-faint)">
          {{ L.lockedNote }}
        </p>
        <ul v-if="loading" class="apm-card grid rounded-[10px] px-1 py-0.5" aria-busy="true">
          <li v-for="i in 3" :key="i" class="flex h-12 items-center gap-2.5 px-2">
            <Skeleton :width="22" :height="22" :radius="7" /><span class="flex-1"><Skeleton :width="140" :height="10" /></span><Skeleton :width="60" :height="10" />
          </li>
        </ul>
        <ul v-else class="apm-card grid rounded-[10px] px-1 py-0.5">
          <li v-for="(r, i) in redLines" :key="r.id" class="flex min-h-12 items-center gap-2.5 py-1.5 pr-1 pl-2" :class="i > 0 && 'apm-sep-in'">
            <AppMark v-if="appOf(r.app)" :app="appOf(r.app)!" :size="22" />
            <span class="grid min-w-0 flex-1">
              <span class="truncate leading-5 text-(--as-ink)" dir="auto" :title="r.action">{{ r.action }}</span>
              <span class="truncate text-xs/4 text-(--as-faint)" dir="auto">{{ [appOf(r.app)?.name, r.detail].filter(Boolean).join(' · ') }}</span>
            </span>
            <LevelChoice :level="r.level" :name="r.action" :labels="levelLabels" locked @pick="l => pickRule(r, l)" />
          </li>
        </ul>
      </section>
      <p class="sr-only" role="status" aria-live="polite">
        {{ live }}
      </p>
    </div>
    </div>

    <template #tab-app>
      <div v-if="loading" class="grid gap-6 p-1" aria-busy="true">
        <span class="flex items-center gap-3"><Skeleton :width="36" :height="36" :radius="7" /><span class="grid gap-1.5"><Skeleton :width="80" :height="12" /><Skeleton :width="110" :height="8" /></span></span>
        <Skeleton width="100%" :height="52" :radius="10" />
        <Skeleton width="100%" :height="122" :radius="10" />
      </div>
      <div v-else-if="!current" class="grid min-h-60 place-items-center text-(--as-muted)">
        No app open
      </div>
      <div v-else :key="current.id" class="apm flex flex-col gap-[22px] px-1 pt-1 pb-4" :aria-label="current.name">
        <div class="flex items-center gap-3">
          <AppMark :app="current" :size="36" />
          <span class="grid min-w-0">
            <h2 class="truncate text-[15px]/[22px] font-medium text-(--as-ink)" dir="auto">{{ current.name }}</h2>
            <span v-if="current.account" class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ current.account }}</span>
          </span>
        </div>

        <section v-for="g in groups" :key="g.kind" class="grid gap-2" :aria-label="g.label">
          <div class="-mr-1 flex h-7 items-center justify-between gap-2">
            <h3 class="flex items-center gap-1.5 text-xs/4 font-medium text-(--as-muted)">
              {{ g.label }}<span class="text-(--as-faint) tabular-nums">{{ g.rules.length }}</span>
            </h3>
            <LevelChoice
              v-if="g.rules.length > 1"
              :level="groupLevel(g.rules)"
              :name="`All ${g.label.toLowerCase()}`"
              :labels="levelLabels"
              @pick="l => pickGroup(g.rules, l, `All ${g.label.toLowerCase()}`)"
            />
          </div>
          <ul class="apm-card -mx-2 grid rounded-[10px] px-1 py-0.5">
            <li v-for="(r, i) in g.rules" :key="r.id" class="flex min-h-12 flex-wrap items-center gap-x-2.5 py-1.5 pr-1 pl-2" :class="i > 0 && 'apm-sep-in'">
              <UIcon :name="r.icon ?? KIND_ICON[r.kind ?? 'write']" class="size-4 shrink-0 text-(--as-muted)" />
              <span class="grid min-w-0 flex-1">
                <span class="truncate leading-5 text-(--as-ink)" dir="auto" :title="r.action">{{ r.action }}</span>
                <span v-if="r.detail" class="truncate text-xs/4 text-(--as-faint)" dir="auto">{{ r.detail }}</span>
              </span>
              <LevelChoice :level="r.level" :name="r.action" :labels="levelLabels" :locked="r.locked" @pick="l => pickRule(r, l)" />
              <span v-if="r.limit && r.level === 'allow'" class="flex h-7 w-full items-center gap-1.5 pb-1 pl-[26px] text-xs text-(--as-muted)">
                On its own up to
                <span class="apm-field flex h-6 items-center gap-[3px] rounded-md px-2">
                  <input
                    :value="limitText(r)"
                    inputmode="numeric"
                    class="min-w-0 bg-transparent text-right text-(--as-ink) tabular-nums outline-none"
                    :style="{ width: `${Math.max(2, limitText(r).length) + 0.5}ch` }"
                    :aria-label="`${r.action}: on its own up to (${r.limit.unit})`"
                    @input="drafts = { ...drafts, [r.id]: ($event.target as HTMLInputElement).value }"
                    @keydown="onLimitKey($event, r)"
                    @blur="saveLimit(r)"
                  >
                  <span aria-hidden="true">{{ r.limit.unit }}</span>
                </span>
                asks above
              </span>
            </li>
          </ul>
        </section>

        <section v-if="lately.length" class="grid gap-2" :aria-label="L.lately">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            {{ L.lately }}
          </h3>
          <ul class="apm-card -mx-2 grid rounded-[10px] px-3 py-0.5">
            <li v-for="(e, i) in lately" :key="e.what" class="flex items-center gap-2.5 py-2" :class="i > 0 && 'apm-sep-in'">
              <span class="grid min-w-0 flex-1">
                <span class="truncate leading-5 text-(--as-ink)" dir="auto" :title="e.what">{{ e.what }}</span>
                <span class="truncate text-xs/4 text-(--as-muted)">{{ e.action }} · {{ e.at }}</span>
              </span>
              <span class="apm-badge shrink-0 rounded px-1.5 text-[11px]/[18px] font-medium" :data-outcome="e.outcome">{{ OUTCOME[e.outcome] }}</span>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </AppShell>
</template>

<style>
.apm {
  --apm-allow: #0190fe;
  --apm-ask: #e8b000;
  --apm-never: rgba(0, 0, 0, 0.2);
  --apm-well: #f6f6f6;
  --apm-blue-ink: #0070d6;
  --apm-blue-bg: rgba(1, 144, 254, 0.1);
  --apm-amber-ink: #8a6a00;
  --apm-amber-bg: #fbf2d6;
  --apm-red-ink: #c4320a;
  --apm-red-bg: rgba(240, 68, 56, 0.1);
}
:where(.dark, [data-theme="dark"]) .apm {
  --apm-allow: #4fb0fe;
  --apm-ask: #e6c24d;
  --apm-never: rgba(255, 255, 255, 0.25);
  --apm-well: #222225;
  --apm-blue-ink: #7cc3fe;
  --apm-blue-bg: #212d39;
  --apm-amber-ink: #e6c24d;
  --apm-amber-bg: #3b3626;
  --apm-red-ink: #ff7a6b;
  --apm-red-bg: rgba(255, 99, 105, 0.14);
}
.apm-card { background: var(--as-card); box-shadow: var(--as-shadow-card); }
.apm-tiles { background: var(--apm-well); }
.apm-thumb { background: var(--as-card); box-shadow: var(--as-shadow-card); transition: transform 0.42s cubic-bezier(0.23, 1, 0.32, 1); }
.apm-seg { transition: flex-grow 0.64s cubic-bezier(0.23, 1, 0.32, 1); }
.apm-tile .iconify, .apm-tile-name { transition: color 0.24s; }
.apm-dot { transition: background-color 0.4s; }
.apm-app { transition: background-color 0.14s; }
.apm-seg[data-level="allow"], .apm-dot[data-level="allow"] { background: var(--apm-allow); }
.apm-seg[data-level="ask"], .apm-dot[data-level="ask"] { background: var(--apm-ask); }
.apm-seg[data-level="never"] { background: var(--apm-never); }
.apm-dot[data-level="mixed"] { background: conic-gradient(var(--apm-allow) 0 50%, var(--apm-ask) 50% 100%); }
.apm-choice { color: var(--as-text); transition: background-color 0.14s, color 0.14s; }
.apm-choice:hover, .apm-choice[aria-expanded="true"] { background: var(--as-chip); color: var(--as-ink); }
.apm-choice:focus { outline: none; }
.apm-choice:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.apm-app:hover, .apm-app[aria-current] { background: var(--as-hover); }
.apm-app[aria-current] { background: var(--as-chip); }
.apm-sep { box-shadow: 0 -0.5px 0 var(--as-line); }
.apm-sep-in { box-shadow: inset 0 0.5px 0 var(--as-line); }
.apm-field { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong); }
.apm-field:focus-within { box-shadow: 0 0 0 1px var(--as-faint); }
.apm-badge { color: var(--as-muted); background: var(--as-chip); }
.apm-badge[data-outcome="approved"] { color: var(--apm-blue-ink); background: var(--apm-blue-bg); }
.apm-badge[data-outcome="declined"] { color: var(--apm-amber-ink); background: var(--apm-amber-bg); }
.apm-badge[data-outcome="blocked"] { color: var(--apm-red-ink); background: var(--apm-red-bg); }
.apm-ring:focus { outline: none; }
.apm-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
@media (max-width: 620px) { .apm-words { display: none; } }
@media (pointer: coarse) { .apm button { min-height: 36px; } }
@media (prefers-reduced-motion: reduce) {
  .apm-thumb, .apm-seg, .apm-dot, .apm-app { transition: none; }
}
</style>
