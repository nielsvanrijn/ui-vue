<script lang="ts">
export interface ContextItem { id: string, label: string, tokens: number }
export interface ContextPart {
  id: string
  label: string
  /** Leave out for a part with items – it takes their sum */
  tokens?: number
  items?: ContextItem[]
  /** Can't be compacted or emptied, e.g. the system prompt */
  locked?: boolean
  /** Shows a Compact button on the row */
  compact?: boolean
  /** Any CSS color; the palette when left out */
  color?: string
}
export interface ContextAction { label: string, onClick: () => void }

// Share of a part that is left after compacting without an onCompact handler
const COMPACT_SHARE = 0.28

export function formatTokens(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(Math.round(n))
}
function formatShort(n: number) {
  return n >= 1000 ? `${+(n / 1000).toFixed(1)}K` : String(Math.round(n))
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<{
  parts: ContextPart[]
  /** Size of the context window in tokens */
  limit: number
  title?: string
  /** Small tag in the head, e.g. the model name */
  model?: string
  /** Iconify name for the logo in front of the model name */
  modelIcon?: string
  modelIconClass?: string
  /** With it the card shows exactly what you pass; without it removal lives inside the card */
  onRemoveItem?: (partId: string, itemId: string) => void
  /** The cells shimmer until the promise settles; without it the part shrinks on its own */
  onCompact?: (partId: string) => void | Promise<void>
  /** A secondary button in the last row, e.g. New chat */
  action?: ContextAction
  /** Share of the limit from which the tag turns amber and the last row says what is left */
  warnAt?: number
  cells?: number
  columns?: number
}>(), {
  title: 'Context window',
  warnAt: 0.8,
  cells: 216,
  columns: 36,
})
defineSlots<{ 'model-icon'?: () => unknown }>()

const id = useId()

// Removal and compaction inside the card when no handler is passed
const removed = ref(new Set<string>())
const shrunk = ref<Record<string, { from: number, to: number }>>({})
const open = ref<Record<string, boolean>>({})
const compacting = ref<string | null>(null)
const compacted = ref<Record<string, number>>({})
const justCompacted = ref<string | null>(null)
const saved = ref<number | null>(null)
const hovered = ref<string | null>(null)
const leaving = ref(new Set<string>())

const parts = computed(() => props.parts.map((p, i) => {
  const items = p.items?.filter(it => props.onRemoveItem || !removed.value.has(`${p.id}/${it.id}`))
  let tokens = items ? items.reduce((s, it) => s + (it.tokens || 0), 0) : (p.tokens || 0)
  const s = shrunk.value[p.id]
  if (s && s.from === tokens) tokens = s.to
  return { ...p, items, tokens, color: p.color ?? `var(--cw-${(i % 6) + 1})` }
}))
const used = computed(() => parts.value.reduce((s, p) => s + p.tokens, 0))
const share = computed(() => used.value / props.limit)
const warn = computed(() => share.value >= props.warnAt)
const full = computed(() => share.value >= 0.95)
const left = computed(() => Math.max(0, props.limit - used.value))

// Cells follow the running total, so rounding never drifts and a part with tokens keeps at least one cell
const field = computed(() => {
  const per = props.limit / props.cells
  const out: { part: string, color: string }[] = []
  let sum = 0
  for (const p of parts.value) {
    if (p.tokens <= 0) continue
    sum += p.tokens
    const end = Math.min(props.cells, Math.max(out.length + 1, Math.round(sum / per)))
    while (out.length < end) out.push({ part: p.id, color: p.color })
  }
  return out
})

// Every number rolls to its new value
const targets = computed<Record<string, number>>(() => {
  const t: Record<string, number> = { total: hovered.value ? parts.value.find(p => p.id === hovered.value)?.tokens ?? used.value : used.value }
  for (const p of parts.value) t[p.id] = p.tokens
  return t
})
const rolled = reactive<Record<string, number>>({ ...targets.value })
const rolls = new Map<string, { from: number, to: number, t0: number }>()
let raf = 0
const aims: Record<string, number> = { ...targets.value }
function roll(key: string, to: number) {
  if (aims[key] === to) return
  aims[key] = to
  rolls.delete(key)
  const from = rolled[key] ?? to
  if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    rolled[key] = to
    return
  }
  rolls.set(key, { from, to, t0: performance.now() })
  raf ||= requestAnimationFrame(step)
}
function step(t: number) {
  for (const [key, { from, to, t0 }] of rolls) {
    const k = Math.min(1, (t - t0) / 520)
    const n = from + (to - from) * (1 - (1 - k) ** 3)
    // In the steps the text shows, so an unchanged number renders nothing
    rolled[key] = k < 1 ? (n >= 1000 ? Math.round(n / 100) * 100 : Math.round(n)) : to
    if (k === 1) rolls.delete(key)
  }
  raf = rolls.size ? requestAnimationFrame(step) : 0
}
watch(targets, (t) => {
  if (typeof window === 'undefined') return
  for (const key in t) roll(key, t[key]!)
})

const caption = computed(() => {
  if (compacting.value) return { key: 'compacting', text: 'Compacting…', tone: 'cw-shimmer' }
  if (saved.value != null) return { key: 'saved', text: `Saved ${formatShort(saved.value)} tokens`, tone: 'text-(--cw-ok)' }
  if (full.value) return { key: 'full', text: `${formatShort(left.value)} left – the window is full`, tone: 'text-error' }
  if (warn.value) return { key: 'warn', text: `${formatShort(left.value)} left`, tone: 'text-(--cw-warn)' }
  return { key: 'free', text: `${formatShort(left.value)} free`, tone: '' }
})

function toggle(partId: string) {
  open.value = { ...open.value, [partId]: !open.value[partId] }
}

let savedTimer: ReturnType<typeof setTimeout> | undefined
const leaveTimers = new Set<ReturnType<typeof setTimeout>>()
// The row collapses first; the tokens drop once it is gone
function remove(partId: string, itemId: string) {
  const key = `${partId}/${itemId}`
  if (leaving.value.has(key)) return
  saved.value = null
  leaving.value = new Set(leaving.value).add(key)
  const t = setTimeout(() => {
    leaveTimers.delete(t)
    const next = new Set(leaving.value)
    next.delete(key)
    leaving.value = next
    if (props.onRemoveItem) props.onRemoveItem(partId, itemId)
    else removed.value = new Set(removed.value).add(key)
  }, 230)
  leaveTimers.add(t)
}

let doneTimer: ReturnType<typeof setTimeout> | undefined
async function compact(partId: string) {
  const part = parts.value.find(p => p.id === partId)
  if (!part || part.locked || compacting.value) return
  const before = part.tokens
  compacting.value = partId
  saved.value = null
  try {
    if (props.onCompact) await props.onCompact(partId)
    else await new Promise(r => setTimeout(r, 1300))
  }
  catch {
    compacting.value = null
    return
  }
  if (!props.onCompact) {
    const raw = props.parts.find(p => p.id === partId)
    const from = raw?.tokens ?? before
    shrunk.value = { ...shrunk.value, [partId]: { from, to: Math.round(from * COMPACT_SHARE) } }
  }
  compacting.value = null
  const after = parts.value.find(p => p.id === partId)?.tokens ?? before
  saved.value = Math.max(0, before - after)
  compacted.value = { ...compacted.value, [partId]: after }
  justCompacted.value = partId
  clearTimeout(doneTimer)
  clearTimeout(savedTimer)
  doneTimer = setTimeout(() => (justCompacted.value = null), 1900)
  savedTimer = setTimeout(() => (saved.value = null), 3200)
}

// Compact only comes back once the part has grown again
function canCompact(p: { id: string, compact?: boolean, locked?: boolean, tokens: number }) {
  if (!p.compact || p.locked) return false
  const at = compacted.value[p.id]
  return at == null || p.tokens > at || justCompacted.value === p.id
}

const announce = computed(() => `${formatShort(used.value)} of ${formatShort(props.limit)} tokens used, ${Math.round(share.value * 100)} percent`)

onMounted(() => Object.assign(rolled, targets.value))
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(doneTimer)
  clearTimeout(savedTimer)
  leaveTimers.forEach(clearTimeout)
})

defineExpose({ toggle, remove, compact })
</script>

<template>
  <div
    class="cw w-full max-w-[360px] overflow-hidden rounded-[10px] bg-(--cw-card) text-(--cw-text) shadow-(--cw-raise)"
    role="group"
    :aria-labelledby="`${id}-title`"
  >
    <div class="px-4 pt-3.5 pb-2">
      <div class="flex h-5 items-center justify-between gap-3">
        <h3 :id="`${id}-title`" class="m-0 truncate text-[13px] leading-5 font-medium text-highlighted">
          {{ title }}
        </h3>
        <span v-if="model" class="inline-flex h-5 min-w-0 items-center gap-[5px] rounded-[5px] bg-(--cw-fill) px-1.5 text-[11px] leading-4 font-medium text-(--cw-toned)">
          <slot name="model-icon">
            <UIcon v-if="modelIcon" :name="modelIcon" class="size-3 shrink-0" :class="modelIconClass" />
          </slot>
          <span class="truncate">{{ model }}</span>
        </span>
      </div>

      <div class="mt-2.5 flex h-8 items-center gap-2">
        <span class="text-[24px]/8 font-medium tracking-[-0.48px] text-highlighted tabular-nums" aria-hidden="true">{{ formatTokens(rolled.total ?? used) }}</span>
        <span class="min-w-0 flex-1 truncate pt-1 text-[12px] leading-4 text-(--cw-muted)" aria-hidden="true">of {{ formatShort(limit) }} tokens</span>
        <span class="sr-only">{{ announce }}</span>
        <span
          class="inline-flex h-5 shrink-0 items-center rounded-[5px] px-1.5 text-[12px] leading-5 font-medium tabular-nums transition-colors duration-300"
          :class="full ? 'bg-error/10 text-error' : warn ? 'bg-(--cw-warn-bg) text-(--cw-warn)' : 'bg-(--cw-fill) text-(--cw-toned)'"
          aria-hidden="true"
        >{{ Math.round(share * 100) }}%</span>
      </div>

      <div
        v-memo="[field, compacting, hovered, cells, columns]"
        class="cw-field mt-2.5 grid gap-[2px]"
        :style="{ '--cw-cols': columns, '--cw-from': compacting ? field.findIndex(c => c.part === compacting) : 0 }"
        aria-hidden="true"
        @mouseleave="hovered = null"
      >
        <i
          v-for="k in cells"
          :key="k"
          class="cw-cell"
          :class="field[k - 1] && compacting === field[k - 1]!.part && 'cw-wave'"
          :style="{
            '--i': k - 1,
            'background': field[k - 1]?.color,
            'opacity': hovered && field[k - 1]?.part !== hovered ? 0.22 : undefined,
          }"
          @mouseenter="hovered = field[k - 1]?.part ?? null"
        />
      </div>

      <ul class="m-0 mt-2.5 list-none p-0" @mouseleave="hovered = null">
        <li v-for="p in parts" :key="p.id" @mouseenter="hovered = p.id">
          <div
            class="flex h-8 items-center gap-2.5 pointer-coarse:h-10"
            :class="p.items && 'cursor-pointer'"
            @click="p.items && toggle(p.id)"
          >
            <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: p.color }" />
            <span class="flex min-w-0 flex-1">
              <button
                v-if="p.items"
                type="button"
                class="cw-focus inline-flex min-w-0 cursor-pointer items-center gap-0.5 rounded-md text-[13px] leading-5"
                :aria-expanded="!!open[p.id]"
                :aria-controls="`${id}-${p.id}`"
                @click.stop="toggle(p.id)"
              >
                <span class="truncate">{{ p.label }}</span>
                <UIcon name="i-lucide-chevron-down" class="size-4 shrink-0 text-(--cw-icon) transition-transform duration-200" :class="open[p.id] && 'rotate-180'" />
              </button>
              <span v-else class="truncate text-[13px] leading-5">{{ p.label }}</span>
            </span>
            <button
              v-if="canCompact(p) || compacting === p.id"
              type="button"
              class="cw-focus cw-compact -mr-2 inline-flex h-6 shrink-0 items-center gap-1 rounded-md pr-2 pl-1.5 text-[12px] leading-4 font-medium transition-[background-color,color,opacity] duration-300"
              :class="justCompacted === p.id ? 'cw-fade bg-(--cw-ok-bg) text-(--cw-ok)' : compacting === p.id ? 'text-(--cw-text)' : 'text-(--cw-toned) hover:bg-(--cw-fill) hover:text-highlighted'"
              :aria-label="justCompacted === p.id ? `${p.label} is compacted` : `Compact ${p.label}`"
              :aria-disabled="!!compacting || justCompacted === p.id || undefined"
              @click.stop="justCompacted !== p.id && compact(p.id)"
            >
              <UIcon v-if="compacting === p.id" name="i-lucide-loader-circle" class="size-3 animate-spin" />
              <UIcon v-else :name="justCompacted === p.id ? 'i-lucide-check' : 'i-lucide-fold-vertical'" class="size-3" />
              <span>{{ justCompacted === p.id ? 'Compacted' : 'Compact' }}</span>
            </button>
            <span class="w-[52px] shrink-0 text-right text-[13px] leading-5 text-(--cw-toned) tabular-nums">{{ formatTokens(rolled[p.id] ?? p.tokens) }}</span>
          </div>

          <div
            v-if="p.items"
            :id="`${id}-${p.id}`"
            class="grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            :class="open[p.id] ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
            :inert="!open[p.id] || undefined"
          >
            <div class="overflow-hidden transition-opacity" :class="open[p.id] ? 'opacity-100 delay-100 duration-200' : 'opacity-0 duration-100'">
              <ul class="m-0 list-none p-0 pb-1.5 pl-[18px]">
                <li
                  v-for="it in p.items"
                  :key="it.id"
                  class="grid transition-[grid-template-rows,opacity] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  :class="leaving.has(`${p.id}/${it.id}`) ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]'"
                >
                  <div class="-mr-1 min-h-0 overflow-hidden">
                    <div class="flex h-7 items-center gap-2 pointer-coarse:h-9">
                      <span class="min-w-0 flex-1 truncate text-[12px] leading-4 text-(--cw-toned)" :title="it.label">{{ it.label }}</span>
                      <span class="shrink-0 text-[12px] leading-4 text-(--cw-muted) tabular-nums">{{ formatTokens(it.tokens) }}</span>
                      <button
                        v-if="!p.locked"
                        type="button"
                        class="cw-focus grid size-6 shrink-0 place-items-center rounded-md text-(--cw-icon) hover:bg-(--cw-fill) hover:text-highlighted pointer-coarse:size-8"
                        :aria-label="`Remove ${it.label}`"
                        @click="remove(p.id, it.id)"
                      >
                        <UIcon name="i-lucide-x" class="size-3" />
                      </button>
                    </div>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </li>
      </ul>
    </div>

    <div class="flex h-11 items-center gap-3 border-t border-(--cw-line) pr-2 pl-4">
      <span class="relative min-w-0 flex-1 text-[12px] leading-4 text-(--cw-muted)" role="status" aria-live="polite">
        <Transition name="cw-cap">
          <span :key="caption.key" class="block truncate" :class="caption.tone">{{ caption.text }}</span>
        </Transition>
      </span>
      <button
        v-if="action"
        type="button"
        class="cw-focus inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-(--cw-card) pr-2 pl-2.5 text-[13px] leading-5 font-medium text-highlighted shadow-(--cw-raise) transition-colors hover:bg-(--cw-fill) pointer-coarse:h-10"
        @click="action.onClick()"
      >
        {{ action.label }}
        <UIcon name="i-lucide-arrow-right" class="size-4 text-(--cw-icon)" />
      </button>
    </div>
  </div>
</template>

<style>
.cw {
  --cw-card: var(--ui-bg);
  --cw-text: color-mix(in oklab, var(--ui-text-highlighted) 88%, transparent);
  --cw-toned: color-mix(in oklab, var(--ui-text-highlighted) 61%, transparent);
  --cw-muted: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  --cw-icon: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent);
  --cw-fill: color-mix(in oklab, var(--ui-text-highlighted) 6%, transparent);
  --cw-line: color-mix(in oklab, var(--ui-text-highlighted) 6%, transparent);
  --cw-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cw-1: rgb(0 96 226 / 0.765);
  --cw-2: rgb(0 96 226 / 0.5);
  --cw-3: rgb(0 96 226 / 0.26);
  --cw-4: rgb(166 81 240 / 0.8);
  --cw-5: rgb(95 200 138 / 0.72);
  --cw-6: rgb(232 176 0 / 0.7);
  --cw-empty: rgb(0 0 0 / 0.06);
  --cw-warn: #8f6c00;
  --cw-warn-bg: rgb(232 176 0 / 0.12);
  --cw-ok: #1e8a4f;
  --cw-ok-bg: rgb(95 200 138 / 0.08);
}
.dark .cw {
  --cw-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --cw-text: color-mix(in oklab, var(--ui-text-highlighted) 90%, transparent);
  --cw-toned: color-mix(in oklab, var(--ui-text-highlighted) 62%, transparent);
  --cw-muted: color-mix(in oklab, var(--ui-text-highlighted) 46%, transparent);
  --cw-icon: color-mix(in oklab, var(--ui-text-highlighted) 50%, transparent);
  --cw-fill: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
  --cw-line: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
  --cw-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --cw-1: #4fb0fe;
  --cw-2: rgb(77 141 255 / 0.7);
  --cw-3: rgb(77 141 255 / 0.46);
  --cw-4: #b98af0;
  --cw-5: #5fc88a;
  --cw-6: #e6c24d;
  --cw-empty: rgb(255 255 255 / 0.08);
  --cw-warn: #e6c24d;
  --cw-warn-bg: rgb(230 194 77 / 0.16);
  --cw-ok: #5fc88a;
  --cw-ok-bg: rgb(125 207 159 / 0.14);
}
.cw-field { grid-template-columns: repeat(var(--cw-columns, var(--cw-cols)), minmax(0, 1fr)); }
.cw-cell {
  position: relative;
  aspect-ratio: 1;
  border-radius: 2px;
  background: var(--cw-empty);
  transition: background-color 380ms ease calc(var(--i, 0) * 2ms), opacity 220ms ease;
}
.cw-cell::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: #fff;
  opacity: 0;
  pointer-events: none;
}
/* A white sweep runs over the part's cells while it compacts */
.cw-wave { animation: cw-shrink 420ms ease-in-out forwards; animation-delay: calc(880ms + (var(--i) - var(--cw-from, 0)) * 14ms); }
.cw-wave::after { animation: cw-flash 420ms ease-in-out forwards; animation-delay: inherit; }
@keyframes cw-shrink { to { transform: scale(0.82); } }
@keyframes cw-flash { to { opacity: 0.75; } }
.cw-shimmer {
  background: linear-gradient(90deg, currentColor 30%, var(--ui-text-highlighted) 50%, currentColor 70%) 0 0 / 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: cw-shimmer 1.4s linear infinite;
}
@keyframes cw-shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
.cw-fade { animation: cw-fade 1.9s ease forwards; }
@keyframes cw-fade { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
.cw-cap-enter-active, .cw-cap-leave-active { transition: opacity 260ms ease, filter 260ms ease; }
.cw-cap-leave-active { position: absolute; inset: 0; }
.cw-cap-enter-from, .cw-cap-leave-to { opacity: 0; filter: blur(2px); }
.cw-focus:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cw-compact[aria-disabled='true'] { cursor: default; }
@media (prefers-reduced-motion: reduce) {
  .cw *, .cw-cell, .cw-cell::after { transition: none !important; animation: none !important; }
}
</style>
