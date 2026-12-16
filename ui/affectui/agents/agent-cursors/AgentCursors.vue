<script lang="ts">
const TONE: Record<string, string> = {
  neutral: 'bg-elevated text-muted',
  info: 'bg-info/10 text-info',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  error: 'bg-error/10 text-error',
}
const SETTLE_MS = 600

type Group = { kind: 'list', id: string, items: DocBlock[] } | { kind: 'block', id: string, block: DocBlock }
interface Spot { x: number, y: number }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId, watch } from 'vue'
import CursorComment from './CursorComment.vue'
import CursorPointer from './CursorPointer.vue'
import CursorText from './CursorText.vue'
import { allBlocks, dollars, piecesOf, type AgentCursor, type CursorAgent, type DocBlock, type DocComment, type DocSuggestion } from './cursors'

export interface AgentCursorsProps {
  agents: CursorAgent[]
  blocks: DocBlock[]
  cursors?: Record<string, AgentCursor | null | undefined>
  comments?: DocComment[]
  suggestions?: DocSuggestion[]
  /** Fixed page height in px – the rest fades out */
  height?: number
  tabs?: { id: string, label: string }[]
  tab?: string
  defaultTab?: string
  /** The agent you follow – controlled with v-model:following */
  following?: string | null
  defaultFollowing?: string | null
  formatCost?: (amount: number) => string
  title?: string
  /** Shows the check in a comment's window */
  onResolveComment?: (comment: DocComment) => void
  /** Shows a reply field in a comment's window */
  onReply?: (comment: DocComment, text: string) => void
  /** Shows "Accept all" when there is more than one suggestion */
  onAcceptAll?: () => void
}

const props = withDefaults(defineProps<AgentCursorsProps>(), {
  cursors: () => ({}),
  comments: () => [],
  suggestions: () => [],
  tab: undefined,
  following: undefined,
  defaultFollowing: null,
  formatCost: dollars,
  title: 'Untitled',
})
const emit = defineEmits<{
  'accept': [suggestion: DocSuggestion]
  'reject': [suggestion: DocSuggestion]
  'update:tab': [id: string]
  'update:following': [id: string | null]
}>()
defineSlots<{ avatar?: (props: { agent: CursorAgent }) => unknown }>()

const uid = useId()
const agentById = computed(() => new Map(props.agents.map(a => [a.id, a])))
const blockById = computed(() => {
  const m = new Map<string, DocBlock>()
  for (const b of allBlocks(props.blocks)) m.set(b.id, b)
  return m
})

// Controlled or not
const ownTab = ref(props.defaultTab ?? props.tabs?.[0]?.id)
const activeTab = computed(() => props.tab ?? ownTab.value)
function setTab(id: string) {
  ownTab.value = id
  emit('update:tab', id)
}
const ownFollowing = ref<string | null>(props.defaultFollowing)
const followingId = computed(() => (props.following !== undefined ? props.following : ownFollowing.value))
function follow(id: string) {
  const next = followingId.value === id ? null : id
  ownFollowing.value = next
  emit('update:following', next)
}
const faded = (agent: string) => !!followingId.value && followingId.value !== agent

const ink = (agent: string) => agentById.value.get(agent)?.color ?? 'var(--acu-ink)'
const present = computed(() => Object.entries(props.cursors).filter((e): e is [string, AgentCursor] => !!e[1] && agentById.value.has(e[0])))
const totalCost = computed(() => props.agents.reduce((t, a) => t + (a.cost ?? 0), 0))
const hasCost = computed(() => props.agents.some(a => a.cost != null))

function faceLabel(a: CursorAgent) {
  const doing = props.cursors[a.id]?.doing
  return doing ? `${a.name} – ${doing}` : a.name
}
function sugLabel(id: string) {
  const s = props.suggestions.find(x => x.id === id)
  if (!s) return ''
  const who = agentById.value.get(s.agent)?.name ?? 'An agent'
  if (s.remove && s.insert) return `${who} suggests replacing ${s.remove} with ${s.insert}`
  if (s.remove) return `${who} suggests removing: ${s.remove}`
  return `${who} suggests adding: ${s.insert ?? ''}`
}

// Consecutive items form one list
const groups = computed<Group[]>(() => {
  const out: Group[] = []
  for (const b of props.blocks) {
    const last = out[out.length - 1]
    if (b.kind === 'item') {
      if (last?.kind === 'list') last.items.push(b)
      else out.push({ kind: 'list', id: `l-${b.id}`, items: [b] })
    } else out.push({ kind: 'block', id: b.id, block: b })
  }
  return out
})
const pieces = (b: DocBlock) => piecesOf(b, props.suggestions, props.cursors, props.comments)
const heldBy = (b: DocBlock) => present.value.find(([, c]) => c.block === b.id && c.point === 'corner')?.[0]

// Positions are measured from the page, so wrapping, zoom and font size all just work
const page = ref<HTMLElement>()
const spots = ref<Record<string, Spot>>({})
const pins = ref<Record<string, Spot>>({})
// Live size of a held image, for its W × H pill
const heldSize = ref<Record<string, string>>({})
const pageW = ref(0)
const pageH = ref(0)
const mounted = ref(false)

function measure() {
  const el = page.value
  if (!el) return
  const base = el.getBoundingClientRect()
  const rel = (r: DOMRect) => ({ left: r.left - base.left, top: r.top - base.top, right: r.right - base.left, bottom: r.bottom - base.top, width: r.width, height: r.height })
  const q = (sel: string) => el.querySelector<HTMLElement>(sel)

  const nextPins: Record<string, Spot> = {}
  for (const c of props.comments) {
    const anchor = c.at != null ? q(`[data-acu-c="${CSS.escape(c.id)}"]`) : null
    const block = q(`[data-acu-block="${CSS.escape(c.block)}"]`)
    if (anchor) {
      const r = rel(anchor.getBoundingClientRect())
      nextPins[c.id] = { x: r.left - 4, y: r.top - 30 + (c.y ?? 0) }
    } else if (block) {
      const r = rel(block.getBoundingClientRect())
      const x = c.x ?? 0
      nextPins[c.id] = x === 0 ? { x: r.left - 38, y: r.top + 4 + (c.y ?? 0) } : { x: r.left + x * r.width - 14, y: r.top - 30 + (c.y ?? 0) }
    }
  }

  const next: Record<string, Spot> = {}
  const nextHeld: Record<string, string> = {}
  for (const [id, c] of present.value) {
    const pin = nextPins[c.block]
    if (pin) {
      // On an open window the pointer rests on its bottom edge, clear of the text
      const win = q(`[data-acu-comment="${CSS.escape(c.block)}"] [role="dialog"]`)
      // While its comment window is open the pointer steps away: the window shows who is writing
      if (!win) next[id] = { x: pin.x + 18, y: pin.y + 20 }
      continue
    }
    const block = q(`[data-acu-block="${CSS.escape(c.block)}"]`)
    if (!block) continue
    if (blockById.value.get(c.block)?.kind === 'image') {
      const r = rel((block.querySelector('[data-acu-frame]') ?? block).getBoundingClientRect())
      if (c.point === 'corner') nextHeld[c.block] = `${Math.round(r.width)} × ${Math.round(r.height)}`
      next[id] = c.point === 'corner' ? { x: r.right - 2, y: r.bottom - 2 } : { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      continue
    }
    const caret = q(`[data-acu-a="${CSS.escape(id)}"]`)
    const r = rel((caret ?? block).getBoundingClientRect())
    next[id] = caret ? { x: r.left + 1, y: r.top + r.height * 0.72 } : { x: r.left, y: r.top + 10 }
  }

  if (JSON.stringify(next) !== JSON.stringify(spots.value)) spots.value = next
  if (JSON.stringify(nextPins) !== JSON.stringify(pins.value)) pins.value = nextPins
  if (JSON.stringify(nextHeld) !== JSON.stringify(heldSize.value)) heldSize.value = nextHeld
  pageW.value = el.clientWidth
  pageH.value = el.clientHeight
}

// Keeps measuring for a moment after a change, so pointers ride along with resizing images
let raf = 0
let until = 0
function settle() {
  until = performance.now() + SETTLE_MS
  if (raf) return
  const loop = () => {
    measure()
    raf = performance.now() < until ? requestAnimationFrame(loop) : 0
  }
  raf = requestAnimationFrame(loop)
}

let ro: ResizeObserver | undefined
function onDocDown(e: PointerEvent) {
  const t = e.target as HTMLElement
  if (openSug.value && !t.closest('[data-acu-sug],[data-acu-window]')) openSug.value = null
}
onMounted(() => {
  mounted.value = true
  measure()
  if (page.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(settle)
    ro.observe(page.value)
  }
  document.fonts?.ready.then(() => settle())
  document.addEventListener('pointerdown', onDocDown)
})
onUpdated(settle)
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
  document.removeEventListener('pointerdown', onDocDown)
})

// Suggestion window
const openSug = ref<string | null>(null)
const sugBox = ref<{ left: number, top: number, bottom: number } | null>(null)
const windowEl = ref<HTMLElement>()
const openSuggestion = computed(() => props.suggestions.find(s => s.id === openSug.value) ?? null)
function openWindow(id: string, el: HTMLElement) {
  if (!page.value) return
  const base = page.value.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  sugBox.value = { left: r.left - base.left, top: r.top - base.top, bottom: r.bottom - base.top }
  openSug.value = id
}
function sugKey(id: string, e: KeyboardEvent) {
  if (e.key === 'Escape') {
    openSug.value = null
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    openSug.value = id
    nextTick(() => windowEl.value?.querySelector<HTMLElement>('button')?.focus())
  }
}
function sugLeave(e: FocusEvent) {
  const to = e.relatedTarget as HTMLElement | null
  if (!to?.closest('[data-acu-sug],[data-acu-window]')) openSug.value = null
}
function closeWindow() {
  const id = openSug.value
  openSug.value = null
  if (id) page.value?.querySelector<HTMLElement>(`[data-acu-sug="${CSS.escape(id)}"]`)?.focus()
}
function decide(accept: boolean) {
  const s = openSuggestion.value
  if (!s) return
  openSug.value = null
  if (accept) emit('accept', s)
  else emit('reject', s)
}
watch(openSuggestion, s => !s && (openSug.value = null))
const windowPos = computed(() => {
  const b = sugBox.value
  if (!b) return {}
  const left = Math.max(8, Math.min(b.left, pageW.value - 268))
  return b.bottom + 150 > pageH.value && b.top > 150 ? { left: `${left}px`, bottom: `${pageH.value - b.top + 8}px` } : { left: `${left}px`, top: `${b.bottom + 8}px` }
})

// New suggestions are announced
const announce = ref('')
let seen = new Set<string>()
watch(() => props.suggestions.map(s => s.id), (ids) => {
  const fresh = props.suggestions.filter(s => !seen.has(s.id))
  seen = new Set(ids)
  const s = fresh[fresh.length - 1]
  if (s && mounted.value) announce.value = `${agentById.value.get(s.agent)?.name ?? 'An agent'} suggests a change${s.note ? `: ${s.note}` : ''}`
}, { immediate: true })
</script>

<template>
  <div class="ui-acu @container grid gap-2">
    <div v-if="tabs?.length" class="flex gap-1.5" role="tablist" aria-label="Views">
      <button
        v-for="t in tabs"
        :id="`${uid}-tab-${t.id}`"
        :key="t.id"
        type="button"
        role="tab"
        :aria-selected="activeTab === t.id"
        class="h-8 rounded-lg px-3 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary"
        :class="activeTab === t.id ? 'bg-default text-highlighted shadow-xs ring ring-default' : 'bg-elevated/70 text-muted hover:text-default'"
        @click="setTab(t.id)"
      >
        {{ t.label }}
      </button>
    </div>

    <div class="overflow-hidden rounded-2xl bg-default ring ring-default">
      <div class="flex h-12 items-center gap-3 border-b border-default px-4">
        <UIcon name="i-lucide-file-text" class="size-4 shrink-0 text-dimmed" />
        <span class="min-w-0 flex-1 truncate text-[13px] font-medium text-muted">{{ title }}</span>
        <div class="flex shrink-0 items-center gap-1.5">
          <button
            v-for="a in agents"
            :key="a.id"
            type="button"
            class="acu-face relative grid size-6.5 place-items-center rounded-full bg-default ring ring-default transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="!cursors[a.id] && 'opacity-60'"
            :style="followingId === a.id ? { background: a.tint ?? `color-mix(in oklab, ${ink(a.id)} 14%, var(--ui-bg))`, '--ink': ink(a.id) } : { '--ink': ink(a.id) }"
            :aria-pressed="followingId === a.id"
            :aria-label="faceLabel(a)"
            :title="faceLabel(a)"
            @click="follow(a.id)"
          >
            <span v-if="cursors[a.id]" class="acu-arc pointer-events-none absolute -inset-px rounded-full" aria-hidden="true" />
            <slot name="avatar" :agent="a">
              <UIcon v-if="a.avatar" :name="a.avatar" class="size-3.5" />
              <span v-else class="text-[11px] font-semibold">{{ a.name[0] }}</span>
            </slot>
          </button>
        </div>
        <span class="hidden shrink-0 text-xs text-muted tabular-nums @min-[520px]:inline">
          <template v-if="suggestions.length">{{ suggestions.length }} suggestion{{ suggestions.length === 1 ? '' : 's' }}</template>
          <template v-else>{{ present.length }} here</template>
        </span>
        <span v-if="hasCost" class="shrink-0 text-xs font-medium text-highlighted tabular-nums">{{ formatCost(totalCost) }}</span>
        <button
          v-if="onAcceptAll"
          type="button"
          :disabled="!suggestions.length"
          class="h-7 shrink-0 rounded-lg bg-inverted px-2.5 text-[13px] font-medium text-inverted transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-25"
          @click="onAcceptAll()"
        >
          Accept all
        </button>
      </div>

      <div
        class="relative"
        :class="height ? 'acu-clip overflow-hidden' : ''"
        :style="height ? { height: `${height}px` } : undefined"
        :role="tabs?.length ? 'tabpanel' : undefined"
        :aria-labelledby="tabs?.length ? `${uid}-tab-${activeTab}` : undefined"
      >
        <div ref="page" class="relative">
          <Transition name="acu-view" mode="out-in">
            <div :key="activeTab ?? 'doc'" class="acu-doc flow-root px-5 pt-7 pb-10 text-[13.5px] leading-[22px] text-default @min-[520px]:px-11 @min-[520px]:pt-9">
              <template v-for="g in groups" :key="g.id">
                <ul v-if="g.kind === 'list'" class="my-3 grid list-disc gap-1 pl-5 marker:text-dimmed">
                  <li v-for="b in g.items" :key="b.id" :data-acu-block="b.id">
                    <CursorText :pieces="pieces(b)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                  </li>
                </ul>
                <h2 v-else-if="g.block.kind === 'title'" :data-acu-block="g.block.id" class="mb-3 clear-both text-[20px] leading-7 font-medium tracking-[-0.01em] text-highlighted">
                  <CursorText :pieces="pieces(g.block)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                </h2>
                <h3 v-else-if="g.block.kind === 'heading'" :data-acu-block="g.block.id" class="mt-6 mb-2 clear-both text-[14.5px] font-medium tracking-[-0.01em] text-highlighted">
                  <CursorText :pieces="pieces(g.block)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                </h3>
                <pre v-else-if="g.block.kind === 'code'" :data-acu-block="g.block.id" class="my-3 clear-both overflow-x-auto rounded-xl bg-elevated/40 p-3.5 font-mono text-xs leading-[19px] whitespace-pre-wrap text-default ring ring-default"><CursorText :pieces="pieces(g.block)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" /></pre>
                <figure
                  v-else-if="g.block.kind === 'image'"
                  :data-acu-block="g.block.id"
                  class="acu-figure my-3"
                  :class="g.block.float === 'left' ? 'float-left mr-6' : g.block.float === 'right' ? 'float-right ml-6' : 'clear-both'"
                  :style="{ width: `${Math.round((g.block.width ?? 1) * 1000) / 10}%` }"
                >
                  <div class="relative">
                  <div
                    data-acu-frame
                    class="relative overflow-hidden rounded-xl"
                    :style="{ aspectRatio: String(g.block.ratio ?? 16 / 9) }"
                  >
                    <div v-if="g.block.loading" class="acu-shimmer absolute inset-0 bg-elevated" role="img" :aria-label="g.block.alt ? `${g.block.alt} (loading)` : 'Image loading'" />
                    <Transition name="acu-fade" appear>
                      <img v-if="!g.block.loading && g.block.src" :src="g.block.src" :alt="g.block.alt ?? ''" class="absolute inset-0 size-full object-cover">
                      <div v-else-if="!g.block.loading" class="acu-mock absolute inset-0" role="img" :aria-label="g.block.alt ?? ''" />
                    </Transition>
                  </div>
                  <!-- Held by a corner: a resize box with four handles and the live size -->
                  <div v-if="heldBy(g.block)" class="acu-held pointer-events-none absolute inset-0" :style="{ '--ink': ink(heldBy(g.block)!) }" aria-hidden="true">
                    <span v-for="h in ['-top-1 -left-1', '-top-1 -right-1', '-bottom-1 -left-1', '-bottom-1 -right-1']" :key="h" class="acu-handle absolute size-2 rounded-full" :class="h" />
                    <span v-if="heldSize[g.block.id]" class="acu-size absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap tabular-nums">{{ heldSize[g.block.id] }}</span>
                  </div>
                  </div>
                  <figcaption v-if="g.block.text" class="mt-1.5 text-[12.5px] text-muted">
                    <CursorText :pieces="pieces(g.block)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                  </figcaption>
                </figure>
                <div v-else-if="g.block.kind === 'table' && g.block.rows?.length" :data-acu-block="g.block.id" class="my-3 clear-both overflow-x-auto rounded-xl ring ring-default">
                  <table class="w-full text-left text-[13.5px]">
                    <thead class="text-muted">
                      <tr>
                        <th v-for="c in g.block.rows[0]" :key="c.id" :data-acu-block="c.id" class="px-3 py-2 font-medium">
                          <CursorText :pieces="pieces(c)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                        </th>
                      </tr>
                    </thead>
                    <TransitionGroup tag="tbody" name="acu-row">
                      <tr v-for="row in g.block.rows.slice(1)" :key="row[0]?.id" class="border-t border-default">
                        <td v-for="c in row" :key="c.id" :data-acu-block="c.id" class="px-3 py-2">
                          <span v-if="c.tone" class="inline-flex rounded-md px-1.5 py-0.5 text-[12px] font-medium" :class="TONE[c.tone]">
                            <CursorText :pieces="pieces(c)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                          </span>
                          <CursorText v-else :pieces="pieces(c)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                        </td>
                      </tr>
                    </TransitionGroup>
                  </table>
                </div>
                <p v-else :data-acu-block="g.block.id" class="my-3">
                  <CursorText :pieces="pieces(g.block)" :ink="ink" :faded="faded" :label="sugLabel" :open-id="openSug" @open="openWindow" @key="sugKey" @leave="sugLeave" />
                </p>
              </template>
            </div>
          </Transition>

          <!-- Comment pins -->
          <template v-if="mounted">
            <CursorComment
              v-for="c in comments.filter(c => pins[c.id])"
              :key="c.id"
              :comment="c"
              :agent="agentById.get(c.agent)"
              :x="pins[c.id]!.x"
              :y="pins[c.id]!.y"
              :page-w="pageW"
              :page-h="height ?? pageH"
              :can-reply="!!onReply"
              :can-resolve="!!onResolveComment"
              :faded="faded(c.agent)"
              @resolve="onResolveComment?.(c)"
              @reply="text => onReply?.(c, text)"
            >
              <template v-if="$slots.avatar" #avatar="{ agent }">
                <slot name="avatar" :agent="agent" />
              </template>
            </CursorComment>
          </template>

          <!-- Pointers: decoration only -->
          <TransitionGroup v-if="mounted" tag="div" name="acu-ptr" class="pointer-events-none absolute inset-0 z-[35]" aria-hidden="true">
            <CursorPointer
              v-for="[id, c] in present.filter(([id]) => spots[id])"
              :key="id"
              :name="agentById.get(id)!.name"
              :ink="ink(id)"
              :x="spots[id]!.x"
              :y="spots[id]!.y"
              :doing="c.doing"
              :cost="agentById.get(id)!.cost != null ? formatCost(agentById.get(id)!.cost!) : undefined"
              :typing="c.typing || c.point === 'corner'"
              :faded="faded(id)"
            />
          </TransitionGroup>

          <!-- Suggestion window -->
          <div
            v-if="openSuggestion"
            ref="windowEl"
            data-acu-window
            role="dialog"
            :aria-label="sugLabel(openSuggestion.id)"
            class="acu-sug-window absolute z-40 grid w-64 gap-2.5 rounded-xl bg-default p-3 text-[13px] shadow-lg ring ring-default"
            :style="windowPos"
            @keydown.esc.stop="closeWindow"
            @focusout="sugLeave"
          >
            <div class="flex items-center gap-2">
              <span class="grid size-5 place-items-center rounded-full ring ring-default">
                <slot v-if="agentById.get(openSuggestion.agent)" name="avatar" :agent="agentById.get(openSuggestion.agent)!">
                  <UIcon v-if="agentById.get(openSuggestion.agent)!.avatar" :name="agentById.get(openSuggestion.agent)!.avatar!" class="size-3" />
                </slot>
              </span>
              <span class="font-medium text-highlighted">{{ agentById.get(openSuggestion.agent)?.name }}</span>
            </div>
            <p class="leading-snug text-muted">
              <template v-if="openSuggestion.note">{{ openSuggestion.note }}</template>
              <template v-else-if="openSuggestion.remove && openSuggestion.insert">Replace <s>{{ openSuggestion.remove }}</s> with <b class="font-medium text-highlighted">{{ openSuggestion.insert }}</b></template>
              <template v-else-if="openSuggestion.remove">Remove <s>{{ openSuggestion.remove }}</s></template>
              <template v-else>Add <b class="font-medium text-highlighted">{{ openSuggestion.insert }}</b></template>
            </p>
            <div class="flex gap-2">
              <button type="button" class="h-7 flex-1 rounded-lg bg-inverted text-[13px] font-medium text-inverted outline-none focus-visible:ring-2 focus-visible:ring-primary" @click="decide(true)">
                Accept
              </button>
              <button type="button" class="h-7 flex-1 rounded-lg bg-elevated text-[13px] font-medium text-default outline-none focus-visible:ring-2 focus-visible:ring-primary" @click="decide(false)">
                Reject
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </div>
</template>

<style>
.ui-acu {
  --acu-ink: #1c1c1e;
  --ui-acu-flag: #18181b;
  --ui-acu-flag-text: #fafafa;
  --ui-acu-edge: linear-gradient(90deg, #ec4899, #8b5cf6 50%, #3b82f6);
}
.dark .ui-acu, [data-theme="dark"] .ui-acu {
  --acu-ink: #ececec;
  --ui-acu-flag: #f4f4f5;
  --ui-acu-flag-text: #18181b;
}

/* Text marks */
.ui-acu .acu-sel { background: color-mix(in oklab, var(--ink) 16%, transparent); border-radius: 2px; transition: background-color .3s; animation: acu-in .3s ease-out; }
.ui-acu .acu-caret { position: relative; }
.ui-acu .acu-caret::after { content: ''; position: absolute; left: -1px; top: -.05em; bottom: -.1em; width: 1.5px; border-radius: 1px; background: var(--ink); }
.ui-acu .acu-caret[data-faded]::after { opacity: .3; }
.ui-acu .acu-anchor { position: relative; }
.ui-acu .acu-sug { cursor: pointer; animation: acu-in .4s ease-out; }
.ui-acu .acu-sug[data-open] { background: color-mix(in oklab, var(--ink) 8%, transparent); }
.ui-acu .acu-del { text-decoration: line-through; color: color-mix(in oklab, var(--ink) 30%, var(--ui-text-dimmed)); text-decoration-color: color-mix(in oklab, var(--ink) 40%, var(--ui-text-dimmed)); }
.ui-acu .acu-ins { color: var(--ink); text-decoration: underline; text-decoration-color: color-mix(in oklab, var(--ink) 55%, transparent); text-underline-offset: .2em; background: color-mix(in oklab, var(--ink) 7%, transparent); }
.ui-acu .acu-ins:empty { background: none; }

/* Pointers and flags */
.ui-acu .acu-pointer { transition: transform .5s cubic-bezier(.22, 1, .36, 1), opacity .3s; will-change: transform; }
.ui-acu .acu-pointer[data-typing] { transition-duration: .09s, .3s; transition-timing-function: linear, ease; }
.ui-acu .acu-pop { animation: acu-pop .35s cubic-bezier(.34, 1.56, .64, 1); transform-origin: 3px 3px; }
.ui-acu .acu-flag { background: var(--ui-acu-flag); color: var(--ui-acu-flag-text); box-shadow: 0 6px 18px -6px rgb(0 0 0 / .35); }
.ui-acu .acu-pointer .acu-flag { position: absolute; }
.ui-acu .acu-pointer .acu-flag::after { content: ''; position: absolute; left: 8px; right: 8px; bottom: -1px; height: 2px; border-radius: 2px; background: var(--ui-acu-edge); filter: blur(1.5px); opacity: .9; }
.ui-acu .acu-cost { background: color-mix(in oklab, var(--ui-acu-flag-text) 14%, transparent); }
.ui-acu .acu-doing-text { opacity: .8; }
.ui-acu .acu-muted { opacity: .6; }
.ui-acu .acu-doing-enter-active, .ui-acu .acu-doing-leave-active { transition: opacity .2s, transform .25s cubic-bezier(.22, 1, .36, 1); }
.ui-acu .acu-doing-enter-from { opacity: 0; transform: translateX(-6px); }
.ui-acu .acu-doing-leave-to { opacity: 0; }
.ui-acu .acu-ptr-leave-active { transition: opacity .3s; }
.ui-acu .acu-ptr-leave-to { opacity: 0; }

/* Comments */
.ui-acu .acu-comment { transition: transform .4s cubic-bezier(.22, 1, .36, 1), opacity .3s; }
.ui-acu .acu-window { border-bottom: 0; }
.ui-acu .acu-window-enter-active, .ui-acu .acu-window-leave-active { transition: opacity .18s, transform .24s cubic-bezier(.22, 1, .36, 1); }
.ui-acu .acu-window-enter-from, .ui-acu .acu-window-leave-to { opacity: 0; transform: scale(.4); }
.ui-acu .acu-reply { background: color-mix(in oklab, var(--ui-acu-flag-text) 10%, transparent); color: inherit; box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ui-acu-flag-text) 16%, transparent); }
.ui-acu .acu-reply::placeholder { color: inherit; opacity: .5; }
.ui-acu .acu-resolve { background: var(--ui-acu-flag-text); color: var(--ui-acu-flag); }
.ui-acu .acu-type-caret { display: inline-block; width: 1.5px; height: 1em; margin-left: 1px; vertical-align: -.15em; background: currentColor; animation: acu-blink 1s steps(1) infinite; }

/* Faces */
.ui-acu .acu-arc {
  background: conic-gradient(from 0deg, transparent 0deg, var(--ink) 200deg, transparent 200deg);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px));
  animation: acu-spin 1.6s linear infinite, acu-in .6s ease-out;
}

/* Images */
.ui-acu .acu-figure { transition: width .35s cubic-bezier(.22, 1, .36, 1); }
.ui-acu .acu-mock { background: linear-gradient(135deg, color-mix(in oklab, var(--ui-bg-elevated) 90%, #93c5fd), var(--ui-bg-elevated)); }
.ui-acu .acu-shimmer { background-image: linear-gradient(100deg, transparent 30%, color-mix(in oklab, var(--ui-bg) 60%, transparent) 50%, transparent 70%); background-size: 250% 100%; animation: acu-shimmer 1.6s linear infinite; }
.ui-acu .acu-held { box-shadow: 0 0 0 1.5px var(--ink); animation: acu-in .2s ease-out; }
.ui-acu .acu-handle { background: var(--ui-bg); box-shadow: 0 0 0 1.5px var(--ink); }
.ui-acu .acu-size { background: var(--ui-acu-flag); color: var(--ui-acu-flag-text); }
.ui-acu .acu-fade-enter-active { transition: opacity .5s; }
.ui-acu .acu-fade-enter-from { opacity: 0; }

/* Page */
.ui-acu .acu-clip { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 140px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 140px), transparent); }
.ui-acu .acu-view-enter-active, .ui-acu .acu-view-leave-active { transition: opacity .2s; }
.ui-acu .acu-view-enter-from, .ui-acu .acu-view-leave-to { opacity: 0; }
.ui-acu .acu-row-enter-active { transition: opacity .3s, transform .35s cubic-bezier(.22, 1, .36, 1); }
.ui-acu .acu-row-enter-from { opacity: 0; transform: translateY(-6px); }

@keyframes acu-in { from { opacity: 0; } }
@keyframes acu-pop { from { opacity: 0; transform: scale(.4); } }
@keyframes acu-spin { to { transform: rotate(360deg); } }
@keyframes acu-blink { 50% { opacity: 0; } }
@keyframes acu-shimmer { from { background-position: 150% 0; } to { background-position: -100% 0; } }

@media (prefers-reduced-motion: reduce) {
  .ui-acu *, .ui-acu *::before, .ui-acu *::after { animation: none !important; transition: none !important; }
}
</style>
