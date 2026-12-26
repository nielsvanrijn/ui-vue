<script lang="ts">
// Row heights, gaps and the fixed lead/destination width per size
const SIZES = {
  default: { small: 48, project: 194, rowGap: 72, colGap: 10, fixed: 0 },
  compact: { small: 36, project: 147, rowGap: 84, colGap: 8, fixed: 232 },
}
const SLOTS = 14
// A spark is ten short dashes in a row, fading towards the tail; it takes 5.5ms per px it descends
const TAIL = Array.from({ length: 10 }, (_, i) => i)
const SPARK_MS_PER_PX = 5.5

// The spark eases in and out (quad); the inverse gives when its head passes a point
function easeInv(p: number) {
  return p < 0.5 ? Math.sqrt(p / 2) : 1 - Math.sqrt((1 - p) / 2)
}
// Length of an elbow from elbow() below, close enough to time the spark
function elbowLength(x0: number, y0: number, x1: number, y1: number) {
  const dx = Math.abs(x1 - x0)
  if (dx < 1) return Math.abs(y1 - y0)
  const r = Math.min(6, dx / 2)
  return Math.abs(y1 - y0) + dx - 4 * r + 2 * 1.148 * r
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AgentMark from './AgentMark.vue'
import { TONE_ORDER, TONES, type BoardAgent, type BoardCardKind, type BoardDestination, type BoardLead, type BoardOutput, type BoardProject, type BoardUpdate } from './board'

export interface AgentBoardProps {
  agents: BoardAgent[]
  projects: BoardProject[]
  outputs?: BoardOutput[]
  leads?: BoardLead[]
  destinations?: BoardDestination[]
  /** Oldest first – they draw the lines, fill the counts and the activity bars */
  updates: BoardUpdate[]
  /** Set, the cards become buttons */
  onOpen?: (card: { kind: BoardCardKind, id: string }) => void
  /** An agent's, project's or output's id – its lines and cards stay, the rest fades back; for v-model:highlight */
  highlight?: string | null
  /** A name for screen readers */
  title?: string
  /** `compact`: 36px rows, 147px project cards, counts beside the names and leads with their totals */
  size?: 'default' | 'compact'
}

const props = withDefaults(defineProps<AgentBoardProps>(), {
  outputs: () => [],
  leads: () => [],
  destinations: () => [],
  highlight: undefined,
  title: 'Agent board',
  size: 'default',
})
defineSlots<{
  /** An agent's logo – in its card at 20px and on project cards at 14px */
  'agent-icon'?: (props: { agent: BoardAgent, size: number }) => unknown
  'project-icon'?: (props: { project: BoardProject }) => unknown
}>()
const emit = defineEmits<{
  'review': [project: BoardProject]
  'update:highlight': [id: string | null]
}>()

const toneOf = computed(() => {
  const map = new Map<string, string>()
  props.agents.forEach((a, i) => map.set(a.id, TONES[a.tone ?? TONE_ORDER[i % TONE_ORDER.length]!]))
  props.leads.forEach((l, i) => map.set(l.id, TONES[l.tone ?? TONE_ORDER[(i + 3) % TONE_ORDER.length]!]))
  return map
})
const agentById = computed(() => new Map(props.agents.map(a => [a.id, a])))

/* ---------- Landing: an update counts once its spark arrives ---------- */

const landedProject = ref(new Set<string>())
const landedOutput = ref(new Set<string>())
const ready = ref(false)
const shown = (set: Set<string>, id: string) => !ready.value || set.has(id)

const perProject = computed(() => {
  const map = new Map<string, BoardUpdate[]>()
  for (const u of props.updates) if (shown(landedProject.value, u.id)) map.set(u.project, [...(map.get(u.project) ?? []), u])
  return map
})
const perOutput = computed(() => {
  const map = new Map<string, BoardUpdate[]>()
  for (const u of props.updates) if (u.output && shown(landedOutput.value, u.id)) map.set(u.output, [...(map.get(u.output) ?? []), u])
  return map
})
const perAgent = computed(() => {
  const map = new Map<string, number>()
  for (const u of props.updates) if (shown(landedProject.value, u.id)) map.set(u.agent, (map.get(u.agent) ?? 0) + 1)
  return map
})

/* ---------- Geometry ---------- */

const compact = computed(() => props.size === 'compact')
const S = computed(() => SIZES[props.size])
const host = ref<HTMLElement>()
const width = ref(772)
let ro: ResizeObserver | undefined

const rows = computed(() => {
  const list: { kind: 'lead' | 'agent' | 'project' | 'output' | 'destination', ids: string[], h: number }[] = []
  const { small, project, rowGap, colGap, fixed } = S.value
  if (props.leads.length) list.push({ kind: 'lead', ids: props.leads.map(l => l.id), h: small })
  list.push({ kind: 'agent', ids: props.agents.map(a => a.id), h: small })
  list.push({ kind: 'project', ids: props.projects.map(p => p.id), h: project })
  if (props.outputs.length) list.push({ kind: 'output', ids: props.outputs.map(o => o.id), h: small })
  if (props.destinations.length) list.push({ kind: 'destination', ids: props.destinations.map(d => d.id), h: small })
  let y = 0
  return list.map((r) => {
    const top = y
    y += r.h + rowGap
    const n = Math.max(r.ids.length, 1)
    let colW = (width.value - (n - 1) * colGap) / n
    // Compact leads and destinations keep their width, centred
    const narrow = fixed && (r.kind === 'lead' || r.kind === 'destination') ? Math.min(fixed, colW) : 0
    if (narrow) colW = narrow
    const offset = narrow ? (width.value - n * colW - (n - 1) * colGap) / 2 : 0
    const x = new Map(r.ids.map((id, i) => [id, offset + i * (colW + colGap) + colW / 2]))
    return { ...r, top, x }
  })
})
const rowOf = (kind: string) => rows.value.find(r => r.kind === kind)
const boardH = computed(() => {
  const last = rows.value.at(-1)
  return last ? last.top + last.h : 0
})

function elbow(x0: number, y0: number, x1: number, y1: number, lift = 0) {
  const ym = (y0 + y1) / 2 + lift
  if (Math.abs(x1 - x0) < 1) return `M${x0} ${y0}V${y1}`
  const r = Math.min(6, Math.abs(x1 - x0) / 2)
  const dir = Math.sign(x1 - x0)
  return `M${x0} ${y0}V${ym - r}Q${x0} ${ym} ${x0 + dir * r} ${ym}H${x1 - dir * r}Q${x1} ${ym} ${x1} ${ym + r}V${y1}`
}

type Link = { key: string, d: string, color: string, ends: string[], from: Port, to: Port, asks?: boolean }
type Port = { x: number, y: number, color: string }
const NEEDS = 'var(--ui-error)'
const NEUTRAL = 'var(--abd-neutral)'

const links = computed(() => {
  const out = new Map<string, Link>()
  const lead = rowOf('lead')
  const agent = rowOf('agent')!
  const project = rowOf('project')!
  const output = rowOf('output')
  const dest = rowOf('destination')
  // Lanes split the gap between rows evenly: n lanes, n + 1 spaces
  const lift = (i: number, n: number) => (i - (n - 1) / 2) * S.value.rowGap / (n + 1)
  // The first update on a line keeps its colour
  const link = (key: string, x0: number, y0: number, x1: number, y1: number, l: number, color: string, ends: string[], endColor = color) => {
    if (out.has(key)) return
    out.set(key, { key, d: elbow(x0, y0, x1, y1, l), color: endColor, ends, asks: endColor === NEEDS, from: { x: x0, y: y0, color }, to: { x: x1, y: y1, color: endColor } })
  }

  // A lead's lines share one lane, as do the lines out of one output
  props.leads.forEach((l, li) => {
    l.agents.forEach((a) => {
      if (!lead || !agent.x.has(a)) return
      link(`${l.id}>${a}`, lead.x.get(l.id)!, lead.top + lead.h, agent.x.get(a)!, agent.top, lift(li, props.leads.length), toneOf.value.get(a) ?? NEUTRAL, [l.id, a])
    })
  })
  props.agents.forEach((a, ai) => {
    const seen = new Set<string>()
    for (const u of props.updates) {
      if (u.agent !== a.id || seen.has(u.project) || !project.x.has(u.project)) continue
      seen.add(u.project)
      const asks = props.projects.find(p => p.id === u.project)?.needs?.agent === a.id
      const tone = toneOf.value.get(a.id)!
      link(`${a.id}>${u.project}`, agent.x.get(a.id)!, agent.top + agent.h, project.x.get(u.project)!, project.top, lift(ai, props.agents.length), tone, [a.id, u.project], asks ? NEEDS : tone)
    }
  })
  if (output) {
    props.projects.forEach((p, pi) => {
      for (const u of props.updates) {
        if (u.project !== p.id || !u.output || !output.x.has(u.output)) continue
        link(`${p.id}>${u.output}`, project.x.get(p.id)!, project.top + project.h, output.x.get(u.output)!, output.top, lift(pi, props.projects.length), toneOf.value.get(u.agent)!, [p.id, u.output, u.agent])
      }
    })
  }
  if (output && dest) {
    props.destinations.forEach((d) => {
      d.from.forEach((o) => {
        if (!output.x.has(o)) return
        const oi = props.outputs.findIndex(x => x.id === o)
        // Coloured like the line into the output: by the first update that reached it
        const first = props.updates.find(u => u.output === o)
        link(`${o}>${d.id}`, output.x.get(o)!, output.top + output.h, dest.x.get(d.id)!, dest.top, lift(oi, props.outputs.length), first ? toneOf.value.get(first.agent)! : NEUTRAL, [o, d.id])
      })
    })
  }
  return out
})

// One port per card edge a line touches: its line's colour, neutral where colours meet, red into a project that waits
const ports = computed(() => {
  const project = rowOf('project')!
  const map = new Map<string, Port & { ends: string[] }>()
  for (const l of links.value.values()) {
    for (const p of [l.from, l.to]) {
      const key = `${Math.round(p.x)},${Math.round(p.y)}`
      const prev = map.get(key)
      map.set(key, { ...p, color: prev && prev.color !== p.color ? NEUTRAL : p.color, ends: [...(prev?.ends ?? []), ...l.ends] })
    }
  }
  for (const p of props.projects) {
    const port = map.get(`${Math.round(project.x.get(p.id) ?? -1)},${Math.round(project.top)}`)
    if (p.needs && port) port.color = NEEDS
  }
  return [...map.entries()].map(([key, p]) => ({ key, ...p }))
})

// Lines draw in once: Chrome replays finished SVG animations on repaint, so they only run while fresh
const fresh = ref(new Set<string>())
const drawing = ref(true)
function freshen(keys: string[]) {
  if (!keys.length) return
  fresh.value = new Set([...fresh.value, ...keys])
  later(1300, () => (fresh.value = new Set([...fresh.value].filter(k => !keys.includes(k)))))
}

/* ---------- Highlight ---------- */

const hoverId = ref<string | null>(null)
const lit = computed(() => (props.highlight !== undefined ? props.highlight : hoverId.value))
const kept = computed(() => {
  const id = lit.value
  if (!id) return null
  const set = new Set<string>([id])
  for (const u of props.updates) {
    if ([u.agent, u.project, u.output].includes(id)) [u.agent, u.project, u.output].forEach(x => x && set.add(x))
  }
  return set
})
function point(id: string | null) {
  hoverId.value = id
  emit('update:highlight', id)
}
const dim = (id: string) => !!kept.value && !kept.value.has(id)
const linkLit = (l: Link) => !!lit.value && l.ends.includes(lit.value)

/* ---------- Sparks ---------- */

type Spark = { key: string, d: string, color: string, ms: number }
const sparks = ref<Spark[]>([])
const announce = ref('')
const seen = new Set<string>()
const timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))

function arrive(u: BoardUpdate) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const color = toneOf.value.get(u.agent)!
  const lead = props.leads.find(l => l.agents.includes(u.agent))
  const hops = [
    lead && links.value.get(`${lead.id}>${u.agent}`),
    links.value.get(`${u.agent}>${u.project}`),
    u.output ? links.value.get(`${u.project}>${u.output}`) : undefined,
    ...(u.output ? props.destinations.filter(d => d.from.includes(u.output!)).map(d => links.value.get(`${u.output}>${d.id}`)) : []),
  ].filter((l): l is Link => !!l)
  const project = props.projects.find(p => p.id === u.project)
  announce.value = `${agentById.value.get(u.agent)?.name ?? u.agent}: ${u.text}${project ? ` in ${project.name}` : ''}`
  if (reduced) {
    landedProject.value = new Set([...landedProject.value, u.id])
    landedOutput.value = new Set([...landedOutput.value, u.id])
    return
  }
  const land = () => {
    landedProject.value = new Set([...landedProject.value, u.id])
    landedOutput.value = new Set([...landedOutput.value, u.id])
  }
  if (!hops.length) return land()
  // One spark runs the whole way, straight through the cards; the project counts it once its head passes, outputs when it ends
  let total = 0
  const ends: number[] = []
  hops.forEach((h, i) => {
    if (i) total += Math.abs(h.from.y - hops[i - 1]!.to.y)
    total += elbowLength(h.from.x, h.from.y, h.to.x, h.to.y)
    ends.push(total)
  })
  const ms = Math.max(600, SPARK_MS_PER_PX * (hops.at(-1)!.to.y - hops[0]!.from.y))
  const at = (hop: number) => ms * easeInv(Math.min(1, ends[hop]! / total))
  const key = u.id
  const d = hops.map((h, i) => (i ? h.d.replace(/^M/, 'L') : h.d)).join('')
  sparks.value = [...sparks.value, { key, d, color, ms }]
  later(ms + 100, () => (sparks.value = sparks.value.filter(s => s.key !== key)))
  const toProject = hops.findIndex(h => h.ends.includes(u.project) && h.ends.includes(u.agent))
  later(toProject < 0 ? 0 : at(toProject), () => (landedProject.value = new Set([...landedProject.value, u.id])))
  later(ms, () => (landedOutput.value = new Set([...landedOutput.value, u.id])))
}

onMounted(() => {
  props.updates.forEach((u) => {
    seen.add(u.id)
    landedProject.value.add(u.id)
    landedOutput.value.add(u.id)
  })
  ready.value = true
  freshen([...links.value.keys()])
  later(1300, () => (drawing.value = false))
  const el = host.value
  if (el) {
    width.value = el.clientWidth
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => (width.value = el.clientWidth))
      ro.observe(el)
    }
  }
})
// Each new update runs once
const ids = computed(() => props.updates.map(u => u.id).join('|'))
onMounted(() => watch(() => [...links.value.keys()], (keys, old) => freshen(keys.filter(k => !old.includes(k)))))
onMounted(() => watch(ids, () => {
  for (const u of props.updates) {
    if (seen.has(u.id)) continue
    seen.add(u.id)
    arrive(u)
  }
}))
onBeforeUnmount(() => {
  ro?.disconnect()
  timers.forEach(clearTimeout)
})

/* ---------- Labels ---------- */

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
const perLead = (l: BoardLead) => l.agents.reduce((n, id) => n + (perAgent.value.get(id) ?? 0), 0)
function leadCount(l: BoardLead) {
  return `${plural(l.agents.length, 'agent')} · ${plural(perLead(l), 'update')}`
}
function agentLabel(a: BoardAgent) {
  return `${a.name}: ${a.status === 'working' ? 'working' : 'idle'}, ${plural(perAgent.value.get(a.id) ?? 0, 'update')}`
}
function projectLabel(p: BoardProject) {
  if (p.needs) return `${p.name}, needs you: ${p.needs.text}`
  const latest = perProject.value.get(p.id)?.at(-1)
  return `${p.name}, ${plural(perProject.value.get(p.id)?.length ?? 0, 'update')}${latest ? `, latest: ${latest.text}` : ''}`
}
function outputLabel(o: BoardOutput) {
  const list = perOutput.value.get(o.id) ?? []
  return `${o.name}: ${list.length}${list.at(-1)?.ref ? `, latest ${list.at(-1)!.ref}` : ''}`
}
function workers(p: BoardProject) {
  const ids = new Set((perProject.value.get(p.id) ?? []).map(u => u.agent))
  return props.agents.filter(a => ids.has(a.id))
}
function strip(p: BoardProject) {
  const list = (perProject.value.get(p.id) ?? []).slice(-SLOTS)
  return Array.from({ length: SLOTS }, (_, i) => {
    const u = list[i - (SLOTS - list.length)]
    return { key: u?.id ?? `empty-${i}`, color: u ? toneOf.value.get(u.agent) : undefined }
  })
}
function open(kind: BoardCardKind, id: string) {
  props.onOpen?.({ kind, id })
}
const cardTag = computed(() => (props.onOpen ? 'button' : 'div'))
// Class sets per size; `default` holds the original measurements
const K = computed(() => compact.value
  ? {
      rows: 'gap-[84px]', row: 'gap-2', small: 'h-9 gap-2 pr-[9px] pl-2.5', icon: 'size-4', who: 'flex min-w-0 flex-1 items-baseline gap-1.5', name: 'max-w-full shrink-0 truncate leading-[15px] text-xs font-medium text-highlighted', count: 'abd-dim relative block h-[15px] min-w-0 overflow-hidden text-[11px] leading-[15px]',
      project: 'h-[147px] gap-[7px] p-[5px] text-xs', head: 'h-[34px] gap-[7px] px-[5px] pt-1', pname: 'truncate leading-[15px] font-medium text-highlighted', psub: 'abd-dim truncate text-[11px] leading-[15px]', note: 'h-[52px] rounded-md', noteIn: 'px-2 pt-[5px]', noteWho: 'leading-[15px]', bars: 'h-2.5 gap-0.5 px-[5px]', foot: 'h-5 pr-px pl-[5px]', face: 'size-[18px]', faceIcon: 'size-3', faceMark: 9, pcount: 'h-[18px] text-[11px] leading-[18px]', dot: 'size-[5px]',
    }
  : {
      rows: 'gap-[72px]', row: 'gap-2.5', small: 'h-12 gap-[9px] pr-2.5 pl-3', icon: 'size-5', who: 'flex min-w-0 flex-1 flex-col', name: 'truncate leading-4 font-medium text-highlighted', count: 'abd-dim relative block h-4 overflow-hidden text-xs leading-4',
      project: 'h-[194px] gap-2.5 p-1.5', head: 'h-[38px] gap-2 px-1.5 pt-1.5', pname: 'truncate leading-4 font-medium text-highlighted', psub: 'abd-dim truncate text-xs leading-4', note: 'h-[74px] rounded-lg', noteIn: 'px-2.5 pt-[9px]', noteWho: 'leading-4', bars: 'h-4 gap-[3px] px-1.5', foot: 'h-6 pr-0.5 pl-1.5', face: 'size-[22px]', faceIcon: 'size-3.5', faceMark: 10, pcount: 'h-5 text-xs leading-5', dot: 'size-1.5',
    })
</script>

<template>
  <section class="abd @container min-w-0 text-[13px] tabular-nums" :aria-label="title" :data-lit="lit || undefined" :data-size="compact ? 'compact' : undefined" :data-drawing="drawing || undefined">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div ref="host" class="relative">
      <svg
        v-if="width >= 640"
        class="pointer-events-none absolute inset-0 overflow-visible"
        :width="width"
        :height="boardH"
        aria-hidden="true"
      >
        <g fill="none" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
          <path
            v-for="l in links.values()"
            :key="l.key"
            class="abd-line"
            :data-asks="l.asks || undefined"
            :data-fresh="drawing || fresh.has(l.key) || undefined"
            :data-lit="linkLit(l) || undefined"
            :data-dim="(lit && !linkLit(l)) || undefined"
            :d="l.d"
            :stroke="l.color"
            pathLength="1"
          />
          <g v-for="s in sparks" :key="s.key" :style="{ 'color': s.color, '--abd-run': `${s.ms}ms` }">
            <path
              v-for="k in TAIL"
              :key="k"
              class="abd-spark"
              :d="s.d"
              stroke="currentColor"
              :stroke-dasharray="`0 ${0.144 - k * 0.016} 0.016 2`"
              :stroke-opacity="1 - k / 10"
              pathLength="1"
            />
          </g>
        </g>
      </svg>

      <div class="relative grid @max-[639px]:gap-4" :class="K.rows">
        <!-- Leads -->
        <ul v-if="leads.length" class="abd-row abd-fixed abd-chips m-0 grid list-none p-0" :class="K.row" :style="{ '--n': leads.length }" aria-label="Leads">
          <li v-for="l in leads" :key="l.id" class="abd-card abd-chip flex min-w-0 items-center transition-opacity duration-200" :class="[K.small, dim(l.id) && 'opacity-35']">
            <UIcon v-if="l.logo" :name="l.logo" class="shrink-0 text-highlighted" :class="K.icon" />
            <AgentMark v-else :id="l.id" :size="14" :color="toneOf.get(l.id)" />
            <span v-if="compact" :class="K.who">
              <span :class="K.name" :title="l.name">{{ l.name }}</span>
              <span class="abd-count" :class="K.count"><Transition name="abd-swap"><span :key="perLead(l)" class="block truncate">{{ leadCount(l) }}</span></Transition></span>
            </span>
            <span v-else class="truncate font-medium text-highlighted" :title="l.name">{{ l.name }}</span>
          </li>
        </ul>

        <!-- Agents -->
        <ul class="abd-row abd-wrap abd-chips m-0 grid list-none p-0" :class="K.row" :style="{ '--n': agents.length }" aria-label="Agents">
          <li v-for="a in agents" :key="a.id" class="min-w-0">
            <component
              :is="cardTag"
              :type="onOpen ? 'button' : undefined"
              class="abd-card abd-chip flex w-full min-w-0 items-center text-left transition-opacity duration-200"
              :class="[K.small, dim(a.id) && 'opacity-35', onOpen && 'cursor-pointer']"
              :aria-label="agentLabel(a)"
              :tabindex="onOpen ? undefined : 0"
              @pointerenter="point(a.id)"
              @pointerleave="point(null)"
              @focus="point(a.id)"
              @blur="point(null)"
              @click="open('agent', a.id)"
            >
              <span class="abd-chip-icon grid shrink-0 place-items-center" :class="K.icon" aria-hidden="true">
                <slot name="agent-icon" :agent="a" :size="compact ? 16 : 20">
                  <UIcon v-if="a.logo" :name="a.logo" class="text-highlighted" :class="K.icon" />
                  <AgentMark v-else :id="a.id" :size="14" :color="toneOf.get(a.id)" :working="a.status === 'working'" />
                </slot>
              </span>
              <span :class="K.who" aria-hidden="true">
                <span :class="K.name" :title="a.name">{{ a.name }}</span>
                <span class="abd-count" :class="K.count">
                  <Transition name="abd-swap">
                    <span :key="perAgent.get(a.id)" class="block truncate">{{ plural(perAgent.get(a.id) ?? 0, 'update') }}</span>
                  </Transition>
                </span>
              </span>
              <span class="abd-dot shrink-0 rounded-full" :class="K.dot" :data-working="a.status === 'working' || undefined" aria-hidden="true" />
            </component>
          </li>
        </ul>

        <!-- Projects -->
        <ul class="abd-row abd-stack m-0 grid list-none p-0" :class="K.row" :style="{ '--n': projects.length }" aria-label="Projects">
          <li v-for="p in projects" :key="p.id" class="min-w-0">
            <component
              :is="cardTag"
              :type="onOpen ? 'button' : undefined"
              class="abd-card relative flex w-full min-w-0 flex-col text-left transition-opacity duration-200"
              :class="[K.project, dim(p.id) && 'opacity-35', onOpen && 'cursor-pointer']"
              :aria-label="projectLabel(p)"
              :tabindex="onOpen ? undefined : 0"
              @pointerenter="point(p.id)"
              @pointerleave="point(null)"
              @focus="point(p.id)"
              @blur="point(null)"
              @click="open('project', p.id)"
            >
              <span class="flex items-center" :class="K.head" aria-hidden="true">
                <slot name="project-icon" :project="p">
                  <UIcon :name="p.source?.logo ?? 'i-lucide-folder-git-2'" class="shrink-0" :class="[K.icon, !p.source?.color && 'text-highlighted']" :style="p.source?.color ? { color: p.source.color } : undefined" />
                </slot>
                <span class="flex min-w-0 flex-1 flex-col">
                  <span :class="K.pname" :title="p.name">{{ p.name }}</span>
                  <span v-if="p.source" :class="K.psub">{{ p.source.name }}</span>
                </span>
                <span v-if="p.needs" class="abd-alert size-1.5 shrink-0 self-start rounded-full" />
              </span>

              <span class="abd-note relative shrink-0 overflow-hidden" :class="K.note" :data-needs="p.needs ? '' : undefined" aria-hidden="true">
                <Transition name="abd-swap">
                  <span
                    :key="p.needs ? 'needs' : (perProject.get(p.id)?.at(-1)?.id ?? 'none')"
                    class="absolute inset-0 flex flex-col"
                    :class="[K.noteIn, !compact && 'gap-0.5']"
                  >
                  <template v-if="p.needs">
                    <span class="truncate text-[11px] font-medium text-error" :class="K.noteWho">{{ agentById.get(p.needs.agent ?? '')?.name ?? 'An agent' }} asks</span>
                    <span class="line-clamp-2 text-xs leading-[18px] text-error" :title="p.needs.text">{{ p.needs.text }}</span>
                  </template>
                  <template v-else-if="perProject.get(p.id)?.length">
                    <span class="abd-who truncate text-[11px] font-medium" :class="K.noteWho" :style="{ '--tone': toneOf.get(perProject.get(p.id)!.at(-1)!.agent) }">
                      {{ agentById.get(perProject.get(p.id)!.at(-1)!.agent)?.name }}
                    </span>
                    <span class="abd-body line-clamp-2 text-xs leading-[18px]" :title="perProject.get(p.id)!.at(-1)!.text">{{ perProject.get(p.id)!.at(-1)!.text }}</span>
                  </template>
                  <span v-else class="abd-dim m-auto text-xs">No updates yet</span>
                  </span>
                </Transition>
              </span>

              <span class="grid shrink-0 grid-cols-14" :class="K.bars" aria-hidden="true">
                <i
                  v-for="b in strip(p)"
                  :key="b.key"
                  class="block rounded-[2px]"
                  :class="b.color ? 'abd-bar' : 'abd-slot'"
                  :style="b.color ? { '--tone': b.color } : undefined"
                />
              </span>

              <Transition name="abd-needs" :duration="{ enter: 480, leave: 0 }">
              <span :key="p.needs ? 'needs' : 'calm'" class="flex shrink-0 items-center gap-1" :class="K.foot">
                <span v-if="p.needs" class="abd-needs-word min-w-0 flex-1 truncate text-xs leading-5 font-medium text-error" aria-hidden="true">Needs you</span>
                <span v-else class="flex min-w-0 flex-1 items-center -space-x-[5px]" aria-hidden="true">
                  <span v-for="w in workers(p)" :key="w.id" class="abd-face grid shrink-0 place-items-center rounded-full" :class="K.face">
                    <slot name="agent-icon" :agent="w" :size="compact ? 12 : 14">
                      <UIcon v-if="w.logo" :name="w.logo" class="text-highlighted" :class="K.faceIcon" />
                      <AgentMark v-else :id="w.id" :size="K.faceMark" :color="toneOf.get(w.id)" />
                    </slot>
                  </span>
                </span>
                <UButton
                  v-if="p.needs"
                  label="Review"
                  color="neutral"
                  size="xs"
                  class="abd-review h-6 rounded-[7px] px-2.5 text-xs font-medium"
                  @click.stop="emit('review', p)"
                />
                <span v-else class="abd-dim relative mr-px block overflow-hidden" :class="K.pcount" aria-hidden="true">
                  <Transition name="abd-swap">
                    <span :key="perProject.get(p.id)?.length" class="block">{{ plural(perProject.get(p.id)?.length ?? 0, 'update') }}</span>
                  </Transition>
                </span>
              </span>
              </Transition>
            </component>
          </li>
        </ul>

        <!-- Outputs -->
        <ul v-if="outputs.length" class="abd-row abd-wrap m-0 grid list-none p-0" :class="K.row" :style="{ '--n': outputs.length }" aria-label="Outputs">
          <li v-for="o in outputs" :key="o.id" class="min-w-0">
            <component
              :is="cardTag"
              :type="onOpen ? 'button' : undefined"
              class="abd-card flex w-full min-w-0 items-center text-left transition-opacity duration-200"
              :class="[K.small, dim(o.id) && 'opacity-35', onOpen && 'cursor-pointer']"
              :aria-label="outputLabel(o)"
              :tabindex="onOpen ? undefined : 0"
              @pointerenter="point(o.id)"
              @pointerleave="point(null)"
              @focus="point(o.id)"
              @blur="point(null)"
              @click="open('output', o.id)"
            >
              <UIcon v-if="o.icon" :name="o.icon" class="shrink-0 text-highlighted" :class="K.icon" aria-hidden="true" />
              <svg v-else class="shrink-0" :class="K.icon" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M0 4.2C0 3 1 2 2.2 2h4.6c.7 0 1.1.2 1.6.6l.9.8c.4.3.7.4 1.2.4h7.3C19 3.8 20 4.8 20 6v9.8c0 1.2-1 2.2-2.2 2.2H2.2C1 18 0 17 0 15.8Z" fill="#3c9dde" />
                <rect y="5" width="20" height="13" rx="2.2" fill="#6ac2f6" />
                <rect x=".5" y="5" width="19" height="1" rx=".5" fill="#fff" opacity=".28" />
              </svg>
              <span :class="K.who" aria-hidden="true">
                <span :class="K.name" :title="o.name">{{ o.name }}</span>
                <span class="abd-dim relative block min-w-0" :class="compact ? 'text-[11px] leading-[15px]' : 'text-xs leading-4'">
                  <Transition name="abd-swap">
                    <span :key="perOutput.get(o.id)?.length" class="block truncate">
                      {{ perOutput.get(o.id)?.length ?? 0 }} today<template v-if="perOutput.get(o.id)?.at(-1)?.ref">{{ ' ' }}<span class="abd-soft">· {{ perOutput.get(o.id)!.at(-1)!.ref }}</span></template>
                    </span>
                  </Transition>
                </span>
              </span>
            </component>
          </li>
        </ul>

        <!-- Destinations -->
        <ul v-if="destinations.length" class="abd-row abd-fixed m-0 grid list-none p-0" :class="K.row" :style="{ '--n': destinations.length }" aria-label="Destinations">
          <li v-for="d in destinations" :key="d.id" class="abd-card flex min-w-0 items-center transition-opacity duration-200" :class="K.small">
            <UIcon :name="d.icon ?? 'i-lucide-send'" class="shrink-0 text-highlighted" :class="K.icon" />
            <span class="truncate font-medium text-highlighted" :class="compact && 'text-xs'" :title="d.name">{{ d.name }}</span>
          </li>
        </ul>
      </div>

      <svg
        v-if="width >= 640"
        class="pointer-events-none absolute inset-0 overflow-visible"
        :width="width"
        :height="boardH"
        aria-hidden="true"
      >
        <circle
          v-for="p in ports"
          :key="p.key"
          class="abd-port"
          :data-tone="(p.color !== NEEDS && p.color !== NEUTRAL) || undefined"
          :data-fresh="drawing || undefined"
          :data-dim="(lit && !p.ends.includes(lit)) || undefined"
          :cx="p.x"
          :cy="p.y"
          r="3.25"
          :stroke="p.color"
          stroke-width="1.5"
        />
      </svg>
    </div>
  </section>
</template>

<style>
.abd {
  --abd-draw-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --abd-fg: var(--ui-text-highlighted);
  --abd-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --abd-neutral: color-mix(in srgb, var(--abd-fg) 27.5%, transparent);
  --abd-live: #5fc88a;
  --abd-shadow: 0 0 0 0.5px color-mix(in srgb, var(--abd-fg) 6%, transparent), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --abd-note: 3%;
  --abd-note-ring: 8%;
  --abd-face-ring: 12%;
  color: color-mix(in srgb, var(--abd-fg) 62%, transparent);
}
.dark .abd {
  --abd-shadow: 0 0 0 0.5px color-mix(in srgb, var(--abd-fg) 8%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
  --abd-note: 4%;
  --abd-note-ring: 14%;
  --abd-face-ring: 16%;
}
.abd-row { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
/* Narrow: leads and agents wrap as chips without counts, projects stack */
@container (max-width: 639px) {
  .abd-wrap { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .abd[data-size] .abd-row.abd-chips, .abd .abd-chips { display: flex; flex-wrap: wrap; justify-content: flex-start; gap: 6px; }
  .abd-stack { grid-template-columns: minmax(0, 1fr); }
  .abd-count { display: none; }
  .abd-chip [title] { overflow: visible; }
  .abd:not([data-size="compact"]) .abd-chip { height: 34px; gap: 7px; padding: 0 10px 0 8px; border-radius: 999px; }
  .abd:not([data-size="compact"]) .abd-chip-icon, .abd:not([data-size="compact"]) .abd-chip-icon > * { width: 16px !important; height: 16px !important; }
}
.abd-card {
  border-radius: 12px;
  background: var(--abd-card);
  box-shadow: var(--abd-shadow);
}
.abd[data-size="compact"] .abd-card { border-radius: 10px; }
.abd[data-size="compact"] .abd-fixed { grid-template-columns: repeat(var(--n), minmax(0, 232px)); justify-content: center; }
.abd[data-size="compact"] .abd-note .line-clamp-2 { -webkit-line-clamp: 1; }
.abd[data-size="compact"] .abd-bar, .abd[data-size="compact"] .abd-slot { border-radius: 1.5px; }
.abd-card:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.abd-dim { color: color-mix(in srgb, var(--abd-fg) 46%, transparent); }
.abd-soft { color: color-mix(in srgb, var(--abd-fg) 62%, transparent); }
.abd-body { color: color-mix(in srgb, var(--abd-fg) 90%, transparent); }
.abd-who { color: color-mix(in srgb, var(--tone), var(--abd-fg) 18%); }
.abd-dot { background: color-mix(in srgb, var(--abd-fg) 30%, transparent); opacity: 0.6; transition: background-color 240ms ease, box-shadow 240ms ease, opacity 240ms ease; }
.abd-dot[data-working] { background: var(--abd-live); box-shadow: 0 0 0 3px color-mix(in srgb, var(--abd-live) 22%, transparent); opacity: 1; }
.abd-alert { margin-top: 4px; margin-right: 6.5px; background: var(--ui-error); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-error) 18%, transparent); }
.abd-note {
  background: color-mix(in srgb, var(--abd-fg) var(--abd-note), transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--abd-fg) var(--abd-note-ring), transparent);
  transition: background-color 240ms ease, box-shadow 240ms ease;
}
.abd-note[data-needs] {
  background: color-mix(in srgb, var(--ui-error) 6%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--ui-error) 22%, transparent);
}
.abd-slot { background: color-mix(in srgb, var(--abd-fg) 7%, transparent); }
.abd-bar { background: color-mix(in srgb, var(--tone) 70%, transparent); transform-origin: bottom; }
/* Entrance only: bars and faces that arrive later just appear */
.abd[data-drawing] .abd-bar { animation: abd-grow 420ms var(--abd-draw-ease) backwards; }
.abd[data-drawing] .abd-face { animation: abd-pop 300ms ease backwards; }
.abd-face {
  background: var(--abd-card);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--abd-fg) var(--abd-face-ring), transparent), 0 0 0 1.5px var(--abd-card), 0 1.5px 2px -0.5px rgb(0 0 0 / 0.12);
}
.abd-line {
  stroke-opacity: 0.42;
  transition: stroke-opacity 200ms ease, stroke 200ms ease;
}
.abd-line[data-asks] { stroke-opacity: 0.55; }
.abd-line[data-lit] { stroke-opacity: 1; }
.abd-line[data-dim] { stroke-opacity: 0.12; }
.abd-line[data-fresh] { stroke-dasharray: 1; animation: abd-draw 700ms var(--abd-draw-ease) both; }
.abd-port { fill: var(--abd-card); transition: opacity 200ms ease; }
.abd-port[data-tone] { stroke-opacity: 0.6; }
.abd-port[data-fresh] { animation: abd-pop 300ms ease 200ms backwards; }
.abd-port[data-dim] { opacity: 0.35; }
/* Each dash trails the one before by its own length; the head runs from just before the start to past the end */
.abd-spark { animation: abd-run var(--abd-run) cubic-bezier(0.455, 0.03, 0.515, 0.955) both; }
/* A changed text blurs out upwards while the new one blurs in from below */
.abd-swap-leave-active { position: absolute; inset-inline: 0; top: 0; animation: abd-out 260ms ease both; }
.abd-swap-enter-active { animation: abd-in 460ms var(--abd-draw-ease) 80ms both; }
.abd-needs-enter-active .abd-needs-word { animation: abd-in 420ms var(--abd-draw-ease) both; }
.abd-needs-enter-active .abd-review { animation: abd-in 420ms var(--abd-draw-ease) 60ms both; }

@keyframes abd-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
@keyframes abd-run {
  from { stroke-dashoffset: 0.16; }
  to { stroke-dashoffset: -1.016; }
}
@keyframes abd-in {
  from { opacity: 0; transform: translateY(6px); filter: blur(6px); }
  to { opacity: 1; transform: none; filter: none; }
}
@keyframes abd-out {
  from { opacity: 1; transform: none; filter: none; }
  to { opacity: 0; transform: translateY(-6px); filter: blur(6px); }
}
@keyframes abd-pop { from { opacity: 0; } to { opacity: 1; } }
@keyframes abd-grow { from { transform: scaleY(0); } to { transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .abd-line, .abd .abd-bar, .abd .abd-face, .abd-port, .abd-swap-enter-active, .abd-needs-enter-active * { animation: none !important; }
  .abd-swap-leave-active { display: none; }
  .abd-spark { display: none; }
}
</style>
