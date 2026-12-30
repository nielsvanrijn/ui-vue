<script lang="ts">
type Focus = { type: 'kind' | 'model' | 'step', key: string } | null

const EFFORTS = [1, 2, 3, 4]
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import { calmTexts } from '../_shared/calm'
import { streamGlider } from '../_shared/glide'
import ReasonCollapse from './ReasonCollapse.vue'
import ReasonMark from './ReasonMark.vue'
import {
  DEFAULT_KINDS, EFFORT_LEVEL, formatCost, formatCount, formatMs,
  type ReasonAgent, type ReasonKind, type ReasonModel, type ReasonSource, type ReasonStep,
} from './reasoning'

export interface ReasoningSummaryProps {
  /** Every step in order – one bar segment each */
  steps: ReasonStep[]
  models?: ReasonModel[]
  sources?: ReasonSource[]
  /** The full number of sources when there were more than you pass */
  sourceCount?: number
  /** Still reasoning */
  running?: boolean
  /** How long it will likely take, in ms – the grey track shows what's probably left */
  estimate?: number
  /** Names, colors and icons for kinds of your own, or to change the built-in ones */
  kinds?: Record<string, ReasonKind>
  agent?: ReasonAgent
  /** Steps open from the start */
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<ReasoningSummaryProps>(), {
  models: () => [],
  sources: () => [],
  running: false,
  defaultOpen: false,
})

defineSlots<{
  /** Replaces a model's logo */
  'model-logo'?: (props: { model: ReasonModel, size: number }) => unknown
  /** Replaces a source's logo */
  'source-logo'?: (props: { source: ReasonSource }) => unknown
}>()

const uid = useId()
const sourcesId = `${uid}-sources`
const stepsId = `${uid}-steps`

const kindMap = computed(() => ({ ...DEFAULT_KINDS, ...props.kinds }))
function kindOf(key: string): ReasonKind {
  return kindMap.value[key] ?? { label: key || 'Step', color: 'var(--rsm-unknown)' }
}

/* ---------- Time ---------- */

// A running step without ms counts from when it showed up – on the client only
const now = ref(0)
const startedAt = new Map<string, number>()
const root = ref<HTMLElement>()
const isRunning = (s: ReasonStep, i: number) => !!s.running || (s.ms == null && props.running && i === props.steps.length - 1)
useTicker(root, () => (now.value = performance.now()), { fps: 10, active: () => props.steps.some(isRunning) })
function track() {
  const t = performance.now()
  const live = new Set<string>()
  props.steps.forEach((s, i) => {
    if (!isRunning(s, i)) return
    live.add(s.id)
    if (!startedAt.has(s.id)) startedAt.set(s.id, t)
  })
  // A step that finished, or left, starts counting afresh if it runs again
  for (const id of startedAt.keys()) if (!live.has(id)) startedAt.delete(id)
}

function msOf(s: ReasonStep, i: number) {
  if (typeof s.ms === 'number' && Number.isFinite(s.ms)) return Math.max(0, s.ms)
  if (isRunning(s, i) && startedAt.has(s.id)) return Math.max(0, now.value - startedAt.get(s.id)!)
  return 0
}

const timed = computed(() => props.steps.map((s, i) => ({ ...s, time: msOf(s, i), live: isRunning(s, i) })))
const total = computed(() => timed.value.reduce((a, s) => a + s.time, 0))
// Running, the track always keeps about a sixth of the bar; done, it shows what the estimate had left
const left = computed(() => {
  const rest = props.estimate ? Math.max(0, props.estimate - total.value) : 0
  return props.running ? Math.max(rest, total.value * 0.22) : rest
})

/* The bar as places in percent of its width, laid out like a row of flex items with gaps of 2px */
const bar = ref<HTMLElement>()
const barWidth = ref(388)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!bar.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(([e]) => (barWidth.value = e!.contentRect.width || barWidth.value))
  ro.observe(bar.value)
})
onBeforeUnmount(() => ro?.disconnect())
const LIVE_MIN = 4
const spots = computed(() => {
  const rest = left.value > 0 || (props.running && !props.steps.length)
  const items = timed.value.map(s => ({ grow: s.time, min: s.live ? LIVE_MIN : 0 }))
  if (rest) items.push({ grow: left.value || 1, min: 0 })
  let free = barWidth.value - Math.max(0, items.length - 1) * 2
  let sum = items.reduce((a, i) => a + i.grow, 0)
  // Flex rule: what would get less than its minimum takes that, the others share the remainder
  const fixed = items.map(i => i.min > 0 && (sum ? (i.grow / Math.max(1, sum)) * free : 0) < i.min)
  items.forEach((i, k) => {
    if (!fixed[k]) return
    free -= i.min
    sum -= i.grow
  })
  let x = 0
  const at = items.map((i, k) => {
    const w = fixed[k] ? i.min : (i.grow / Math.max(1, sum)) * free
    const spot = { x: (x / barWidth.value) * 100, w: (w / barWidth.value) * 100 }
    x += w + 2
    return spot
  })
  return { steps: at.slice(0, timed.value.length), rest: rest ? at.at(-1)! : null }
})
const vStream = streamGlider(120)
const vPlace = streamGlider(0)

const kindRows = computed(() => {
  const map = new Map<string, number>()
  for (const s of timed.value) map.set(s.kind, (map.get(s.kind) ?? 0) + s.time)
  return [...map].map(([key, time]) => ({ key, time, ...kindOf(key) }))
})

const modelRows = computed(() => props.models.map((m) => {
  const own = timed.value.filter(s => s.model === m.id)
  const byKind = new Map<string, number>()
  own.forEach(s => byKind.set(s.kind, (byKind.get(s.kind) ?? 0) + s.time))
  const main = [...byKind].sort((a, b) => b[1] - a[1])[0]
  const tokens = (m.tokens?.input ?? 0) + (m.tokens?.output ?? 0)
  const facts = [
    m.provider,
    own.length ? `${own.length} ${own.length === 1 ? 'step' : 'steps'}` : null,
    tokens ? `${formatCount(tokens)} tokens` : null,
    m.cost != null ? formatCost(m.cost) : null,
  ].filter(Boolean) as string[]
  return {
    ...m,
    steps: own,
    time: own.reduce((a, s) => a + s.time, 0),
    tone: main && main[1] > 0 ? kindOf(main[0]).color : 'var(--rsm-agent)',
    level: m.effort ? EFFORT_LEVEL[m.effort] ?? 0 : 0,
    live: own.some(s => s.live),
    facts,
  }
}))
const modelName = (id?: string) => props.models.find(m => m.id === id)?.name

// Spoken texts and tooltips: once a second is enough while a step runs
const calm = calmTexts()
const barLabel = computed(() => calm('bar', `${props.steps.length} ${props.running}`, () => kindRows.value.map(k => `${k.label} ${formatMs(k.time)}`).join(', ') || 'No steps yet'))
const stepTitle = (s: typeof timed.value[number]) => calm(`step ${s.id}`, `${s.live} ${s.label}`, () => `${s.label || kindOf(s.kind).label} · ${formatMs(s.time)}`)
const modelLabel = (m: typeof modelRows.value[number]) => calm(`model ${m.id}`, m.live, () => `${m.name}${m.role ? `, ${m.role}` : ''}, ${formatMs(m.time)}${m.effort ? `, ${m.effort} effort` : ''}`)
const sourceTotal = computed(() => Math.max(props.sourceCount ?? 0, props.sources.length))
const more = computed(() => sourceTotal.value - props.sources.length)
const announce = computed(() => (props.running ? '' : props.steps.length ? `Reasoned for ${formatMs(total.value)}, ${props.steps.length} ${props.steps.length === 1 ? 'step' : 'steps'}` : ''))

/* ---------- Open things and highlight ---------- */

const openModel = ref<string | null>(null)
const openList = ref<'sources' | 'steps' | null>(props.defaultOpen ? 'steps' : null)
const pinned = ref<string | null>(null)
const hover = ref<Focus>(null)
const focused = ref<Focus>(null)

const active = computed<Focus>(() =>
  hover.value ?? focused.value ?? (pinned.value ? { type: 'kind', key: pinned.value } : null) ?? (openModel.value ? { type: 'model', key: openModel.value } : null))

const stepById = computed(() => new Map(props.steps.map(s => [s.id, s])))
function stepLit(s: ReasonStep) {
  const a = active.value
  if (!a) return true
  if (a.type === 'kind') return s.kind === a.key
  if (a.type === 'model') return s.model === a.key
  return s.id === a.key
}
function kindLit(key: string) {
  const a = active.value
  if (!a) return true
  if (a.type === 'kind') return key === a.key
  if (a.type === 'model') return props.steps.some(s => s.model === a.key && s.kind === key)
  return stepById.value.get(a.key)?.kind === key
}
function modelLit(id: string) {
  const a = active.value
  if (!a) return true
  if (a.type === 'model') return id === a.key
  if (a.type === 'kind') return props.steps.some(s => s.model === id && s.kind === a.key)
  return stepById.value.get(a.key)?.model === id
}

function toggleModel(id: string) {
  openModel.value = openModel.value === id ? null : id
}
function toggleList(which: 'sources' | 'steps') {
  openList.value = openList.value === which ? null : which
}
function closeAll() {
  openModel.value = null
  openList.value = null
  pinned.value = null
}

/* ---------- Keyboard ---------- */

const kindIndex = ref(0)
const modelIndex = ref(0)
const kindList = ref<HTMLElement>()
const modelList = ref<HTMLElement>()

function walk(e: KeyboardEvent, which: 'kind' | 'model') {
  const index = which === 'kind' ? kindIndex : modelIndex
  const list = which === 'kind' ? kindList.value : modelList.value
  const count = which === 'kind' ? kindRows.value.length : modelRows.value.length
  const moves: Record<string, number> = which === 'kind'
    ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }
    : { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }
  let next = index.value
  if (e.key in moves) next = index.value + moves[e.key]!
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = count - 1
  else return
  e.preventDefault()
  index.value = Math.min(count - 1, Math.max(0, next))
  list?.querySelectorAll<HTMLElement>(':scope > li > button')[index.value]?.focus()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && (openModel.value || openList.value || pinned.value)) {
    e.stopPropagation()
    closeAll()
  }
}

/* ---------- Motion ---------- */

onMounted(track)
watch(() => [props.steps, props.running], track, { deep: true })
</script>

<template>
  <section
    ref="root"
    class="rsm @container relative min-w-0 overflow-hidden rounded-xl bg-(--rsm-bg) text-[13px] leading-5 tabular-nums text-(--rsm-text) shadow-(--rsm-shadow)"
    aria-label="Reasoning summary"
    @keydown="onKey"
  >
    <div class="px-4 pt-3.5 pb-3.5">
      <div class="flex h-5 items-center justify-between gap-3">
        <p class="m-0 flex min-w-0 items-center gap-1.5">
          <ReasonMark :id="agent?.id ?? 'reasoner'" :color="agent?.color ?? 'var(--rsm-agent)'" :working="running" />
          <span class="truncate text-(--rsm-muted)" :class="running && 'rsm-shimmer'">{{ running ? 'Reasoning' : 'Reasoned for' }}</span>
        </p>
        <p class="m-0 shrink-0">
          <b class="font-medium text-(--rsm-strong)">{{ formatMs(total) }}</b>
        </p>
      </div>

      <div ref="bar" class="relative mt-3 h-[7px]" role="img" :aria-label="barLabel">
        <template v-for="(s, i) in timed" :key="s.id">
          <span
            v-stream="spots.steps[i]!"
            class="rsm-seg absolute inset-y-0 rounded-[2px]"
            :style="{ background: kindOf(s.kind).color, opacity: stepLit(s) ? 1 : 0.25 }"
            :title="stepTitle(s)"
            @pointerenter="hover = { type: 'step', key: s.id }"
            @pointerleave="hover = null"
          />
          <!-- Next to the segment: anything animated inside a gliding element would be worked out on every frame -->
          <span v-if="s.live" class="rsm-over" :style="{ opacity: stepLit(s) ? 1 : 0.25 }" aria-hidden="true">
            <span v-stream="spots.steps[i]!" class="rsm-glow absolute inset-y-0 rounded-[2px]" />
            <span v-place="spots.steps[i]!" class="rsm-sweep absolute inset-y-0 overflow-hidden rounded-[2px]" />
          </span>
        </template>
        <span
          v-if="spots.rest"
          v-stream="spots.rest"
          class="rsm-rest absolute inset-y-0 rounded-[2px] bg-(--rsm-track)"
          aria-hidden="true"
        />
      </div>

      <ReasonCollapse>
        <ul
          v-if="kindRows.length"
          ref="kindList"
          class="-mx-2 mt-3 mb-0 grid list-none grid-cols-2 p-0"
          aria-label="Time per kind"
          @keydown="walk($event, 'kind')"
        >
          <li v-for="(k, i) in kindRows" :key="k.key" class="rsm-in min-w-0">
            <button
              type="button"
              class="rsm-btn flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left pointer-coarse:h-9"
              :style="{ opacity: kindLit(k.key) ? 1 : 0.45 }"
              :aria-pressed="pinned === k.key"
              :tabindex="i === Math.min(kindIndex, kindRows.length - 1) ? 0 : -1"
              @click="pinned = pinned === k.key ? null : k.key"
              @focus="kindIndex = i; focused = { type: 'kind', key: k.key }"
              @blur="focused = null"
              @pointerenter="hover = { type: 'kind', key: k.key }"
              @pointerleave="hover = null"
            >
              <span class="rsm-tile grid size-5 shrink-0 place-items-center rounded-[5px]" :style="{ '--rsm-tone': k.color }" aria-hidden="true">
                <UIcon v-if="k.icon" :name="k.icon" class="size-[13px]" :style="{ color: k.color }" />
              </span>
              <span class="min-w-0 flex-1 truncate text-(--rsm-muted)" :title="k.label">{{ k.label }}</span>
              <span class="shrink-0 text-right">{{ formatMs(k.time) }}</span>
            </button>
          </li>
        </ul>
      </ReasonCollapse>
    </div>

    <ul
      v-if="models.length"
      ref="modelList"
      class="m-0 list-none border-t border-(--rsm-line) px-4 pt-2 pb-2"
      aria-label="Models"
      @keydown="walk($event, 'model')"
    >
      <li
        v-for="(m, i) in modelRows"
        :key="m.id"
        class="rsm-fade"
        :style="{ opacity: modelLit(m.id) ? 1 : 0.4 }"
        @pointerenter="hover = { type: 'model', key: m.id }"
        @pointerleave="hover = null"
      >
        <button
          :id="`${uid}-m-${m.id}`"
          type="button"
          class="rsm-btn -mx-2 flex h-8 w-[calc(100%+16px)] min-w-0 items-center rounded-md px-2 text-left pointer-coarse:h-10"
          :aria-expanded="openModel === m.id"
          :aria-controls="`${uid}-md-${m.id}`"
          :aria-label="modelLabel(m)"
          :tabindex="i === Math.min(modelIndex, modelRows.length - 1) ? 0 : -1"
          @click="toggleModel(m.id)"
          @focus="modelIndex = i; focused = { type: 'model', key: m.id }"
          @blur="focused = null"
        >
          <span class="rsm-logo grid size-[22px] shrink-0 place-items-center rounded-md" aria-hidden="true">
            <slot name="model-logo" :model="m" :size="13">
              <UIcon v-if="m.logo" :name="m.logo" class="size-[13px]" :class="m.logoClass" />
              <span v-else class="text-[11px] font-medium">{{ m.name.charAt(0) }}</span>
            </slot>
          </span>
          <span class="ml-2 min-w-0 truncate font-medium text-(--rsm-strong)" :title="m.name">{{ m.name }}</span>
          <span v-if="m.level" class="ml-2 flex h-[9px] shrink-0 items-end gap-[1.5px] px-0.5" aria-hidden="true">
            <i
              v-for="n in EFFORTS"
              :key="n"
              class="rsm-effort w-[2.5px] rounded-[0.75px]"
              :style="{ height: `${3 + n * 1.5}px`, background: n <= m.level ? m.tone : undefined }"
            />
          </span>
          <span class="min-w-2 flex-1" />
          <span v-if="m.role" class="min-w-0 shrink-[100] truncate text-(--rsm-muted) @max-[340px]:hidden" :title="m.role">
            <span :class="m.live && 'rsm-shimmer'">{{ m.role }}</span>
          </span>
          <b class="ml-1.5 shrink-0 font-medium text-(--rsm-strong)">{{ formatMs(m.time) }}</b>
        </button>
        <ReasonCollapse :id="`${uid}-md-${m.id}`" :open="openModel === m.id" role="region" :aria-labelledby="`${uid}-m-${m.id}`">
          <div class="pt-0.5 pb-2 pl-[30px]">
            <div class="flex h-1 gap-0.5" aria-hidden="true">
              <span
                v-for="s in m.steps"
                :key="s.id"
                class="min-w-0 basis-0 rounded-[2px]"
                :style="{ flexGrow: s.time || 0.0001, background: kindOf(s.kind).color }"
              />
            </div>
            <p v-if="m.facts.length" class="m-0 mt-1.5 flex flex-wrap text-xs leading-[18px] text-(--rsm-muted)">
              <template v-for="(f, j) in m.facts" :key="j">
                <span v-if="j" class="px-1.5" aria-hidden="true">·</span>
                <span>{{ f }}</span>
              </template>
            </p>
            <p v-if="m.note" class="m-0 mt-1.5 text-xs leading-[17px] text-(--rsm-dimmed)">
              {{ m.note }}
            </p>
          </div>
        </ReasonCollapse>
      </li>
    </ul>

    <div class="flex items-center gap-2 border-t border-(--rsm-line) py-2.5 pr-2.5 pl-2.5">
      <button
        v-if="sourceTotal"
        type="button"
        class="rsm-btn flex h-[30px] min-w-0 items-center gap-2 rounded-md px-1.5"
        :aria-expanded="openList === 'sources'"
        :aria-controls="sourcesId"
        @click="toggleList('sources')"
      >
        <span v-if="sources.length" class="flex shrink-0" aria-hidden="true">
          <span
            v-for="(src, i) in sources.slice(0, 4)"
            :key="src.id ?? src.name"
            class="rsm-logo grid size-[22px] place-items-center rounded-md"
            :class="{ '-ml-1': i > 0 }"
            :title="src.name"
          >
            <slot name="source-logo" :source="src">
              <UIcon v-if="src.logo" :name="src.logo" class="size-3" :class="src.logoClass" />
              <span v-else class="text-[11px] font-medium">{{ src.name.charAt(0) }}</span>
            </slot>
          </span>
        </span>
        <span class="truncate text-(--rsm-muted)">Searched <span class="tabular-nums">{{ sourceTotal.toLocaleString('en-US') }}</span> {{ sourceTotal === 1 ? 'source' : 'sources' }}</span>
      </button>
      <span class="flex-1" />
      <button
        v-if="steps.length"
        type="button"
        class="rsm-btn grid size-7 shrink-0 place-items-center rounded-md text-(--rsm-muted) pointer-coarse:size-9"
        aria-label="Steps"
        title="Steps"
        :aria-expanded="openList === 'steps'"
        :aria-controls="stepsId"
        @click="toggleList('steps')"
      >
        <UIcon name="i-lucide-list" class="size-4" />
      </button>
    </div>

    <ReasonCollapse :open="openList === 'sources'">
      <ul :id="sourcesId" class="m-0 flex list-none flex-col gap-0.5 border-t border-(--rsm-line) px-3 pt-1 pb-3" aria-label="Sources">
        <li v-for="src in sources" :key="src.id ?? src.name" class="flex h-[30px] min-w-0 items-center gap-2 px-1 text-xs">
          <span class="rsm-logo grid size-[22px] shrink-0 place-items-center rounded-md" aria-hidden="true">
            <slot name="source-logo" :source="src">
              <UIcon v-if="src.logo" :name="src.logo" class="size-3" :class="src.logoClass" />
              <span v-else class="text-[11px] font-medium">{{ src.name.charAt(0) }}</span>
            </slot>
          </span>
          <a
            v-if="src.href"
            :href="src.href"
            target="_blank"
            rel="noopener noreferrer"
            class="rsm-link min-w-0 flex-1 truncate"
            :title="src.name"
          >{{ src.name }}</a>
          <span v-else class="min-w-0 flex-1 truncate" :title="src.name">{{ src.name }}</span>
          <span v-if="src.detail" class="min-w-0 shrink truncate text-right text-(--rsm-dimmed)" :title="src.detail">{{ src.detail }}</span>
        </li>
        <li v-if="more > 0" class="flex h-[30px] items-center px-1 text-xs text-(--rsm-dimmed)">
          +{{ more.toLocaleString('en-US') }} more
        </li>
      </ul>
    </ReasonCollapse>

    <ReasonCollapse :open="openList === 'steps'">
      <ol :id="stepsId" class="m-0 flex list-none flex-col gap-0.5 border-t border-(--rsm-line) px-3 pt-1 pb-3" aria-label="Steps">
        <li
          v-for="s in timed"
          :key="s.id"
          class="rsm-fade flex h-[30px] min-w-0 items-center gap-2 px-1 text-xs"
          :style="{ opacity: stepLit(s) ? 1 : 0.4 }"
          @pointerenter="hover = { type: 'step', key: s.id }"
          @pointerleave="hover = null"
        >
          <span class="rsm-tile grid size-5 shrink-0 place-items-center rounded-[5px]" :style="{ '--rsm-tone': kindOf(s.kind).color }" aria-hidden="true">
            <UIcon v-if="kindOf(s.kind).icon" :name="kindOf(s.kind).icon!" class="size-[13px]" :style="{ color: kindOf(s.kind).color }" />
          </span>
          <span class="min-w-0 flex-1 truncate" :title="s.label || kindOf(s.kind).label">
            <span :class="s.live && 'rsm-shimmer'">{{ s.label || kindOf(s.kind).label }}</span>
          </span>
          <span v-if="s.model" class="grid size-3.5 shrink-0 place-items-center opacity-80" :title="modelName(s.model) ?? s.model">
            <template v-for="m in models" :key="m.id">
              <template v-if="m.id === s.model">
                <slot name="model-logo" :model="m" :size="12">
                  <UIcon v-if="m.logo" :name="m.logo" class="size-3" :class="m.logoClass" />
                  <span v-else class="text-[10px] font-medium">{{ m.name.charAt(0) }}</span>
                </slot>
              </template>
            </template>
          </span>
          <span class="w-9 shrink-0 text-right" :class="s.live ? '' : 'text-(--rsm-dimmed)'">{{ formatMs(s.time) }}</span>
        </li>
      </ol>
    </ReasonCollapse>

    <span class="sr-only" aria-live="polite">{{ announce }}</span>
  </section>
</template>

<style>
.rsm {
  --rsm-focus: rgb(0 96 226 / 0.7);
  --rsm-bg: #fff;
  --rsm-text: rgb(0 0 0 / 0.88);
  --rsm-strong: #000;
  --rsm-muted: rgb(0 0 0 / 0.61);
  --rsm-veil: 0.39;
  --rsm-dimmed: rgb(0 0 0 / 0.45);
  --rsm-line: rgb(0 0 0 / 0.06);
  --rsm-track: rgb(0 0 0 / 0.043);
  --rsm-off: rgb(0 0 0 / 0.14);
  --rsm-hover: rgb(0 0 0 / 0.035);
  --rsm-unknown: #9ca3af;
  --rsm-agent: rgb(0 96 226 / 0.78);
  --rsm-ring: rgb(0 96 226 / 0.6);
  --rsm-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  -webkit-font-smoothing: antialiased;
}
:where(.dark, [data-theme="dark"]) .rsm {
  --rsm-focus: rgb(77 141 255 / 0.8);
  --rsm-bg: #1c1c1e;
  --rsm-text: rgb(255 255 255 / 0.9);
  --rsm-strong: #fff;
  --rsm-muted: rgb(255 255 255 / 0.62);
  --rsm-veil: 0.38;
  --rsm-dimmed: rgb(255 255 255 / 0.46);
  --rsm-line: rgb(255 255 255 / 0.08);
  --rsm-track: rgb(255 255 255 / 0.06);
  --rsm-off: rgb(255 255 255 / 0.16);
  --rsm-hover: rgb(255 255 255 / 0.05);
  --rsm-agent: rgb(77 141 255 / 0.85);
  --rsm-ring: rgb(77 141 255 / 0.7);
  --rsm-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
}

.rsm-btn { transition: background-color 150ms ease, opacity 200ms ease; outline: none; }
.rsm-btn:hover { background: var(--rsm-hover); }
.rsm-btn:focus-visible { outline: 2px solid var(--rsm-focus); outline-offset: -2px; }
.rsm-link { outline: none; border-radius: 4px; }
.rsm-link:hover { text-decoration: underline; }
.rsm-link:focus-visible { outline: 2px solid var(--rsm-focus); outline-offset: 2px; }
.rsm-fade { transition: opacity 240ms ease; }
.rsm-tile { background: color-mix(in srgb, var(--rsm-tone) 12%, transparent); }
.rsm-logo { background: var(--rsm-bg); box-shadow: var(--rsm-shadow); color: var(--rsm-strong); }
.rsm-effort { background: var(--rsm-off); }

.rsm-seg { transform-origin: 0 0; transition: opacity 200ms ease; }
.rsm-rest, .rsm-glow { transform-origin: 0 0; }
.rsm-in { animation: rsm-in 360ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
/* The step being worked on: a sheen sweeping along it over a slow glow */
.rsm-over { position: absolute; inset: 0; pointer-events: none; transition: opacity 200ms ease; }
.rsm-sweep::before {
  content: "";
  position: absolute;
  inset: 0 0 0 -48px;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.55), transparent) 0 0 / 48px 100% no-repeat;
  animation: rsm-sweep 2.4s linear infinite;
}
.rsm-glow {
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.4));
  animation: rsm-glow 1.6s ease-in-out infinite alternate;
}

/* The text is in the light's colour under a veil in the card's; only the gap in that veil moves */
.rsm-shimmer { position: relative; clip-path: inset(0); color: var(--rsm-strong); }
/* In a line that is cut off it brings its own ellipsis */
.truncate > .rsm-shimmer { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: top; }
.rsm-shimmer::after {
  content: "";
  position: absolute;
  inset: 0 auto 0 -160%;
  width: 260%;
  background: linear-gradient(90deg, var(--rsm-bg) 35%, transparent 50%, var(--rsm-bg) 65%);
  opacity: var(--rsm-veil);
  pointer-events: none;
  animation: rsm-shimmer 2s linear infinite;
}

@keyframes rsm-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes rsm-sweep { to { transform: translateX(100%); } }
@keyframes rsm-glow { from { opacity: 0.45; } }
@keyframes rsm-shimmer { to { transform: translateX(61.5385%); } }
@media (prefers-reduced-motion: reduce) {
  .rsm-in { animation: none; }
  .rsm-seg { transition: opacity 200ms ease; }
  .rsm-over, .rsm-shimmer::after { display: none; }
  .rsm-shimmer { color: var(--rsm-muted); }
}
</style>
