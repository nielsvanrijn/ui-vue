<script lang="ts">
import type { Component } from 'vue'

/** An Iconify name or a component that renders a logo */
export type MailroomGlyph = string | Component

export interface MailroomMail {
  id: string
  from: string
  subject: string
  /** Where it came from; `color` tints a one-colour icon */
  source?: { label: string, icon?: MailroomGlyph, color?: string }
  /** Short time label – "now", "5m" */
  at?: string
  /** new: in the inbox · reading: with the dispatcher · routing: on its way to `to` · routed: landed */
  state?: 'new' | 'reading' | 'routing' | 'routed'
  /** An agent id or "you" */
  to?: string
  /** Why it went there */
  why?: string
  /** The message, shown when the request is opened */
  body?: string
}

export interface MailroomAgent {
  id: string
  name: string
  /** A fixed pixel mark: nine cells row by row, "#" on and "." off – otherwise it comes from the id */
  mark?: string
}

export interface MailroomTeam {
  id: string
  name: string
  color?: string
  agents: MailroomAgent[]
  /** Requests the team had before the ones passed in */
  count?: number
}

const PALETTE = ['#e5488e', '#2f7ff0', '#14a39a', '#f59e0b', '#8b5cf6', '#ef4444']
// Opacity of each of the sixteen dashes that make up the light running down a line
const STREAK = [0.06, 0.13, 0.27, 0.4, 0.53, 0.67, 0.8, 0.93, 0.93, 0.8, 0.67, 0.53, 0.4, 0.27, 0.13, 0.06]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'

export interface AgentMailroomProps {
  /** Every request, oldest first, with its current state */
  mail: MailroomMail[]
  /** The columns of the board */
  teams: MailroomTeam[]
  /** The agent that reads and sorts */
  dispatcher?: { id: string, name: string, role?: string, mark?: string }
  /** How many requests the inbox shows – newest first */
  limit?: number
  /** Read to screen readers */
  title?: string
}

const props = withDefaults(defineProps<AgentMailroomProps>(), {
  dispatcher: () => ({ id: 'dispatcher', name: 'Dispatcher', role: 'Sorts every request' }),
  limit: 3,
  title: 'Agent mailroom',
})

const MARK = { size: 12, cell: 2.5, gap: 1, radius: 0.5, transition: 'opacity 240ms ease' } as const
// All nine cells for people, else a fixed "#"/"." pattern or one from the seed
function markOf(seed: string, pattern?: string, full?: boolean) {
  if (full) return undefined
  return pattern?.length === 9 ? [...pattern].map(c => c === '#') : rolledPattern(seed)
}

const uid = useId()

/* ---------- Data ---------- */
const teamList = computed(() => {
  const seen = new Set<string>()
  const agentSeen = new Set<string>()
  return props.teams
    .filter(t => t && !seen.has(t.id) && seen.add(t.id))
    .map((t, i) => ({
      ...t,
      color: t.color ?? PALETTE[i % PALETTE.length]!,
      agents: t.agents.filter(a => !agentSeen.has(a.id) && agentSeen.add(a.id)),
    }))
})
const agentIndex = computed(() => {
  const map = new Map<string, { agent: MailroomAgent, team: (typeof teamList.value)[number] }>()
  for (const team of teamList.value) for (const agent of team.agents) map.set(agent.id, { agent, team })
  return map
})
const mailList = computed(() => {
  const seen = new Set<string>()
  return props.mail.filter(m => m && !seen.has(m.id) && seen.add(m.id))
})

const inbox = computed(() => mailList.value.filter(m => (m.state ?? 'new') === 'new'))
const inboxShown = computed(() => inbox.value.slice().reverse().slice(0, props.limit))
const current = computed(() => {
  const busy = mailList.value.filter(m => m.state === 'reading' || m.state === 'routing')
  return busy[busy.length - 1]
})
const routed = computed(() => mailList.value.filter(m => m.state === 'routed').reverse())
const history = computed(() => routed.value.slice(0, 2))
const forYou = computed(() => routed.value.filter(m => m.to === 'you'))
function columnMail(teamId: string) {
  return routed.value.filter(m => m.to && agentIndex.value.get(m.to)?.team.id === teamId)
}
function teamCount(teamId: string) {
  const team = teamList.value.find(t => t.id === teamId)
  return (team?.count ?? 0) + columnMail(teamId).length
}

function target(to?: string) {
  if (to === 'you') return { name: 'You', color: 'var(--amr-you)', seed: 'you', mark: undefined as string | undefined, full: true, team: undefined as string | undefined }
  const hit = to ? agentIndex.value.get(to) : undefined
  return hit ? { name: hit.agent.name, color: hit.team.color, seed: hit.agent.id, mark: hit.agent.mark, full: false, team: hit.team.name } : undefined
}

const routingTeam = computed(() => {
  const m = current.value
  if (m?.state !== 'routing' || !m.to) return null
  return m.to === 'you' ? 'you' : agentIndex.value.get(m.to)?.team.id ?? null
})

// What the dispatcher is doing, announced politely
const doing = computed(() => {
  const m = current.value
  if (!m) return 'Waiting for requests'
  if (m.state === 'reading') return `${props.dispatcher.name} is reading “${m.subject}”`
  const t = target(m.to)
  if (m.to === 'you') return `${props.dispatcher.name} is asking you about “${m.subject}”`
  return t ? `${props.dispatcher.name} is sending “${m.subject}” to ${t.name}${t.team ? ` in ${t.team}` : ''}` : ''
})

/* ---------- Lines ---------- */
type Line = { id: string, d: string, len: number, a: number[], b: number[] }
const root = ref<HTMLElement>()
const inboxEl = ref<HTMLElement>()
const dispEl = ref<HTMLElement>()
const youEl = ref<HTMLElement>()
const colEls = ref<HTMLElement[]>([])
const geo = ref<{ w: number, h: number, inbox: Line, you: Line, teams: Line[] } | null>(null)

function measure() {
  const r = root.value
  if (!r || !inboxEl.value || !dispEl.value || !youEl.value || r.offsetWidth < 640) {
    geo.value = null
    return
  }
  const o = r.getBoundingClientRect()
  const rel = (el: HTMLElement) => {
    const b = el.getBoundingClientRect()
    return { l: b.left - o.left, t: b.top - o.top, r: b.right - o.left, b: b.bottom - o.top, w: b.width }
  }
  const ib = rel(inboxEl.value)
  const dp = rel(dispEl.value)
  const yu = rel(youEl.value)
  const y = Math.round(ib.t + 26)
  const flat = (id: string, x1: number, x2: number): Line => ({ id, d: `M${x1} ${y}H${x2}`, len: x2 - x1, a: [x1, y], b: [x2, y] })
  const dc = dp.l + dp.w / 2
  const teams = teamList.value.map((t, i) => {
    const col = colEls.value[i]
    if (!col) return null
    const c = rel(col)
    const x2 = Math.round((c.l + c.r) / 2)
    // Lines leave the dispatcher a quarter of the way towards their column
    const x1 = Math.round(dc + (x2 - dc) * 0.255)
    const y1 = Math.round(dp.b)
    const y2 = Math.round(c.t)
    const mid = (y1 + y2) / 2
    const dx = x2 - x1
    const rad = Math.min(8, Math.abs(dx) / 2, (y2 - y1) / 2)
    const s = Math.sign(dx)
    const d = Math.abs(dx) < 1
      ? `M${x1} ${y1}V${y2}`
      : `M${x1} ${y1}V${mid - rad}Q${x1} ${mid} ${x1 + s * rad} ${mid}H${x2 - s * rad}Q${x2} ${mid} ${x2} ${mid + rad}V${y2}`
    return { id: t.id, d, len: Math.abs(dx) + y2 - y1, a: [x1, y1], b: [x2, y2] }
  }).filter(Boolean) as Line[]
  geo.value = {
    w: o.width,
    h: o.height,
    inbox: flat('inbox', Math.round(ib.r), Math.round(dp.l)),
    you: flat('you', Math.round(dp.r), Math.round(yu.l)),
    teams,
  }
}

let ro: ResizeObserver | undefined
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    ro = new ResizeObserver(measure)
    ro.observe(root.value)
  }
  watch(() => teamList.value.length, () => nextTick(measure))
})
onBeforeUnmount(() => ro?.disconnect())

const lines = computed(() => {
  const g = geo.value
  if (!g) return []
  const m = current.value
  return [
    { ...g.inbox, lit: m?.state === 'reading', run: m?.state === 'reading' ? `r-${m.id}` : '' },
    { ...g.you, lit: routingTeam.value === 'you', run: routingTeam.value === 'you' ? `y-${m!.id}` : '' },
    ...g.teams.map(t => ({ ...t, lit: routingTeam.value === t.id, run: routingTeam.value === t.id ? `t-${m!.id}` : '' })),
  ]
})

/* ---------- Dialog ---------- */
const open = ref<MailroomMail | null>(null)
const dialog = ref<HTMLElement>()
let opener: HTMLElement | null = null
function show(m: MailroomMail, e: MouseEvent) {
  opener = e.currentTarget as HTMLElement
  open.value = m
  // A pointer click (detail > 0) shouldn't light the focus ring on Close
  const focusVisible = e.detail === 0
  void nextTick(() => dialog.value?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ focusVisible } as FocusOptions))
}
function close() {
  open.value = null
  void nextTick(() => opener?.focus())
}
function trap(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
    return
  }
  if (e.key !== 'Tab' || !dialog.value) return
  const items = [...dialog.value.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])')]
  if (!items.length) return
  const first = items[0]!
  const last = items[items.length - 1]!
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  }
  else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
const openLive = computed(() => (open.value ? mailList.value.find(m => m.id === open.value!.id) ?? open.value : null))
const openStatus = computed(() => {
  const m = openLive.value
  if (!m) return ''
  const t = target(m.to)
  if (m.state === 'reading') return 'Being read by the dispatcher'
  if (m.state === 'routing') return t ? `On its way to ${t.name}` : 'On its way'
  if (m.state === 'routed') return m.to === 'you' ? 'Waiting for you' : t ? `Sorted to ${t.team ?? ''}${t.team ? ' · ' : ''}${t.name}` : 'Sorted'
  return 'New – waiting in the inbox'
})
</script>

<template>
  <div ref="root" class="amr relative text-xs text-(--amr-text)" role="group" :aria-label="title">
    <span class="sr-only" role="status" aria-live="polite">{{ doing }}</span>

    <!-- Lines: decoration -->
    <svg v-if="geo" class="pointer-events-none absolute inset-0 overflow-visible" :width="geo.w" :height="geo.h" aria-hidden="true">
      <g v-for="l in lines" :key="l.id" fill="none">
        <path :d="l.d" class="amr-line" :data-lit="l.lit || undefined" />
        <g v-if="l.run" :key="l.run" class="amr-streak">
          <path
            v-for="(op, k) in STREAK"
            :key="k"
            :d="l.d"
            :style="{ '--o': op, '--s': `${48 - 3 * k}px`, '--e': `${-l.len - 3 * k}px`, 'strokeDasharray': `3.4 ${l.len + 96}` }"
          />
        </g>
      </g>
    </svg>

    <div class="relative grid gap-3 sm:grid-rows-[144px_252px] sm:gap-y-11">
      <!-- Top row: inbox, dispatcher, you -->
      <div class="grid gap-3 sm:grid-cols-[1fr_1.15fr_1fr] sm:gap-x-8">
        <!-- Inbox -->
        <div ref="inboxEl" class="amr-card h-36 overflow-hidden p-2.5 max-sm:order-2">
          <div class="mb-2.5 flex h-7 items-center gap-[9px]">
            <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-(--amr-brand)/10 text-(--amr-brand)" aria-hidden="true">
              <UIcon name="i-lucide-inbox" class="size-4" />
            </span>
            <span class="grid min-w-0 flex-1">
              <span class="truncate text-[13px] leading-4 font-medium text-(--amr-hi)">Inbox</span>
              <span class="truncate text-[11.5px] leading-[14px] text-(--amr-muted)">Mail, chat and tickets</span>
            </span>
            <span class="amr-badge">
              <span class="sr-only">Waiting: </span>{{ inbox.length }}
            </span>
          </div>
          <TransitionGroup tag="ul" name="amr-row" class="relative m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0">
            <li v-for="m in inboxShown" :key="m.id" class="-mx-1">
              <button
                type="button"
                class="amr-item flex h-6 w-full cursor-pointer items-center gap-2 px-1.5 text-left"
                :aria-label="`${m.subject}, from ${m.from}${m.source ? ` via ${m.source.label}` : ''}, new`"
                @click="show(m, $event)"
              >
                <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                  <UIcon v-if="!m.source?.icon || typeof m.source.icon === 'string'" :name="(m.source?.icon as string) ?? 'i-lucide-mail'" class="size-3.5" :style="{ color: m.source?.color }" />
                  <component :is="m.source.icon" v-else />
                </span>
                <span class="min-w-0 flex-1 truncate leading-5">{{ m.subject }}</span>
                <span v-if="m.at" class="shrink-0 text-[11.5px] leading-5 text-(--amr-dim) tabular-nums">{{ m.at }}</span>
              </button>
            </li>
            <li v-if="!inbox.length" key="empty" class="flex h-[26px] items-center gap-[7px] px-0.5 leading-5 text-(--amr-dim)">
              <UIcon name="i-lucide-circle-check" class="size-[13px]" />Inbox zero
            </li>
          </TransitionGroup>
        </div>

        <!-- Dispatcher -->
        <div ref="dispEl" class="amr-card h-36 overflow-hidden p-2.5 max-sm:order-1">
          <div class="mb-2.5 flex h-7 items-center gap-[9px]">
            <span class="amr-chip grid size-7 shrink-0 place-items-center rounded-lg">
              <PixelMark v-bind="MARK" :cells="markOf(dispatcher.id, dispatcher.mark)" :twinkle="!!current" color="var(--amr-mark)" :size="16" :cell="3" :gap="1.5" />
            </span>
            <span class="grid min-w-0 flex-1">
              <span class="truncate text-[13px] leading-4 font-medium text-(--amr-hi)">{{ dispatcher.name }}</span>
              <span v-if="dispatcher.role" class="truncate text-[11.5px] leading-[14px] text-(--amr-muted)">{{ dispatcher.role }}</span>
            </span>
            <span class="amr-badge gap-1" :class="current && 'amr-badge-on'">
              <span v-if="current" class="amr-spin" aria-hidden="true" />
              {{ current ? 'Sorting' : 'Idle' }}
            </span>
          </div>
          <div class="amr-well relative h-[30px] overflow-hidden">
            <button
              v-if="current"
              :key="current.id"
              type="button"
              class="amr-swap amr-item absolute inset-x-1 inset-y-0.5 flex cursor-pointer items-center gap-2 px-[5px] text-left"
              :aria-label="`${current.subject}, from ${current.from}, ${current.state === 'reading' ? 'being read' : `on its way to ${target(current.to)?.name ?? ''}`}`"
              @click="show(current, $event)"
            >
              <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                <UIcon v-if="!current.source?.icon || typeof current.source.icon === 'string'" :name="(current.source?.icon as string) ?? 'i-lucide-mail'" class="size-3.5" :style="{ color: current.source?.color }" />
                <component :is="current.source.icon" v-else />
              </span>
              <span class="min-w-0 flex-[1_1_0%] truncate leading-5" :class="current.state === 'reading' && 'amr-shine'">{{ current.subject }}</span>
              <span v-if="current.state === 'reading'" class="shrink-0 text-[11.5px] leading-5 text-(--amr-muted)">Reading…</span>
              <span v-else-if="target(current.to)" :key="current.to" class="amr-swap inline-flex max-w-[45%] shrink-0 items-center gap-[5px] text-[11.5px] leading-5 font-medium text-(--amr-hi)">
                <PixelMark v-bind="MARK" :cells="markOf(target(current.to)!.seed, target(current.to)!.mark, target(current.to)!.full)" :color="target(current.to)!.color" />
                <span class="truncate">{{ target(current.to)!.name }}</span>
              </span>
            </button>
            <span v-else class="absolute inset-0 flex items-center gap-[7px] px-[9px] leading-5 text-(--amr-dim)">
              <UIcon name="i-lucide-mail" class="size-[13px]" />Waiting for mail
            </span>
          </div>
          <TransitionGroup tag="ul" name="amr-row" class="m-0 mt-2 grid h-12 list-none grid-cols-[minmax(0,1fr)] overflow-hidden p-0">
            <li v-for="m in history" :key="m.id" class="-mx-1 flex h-6 items-center gap-2 px-[13px] leading-5">
              <span v-if="target(m.to)" class="flex max-w-1/2 shrink-0 items-center gap-1.5 overflow-hidden">
                <PixelMark v-bind="MARK" :cells="markOf(target(m.to)!.seed, target(m.to)!.mark, target(m.to)!.full)" :color="target(m.to)!.color" />
                <span class="truncate font-medium">{{ target(m.to)!.name }}</span>
              </span>
              <span class="min-w-0 flex-[1_1_0%] truncate text-(--amr-muted)">{{ m.subject }}</span>
            </li>
          </TransitionGroup>
        </div>

        <!-- You -->
        <div ref="youEl" class="amr-card h-36 overflow-hidden p-2.5 max-sm:order-3">
          <div class="mb-2.5 flex h-7 items-center gap-[9px]">
            <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-(--amr-you)/10">
              <PixelMark v-bind="MARK" color="var(--amr-you)" :size="16" :cell="3" :gap="1.5" />
            </span>
            <span class="grid min-w-0 flex-1">
              <span class="truncate text-[13px] leading-4 font-medium text-(--amr-hi)">You</span>
              <span class="truncate text-[11.5px] leading-[14px] text-(--amr-muted)">When it isn’t sure</span>
            </span>
            <span v-if="forYou.length" class="amr-badge amr-badge-you">{{ forYou.length }}</span>
          </div>
          <TransitionGroup tag="ul" name="amr-row" class="m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0">
            <li v-for="m in forYou.slice(0, 3)" :key="m.id" class="-mx-1">
              <button
                type="button"
                class="amr-item flex h-6 w-full cursor-pointer items-center gap-2 px-1.5 text-left"
                :aria-label="`${m.subject}, from ${m.from}, waiting for you`"
                @click="show(m, $event)"
              >
                <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                  <UIcon v-if="!m.source?.icon || typeof m.source.icon === 'string'" :name="(m.source?.icon as string) ?? 'i-lucide-mail'" class="size-3.5" :style="{ color: m.source?.color }" />
                  <component :is="m.source.icon" v-else />
                </span>
                <span class="min-w-0 flex-1 truncate leading-5">{{ m.subject }}</span>
                <span v-if="m.at" class="shrink-0 text-[11.5px] leading-5 text-(--amr-dim) tabular-nums">{{ m.at }}</span>
              </button>
            </li>
            <li v-if="!forYou.length" key="none" class="amr-well flex h-[30px] items-center gap-[7px] px-2.5 leading-5 text-(--amr-dim)">
              <UIcon name="i-lucide-circle-check" class="size-[13px]" />Nothing for you
            </li>
          </TransitionGroup>
        </div>
      </div>

      <!-- The board -->
      <div class="grid grid-cols-(--amr-cols) gap-4 max-sm:grid-cols-1" :style="{ '--amr-cols': `repeat(${teamList.length}, minmax(0, 1fr))` }">
        <section
          v-for="(team, i) in teamList"
          :key="team.id"
          :ref="el => { if (el) colEls[i] = el as HTMLElement }"
          class="amr-col relative h-[252px] overflow-hidden p-1 max-sm:h-auto max-sm:max-h-[252px]"
          :aria-label="`${team.name}, ${teamCount(team.id)} requests`"
          tabindex="0"
        >
          <header class="grid h-[30px] grid-cols-[1fr_auto_1fr] items-center gap-2 pr-1.5 pl-2">
            <span class="flex gap-[3px]">
              <PixelMark v-for="a in team.agents.slice(0, 2)" :key="a.id" v-bind="MARK" :cells="markOf(a.id, a.mark)" :color="team.color" />
            </span>
            <span class="truncate text-[10.5px] leading-5 font-medium tracking-[0.06em] text-(--amr-muted) uppercase">{{ team.name }}</span>
            <span :key="teamCount(team.id)" class="amr-pop justify-self-end rounded px-[3px] text-[10.5px] leading-5 text-(--amr-dim) tabular-nums">{{ teamCount(team.id) }}</span>
          </header>
          <TransitionGroup tag="ul" name="amr-card" class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-1 p-0">
            <li v-for="m in columnMail(team.id)" :key="m.id" class="min-w-0">
              <button
                type="button"
                class="amr-ticket grid h-[76px] w-full cursor-pointer grid-rows-[18px_16px_23px] gap-px pt-[9px] pr-[11px] pb-2 pl-2.5 text-left"
                :aria-label="`${m.subject}, from ${m.from}, sorted to ${target(m.to)?.name}`"
                @click="show(m, $event)"
              >
                <span class="flex min-w-0 items-center gap-[7px]">
                  <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                    <UIcon v-if="!m.source?.icon || typeof m.source.icon === 'string'" :name="(m.source?.icon as string) ?? 'i-lucide-mail'" class="size-3.5" :style="{ color: m.source?.color }" />
                    <component :is="m.source.icon" v-else />
                  </span>
                  <span class="min-w-0 flex-1 truncate text-[12.5px] leading-[18px] font-medium text-(--amr-hi)">{{ m.subject }}</span>
                </span>
                <span class="block truncate pl-[23px] leading-4 text-(--amr-muted)">{{ m.from }}</span>
                <span class="flex items-center justify-between gap-2.5 self-end pl-[23px] text-[11.5px] leading-4">
                  <span class="flex min-w-0 items-center gap-1.5">
                    <PixelMark v-if="target(m.to)" v-bind="MARK" :cells="markOf(target(m.to)!.seed, target(m.to)!.mark)" :color="team.color" />
                    <span class="truncate">{{ target(m.to)?.name }}</span>
                  </span>
                  <span v-if="m.at" class="inline-flex shrink-0 items-center gap-1 text-(--amr-dim) tabular-nums">
                    <UIcon name="i-lucide-clock" class="mx-[0.5px] size-[10px]" />{{ m.at }}
                  </span>
                </span>
              </button>
            </li>
          </TransitionGroup>
        </section>
      </div>
    </div>

    <!-- Ports sit on top of the card edges -->
    <svg v-if="geo" class="pointer-events-none absolute inset-0 overflow-visible" :width="geo.w" :height="geo.h" aria-hidden="true">
      <template v-for="l in lines" :key="l.id">
        <circle :cx="l.a[0]" :cy="l.a[1]" r="2.5" class="amr-port" :data-lit="l.lit || undefined" />
        <circle :cx="l.b[0]" :cy="l.b[1]" r="2.5" class="amr-port" :data-lit="l.lit || undefined" />
      </template>
    </svg>

    <!-- The window -->
    <Transition name="amr-dlg">
      <div v-if="openLive" class="amr-overlay absolute -inset-2 z-30 grid place-items-start justify-center rounded-xl bg-default/60 px-4 pt-10 backdrop-blur-[2px]" @click.self="close">
        <div
          ref="dialog"
          class="amr-window amr-card w-full max-w-[400px] p-4 shadow-xl"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="`${uid}-subject`"
          @keydown="trap"
        >
          <div class="flex items-start gap-2.5">
            <span class="amr-well grid size-8 shrink-0 place-items-center" aria-hidden="true">
              <UIcon v-if="!openLive.source?.icon || typeof openLive.source.icon === 'string'" :name="(openLive.source?.icon as string) ?? 'i-lucide-mail'" class="size-4" :style="{ color: openLive.source?.color }" />
              <component :is="openLive.source.icon" v-else />
            </span>
            <div class="min-w-0 flex-1">
              <h3 :id="`${uid}-subject`" class="m-0 text-[15px] leading-snug font-medium text-(--amr-hi)" dir="auto">
                {{ openLive.subject }}
              </h3>
              <p class="m-0 mt-0.5 text-(--amr-muted)">
                {{ openLive.from }}<template v-if="openLive.source">
                  · via {{ openLive.source.label }}
                </template><template v-if="openLive.at">
                  · {{ openLive.at }}
                </template>
              </p>
            </div>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" aria-label="Close" data-autofocus class="-mt-1 -mr-1" @click="close" />
          </div>
          <p v-if="openLive.body" class="amr-well m-0 mt-3 px-3 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-line" dir="auto">
            {{ openLive.body }}
          </p>
          <dl class="m-0 mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt class="text-(--amr-dim)">
              Status
            </dt>
            <dd class="m-0 text-(--amr-hi)">
              {{ openStatus }}
            </dd>
            <template v-if="target(openLive.to)">
              <dt class="text-(--amr-dim)">
                {{ openLive.to === 'you' ? 'Sent to' : 'Agent' }}
              </dt>
              <dd class="m-0 inline-flex items-center gap-1.5 text-(--amr-hi)">
                <PixelMark v-bind="MARK" :cells="markOf(target(openLive.to)!.seed, target(openLive.to)!.mark, target(openLive.to)!.full)" :color="target(openLive.to)!.color" />
                {{ target(openLive.to)!.name }}<span v-if="target(openLive.to)!.team" class="text-(--amr-muted)">· {{ target(openLive.to)!.team }}</span>
              </dd>
            </template>
            <template v-if="openLive.why">
              <dt class="text-(--amr-dim)">
                Why
              </dt>
              <dd class="m-0">
                {{ openLive.why }}
              </dd>
            </template>
          </dl>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style>
.amr {
  --amr-hi: rgb(0 0 0 / 0.88);
  --amr-text: rgb(0 0 0 / 0.61);
  --amr-muted: rgb(0 0 0 / 0.45);
  --amr-dim: rgb(0 0 0 / 0.27);
  --amr-card: #fff;
  --amr-well: #f4f4f5;
  --amr-ring: #efeeee;
  --amr-ticket-ring: #e9e9ec;
  --amr-fill: rgb(0 0 0 / 0.04);
  --amr-brand: #0070d6;
  --amr-mark: rgb(0 96 226 / 0.78);
  --amr-sort: #0070d6;
  --amr-sort-bg: rgb(0 96 226 / 0.08);
  --amr-line: rgb(0 0 0 / 0.12);
  --amr-lit: #83c7fe;
  --amr-glow: #0070d6;
  --amr-you: #e5488e;
  --amr-ask: #b25e00;
  --amr-ask-bg: rgb(232 176 0 / 0.14);
  --amr-card-shadow: 0 0 0 1px var(--amr-ring), 0 1px 2px rgb(0 0 0 / 0.04), 0 4px 12px -4px rgb(0 0 0 / 0.06);
  --amr-chip-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .amr {
  --amr-hi: rgb(255 255 255 / 0.9);
  --amr-text: rgb(255 255 255 / 0.62);
  --amr-muted: rgb(255 255 255 / 0.45);
  --amr-dim: rgb(255 255 255 / 0.28);
  --amr-card: #1c1c1f;
  --amr-well: #161618;
  --amr-ticket-ring: #2c2c31;
  --amr-fill: rgb(255 255 255 / 0.06);
  --amr-brand: #4d8dff;
  --amr-mark: rgb(77 141 255 / 0.85);
  --amr-sort: #4fb0fe;
  --amr-sort-bg: rgb(79 176 254 / 0.16);
  --amr-line: rgb(255 255 255 / 0.16);
  --amr-lit: #4fb0fe;
  --amr-glow: #4fb0fe;
  --amr-you: #f06aa6;
  --amr-ask: #f3a35a;
  --amr-ask-bg: rgb(243 163 90 / 0.14);
  --amr-card-shadow: 0 0 0 1px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --amr-chip-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.amr-card {
  background: var(--amr-card);
  border-radius: 14px;
  box-shadow: var(--amr-card-shadow);
}
.amr-chip {
  background: var(--amr-card);
  box-shadow: var(--amr-chip-shadow);
}
.amr-well {
  background: var(--amr-well);
  border-radius: 8px;
}
.amr-badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  height: 18px;
  min-width: 20px;
  justify-content: center;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--amr-fill);
  color: var(--amr-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  transition: background-color 0.3s, color 0.3s;
}
.amr-badge-on { background: var(--amr-sort-bg); color: var(--amr-sort); }
.amr-badge-you { background: var(--amr-ask-bg); color: var(--amr-ask); }
.amr-spin {
  width: 11px;
  height: 11px;
  padding: 0.9px;
  animation: amr-spin 0.9s linear infinite;
}
.amr-spin::before {
  content: "";
  display: block;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  border: 1.4px solid color-mix(in srgb, currentColor 25%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  transform: rotate(45deg);
}
.amr-item {
  border-radius: 6px;
  transition: background-color 0.15s, box-shadow 0.2s;
}
.amr-item:hover { background: var(--amr-fill); }
.amr-item:focus-visible, .amr-ticket:focus-visible { outline: 2px solid var(--amr-sort); outline-offset: -2px; }
.amr-col {
  background: var(--amr-well);
  border-radius: 14px;
  mask-image: linear-gradient(#000 calc(100% - 64px), transparent);
}
.amr-col:focus-visible {
  outline: 2px solid var(--amr-sort);
  outline-offset: 2px;
}
.amr-ticket {
  background: var(--amr-card);
  border-radius: 10px;
  box-shadow: 0 0 0 1px var(--amr-ticket-ring), 0 1px 2px rgb(0 0 0 / 0.03);
  transition: background-color 0.15s, box-shadow 0.2s;
}
.amr-line {
  stroke: var(--amr-line);
  stroke-width: 1.5;
  transition: stroke 0.3s ease;
}
.amr-port {
  fill: var(--amr-card);
  stroke: var(--amr-line);
  stroke-width: 1.5;
  transition: stroke 0.3s ease;
}
.amr-line[data-lit], .amr-port[data-lit] { stroke: var(--amr-lit); }
.amr-streak {
  stroke: var(--amr-glow);
  stroke-width: 2;
  filter: drop-shadow(0 0 1.5px color-mix(in srgb, var(--amr-glow) 50%, transparent));
}
.amr-streak path {
  opacity: 0;
  animation: amr-streak 1s cubic-bezier(0.45, 0, 0.55, 1) both;
}
.amr-shine {
  color: transparent;
  background: linear-gradient(90deg, var(--amr-hi) 0, var(--amr-hi) 40%, var(--amr-dim) 50%, var(--amr-hi) 60%, var(--amr-hi) 100%) 100% 0 / 250% 100%;
  background-clip: text;
  animation: amr-shine 1.1s linear infinite;
}
.amr-swap { animation: amr-swap 320ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.amr-pop { animation: amr-pop 420ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.amr-row-enter-active { animation: amr-in 380ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.amr-row-leave-active { display: none; }
.amr-row-move, .amr-card-move { transition: transform 460ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.amr-card-enter-active { animation: amr-drop 460ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.amr-dlg-enter-active, .amr-dlg-leave-active { transition: opacity 240ms ease; }
.amr-dlg-enter-active .amr-window { transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.amr-dlg-enter-from, .amr-dlg-leave-to { opacity: 0; }
.amr-dlg-enter-from .amr-window { transform: translateY(10px) scale(0.98); }
@media (max-width: 639px) {
  .amr-overlay { position: fixed; inset: 0; border-radius: 0; }
}
@keyframes amr-streak {
  0% { stroke-dashoffset: var(--s); opacity: 0; }
  12%, 85% { opacity: var(--o); }
  100% { stroke-dashoffset: var(--e); opacity: 0; }
}
@keyframes amr-spin { to { transform: rotate(360deg); } }
@keyframes amr-shine { to { background-position: 0 0; } }
@keyframes amr-in {
  from { opacity: 0; filter: blur(3px); transform: translateY(-6px); }
}
@keyframes amr-swap {
  from { opacity: 0; filter: blur(3px); transform: translateY(4px); }
}
@keyframes amr-drop {
  from { opacity: 0; filter: blur(3px); transform: translateY(-14px) scale(0.98); }
}
@keyframes amr-pop {
  45% { transform: scale(1.2); }
}
@media (prefers-reduced-motion: reduce) {
  .amr *, .amr *::before { animation: none !important; transition-duration: 1ms !important; }
  .amr-streak { display: none; }
}
</style>
