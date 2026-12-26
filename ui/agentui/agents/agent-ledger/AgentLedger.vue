<script lang="ts">
export interface LedgerEntry {
  id: string
  /** What the agent did – "Changed price" */
  action: string
  /** What it did it to – "Pro plan" */
  target?: string
  /** The system it happened in – "Stripe" */
  system: string
  /** Iconify name for the logo tile */
  icon?: string
  /** Tint of the icon, e.g. a brand color */
  color?: string
  /** Epoch ms */
  at: number
  /** [before, after] – before is struck through */
  change?: [string, string]
  /** A single line instead of change */
  detail?: string
  /** False for things that can't be taken back – a sent email, a payout */
  reversible?: boolean
  /** Ids of the changes this one builds on */
  dependsOn?: string[]
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 10) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

export interface AgentLedgerProps {
  entries: LedgerEntry[]
  /** Who made the changes, next to the title */
  agent?: string
  /** The clock for "2m ago" in epoch ms – otherwise real time, kept fresh */
  now?: number
  /** Ids of undone changes, for v-model:undone */
  undone?: string[]
  defaultUndone?: string[]
  /** Lights up a change and what builds on it, as if its Undo were pointed at */
  pointAt?: string | null
  title?: string
}

const props = withDefaults(defineProps<AgentLedgerProps>(), {
  undone: undefined,
  defaultUndone: () => [],
  pointAt: null,
  title: 'Ledger',
})
const emit = defineEmits<{
  'update:undone': [ids: string[]]
  /** The change and its reversible dependents – revert them */
  'undo': [ids: string[]]
  /** The change and the dependents that went with it – reapply them */
  'redo': [ids: string[]]
}>()

const undoneState = ref<string[]>([...props.defaultUndone])
const undoneSet = computed(() => new Set(props.undone ?? undoneState.value))
function setUndone(next: string[]) {
  if (props.undone === undefined) undoneState.value = next
  emit('update:undone', next)
}

const rows = computed(() => [...props.entries].sort((a, b) => b.at - a.at))
const byId = computed(() => new Map(props.entries.map(e => [e.id, e])))
const canUndo = (e: LedgerEntry) => e.reversible !== false

// Everything that builds on id, directly or further down, with its depth in the chain
function dependents(id: string) {
  const out = new Map<string, number>()
  const walk = (from: string, depth: number) => {
    for (const e of props.entries) {
      if (e.dependsOn?.includes(from) && !out.has(e.id) && e.id !== id) {
        out.set(e.id, depth)
        walk(e.id, depth + 1)
      }
    }
  }
  walk(id, 1)
  return out
}
function ancestors(id: string, seen = new Set<string>()) {
  for (const dep of byId.value.get(id)?.dependsOn ?? []) {
    if (!seen.has(dep) && byId.value.has(dep)) {
      seen.add(dep)
      ancestors(dep, seen)
    }
  }
  return seen
}

const hovered = ref<string | null>(null)
const pointed = computed(() => hovered.value ?? props.pointAt)
const pointedChain = computed(() => (pointed.value ? dependents(pointed.value) : new Map<string, number>()))

// Strike delay per row: down the chain a beat after each other
const strikeDelay = ref<Record<string, number>>({})

function undo(e: LedgerEntry) {
  const chain = dependents(e.id)
  const ids = [e.id, ...[...chain.keys()].filter(id => !undoneSet.value.has(id) && canUndo(byId.value.get(id)!))]
  strikeDelay.value = Object.fromEntries(ids.map(id => [id, (chain.get(id) ?? 0) * 110]))
  hovered.value = null
  emit('undo', ids)
  setUndone([...new Set([...undoneSet.value, ...ids])])
}
function redo(e: LedgerEntry) {
  const chain = dependents(e.id)
  const ids = [...ancestors(e.id), e.id, ...chain.keys()].filter(id => undoneSet.value.has(id))
  strikeDelay.value = {}
  emit('redo', ids)
  setUndone([...undoneSet.value].filter(id => !ids.includes(id)))
}

function flag(e: LedgerEntry): 'also' | 'kept' | null {
  if (!pointed.value || undoneSet.value.has(e.id) || !pointedChain.value.has(e.id)) return null
  return canUndo(e) ? 'also' : 'kept'
}

const clock = ref(props.now ?? Date.now())
const nowMs = computed(() => props.now ?? clock.value)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock.value = Date.now()
  timer = setInterval(() => (clock.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))

const count = computed(() => props.entries.length)
const undoneCount = computed(() => props.entries.filter(e => undoneSet.value.has(e.id)).length)
const label = (e: LedgerEntry) => `${e.action}${e.target ? ` ${e.target}` : ''}`

defineExpose({
  /** Undo a change by id, as its Undo button would */
  undo: (id: string) => {
    const e = byId.value.get(id)
    if (e && canUndo(e) && !undoneSet.value.has(id)) undo(e)
  },
  redo: (id: string) => {
    const e = byId.value.get(id)
    if (e && undoneSet.value.has(id)) redo(e)
  },
})
</script>

<template>
  <section class="ldg @container w-full min-w-0 text-[13px] leading-5">
    <header class="flex h-5 items-center gap-x-2 gap-y-1">
      <UIcon name="i-lucide-square-text" class="ldg-accent size-4 shrink-0" />
      <h3 class="m-0 text-[13px] font-medium text-highlighted">
        {{ title }}
      </h3>
      <span v-if="agent" class="ldg-low truncate">{{ agent }}</span>
      <span class="ldg-low ms-auto flex shrink-0 gap-3.5 text-xs leading-4 tabular-nums">
        <span><b class="ldg-hi font-medium">{{ count.toLocaleString('en-US') }}</b> {{ count === 1 ? 'change' : 'changes' }}</span>
        <span v-if="undoneCount"><b class="ldg-hi font-medium">{{ undoneCount }}</b> undone</span>
      </span>
    </header>

    <TransitionGroup tag="ol" name="ldg" class="ldg-list m-0 mt-4 grid list-none rounded-[10px] p-1" :aria-label="title">
      <li
        v-for="e in rows"
        :key="e.id"
        class="ldg-row relative grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[7px] py-[9px] ps-2.5 pe-3"
        :data-undone="undoneSet.has(e.id) || undefined"
        :data-flag="flag(e) ?? undefined"
        :data-pointed="pointed === e.id || undefined"
        :data-lit="flag(e) || pointed === e.id || undefined"
        :style="{ '--ldg-delay': `${strikeDelay[e.id] ?? 0}ms` }"
      >
        <span class="ldg-logo grid size-7 shrink-0 place-items-center rounded-[7px]" aria-hidden="true">
          <slot name="icon" :entry="e">
            <UIcon :name="e.icon ?? 'i-lucide-box'" class="size-3.5" :style="e.color ? { color: e.color } : undefined" :class="!e.color && 'text-highlighted'" />
          </slot>
        </span>

        <div class="ldg-text relative min-w-0 flex-1">
          <span class="ldg-title relative flex w-fit max-w-full min-w-0 gap-1.5">
            <span class="ldg-hi ldg-fade max-w-full shrink-0 truncate font-medium">{{ e.action }}</span>
            <span v-if="e.target" class="ldg-mid ldg-fade truncate">{{ e.target }}</span>
            <span class="ldg-strike" aria-hidden="true" />
          </span>
          <span v-if="e.change" class="ldg-low flex min-w-0 gap-1.5 text-xs leading-[17px]">
            <s class="ldg-before truncate">{{ e.change[0] }}</s>
            <span class="ldg-faint shrink-0" aria-hidden="true">→</span>
            <span class="sr-only">to</span>
            <span class="ldg-after ldg-mid truncate">{{ e.change[1] }}</span>
          </span>
          <span v-else-if="e.detail" class="ldg-low block truncate text-xs leading-[17px]">
            {{ e.detail }}
          </span>
        </div>

        <!-- Time, Undo, Redo and the flags share one slot, so the row never changes height -->
        <div class="ldg-slot relative flex h-6 w-[108px] shrink-0 items-center justify-end @max-[480px]:w-auto @max-[480px]:min-w-14">
          <span v-if="flag(e) === 'also'" class="ldg-flag ldg-flag-also">Also undone</span>
          <span v-else-if="flag(e) === 'kept'" class="ldg-flag ldg-flag-kept">
            <UIcon name="i-hugeicons-square-lock-01" class="size-3" />Can't undo
          </span>
          <template v-else>
            <span v-if="undoneSet.has(e.id)" class="ldg-time ldg-faint whitespace-nowrap text-xs leading-4">Undone</span>
            <span v-else class="ldg-time ldg-low whitespace-nowrap text-xs leading-4 tabular-nums">{{ ago(nowMs - e.at) }}<span class="ldg-sys"> · {{ e.system }}</span></span>
            <button
              v-if="undoneSet.has(e.id)"
              type="button"
              class="ldg-btn"
              :aria-label="`Redo: ${label(e)}`"
              @click="redo(e)"
            >
              <UIcon name="i-lucide-redo-2" class="size-[13px] shrink-0" /><span class="ldg-btn-label">Redo</span>
            </button>
            <button
              v-else-if="canUndo(e)"
              type="button"
              class="ldg-btn"
              :aria-label="`Undo: ${label(e)}${dependents(e.id).size ? `, ${dependents(e.id).size} ${dependents(e.id).size === 1 ? 'change builds' : 'changes build'} on it` : ''}`"
              @mouseenter="hovered = e.id"
              @mouseleave="hovered = null"
              @focus="hovered = e.id"
              @blur="hovered = null"
              @click="undo(e)"
            >
              <UIcon name="i-lucide-undo-2" class="size-[13px] shrink-0" /><span class="ldg-btn-label">Undo</span>
            </button>
          </template>
        </div>
      </li>
    </TransitionGroup>
  </section>
</template>

<style>
/* Text steps and accents measured on the original ledger */
.ldg {
  --ldg-hi: rgb(0 0 0 / 0.88);
  --ldg-mid: rgb(0 0 0 / 0.61);
  --ldg-low: rgb(0 0 0 / 0.45);
  --ldg-faint: rgb(0 0 0 / 0.27);
  --ldg-card: var(--ui-bg);
  --ldg-tile: var(--ui-bg);
  --ldg-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ldg-sep: rgb(0 0 0 / 0.06);
  --ldg-strike-c: rgb(0 0 0 / 0.45);
  --ldg-accent: rgb(0 96 226 / 0.765);
  --ldg-accent-text: rgb(0 112 214);
  --ldg-accent-bg: rgb(0 96 226 / 0.09);
  --ldg-warn-text: rgb(178 94 0);
  --ldg-warn-bg: rgb(255 156 0 / 0.15);
  --ldg-lit: rgb(0 96 226 / 0.06);
  --ldg-also: rgb(0 96 226 / 0.043);
  --ldg-kept: rgb(255 156 0 / 0.08);
  color: var(--ldg-mid);
}
.dark .ldg {
  --ldg-hi: rgb(255 255 255 / 0.9);
  --ldg-mid: rgb(255 255 255 / 0.62);
  --ldg-low: rgb(255 255 255 / 0.45);
  --ldg-faint: rgb(255 255 255 / 0.28);
  --ldg-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --ldg-tile: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 73%);
  --ldg-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ldg-sep: rgb(255 255 255 / 0.08);
  --ldg-strike-c: rgb(255 255 255 / 0.5);
  --ldg-accent: #4fb0fe;
  --ldg-accent-text: #8bcbfe;
  --ldg-warn-text: rgb(255 179 92);
  --ldg-lit: rgb(79 176 254 / 0.1);
  --ldg-also: rgb(79 176 254 / 0.07);
  --ldg-kept: rgb(242 161 92 / 0.09);
}
.ldg-hi { color: var(--ldg-hi); }
.ldg-mid { color: var(--ldg-mid); }
.ldg-low { color: var(--ldg-low); }
.ldg-faint { color: var(--ldg-faint); }
.ldg-accent { color: var(--ldg-accent); }

.ldg-list,
.ldg-logo {
  background: var(--ldg-card);
  box-shadow: var(--ldg-shadow);
}
.ldg-logo { background: var(--ldg-tile); }

.ldg-row { transition: background-color 200ms; }
.ldg-row + .ldg-row::before {
  content: "";
  position: absolute;
  top: -0.25px;
  left: 50px;
  right: 12px;
  height: 0.5px;
  background: var(--ldg-sep);
}
.ldg-row[data-lit]::before,
.ldg-row[data-lit] + .ldg-row::before { opacity: 0; }
.ldg-row[data-pointed] { background: var(--ldg-lit); }
.ldg-row[data-flag="also"] { background: var(--ldg-also); }
.ldg-row[data-flag="kept"] { background: var(--ldg-kept); }

.ldg-flag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}
.ldg-flag-also { color: var(--ldg-accent-text); background: var(--ldg-accent-bg); }
.ldg-flag-kept { color: var(--ldg-warn-text); background: var(--ldg-warn-bg); }

/* Time on rest, the button on hover or focus */
.ldg-btn {
  --icon-stroke: 1.8;
  position: absolute;
  top: 0;
  right: -6px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--ldg-hi);
  cursor: pointer;
  opacity: 0;
  transition: opacity 140ms, background-color 140ms;
}
.ldg-btn:focus-visible { outline: 2px solid var(--ldg-accent); outline-offset: -1px; }
.ldg-time { transition: opacity 140ms; }
.ldg-row:hover .ldg-btn,
.ldg-row:focus-within .ldg-btn,
.ldg-row[data-pointed] .ldg-btn { opacity: 1; }
.ldg-row:hover .ldg-time,
.ldg-row:focus-within .ldg-time,
.ldg-row[data-pointed] .ldg-time { opacity: 0; }
.ldg-btn:hover,
.ldg-row[data-pointed] .ldg-btn {
  color: var(--ldg-accent-text);
  background: var(--ldg-accent-bg);
}
@media (hover: none) {
  .ldg-btn { opacity: 1; }
  .ldg-time { opacity: 0; }
}

/* Undo draws a line through the title, then the row goes quiet */
.ldg-strike {
  position: absolute;
  top: 10px;
  left: -2px;
  right: -2px;
  height: 1px;
  border-radius: 1px;
  background: var(--ldg-strike-c);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 380ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.ldg-fade,
.ldg-after { transition: color 300ms; }
.ldg-logo { transition: opacity 300ms, filter 300ms; }
.ldg-row[data-undone] .ldg-strike {
  transform: scaleX(1);
  transition-delay: var(--ldg-delay);
}
.ldg-row[data-undone] .ldg-fade,
.ldg-row[data-undone] .ldg-after {
  color: var(--ldg-low);
  transition-delay: var(--ldg-delay);
}
.ldg-row[data-undone] .ldg-before { text-decoration-color: var(--ldg-faint); }
.ldg-row[data-undone] .ldg-logo {
  filter: grayscale(1);
  opacity: 0.5;
  transition-delay: var(--ldg-delay);
}

/* New rows open at the top, then their content settles in */
.ldg-enter-active {
  animation: ldg-open 450ms cubic-bezier(0.32, 0.6, 0.3, 1) both;
}
.ldg-enter-active > * {
  animation: ldg-in 420ms cubic-bezier(0.32, 0.72, 0.24, 1) 140ms backwards;
}

@container (max-width: 480px) {
  .ldg-sys { display: none; }
  .ldg-btn-label { display: none; }
}

@keyframes ldg-open {
  from { height: 0; padding-block: 0; }
  to { height: 56px; }
}
@keyframes ldg-in {
  from { opacity: 0; transform: translateY(-4px); }
}
@media (prefers-reduced-motion: reduce) {
  .ldg *,
  .ldg *::before,
  .ldg *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>
