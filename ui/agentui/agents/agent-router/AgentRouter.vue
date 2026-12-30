<script lang="ts">
type Pt = [number, number]

// Snap to half pixels so 1.5px lines stay crisp
const half = (v: number) => Math.round(v * 2) / 2
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])
function quadLen(a: Pt, c: Pt, b: Pt) {
  let len = 0
  let prev = a
  for (let i = 1; i <= 12; i++) {
    const t = i / 12
    const u = 1 - t
    const p: Pt = [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]
    len += dist(prev, p)
    prev = p
  }
  return len
}

// A polyline with rounded bends, and its length for the light
function rounded(pts: Pt[], r = 8) {
  let d = `M${pts[0]![0]} ${pts[0]![1]}`
  let len = 0
  let at = pts[0]!
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1]!
    const c = pts[i]!
    const n = pts[i + 1]!
    const l1 = dist(p, c)
    const l2 = dist(c, n)
    const k = Math.min(r, l1 / 2, l2 / 2)
    if (k < 0.5) {
      d += `L${c[0]} ${c[1]}`
      len += dist(at, c)
      at = c
      continue
    }
    const a: Pt = [c[0] - ((c[0] - p[0]) / l1) * k, c[1] - ((c[1] - p[1]) / l1) * k]
    const b: Pt = [c[0] + ((n[0] - c[0]) / l2) * k, c[1] + ((n[1] - c[1]) / l2) * k]
    d += `L${a[0]} ${a[1]}Q${c[0]} ${c[1]} ${b[0]} ${b[1]}`
    len += dist(at, a) + quadLen(a, c, b)
    at = b
  }
  const last = pts[pts.length - 1]!
  return { d: `${d}L${last[0]} ${last[1]}`, len: len + dist(at, last) }
}

// The light is a short trail of stacked dashes: longest first, each a little shorter around the same middle
const TRAIL = Array.from({ length: 8 }, (_, i) => ({ dash: 44 - i * 5.5, shift: i * 2.75 }))
const lightMs = (len: number) => Math.round(280 + len * 1.45)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import GlintText from '../_shared/GlintText.vue'
import PixelMark from '../_shared/PixelMark.vue'
import { filledPattern } from '../_shared/pixel-patterns'
import { AGENT_PALETTE, CHANNEL, pct, type RequestStatus, type RouterAgent, type RouterRequest } from './router'

export interface AgentRouterProps {
  /** The router itself, in the middle */
  router: RouterAgent
  /** Who it sends requests to – agents get a card, people (human: true) the Human line */
  agents: RouterAgent[]
  /** Newest first */
  requests: RouterRequest[]
  layout?: 'lanes' | 'columns'
  /** How many requests show on the left in columns */
  max?: number
  /** Presence lists every agent as a button in an open request, to send it there */
  onReroute?: (request: RouterRequest, agentId: string) => void
  title?: string
  /** Shown in place of the request while none waits */
  emptyText?: string
}

const props = withDefaults(defineProps<AgentRouterProps>(), { layout: 'lanes', max: 4, emptyText: 'Waiting for the next request' })
const emit = defineEmits<{ select: [request: RouterRequest] }>()

const MARK = { size: 16, twinkleAll: true, duration: 1400, stagger: -160, transition: 'opacity 300ms cubic-bezier(0.4, 0, 0.2, 1)' } as const
const tint = (c: string) => `color-mix(in srgb, ${c} 85%, transparent)`

const uid = useId()
const cards = computed(() => props.agents.filter(a => !a.human).map((a, i) => ({ ...a, color: a.color ?? AGENT_PALETTE[i % AGENT_PALETTE.length]! })))
const humans = computed(() => props.agents.filter(a => a.human))
const agentById = computed(() => new Map(props.agents.map(a => [a.id, a])))
const colorOf = (id: string | undefined) => cards.value.find(c => c.id === id)?.color ?? 'var(--rtr-orange)'
const isHuman = (id: string | undefined) => !!id && !!agentById.value.get(id)?.human
const routerColor = computed(() => props.router.color ?? 'var(--rtr-router)')

const waiting = computed(() => props.requests.find(r => r.status === 'new' || r.status === 'routing'))
const shownRequests = computed(() => (props.layout === 'columns' ? props.requests.slice(0, props.max) : waiting.value ? [waiting.value] : []))
const routing = computed(() => props.requests.find(r => r.status === 'routing'))
const lastSent = computed(() => props.requests.find(r => r.status === 'routed' || r.status === 'escalated' || r.status === 'done'))
const routerFocus = computed(() => routing.value ?? lastSent.value)

const counts = computed(() => ({
  routing: props.requests.filter(r => r.status === 'routing').length,
  escalated: props.requests.filter(r => r.status === 'escalated').length,
  routed: props.requests.filter(r => r.status === 'routed' || r.status === 'done').length,
}))

// Requests reach an agent's queue once the light got there
const arrived = reactive(new Set<string>())
for (const r of props.requests) if (r.status === 'routed' || r.status === 'escalated') arrived.add(r.id)
const queueOf = (id: string) => props.requests.filter(r => r.to === id && r.status === 'routed' && arrived.has(r.id))
const latestFor = (id: string) => props.requests.find(r => r.to === id && r.status !== 'new' && r.status !== 'routing')
const humanWaiting = computed(() => props.requests.filter(r => r.status === 'escalated' && arrived.has(r.id)).length)

// --- Measuring the cards for the connectors
const wrap = ref<HTMLElement>()
const onScreen = useOnScreen(wrap)
const routerEl = ref<HTMLElement>()
const humanEl = ref<HTMLElement>()
const emptyEl = ref<HTMLElement>()
const reqEls = new Map<string, HTMLElement>()
const agentEls = new Map<string, HTMLElement>()
const setMapEl = (map: Map<string, HTMLElement>, id: string) => (el: unknown) => {
  if (el instanceof HTMLElement) map.set(id, el)
  else map.delete(id)
}
const size = ref({ w: 0, h: 0 })
const narrow = ref(false)
type Line = { d: string, len: number }
type Paths = { into: Record<string, Line>, out: Record<string, Line>, ports: Pt[], empty?: Line, emptyPort?: Pt, human?: [number, number] }
const paths = ref<Paths>({ into: {}, out: {}, ports: [] })

function measure() {
  const root = wrap.value
  if (!root || !routerEl.value) return
  const box = root.getBoundingClientRect()
  size.value = { w: box.width, h: box.height }
  // Undo the card's own entrance transform, so lines land where the card ends up
  const rel = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const tf = getComputedStyle(el).transform
    const m = tf && tf !== 'none' ? new DOMMatrixReadOnly(tf) : new DOMMatrixReadOnly()
    const w = r.width / (m.a || 1)
    const h = r.height / (m.d || 1)
    const cx = r.left + r.width / 2 - m.e - box.left
    const cy = r.top + r.height / 2 - m.f - box.top
    return { l: cx - w / 2, t: cy - h / 2, r: cx + w / 2, b: cy + h / 2, cx, cy }
  }
  const R = rel(routerEl.value)
  const next: Paths = { into: {}, out: {}, ports: [] }
  const targets: [string, HTMLElement | undefined][] = [...cards.value.map(c => [c.id, agentEls.get(c.id)] as [string, HTMLElement | undefined]), ['human', humanEl.value]]

  if (narrow.value) {
    const x0 = R.l + 20
    for (const r of shownRequests.value) {
      const el = reqEls.get(r.id)
      if (!el) continue
      const Q = rel(el)
      next.into[r.id] = rounded([[Q.l + 20, Q.b], [Q.l + 20, R.t]])
      next.ports.push([Q.l + 20, Q.b])
    }
    next.ports.push([x0, R.b])
    for (const [id, el] of targets) {
      if (!el) continue
      const A = rel(el)
      next.out[id] = rounded([[x0, R.b], [x0, A.cy], [A.l, A.cy]])
    }
  }
  else if (props.layout === 'columns') {
    for (const r of shownRequests.value) {
      const el = reqEls.get(r.id)
      if (!el) continue
      const Q = rel(el)
      const mx = (Q.r + R.l) / 2
      next.into[r.id] = rounded([[Q.r, Q.cy], [mx, Q.cy], [mx, R.cy], [R.l, R.cy]])
      next.ports.push([Q.r, Q.cy])
    }
    next.ports.push([R.r, R.cy])
    for (const [id, el] of targets) {
      if (!el) continue
      const A = rel(el)
      const mx = (R.r + A.l) / 2
      next.out[id] = rounded([[R.r, R.cy], [mx, R.cy], [mx, A.cy], [A.l, A.cy]])
    }
  }
  else {
    const r = shownRequests.value[0]
    const el = r ? reqEls.get(r.id) : emptyEl.value
    if (el) {
      const Q = rel(el)
      const line = { d: `M${R.cx} ${Q.b}V${R.t}`, len: R.t - Q.b }
      if (r) {
        next.into[r.id] = line
        next.ports.push([R.cx, Q.b])
      }
      else {
        next.empty = line
        next.emptyPort = [R.cx, Q.b]
      }
    }
    next.ports.push([R.cx, R.b])
    for (const c of cards.value) {
      const a = agentEls.get(c.id)
      if (!a) continue
      const A = rel(a)
      const my = R.b + (A.t - R.b) / 2
      next.out[c.id] = rounded([[R.cx, R.b], [R.cx, my], [half(A.cx), my], [half(A.cx), A.t]])
    }
    if (humans.value.length) {
      const y = Math.round(R.cy)
      next.ports.push([R.r, y])
      next.out.human = { d: `M${R.r} ${y}H${box.width}`, len: box.width - R.r }
      next.human = [R.r, box.width]
    }
  }
  paths.value = next
}

// --- The light: request → router, then router → agent; the card it reaches glows
const light = ref<{ path: 'in' | string, line: Line, key: number } | null>(null)
const hot = ref<string | null>(null)
const glow = reactive<Record<string, number>>({})
const announce = ref('')
const reduced = ref(false)
const timers: ReturnType<typeof setTimeout>[] = []
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, reduced.value ? 0 : ms))
function shine(path: string, line: Line | undefined, onArrive: () => void) {
  if (!line || !onScreen.value) return onArrive()
  light.value = { path, line, key: (light.value?.key ?? 0) + 1 }
  later(onArrive, lightMs(line.len) - 90)
}
const lastStatus = new Map<string, RequestStatus>(props.requests.map(r => [r.id, r.status]))
watch(() => props.requests, (list) => {
  for (const r of list) {
    const before = lastStatus.get(r.id)
    lastStatus.set(r.id, r.status)
    if (before === r.status) continue
    if (r.status === 'routing') {
      hot.value = 'in'
      shine('in', paths.value.into[r.id], () => (glow.router = (glow.router ?? 0) + 1))
    }
    if ((r.status === 'routed' || r.status === 'escalated') && r.to) {
      const target = isHuman(r.to) ? 'human' : r.to
      const name = agentById.value.get(r.to)?.name ?? r.to
      announce.value = `${r.title} → ${name} (${pct(r.confidence)})`
      hot.value = target
      shine(target, paths.value.out[target], () => {
        arrived.add(r.id)
        glow[target] = (glow[target] ?? 0) + 1
      })
    }
  }
  nextTick(measure)
}, { deep: true })
onBeforeUnmount(() => timers.forEach(clearTimeout))

let ro: ResizeObserver | undefined
onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ro = new ResizeObserver(() => {
    const w = wrap.value?.clientWidth ?? 0
    narrow.value = w > 0 && w < 600
    nextTick(measure)
  })
  if (wrap.value) ro.observe(wrap.value)
  nextTick(measure)
})
onBeforeUnmount(() => ro?.disconnect())

// --- Keyboard: one stop for the whole map
const activeKey = ref<string | null>(null)
const firstKey = computed(() => (shownRequests.value[0] ? `req:${shownRequests.value[0].id}` : 'router'))
const tabIndex = (key: string) => ((activeKey.value ?? firstKey.value) === key ? 0 : -1)
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (openId.value || spot.value) {
      e.preventDefault()
      closeAll()
    }
    return
  }
  const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End']
  if (!keys.includes(e.key) || !wrap.value) return
  const items = [...wrap.value.querySelectorAll<HTMLElement>('[data-rtr-item]')]
  const at = items.indexOf(document.activeElement as HTMLElement)
  let next = at
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = Math.min(items.length - 1, at + 1)
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = Math.max(0, at - 1)
  else if (e.key === 'Home') next = 0
  else next = items.length - 1
  e.preventDefault()
  const el = items[next]
  if (!el) return
  activeKey.value = el.dataset.rtrItem!
  el.focus()
}

// --- Open request (why it went where) and the agent you look at
const openId = ref<string | null>(null)
const openAnchor = ref<HTMLElement | null>(null)
const openRequest = computed(() => props.requests.find(r => r.id === openId.value))
const spot = ref<string | null>(null)
const dialogPos = ref({ left: 0, top: 0 })
function openReq(r: RouterRequest, ev: Event) {
  const el = ev.currentTarget as HTMLElement
  if (openId.value === r.id) return closeAll()
  openId.value = r.id
  openAnchor.value = el
  emit('select', r)
  const box = wrap.value!.getBoundingClientRect()
  const a = el.getBoundingClientRect()
  const w = Math.min(300, box.width - 16)
  dialogPos.value = { left: Math.max(8, Math.min(a.left - box.left + a.width / 2 - w / 2, box.width - w - 8)), top: a.bottom - box.top + 8 }
  nextTick(() => document.getElementById(`${uid}-dialog`)?.focus())
}
function closeAll() {
  const el = openAnchor.value
  openId.value = null
  openAnchor.value = null
  spot.value = null
  el?.focus()
}
function toggleSpot(id: string) {
  spot.value = spot.value === id ? null : id
}
const faded = (agentId: string | undefined) => !!spot.value && spot.value !== agentId
const lineOpacity = (id: string) => (faded(id === 'human' ? humans.value[0]?.id : id) ? 0.2 : hot.value === id ? 1 : 0.55)

const STATUS: Record<RequestStatus, { label: string, cls: string }> = {
  new: { label: 'New', cls: 'bg-[var(--rtr-pink-bg)] text-[var(--rtr-pink)]' },
  routing: { label: 'Routing', cls: 'bg-[var(--rtr-blue-bg)] text-[var(--rtr-blue)]' },
  routed: { label: 'Routed', cls: 'bg-success/10 text-success' },
  escalated: { label: 'Escalated', cls: 'bg-[var(--rtr-orange-bg)] text-[var(--rtr-orange)]' },
  done: { label: 'Done', cls: 'bg-[var(--rtr-chip)] text-[var(--rtr-tx)]' },
}
const tagStyle = (t: string | { label: string, color?: string }) => (typeof t === 'object' && t.color ? { color: t.color, background: `color-mix(in srgb, ${t.color} 12%, transparent)` } : undefined)
const tagLabel = (t: string | { label: string, color?: string }) => (typeof t === 'string' ? t : t.label)
// An email address already says the channel
const fromLine = (r: RouterRequest) => [r.from, r.channel && !(r.channel === 'email' && r.from?.includes('@')) && CHANNEL[r.channel].label].filter(Boolean).join(' · ')
const footLine = (r: RouterRequest) => {
  if (r.status === 'new') return 'In the queue'
  if (r.status === 'routing') return 'Matching an agent…'
  const name = r.to ? agentById.value.get(r.to)?.name ?? r.to : 'nobody'
  if (r.status === 'escalated') return `Sent to ${name} · ${pct(r.confidence)} sure`
  if (r.status === 'done') return `Handled by ${name}`
  return `Sent to ${name} · ${pct(r.confidence)}`
}
function reqLabel(r: RouterRequest) {
  const to = r.to ? `, to ${agentById.value.get(r.to)?.name ?? r.to}` : ''
  const sure = r.confidence != null && r.status !== 'new' ? `, ${pct(r.confidence)} sure` : ''
  return `${r.title}${r.from ? `, from ${r.from}` : ''}: ${STATUS[r.status].label}${to}${sure}`
}
const agentLabel = (a: RouterAgent) => `${a.name}${a.model ? `, ${a.model}` : ''}: ${a.status === 'active' ? 'working' : 'idle'}${a.activity ? `, ${a.activity}` : ''}, ${a.queue ?? queueOf(a.id).length} in queue`
</script>

<template>
  <section class="rtr min-w-0 text-[13px] leading-5 text-[var(--rtr-tx)]" :aria-labelledby="title ? `${uid}-title` : undefined">
    <header v-if="title" class="mb-4 flex h-5 items-center justify-between gap-2">
      <h3 :id="`${uid}-title`" class="m-0 truncate text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <p class="m-0 flex shrink-0 gap-x-2.5 text-xs leading-4 text-[var(--rtr-mute)] tabular-nums">
        <span v-if="counts.routing" class="text-[var(--rtr-blue)]">{{ counts.routing }} routing</span>
        <span v-if="counts.escalated" class="text-[var(--rtr-orange)]">{{ counts.escalated }} {{ counts.escalated === 1 ? 'needs' : 'need' }} you</span>
        <span>{{ counts.routed }} routed</span>
      </p>
    </header>

    <div ref="wrap" class="relative" role="group" :aria-label="title ?? 'Router'" @keydown="onKey">
      <!-- Connectors and the light -->
      <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="size.w" :height="size.h" aria-hidden="true">
        <defs v-if="paths.human">
          <linearGradient :id="`${uid}-hfade`" gradientUnits="userSpaceOnUse" :x1="paths.human[0]" :x2="paths.human[1]" y1="0" y2="0">
            <stop offset="0.25" stop-color="#fff" />
            <stop offset="1" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
          <mask :id="`${uid}-hmask`" maskUnits="userSpaceOnUse" :x="paths.human[0] - 4" y="0" :width="paths.human[1] - paths.human[0] + 8" :height="size.h">
            <rect :x="paths.human[0] - 4" y="0" :width="paths.human[1] - paths.human[0] + 8" :height="size.h" :fill="`url(#${uid}-hfade)`" />
          </mask>
        </defs>
        <path v-if="paths.empty" key="empty" :d="paths.empty.d" fill="none" stroke="var(--rtr-faint)" stroke-width="1.5" stroke-dasharray="3 3" />
        <path
          v-for="(l, id) in paths.into"
          :key="`i-${id}`"
          class="rtr-line rtr-redraw"
          :d="l.d"
          :opacity="hot === 'in' ? 1 : 0.55"
          pathLength="1"
        />
        <path
          v-for="(l, id) in paths.out"
          :key="`o-${id}`"
          class="rtr-line rtr-draw"
          :d="l.d"
          :opacity="lineOpacity(String(id))"
          :mask="id === 'human' && paths.human ? `url(#${uid}-hmask)` : undefined"
          pathLength="1"
        />
        <g v-if="light && !reduced" :key="light.key" :mask="light.path === 'human' && paths.human ? `url(#${uid}-hmask)` : undefined">
          <path
            v-for="(t, i) in TRAIL"
            :key="i"
            class="rtr-light"
            :d="light.line.d"
            fill="none"
            stroke="var(--rtr-light)"
            stroke-opacity="0.2"
            stroke-width="1.5"
            :style="{ strokeDasharray: `${t.dash} ${light.line.len + 88}`, '--rtr-from': `${44 - t.shift}px`, '--rtr-to': `${-light.line.len - t.shift}px`, animationDuration: `${lightMs(light.line.len)}ms` }"
          />
        </g>
      </svg>

      <div class="relative grid gap-y-10" :class="!narrow && layout === 'columns' && 'grid-cols-[minmax(0,1fr)_minmax(0,14rem)_minmax(0,1fr)] items-center gap-x-12'">
        <!-- Requests -->
        <div class="grid gap-2" :class="!narrow && layout === 'lanes' && 'h-24 content-start justify-items-center'">
          <button
            v-for="r in shownRequests"
            :key="r.id"
            :ref="setMapEl(reqEls, r.id)"
            type="button"
            class="rtr-card rtr-enter w-full cursor-pointer transition-opacity duration-300"
            :class="[!narrow && layout === 'lanes' && 'max-w-56', faded(r.to) && 'opacity-40']"
            :data-rtr-item="`req:${r.id}`"
            :tabindex="tabIndex(`req:${r.id}`)"
            :aria-label="reqLabel(r)"
            aria-haspopup="dialog"
            :aria-expanded="openId === r.id"
            @click="openReq(r, $event)"
            @focus="activeKey = `req:${r.id}`"
          >
            <span class="rtr-head">
              <span class="rtr-icon">
                <UIcon :name="r.icon ?? (r.channel ? CHANNEL[r.channel].icon : 'i-lucide-inbox')" class="rtr-chan size-[13px]" />
              </span>
              <span class="rtr-names">
                <span class="rtr-name" :title="r.title" dir="auto">{{ r.title }}</span>
                <span v-if="fromLine(r)" class="rtr-sub" :title="fromLine(r)">{{ fromLine(r) }}</span>
              </span>
              <span :key="r.status" class="rtr-badge" :class="[STATUS[r.status].cls, r.status === 'routing' && 'pl-1']">
                <span v-if="r.status === 'routing'" class="rtr-spin size-4"><svg class="size-full" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.15" /><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" pathLength="100" stroke-dasharray="25 100" transform="rotate(-90 12 12)" /></svg></span>
                {{ STATUS[r.status].label }}
              </span>
            </span>
            <span v-if="r.preview" class="rtr-text" :title="r.preview" dir="auto"><GlintText v-if="r.status === 'routing'" class="rtr-shimmer">{{ r.preview }}</GlintText><template v-else>{{ r.preview }}</template></span>
            <span class="rtr-foot"><span class="truncate">{{ footLine(r) }}</span></span>
          </button>
          <p
            v-if="!narrow && layout === 'lanes' && !shownRequests.length"
            ref="emptyEl"
            class="rtr-empty m-0 grid h-24 w-full max-w-56 place-items-center rounded-lg text-xs leading-4 text-[var(--rtr-mute)]"
          >
            {{ emptyText }}
          </p>
        </div>

        <!-- Router -->
        <div class="relative grid" :class="!narrow && layout === 'lanes' && 'justify-items-center'">
          <button
            ref="routerEl"
            type="button"
            class="rtr-card rtr-rise w-full cursor-default"
            :class="!narrow && layout !== 'columns' && 'max-w-56'"
            data-rtr-item="router"
            :tabindex="tabIndex('router')"
            :aria-label="`${router.name}${router.model ? `, ${router.model}` : ''}: ${routing ? `routing ${routing.title}` : 'idle'}`"
            @focus="activeKey = 'router'"
          >
            <span v-if="glow.router" :key="glow.router" class="rtr-glow" :style="{ '--rtr-c': routerColor }" />
            <span class="rtr-head">
              <span class="rtr-icon">
                <UIcon v-if="router.logo" :name="router.logo" class="size-[13px]" />
                <PixelMark v-else v-bind="MARK" :cells="router.mark ?? '111000111'" :color="tint(routerColor)" :twinkle="!!routing" />
              </span>
              <span class="rtr-names">
                <span class="rtr-name">{{ router.name }}</span>
                <span v-if="router.model" class="rtr-sub">
                  <UIcon v-if="router.modelIcon" :name="router.modelIcon" class="size-2.5 shrink-0" :class="router.modelIconClass" />
                  <span class="truncate">{{ router.model }}</span>
                </span>
              </span>
              <span class="rtr-badge pl-1" :class="routing ? STATUS.routing.cls : 'bg-[var(--rtr-chip)] text-[var(--rtr-tx)]'">
                <span v-if="routing" class="rtr-spin size-4"><svg class="size-full" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.15" /><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" pathLength="100" stroke-dasharray="25 100" transform="rotate(-90 12 12)" /></svg></span>
                <UIcon v-else name="i-lucide-circle-dashed" class="rtr-idle size-3" />
                {{ routing ? 'Routing' : 'Idle' }}
              </span>
            </span>
            <span class="rtr-text" dir="auto">
              <GlintText v-if="routing" class="rtr-shimmer">Reading “{{ routing.title }}”</GlintText>
              <template v-else>{{ router.activity ?? 'Waiting for requests' }}</template>
            </span>
            <span class="rtr-bar">
              <span class="rtr-track">
                <i class="rtr-fill" :style="{ translate: `${pct((routerFocus?.confidence ?? 0) - 1)} 0`, background: `color-mix(in srgb, ${routerColor} 85%, transparent)` }" />
              </span>
              {{ pct(routerFocus?.confidence) }} sure
            </span>
            <span class="rtr-foot">
              <UIcon name="i-lucide-corner-down-right" class="rtr-last size-[11px] shrink-0" />
              <span class="truncate">{{ routerFocus?.title ?? 'Nothing routed yet' }}</span>
            </span>
          </button>
          <!-- People get a line out of the router's side -->
          <span
            v-if="humans.length && !narrow && layout === 'lanes'"
            ref="humanEl"
            class="rtr-pill absolute top-1/2 -translate-y-1/2"
            :class="faded(humans[0]?.id) && 'opacity-40'"
            style="left: calc(50% + 7rem + 44px)"
          >
            <span v-if="glow.human" :key="glow.human" class="rtr-flash absolute inset-0 rounded-md" />
            <span class="relative">Human</span>
            <span class="relative grid transition-all duration-300" :class="humanWaiting ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'">
              <span class="overflow-hidden"><span class="block pl-[5px] font-semibold tabular-nums">{{ humanWaiting }}</span></span>
            </span>
          </span>
        </div>

        <!-- Agents -->
        <div
          class="grid gap-x-3 gap-y-2.5"
          :class="narrow ? 'pl-10' : ''"
          :style="!narrow && layout === 'lanes' ? { gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))` } : undefined"
        >
          <div v-for="a in cards" :key="a.id" class="grid min-w-0 content-start gap-2.5 transition-opacity duration-300" :class="faded(a.id) && 'opacity-35'">
            <button
              :ref="setMapEl(agentEls, a.id)"
              type="button"
              class="rtr-card rtr-rise w-full cursor-pointer"
              :data-rtr-item="`agent:${a.id}`"
              :tabindex="tabIndex(`agent:${a.id}`)"
              :aria-label="agentLabel(a)"
              :aria-pressed="spot === a.id"
              @click="toggleSpot(a.id)"
              @focus="activeKey = `agent:${a.id}`"
            >
              <span v-if="glow[a.id]" :key="glow[a.id]" class="rtr-glow" :style="{ '--rtr-c': a.color }" />
              <span class="rtr-head">
                <span class="rtr-icon">
                  <UIcon v-if="a.logo" :name="a.logo" class="size-[13px]" />
                  <PixelMark v-else v-bind="MARK" :cells="a.mark ?? filledPattern(a.id)" :color="tint(a.color)" :twinkle="a.status === 'active'" />
                </span>
                <span class="rtr-names">
                  <span class="rtr-name">{{ a.name }}</span>
                  <span v-if="a.model" class="rtr-sub">
                    <UIcon v-if="a.modelIcon" :name="a.modelIcon" class="size-2.5 shrink-0" :class="a.modelIconClass" />
                    <span class="truncate">{{ a.model }}</span>
                  </span>
                </span>
                <span
                  class="grid size-[18px] shrink-0 place-items-center self-center rounded"
                  :class="a.status === 'active' ? 'bg-[var(--rtr-blue-bg)] text-[var(--rtr-blue)]' : 'bg-[var(--rtr-chip)] text-[var(--rtr-tx)]'"
                >
                  <span v-if="a.status === 'active'" class="rtr-spin size-[16.8px]"><svg class="size-full" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.15" /><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" pathLength="100" stroke-dasharray="25 100" transform="rotate(-90 12 12)" /></svg></span>
                  <UIcon v-else name="i-lucide-circle-dashed" class="rtr-idle size-3" />
                </span>
              </span>
              <span class="rtr-text" dir="auto"><GlintText v-if="a.status === 'active'" class="rtr-shimmer">{{ a.activity ?? 'Working' }}</GlintText><template v-else>{{ a.activity ?? 'Waiting for work' }}</template></span>
              <span class="rtr-bar">
                <span class="rtr-track">
                  <i class="rtr-fill" :style="{ translate: `${pct(Math.max(0.04, a.load ?? 0) - 1)} 0`, background: `color-mix(in srgb, ${a.color} 85%, transparent)` }" />
                </span>
                {{ a.queue ?? queueOf(a.id).length }} in queue
              </span>
              <span class="rtr-foot">
                <UIcon name="i-lucide-corner-down-right" class="rtr-last size-[11px] shrink-0" />
                <span class="truncate">{{ latestFor(a.id)?.title ?? 'Nothing yet' }}</span>
              </span>
            </button>

            <!-- Task queue -->
            <div v-if="layout === 'lanes'" class="overflow-hidden rounded-[14px] bg-[var(--rtr-tray)] p-1" :class="!narrow && 'rtr-tray h-[204px]'">
              <p class="m-0 flex h-7 items-center justify-between gap-2 pr-[5px] pl-2 text-[11.5px] leading-5 font-medium text-[var(--rtr-mute)]">
                Task queue
                <span class="grid h-[18px] min-w-[18px] place-items-center rounded-md bg-[var(--rtr-chip)] px-[5px] text-[11px] leading-[11px] font-medium text-[var(--rtr-tx)] tabular-nums">{{ queueOf(a.id).length }}</span>
              </p>
              <TransitionGroup tag="ul" name="rtr-q" appear class="relative m-0 grid list-none gap-1 p-0">
                <li v-for="q in queueOf(a.id)" :key="q.id">
                  <button
                    type="button"
                    class="rtr-item grid w-full cursor-pointer gap-[3px] rounded-[10px] px-2.5 py-2 text-left"
                    :data-rtr-item="`q:${q.id}`"
                    :tabindex="tabIndex(`q:${q.id}`)"
                    :aria-label="reqLabel(q)"
                    aria-haspopup="dialog"
                    :aria-expanded="openId === q.id"
                    @click="openReq(q, $event)"
                    @focus="activeKey = `q:${q.id}`"
                  >
                    <span class="block truncate text-xs leading-4 font-[450] text-[var(--rtr-strong)]" dir="auto">{{ q.title }}</span>
                    <span class="flex h-[15px] items-center gap-[5px] text-[11px] leading-[15px] text-[var(--rtr-mute)]">
                      <UIcon :name="q.icon ?? (q.channel ? CHANNEL[q.channel].icon : 'i-lucide-inbox')" class="rtr-chan size-3 shrink-0" />
                      <span class="min-w-0 flex-1 truncate">{{ fromLine(q) }}</span>
                      <b class="shrink-0 font-medium text-[var(--rtr-tx)] tabular-nums">{{ pct(q.confidence) }}</b>
                    </span>
                    <span v-if="q.tags?.length" class="flex gap-1 overflow-hidden pt-[3px]">
                      <span
                        v-for="t in q.tags.slice(0, 3)"
                        :key="tagLabel(t)"
                        class="shrink-0 rounded-md bg-[var(--rtr-chip)] px-1.5 text-[10.5px] leading-[18px] font-medium text-[var(--rtr-tx)]"
                        :style="tagStyle(t)"
                      >{{ tagLabel(t) }}</span>
                    </span>
                  </button>
                </li>
              </TransitionGroup>
              <p v-if="!queueOf(a.id).length" class="m-0 pt-[18px] pb-5 text-center text-xs leading-5 text-[var(--rtr-mute)]">
                No tasks yet
              </p>
            </div>
          </div>

          <span
            v-if="humans.length && (narrow || layout === 'columns')"
            ref="humanEl"
            class="rtr-pill relative w-fit"
          >
            <span v-if="glow.human" :key="glow.human" class="rtr-flash absolute inset-0 rounded-md" />
            <span class="relative">Human</span>
            <span v-if="humanWaiting" class="relative pl-[5px] font-semibold tabular-nums">{{ humanWaiting }}</span>
          </span>
        </div>
      </div>

      <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="size.w" :height="size.h" aria-hidden="true">
        <circle v-if="paths.emptyPort" :cx="paths.emptyPort[0]" :cy="paths.emptyPort[1]" r="3" fill="var(--rtr-card)" stroke="var(--rtr-faint)" stroke-width="1.5" />
        <circle v-for="(p, i) in paths.ports" :key="`p-${i}`" :cx="p[0]" :cy="p[1]" r="3" fill="var(--rtr-card)" stroke="var(--rtr-line)" stroke-width="1.5" />
      </svg>

      <!-- Why a request went where it went -->
      <div
        v-if="openRequest"
        :id="`${uid}-dialog`"
        role="dialog"
        :aria-label="openRequest.title"
        tabindex="-1"
        class="rtr-pop absolute z-20 w-[min(300px,calc(100%-1rem))] rounded-xl bg-[var(--rtr-card)] p-3 shadow-lg ring ring-default outline-none"
        :style="{ left: `${dialogPos.left}px`, top: `${dialogPos.top}px` }"
        @keydown.esc.stop="closeAll"
      >
        <div class="flex items-start gap-2">
          <div class="min-w-0 flex-1">
            <p class="m-0 font-medium text-highlighted" dir="auto">
              {{ openRequest.title }}
            </p>
            <p v-if="fromLine(openRequest)" class="m-0 text-xs text-[var(--rtr-mute)]">
              {{ fromLine(openRequest) }}
            </p>
          </div>
          <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" aria-label="Close" @click="closeAll" />
        </div>
        <p v-if="openRequest.preview" class="mt-2 mb-0 text-xs" dir="auto">
          {{ openRequest.preview }}
        </p>
        <p v-if="openRequest.reason" class="mt-2 mb-0 flex gap-1.5 text-xs text-[var(--rtr-mute)]" dir="auto">
          <UIcon name="i-lucide-sparkles" class="mt-px size-3 shrink-0 text-[var(--rtr-blue)]" />{{ openRequest.reason }}
        </p>
        <ul class="m-0 mt-3 grid list-none gap-1 p-0">
          <li v-for="a in agents" :key="a.id">
            <component
              :is="onReroute ? 'button' : 'div'"
              :type="onReroute ? 'button' : undefined"
              class="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs"
              :class="[onReroute && 'cursor-pointer hover:bg-[var(--rtr-chip)]', openRequest.to === a.id && 'bg-[var(--rtr-chip)]']"
              :aria-pressed="onReroute ? openRequest.to === a.id : undefined"
              :aria-label="onReroute ? `Send to ${a.name}${openRequest.to === a.id ? ' – sent here' : ''}` : undefined"
              @click="onReroute?.(openRequest, a.id)"
            >
              <span class="w-24 shrink-0 truncate" :class="openRequest.to === a.id ? 'font-medium text-highlighted' : 'text-[var(--rtr-mute)]'">{{ a.name }}</span>
              <span class="h-1 flex-1 overflow-hidden rounded-full bg-[var(--rtr-chip)]">
                <span class="block h-full rounded-full" :style="{ width: pct(openRequest.scores?.[a.id] ?? (openRequest.to === a.id ? openRequest.confidence : 0)), background: colorOf(a.id) }" />
              </span>
              <span class="w-8 shrink-0 text-right text-[var(--rtr-mute)] tabular-nums">{{ pct(openRequest.scores?.[a.id] ?? (openRequest.to === a.id ? openRequest.confidence : 0)) }}</span>
              <UIcon v-if="openRequest.to === a.id" name="i-lucide-check" class="size-3 shrink-0 text-success" />
              <span v-else class="size-3 shrink-0" />
            </component>
          </li>
        </ul>
      </div>
    </div>
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
  </section>
</template>

<style>
.rtr-chan { --icon-stroke: 1.6; }
.rtr-idle { --icon-stroke: 2.2; }
.rtr-last { --icon-stroke: 1.8; }
.rtr {
  --rtr-card: var(--ui-bg);
  --rtr-tray: #f4f4f5;
  --rtr-chip: rgb(0 0 0 / 0.06);
  --rtr-tx: rgb(0 0 0 / 0.61);
  --rtr-mute: rgb(0 0 0 / 0.45);
  --rtr-strong: rgb(0 0 0 / 0.9);
  --rtr-faint: rgb(0 0 0 / 0.2);
  --rtr-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --rtr-qshadow: 0 0 0 1px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.04);
  --rtr-inset: inset 0 1px 4px rgb(0 0 0 / 0.06), inset 0 0 0 1px rgb(0 0 0 / 0.05);
  --rtr-line: #80c7ff;
  --rtr-light: #2b93f0;
  --rtr-router: #0060e2;
  --rtr-blue: rgb(0 109 203 / 0.95);
  --rtr-blue-bg: rgb(0 120 230 / 0.1);
  --rtr-pill: #e4f0fa;
  --rtr-pink: #c21f78;
  --rtr-pink-bg: rgb(238 62 158 / 0.1);
  --rtr-orange: #c2620a;
  --rtr-orange-bg: rgb(234 120 20 / 0.12);
  --rtr-red: #e5484d;
  --rtr-violet: #8e4ec6;
}
.dark .rtr, [data-theme="dark"] .rtr {
  --rtr-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --rtr-tray: #161618;
  --rtr-chip: rgb(255 255 255 / 0.07);
  --rtr-tx: rgb(255 255 255 / 0.62);
  --rtr-mute: rgb(255 255 255 / 0.46);
  --rtr-strong: rgb(255 255 255 / 0.9);
  --rtr-faint: rgb(255 255 255 / 0.2);
  --rtr-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --rtr-qshadow: 0 0 0 1px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.04);
  --rtr-inset: inset 0 1px 4px rgb(0 0 0 / 0.5), inset 0 0 0 1px rgb(255 255 255 / 0.05);
  --rtr-line: #35668e;
  --rtr-light: #4fb0fe;
  --rtr-router: #4d8dff;
  --rtr-blue: #6cbcff;
  --rtr-blue-bg: rgb(79 176 254 / 0.14);
  --rtr-pill: #252e37;
  --rtr-pink: #f06db5;
  --rtr-pink-bg: rgb(240 109 181 / 0.16);
  --rtr-orange: #ffb35c;
  --rtr-orange-bg: rgb(255 179 92 / 0.14);
  --rtr-red: #ff6b61;
  --rtr-violet: #b98cf0;
}
.rtr-card {
  position: relative;
  isolation: isolate;
  display: grid;
  gap: 6px;
  padding: 10px 10px 9px;
  border-radius: 8px;
  background: var(--rtr-card);
  box-shadow: var(--rtr-shadow);
  text-align: left;
  outline: none;
}
.rtr-card:focus-visible, .rtr [data-rtr-item]:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.rtr-head { display: flex; height: 30px; align-items: flex-start; gap: 8px; min-width: 0; }
.rtr-icon { display: grid; place-items: center; align-self: center; width: 22px; height: 22px; flex-shrink: 0; border-radius: 6px; background: var(--rtr-card); box-shadow: var(--rtr-shadow); color: var(--rtr-tx); }
.rtr-names { display: grid; min-width: 0; flex: 1; }
.rtr-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; line-height: 16px; font-weight: 500; color: var(--ui-text-highlighted); }
.rtr-sub { display: flex; align-items: center; gap: 4px; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 11px; line-height: 14px; color: var(--rtr-mute); }
.rtr-badge { display: inline-flex; height: 18px; flex-shrink: 0; align-items: center; gap: 4px; border-radius: 4px; padding-inline: 6px; font-size: 11px; line-height: 16px; font-weight: 500; animation: rtr-fade 300ms cubic-bezier(0.22, 1, 0.36, 1); }
.rtr-badge.pl-1 { padding-left: 4px; }
.rtr-text { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 16px; color: var(--rtr-tx); }
.rtr-bar { display: flex; height: 14px; align-items: center; gap: 8px; white-space: nowrap; font-size: 11px; line-height: 14px; color: var(--rtr-mute); font-variant-numeric: tabular-nums; }
.rtr-track { height: 3px; flex: 1; overflow: hidden; border-radius: 2px; background: var(--rtr-chip); }
.rtr-fill { display: block; height: 100%; border-radius: 2px; transition: translate 700ms cubic-bezier(0.22, 1, 0.36, 1); }
.rtr-foot { display: flex; height: 18px; align-items: center; gap: 4px; min-width: 0; padding-top: 2px; font-size: 11px; line-height: 14px; color: var(--rtr-mute); }
.rtr-tray { mask-image: linear-gradient(to bottom, #000 72%, transparent); }
.rtr-item { background: var(--rtr-card); box-shadow: var(--rtr-qshadow); }
.rtr-empty { background: var(--rtr-tray); box-shadow: var(--rtr-inset); }
.rtr-pill { display: inline-flex; z-index: 1; height: 20px; align-items: center; border-radius: 6px; padding: 1px 7px 0; background: var(--rtr-pill); color: var(--rtr-blue); font-size: 11px; line-height: 11px; font-weight: 500; transition: opacity 300ms; }
.rtr-line { fill: none; stroke: var(--rtr-line); stroke-width: 1.5; stroke-linecap: round; stroke-dasharray: 1 1; transition: opacity 260ms ease; }
.rtr-draw { animation: rtr-draw 1000ms cubic-bezier(0.22, 1, 0.36, 1) 200ms both; }
.rtr-redraw { animation: rtr-draw 420ms cubic-bezier(0.22, 1, 0.36, 1) 90ms both; }
.rtr-light {
  stroke-dashoffset: var(--rtr-from);
  filter: drop-shadow(0 0 1.5px color-mix(in srgb, var(--rtr-light) 30%, transparent));
  animation: rtr-run linear forwards;
  animation-timing-function: cubic-bezier(0.5, 0, 0.2, 1);
}
.rtr-glow {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  background:
    linear-gradient(to bottom, rgb(255 255 255 / 0.15), rgb(255 255 255 / 0.05) 22px, transparent 44px),
    radial-gradient(70px 64px at 52% 0, color-mix(in srgb, var(--rtr-c) 35%, transparent), transparent),
    linear-gradient(to bottom, color-mix(in srgb, var(--rtr-c) 68%, transparent), color-mix(in srgb, var(--rtr-c) 32%, transparent) 22px, color-mix(in srgb, var(--rtr-c) 8%, transparent) 44px, transparent 62px);
  animation: rtr-glow 760ms forwards;
}
.rtr-flash { background: var(--rtr-light); opacity: 0; animation: rtr-flash 900ms ease-out; }
.rtr-spin { animation: rtr-spin 900ms linear infinite; }
.rtr-rise { animation: rtr-rise 500ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.rtr-enter { animation: rtr-enter 320ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.rtr-pop { animation: rtr-fade 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.rtr-shimmer { --glint-base: 0.61; --glint-edge: 15%; --glint-ms: 2s; width: 100%; color: var(--ui-text-highlighted); }
.dark .rtr-shimmer { --glint-base: 0.62; }
.rtr-q-enter-from { opacity: 0; transform: translateY(-6px) scale(0.97); }
.rtr-q-leave-to { opacity: 0; transform: scale(0.97); }
.rtr-q-enter-active { transition: opacity 220ms ease-out, transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1); }
.rtr-q-leave-active, .rtr-q-move { transition: all 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.rtr-q-leave-active { position: absolute; width: 100%; }
@keyframes rtr-rise { from { opacity: 0; transform: translateY(6px); } }
@keyframes rtr-enter { from { opacity: 0; transform: translateY(6px) scale(0.98); } }
@keyframes rtr-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes rtr-run { from { stroke-dashoffset: var(--rtr-from); } to { stroke-dashoffset: var(--rtr-to); } }
@keyframes rtr-glow { 0% { opacity: 0.55; } 40% { opacity: 1; animation-timing-function: cubic-bezier(0.2, 0.6, 0.3, 1); } 100% { opacity: 0; } }
@keyframes rtr-flash { 0% { opacity: 0; } 20% { opacity: 0.25; } 100% { opacity: 0; } }
@keyframes rtr-spin { to { transform: rotate(360deg); } }
@keyframes rtr-fade { from { opacity: 0; transform: translateY(2px); } }
@media (prefers-reduced-motion: reduce) {
  .rtr *, .rtr *::before, .rtr *::after { animation: none !important; transition: none !important; }
}
</style>
