<script lang="ts">
export type AwayKind = 'needs-you' | 'failed' | 'done'

export interface AwayItem {
  id: string
  title: string
  kind: AwayKind
  detail?: string
  /** The button's label; false leaves the row without one */
  action?: string | false
}

export interface AwaySummaryLabels {
  title: string
  needs: (n: number) => string
  failed: (n: number) => string
  done: (n: number) => string
  decide: string
  retry: string
  open: string
  showMore: (n: number) => string
  showLess: string
  gotIt: string
  since: (time: string) => string
  /** The folded divider, e.g. "You were away 2h 14m · 8 updates" */
  divider: (ago: string, updates: number) => string
  state: Record<AwayKind, string>
}

const DEFAULT_LABELS: AwaySummaryLabels = {
  title: 'While you were away',
  needs: n => `${n} ${n === 1 ? 'needs' : 'need'} you`,
  failed: n => `${n} failed`,
  done: n => `${n} done`,
  decide: 'Decide',
  retry: 'Retry',
  open: 'Open',
  showMore: n => `Show ${n} more`,
  showLess: 'Show less',
  gotIt: 'Got it',
  since: t => `since ${t}`,
  divider: (ago, n) => `${ago ? `You were away ${ago} · ` : ''}${n} ${n === 1 ? 'update' : 'updates'}`,
  state: { 'needs-you': 'Needs you', 'failed': 'Failed', 'done': 'Done' },
}

const ORDER: Record<AwayKind, number> = { 'needs-you': 0, 'failed': 1, 'done': 2 }

function toMs(v: Date | number | string) {
  return v instanceof Date ? v.getTime() : typeof v === 'number' ? v : new Date(v).getTime()
}

function duration(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60_000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${m % 60}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface AwaySummaryProps {
  /** When the person left */
  since: Date | number | string
  items: AwayItem[]
  /** A row's action was pressed – return a promise and the button shows it working */
  onAction?: (id: string, item: AwayItem) => unknown
  /** Folded into the divider, for v-model:collapsed */
  collapsed?: boolean
  defaultCollapsed?: boolean
  /** Rows before "Show N more" */
  limit?: number
  /** "2h 14m", or "since 9:40" */
  timeStyle?: 'duration' | 'clock'
  /** Defaults to the clock, updated every half minute */
  now?: Date | number
  labels?: Partial<AwaySummaryLabels>
}

const props = withDefaults(defineProps<AwaySummaryProps>(), {
  collapsed: undefined,
  defaultCollapsed: false,
  limit: 5,
  timeStyle: 'duration',
})
const emit = defineEmits<{
  'update:collapsed': [collapsed: boolean]
  'dismiss': []
}>()

const id = useId()
const L = computed<AwaySummaryLabels>(() => ({ ...DEFAULT_LABELS, ...props.labels, state: { ...DEFAULT_LABELS.state, ...props.labels?.state } }))

const collapsedState = ref(props.defaultCollapsed)
const isCollapsed = computed(() => props.collapsed ?? collapsedState.value)
const expanded = ref(false)
const working = ref<Set<string>>(new Set())
const announce = ref('')

// Clock: only known after mount, so server and client render the same text
const clockNow = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clockNow.value = Date.now()
  tick = setInterval(() => (clockNow.value = Date.now()), 30_000)
})
onBeforeUnmount(() => clearInterval(tick))

const ago = computed(() => {
  const since = toMs(props.since)
  if (props.timeStyle === 'clock') {
    if (clockNow.value == null) return ''
    return L.value.since(new Date(since).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
  }
  const now = props.now != null ? toMs(props.now) : clockNow.value
  return now == null ? '' : duration(now - since)
})

// Needs you first, then failed, then done – ranked once, so a row that resolves stays where it is
const rank = new Map<string, number>()
const sorted = computed(() => {
  const fresh = props.items.map((item, i) => ({ item, i })).filter(x => !rank.has(x.item.id))
  fresh.sort((a, b) => ORDER[a.item.kind] - ORDER[b.item.kind] || a.i - b.i)
  for (const x of fresh) rank.set(x.item.id, rank.size)
  return [...props.items].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
})
const visible = computed(() => (expanded.value ? sorted.value : sorted.value.slice(0, props.limit)))
const hiddenCount = computed(() => Math.max(0, sorted.value.length - props.limit))

const counts = computed(() => {
  const c = { 'needs-you': 0, 'failed': 0, 'done': 0 } as Record<AwayKind, number>
  for (const it of props.items) c[it.kind]++
  return c
})
const countParts = computed(() => [
  { kind: 'needs-you' as const, n: counts.value['needs-you'], text: L.value.needs(counts.value['needs-you']) },
  { kind: 'failed' as const, n: counts.value.failed, text: L.value.failed(counts.value.failed) },
  { kind: 'done' as const, n: counts.value.done, text: L.value.done(counts.value.done) },
].filter(p => p.n > 0))

function actionLabel(item: AwayItem) {
  if (item.action === false) return ''
  return item.action ?? (item.kind === 'needs-you' ? L.value.decide : item.kind === 'failed' ? L.value.retry : L.value.open)
}

async function run(item: AwayItem) {
  if (working.value.has(item.id)) return
  const result = props.onAction?.(item.id, item)
  if (result && typeof (result as Promise<unknown>).then === 'function') {
    working.value = new Set(working.value).add(item.id)
    try {
      await result
    }
    finally {
      const next = new Set(working.value)
      next.delete(item.id)
      working.value = next
    }
  }
}

// Announce changes of kind
watch(() => props.items.map(i => `${i.id}:${i.kind}`).join('|'), (now, before) => {
  const prev = new Map(before.split('|').map(s => s.split(':') as [string, string]))
  const changed = props.items.find(i => prev.has(i.id) && prev.get(i.id) !== i.kind)
  if (changed) announce.value = `${changed.title}: ${L.value.state[changed.kind].toLowerCase()}. ${L.value.needs(counts.value['needs-you'])}`
})

const card = ref<HTMLElement>()
const divider = ref<HTMLButtonElement>()
let lastAction: string | null = null

function setCollapsed(next: boolean) {
  if (next) {
    const active = document.activeElement as HTMLElement | null
    lastAction = card.value?.contains(active) ? active?.dataset.awAction ?? null : null
  }
  if (props.collapsed === undefined) collapsedState.value = next
  emit('update:collapsed', next)
  const hadFocus = !!card.value?.contains(document.activeElement) || !!divider.value?.contains(document.activeElement)
  nextTick(() => {
    if (!hadFocus) return
    if (next) divider.value?.focus({ preventScroll: true })
    else {
      const target = (lastAction && card.value?.querySelector<HTMLElement>(`[data-aw-action="${CSS.escape(lastAction)}"]`))
        || card.value?.querySelector<HTMLElement>('[data-aw-action]')
      target?.focus({ preventScroll: true })
    }
  })
}

function gotIt() {
  emit('dismiss')
  setCollapsed(true)
}

// Folded from outside while focus was inside: focus lands on the divider
watch(isCollapsed, (c) => {
  if (c && card.value?.contains(document.activeElement)) nextTick(() => divider.value?.focus({ preventScroll: true }))
})

function toggleMore() {
  const opening = !expanded.value
  const first = sorted.value[props.limit]
  expanded.value = opening
  if (opening && first) nextTick(() => card.value?.querySelector<HTMLElement>(`[data-aw-action="${CSS.escape(first.id)}"]`)?.focus())
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !isCollapsed.value) {
    e.preventDefault()
    setCollapsed(true)
  }
}

// The divider only gets a dot while something still needs a look
const dividerKind = computed<AwayKind | null>(() => (counts.value['needs-you'] ? 'needs-you' : counts.value.failed ? 'failed' : null))

// Clip only while folding or folded, so the card's hairline ring and shadow stay visible when open
const folding = ref(false)
watch(isCollapsed, () => (folding.value = true))
function onFoldEnd(e: TransitionEvent) {
  if (e.target === e.currentTarget) folding.value = false
}
</script>

<template>
  <section class="aw @container w-full min-w-0 text-[13px] leading-5" :aria-labelledby="`${id}-title`">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <!-- Divider, shown when folded -->
    <div
      class="aw-fold grid grid-cols-[minmax(0,1fr)]"
      :class="isCollapsed ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
      :inert="!isCollapsed || undefined"
    >
      <div class="min-h-0 overflow-hidden">
        <div class="flex h-7 items-center gap-2">
          <span class="aw-rule h-px flex-1" />
          <button
            ref="divider"
            type="button"
            class="aw-fg-45 inline-flex h-7 max-w-[80%] cursor-pointer items-center gap-1.5 rounded-full pr-2 text-xs transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
            :class="dividerKind ? 'pl-2.5' : 'pl-2'"
            :aria-expanded="!isCollapsed"
            :aria-controls="`${id}-card`"
            @click="setCollapsed(false)"
          >
            <span v-if="dividerKind" class="size-1.5 shrink-0 rounded-full" :class="`aw-dot-${dividerKind}`" aria-hidden="true" />
            <span class="truncate">{{ L.divider(ago, items.length) }}</span>
            <span v-if="dividerKind" class="sr-only">, {{ dividerKind === 'needs-you' ? L.needs(counts['needs-you']) : L.failed(counts.failed) }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="aw-fg-28 size-3 shrink-0" />
          </button>
          <span class="aw-rule h-px flex-1" />
        </div>
      </div>
    </div>

    <!-- The card -->
    <div
      class="aw-fold grid grid-cols-[minmax(0,1fr)]"
      :class="isCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'"
      :inert="isCollapsed || undefined"
      @transitionend="onFoldEnd"
    >
      <div class="min-h-0" :class="(isCollapsed || folding) && 'overflow-hidden'">
        <div :id="`${id}-card`" ref="card" class="aw-card rounded-xl" @keydown="onKey">
          <header class="aw-line flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b px-3.5 pt-2.5 pb-[9px] @max-[420px]:flex-col">
            <h3 :id="`${id}-title`" class="m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium text-highlighted">
              {{ L.title }}<span v-if="ago" class="aw-fg-45 font-normal"> · {{ ago }}</span>
            </h3>
            <p class="aw-fg-45 m-0 flex shrink-0 flex-wrap items-center gap-x-1.5 text-[12px] leading-4">
              <span v-for="(p, i) in countParts" :key="p.kind" class="inline-flex items-center gap-1.5">
                <span v-if="i" class="aw-fg-28" aria-hidden="true">·</span>
                <span class="size-1.5 rounded-full" :class="`aw-dot-${p.kind}`" aria-hidden="true" />
                <span :key="p.text" class="aw-tick inline-block">{{ p.text }}</span>
              </span>
            </p>
          </header>

          <ul class="m-0 list-none p-1">
            <li v-for="item in visible" :key="item.id" class="flex min-h-12 items-center gap-2.5 rounded-lg py-1 pr-2 pl-2.5">
              <span class="grid size-3.5 shrink-0 place-items-center" :class="item.detail ? 'mt-[5px] self-start' : 'self-center'">
                <svg :key="item.kind" class="aw-mark size-3.5 overflow-visible" viewBox="0 0 14 14" aria-hidden="true">
                  <template v-if="item.kind === 'needs-you'">
                    <circle class="aw-halo" cx="7" cy="7" r="5.25" fill="var(--aw-needs)" />
                    <circle cx="7" cy="7" r="5.25" fill="none" stroke="var(--aw-needs)" stroke-width="1.5" />
                    <circle cx="7" cy="7" r="2.25" fill="var(--aw-needs)" />
                  </template>
                  <template v-else-if="item.kind === 'failed'">
                    <circle cx="7" cy="7" r="6" fill="var(--aw-failed)" />
                    <path d="M7 4v3.4" stroke="#fff" stroke-width="1.5" stroke-linecap="round" />
                    <circle cx="7" cy="9.8" r="0.85" fill="#fff" />
                  </template>
                  <template v-else>
                    <circle cx="7" cy="7" r="6" fill="var(--aw-done)" />
                    <path class="aw-check" d="M4.3 7.2 6.1 9 9.7 5.2" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1" />
                  </template>
                </svg>
              </span>
              <div class="min-w-0 flex-1">
                <p class="aw-fg-90 m-0 truncate text-[13px] leading-5 font-medium" dir="auto" :title="item.title">
                  {{ item.title }}<span class="sr-only">, {{ L.state[item.kind] }}</span>
                </p>
                <p v-if="item.detail" :key="item.detail" class="aw-fg-45 aw-fade m-0 truncate text-[12px] leading-4" dir="auto" :title="item.detail">
                  {{ item.detail }}
                </p>
              </div>
              <button
                v-if="actionLabel(item)"
                type="button"
                :data-aw-action="item.id"
                class="inline-flex h-[26px] max-w-[40%] min-w-14 shrink-0 justify-center cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[12px] leading-4 font-medium transition-[background-color,color,transform] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-primary [@media(hover:none)]:h-9"
                :class="item.kind === 'needs-you' ? 'aw-card aw-fg-90 hover:bg-elevated' : 'aw-fg-62 hover:bg-elevated/60 hover:text-highlighted'"
                :aria-label="`${actionLabel(item)}: ${item.title}`"
                :aria-disabled="working.has(item.id) || undefined"
                @click="run(item)"
              >
                <UIcon v-if="working.has(item.id)" name="i-lucide-loader-circle" class="size-3.5 shrink-0 animate-spin" />
                <span class="truncate">{{ actionLabel(item) }}</span>
              </button>
            </li>
          </ul>

          <footer class="aw-line flex items-center gap-2 border-t px-1.5 pt-1 pb-1.5">
            <button
              v-if="hiddenCount"
              type="button"
              class="aw-fg-62 inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[12px] leading-4 font-medium transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
              :aria-expanded="expanded"
              @click="toggleMore"
            >
              {{ expanded ? L.showLess : L.showMore(hiddenCount) }}
              <UIcon name="i-hugeicons-arrow-down-01" class="aw-fg-28 size-3 transition-transform duration-300" :class="expanded && 'rotate-180'" />
            </button>
            <button
              type="button"
              class="aw-fg-62 ml-auto inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md pr-2.5 pl-2 text-[12px] leading-4 font-medium transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
              :aria-expanded="!isCollapsed"
              :aria-controls="`${id}-card`"
              @click="gotIt"
            >
              <UIcon name="i-hugeicons-tick-02" class="aw-fg-45 size-3.5" />
              {{ L.gotIt }}
            </button>
          </footer>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.aw {
  --aw-needs: #e8b000;
  --aw-failed: #f04438;
  --aw-done: #0190fe;
  --aw-ink: var(--ui-text-highlighted);
  --aw-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .aw {
  --aw-needs: #e6c24d;
  --aw-failed: #ff6b5f;
  --aw-done: #4fb0fe;
  --aw-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.aw-card {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: var(--aw-shadow);
}
.aw-fg-90 { color: color-mix(in srgb, var(--aw-ink) 89%, transparent); }
.aw-fg-62 { color: color-mix(in srgb, var(--aw-ink) 62%, transparent); }
.aw-fg-45 { color: color-mix(in srgb, var(--aw-ink) 45%, transparent); }
.aw-fg-28 { color: color-mix(in srgb, var(--aw-ink) 28%, transparent); }
.aw-line { border-color: color-mix(in srgb, var(--aw-ink) 8%, transparent); }
.aw-rule { background: color-mix(in srgb, var(--aw-ink) 11%, transparent); }
.aw-dot-needs-you { background: var(--aw-needs); }
.aw-dot-failed { background: var(--aw-failed); }
.aw-dot-done { background: var(--aw-done); }
.aw-fold { transition: grid-template-rows 320ms cubic-bezier(0.32, 0.72, 0.24, 1), opacity 220ms ease; }
.aw-mark { animation: aw-pop 360ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.aw-halo {
  transform-box: view-box;
  transform-origin: 7px 7px;
  animation: aw-halo 2.4s infinite;
}
.aw-check {
  stroke-dasharray: 1;
  animation: aw-draw 360ms ease-out 120ms both;
}
.aw-tick { animation: aw-tick 320ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.aw-fade { animation: aw-fade 320ms ease backwards; }
@keyframes aw-pop {
  0% { opacity: 0; transform: scale(0.4); }
  60% { transform: scale(1.12); }
  100% { opacity: 1; transform: none; }
}
@keyframes aw-halo {
  0% { opacity: 0.35; transform: scale(1); animation-timing-function: ease-out; }
  70%, 100% { opacity: 0; transform: scale(1.6); }
}
@keyframes aw-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes aw-tick { from { opacity: 0; transform: translateY(4px); } }
@keyframes aw-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .aw *, .aw-fold { transition: none !important; }
  .aw-mark, .aw-halo, .aw-check, .aw-tick, .aw-fade { animation: none; }
  .aw-halo { opacity: 0; }
}
</style>
