<script lang="ts">
import type { Component } from 'vue'

/** An Iconify name or a component that renders a logo */
export type OverlapGlyph = string | Component

export interface OverlapPerson {
  id: string
  name: string
  /** What they work on, shown in their agent's card */
  note?: string
}

export interface OverlapConflict {
  id: string
  /** Short badge – "Contradicts", "Same files" */
  label: string
  /** The full sentence */
  title: string
  severity: 'high' | 'medium' | 'low'
  sides: OverlapSide[]
}

export interface OverlapSide {
  personId: string
  agentName: string
  harness?: string
  /** Mark colour: a palette name (purple, blue, pink, green, cyan, orange) or any CSS colour */
  color?: string
  /** Mark squares: nine 0/1 cells row by row, e.g. "010111101" */
  pattern?: string
}

const PALETTE = ['purple', 'blue', 'pink', 'green', 'cyan', 'orange']
const SEVERITY = {
  high: { word: 'Needs a decision', key: 'high', rank: 0 },
  medium: { word: 'Heads-up', key: 'mid', rank: 1 },
  low: { word: 'Minor', key: 'low', rank: 2 },
} as const
const CHIP_W = 196
const CHIP_H = 32
const ROW = 44
const BADGE_ROW = 40
const CARD_W = 290

function markColor(color: string | undefined, key: string) {
  if (!color) {
    let h = 0
    for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0
    color = PALETTE[h % PALETTE.length]!
  }
  return PALETTE.includes(color) ? `var(--aom-${color})` : color
}

function firstName(name: string) {
  return name.split(/\s+/).find(w => /\p{L}/u.test(w)) ?? name
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'

export interface AgentOverlapMapProps {
  people: OverlapPerson[]
  conflicts: OverlapConflict[]
  /** The company logo per harness key */
  harnesses?: Record<string, { name?: string, logo?: OverlapGlyph }>
  /** The conflict whose card is open – for v-model:selected-conflict-id */
  selectedConflictId?: string | null
  /** The person whose agent card is open – for v-model:selected-person-id */
  selectedPersonId?: string | null
  /** The conflict pointed at – for v-model:highlighted-conflict-id */
  highlightedConflictId?: string | null
  /** Smallest height of the map in px */
  height?: number
  title?: string
}

const props = withDefaults(defineProps<AgentOverlapMapProps>(), {
  harnesses: () => ({}),
  selectedConflictId: undefined,
  selectedPersonId: undefined,
  highlightedConflictId: undefined,
  height: 0,
  title: 'Agent overlaps',
})
const emit = defineEmits<{
  'update:selectedConflictId': [id: string | null]
  'update:selectedPersonId': [id: string | null]
  'update:highlightedConflictId': [id: string | null]
}>()
const MARK = { size: 16, dim: 0.25, transition: 'opacity 240ms ease' } as const
function markOf(seed: string, pattern?: string) {
  return pattern && /^[01]{9}$/.test(pattern) ? pattern : rolledPattern(seed)
}

const uid = useId()

/* ---------- Data ---------- */
const personMap = computed(() => {
  const map = new Map<string, OverlapPerson>()
  for (const p of props.people) {
    if (p && !map.has(p.id)) map.set(p.id, p)
  }
  return map
})

interface Agent { key: string, personId: string, agentName: string, harness?: string, color: string, pattern?: string }
const model = computed(() => {
  const agents = new Map<string, Agent>()
  const seen = new Set<string>()
  const conflicts = props.conflicts
    .filter(c => c && !seen.has(c.id) && seen.add(c.id))
    .map((c) => {
      const keys: string[] = []
      for (const s of c.sides) {
        if (!personMap.value.has(s.personId)) continue
        const key = `${s.personId}::${s.agentName}`
        if (keys.includes(key)) continue
        keys.push(key)
        if (!agents.has(key)) agents.set(key, { key, personId: s.personId, agentName: s.agentName, harness: s.harness, color: markColor(s.color, key), pattern: s.pattern })
      }
      return { ...c, keys }
    })
    .filter(c => c.keys.length)
  return { agents, conflicts }
})
const conflictsOf = (key: string) => model.value.conflicts.filter(c => c.keys.includes(key))
const inSync = computed(() => {
  const busy = new Set([...model.value.agents.values()].map(a => a.personId))
  return [...personMap.value.values()].filter(p => !busy.has(p.id))
})

/* ---------- Layout ---------- */
const root = ref<HTMLElement>()
const mapW = ref(680)
const narrow = computed(() => mapW.value < 560)

// People in order fill the left column, then the right; each column and the badges are then
// sorted by their neighbours' barycentre so curves cross little
const arrangement = computed(() => {
  const order = new Map(props.people.map((p, i) => [p.id, i]))
  const all = [...model.value.agents.values()]
    .sort((a, b) => order.get(a.personId)! - order.get(b.personId)! || (a.agentName < b.agentName ? -1 : a.agentName > b.agentName ? 1 : 0))
    .map(a => a.key)
  const degree = (k: string) => conflictsOf(k).length
  const half = narrow.value ? all.length : Math.ceil(all.length / 2)
  let L = all.slice(0, half).sort((a, b) => degree(b) - degree(a))
  let R = all.slice(half).sort((a, b) => degree(b) - degree(a))
  let C = [...model.value.conflicts].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank).map(c => c.id)
  const idx = (list: string[]) => new Map(list.map((k, i) => [k, i / Math.max(1, list.length - 1)]))
  for (let pass = 0; pass < 6; pass++) {
    const li = idx(L)
    const ri = idx(R)
    const bary = new Map(model.value.conflicts.map((c) => {
      const ys = c.keys.map(k => li.get(k) ?? ri.get(k) ?? 0.5)
      return [c.id, ys.reduce((s, y) => s + y, 0) / ys.length]
    }))
    C = [...C].sort((a, b) => bary.get(a)! - bary.get(b)!)
    const ci = idx(C)
    const agentBary = (k: string) => {
      const cs = conflictsOf(k)
      return cs.reduce((s, c) => s + ci.get(c.id)!, 0) / Math.max(1, cs.length)
    }
    L = [...L].sort((a, b) => agentBary(a) - agentBary(b))
    R = [...R].sort((a, b) => agentBary(a) - agentBary(b))
  }
  return { L, R, C }
})

const mapH = computed(() => {
  const { L, R, C } = arrangement.value
  return Math.max(props.height, L.length * ROW, R.length * ROW, C.length * BADGE_ROW) + 28
})
function colY(i: number, n: number, step: number) {
  return mapH.value / 2 + (i - (n - 1) / 2) * step
}
const chipW = computed(() => (narrow.value ? Math.min(CHIP_W, mapW.value * 0.48) : Math.min(CHIP_W, mapW.value * 0.3)))
const agentPos = computed(() => {
  const map = new Map<string, { x: number, y: number, side: 'L' | 'R' }>()
  const { L, R } = arrangement.value
  L.forEach((k, i) => map.set(k, { x: 0, y: colY(i, L.length, ROW), side: 'L' }))
  R.forEach((k, i) => map.set(k, { x: mapW.value - chipW.value, y: colY(i, R.length, ROW), side: 'R' }))
  return map
})
const badgeW = ref<Record<string, number>>({})
const badgePos = computed(() => {
  const map = new Map<string, { cx: number, y: number }>()
  const { C } = arrangement.value
  C.forEach((id, i) => {
    const w = badgeW.value[id] ?? 96
    map.set(id, { cx: narrow.value ? mapW.value - w / 2 : mapW.value / 2, y: colY(i, C.length, BADGE_ROW) })
  })
  return map
})
const curves = computed(() => {
  const out: { id: string, key: string, d: string, severity: OverlapConflict['severity'], i: number }[] = []
  let i = 0
  for (const c of model.value.conflicts) {
    const b = badgePos.value.get(c.id)
    if (!b) continue
    for (const k of c.keys) {
      const a = agentPos.value.get(k)
      if (!a) continue
      const fromRight = a.side === 'L'
      const x1 = fromRight ? a.x + chipW.value : a.x
      // Curves end under the badge's centre; the opaque badge hides the rest
      const x2 = b.cx
      const dx = (x2 - x1) * 0.55
      out.push({ id: c.id, key: k, d: `M${x1} ${a.y}C${x1 + dx} ${a.y} ${x2 - dx} ${b.y} ${x2} ${b.y}`, severity: c.severity, i: i++ })
    }
  }
  return out
})

const badgeEls = ref<Record<string, HTMLElement>>({})
function measure() {
  if (root.value) mapW.value = root.value.querySelector<HTMLElement>('[data-map]')?.clientWidth ?? mapW.value
  const next: Record<string, number> = {}
  for (const [id, el] of Object.entries(badgeEls.value)) next[id] = el.offsetWidth
  badgeW.value = next
}
let ro: ResizeObserver | undefined
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    ro = new ResizeObserver(measure)
    ro.observe(root.value)
  }
  watch(() => model.value.conflicts.map(c => c.id + c.label).join('|'), () => nextTick(measure))
  document.addEventListener('pointerdown', onDocDown)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocDown)
})

/* ---------- Selection and pointing ---------- */
const innerConflict = ref<string | null>(null)
const innerAgent = ref<string | null>(null)
const innerHighlight = ref<string | null>(null)
const hoverAgent = ref<string | null>(null)
const openConflict = computed(() => (props.selectedConflictId !== undefined ? props.selectedConflictId : innerConflict.value))
const openAgent = computed(() => {
  if (props.selectedPersonId === undefined) return innerAgent.value
  if (!props.selectedPersonId) return null
  if (innerAgent.value && model.value.agents.get(innerAgent.value)?.personId === props.selectedPersonId) return innerAgent.value
  return [...model.value.agents.values()].find(a => a.personId === props.selectedPersonId)?.key ?? null
})
const highlight = computed(() => (props.highlightedConflictId !== undefined ? props.highlightedConflictId : innerHighlight.value))

function setHighlight(id: string | null) {
  innerHighlight.value = id
  emit('update:highlightedConflictId', id)
}
const litConflicts = computed(() => {
  if (highlight.value) return new Set([highlight.value])
  if (hoverAgent.value) return new Set(conflictsOf(hoverAgent.value).map(c => c.id))
  if (openConflict.value) return new Set([openConflict.value])
  if (openAgent.value) return new Set(conflictsOf(openAgent.value).map(c => c.id))
  return null
})
const litAgents = computed(() => {
  const set = litConflicts.value
  if (!set) return null
  return new Set(model.value.conflicts.filter(c => set.has(c.id)).flatMap(c => c.keys))
})

let returnTo: HTMLElement | null = null
const cardEl = ref<HTMLElement>()
function openConflictCard(id: string, e: MouseEvent) {
  returnTo = e.currentTarget as HTMLElement
  const next = openConflict.value === id ? null : id
  innerConflict.value = next
  innerAgent.value = null
  emit('update:selectedConflictId', next)
  if (openAgent.value) emit('update:selectedPersonId', null)
}
function openAgentCard(key: string, e: MouseEvent) {
  returnTo = e.currentTarget as HTMLElement
  const next = openAgent.value === key ? null : key
  innerAgent.value = next
  innerConflict.value = null
  emit('update:selectedPersonId', next ? model.value.agents.get(next)!.personId : null)
  if (openConflict.value) emit('update:selectedConflictId', null)
}
function closeCards(restore = true) {
  if (!openConflict.value && !openAgent.value) return
  if (openConflict.value) emit('update:selectedConflictId', null)
  if (openAgent.value) emit('update:selectedPersonId', null)
  innerConflict.value = null
  innerAgent.value = null
  if (restore) void nextTick(() => returnTo?.focus())
}
function onDocDown(e: PointerEvent) {
  const t = e.target as Node
  if (cardEl.value?.contains(t) || returnTo?.contains(t)) return
  closeCards(false)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && (openConflict.value || openAgent.value)) {
    e.preventDefault()
    closeCards()
  }
}

const card = computed(() => {
  if (openConflict.value) {
    const c = model.value.conflicts.find(x => x.id === openConflict.value)
    const b = badgePos.value.get(openConflict.value)
    return c && b ? { kind: 'conflict' as const, c, x: b.cx, y: b.y } : null
  }
  if (openAgent.value) {
    const a = model.value.agents.get(openAgent.value)
    const p = agentPos.value.get(openAgent.value)
    return a && p ? { kind: 'agent' as const, a, x: p.x + chipW.value / 2, y: p.y } : null
  }
  return null
})
const cardStyle = computed(() => {
  const c = card.value
  if (!c) return {}
  const w = Math.min(CARD_W, mapW.value)
  const left = Math.max(0, Math.min(c.x - w / 2, mapW.value - w))
  // Below what was clicked if it fits, otherwise above
  return c.y + 20 + 170 < mapH.value || c.y < 190
    ? { left: `${left}px`, top: `${c.y + 20}px`, width: `${w}px` }
    : { left: `${left}px`, bottom: `${mapH.value - c.y + 20}px`, width: `${w}px` }
})

function agentLabel(a: Agent) {
  const p = personMap.value.get(a.personId)!
  const n = conflictsOf(a.key).length
  return `${p.name}’s ${a.agentName}, ${n} ${n === 1 ? 'overlap' : 'overlaps'}`
}
function harness(a: Agent) {
  return a.harness ? props.harnesses[a.harness] : undefined
}
</script>

<template>
  <section
    ref="root"
    class="aom relative w-full rounded-[14px] bg-(--aom-card) px-[18px] pt-4 pb-3.5 text-[13px] leading-5 tracking-[-0.15px] text-(--aom-body) shadow-(--aom-shadow)"
    :aria-label="title"
    @keydown="onKey"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h3 class="m-0 flex items-center gap-2 text-[13px] font-medium text-highlighted">
        {{ title }}
        <span v-if="model.conflicts.length" class="h-[18px] min-w-[18px] rounded-[4px] bg-(--aom-pill) px-[5px] text-center text-[11px] leading-[18px] font-medium text-(--aom-body) tabular-nums">{{ model.conflicts.length }}</span>
      </h3>
      <ul v-if="model.conflicts.length" class="m-0 ml-auto flex list-none flex-wrap gap-x-3 p-0 text-xs leading-4 text-(--aom-muted)">
        <li v-for="(s, key) in SEVERITY" :key="key" class="flex items-center gap-1.5">
          <span class="size-1.5 rounded-full" :style="{ background: `var(--aom-${s.key})` }" aria-hidden="true" />{{ s.word }}
        </li>
      </ul>
    </div>

    <p v-if="!model.conflicts.length" class="m-0 mt-6 mb-2 flex items-center gap-2 text-(--aom-muted)">
      <UIcon name="i-lucide-circle-check" class="size-4 text-success" />
      No overlaps right now – everyone’s agents are in sync
    </p>

    <div v-else data-map class="relative mt-1" :style="{ height: `${mapH}px` }">
      <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="mapW" :height="mapH" aria-hidden="true">
        <path
          v-for="c in curves"
          :key="`${c.id}-${c.key}`"
          :d="c.d"
          fill="none"
          :stroke="`var(--aom-${SEVERITY[c.severity].key})`"
          stroke-width="1.25"
          :stroke-dasharray="c.severity === 'low' ? '3 4' : undefined"
          class="aom-curve"
          :pathLength="c.severity === 'low' ? undefined : 1"
          :style="{
            '--aom-delay': `${120 + c.i * 20}ms`,
            strokeOpacity: litConflicts ? (litConflicts.has(c.id) ? 0.9 : 0.1) : 0.32,
          }"
        />
      </svg>

      <!-- Agents -->
      <button
        v-for="[key, a] in model.agents"
        :key="key"
        type="button"
        class="aom-chip absolute z-1 flex cursor-pointer items-center gap-2 rounded-lg bg-(--aom-card) pr-2.5 pl-2 text-left text-(--aom-fg) shadow-(--aom-shadow) transition-[opacity,background-color] duration-300 hover:bg-(--aom-chip-hover) focus-visible:outline-2 focus-visible:outline-primary"
        :class="[litAgents && !litAgents.has(key) && 'opacity-45', openAgent === key && 'bg-(--aom-chip-hover)']"
        :style="{ left: `${agentPos.get(key)?.x}px`, top: `${(agentPos.get(key)?.y ?? 0) - CHIP_H / 2}px`, width: `${chipW}px`, height: `${CHIP_H}px` }"
        :aria-label="agentLabel(a)"
        :aria-expanded="openAgent === key"
        :aria-controls="openAgent === key ? `${uid}-card` : undefined"
        @click="openAgentCard(key, $event)"
        @pointerenter="hoverAgent = key"
        @pointerleave="hoverAgent = null"
        @focus="hoverAgent = key"
        @blur="hoverAgent = null"
      >
        <PixelMark v-bind="MARK" :cells="markOf(key, a.pattern)" :twinkle="!!litAgents?.has(key)" :color="a.color" />
        <span class="shrink-0 truncate font-medium" dir="auto">{{ firstName(personMap.get(a.personId)!.name) }}</span>
        <span class="flex min-w-0 items-center gap-[5px] text-(--aom-muted)">
          <span v-if="harness(a)?.logo" class="flex shrink-0 text-highlighted" aria-hidden="true">
            <UIcon v-if="typeof harness(a)!.logo === 'string'" :name="harness(a)!.logo as string" class="size-3.5" />
            <component :is="harness(a)!.logo" v-else />
          </span>
          <span v-if="!narrow" class="min-w-0 truncate">{{ a.agentName }}</span>
        </span>
      </button>

      <!-- Conflicts -->
      <button
        v-for="(c, i) in model.conflicts"
        :key="c.id"
        :ref="el => { if (el) badgeEls[c.id] = el as HTMLElement }"
        type="button"
        class="aom-badge absolute z-2 inline-flex h-[22px] max-w-40 cursor-pointer items-center rounded-md px-2 text-[13px] whitespace-nowrap transition-opacity duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        :class="[
          c.severity === 'high' && 'aom-breathe',
          litConflicts && !litConflicts.has(c.id) && 'opacity-40',
          openConflict === c.id && 'aom-badge-open',
        ]"
        :style="{
          left: `${badgePos.get(c.id)?.cx ?? 0}px`,
          top: `${badgePos.get(c.id)?.y}px`,
          color: `var(--aom-${SEVERITY[c.severity].key}-text)`,
          backgroundImage: `linear-gradient(var(--aom-${SEVERITY[c.severity].key}-tint), var(--aom-${SEVERITY[c.severity].key}-tint))`,
          animationDelay: `${160 + i * 50}ms`,
        }"
        :aria-label="`${c.label} – ${SEVERITY[c.severity].word}: ${c.title}`"
        :aria-expanded="openConflict === c.id"
        :aria-controls="openConflict === c.id ? `${uid}-card` : undefined"
        @click="openConflictCard(c.id, $event)"
        @pointerenter="setHighlight(c.id)"
        @pointerleave="setHighlight(null)"
        @focus="setHighlight(c.id)"
        @blur="setHighlight(null)"
      >
        <span class="truncate">{{ c.label }}</span>
      </button>

      <!-- Card -->
      <div
        v-if="card"
        :id="`${uid}-card`"
        ref="cardEl"
        class="aom-card absolute z-20 rounded-xl bg-(--aom-card) p-3.5 shadow-lg ring ring-default"
        :style="cardStyle"
        role="dialog"
        :aria-label="card.kind === 'conflict' ? card.c.label : agentLabel(card.a)"
      >
        <template v-if="card.kind === 'conflict'">
          <div class="flex items-center gap-2">
            <span
              class="max-w-40 truncate rounded-md px-1.5 py-0.5 text-[12.5px]"
              :style="{ color: `var(--aom-${SEVERITY[card.c.severity].key}-text)`, background: `linear-gradient(var(--aom-${SEVERITY[card.c.severity].key}-tint), var(--aom-${SEVERITY[card.c.severity].key}-tint))` }"
            >{{ card.c.label }}</span>
            <span class="ml-auto shrink-0 text-(--aom-muted)">{{ SEVERITY[card.c.severity].word }}</span>
          </div>
          <p class="m-0 mt-2.5 text-[13.5px] leading-snug text-highlighted" dir="auto">
            {{ card.c.title }}
          </p>
          <ul class="m-0 mt-2.5 list-none border-t border-(--aom-line) p-0 pt-2">
            <li v-for="k in card.c.keys" :key="k" class="flex h-7 items-center gap-2">
              <PixelMark v-bind="MARK" :cells="markOf(k, model.agents.get(k)!.pattern)" :color="model.agents.get(k)!.color" />
              <span class="font-medium text-(--aom-fg)">{{ firstName(personMap.get(model.agents.get(k)!.personId)!.name) }}</span>
              <span v-if="harness(model.agents.get(k)!)?.logo" class="flex text-highlighted" aria-hidden="true">
                <UIcon v-if="typeof harness(model.agents.get(k)!)!.logo === 'string'" :name="harness(model.agents.get(k)!)!.logo as string" class="size-3.5" />
                <component :is="harness(model.agents.get(k)!)!.logo" v-else />
              </span>
              <span class="min-w-0 truncate text-(--aom-muted)">{{ model.agents.get(k)!.agentName }}</span>
            </li>
          </ul>
        </template>
        <template v-else>
          <div class="flex items-center gap-2">
            <PixelMark v-bind="MARK" :cells="markOf(card.a.key, card.a.pattern)" :color="card.a.color" />
            <span class="font-medium text-(--aom-fg)">{{ personMap.get(card.a.personId)!.name }}</span>
            <span class="min-w-0 truncate text-(--aom-muted)">· {{ card.a.agentName }}</span>
          </div>
          <p v-if="personMap.get(card.a.personId)!.note" class="m-0 mt-1.5 text-(--aom-muted)">
            {{ personMap.get(card.a.personId)!.note }}
          </p>
          <ul class="m-0 mt-2.5 grid list-none gap-1.5 border-t border-(--aom-line) p-0 pt-2.5">
            <li v-for="c in conflictsOf(card.a.key)" :key="c.id" class="flex items-start gap-2">
              <span
                class="mt-px max-w-28 shrink-0 truncate rounded px-1.5 text-[12px]"
                :style="{ color: `var(--aom-${SEVERITY[c.severity].key}-text)`, background: `linear-gradient(var(--aom-${SEVERITY[c.severity].key}-tint), var(--aom-${SEVERITY[c.severity].key}-tint))` }"
              >{{ c.label }}</span>
              <span class="min-w-0">{{ c.title }}</span>
            </li>
          </ul>
        </template>
      </div>
    </div>

    <p v-if="model.conflicts.length && inSync.length" class="m-0 mt-1 flex items-center gap-2 border-t border-(--aom-line) pt-2.5 text-xs leading-4 text-(--aom-muted)">
      <PixelMark v-bind="MARK" color="var(--aom-fg)" class="opacity-40" />
      <span>{{ inSync.map(p => firstName(p.name)).join(', ') }} {{ inSync.length === 1 ? 'is' : 'are' }} in sync</span>
    </p>
  </section>
</template>

<style>
.aom {
  --aom-card: var(--ui-bg);
  --aom-fg: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent);
  --aom-body: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
  --aom-muted: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent);
  --aom-pill: rgb(0 0 0 / 0.04);
  --aom-line: rgb(0 0 0 / 0.06);
  --aom-chip-hover: rgb(0 0 0 / 0.03);
  --aom-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --aom-high: #e5484d;
  --aom-high-text: rgb(215 36 0 / 0.855);
  --aom-high-tint: rgb(245 43 0 / 0.094);
  --aom-mid: #e8a200;
  --aom-mid-text: #b25e00;
  --aom-mid-tint: rgb(255 156 0 / 0.16);
  --aom-low: rgb(0 0 0 / 0.3);
  --aom-low-text: rgb(0 0 0 / 0.61);
  --aom-low-tint: rgb(0 0 0 / 0.05);
  --aom-purple: rgb(166 81 240 / 0.85);
  --aom-blue: rgb(0 96 226 / 0.78);
  --aom-pink: rgb(238 62 158 / 0.78);
  --aom-green: rgb(95 200 138 / 0.8);
  --aom-cyan: rgb(20 179 240 / 0.8);
  --aom-orange: rgb(242 138 46 / 0.82);
}
.dark .aom {
  --aom-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --aom-fg: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent);
  --aom-body: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
  --aom-muted: color-mix(in srgb, var(--ui-text-highlighted) 46%, transparent);
  --aom-pill: rgb(255 255 255 / 0.07);
  --aom-line: rgb(255 255 255 / 0.1);
  --aom-chip-hover: rgb(255 255 255 / 0.04);
  --aom-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --aom-high: #ff6369;
  --aom-high-text: #ff8f8a;
  --aom-high-tint: rgb(255 90 80 / 0.16);
  --aom-mid: #e6c24d;
  --aom-mid-text: #ffb35c;
  --aom-mid-tint: rgb(255 170 60 / 0.16);
  --aom-low: rgb(255 255 255 / 0.34);
  --aom-low-text: rgb(255 255 255 / 0.7);
  --aom-low-tint: rgb(255 255 255 / 0.08);
  --aom-blue: rgb(77 141 255 / 0.85);
}
.aom-curve {
  stroke-dashoffset: 0;
  animation: aom-draw 720ms cubic-bezier(0.32, 0.72, 0.24, 1) var(--aom-delay, 0ms) backwards;
  transition: stroke-opacity 280ms ease;
}
.aom-curve[stroke-dasharray] {
  animation-name: aom-fade;
}
.aom-badge {
  background-color: var(--aom-card);
  transform: translate(-50%, -50%);
  animation: aom-settle 360ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.aom-badge-open {
  box-shadow: 0 0 0 1.5px currentColor;
}
.aom-breathe::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  animation: aom-breathe 2.4s ease-in-out infinite;
  pointer-events: none;
}
.aom-chip {
  animation: aom-fade 360ms ease backwards;
}
.aom-card {
  animation: aom-drop 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
@keyframes aom-draw {
  from { stroke-dasharray: 1; stroke-dashoffset: 1; }
  to { stroke-dasharray: 1; stroke-dashoffset: 0; }
}
@keyframes aom-fade {
  from { opacity: 0; }
}
@keyframes aom-settle {
  from { opacity: 0; transform: translate(-50%, -50%) scale(0.92); }
}
@keyframes aom-breathe {
  0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--aom-high) 40%, transparent); }
  50% { box-shadow: 0 0 0 4px transparent; }
}
@keyframes aom-drop {
  from { opacity: 0; transform: translateY(-4px); }
}
@media (prefers-reduced-motion: reduce) {
  .aom *, .aom *::after { animation: none !important; transition-duration: 1ms !important; }
}
</style>
