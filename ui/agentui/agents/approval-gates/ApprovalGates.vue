<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import GateCard from './GateCard.vue'
import GateInput from './GateInput.vue'
import GateMark from './GateMark.vue'
import { DECISION_LABEL, STAMP_LABEL, type ApprovalGate, type GateDecision } from './gates'

export interface ApprovalGatesProps {
  /** Every gate of the run, in the order they came up */
  gates: ApprovalGate[]
  /** What the run is about – muted next to the title */
  task?: string
  /** The run is still going: with nothing open it reads Running */
  live?: boolean
  title?: string
}

const props = withDefaults(defineProps<ApprovalGatesProps>(), {
  live: false,
  title: 'Approvals',
})
const emit = defineEmits<{ decide: [id: string, decision: GateDecision, value?: string] }>()

const id = useId()
// Decisions made here – shown at once, even before the parent updates the gate
const local = ref<Record<string, { status: GateDecision, note?: string, order: number }>>({})
let decisions = 0

const view = computed(() => props.gates.map((g) => {
  const l = local.value[g.id]
  return l && g.status === 'open' ? { ...g, status: l.status, note: l.note ?? g.note, at: 'just now' } : g
}))
const open = computed(() => view.value.filter(g => g.status === 'open'))
const decided = computed(() => {
  const list = view.value.filter(g => g.status !== 'open')
  // Most recent first: decided here by time, the rest newest gate first
  return list.sort((a, b) => (local.value[b.id]?.order ?? -1) - (local.value[a.id]?.order ?? -1) || view.value.indexOf(b) - view.value.indexOf(a))
})

// A gate list without any of the local decisions starts a new run
watch(() => props.gates, (gates) => {
  const ids = new Set(gates.map(g => g.id))
  const keep = Object.fromEntries(Object.entries(local.value).filter(([k]) => ids.has(k) && gates.find(g => g.id === k)?.status !== 'open'))
  if (Object.keys(keep).length !== Object.keys(local.value).length) local.value = keep
})

const index = ref(0)
watch(() => open.value.length, (n) => {
  if (index.value > n - 1) index.value = Math.max(0, n - 1)
})
const top = computed(() => open.value[index.value])
const backs = computed(() => {
  const n = open.value.length
  return Array.from({ length: Math.min(n - 1, 2) }, (_, k) => ({ gate: open.value[(index.value + k + 1) % n]!, depth: k + 1 }))
})

const holds = computed(() => top.value?.holds ?? [])
const allHolds = computed(() => open.value.reduce((n, g) => n + (g.holds?.length ?? 0), 0))
const stopped = computed(() => decided.value.find(g => g.status === 'rejected'))

// A rejection stops the run, even while other gates are still open
const runText = computed(() => {
  if (stopped.value) return `Stopped at “${stopped.value.action}”`
  if (open.value.length) {
    const steps = allHolds.value
    const gates = open.value.length
    return steps
      ? `Paused – ${steps} ${steps === 1 ? 'step waits' : 'steps wait'} on ${gates} ${gates === 1 ? 'gate' : 'gates'}`
      : `Paused on ${gates} ${gates === 1 ? 'gate' : 'gates'}`
  }
  return props.live ? 'Running' : 'Finished'
})

const badge = computed(() => {
  if (stopped.value) return { text: 'Stopped', class: 'gate-red', dot: false }
  if (open.value.length) return { text: 'Waiting on you', class: 'gate-amber', dot: true }
  if (props.live) return { text: 'Running', class: 'gate-ok', dot: true }
  return { text: 'All decided', class: 'gate-ok', dot: false }
})

// Motion: the top card rises when it changes, new cards slide in behind, decided cards drop away
const mounted = ref(false)
const rise = ref('')
const arriving = ref<Set<string>>(new Set())
const stamp = ref<{ gate: ApprovalGate, decision: GateDecision, key: number } | null>(null)
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}

onMounted(() => {
  mounted.value = true
})
onBeforeUnmount(() => timers.forEach(clearTimeout))

watch(() => top.value?.id, (t) => {
  if (mounted.value && t) rise.value = t
})
watch(() => props.gates.map(g => g.id), (ids, old) => {
  const fresh = ids.filter(i => !old.includes(i))
  if (mounted.value && fresh.length) {
    arriving.value = new Set([...arriving.value, ...fresh])
    later(() => {
      const next = new Set(arriving.value)
      fresh.forEach(i => next.delete(i))
      arriving.value = next
    }, 400)
  }
})

const announce = ref('')
const card = ref<InstanceType<typeof GateCard>>()
const stack = ref<HTMLElement>()

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function decide(gateId: string, decision: GateDecision, value?: string) {
  const gate = open.value.find(g => g.id === gateId)
  if (!gate) return
  const hadFocus = !!stack.value?.contains(document.activeElement)
  if (!reduced() && gate.id === top.value?.id) {
    const key = Date.now()
    stamp.value = { gate, decision, key }
    later(() => {
      if (stamp.value?.key === key) stamp.value = null
    }, 400)
  }
  local.value = { ...local.value, [gateId]: { status: decision, note: value, order: ++decisions } }
  emit('decide', gateId, decision, value)
  const left = open.value.length
  announce.value = `${DECISION_LABEL[decision]}: ${gate.action}. ${left ? `${left} ${left === 1 ? 'request' : 'requests'} left` : 'Nothing left to decide'}`
  if (hadFocus) nextTick(() => card.value?.focusApprove())
}

function onStackKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement
  if (el.tagName === 'TEXTAREA' || open.value.length < 2) return
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!step) return
  e.preventDefault()
  go(step)
}

function go(step: number) {
  const n = open.value.length
  if (!n) return
  index.value = (index.value + step + n) % n
  nextTick(() => card.value?.focusApprove())
}

function backStyle(depth: number) {
  return {
    zIndex: 10 - depth,
    transform: `translateY(${-11 * depth}px) scale(${1 - 0.05 * depth})`,
    opacity: depth === 1 ? 0.78 : 0,
  }
}

const expandedRows = ref<Set<string>>(new Set())
function toggleRow(gid: string) {
  const next = new Set(expandedRows.value)
  if (next.has(gid)) next.delete(gid)
  else next.add(gid)
  expandedRows.value = next
}

defineExpose({ decide })
</script>

<template>
  <div class="gates @container grid w-full max-w-[560px] grid-cols-[minmax(0,1fr)] text-[13px] leading-5 text-(--g-text)">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <!-- Summary -->
    <section class="gate-raised rounded-xl" :aria-labelledby="`${id}-title`">
      <header class="flex h-[39px] items-center gap-2 border-b border-(--g-line) pr-2.5 pl-3">
        <svg viewBox="0 0 16 16" class="size-4 shrink-0 text-(--g-dim)" fill="currentColor" aria-hidden="true">
          <rect x="3.5" y="1.5" width="9" height="3" rx="1.2" opacity="0.3" />
          <rect x="2.25" y="3.5" width="11.5" height="3.5" rx="1.3" opacity="0.55" />
          <rect x="1" y="6.25" width="14" height="8.25" rx="2" />
        </svg>
        <h2 :id="`${id}-title`" class="m-0 flex min-w-0 flex-1 items-baseline gap-2 text-[13px] leading-5 font-medium text-(--g-hi)">
          <span class="shrink-0">{{ title }}</span>
          <span v-if="task" class="min-w-0 truncate font-normal text-(--g-dim) @max-[559px]:hidden">{{ task }}</span>
        </h2>
        <span class="inline-flex h-5 shrink-0 items-center gap-[5px] rounded-[5px] px-[7px] text-[11.5px] leading-4 font-medium" :class="badge.class">
          <span v-if="badge.dot" class="gate-pulse size-1.5 rounded-full bg-current" aria-hidden="true" />
          {{ badge.text }}
        </span>
      </header>
      <dl class="m-0 grid grid-cols-[minmax(131.8px,auto)_minmax(98.8px,auto)_minmax(0,1fr)] pt-[9px] pb-2.5 @max-[559px]:grid-cols-2 @max-[559px]:gap-y-2">
        <div class="px-3">
          <dt class="gate-label">
            Waiting on you
          </dt>
          <dd class="m-0 mt-px text-[13px] leading-5 font-medium text-(--g-text) tabular-nums">
            {{ open.length }}
          </dd>
        </div>
        <div class="border-l border-(--g-line) px-3">
          <dt class="gate-label">
            Decided
          </dt>
          <dd class="m-0 mt-px text-[13px] leading-5 font-medium text-(--g-text) tabular-nums">
            {{ decided.length }}/{{ gates.length }}
          </dd>
        </div>
        <div class="min-w-0 border-l border-(--g-line) px-3 @max-[559px]:col-span-2 @max-[559px]:border-l-0">
          <dt class="gate-label">
            Run
          </dt>
          <dd class="m-0 mt-px truncate text-[13px] leading-5 font-medium text-(--g-text)" :title="runText">
            {{ runText }}
          </dd>
        </div>
      </dl>
    </section>

    <!-- The stack of open requests -->
    <div class="mt-3.5">
      <div
        ref="stack"
        role="group"
        :aria-label="open.length ? `${open.length} ${open.length === 1 ? 'request waits' : 'requests wait'} – on top: ${top?.action}` : 'No requests'"
        class="grid h-[360px] grid-cols-[minmax(0,1fr)] pt-[22px]"
        @keydown="onStackKey"
      >
        <button
          v-for="b in backs"
          :key="`back-${b.gate.id}`"
          type="button"
          class="gate-back gate-raised cursor-pointer rounded-[14px] [grid-area:1/1]"
          :class="arriving.has(b.gate.id) && 'gate-arrive'"
          :style="backStyle(b.depth)"
          :tabindex="b.depth === 1 ? 0 : -1"
          :aria-hidden="b.depth > 1 || undefined"
          @click="go(b.depth)"
        >
          <span class="sr-only">Show {{ b.gate.action }}</span>
        </button>

        <div v-if="top" :key="`top-${top.id}`" class="z-10 [grid-area:1/1]" :class="rise === top.id && 'gate-rise'" @animationend="rise = ''">
          <GateCard
            ref="card"
            :gate="top"
            @approve="decide(top.id, 'approved')"
            @reject="decide(top.id, 'rejected')"
            @edited="(v) => decide(top!.id, 'edited', v)"
          />
        </div>

        <div v-else class="gate-fade grid place-content-center justify-items-center rounded-[14px] bg-(--g-well) text-center [grid-area:1/1]">
          <span class="grid size-[26px] place-items-center rounded-full" :class="stopped ? 'gate-red' : 'gate-ok'" aria-hidden="true">
            <UIcon :name="stopped ? 'i-lucide-x' : 'i-lucide-check'" class="size-3" />
          </span>
          <p class="m-0 mt-2 text-[13px] leading-5 font-medium text-(--g-text)">
            {{ stopped ? 'The run stopped' : live ? 'Nothing waits on you' : 'Every request is decided' }}
          </p>
          <p class="m-0 mt-1 text-[12px] leading-[18px] text-(--g-dim)">
            {{ stopped ? `“${stopped.action}” was rejected – nothing after it runs` : live ? 'The run keeps going.' : 'The run can finish.' }}
          </p>
        </div>

        <div
          v-if="stamp"
          :key="stamp.key"
          class="gate-stamp gate-top z-20 self-start rounded-[14px] px-4 py-3.5 [grid-area:1/1]"
          aria-hidden="true"
        >
          <div class="flex items-center gap-2">
            <GateMark :gate="stamp.gate" />
            <span class="min-w-0 flex-1 truncate text-[12px] leading-4 text-(--g-dim)">{{ stamp.gate.agent }}</span>
            <span class="inline-flex h-5 shrink-0 items-center rounded-[5px] px-[7px] text-[11.5px] leading-4 font-medium" :class="stamp.decision === 'rejected' ? 'gate-red' : 'gate-ok'">
              {{ STAMP_LABEL[stamp.decision] }}
            </span>
          </div>
          <p class="m-0 mt-2.5 truncate text-[15px] leading-[22px] font-medium text-(--g-hi)">
            {{ stamp.gate.action }}
          </p>
        </div>
      </div>

      <div class="flex h-9 items-end gap-3 pb-px pl-0.5">
        <p v-if="holds.length" :key="top?.id" class="gate-fade m-0 flex h-6 min-w-0 flex-1 items-center gap-1.5 text-[12px] leading-4">
          <UIcon name="i-lucide-lock" class="size-[11px] shrink-0 text-(--g-amber)" />
          <span class="truncate"><span class="text-(--g-amber)">Holds {{ holds.length }} {{ holds.length === 1 ? 'step' : 'steps' }}:</span> <span class="text-(--g-dim)">{{ holds.join(', ') }}</span></span>
        </p>
        <div
          class="ml-auto flex shrink-0 items-center gap-0.5 text-[12px] leading-4 text-(--g-dim) tabular-nums transition-opacity duration-200"
          :class="open.length > 1 ? 'opacity-100' : 'pointer-events-none opacity-0'"
          :inert="open.length < 2 || undefined"
        >
          <button type="button" class="gate-nav" aria-label="Previous request" @click="go(-1)">
            <UIcon name="i-lucide-chevron-left" class="size-3" />
          </button>
          <span class="w-11 text-center">{{ open.length ? index + 1 : 0 }} of {{ open.length }}</span>
          <button type="button" class="gate-nav" aria-label="Next request" @click="go(1)">
            <UIcon name="i-lucide-chevron-right" class="size-3" />
          </button>
        </div>
      </div>
    </div>

    <!-- Decided -->
    <section v-if="decided.length" class="mt-1.5" :aria-labelledby="`${id}-decided`">
      <h3 :id="`${id}-decided`" class="gate-label m-0">
        Decided
      </h3>
      <ol class="m-0 mt-1.5 grid list-none gap-[3px] p-0">
        <li v-for="g in decided" :key="g.id" class="gate-raised rounded-[9px]">
          <button
            type="button"
            class="flex h-8 w-full cursor-pointer items-center gap-2 rounded-[9px] px-[9px] text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            :aria-expanded="expandedRows.has(g.id)"
            @click="toggleRow(g.id)"
          >
            <span class="grid size-3.5 shrink-0 place-items-center rounded-full" :class="g.status === 'rejected' ? 'gate-red' : 'bg-(--g-chip) text-(--g-dim)'" aria-hidden="true">
              <UIcon v-if="g.status === 'rejected'" name="i-lucide-x" class="gate-row-x size-2.5" />
              <svg v-else class="size-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 14.5s1.5 0 3.5 3.5c0 0 5.559-9.167 10.5-11" /></svg>
            </span>
            <span class="min-w-0 flex-1 truncate text-[12px] leading-5 font-medium text-(--g-text)">{{ g.action }}</span>
            <span class="shrink-0 text-[11.5px] leading-5 text-(--g-dim) max-sm:hidden">{{ g.agent }}</span>
            <span class="flex shrink-0 items-center text-[11.5px] leading-4 text-(--g-muted)">
              <span v-if="g.status === 'rejected'" class="gate-red inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-[11px] font-medium">{{ DECISION_LABEL.rejected }}</span>
              <template v-else>{{ DECISION_LABEL[g.status as GateDecision] }}</template><span v-if="g.at" class="text-(--g-faint)">&nbsp;· {{ g.at }}</span>
            </span>
            <UIcon name="i-hugeicons-arrow-down-01" class="gate-chev size-3 shrink-0 text-(--g-faint) transition-transform duration-200" :class="expandedRows.has(g.id) && 'rotate-180'" />
          </button>
          <div v-if="expandedRows.has(g.id)" class="grid gap-1.5 pr-2.5 pb-2.5 pl-[31px]">
            <p class="m-0 text-[12px] leading-[18px] text-(--g-muted)">
              {{ g.reason }}
            </p>
            <p v-if="g.note" class="m-0 rounded-lg px-2.5 py-2 text-[12px] leading-[18px]" :class="g.status === 'rejected' ? 'gate-red' : 'bg-(--g-well) text-(--g-muted)'">
              {{ g.status === 'rejected' ? `Rejected – ${g.note}` : `Changed to: ${g.note}` }}
            </p>
            <GateInput :gate="g" />
          </div>
        </li>
      </ol>
    </section>
  </div>
</template>

<style>
.gates {
  --g-hi: var(--ui-text-highlighted);
  --g-text: rgb(0 0 0 / 0.88);
  --g-muted: rgb(0 0 0 / 0.61);
  --g-dim: rgb(0 0 0 / 0.45);
  --g-faint: rgb(0 0 0 / 0.27);
  --g-card: var(--ui-bg);
  --g-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --g-shadow-top: 0 0 0 0.5px rgb(0 0 0 / 0.07), 0 1px 2px rgb(0 0 0 / 0.05), 0 10px 28px -12px rgb(0 0 0 / 0.16);
  --g-line: rgb(0 0 0 / 0.06);
  --g-well: rgb(0 0 0 / 0.024);
  --g-well-edge: rgb(0 0 0 / 0.06);
  --g-chip: rgb(0 0 0 / 0.05);
  --g-amber: rgb(178 94 0);
  --g-amber-bg: rgb(255 156 0 / 0.16);
  --g-red: rgb(215 36 0 / 0.855);
  --g-red-bg: rgb(245 43 0 / 0.094);
  --g-ok: rgb(0 125 46 / 0.88);
  --g-ok-bg: rgb(0 164 51 / 0.098);
  --g-add: rgb(20 92 53);
  --g-add-bg: rgb(95 200 138 / 0.08);
  --g-del: rgb(196 50 10);
  --g-del-bg: rgb(240 68 56 / 0.07);
  --g-solid: rgb(0 0 0 / 0.88);
  --g-solid-text: rgb(252 252 252);
}
.dark .gates {
  --g-text: rgb(255 255 255 / 0.9);
  --g-muted: rgb(255 255 255 / 0.62);
  --g-dim: rgb(255 255 255 / 0.45);
  --g-faint: rgb(255 255 255 / 0.28);
  --g-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --g-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --g-shadow-top: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  --g-line: rgb(255 255 255 / 0.07);
  --g-well: rgb(255 255 255 / 0.035);
  --g-well-edge: rgb(255 255 255 / 0.08);
  --g-chip: rgb(255 255 255 / 0.07);
  --g-amber: rgb(255 179 92);
  --g-amber-bg: rgb(251 106 0 / 0.145);
  --g-red: rgb(255 138 122);
  --g-red-bg: rgb(255 53 35 / 0.17);
  --g-ok: rgb(95 200 138);
  --g-ok-bg: rgb(0 240 74 / 0.12);
  --g-add: rgb(95 200 138);
  --g-add-bg: rgb(125 207 159 / 0.1);
  --g-del: rgb(255 138 122);
  --g-del-bg: rgb(255 107 95 / 0.1);
  --g-solid: rgb(255 255 255 / 0.92);
  --g-solid-text: rgb(20 20 22);
}
.gate-raised { background: var(--g-card); box-shadow: var(--g-shadow); }
.gate-top { background: var(--g-card); box-shadow: var(--g-shadow-top); }
.gate-well { background: var(--g-well); box-shadow: inset 0 0 0 0.5px var(--g-well-edge); }
.gate-label { font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.5px; text-transform: uppercase; color: var(--g-dim); }
.gate-amber { color: var(--g-amber); background: var(--g-amber-bg); }
.gate-red { color: var(--g-red); background: var(--g-red-bg); }
.gate-ok { color: var(--g-ok); background: var(--g-ok-bg); }
.gate-btn {
  --icon-stroke: 1.8;
  display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 7px;
  font-size: 13px; line-height: 16px; font-weight: 500; color: var(--g-text);
  background: var(--g-card); box-shadow: var(--g-shadow); cursor: pointer; outline: none;
  transition: background-color 150ms, color 150ms, opacity 150ms;
}
.gate-btn:focus-visible { box-shadow: var(--g-shadow), 0 0 0 2px color-mix(in oklab, var(--ui-primary) 50%, transparent); }
.gate-btn:disabled { opacity: 0.5; cursor: default; }
.gate-btn-ghost { padding: 0 8px 0 6px; background: transparent; box-shadow: none; color: var(--g-muted); }
.gate-btn-ghost:hover { color: var(--g-hi); }
.gate-btn-solid { background: var(--g-solid); color: var(--g-solid-text); box-shadow: none; }
.gate-nav {
  --icon-stroke: 1.8;
  display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; cursor: pointer; outline: none;
  transition: background-color 150ms, color 150ms;
}
.gate-nav:hover { background: var(--g-chip); color: var(--g-hi); }
.gate-nav:focus-visible { box-shadow: 0 0 0 2px color-mix(in oklab, var(--ui-primary) 50%, transparent); }
.gate-chev { --icon-stroke: 1.8; }
.gate-row-x { --icon-stroke: 3; }
.gate-back {
  transform-origin: 50% 0;
  transition: transform 360ms cubic-bezier(0.16, 1, 0.3, 1), opacity 360ms cubic-bezier(0.16, 1, 0.3, 1);
}
.gate-arrive { animation: gate-arrive 200ms ease-out; }
.gate-rise { transform-origin: 50% 0; animation: gate-rise 360ms cubic-bezier(0.16, 1, 0.3, 1); }
.gate-stamp {
  transform-origin: 50% 0;
  animation: gate-stamp 360ms cubic-bezier(0.16, 1, 0.3, 1) forwards, gate-stamp-fade 360ms cubic-bezier(0.25, 0.8, 0.4, 1) forwards;
}
.gate-fade { animation: gate-fade 300ms ease-out; }
.gate-pulse { animation: gate-pulse 1.44s ease-in-out infinite; }
@keyframes gate-arrive { from { transform: translateY(-22px) scale(0.9); opacity: 0; } }
@keyframes gate-rise { from { transform: translateY(-11px) scale(0.96); opacity: 0.6; } }
@keyframes gate-stamp { to { transform: translateY(36px) scale(0.96); } }
@keyframes gate-stamp-fade { to { opacity: 0; } }
@keyframes gate-fade { from { opacity: 0; } }
@keyframes gate-pulse { 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) {
  .gate-back { transition: none; }
  .gate-arrive, .gate-rise, .gate-stamp, .gate-fade, .gate-pulse { animation: none; }
}
</style>
