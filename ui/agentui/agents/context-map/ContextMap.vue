<script lang="ts">
import { easeOutCubic, kTokens, springStep, treemap } from './layout'

export type ContextKind = 'system' | 'tools' | 'memory' | 'file' | 'chat' | 'result' | 'summary'
export interface ContextItem { label: string, icon?: string }
export interface ContextBlock {
  id: string
  label: string
  kind: ContextKind
  tokens: number
  /** One line on the card, e.g. "Read at 0:09" */
  detail?: string
  /** Iconify name before the label */
  icon?: string
  /** Listed on the card */
  items?: ContextItem[]
}
export interface ContextAgent { id: string, name: string, limit: number, icon?: string, iconColor?: string }
export interface ContextCompaction {
  /** The blocks just before the last compaction */
  before: ContextBlock[]
  /** Ids folded into the summary */
  summarized?: string[]
  /** Ids left out */
  dropped?: string[]
  /** Id of the summary block in the current blocks */
  summary?: string
}

export const KIND_NAME: Record<ContextKind, string> = {
  system: 'System prompt',
  tools: 'Tools',
  memory: 'Memory',
  file: 'File',
  chat: 'Chat',
  result: 'Tool result',
  summary: 'Summary',
}
const FREE = '__free'
const INSET = 4.5
const GAP = 3
const TEXT_MS = 750
export { kTokens }

interface Entry {
  id: string
  block: ContextBlock
  target: number
  value: number
  vel: number
  leaving: boolean
}
/** A number that eases to its target, for the counts shown as text */
class Count {
  from = 0
  to = 0
  t0 = 0
  constructor(v: number) {
    this.from = v
    this.to = v
  }

  at(now: number) {
    return this.from + (this.to - this.from) * easeOutCubic((now - this.t0) / TEXT_MS)
  }

  set(v: number, now: number, jump = false) {
    if (v === this.to) return
    this.from = jump ? v : this.at(now)
    this.to = v
    this.t0 = now
  }

  busy(now: number) {
    return now - this.t0 < TEXT_MS
  }
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import GlintText from '../_shared/GlintText.vue'

export interface ContextMapProps {
  blocks: ContextBlock[]
  /** The window's size in tokens – the current agent's limit wins */
  limit?: number
  /** The model, next to the title – its logo goes in the model-icon slot */
  model?: string
  agents?: ContextAgent[]
  /** Controlled agent id, for v-model:agent */
  agent?: string
  /** The last compaction; null keeps the line under the map as "not compacted yet" */
  compaction?: ContextCompaction | null
  /** Controlled side of the compaction, for v-model:view */
  view?: 'before' | 'after'
  /** A short status in the bar, e.g. "Compacting" */
  status?: string
  title?: string
}

const props = withDefaults(defineProps<ContextMapProps>(), {
  limit: 200_000,
  agent: undefined,
  compaction: undefined,
  view: undefined,
  title: 'Context',
})
const emit = defineEmits<{
  'update:agent': [id: string]
  'update:view': [view: 'before' | 'after']
  'select': [block: ContextBlock | null]
}>()
defineSlots<{ 'model-icon'?: () => unknown, 'agent-icon'?: (p: { agent: ContextAgent }) => unknown }>()

const uid = useId()

// Agent menu
const agentState = ref(props.agents?.[0]?.id)
const agentId = computed(() => props.agent ?? agentState.value)
const current = computed(() => props.agents?.find(a => a.id === agentId.value))
const limit = computed(() => current.value?.limit ?? props.limit)
const menuOpen = ref(false)
const menuActive = ref(0)
const menuBtn = ref<HTMLButtonElement>()
const menuList = ref<HTMLElement>()
function openMenu() {
  menuOpen.value = true
  menuActive.value = Math.max(0, props.agents?.findIndex(a => a.id === agentId.value) ?? 0)
  nextTick(() => menuList.value?.focus())
}
function pickAgent(i: number) {
  const a = props.agents?.[i]
  menuOpen.value = false
  menuBtn.value?.focus()
  if (!a || a.id === agentId.value) return
  if (props.agent === undefined) agentState.value = a.id
  emit('update:agent', a.id)
}
function onMenuKey(e: KeyboardEvent) {
  const n = props.agents?.length ?? 0
  if (e.key === 'ArrowDown') menuActive.value = (menuActive.value + 1) % n
  else if (e.key === 'ArrowUp') menuActive.value = (menuActive.value - 1 + n) % n
  else if (e.key === 'Enter' || e.key === ' ') pickAgent(menuActive.value)
  else if (e.key === 'Escape') {
    menuOpen.value = false
    menuBtn.value?.focus()
  }
  else if (e.key === 'Tab') menuOpen.value = false
  else return
  e.preventDefault()
}

// Before | After
const viewState = ref<'before' | 'after'>('after')
const view = computed(() => (props.compaction ? props.view ?? viewState.value : 'after'))
const before = computed(() => view.value === 'before' && !!props.compaction)
function setView(v: 'before' | 'after') {
  if (props.view === undefined) viewState.value = v
  emit('update:view', v)
}
watch(() => props.compaction, (c, o) => {
  if (c && c !== o && props.view === undefined) viewState.value = 'after'
})

const fate = (id: string) => (props.compaction?.summarized?.includes(id) ? 'summarized' : props.compaction?.dropped?.includes(id) ? 'dropped' : 'kept')
const shown = computed(() => (before.value ? props.compaction!.before : props.blocks))
const usedTarget = computed(() => shown.value.reduce((n, b) => n + Math.max(0, b.tokens), 0))

// Motion: tile sizes follow a spring, the numbers ease – the layout is rebuilt from them on every tick
const reduced = ref(false)
let entries: Entry[] = []
const counts = new Map<string, Count>()
const usedCount = new Count(0)
const freeCount = new Count(0)
const frame = shallowRef(0)
const moving = ref(false)
/** Small shifts need fewer ticks than a part that springs in */
const pace = ref(60)
// The clock stands at 0 until mount, so server and client render the same first frame
let live = false
const now = () => (live ? performance.now() : 0)

function sync() {
  const t = now()
  const next = shown.value
  const ids = new Set(next.map(b => b.id))
  const old = entries
  const byId = new Map(old.map(e => [e.id, e]))
  const list: Entry[] = next.map((b) => {
    const e = byId.get(b.id) ?? { id: b.id, block: b, target: 0, value: 0, vel: 0, leaving: false }
    e.block = b
    e.target = Math.max(0, b.tokens)
    e.leaving = false
    return e
  })
  // Parts that leave stay where they were, shrinking, until they are gone
  for (let i = old.length - 1; i >= 0; i--) {
    const e = old[i]!
    if (ids.has(e.id)) continue
    e.target = 0
    e.leaving = true
    let at = list.length
    for (let j = i + 1; j < old.length; j++) {
      const k = list.indexOf(old[j]!)
      if (k >= 0) {
        at = k
        break
      }
    }
    list.splice(at, 0, e)
  }
  entries = list
  for (const e of entries) {
    let c = counts.get(e.id)
    if (!c) counts.set(e.id, (c = new Count(0)))
    c.set(e.target, t, reduced.value)
    if (reduced.value) {
      e.value = e.target
      e.vel = 0
    }
  }
  usedCount.set(usedTarget.value, t, reduced.value)
  freeCount.set(Math.max(0, limit.value - usedTarget.value), t, reduced.value)
  kick()
}

function tick(ms: number) {
  const t = now()
  const dt = Math.min(0.1, ms / 1000)
  // Short steps keep the spring stable on slow ticks
  const steps = Math.max(4, Math.ceil(dt / 0.005))
  let busy = false
  let speed = 0
  for (const e of entries) {
    for (let s = 0; s < steps; s++) [e.value, e.vel] = springStep(e.value, e.vel, e.target, dt / steps)
    speed = Math.max(speed, Math.abs(e.vel))
    if (Math.abs(e.target - e.value) < 0.5 && Math.abs(e.vel) < 1) {
      e.value = e.target
      e.vel = 0
    }
    else busy = true
  }
  const gone = entries.filter(e => e.leaving && e.value <= 0.5)
  if (gone.length) {
    entries = entries.filter(e => !gone.includes(e))
    for (const e of gone) counts.delete(e.id)
  }
  if (usedCount.busy(t) || freeCount.busy(t) || [...counts.values()].some(c => c.busy(t))) busy = true
  frame.value++
  // About how far a tile's edge moves, in px a second
  const px = (speed / limit.value) * size.value.w * 2
  pace.value = px > 60 ? 60 : px > 20 ? 30 : 15
  moving.value = busy
}
function kick() {
  if (live) moving.value = true
}
watch([shown, limit], sync, { deep: true, immediate: true })
onMounted(() => {
  live = true
  const t = now()
  for (const c of [usedCount, freeCount, ...counts.values()]) c.t0 = t
  kick()
})
onBeforeUnmount(() => {
  live = false
})

// Layout – measured so the cuts follow the area's shape
const area = ref<HTMLElement>()
useTicker(area, tick, { active: moving, fps: pace })
const size = ref({ w: 680, h: 280 })
let ro: ResizeObserver | undefined
onMounted(() => {
  reduced.value = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  if (!area.value) return
  ro = new ResizeObserver(() => (size.value = { w: area.value!.clientWidth, h: area.value!.clientHeight }))
  ro.observe(area.value)
})
onBeforeUnmount(() => ro?.disconnect())

const display = computed(() => {
  void frame.value
  const t = now()
  return {
    used: usedCount.at(t),
    free: freeCount.at(t),
    count: (id: string) => counts.get(id)?.at(t) ?? 0,
  }
})
const pct = computed(() => Math.round((display.value.used / limit.value) * 100))
const tone = computed(() => (pct.value >= 96 ? 'red' : pct.value >= 80 ? 'amber' : ''))

// The numbers in the tiles' names follow once a second
function nameOf(id: string, b: ContextBlock | null, value: number, old: boolean) {
  if (id === FREE || !b) return `Free – ${kTokens(value)} tokens`
  return `${b.label}, ${KIND_NAME[b.kind]} – ${kTokens(b.tokens)} tokens${old ? `, ${fate(b.id)}` : ''}`
}
const names = shallowRef(new Map<string, string>())
function rename() {
  const free = Math.max(0, limit.value - entries.reduce((n, e) => n + e.value, 0))
  names.value = new Map([...entries.map(e => [e.id, nameOf(e.id, e.block, 0, before.value)] as const), [FREE, nameOf(FREE, null, free, false)]])
}
useTicker(area, rename, { active: moving, fps: 1 })
watch([moving, before], () => rename())

// Finer steps than a screen shows would only cost work
const tenth = (v: number) => Math.round(v * 10) / 10
const tiles = computed(() => {
  void frame.value
  const sum = entries.reduce((n, e) => n + e.value, 0)
  const list = [
    ...entries.map(e => ({ id: e.id, value: e.value, entry: e as Entry | null })),
    { id: FREE, value: Math.max(0, limit.value - sum), entry: null as Entry | null },
  ]
  const { w, h } = size.value
  const d = display.value
  return treemap(list, { x: INSET, y: INSET, w: w - 2 * INSET + GAP, h: h - 2 * INSET + GAP }).map((t) => {
    const tw = Math.max(0, t.rect.w - GAP)
    const th = Math.max(0, t.rect.h - GAP)
    const b = t.entry?.block ?? null
    const label = tw >= 44 && th >= 30
    const num = kTokens(b ? d.count(t.id) : d.free)
    const tag = !b ? '' : before.value ? fate(b.id) : KIND_NAME[b.kind]
    return {
      id: t.id,
      block: b,
      value: t.value,
      leaving: !!t.entry?.leaving,
      rect: { x: t.rect.x, y: t.rect.y, w: tw, h: th },
      // A string: Vue leaves an unchanged one alone, but writes every part of an object again
      style: `transform:translate(${tenth(t.rect.x)}px, ${tenth(t.rect.y)}px);width:${tenth(tw)}px;height:${tenth(th)}px;border-radius:${tenth(Math.min(6, tw / 2, th / 2))}px`,
      label,
      sub: label && th >= 42,
      num,
      tag,
      name: names.value.get(t.id) ?? nameOf(t.id, b, t.value, before.value),
      // The kind shows on wide tiles only, cut off by the fade when it runs long
      tagFits: !!tag && tw >= 119,
      fate: before.value && b ? fate(b.id) : undefined,
    }
  })
})

// Card: hover shows, click pins
const hover = ref<string | null>(null)
const pinned = ref<string | null>(null)
const cardId = computed(() => pinned.value ?? hover.value)
const card = computed(() => tiles.value.find(t => t.id === cardId.value) ?? null)
watch(() => tiles.value.map(t => t.id).join('|'), () => {
  if (pinned.value && !tiles.value.some(t => t.id === pinned.value)) pinned.value = null
  if (hover.value && !tiles.value.some(t => t.id === hover.value)) hover.value = null
})
function onTileClick(t: (typeof tiles.value)[number]) {
  pinned.value = pinned.value === t.id ? null : t.id
  emit('select', t.block)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && (pinned.value || menuOpen.value)) {
    pinned.value = null
    menuOpen.value = false
  }
}
function onDocDown(e: PointerEvent) {
  if (!(e.target as HTMLElement).closest(`[data-cmpc='${uid}']`)) {
    pinned.value = null
    menuOpen.value = false
  }
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))
const cardPos = computed(() => {
  const t = card.value
  if (!t) return {}
  const { w, h } = size.value
  const right = t.rect.x + t.rect.w
  const left = right + 236 + 6 <= w ? right + 6 : Math.max(0, t.rect.x - 236 - 6)
  return { left: `${left}px`, top: `${Math.min(t.rect.y, h - 120)}px` }
})

// The line under the map
const summary = computed(() => {
  const c = props.compaction
  if (!c) return null
  const sum = (ids: (b: ContextBlock) => boolean) => c.before.filter(ids).reduce((n, b) => n + b.tokens, 0)
  const kept = c.before.filter(b => fate(b.id) === 'kept')
  const sumBlock = props.blocks.find(b => b.id === c.summary)
  return {
    from: sum(() => true),
    kept: kept.length,
    keptTokens: sum(b => fate(b.id) === 'kept'),
    summarized: c.summarized?.length ?? 0,
    summarizedTokens: sum(b => fate(b.id) === 'summarized'),
    into: sumBlock?.tokens ?? 0,
    dropped: c.dropped?.length ?? 0,
    droppedTokens: sum(b => fate(b.id) === 'dropped'),
  }
})
const afterTotal = computed(() => props.blocks.reduce((n, b) => n + b.tokens, 0))
</script>

<template>
  <section class="cmpc @container w-full min-w-0 text-[13px]" :data-cmpc="uid" :aria-labelledby="`${uid}-t`" @keydown="onKey">
    <header class="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
      <svg class="size-4 shrink-0 text-(--ui-cmpc-logo)" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="2" y="2" width="7" height="12.4" rx="1.6" fill="currentColor" />
        <rect x="10" y="2" width="4.2" height="6" rx="1.2" fill="currentColor" opacity="0.6" />
        <rect x="10" y="9.2" width="4.2" height="5.2" rx="1.2" fill="currentColor" opacity="0.3" />
      </svg>
      <h3 :id="`${uid}-t`" class="m-0 shrink-0 text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>

      <div v-if="agents?.length" class="relative flex h-5 min-w-0 items-center">
        <button
          ref="menuBtn"
          type="button"
          class="cmpc-chip"
          aria-haspopup="listbox"
          :aria-expanded="menuOpen"
          :aria-label="`Agent: ${current?.name}, ${kTokens(limit)} window`"
          @click="menuOpen ? (menuOpen = false) : openMenu()"
          @keydown.down.prevent="openMenu()"
        >
          <slot v-if="current" name="agent-icon" :agent="current">
            <UIcon v-if="current.icon" :name="current.icon" class="size-3.5 shrink-0" :style="{ color: current.iconColor }" />
          </slot>
          <span class="truncate">{{ current?.name }}</span>
          <span class="cmpc-tag">{{ kTokens(limit) }}</span>
          <UIcon name="i-lucide-chevron-down" class="cmpc-chev size-3 shrink-0" :class="menuOpen && 'rotate-180'" />
        </button>
        <Transition name="cmpc-pop">
          <ul
            v-if="menuOpen"
            ref="menuList"
            role="listbox"
            tabindex="-1"
            class="cmpc-menu absolute top-full left-0 z-30 m-0 mt-2.5 min-w-full list-none p-1 outline-none"
            :aria-activedescendant="`${uid}-a${menuActive}`"
            @keydown="onMenuKey"
          >
            <li
              v-for="(a, i) in agents"
              :id="`${uid}-a${i}`"
              :key="a.id"
              role="option"
              :aria-selected="a.id === agentId"
              class="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 whitespace-nowrap text-(--ui-cmpc-strong)"
              :class="i === menuActive && 'bg-elevated'"
              @pointermove="menuActive = i"
              @click="pickAgent(i)"
            >
              <slot name="agent-icon" :agent="a">
                <UIcon v-if="a.icon" :name="a.icon" class="size-3.5 shrink-0" :style="{ color: a.iconColor }" />
              </slot>
              <span class="flex-1">{{ a.name }}</span>
              <span class="text-[11px] font-medium text-(--ui-cmpc-dim)">{{ kTokens(a.limit) }}</span>
            </li>
          </ul>
        </Transition>
      </div>
      <span v-else-if="model" class="flex min-w-0 items-center gap-1.5 text-(--ui-cmpc-muted)">
        <span v-if="$slots['model-icon']" class="grid size-3.5 shrink-0 place-items-center"><slot name="model-icon" /></span>
        <span class="truncate">{{ model }}</span>
        <span class="cmpc-tag">{{ kTokens(limit) }}</span>
      </span>

      <Transition name="cmpc-fade">
        <span v-if="status" class="cmpc-status" role="status">
          <svg class="cmpc-spin size-3 shrink-0" viewBox="0 0 16 16" aria-hidden="true">
            <line v-for="i in 8" :key="i" x1="8" y1="1.6" x2="8" y2="4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" :opacity="1 - (i - 1) * 0.11" :transform="`rotate(${(i - 1) * -45} 8 8)`" />
          </svg>{{ status }}
        </span>
      </Transition>

      <span class="ms-auto flex shrink-0 items-center gap-2.5">
        <Transition name="cmpc-fade">
          <span v-if="compaction" class="cmpc-seg" role="radiogroup" aria-label="Compare">
            <button v-for="v in (['before', 'after'] as const)" :key="v" type="button" role="radio" :aria-checked="view === v" @click="setView(v)">
              {{ v === 'before' ? 'Before' : 'After' }}
            </button>
          </span>
        </Transition>
        <span class="cmpc-nums text-[12px] leading-4 tabular-nums">
          <b class="cmpc-shine font-medium"><GlintText inline>{{ kTokens(display.used) }}</GlintText></b> / {{ kTokens(limit) }}
        </span>
        <span class="cmpc-pct" :data-tone="tone || undefined">{{ pct }}%</span>
      </span>
    </header>

    <div class="cmpc-frame relative mt-4">
      <ul ref="area" class="cmpc-area relative m-0 list-none p-0" :aria-label="title">
        <li
          v-for="t in tiles"
          :key="t.id"
          class="cmpc-tile"
          :style="t.style"
          :data-kind="t.block?.kind ?? 'free'"
          :data-fate="t.fate"
          :data-summary="!before && compaction?.summary === t.id ? '' : undefined"
          :data-on="cardId === t.id ? '' : undefined"
          :aria-hidden="t.leaving || undefined"
          :aria-label="t.name"
        >
          <button
            type="button"
            class="cmpc-hit"
            :aria-pressed="pinned === t.id"
            :aria-describedby="cardId === t.id ? `${uid}-card` : undefined"
            :aria-label="t.block?.label ?? 'Free'"
            @mouseenter="hover = t.id"
            @mouseleave="hover = null"
            @focus="hover = t.id"
            @blur="hover = null"
            @click="onTileClick(t)"
          />
          <span v-if="t.fate === 'summarized'" class="cmpc-badge" :class="!t.label && 'opacity-0'" aria-hidden="true">
            <UIcon name="i-lucide-fold-vertical" class="size-[11px]" />
          </span>
          <span class="cmpc-text" aria-hidden="true">
            <span class="cmpc-label" :class="!t.label && 'opacity-0'">
              <span v-if="t.block?.icon" class="cmpc-icon">
                <UIcon :name="t.block.icon" class="size-full" />
              </span>{{ t.block?.label ?? 'Free' }}
            </span>
            <span class="cmpc-sub" :class="!t.sub && 'opacity-0'">{{ t.num }}<span v-if="t.tag" class="cmpc-kind" :class="!t.tagFits && 'opacity-0'">{{ ' ' }}<span class="cmpc-roll"><Transition name="cmpc-roll"><span :key="t.tag">· {{ t.tag }}</span></Transition></span></span></span>
          </span>
        </li>
      </ul>

      <Transition name="cmpc-pop">
        <div
          v-if="card"
          :id="`${uid}-card`"
          class="cmpc-card pointer-events-none absolute z-20 w-[236px] rounded-xl p-3"
          :style="cardPos"
          role="tooltip"
        >
          <div class="flex items-baseline gap-2">
            <span class="min-w-0 truncate font-medium text-(--ui-cmpc-strong)">{{ card.block?.label ?? 'Free space' }}</span>
            <span class="ms-auto shrink-0 text-[12px] text-(--ui-cmpc-dim) tabular-nums">{{ kTokens(card.value) }}</span>
          </div>
          <p class="m-0 mt-0.5 text-[12px] text-(--ui-cmpc-muted)">
            <template v-if="card.block">{{ KIND_NAME[card.block.kind] }} · {{ Math.round((card.value / limit) * 100) }}% of the window<template v-if="card.block.detail"> · {{ card.block.detail }}</template></template>
            <template v-else>Room left before the window is full</template>
          </p>
          <ul v-if="card.block?.items?.length" class="m-0 mt-2 grid list-none gap-1 border-t border-default p-0 pt-2">
            <li v-for="it in card.block.items" :key="it.label" class="flex min-w-0 items-center gap-2 text-[12px] text-(--ui-cmpc-muted)">
              <UIcon :name="it.icon ?? 'i-lucide-dot'" class="size-3.5 shrink-0 text-(--ui-cmpc-dim)" />
              <span class="truncate">{{ it.label }}</span>
            </li>
          </ul>
        </div>
      </Transition>
    </div>

    <div class="cmpc-foot relative h-[26px] overflow-hidden text-[12px] leading-4" aria-live="polite">
      <Transition name="cmpc-line">
        <p v-if="summary" key="s" class="cmpc-line text-(--ui-cmpc-dim) tabular-nums">
          <b class="font-medium text-(--ui-cmpc-strong)">{{ kTokens(summary.from) }} → {{ kTokens(afterTotal) }}</b>
          <span class="cmpc-key" data-k="kept">{{ summary.kept }} kept · {{ kTokens(summary.keptTokens) }}</span>
          <span v-if="summary.summarized" class="cmpc-key" data-k="summarized">{{ summary.summarized }} summarized · {{ kTokens(summary.summarizedTokens) }} into {{ kTokens(summary.into) }}</span>
          <span v-if="summary.dropped" class="cmpc-key" data-k="dropped">{{ summary.dropped }} dropped · {{ kTokens(summary.droppedTokens) }}</span>
        </p>
        <p v-else-if="compaction === null" key="n" class="cmpc-line text-(--ui-cmpc-faint)">
          Not compacted yet – once it is, compare before and after here.
        </p>
      </Transition>
    </div>
  </section>
</template>

<style>
.cmpc {
  --ui-cmpc-strong: rgb(0 0 0 / 0.88);
  --ui-cmpc-muted: rgb(0 0 0 / 0.61);
  --ui-cmpc-dim: rgb(0 0 0 / 0.45);
  --ui-cmpc-faint: rgb(0 0 0 / 0.27);
  --ui-cmpc-fill: rgb(0 0 0 / 0.043);
  --ui-cmpc-raised: #fff;
  --ui-cmpc-raised-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ui-cmpc-logo: rgb(0 96 226 / 0.765);
  --ui-cmpc-area: #fff;
  --ui-cmpc-pct: rgb(0 0 0 / 0.05);
  --ui-cmpc-system-bg: rgb(0 0 0 / 0.05);
  --ui-cmpc-system-edge: rgb(0 0 0 / 0.11);
  --ui-cmpc-system-fg: rgb(0 0 0 / 0.61);
  --ui-cmpc-tools-bg: rgb(20 179 240 / 0.085);
  --ui-cmpc-tools-edge: rgb(20 179 240 / 0.28);
  --ui-cmpc-tools-fg: rgb(8 101 140);
  --ui-cmpc-memory-bg: rgb(166 81 240 / 0.1);
  --ui-cmpc-memory-edge: rgb(166 81 240 / 0.3);
  --ui-cmpc-memory-fg: rgb(138 53 214);
  --ui-cmpc-file-bg: rgb(0 96 226 / 0.08);
  --ui-cmpc-file-edge: rgb(0 96 226 / 0.26);
  --ui-cmpc-file-fg: rgb(0 112 214);
  --ui-cmpc-chat-bg: rgb(166 81 240 / 0.09);
  --ui-cmpc-chat-edge: rgb(166 81 240 / 0.28);
  --ui-cmpc-chat-fg: rgb(138 53 214);
  --ui-cmpc-result-bg: rgb(242 138 46 / 0.13);
  --ui-cmpc-result-edge: rgb(242 138 46 / 0.36);
  --ui-cmpc-result-fg: rgb(178 94 0);
  --ui-cmpc-summary-bg: rgb(95 200 138 / 0.13);
  --ui-cmpc-summary-edge: rgb(95 200 138 / 0.34);
  --ui-cmpc-summary-fg: rgb(22 103 59);
  --ui-cmpc-free-edge: rgb(0 0 0 / 0.14);
  --ui-cmpc-free-hatch: rgb(0 0 0 / 0.035);
  --ui-cmpc-amber-bg: rgb(242 138 46 / 0.14);
  --ui-cmpc-amber-fg: rgb(178 94 0);
  --ui-cmpc-red-bg: rgb(245 43 0 / 0.094);
  --ui-cmpc-red-fg: rgb(215 36 0 / 0.855);
  --ui-cmpc-key-bg: rgb(0 0 0 / 0.05);
  --ui-cmpc-key-edge: rgb(0 0 0 / 0.11);
  color: var(--ui-cmpc-muted);
}
.dark .cmpc,
[data-theme='dark'] .cmpc {
  --ui-cmpc-strong: rgb(255 255 255 / 0.9);
  --ui-cmpc-muted: rgb(255 255 255 / 0.62);
  --ui-cmpc-dim: rgb(255 255 255 / 0.45);
  --ui-cmpc-faint: rgb(255 255 255 / 0.28);
  --ui-cmpc-fill: rgb(255 255 255 / 0.07);
  --ui-cmpc-raised: rgb(35 35 38);
  --ui-cmpc-raised-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ui-cmpc-logo: rgb(79 176 254);
  --ui-cmpc-area: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --ui-cmpc-pct: rgb(0 0 0 / 0.05);
  --ui-cmpc-system-bg: rgb(255 255 255 / 0.07);
  --ui-cmpc-system-edge: rgb(255 255 255 / 0.14);
  --ui-cmpc-system-fg: rgb(255 255 255 / 0.7);
  --ui-cmpc-tools-bg: rgb(92 198 238 / 0.16);
  --ui-cmpc-tools-edge: rgb(92 198 238 / 0.42);
  --ui-cmpc-tools-fg: rgb(92 198 238);
  --ui-cmpc-memory-bg: rgb(185 138 240 / 0.18);
  --ui-cmpc-memory-edge: rgb(185 138 240 / 0.45);
  --ui-cmpc-memory-fg: rgb(215 188 246);
  --ui-cmpc-file-bg: rgb(79 176 254 / 0.18);
  --ui-cmpc-file-edge: rgb(79 176 254 / 0.45);
  --ui-cmpc-file-fg: rgb(139 203 254);
  --ui-cmpc-chat-bg: rgb(185 138 240 / 0.17);
  --ui-cmpc-chat-edge: rgb(185 138 240 / 0.42);
  --ui-cmpc-chat-fg: rgb(209 178 245);
  --ui-cmpc-result-bg: rgb(242 161 92 / 0.17);
  --ui-cmpc-result-edge: rgb(242 161 92 / 0.45);
  --ui-cmpc-result-fg: rgb(255 179 92);
  --ui-cmpc-summary-bg: rgb(125 207 159 / 0.17);
  --ui-cmpc-summary-edge: rgb(125 207 159 / 0.42);
  --ui-cmpc-summary-fg: rgb(125 207 159);
  --ui-cmpc-free-edge: rgb(255 255 255 / 0.16);
  --ui-cmpc-free-hatch: rgb(255 255 255 / 0.04);
  --ui-cmpc-amber-bg: rgb(242 161 92 / 0.18);
  --ui-cmpc-amber-fg: rgb(255 179 92);
  --ui-cmpc-red-bg: rgb(255 107 95 / 0.2);
  --ui-cmpc-red-fg: rgb(255 138 122);
  --ui-cmpc-key-bg: rgb(255 255 255 / 0.07);
  --ui-cmpc-key-edge: rgb(255 255 255 / 0.14);
}
.cmpc-chip {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 6px 0 8px;
  border-radius: 8px;
  background: var(--ui-cmpc-raised);
  box-shadow: var(--ui-cmpc-raised-ring);
  color: var(--ui-cmpc-muted);
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
  transition: box-shadow 160ms;
}
.cmpc-chip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cmpc-chev { color: var(--ui-cmpc-dim); transition: transform 180ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.cmpc-tag {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: 18px;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--ui-cmpc-fill);
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.cmpc-pct {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--ui-cmpc-pct);
  color: var(--ui-cmpc-muted);
  font-size: 11.5px;
  line-height: 20px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  transition: background-color 300ms, color 300ms;
}
.cmpc-pct[data-tone='amber'] { background: var(--ui-cmpc-amber-bg); color: var(--ui-cmpc-amber-fg); }
.cmpc-pct[data-tone='red'] { background: var(--ui-cmpc-red-bg); color: var(--ui-cmpc-red-fg); }
.cmpc-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px 0 6px;
  border-radius: 5px;
  background: var(--ui-cmpc-summary-bg);
  color: var(--ui-cmpc-summary-fg);
  font-size: 11.5px;
  line-height: 20px;
  font-weight: 500;
}
.cmpc-spin { animation: cmpc-spin 0.8s steps(8) infinite; }
.cmpc-seg {
  display: inline-flex;
  gap: 1px;
  height: 24px;
  padding: 2px;
  border-radius: 7px;
  background: var(--ui-cmpc-fill);
}
.cmpc-seg button {
  height: 20px;
  padding: 0 9px;
  border-radius: 5px;
  color: var(--ui-cmpc-dim);
  font-size: 11.5px;
  line-height: 16px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms, color 160ms, box-shadow 160ms;
}
.cmpc-seg button[aria-checked='true'] { background: var(--ui-cmpc-raised); color: var(--ui-cmpc-strong); box-shadow: var(--ui-cmpc-raised-ring); }
.cmpc-seg button:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cmpc-nums { color: var(--ui-cmpc-dim); white-space: nowrap; }
.cmpc-shine { color: var(--ui-cmpc-strong); --glint-band: 0.25; }
.cmpc-shine .glint { --glint-size: 3; --glint-from: -2; --glint-ms: 1100ms; }
.dark .cmpc-shine, [data-theme='dark'] .cmpc-shine { --glint-band: 0.39; }
.cmpc-area {
  height: 280px;
  border-radius: 10px;
  background: var(--ui-cmpc-area);
  box-shadow: var(--ui-cmpc-raised-ring);
}
.cmpc-tile {
  position: absolute;
  top: 0;
  left: 0;
  overflow: hidden;
  background: var(--bg);
  box-shadow: inset 0 0 0 0.5px var(--edge);
  color: var(--fg);
  transition: opacity 200ms, background-color 300ms, filter 200ms;
}
.cmpc-tile[data-kind='system'] { --bg: var(--ui-cmpc-system-bg); --edge: var(--ui-cmpc-system-edge); --fg: var(--ui-cmpc-system-fg); }
.cmpc-tile[data-kind='tools'] { --bg: var(--ui-cmpc-tools-bg); --edge: var(--ui-cmpc-tools-edge); --fg: var(--ui-cmpc-tools-fg); }
.cmpc-tile[data-kind='memory'] { --bg: var(--ui-cmpc-memory-bg); --edge: var(--ui-cmpc-memory-edge); --fg: var(--ui-cmpc-memory-fg); }
.cmpc-tile[data-kind='file'] { --bg: var(--ui-cmpc-file-bg); --edge: var(--ui-cmpc-file-edge); --fg: var(--ui-cmpc-file-fg); }
.cmpc-tile[data-kind='chat'] { --bg: var(--ui-cmpc-chat-bg); --edge: var(--ui-cmpc-chat-edge); --fg: var(--ui-cmpc-chat-fg); }
.cmpc-tile[data-kind='result'] { --bg: var(--ui-cmpc-result-bg); --edge: var(--ui-cmpc-result-edge); --fg: var(--ui-cmpc-result-fg); }
.cmpc-tile[data-kind='summary'] { --bg: var(--ui-cmpc-summary-bg); --edge: var(--ui-cmpc-summary-edge); --fg: var(--ui-cmpc-summary-fg); }
.cmpc-tile[data-kind='free'] {
  --bg: transparent;
  --edge: var(--ui-cmpc-free-edge);
  --fg: var(--ui-cmpc-dim);
  background-image: repeating-linear-gradient(135deg, transparent 0 6px, var(--ui-cmpc-free-hatch) 6px 7px);
  outline: 1px dashed var(--ui-cmpc-free-edge);
  outline-offset: -3px;
}
.cmpc-tile[data-summary] { box-shadow: inset 0 0 0 1px var(--edge); }
.cmpc-tile[data-fate='summarized'] {
  box-shadow: none;
  outline: 1px dashed color-mix(in srgb, var(--fg) 55%, transparent);
  outline-offset: -1.5px;
}
.cmpc-tile[data-fate='dropped'] { opacity: 0.42; filter: grayscale(1); }
.cmpc-tile[data-fate='dropped'] .cmpc-label { text-decoration: line-through; }
.cmpc-tile[data-on] { filter: brightness(0.97); }
.dark .cmpc-tile[data-on] { filter: brightness(1.18); }
.cmpc-hit { position: absolute; inset: 0; cursor: pointer; }
.cmpc-hit:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; border-radius: inherit; }
.cmpc-text { position: absolute; top: 7px; left: 9px; right: 0; pointer-events: none; }
.cmpc-label, .cmpc-sub {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  mask-image: linear-gradient(90deg, #000 calc(100% - 22px), transparent calc(100% - 4px));
  transition: opacity 200ms;
}
.cmpc-label { font-size: 12px; line-height: 16px; font-weight: 500; }
.cmpc-sub { font-size: 11.5px; line-height: 15px; opacity: 0.7; }
.cmpc-sub.opacity-0, .cmpc-label.opacity-0 { opacity: 0; }
.cmpc-icon {
  display: inline-grid;
  place-items: center;
  width: 12px;
  height: 12px;
  margin-inline-end: 5px;
  overflow: hidden;
  border-radius: 3px;
  vertical-align: -1.5px;
}
.cmpc-kind { transition: opacity 220ms; }
.cmpc-roll { display: inline-grid; overflow: hidden; vertical-align: bottom; }
.cmpc-roll > span { grid-area: 1 / 1; }
.cmpc-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--ui-cmpc-fill);
  color: var(--ui-cmpc-dim);
  pointer-events: none;
  transition: opacity 200ms;
}
.cmpc-card { background: var(--ui-cmpc-raised); box-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.18), var(--ui-cmpc-raised-ring); }
.cmpc-menu { border-radius: 10px; background: var(--ui-cmpc-raised); box-shadow: 0 8px 24px -6px rgb(0 0 0 / 0.14), var(--ui-cmpc-raised-ring); }
.cmpc-line { position: absolute; inset: 10px 0 auto; margin: 0; display: flex; align-items: center; gap: 4px 16px; white-space: nowrap; overflow: hidden; }
.cmpc-key { display: inline-flex; align-items: center; gap: 6px; color: var(--ui-cmpc-dim); }
.cmpc-key::before {
  content: '';
  display: block;
  width: 8px;
  height: 8px;
  border-radius: 2.5px;
  background: var(--ui-cmpc-key-bg);
  box-shadow: inset 0 0 0 1px var(--ui-cmpc-key-edge);
}
.cmpc-key[data-k='summarized']::before { background: none; box-shadow: none; outline: 1px dashed var(--ui-cmpc-dim); outline-offset: -1px; }
.cmpc-key[data-k='dropped']::before { opacity: 0.45; }
.cmpc-roll-enter-active, .cmpc-roll-leave-active { transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms; }
.cmpc-roll-enter-from { transform: translateY(80%); opacity: 0; }
.cmpc-roll-leave-to { transform: translateY(-80%); opacity: 0; }
.cmpc-line-enter-active, .cmpc-line-leave-active { transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms; }
.cmpc-line-enter-from { transform: translateY(100%); opacity: 0; }
.cmpc-line-leave-to { transform: translateY(-100%); opacity: 0; }
.cmpc-fade-enter-active { animation: cmpc-fade 280ms ease backwards; }
.cmpc-fade-leave-active { transition: opacity 160ms; }
.cmpc-fade-leave-to { opacity: 0; }
.cmpc-pop-enter-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.cmpc-pop-leave-active { transition: opacity 100ms ease; }
.cmpc-pop-enter-from { opacity: 0; transform: scale(0.96); }
.cmpc-pop-leave-to { opacity: 0; }
@keyframes cmpc-spin { to { transform: rotate(360deg); } }
@keyframes cmpc-fade { from { opacity: 0; transform: scale(0.96); } }
@container (max-width: 480px) {
  .cmpc-area { height: 200px; }
  /* The footer line wraps instead of running out of the card */
  .cmpc-foot { height: auto; min-height: 26px; }
  .cmpc-line { position: relative; inset: auto; padding-top: 10px; flex-wrap: wrap; white-space: normal; }
  .cmpc-line-leave-active { position: absolute; inset: 0 0 auto; }
}
@media (prefers-reduced-motion: reduce) {
  .cmpc *, .cmpc-roll-enter-active, .cmpc-roll-leave-active, .cmpc-line-enter-active, .cmpc-line-leave-active { transition: none !important; animation: none !important; }
}
</style>
