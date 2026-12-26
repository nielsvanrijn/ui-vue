<script lang="ts">
const MAIN_W = 312
const MAIN_H = 96
const MAIN_GAP = 8
const SUB_W = 240
const SUB_H = 96
const SUB_GAP = 10
const GAP = 48
const INDENT = 24
const ROW_Y = 21
const AVATAR_X = 21
const R = 8
const R_NESTED = 5
// Narrow: sub-agents hang under the open lead
const N_INDENT = 32
const N_GAP = 10
const N_R = 5.5
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { branchCost, descendants, dollars, elapsed, phrase, type FleetResolveAction } from '../../agents/agent-fleet/fleet'
import MissionBadge from './MissionBadge.vue'
import MissionSubCard from './MissionSubCard.vue'
import type { MissionAgent } from './mission'

const props = withDefaults(defineProps<{
  agents: MissionAgent[]
  /** Id of the lead whose sub-agents show */
  open: string | null
  /** Id of an agent to point at – the rest fades */
  highlight?: string | null
  now: number | null
  title?: string
}>(), {
  highlight: null,
  title: 'Agents',
})
const emit = defineEmits<{
  'update:open': [id: string | null]
  'resolve': [agent: MissionAgent, action: FleetResolveAction]
}>()
defineSlots<{ avatar?: (props: { agent: MissionAgent }) => unknown }>()

const uid = useId()
const openAgent = computed(() => props.agents.find(a => a.id === props.open) ?? null)
const openIndex = computed(() => props.agents.findIndex(a => a.id === props.open))

type Row = { agent: MissionAgent, depth: number, parent: number }
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  const walk = (list: MissionAgent[], depth: number, parent: number) => {
    for (const a of list) {
      out.push({ agent: a, depth, parent })
      walk(a.children ?? [], depth + 1, out.length - 1)
    }
  }
  walk(openAgent.value?.children ?? [], 0, -1)
  return out
})
const maxDepth = computed(() => rows.value.reduce((m, r) => Math.max(m, r.depth), 0))

const root = ref<HTMLElement>()
// The fleet's width in the demo, so the first render lays out like the hydrated one
const width = ref(632)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!root.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width))
  ro.observe(root.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onOutside)
})
const wide = computed(() => width.value >= MAIN_W + GAP + SUB_W + maxDepth.value * INDENT)
const subW = computed(() => Math.max(SUB_W, Math.min(MAIN_W, width.value - MAIN_W - GAP - maxDepth.value * INDENT)))

const colH = computed(() => props.agents.length * (MAIN_H + MAIN_GAP) - MAIN_GAP)
const treeH = computed(() => (rows.value.length ? rows.value.length * (SUB_H + SUB_GAP) - SUB_GAP : 0))
const treeTop = computed(() => {
  const center = openIndex.value * (MAIN_H + MAIN_GAP) + MAIN_H / 2
  return Math.round(Math.max(0, Math.min(center - treeH.value / 2, colH.value - treeH.value)))
})
const height = computed(() => Math.max(colH.value, treeTop.value + treeH.value))
// Hold the tallest tree seen for these leads, so switching leads doesn't shrink the panel
const peak = ref(0)
watch(() => props.agents.map(a => a.id).join(), () => (peak.value = 0))
watch(height, h => (peak.value = Math.max(peak.value, h)), { immediate: true })

const links = computed(() => {
  const y0 = openIndex.value * (MAIN_H + MAIN_GAP) + MAIN_H / 2
  const mx = MAIN_W + GAP / 2
  const tx = MAIN_W + GAP
  return rows.value.map((row, i) => {
    const y = treeTop.value + i * (SUB_H + SUB_GAP) + ROW_Y
    const muted = row.agent.status === 'queued' || row.agent.status === 'stopped'
    if (row.depth === 0) {
      const dy = y - y0
      const r = Math.min(R, Math.abs(dy) / 2)
      const s = Math.sign(dy)
      const d = Math.abs(dy) < 1
        ? `M${MAIN_W} ${y0}H${tx}`
        : `M${MAIN_W} ${y0}H${mx - r}Q${mx} ${y0} ${mx} ${y0 + s * r}V${y - s * r}Q${mx} ${y} ${mx + r} ${y}H${tx}`
      return { id: row.agent.id, d, muted }
    }
    const px = tx + (row.depth - 1) * INDENT + AVATAR_X
    const py = treeTop.value + row.parent * (SUB_H + SUB_GAP) + SUB_H
    const cx = tx + row.depth * INDENT
    return { id: row.agent.id, d: `M${px} ${py}V${y - R_NESTED}Q${px} ${y} ${px + R_NESTED} ${y}H${cx}`, muted, dot: { x: px, y: py } }
  })
})

// Narrow lines, relative to the open lead's list item
const narrowLinks = computed(() => {
  const top = (i: number) => MAIN_H + MAIN_GAP + i * (SUB_H + N_GAP)
  const left = (depth: number) => N_INDENT + depth * INDENT
  return rows.value.map((row, i) => {
    const px = (row.depth ? left(row.depth - 1) : 0) + AVATAR_X
    const py = row.depth ? top(row.parent) + SUB_H : MAIN_H
    const y = top(i) + ROW_Y
    const muted = row.agent.status === 'queued' || row.agent.status === 'stopped'
    return { id: row.agent.id, d: `M${px} ${py}V${y - N_R}Q${px} ${y} ${px + N_R} ${y}H${left(row.depth)}`, muted, dot: { x: px, y: py } }
  })
})

// Totals in the bar
const all = computed(() => props.agents.flatMap(a => [a, ...descendants(a)]))
const subCount = computed(() => all.value.length - props.agents.length)
const running = computed(() => all.value.filter(a => a.status === 'running').length)
const waiting = computed(() => all.value.filter(a => a.status === 'waiting').length)
const total = computed(() => props.agents.reduce((t, a) => t + branchCost(a), 0))
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function timeOf(a: MissionAgent) {
  if (a.started == null || props.now == null) return ''
  return elapsed((a.ended ?? props.now) - a.started)
}
function leadPhrase(a: MissionAgent) {
  return a.children?.length ? phrase(a) : { text: 'No sub-agents', through: 0 }
}
function piePath(f: number) {
  const r = 3
  if (f <= 0) return ''
  if (f >= 1) return `M6 ${6 - r}A${r} ${r} 0 1 1 5.99 ${6 - r}Z`
  const a = f * Math.PI * 2
  return `M6 6V${6 - r}A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${(6 + r * Math.sin(a)).toFixed(2)} ${(6 - r * Math.cos(a)).toFixed(2)}Z`
}
const dimmed = (a: MissionAgent) => !!props.highlight && props.highlight !== a.id

// Keyboard: arrows, Home and End move between the leads
const mainCards = ref<HTMLElement[]>([])
const focusIndex = ref(0)
function onColumnKey(e: KeyboardEvent) {
  const n = props.agents.length
  const i = mainCards.value.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const next = e.key === 'ArrowDown' ? Math.min(n - 1, i + 1) : e.key === 'ArrowUp' ? Math.max(0, i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (next < 0) return
  e.preventDefault()
  focusIndex.value = next
  mainCards.value[next]?.focus()
}
function toggle(id: string) {
  answerFor.value = null
  emit('update:open', props.open === id ? null : id)
}

// The answer window of a waiting or failed agent
const answerFor = ref<string | null>(null)
function resolve(a: MissionAgent, action: FleetResolveAction) {
  emit('resolve', a, action)
  answerFor.value = null
}
function onOutside(e: PointerEvent) {
  if (!(e.target as HTMLElement).closest?.('[data-mcf-sub]')) answerFor.value = null
}
watch(answerFor, (id) => {
  document.removeEventListener('pointerdown', onOutside)
  if (id) document.addEventListener('pointerdown', onOutside)
})
watch(() => props.open, () => (answerFor.value = null))
</script>

<template>
  <div class="mcf min-w-0 text-[13px] leading-5">
    <header class="mcf-head flex min-h-[49px] flex-wrap items-center gap-x-2 gap-y-2 px-4 py-3.5" role="status" aria-live="polite">
      <span class="mcf-mark flex h-3.5 w-4 shrink-0 justify-center" aria-hidden="true">
        <svg viewBox="0 0 14 14" class="size-3.5"><path d="M7 1.2C7.4 4.1 8.9 5.6 11.8 6 8.9 6.4 7.4 7.9 7 10.8 6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" fill="currentColor" /><circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity=".55" /></svg>
      </span>
      <h3 class="m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium text-highlighted">{{ title }}</h3>
      <span class="mcf-dim flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1 text-xs leading-4 tabular-nums">
        <span>{{ plural(agents.length, 'agent') }} / {{ plural(subCount, 'sub-agent') }}</span>
        <span>{{ running }} running</span>
        <span v-if="waiting">{{ waiting }} needs you</span>
        <span class="mcf-strong pl-0.5 font-medium"><span :class="running ? 'mcf-shine' : undefined">{{ dollars(total) }}</span></span>
      </span>
    </header>

    <div ref="root" class="relative p-4" :style="wide ? { height: `${Math.max(height, peak) + 32}px` } : undefined">
      <ul
        class="m-0 grid list-none gap-2 p-0"
        :style="wide ? { width: `${MAIN_W}px` } : undefined"
        aria-label="Leads"
        @keydown="onColumnKey"
      >
        <li v-for="(agent, i) in agents" :key="agent.id" class="relative min-w-0">
          <svg v-if="!wide && open === agent.id && rows.length" class="pointer-events-none absolute inset-0 z-0 size-full overflow-visible" aria-hidden="true">
            <path v-for="(link, k) in narrowLinks" :key="link.id" class="mcf-link" :d="link.d" pathLength="1" fill="none" stroke-width="1.5" stroke-linecap="round" :data-muted="link.muted || undefined" :style="{ '--i': k }" />
            <circle v-for="dot in new Set(narrowLinks.map(l => `${l.dot.x} ${l.dot.y}`))" :key="dot" class="mcf-dot" :cx="dot.split(' ')[0]" :cy="dot.split(' ')[1]" r="3.25" />
          </svg>
          <button
            :ref="el => { if (el) mainCards[i] = el as HTMLElement }"
            type="button"
            :tabindex="i === focusIndex ? 0 : -1"
            :aria-expanded="open === agent.id"
            :aria-controls="open === agent.id ? `${uid}-tree` : undefined"
            class="mcf-card mcf-main flex w-full cursor-pointer flex-col gap-1.5 rounded-[10px] px-2.5 pt-2.5 pb-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :style="{ height: `${MAIN_H}px` }"
            :data-dim="(highlight ? dimmed(agent) : open && open !== agent.id) || undefined"
            @click="focusIndex = i; toggle(agent.id)"
          >
            <span class="flex h-[30px] w-full min-w-0 items-start gap-2">
              <span class="mcf-tile grid size-[22px] shrink-0 place-items-center rounded-md text-highlighted" aria-hidden="true">
                <slot name="avatar" :agent="agent"><UIcon :name="agent.avatar ?? 'i-lucide-bot'" class="size-[13px]" /></slot>
              </span>
              <span class="grid min-w-0 flex-1">
                <span class="truncate text-[13px] leading-4 font-medium text-highlighted">{{ agent.name }}</span>
                <span v-if="agent.model" class="mcf-dim truncate text-[11px] leading-[14px]">{{ agent.model }}</span>
              </span>
              <MissionBadge :status="agent.status" />
            </span>
            <span class="flex h-4 w-full min-w-0 items-center gap-1.5 text-xs leading-4">
              <span v-if="agent.tools?.length" class="flex shrink-0" aria-hidden="true">
                <span v-for="(tool, t) in agent.tools.slice(0, 3)" :key="tool" class="mcf-tile grid size-4 place-items-center rounded-[4px] text-highlighted" :class="t > 0 && '-ml-1'">
                  <UIcon :name="tool" class="size-2.5" />
                </span>
              </span>
              <span class="min-w-0 truncate" :title="agent.task">{{ agent.task }}</span>
            </span>
            <span class="flex h-5 w-full min-w-0 items-center gap-2 text-[11px] leading-4 tabular-nums">
              <span class="mcf-dim flex min-w-0 items-center gap-[5px] font-medium">
                <svg class="size-2.5 shrink-0" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <circle cx="6" cy="6" r="4.75" stroke="currentColor" stroke-width="1.2" />
                  <path v-if="leadPhrase(agent).through" :d="piePath(leadPhrase(agent).through)" fill="currentColor" />
                </svg>
                <span class="truncate">{{ leadPhrase(agent).text }}</span>
              </span>
              <span class="mcf-strong ml-auto shrink-0 font-medium"><span :class="agent.status === 'running' && 'mcf-shine'">{{ dollars(branchCost(agent)) }}</span><span v-if="timeOf(agent)" class="mcf-dim font-normal"> · {{ timeOf(agent) }}</span></span>
            </span>
          </button>

          <!-- Narrow: the open lead's sub-agents under it -->
          <ul v-if="!wide && open === agent.id && rows.length" :id="`${uid}-tree`" role="tree" :aria-label="`Sub-agents of ${agent.name}`" class="m-0 grid list-none gap-2.5 p-0 pt-2" :style="{ paddingLeft: `${N_INDENT}px` }">
            <li v-for="row in rows" :key="row.agent.id" class="relative min-w-0" :style="{ height: `${SUB_H}px`, marginLeft: `${row.depth * INDENT}px` }" data-mcf-sub>
              <MissionSubCard
                :agent="row.agent"
                :now="now"
                :dim="dimmed(row.agent)"
                :window-open="answerFor === row.agent.id"
                @activate="answerFor = answerFor === row.agent.id ? null : row.agent.id"
                @close="answerFor = null"
                @resolve="resolve(row.agent, $event)"
              >
                <template #avatar="{ agent: a }"><slot name="avatar" :agent="a"><UIcon :name="a.avatar ?? 'i-lucide-bot'" class="size-[13px]" /></slot></template>
              </MissionSubCard>
            </li>
          </ul>
        </li>
      </ul>

      <!-- Wide: the open lead's sub-agents beside it -->
      <div
        v-if="wide && openAgent"
        :id="`${uid}-tree`"
        role="tree"
        :aria-label="`Sub-agents of ${openAgent.name}`"
        class="pointer-events-none absolute top-4 left-4"
        :style="{ width: `${MAIN_W + GAP + subW + maxDepth * INDENT}px`, height: `${height}px` }"
      >
        <template v-if="rows.length">
          <svg :key="`links-${openAgent.id}`" class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <path v-for="(link, i) in links" :key="link.id" class="mcf-link" :d="link.d" pathLength="1" fill="none" stroke-width="1.5" :data-muted="link.muted || undefined" :style="{ '--i': i }" />
            <circle class="mcf-dot" :cx="MAIN_W" :cy="openIndex * (MAIN_H + MAIN_GAP) + MAIN_H / 2" r="3" />
            <template v-for="link in links" :key="`dot-${link.id}`">
              <circle v-if="link.dot" class="mcf-dot" :cx="link.dot.x" :cy="link.dot.y" r="3" />
            </template>
          </svg>
          <div
            v-for="(row, r) in rows"
            :key="`${openAgent.id}-${row.agent.id}`"
            class="mcf-rise pointer-events-auto absolute"
            data-mcf-sub
            :style="{ left: `${MAIN_W + GAP + row.depth * INDENT}px`, top: `${treeTop + r * (SUB_H + SUB_GAP)}px`, width: `${subW}px`, height: `${SUB_H}px`, '--i': r }"
          >
            <MissionSubCard
              :agent="row.agent"
              :now="now"
              :dim="dimmed(row.agent)"
              :window-open="answerFor === row.agent.id"
              @activate="answerFor = answerFor === row.agent.id ? null : row.agent.id"
              @close="answerFor = null"
              @resolve="resolve(row.agent, $event)"
            >
              <template #avatar="{ agent: a }"><slot name="avatar" :agent="a"><UIcon :name="a.avatar ?? 'i-lucide-bot'" class="size-[13px]" /></slot></template>
            </MissionSubCard>
          </div>
        </template>
        <p v-else class="mcf-dim absolute m-0 grid place-items-center text-xs" :style="{ left: `${MAIN_W + GAP}px`, top: 0, width: `${subW}px`, height: `${colH}px` }">
          No sub-agents yet
        </p>
      </div>
    </div>
  </div>
</template>

<style>
.mcf {
  --mcf-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --mcf-card: var(--ui-bg);
  --mcf-edge: 0 0 0 0.5px color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --mcf-line: color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent);
  --mcf-link: #83c7fe;
  --mcf-link-muted: color-mix(in srgb, var(--ui-text-highlighted) 10%, transparent);
  --mcf-mark: rgb(0 96 226 / 0.77);
  --mcf-strong-mix: 88%;
  --mcf-shine-mix: 22%;
  --mcf-running: rgb(0 109 203 / 0.95);
  --mcf-running-bg: rgb(0 143 245 / 0.1);
  --mcf-done: rgb(0 125 46 / 0.88);
  --mcf-done-bg: rgb(0 164 51 / 0.1);
  --mcf-waiting: #b25e00;
  --mcf-waiting-bg: rgb(255 156 0 / 0.16);
  --mcf-failed: rgb(215 36 0 / 0.86);
  --mcf-failed-bg: rgb(245 43 0 / 0.09);
  --mcf-idle-bg: color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent);
  color: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
}
.dark .mcf, [data-theme="dark"] .mcf {
  --mcf-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --mcf-edge: 0 0 0 0.5px color-mix(in srgb, var(--ui-text-highlighted) 10%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
  --mcf-line: color-mix(in srgb, var(--ui-text-highlighted) 8%, transparent);
  --mcf-link: #4fb0fe;
  --mcf-link-muted: color-mix(in srgb, var(--ui-text-highlighted) 14%, transparent);
  --mcf-mark: #4fb0fe;
  --mcf-strong-mix: 90%;
  --mcf-shine-mix: 35%;
  --mcf-running: #70b8ff;
  --mcf-running-bg: rgb(0 119 255 / 0.23);
  --mcf-done: #5fc88a;
  --mcf-done-bg: rgb(0 240 74 / 0.12);
  --mcf-waiting: #ffb35c;
  --mcf-waiting-bg: rgb(251 106 0 / 0.145);
  --mcf-failed: #ff8a7a;
  --mcf-failed-bg: rgb(255 53 35 / 0.17);
  --mcf-idle-bg: color-mix(in srgb, var(--ui-text-highlighted) 8%, transparent);
}
.mcf-head { border-bottom: 1px solid var(--mcf-line); }
.mcf .mcf-dim { color: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent); }
.mcf .mcf-strong { color: color-mix(in srgb, var(--ui-text-highlighted) var(--mcf-strong-mix), transparent); }
.mcf .mcf-mark { color: var(--mcf-mark); }
.mcf .mcf-card, .mcf .mcf-tile { background: var(--mcf-card); box-shadow: var(--mcf-edge); }
.mcf .mcf-card { transition: box-shadow 200ms, opacity 240ms; }
.mcf .mcf-main { transition: box-shadow 200ms, opacity 320ms var(--mcf-ease); }
.mcf .mcf-card[tabindex="0"]:hover, .mcf .mcf-card-active { box-shadow: var(--mcf-edge), 0 0 0 1px color-mix(in srgb, var(--ui-text-highlighted) 8%, transparent); }
.mcf .mcf-card[data-dim] { opacity: 0.45; }
.mcf .mcf-main[data-dim]:hover, .mcf .mcf-main[data-dim]:focus-visible { opacity: 1; }

.mcf-badge { display: inline-flex; flex: none; align-items: center; gap: 4px; height: 18px; padding: 0 6px 0 4px; border-radius: 4px; font-size: 11px; line-height: 16px; font-weight: 500; white-space: nowrap; color: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent); background: var(--mcf-idle-bg); }
.mcf-badge[data-tone="running"] { color: var(--mcf-running); background: var(--mcf-running-bg); }
.mcf-badge[data-tone="done"] { color: var(--mcf-done); background: var(--mcf-done-bg); }
.mcf-badge[data-tone="waiting"] { color: var(--mcf-waiting); background: var(--mcf-waiting-bg); }
.mcf-badge[data-tone="failed"] { color: var(--mcf-failed); background: var(--mcf-failed-bg); }

.mcf-link { stroke: var(--mcf-link); transition: stroke 240ms; stroke-dasharray: 1; animation: mcf-draw 420ms var(--mcf-ease) backwards; animation-delay: calc(var(--i, 0) * 50ms); }
.mcf-link[data-muted] { stroke: var(--mcf-link-muted); }
.mcf-dot { fill: var(--mcf-card); stroke: var(--mcf-link); transition: stroke 240ms; stroke-width: 1.5; animation: mcf-fade 200ms linear backwards; }
.mcf-rise { transition: top 500ms var(--mcf-ease); animation: mcf-rise 360ms var(--mcf-ease) backwards; animation-delay: calc(90ms + var(--i, 0) * 50ms); }
.mcf-window { animation: mcf-drop 240ms var(--mcf-ease) backwards; }

.mcf .mcf-shine {
  color: transparent;
  --mcf-ink: color-mix(in srgb, var(--ui-text-highlighted) var(--mcf-strong-mix), transparent);
  background: linear-gradient(90deg, var(--mcf-ink) 38%, color-mix(in srgb, var(--ui-text-highlighted) var(--mcf-shine-mix), transparent) 50%, var(--mcf-ink) 62%) 100% 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: mcf-sweep 1.1s linear infinite;
}
.mcf .mcf-spin { animation: mcf-turn 900ms linear infinite; }

@keyframes mcf-rise { from { opacity: 0; transform: translateX(-8px) scale(0.98); } }
@keyframes mcf-draw { from { stroke-dashoffset: 1; } }
@keyframes mcf-fade { from { opacity: 0; } }
@keyframes mcf-drop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes mcf-sweep { from { background-position: 100% 0; } to { background-position: 0% 0; } }
@keyframes mcf-turn { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .mcf * { animation: none !important; transition-duration: 1ms !important; }
  .mcf .mcf-shine { color: inherit; background: none; }
}
</style>
