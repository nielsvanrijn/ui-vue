<script lang="ts">
import type { Component } from 'vue'

export type TrailState = 'done' | 'running' | 'pending' | 'waiting' | 'failed' | 'declined'

export interface TrailSubstep {
  id?: string
  title: string
  state?: 'done' | 'running' | 'pending'
  /** A short fact on the right – a file, a diff, a count */
  detail?: string
}

export interface TrailStep {
  id: string
  title: string
  state: TrailState
  /** ms as a number, or your own text */
  duration?: number | string
  /** What a running step does right now – one word, "Testing" */
  status?: string
  /** ms since epoch – a live timer next to the status */
  startedAt?: number
  /** Needs approval before it runs */
  gate?: boolean
  /** What a waiting step asks you to approve */
  ask?: string
  /** The tool or system it works in; logo is an Iconify name or a component, color tints a one-colour logo */
  tool?: { logo: string | Component, name: string, color?: string }
  substeps?: TrailSubstep[]
}

export interface AgentTrailLabels {
  title: string
  running: string
  approval: string
  waiting: string
  failed: string
  declined: string
  done: string
  pending: string
  empty: string
  untitled: string
  earlier: string
  more: string
  fewer: string
  approve: string
  decline: string
}

const DEFAULT_LABELS: AgentTrailLabels = {
  title: 'Agent steps',
  running: 'Running',
  approval: 'Approval',
  waiting: 'Needs you',
  failed: 'Failed',
  declined: 'Declined',
  done: 'Done',
  pending: 'To do',
  empty: 'No steps yet',
  untitled: 'Untitled step',
  earlier: 'earlier',
  more: 'more',
  fewer: 'Show fewer',
  approve: 'Approve',
  decline: 'Decline',
}

export function formatTrailTime(ms: number) {
  if (!Number.isFinite(ms) || ms < 1000) return '<1s'
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${m % 60}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

// Branch geometry, in px from the marker's bottom edge
const X0 = 9
const X1 = 21
const BEND = 14
const BEND_LEN = 19.68
// The travelling light: 2px dashes fading towards the tail
const LIGHT = Array.from({ length: 14 }, (_, k) => k + 1)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'

export interface AgentTrailProps {
  steps: TrailStep[]
  /** The task, in a header with the count; leave it out for no header */
  title?: string
  agent?: { name: string, logo?: string | Component }
  /** Ids of steps showing their sub-steps, for v-model:expanded */
  expanded?: string[]
  labels?: Partial<AgentTrailLabels>
  /** Listening turns "Needs you" into a button with Approve and Decline */
  onApprove?: (step: TrailStep) => void
  onDecline?: (step: TrailStep) => void
}

const props = defineProps<AgentTrailProps>()
const emit = defineEmits<{ 'update:expanded': [ids: string[]] }>()

const uid = useId()
const L = computed<AgentTrailLabels>(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const steps = computed(() => props.steps ?? [])
const doneCount = computed(() => steps.value.filter(s => s.state === 'done').length)

// Uncontrolled: the running step opens by itself, a click overrides it
const overrides = reactive(new Map<string, boolean>())
function isOpen(step: TrailStep) {
  if (!step.substeps?.length) return false
  if (props.expanded) return props.expanded.includes(step.id)
  return overrides.get(step.id) ?? step.state === 'running'
}
function toggle(step: TrailStep) {
  const next = !isOpen(step)
  overrides.set(step.id, next)
  emit('update:expanded', steps.value.filter(s => (s.id === step.id ? next : isOpen(s))).map(s => s.id))
}

// More than six sub-steps fold to five around the running one
const showAll = reactive(new Set<string>())
function visible(step: TrailStep) {
  const subs = step.substeps ?? []
  if (subs.length <= 6 || showAll.has(step.id)) return { rows: subs.map((s, i) => ({ s, i })), earlier: 0, more: 0, fewer: subs.length > 6 }
  const run = Math.max(0, subs.findIndex(s => s.state === 'running'))
  const start = Math.min(Math.max(run - 2, 0), subs.length - 5)
  return { rows: subs.slice(start, start + 5).map((s, k) => ({ s, i: start + k })), earlier: start, more: subs.length - start - 5, fewer: false }
}

// Touch screens get taller rows; the branch geometry follows
const coarse = ref(false)
onMounted(() => (coarse.value = matchMedia('(pointer: coarse)').matches))
const ROW = computed(() => (coarse.value ? 40 : 32))
const SUB = computed(() => (coarse.value ? 28 : 24))

// The branch: off the marker, down the sub-step column, back into the next marker
function branch(step: TrailStep) {
  const v = visible(step)
  const n = v.rows.length + (v.earlier ? 1 : 0) + (v.more ? 1 : 0) + (v.fewer ? 1 : 0)
  const row = ROW.value
  const sub = SUB.value
  const h = n * sub + row - 12
  const last = steps.value.indexOf(step) === steps.value.length - 1
  const dot = (j: number) => row / 2 - 6 + sub / 2 + j * sub
  const end = last ? dot(n - 1) : h - BEND
  const out = `M${X0} 0 C${X0} 8 ${X1} 6 ${X1} ${BEND}`
  const d = `${out} L${X1} ${end}${last ? '' : ` C${X1} ${end + 8} ${X0} ${end + 6} ${X0} ${h}`}`
  const runK = v.rows.findIndex(r => r.s.state === 'running')
  const runY = runK < 0 ? null : dot(runK + (v.earlier ? 1 : 0))
  const light = runY === null ? null : { d: `${out} L${X1} ${runY}`, len: BEND_LEN + runY - BEND }
  return { h, d, light }
}

// Live clocks only on the client
const now = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  timer = setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))

function timeOf(step: TrailStep) {
  if (step.state === 'running') return step.startedAt !== undefined && now.value !== null ? formatTrailTime(now.value - step.startedAt) : ''
  if (step.state !== 'done' || step.duration === undefined) return ''
  return typeof step.duration === 'number' ? formatTrailTime(step.duration) : step.duration
}

function stateWord(step: TrailStep) {
  if (step.state === 'pending') return step.gate ? `${L.value.pending}, ${L.value.approval}` : L.value.pending
  return L.value[step.state]
}
function readOut(step: TrailStep) {
  const t = timeOf(step)
  return `${step.title || L.value.untitled} – ${stateWord(step)}${t ? `, ${t}` : ''}`
}

// Live region: a step that finishes, fails or waits for you
const announcement = ref('')
const seen = new Map(steps.value.map(s => [s.id, s.state]))
watch(steps, (list) => {
  for (const s of list) {
    const was = seen.get(s.id)
    seen.set(s.id, s.state)
    if (was === undefined || was === s.state) continue
    if (s.state === 'done' || s.state === 'failed' || s.state === 'waiting') announcement.value = readOut(s)
  }
})

// Approve / Decline panel under a waiting step
const answering = ref<string | null>(null)
const root = ref<HTMLElement>()
const canAnswer = computed(() => !!(props.onApprove || props.onDecline))
async function openAnswer(step: TrailStep) {
  answering.value = answering.value === step.id ? null : step.id
  if (answering.value) {
    await nextTick()
    root.value?.querySelector<HTMLElement>(`[data-answer="${step.id}"] button`)?.focus()
  }
}
function closeAnswer(step: TrailStep) {
  answering.value = null
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-needs="${step.id}"]`)?.focus())
}
function answer(step: TrailStep, yes: boolean) {
  answering.value = null
  if (yes) props.onApprove?.(step)
  else props.onDecline?.(step)
}
watch(steps, list => answering.value && list.find(s => s.id === answering.value)?.state !== 'waiting' && (answering.value = null))

function rail(i: number) {
  const s = steps.value[i]
  return { done: s?.state === 'done', hidden: !!s && isOpen(s) }
}
</script>

<template>
  <section ref="root" class="atr w-full max-w-90 rounded-xl pt-1 pb-2.5 text-[13px] leading-5 text-(--atr-t1)">
    <span class="sr-only" role="status" aria-live="polite">{{ announcement }}</span>

    <header v-if="title !== undefined" class="flex h-9 items-center gap-3 px-4">
      <h3 :id="`${uid}-title`" class="m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium text-highlighted" :title="title">{{ title }}</h3>
      <span v-if="agent" class="atr-badge flex h-5.5 max-w-[45%] shrink-0 items-center gap-1.5 rounded-[5px] pr-2 pl-[7px] text-[12px] leading-4 text-(--atr-t2)">
        <span v-if="agent.logo" class="grid size-3 shrink-0 place-items-center" aria-hidden="true">
          <UIcon v-if="typeof agent.logo === 'string'" :name="agent.logo" class="size-3" />
          <component :is="agent.logo" v-else />
        </span>
        <span class="truncate">{{ agent.name }}</span>
      </span>
      <span class="shrink-0 text-[12px] leading-4 text-(--atr-t3) tabular-nums" dir="ltr">
        <span aria-hidden="true">{{ doneCount }}/{{ steps.length }}</span>
        <span class="sr-only">{{ doneCount }} of {{ steps.length }} steps done</span>
      </span>
    </header>

    <p v-if="!steps.length" class="m-0 px-4 py-4 text-[12px] text-(--atr-t3)">{{ L.empty }}</p>

    <ol v-else class="m-0 mx-2 list-none p-0" :aria-labelledby="title !== undefined ? `${uid}-title` : undefined" :aria-label="title === undefined ? L.title : undefined">
      <li
        v-for="(step, i) in steps"
        :key="step.id"
        class="atr-step relative"
        :data-state="step.state"
        :data-open="isOpen(step) || undefined"
        :aria-current="step.state === 'running' ? 'step' : undefined"
      >
        <component
          :is="step.substeps?.length ? 'button' : 'div'"
          :type="step.substeps?.length ? 'button' : undefined"
          class="atr-row relative flex h-(--atr-row) w-full items-center rounded-md px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="step.substeps?.length && 'cursor-pointer'"
          :aria-expanded="step.substeps?.length ? isOpen(step) : undefined"
          :aria-controls="step.substeps?.length ? `${uid}-${step.id}` : undefined"
          :aria-label="readOut(step)"
          @click="step.substeps?.length && toggle(step)"
        >
          <!-- Rail halves: up to the previous marker, down to the next -->
          <span v-if="i > 0" class="atr-seg atr-seg--up" :class="[rail(i - 1).done && 'atr-seg--done', rail(i - 1).hidden && 'opacity-0']" aria-hidden="true" />
          <span v-if="i < steps.length - 1" class="atr-seg atr-seg--down" :class="[rail(i).done && 'atr-seg--done', rail(i).hidden && 'opacity-0']" aria-hidden="true" />

          <span class="atr-mark relative mr-3.5 h-4 w-4.5 shrink-0" :data-state="step.state" :data-gate="(step.gate && step.state === 'pending') || undefined" aria-hidden="true">
            <svg v-if="step.state === 'done'" :key="`done-${step.id}`" class="absolute top-0 left-px size-4" viewBox="0 0 16 16">
              <path d="M5 8.3L7 10.2L11 6" fill="none" stroke="var(--atr-accent)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" pathLength="1" class="atr-draw" />
            </svg>
            <svg v-else-if="step.state === 'running'" class="absolute top-0 left-px size-4" viewBox="0 0 16 16">
              <circle cx="8" cy="8" r="6.25" fill="none" stroke="var(--atr-wash)" stroke-width="1.5" />
              <circle class="atr-spin" cx="8" cy="8" r="6.25" fill="none" stroke="var(--atr-accent)" stroke-width="1.5" stroke-linecap="round" pathLength="40" stroke-dasharray="12 28" />
            </svg>
            <svg v-else-if="step.state === 'waiting'" class="absolute top-0 left-px size-4" viewBox="0 0 16 16">
              <path d="M6.4 5.6v4.8M9.6 5.6v4.8" stroke="var(--atr-warn-text)" stroke-width="1.7" stroke-linecap="round" />
            </svg>
            <svg v-else-if="step.state === 'failed'" class="absolute top-0 left-px size-4" viewBox="0 0 16 16">
              <path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" stroke="white" stroke-width="1.6" stroke-linecap="round" />
            </svg>
            <svg v-else-if="step.state === 'declined'" class="absolute top-0 left-px size-4" viewBox="0 0 16 16">
              <path d="M5.5 8h5" stroke="var(--atr-t3)" stroke-width="1.6" stroke-linecap="round" />
            </svg>
            <svg v-else-if="step.gate" class="absolute top-0 left-px size-4" viewBox="0 0 16 16">
              <circle cx="8" cy="8" r="6.25" fill="none" stroke="var(--atr-warn)" stroke-width="1.5" stroke-dasharray="2.4 2.5" />
            </svg>
          </span>

          <span
            v-if="step.tool"
            class="atr-logo mr-1.5 grid size-5 shrink-0 place-items-center rounded-full text-highlighted"
            :class="(step.state === 'pending' || step.state === 'declined') && 'opacity-55'"
            :style="step.tool.color ? { color: step.tool.color } : undefined"
            :title="step.tool.name"
            aria-hidden="true"
          >
            <UIcon v-if="typeof step.tool.logo === 'string'" :name="step.tool.logo" class="size-[11px]" />
            <component :is="step.tool.logo" v-else />
          </span>

          <span class="flex min-w-0 flex-1 items-center">
            <span
              class="atr-title min-w-0 truncate"
              :class="{
                'text-(--atr-t1)': step.state === 'running' || step.state === 'waiting',
                'text-(--atr-t2)': step.state === 'done' || step.state === 'failed',
                'text-(--atr-t3)': step.state === 'pending',
                'text-(--atr-t3) line-through': step.state === 'declined',
              }"
              :title="step.title || L.untitled"
            >{{ step.title || L.untitled }}</span>
            <UIcon
              v-if="step.substeps?.length"
              name="i-hugeicons-arrow-down-01"
              class="atr-chev ml-1 size-3 shrink-0"
              :class="!isOpen(step) && 'atr-chev--closed'"
              aria-hidden="true"
            />
          </span>

          <span :key="`meta-${step.state}`" class="atr-meta flex max-w-[45%] shrink-0 items-center gap-1.5 pl-3 text-[12px] leading-4 tabular-nums" dir="auto">
            <span v-if="step.state === 'running' && step.status" class="atr-shine truncate font-medium">{{ step.status }}</span>
            <span v-if="step.state === 'failed'" class="text-error">{{ L.failed }}</span>
            <span v-if="step.state === 'declined'" class="text-(--atr-t3)">{{ L.declined }}</span>
            <span v-if="step.state === 'pending' && step.gate" class="atr-pill">{{ L.approval }}</span>
            <span v-if="step.state === 'waiting'" class="invisible w-[89px]" />
            <span v-if="timeOf(step)" class="text-(--atr-t4)" dir="ltr">{{ timeOf(step) }}</span>
          </span>
        </component>

        <!-- "Needs you" lives outside the row button so it can be its own button -->
        <div v-if="step.state === 'waiting'" class="pointer-events-none absolute top-0 right-2 flex h-(--atr-row) items-center">
          <component
            :is="canAnswer ? 'button' : 'span'"
            :type="canAnswer ? 'button' : undefined"
            class="atr-pill pointer-events-auto flex items-center gap-1 outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="canAnswer && 'atr-pill--button cursor-pointer'"
            :data-needs="step.id"
            :aria-expanded="canAnswer ? answering === step.id : undefined"
            @click="canAnswer && openAnswer(step)"
          >
            {{ L.waiting }}
            <UIcon v-if="canAnswer" name="i-lucide-chevron-down" class="size-2.5 transition-transform duration-200" :class="answering === step.id && 'rotate-180'" />
          </component>
        </div>

        <div
          v-if="answering === step.id"
          class="atr-answer mb-2 ml-10 pt-0.5"
          role="group"
          :aria-label="L.waiting"
          :data-answer="step.id"
          @keydown.esc.stop="closeAnswer(step)"
        >
          <p v-if="step.ask" class="m-0 mb-2 text-[12px] leading-[17px] text-(--atr-t2)">{{ step.ask }}</p>
          <div class="flex justify-end gap-1.5 py-2">
            <UButton :label="L.decline" size="xs" color="neutral" variant="outline" @click="answer(step, false)" />
            <UButton :label="L.approve" size="xs" color="neutral" @click="answer(step, true)" />
          </div>
        </div>

        <span
          v-if="step.substeps?.length"
          class="atr-branch pointer-events-none absolute left-2"
          :class="[!isOpen(step) && 'opacity-0', step.state === 'done' && 'atr-branch--done']"
          :style="{ height: `${branch(step).h}px` }"
          aria-hidden="true"
        >
          <svg class="absolute inset-0 overflow-visible" width="28" :height="branch(step).h">
            <path :d="branch(step).d" fill="none" stroke="var(--atr-branch)" stroke-width="1.5" />
            <g v-if="branch(step).light && step.state === 'running' && isOpen(step)" class="atr-light" :style="{ '--len': `${branch(step).light!.len}px` }">
              <path v-for="k in LIGHT" :key="k" :d="branch(step).light!.d" :style="{ '--k': k }" :stroke-opacity="k / LIGHT.length" />
            </g>
          </svg>
        </span>

        <div
          v-if="step.substeps?.length"
          :id="`${uid}-${step.id}`"
          class="grid transition-[grid-template-rows] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="isOpen(step) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
          :inert="!isOpen(step) || undefined"
        >
          <ol class="atr-subs m-0 min-h-0 list-none overflow-hidden p-0" :class="step.state === 'done' && 'atr-subs--done'">
            <li v-if="visible(step).earlier">
              <button type="button" class="atr-sub atr-fold" @click="showAll.add(step.id)">
                +{{ visible(step).earlier }} {{ L.earlier }}
              </button>
            </li>
            <li
              v-for="{ s, i: k } in visible(step).rows"
              :key="s.id ?? k"
              class="atr-sub"
              :data-state="s.state ?? 'done'"
              :aria-current="s.state === 'running' ? 'step' : undefined"
            >
              <span class="atr-subdot" aria-hidden="true" />
              <span class="min-w-0 flex-1 truncate" :title="s.title">{{ s.title || L.untitled }}</span>
              <span v-if="s.detail" class="atr-detail" :title="s.detail"><bdi>{{ s.detail }}</bdi></span>
            </li>
            <li v-if="visible(step).more">
              <button type="button" class="atr-sub atr-fold" @click="showAll.add(step.id)">
                +{{ visible(step).more }} {{ L.more }}
              </button>
            </li>
            <li v-if="visible(step).fewer">
              <button type="button" class="atr-sub atr-fold" @click="showAll.delete(step.id)">
                {{ L.fewer }}
              </button>
            </li>
          </ol>
        </div>
      </li>
    </ol>
  </section>
</template>

<style>
.atr {
  --atr-card: var(--ui-bg);
  --atr-accent: #0190fe;
  --atr-wash: rgb(1 144 254 / .12);
  --atr-warn: #f28a2e;
  --atr-warn-bg: rgb(242 138 46 / .12);
  --atr-warn-text: #b25e00;
  --atr-t1: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent);
  --atr-t2: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
  --atr-t3: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent);
  --atr-t4: color-mix(in srgb, var(--ui-text-highlighted) 27%, transparent);
  --atr-line: color-mix(in srgb, var(--ui-text-highlighted) 10%, transparent);
  --atr-dot: color-mix(in srgb, var(--ui-text-highlighted) 27%, var(--atr-card));
  --atr-badge: color-mix(in srgb, var(--ui-text-highlighted) 3.5%, transparent);
  --atr-shadow: 0 0 0 .5px rgb(0 0 0 / .06), 0 1px 1px -1px rgb(0 0 0 / .1), 0 1px 2px rgb(0 0 0 / .05);
  --atr-logo-shadow: 0 0 0 .5px rgb(0 0 0 / .08), 0 1px 2px rgb(0 0 0 / .08);
  --atr-row: 32px;
  --atr-ease: cubic-bezier(0.22, 1, 0.36, 1);
  background: var(--atr-card);
  box-shadow: var(--atr-shadow);
}
.dark .atr {
  --atr-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --atr-accent: #4fb0fe;
  --atr-wash: rgb(79 176 254 / .18);
  --atr-warn: #f2a15c;
  --atr-warn-bg: rgb(242 161 92 / .14);
  --atr-warn-text: #ffb35c;
  --atr-t1: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent);
  --atr-t2: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
  --atr-t3: color-mix(in srgb, var(--ui-text-highlighted) 46%, transparent);
  --atr-t4: color-mix(in srgb, var(--ui-text-highlighted) 30%, transparent);
  --atr-line: color-mix(in srgb, var(--ui-text-highlighted) 12%, transparent);
  --atr-dot: color-mix(in srgb, var(--ui-text-highlighted) 30%, var(--atr-card));
  --atr-badge: color-mix(in srgb, var(--ui-text-highlighted) 5%, transparent);
  --atr-shadow: 0 0 0 .5px rgb(255 255 255 / .1), 0 1px 2px rgb(0 0 0 / .4);
  --atr-logo-shadow: 0 0 0 .5px rgb(255 255 255 / .12), 0 1px 2px rgb(0 0 0 / .4);
}
.atr-badge { background: var(--atr-badge); }
/* Shows on hover or keyboard focus; points right while collapsed */
.atr-chev {
  color: var(--atr-t4);
  opacity: 0;
  transition: rotate 200ms var(--atr-ease), opacity 140ms;
}
.atr-chev--closed { rotate: -90deg; }
.atr-row:hover .atr-chev,
.atr-row:focus-visible .atr-chev { opacity: 1; }
button.atr-row { transition: background-color 140ms; }
button.atr-row:hover { background: color-mix(in srgb, var(--ui-text-highlighted) 3.5%, transparent); }
.dark button.atr-row:hover { background: color-mix(in srgb, var(--ui-text-highlighted) 5%, transparent); }
.atr-seg {
  position: absolute;
  left: 16.25px;
  width: 1.5px;
  height: calc(var(--atr-row) / 2 - 8px);
  background: var(--atr-line);
  transition: background-color 400ms, opacity 420ms var(--atr-ease);
}
.atr-seg--up { top: 0; }
.atr-seg--down { bottom: 0; }
.atr-seg--done { background: var(--atr-accent); }
.atr-mark::before {
  content: "";
  position: absolute;
  inset: 0 1px;
  border-radius: 50%;
  background: var(--atr-card);
  transition: background-color 300ms, box-shadow 300ms;
}
.atr-mark[data-state="pending"]:not([data-gate])::before { box-shadow: inset 0 0 0 1.5px var(--atr-line); }
.atr-mark[data-state="done"]::before { background: var(--atr-wash); animation: atr-pop 380ms var(--atr-ease); }
.atr-mark[data-state="waiting"]::before { background: var(--atr-warn-bg); animation: atr-pop 380ms var(--atr-ease); }
.atr-mark[data-state="failed"]::before { background: var(--ui-error); }
.atr-mark[data-state="declined"]::before { box-shadow: inset 0 0 0 1.5px var(--atr-line); }
.atr-mark svg { z-index: 1; }
.atr-logo { background: var(--atr-card); box-shadow: var(--atr-logo-shadow); transition: opacity 300ms; }
.atr-title { transition: color 300ms; }
.atr-meta { animation: atr-in 260ms var(--atr-ease); }
.atr-pill {
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--atr-warn-bg);
  color: var(--atr-warn-text);
  font-size: 12px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 140ms, box-shadow 140ms;
}
.atr-pill--button:hover { background: color-mix(in srgb, var(--atr-warn) 22%, transparent); }
.atr-branch { --atr-branch: var(--atr-line); top: calc(var(--atr-row) / 2 + 8px); width: 28px; transition: opacity 420ms var(--atr-ease); }
.atr-branch--done { --atr-branch: var(--atr-accent); }
.atr-branch path { transition: stroke 400ms; }
.atr-sub {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  height: 24px;
  padding: 0 8px 0 46px;
  font-size: 12px;
  line-height: 16px;
  color: var(--atr-t3);
  text-align: left;
  animation: atr-sub-in 360ms var(--atr-ease);
}
.atr-sub[data-state="running"] { color: var(--atr-t2); }
.atr-sub[data-state="pending"] { opacity: .7; }
.atr-subdot {
  position: absolute;
  left: 26.5px;
  top: calc(50% - 2.5px);
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: var(--atr-dot);
  transition: background-color 300ms;
}
.atr-sub[data-state="running"] .atr-subdot, .atr-subs--done .atr-subdot { background-color: var(--atr-accent); }
.atr-sub[data-state="pending"] .atr-subdot { background-color: var(--atr-card); box-shadow: inset 0 0 0 1px var(--atr-t4); }
.atr-subs::before, .atr-subs::after { content: ""; display: block; height: 2px; }
.atr-sub[data-state="running"] .atr-subdot::after {
  content: "";
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  box-shadow: 0 0 0 1.5px var(--atr-accent);
  opacity: 0;
  animation: atr-ring 2.4s ease-out infinite;
}
.atr-detail {
  flex-shrink: 0;
  max-width: 45%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  direction: rtl;
  text-align: left;
  font-size: 11px;
  color: var(--atr-t4);
  font-variant-numeric: tabular-nums;
}
.atr-fold { cursor: pointer; outline: none; border-radius: 6px; }
.atr-fold:hover { color: var(--atr-t1); }
.atr-fold:focus-visible { box-shadow: inset 0 0 0 2px var(--ui-primary); }
.atr-light path {
  --s: calc(30px - var(--k) * 2px);
  fill: none;
  stroke: var(--atr-accent);
  stroke-width: 1.5;
  stroke-dasharray: 2px 9999px;
  animation: atr-run 2.4s linear infinite;
}
.atr-spin { transform-origin: 8px 8px; animation: atr-spin 900ms linear infinite; }
.atr-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: atr-draw 360ms var(--atr-ease) forwards; }
.atr-answer { animation: atr-in 220ms var(--atr-ease) backwards; }
.atr-shine {
  color: transparent;
  background: linear-gradient(90deg, var(--atr-accent) 0, var(--atr-accent) 40%, color-mix(in srgb, var(--atr-accent) 35%, var(--atr-card)) 50%, var(--atr-accent) 60%, var(--atr-accent) 100%) 100% 0 / 250% 100%;
  background-clip: text;
  animation: atr-shine 1.3s linear infinite;
}
[dir="rtl"] .atr-seg { left: auto; right: 16.25px; }
[dir="rtl"] .atr-branch { left: auto; right: 8px; transform: scaleX(-1); }
[dir="rtl"] .atr-sub { padding: 0 46px 0 8px; text-align: right; }
[dir="rtl"] .atr-subdot { left: auto; right: 26.5px; }
@media (pointer: coarse) {
  .atr { --atr-row: 40px; }
  .atr-sub { height: 28px; }
}
@keyframes atr-run {
  0% { stroke-dashoffset: var(--s); animation-timing-function: cubic-bezier(0.45, 0, 0.25, 1); }
  62%, 100% { stroke-dashoffset: calc(var(--s) - var(--len) - 28px); }
}
@keyframes atr-ring {
  0%, 50% { transform: scale(.5); opacity: 0; }
  56% { opacity: .6; }
  88%, 100% { transform: scale(1.4); opacity: 0; }
}
@keyframes atr-spin { to { transform: rotate(360deg); } }
@keyframes atr-pop { from { transform: scale(.5); opacity: 0; } }
@keyframes atr-draw { to { stroke-dashoffset: 0; } }
@keyframes atr-shine { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes atr-in { from { opacity: 0; transform: translateY(2px); } }
@keyframes atr-sub-in { from { opacity: 0; translate: 0 -4px; } }
@media (prefers-reduced-motion: reduce) {
  .atr *, .atr *::before, .atr *::after { animation: none !important; transition: none !important; }
  .atr-light { display: none; }
  .atr-draw { stroke-dashoffset: 0; }
}
</style>
