<script lang="ts">
export type ApprovalStatus = 'pending' | 'approved' | 'denied'
export type ApprovalRisk = 'low' | 'medium' | 'high'
export interface ApprovalDetail { label: string, value: string }

const RISK = {
  low: { label: 'Low', class: 'bg-(--apc-kbd) text-(--apc-dim)' },
  medium: { label: 'Medium', class: 'apc-risk-medium' },
  high: { label: 'High', class: 'apc-risk-high' },
} as const

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import ApprovalCardActions from './ApprovalCardActions.vue'

export interface ApprovalCardProps {
  /** The action, e.g. "Send campaign email" – also the card's accessible name */
  title: string
  /** One line of context below the title; truncates */
  description?: string
  /** Tinted badge in the header; leave out to hide it */
  risk?: ApprovalRisk
  /** Iconify name for the 32px header tile */
  icon?: string
  details?: ApprovalDetail[]
  /** Controlled status, for v-model:status – back to "pending" starts a fresh request */
  status?: ApprovalStatus
  defaultStatus?: ApprovalStatus
  /** Return a promise to show a spinner and lock the card; a rejection keeps it pending */
  onApprove?: (o: { always: boolean }) => unknown
  /** Shows an Edit button before Deny */
  onEdit?: () => void
  /** Seconds until the request expires on its own */
  expiresIn?: number
  allowAlways?: boolean
  alwaysLabel?: string
  approveLabel?: string
  denyLabel?: string
  editLabel?: string
  /** Show the ⌘↵ / Esc hints – the shortcuts work either way */
  shortcuts?: boolean
  /** Small label on the tray above the card, e.g. "Step 4 · gmail.send" */
  label?: string
  /** Buttons on the gray tray below the card, or inside the card */
  actions?: 'tray' | 'card'
  /** One tight card for side panels: label and risk in its first row, details on a tinted panel, small buttons without hints */
  compact?: boolean
  /** Once decided: a one-line `row`, or the same card with a `note` line in place of the buttons */
  resolved?: 'row' | 'note'
  approvedNote?: string
  deniedNote?: string
  expiredNote?: string
}

const props = withDefaults(defineProps<ApprovalCardProps>(), {
  status: undefined,
  defaultStatus: 'pending',
  icon: 'i-lucide-shield',
  allowAlways: true,
  alwaysLabel: 'Always allow this action',
  approveLabel: 'Approve',
  denyLabel: 'Deny',
  editLabel: 'Edit',
  shortcuts: true,
  actions: 'tray',
  resolved: 'row',
  approvedNote: 'You approved this step',
  deniedNote: 'You denied this step',
  expiredNote: 'This request expired',
})
const emit = defineEmits<{
  'update:status': [status: ApprovalStatus]
  'deny': [o: { reason: 'user' | 'timeout' }]
  'expire': []
}>()
defineSlots<{ preview?: () => unknown, default?: () => unknown, icon?: () => unknown, label?: () => unknown }>()

const id = useId()
const statusState = ref<ApprovalStatus>(props.defaultStatus)
const current = computed(() => props.status ?? statusState.value)
const always = ref(false)
const busy = ref(false)
const reason = ref<'user' | 'timeout'>('user')
const decidedAt = ref<number | null>(null)
const announce = ref('')

const root = ref<HTMLElement>()
const resolvedRow = ref<HTMLElement>()

function settle(next: ApprovalStatus) {
  const hadFocus = !!root.value?.contains(document.activeElement)
  if (props.status === undefined) statusState.value = next
  emit('update:status', next)
  decidedAt.value = Date.now()
  announce.value = `${next === 'approved' ? 'Approved' : reason.value === 'timeout' ? 'Expired' : 'Denied'}: ${props.title}`
  if (hadFocus) nextTick(() => setTimeout(() => resolvedRow.value?.focus({ preventScroll: true }), 220))
}

async function approve() {
  if (busy.value || current.value !== 'pending') return
  const result = props.onApprove?.({ always: always.value })
  if (result && typeof (result as Promise<unknown>).then === 'function') {
    busy.value = true
    try {
      await result
    }
    catch {
      busy.value = false
      return
    }
    busy.value = false
  }
  reason.value = 'user'
  settle('approved')
}

function deny(why: 'user' | 'timeout' = 'user') {
  if (busy.value || current.value !== 'pending') return
  reason.value = why
  emit('deny', { reason: why })
  settle('denied')
}

function onKey(e: KeyboardEvent) {
  if (current.value !== 'pending') return
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    approve()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    deny('user')
  }
}

// Countdown – paused while the card is hovered or focused
const left = ref<number | null>(props.expiresIn ?? null)
const hovered = ref(false)
const focused = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
function startClock() {
  clearInterval(timer)
  left.value = props.expiresIn ?? null
  if (left.value == null || current.value !== 'pending') return
  timer = setInterval(() => {
    if (hovered.value || focused.value || busy.value || left.value == null) return
    left.value -= 1
    if (left.value <= 0) {
      clearInterval(timer)
      emit('expire')
      deny('timeout')
    }
  }, 1000)
}

// A tick for "just now" → "2m ago"
const now = ref(0)
let nowTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  startClock()
  now.value = Date.now()
  nowTimer = setInterval(() => (now.value = Date.now()), 30_000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearInterval(nowTimer)
})
watch(current, (s, prev) => {
  if (s === 'pending' && prev !== 'pending') {
    always.value = false
    busy.value = false
    startClock()
  }
  else if (s !== 'pending') {
    clearInterval(timer)
    if (decidedAt.value == null) decidedAt.value = Date.now()
  }
})
watch(() => props.expiresIn, startClock)

const when = computed(() => {
  if (!decidedAt.value) return 'just now'
  const m = Math.floor(Math.max(0, now.value - decidedAt.value) / 60_000)
  return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`
})
const keepCard = computed(() => current.value === 'pending' || props.resolved === 'note')
const noteText = computed(() => (current.value === 'approved' ? props.approvedNote : reason.value === 'timeout' ? props.expiredNote : props.deniedNote))
const resolvedLabel = computed(() => (current.value === 'approved' ? 'Approved' : reason.value === 'timeout' ? 'Expired' : 'Denied'))
const urgent = computed(() => left.value != null && left.value <= 10)
const countdownText = computed(() => (left.value == null ? '' : `Expires in ${left.value} seconds unless approved or denied.`))

// Height glides between the card and the resolved row
const inner = ref<HTMLElement>()
const height = ref<number>()
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!inner.value) return
  ro = new ResizeObserver(() => (height.value = inner.value?.offsetHeight))
  ro.observe(inner.value)
})
onBeforeUnmount(() => ro?.disconnect())

defineExpose({ approve, deny: () => deny('user') })

const barProps = computed(() => ({
  busy: busy.value,
  allowAlways: props.allowAlways,
  alwaysLabel: props.alwaysLabel,
  approveLabel: props.approveLabel,
  denyLabel: props.denyLabel,
  editLabel: props.editLabel,
  shortcuts: props.shortcuts,
  edit: !!props.onEdit,
  countdown: left.value == null ? undefined : clock(left.value),
  urgent: urgent.value,
  compact: props.compact,
}))
const tray = computed(() => !props.compact && (props.actions === 'tray' || !!props.label))
const rounded = computed(() => (tray.value ? 'rounded-xl' : 'rounded-2xl'))
</script>

<template>
  <div
    ref="root"
    class="apc @container w-full min-w-0 text-[13px]/[1.45] tracking-[-0.006em] text-(--apc-muted)"
    role="group"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="[description ? `${id}-desc` : '', left != null && current === 'pending' ? `${id}-count` : ''].filter(Boolean).join(' ') || undefined"
    :aria-busy="busy || undefined"
    @keydown="onKey"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="focused = root?.contains($event.relatedTarget as Node) ?? false"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <span v-if="left != null && current === 'pending'" :id="`${id}-count`" class="sr-only">{{ countdownText }}</span>

    <div
      class="overflow-hidden rounded-2xl"
      :class="[tray && 'bg-muted ring ring-default', resolved === 'row' && 'transition-[height] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)]']"
      :style="height ? { height: `${height}px` } : undefined"
    >
      <div ref="inner" :class="tray && 'p-1'">
        <div v-if="tray && label && keepCard" class="truncate px-2.5 pt-1 pb-1.5 text-xs text-dimmed">
          {{ label }}
        </div>

        <div class="relative">
        <Transition name="apc-swap">
          <div v-if="keepCard" key="card">
            <div class="apc-surface" :class="[rounded, compact ? 'p-3.5' : 'p-4']">
              <div v-if="compact && (label || $slots.label || risk)" class="mb-3 flex min-h-5 items-center gap-2 text-xs/5 text-(--apc-dim)">
                <span class="flex min-w-0 flex-1 items-center gap-1.5 truncate"><slot name="label">{{ label }}</slot></span>
                <span v-if="risk" class="inline-flex h-5 shrink-0 items-center rounded-md px-[7px] text-[11.5px] font-medium" :class="RISK[risk].class">
                  {{ RISK[risk].label }} risk
                </span>
              </div>
              <div class="flex items-start" :class="compact ? 'gap-2.5' : 'gap-3'">
                <span class="grid shrink-0 place-items-center text-(--apc-fg) inset-ring inset-ring-(--apc-ring)" :class="compact ? 'size-7 rounded-lg' : 'size-8 rounded-[9px]'" aria-hidden="true">
                  <slot name="icon">
                    <UIcon :name="icon" class="size-[13px]" />
                  </slot>
                </span>
                <div class="min-w-0 flex-1" :class="!compact && 'pt-px'">
                  <h3 :id="`${id}-title`" class="m-0 truncate text-(--apc-fg)" :class="compact ? 'text-[13px]/[18px] font-medium' : 'text-sm/5 font-[550] tracking-[-0.011em]'">
                    {{ title }}
                  </h3>
                  <p v-if="description" :id="`${id}-desc`" class="m-0 truncate" :class="compact ? 'text-[12.5px]/[18px] text-(--apc-dim)' : 'mt-px text-[13px]/[18px]'">
                    {{ description }}
                  </p>
                </div>
                <span
                  v-if="risk && !compact"
                  class="mt-px inline-flex h-5.5 shrink-0 items-center gap-1.5 rounded-md px-[7px] text-xs/3 font-medium"
                  :class="RISK[risk].class"
                >
                  {{ RISK[risk].label }}<span class="whitespace-pre @max-[340px]:hidden"> risk</span>
                </span>
              </div>

              <div v-if="$slots.preview || $slots.default || details?.length" class="grid gap-3" :class="compact ? 'mt-3' : 'mt-3.5 border-t border-(--apc-ring) pt-3.5'">
                <slot name="preview">
                  <slot />
                </slot>
                <dl v-if="details?.length" class="m-0 grid" :class="compact ? 'apc-panel grid-cols-[84px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 rounded-[10px] px-3 py-2.5 text-[12.5px]/[18px]' : 'grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 pt-0.5'">
                  <template v-for="d in details" :key="d.label">
                    <dt class="text-(--apc-dim)">
                      {{ d.label }}
                    </dt>
                    <dd class="m-0 truncate text-(--apc-fg)" :title="d.value">
                      {{ d.value }}
                    </dd>
                  </template>
                </dl>
              </div>

              <p
                v-if="current !== 'pending'"
                ref="resolvedRow"
                tabindex="-1"
                class="m-0 flex items-center gap-1.5 text-[12.5px]/[18.5px] outline-none focus-visible:outline-2 focus-visible:outline-primary"
                :class="[current === 'approved' ? 'apc-note-ok' : 'apc-note-no', compact ? 'mt-3' : 'mt-3.5']"
              >
                <UIcon :name="current === 'approved' ? 'i-hugeicons-checkmark-circle-02' : 'i-hugeicons-cancel-circle'" class="size-3.5 shrink-0" />
                <span class="truncate">{{ noteText }}</span>
              </p>
              <div v-else-if="compact" class="mt-3">
                <ApprovalCardActions v-bind="barProps" v-model:always="always" @approve="approve" @deny="deny('user')" @edit="onEdit?.()" />
              </div>
              <div v-else-if="actions === 'card'" class="mt-4 border-t border-(--apc-ring) pt-3.5">
                <ApprovalCardActions v-bind="barProps" v-model:always="always" @approve="approve" @deny="deny('user')" @edit="onEdit?.()" />
              </div>
            </div>

            <div v-if="actions === 'tray' && !compact && current === 'pending'" class="px-2.5 pt-2 pb-1.5">
              <ApprovalCardActions v-bind="barProps" v-model:always="always" tray @approve="approve" @deny="deny('user')" @edit="onEdit?.()" />
            </div>
          </div>

          <div
            v-else
            key="row"
            ref="resolvedRow"
            tabindex="-1"
            class="apc-surface apc-row flex min-h-12 items-center gap-2.5 px-3.5 py-3 outline-none focus-visible:outline-2 focus-visible:outline-primary"
            :class="rounded"
          >
            <span
              class="apc-badge grid size-5.5 shrink-0 place-items-center rounded-full"
              :class="current === 'approved' ? 'apc-ok' : 'bg-(--apc-kbd) text-(--apc-dim)'"
              aria-hidden="true"
            >
              <svg class="apc-draw size-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path v-if="current === 'approved'" d="M4.2 8.2 6.8 10.6 11.9 5.2" pathLength="1" />
                <path v-else d="M4.5 4.5l7 7M11.5 4.5l-7 7" pathLength="1" />
              </svg>
            </span>
            <span class="min-w-0 flex-1 truncate text-[13.5px] font-medium text-(--apc-fg)">{{ title }}</span>
            <span class="shrink-0 text-(--apc-dim)">{{ resolvedLabel }}<span class="@max-[340px]:hidden"> · {{ when }}</span></span>
          </div>
        </Transition>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.apc {
  --apc-fg: #171717;
  --apc-muted: #6b6b6b;
  --apc-dim: #8a8a8a;
  --apc-ring: #ececec;
  --apc-check: #d4d4d4;
  --apc-kbd: rgb(0 0 0 / 0.055);
}
.dark .apc {
  --apc-fg: #ededed;
  --apc-muted: #a1a1a1;
  --apc-dim: #8b8b92;
  --apc-ring: #2a2a2e;
  --apc-check: rgb(255 255 255 / 0.2);
  --apc-kbd: rgb(255 255 255 / 0.07);
}
.apc-surface {
  background: color-mix(in oklab, var(--ui-bg), #fff 0.4%);
  box-shadow: inset 0 0 0 1px var(--apc-ring);
}
.apc-panel { background: rgb(0 0 0 / 0.025); }
.dark .apc-panel { background: rgb(255 255 255 / 0.03); }
.apc-risk-medium { color: #8f6c00; background: #fbf5e2; }
.apc-risk-high { color: #b42318; background: #fdecea; }
.apc-ok { color: #1e8a4f; background: #e9f6ee; }
.apc-note-ok { color: #1e8a4f; }
.apc-note-no { color: #c4320a; }
.dark .apc-risk-medium { color: rgb(230 194 77); background: rgb(230 194 77 / 0.12); }
.dark .apc-risk-high { color: rgb(240 120 110); background: rgb(240 120 110 / 0.12); }
.dark .apc-ok { color: rgb(95 200 138); background: rgb(125 207 159 / 0.13); }
.apc-draw path {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: apc-draw 420ms cubic-bezier(0.22, 1, 0.36, 1) 300ms forwards;
}
.apc-row .apc-badge { animation: apc-pop 460ms cubic-bezier(0.22, 1, 0.36, 1) 140ms backwards; }
/* The old face fades out on top while the height glides to the new one */
.apc-swap-leave-active { position: absolute; inset: 0 0 auto; transition: opacity 260ms, filter 260ms; }
.apc-swap-leave-to { opacity: 0; filter: blur(6px); }
.apc-swap-enter-active { transition: opacity 420ms 120ms cubic-bezier(0.22, 1, 0.36, 1), filter 420ms 120ms cubic-bezier(0.22, 1, 0.36, 1), transform 420ms 120ms cubic-bezier(0.22, 1, 0.36, 1); }
.apc-swap-enter-from { opacity: 0; filter: blur(1.5px); transform: translateY(2px); }
@keyframes apc-draw { to { stroke-dashoffset: 0; } }
@keyframes apc-pop { from { transform: scale(0.5); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .apc *, .apc-swap-enter-active, .apc-swap-leave-active { transition: none !important; }
  .apc-draw path { animation: none; stroke-dashoffset: 0; }
  .apc-row .apc-badge { animation: none; }
}
</style>
