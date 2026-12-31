<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull } from '../../spring'
import {
  barAt, captionAt, CYCLE, faces, glowAt, lampAt, lineAt, litAt, NODES, onlineAt, onTop, packetAt, partOf, pointAt, portOf,
  recordAt, recordHit, recordRise, ringAt, routeOf, secondsAt, SETTLED, statusAt, stayAt, stepAt, STEPS, TALL, WIDE,
} from './scene'
import type { DnsNode, DnsNodeOptions } from './scene'

const props = withDefaults(defineProps<{
  /** The name being looked up; the TLD server and the default nameserver follow from it */
  domain?: string
  /** What the nameserver answers with */
  address?: string
  /** Seconds the answer stays in the cache */
  ttl?: number
  /** Milliseconds of the full lookup */
  lookupMs?: number
  /** Milliseconds of the lookup from the cache */
  cachedMs?: number
  /** Overrides per node */
  nodes?: Partial<Record<DnsNode, DnsNodeOptions>>
  /** Pace: one cycle takes 16 seconds at 1; 0 holds still */
  speed?: number
  /** Any CSS colour; the theme's accent by default */
  accent?: string
  /** The steps with a pause button */
  controls?: boolean
  /** Title and one line about the current step */
  caption?: boolean
  /** Describes the drawing to screen readers; a sentence about the whole lookup by default */
  label?: string
}>(), {
  domain: 'app.example.com',
  address: '192.0.2.24',
  ttl: 300,
  lookupMs: 84,
  cachedMs: 1,
  nodes: () => ({}),
  speed: 1,
  accent: undefined,
  controls: true,
  caption: true,
  label: undefined,
})
/** Holds the animation. Paused from the start it shows the cached state */
const paused = defineModel<boolean>('paused', { default: false })
defineSlots<{
  /** Mark in front of a node's name */
  icon?: (props: { node: DnsNode }) => unknown
}>()

const ENDS = ['browser', 'root', 'tld', 'authoritative'] as const
const SERVERS = ['root', 'tld', 'authoritative'] as const
/** Lines of the page in the browser: start, end and place on its top face */
const LINES = [[-0.406, 0.339, -0.144], [-0.406, 0.158, -0.004], [-0.406, 0.257, 0.137], [-0.406, -0.001, 0.276]] as const
/** Pixels between a packet and its record */
const LIFT = 21
const TRAIL = 0.16

const root = useTemplateRef<HTMLElement>('root')
const stage = useTemplateRef<HTMLElement>('stage')
const chip = useTemplateRef<HTMLElement>('chip')
const packet = useTemplateRef<SVGGElement>('packet')
const trail = useTemplateRef<SVGPathElement>('trail')
const shadow = useTemplateRef<SVGEllipseElement>('shadow')
const ring = useTemplateRef<SVGPathElement[]>('ring')
const online = useTemplateRef<SVGCircleElement[]>('online')
const lines = useTemplateRef<SVGLineElement[]>('lines')
const lit = useTemplateRef<SVGPathElement[]>('lit')
const ports = useTemplateRef<SVGEllipseElement[]>('ports')
const edges = useTemplateRef<SVGPathElement[]>('edges')
const lamps = useTemplateRef<SVGCircleElement[]>('lamps')
const statuses = useTemplateRef<HTMLElement[]>('statuses')
const record = useTemplateRef<HTMLElement[]>('record')
const left = useTemplateRef<HTMLElement[]>('left')
const bars = useTemplateRef<HTMLElement[]>('bars')
const words = useTemplateRef<HTMLElement>('words')

const wide = ref(true)
const still = ref(false)
const awake = ref(true)
const over = ref<DnsNode>()

const names = computed(() => {
  const parts = props.domain.replace(/\.$/, '').split('.')
  const zone = parts.slice(-2).join('.')
  return {
    tld: `.${parts.at(-1)}`,
    zone,
    host: props.nodes.authoritative?.meta ?? `ns1.${zone}`,
    address: props.address,
    lookupMs: props.lookupMs,
    cachedMs: props.cachedMs,
  }
})
const info = computed(() => {
  const { tld, zone, host } = names.value
  const own: Record<DnsNode, DnsNodeOptions> = {
    browser: { label: 'Browser', meta: props.domain, detail: 'Needs an address before it can connect' },
    resolver: { label: 'Resolver', meta: '', detail: 'Walks the chain for you and caches the answer' },
    root: { label: 'Root server', meta: 'root zone', detail: 'Knows where every top level domain lives' },
    tld: { label: 'TLD server', meta: `${tld} registry`, detail: `Knows the nameservers for every ${tld} name` },
    authoritative: { label: 'Nameserver', meta: host, detail: `Holds the records for ${zone}` },
  }
  return NODES.map(id => ({ id, ...own[id], ...props.nodes[id] }))
})
const steps = computed(() => {
  const { tld, zone, host } = names.value
  return [
    { name: 'Ask', title: 'Ask the resolver', text: `Your browser asks the resolver for ${props.domain}. It is not in the cache yet.` },
    { name: 'Root', title: 'Root server', text: `The root server does not know the address, but points to the ${tld} servers.` },
    { name: tld, title: 'TLD server', text: `The ${tld} server points to ${host}, the nameserver for ${zone}.` },
    { name: 'Nameserver', title: 'Authoritative nameserver', text: `${host} answers with the address ${props.address}.` },
    { name: 'Answer', title: 'Answer and connect', text: `The resolver caches the answer for ${props.ttl}\u00A0s and the browser connects in ${props.lookupMs}\u00A0ms.` },
    { name: 'Cache', title: 'Answered from cache', text: `The next lookup comes straight from the cache in ${props.cachedMs}\u00A0ms, until the TTL runs out.` },
  ]
})
const story = computed(() => {
  const { tld, host } = names.value
  return props.label ?? `DNS resolution for ${props.domain}. The browser asks a resolver, which asks a root server, the ${tld} TLD server and the nameserver ${host} in turn. Each points to the next until ${host} answers ${props.address} and the browser connects in ${props.lookupMs} ms. The resolver caches the answer for ${props.ttl} seconds, so the next lookup is answered from the cache in one short hop.`
})

const layout = computed(() => wide.value ? WIDE : TALL)
const drawing = computed(() => {
  const { blocks } = layout.value
  const cache = blocks.resolver.tier!
  const { browser } = blocks
  return {
    nodes: NODES.map((id) => {
      const block = blocks[id]
      const [x, y] = portOf(block)
      const { at: [cx, cy], half, depth } = block
      return {
        id,
        port: [x, y],
        tiers: [faces(block.at, half, depth), ...(block.tier ? [faces([x, y], block.tier.half, block.tier.depth)] : [])],
        // Two grooves round the front of a server, and its light
        grooves: [1, 2].map(i => `M${cx - half} ${cy + depth * i / 3}L${cx} ${cy + half / 2 + depth * i / 3}L${cx + half * 0.62} ${cy + half * 0.19 + depth * i / 3}`).join(''),
        lamp: [cx + half * 0.8, cy + half * 0.1 + depth / 2],
      }
    }),
    routes: ENDS.map(id => ({ id, ...routeOf(layout.value, id) })),
    ring: { x: portOf(blocks.resolver)[0], y: portOf(blocks.resolver)[1], r: cache.half * 0.633 },
    page: {
      scale: browser.half / 74,
      bar: [onTop(browser.at, browser.half, -0.408, -0.343), onTop(browser.at, browser.half, 0.401, -0.343)],
      dot: onTop(browser.at, browser.half, -0.346, -0.346),
      lines: LINES.map(([from, to, v]) => [onTop(browser.at, browser.half, from, v), onTop(browser.at, browser.half, to, v)] as const),
    },
  }
})
const arcOf = (id: DnsNode) => drawing.value.routes.find(r => r.id === id)!

/** Place of a node's name, and of the line about it on hover */
function place(id: DnsNode) {
  const { blocks, width, height } = layout.value
  const { at: [x, y], half, depth, tier } = blocks[id]
  const above = id === 'browser' && !wide.value
  const top = y - Math.max(half / 2, tier ? tier.half / 2 + tier.depth : 0)
  return {
    name: { left: `${x / width * 100}%`, ...(above ? { bottom: `${(1 - (y - half / 2 - 12) / height) * 100}%` } : { top: `${(y + half / 2 + depth + 12) / height * 100}%` }) },
    tag: {
      bottom: `calc(${(1 - top / height) * 100}% + 6px)`,
      // A tag starts or ends 24px past its node, so that it stays on the stage
      ...(id === 'browser' ? { left: `calc(${x / width * 100}% - 24px)` } : id === 'resolver' ? { left: `${x / width * 100}%`, translate: '-50%' } : { right: `calc(${(1 - x / width) * 100}% - 24px)` }),
    },
  }
}
const places = computed(() => Object.fromEntries(NODES.map(id => [id, place(id)])) as Record<DnsNode, ReturnType<typeof place>>)

const step = ref(paused.value || !props.speed ? 5 : 0)

/** Moment in the cycle, and how fast it runs now. It starts with the caption in place, as the server drew it */
let t = paused.value || !props.speed ? SETTLED[5]! : 300
let rate = paused.value ? 0 : props.speed
let push = 0
let scale = 0
let stageWidth = 0
let chipWidth = 0

const written = new WeakMap<Element, Record<string, string>>()
/** Writes an attribute, a style (`--x`, `opacity`, `transform`) or the text, only when it changed */
function put(el: Element | null | undefined, key: string, value: string | number) {
  if (!el) return false
  const text = typeof value === 'number' ? String(Math.round(value * 1000) / 1000) : value
  const old = written.get(el) ?? {}
  if (old[key] === text) return false
  written.set(el, old)
  old[key] = text
  if (key === 'text') el.textContent = text
  else if (key === 'opacity' || key === 'transform') (el as HTMLElement).style[key] = text
  else el.setAttribute(key, text)
  return true
}

function paint() {
  const art = drawing.value
  NODES.forEach((id, i) => {
    const { port, edge } = glowAt(id, t)
    put(ports.value?.[i], 'opacity', port)
    put(edges.value?.[i], 'opacity', edge)
    const { text, tone, opacity } = statusAt(id, t, names.value)
    const el = statuses.value?.[i]
    put(el, 'text', text)
    put(el, 'data-tone', tone)
    put(el, 'opacity', opacity)
  })
  ENDS.forEach((id, i) => put(lit.value?.[i], 'opacity', litAt(id, t) * 0.55))
  SERVERS.forEach((id, i) => put(lamps.value?.[i], 'opacity', lampAt(id, t)))

  art.page.lines.forEach(([a, b], i) => {
    const drawn = lineAt(i, t)
    const el = lines.value?.[i]
    put(el, 'opacity', drawn > 0.001 ? 1 : 0)
    put(el, 'x2', a[0] + (b[0] - a[0]) * drawn)
    put(el, 'y2', a[1] + (b[1] - a[1]) * drawn)
  })
  put(online.value?.[0], 'opacity', onlineAt(t))

  // The TTL ring runs clockwise from the back of the cache
  const share = ringAt(t)
  const { x, y, r } = art.ring
  const turn = Math.min(share, 0.9999) * 2 * Math.PI
  put(ring.value?.[0], 'opacity', share ? 1 : 0)
  put(ring.value?.[0], 'd', `M${x} ${y - r / 2}A${r} ${r / 2} 0 ${share > 0.5 ? 1 : 0} 1 ${(x + Math.sin(turn) * r).toFixed(2)} ${(y - Math.cos(turn) * r / 2).toFixed(2)}`)

  const seconds = secondsAt(t, props.ttl)
  const card = record.value?.[0]
  put(card, 'opacity', recordAt(t))
  put(card, 'transform', `translateY(${recordRise(t).toFixed(2)}px)`)
  put(card, 'data-hit', String(recordHit(t)))
  put(left.value?.[0], 'text', seconds ? `TTL ${seconds} s` : 'Expired')
  put(left.value?.[0], 'data-expired', String(!seconds))

  movePacket()

  const now = stepAt(t)
  step.value = now
  bars.value?.forEach((el, i) => {
    // At rest a step shows its end
    put(el, 'transform', `translateX(${((still.value ? Number(i <= now) : barAt(i, t)) * 100 - 100).toFixed(2)}%)`)
    put(el, 'opacity', stayAt(t))
  })
  put(words.value, 'opacity', still.value ? 1 : captionAt(t))
}

function movePacket() {
  const now = packetAt(t)
  const seen = still.value ? 0 : now?.opacity ?? 0
  for (const el of [packet.value, trail.value, shadow.value, chip.value]) put(el, 'opacity', seen)
  if (!now || !seen) return
  const route = arcOf(now.route)
  const [x, y] = pointAt(route, now.share)
  const away = over.value && over.value !== 'resolver' && over.value !== now.route
  put(packet.value, 'transform', `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`)
  put(packet.value, 'data-kind', now.kind)
  put(packet.value?.parentElement, 'data-away', String(!!away))
  put(trail.value, 'd', now.back ? partOf(route, now.share, Math.min(1, now.share + TRAIL)) : partOf(route, Math.max(0, now.share - TRAIL), now.share))

  // The shadow slides along the floor and shrinks as the packet rises
  const [from, to] = route.floor
  const rise = 4 * now.share * (1 - now.share)
  put(shadow.value, 'transform', `translate(${(from[0] + (to[0] - from[0]) * now.share).toFixed(2)}px, ${(from[1] + (to[1] - from[1]) * now.share).toFixed(2)}px) scale(${(1 - rise * 0.5).toFixed(3)})`)

  const el = chip.value!
  put(el, 'data-kind', now.kind)
  const { tld, host, address } = names.value
  const text = now.kind === 'query' ? `A? ${props.domain}` : now.kind === 'answer' ? `A ${address}` : `NS ${now.route === 'root' ? tld : host}`
  if (put(el, 'text', text) || !chipWidth) chipWidth = el.offsetWidth
  const middle = Math.min(Math.max(x * scale, chipWidth / 2), Math.max(chipWidth / 2, stageWidth - chipWidth / 2))
  put(el, 'transform', `translate(${middle.toFixed(2)}px, ${(y * scale - LIFT).toFixed(2)}px) translate(-50%, -50%)`)
}

useTicker(stage, (ms) => {
  const dt = Math.min(ms, 64)
  const goal = paused.value ? 0 : Math.max(0, props.speed) * (over.value ? 0.7 : 1)
  ;[rate, push] = pull(rate, push, goal, 180, dt)
  if (Math.abs(goal - rate) < 0.002 && Math.abs(push) < 0.01) {
    rate = goal
    push = 0
  }
  t = (t + Math.max(0, rate) * dt) % CYCLE
  paint()
  if (!goal && !rate) awake.value = false
}, { active: () => awake.value && !still.value })

watch([paused, () => props.speed], () => (awake.value = true))
watch(over, paint)
// A new layout or new texts are drawn anew, also at rest
watch([drawing, names, () => props.ttl, still], () => {
  chipWidth = 0
  paint()
}, { flush: 'post' })

function go(to: number) {
  // Held still, a step shows just after its start, when its words have come in
  t = still.value ? SETTLED[to]! : STEPS[to]! + (paused.value || !props.speed ? 320 : 0)
  paint()
}

function key(e: KeyboardEvent, i: number) {
  const last = STEPS.length - 1
  const to = e.key === 'ArrowRight' ? Math.min(last, i + 1) : e.key === 'ArrowLeft' ? Math.max(0, i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
  if (to < 0) return
  e.preventDefault()
  if (to === i) return
  ;((e.currentTarget as HTMLElement).parentElement!.children[to] as HTMLElement).focus()
  go(to)
}

/* A finger has no hover: a tap holds the node until the next tap elsewhere */
function enter(id: DnsNode, e: PointerEvent) {
  over.value = id
  if (e.pointerType === 'touch') document.addEventListener('pointerdown', drop, true)
}
function leave(e: PointerEvent) {
  if (e.pointerType !== 'touch') over.value = undefined
}
function drop(e: PointerEvent) {
  // The tap that opened it comes by here too
  if ((e.target as Element).closest('[data-node]') && stage.value?.contains(e.target as Element)) return
  over.value = undefined
  document.removeEventListener('pointerdown', drop, true)
}
const quiet = (id: DnsNode) => !!over.value && over.value !== 'resolver' && id !== 'resolver' && id !== over.value

let sizes: ResizeObserver | undefined
let motion: MediaQueryList | undefined
function follow() {
  still.value = motion!.matches
  if (still.value) t = SETTLED[stepAt(t) || 5]!
}
function measure() {
  if (!stage.value) return
  stageWidth = stage.value.clientWidth
  wide.value = stageWidth >= 640
  scale = stageWidth / layout.value.width
  chipWidth = 0
  paint()
}
onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', follow)
  follow()
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(stage.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  motion?.removeEventListener('change', follow)
  document.removeEventListener('pointerdown', drop, true)
})

const isIcon = (icon: string) => /^i-/.test(icon)
const isPath = (icon: string) => /^m[\s\d.-]/i.test(icon)
</script>

<template>
  <figure ref="root" class="dnsr @container mx-auto grid w-full max-w-270 gap-4 tracking-[-0.005em]" :style="accent ? { '--arc-accent': accent } : undefined">
    <div ref="stage" class="dnsr-stage relative w-full" role="img" :aria-label="story">
      <svg class="absolute inset-0 size-full overflow-visible" :viewBox="`0 0 ${layout.width} ${layout.height}`" fill="none">
        <line
          v-for="r in drawing.routes"
          :key="r.id"
          class="dnsr-floor dnsr-dim"
          :data-away="quiet(r.id)"
          :x1="r.floor[0][0]"
          :y1="r.floor[0][1]"
          :x2="r.floor[1][0]"
          :y2="r.floor[1][1]"
        />
        <ellipse ref="shadow" class="dnsr-shadow" rx="6" ry="2.4" style="opacity: 0" />

        <g
          v-for="n in drawing.nodes"
          :key="n.id"
          class="dnsr-node dnsr-dim"
          :data-away="quiet(n.id)"
          :data-over="over === n.id"
          data-node
          @pointerenter="enter(n.id, $event)"
          @pointerleave="leave"
        >
          <template v-for="(f, i) in n.tiers" :key="i">
            <path class="dnsr-left" :d="f.left" />
            <path class="dnsr-right" :d="f.right" />
            <path class="dnsr-top" :d="f.top" />
          </template>
          <template v-if="n.id === 'browser'">
            <line class="dnsr-address" :x1="drawing.page.bar[0]![0]" :y1="drawing.page.bar[0]![1]" :x2="drawing.page.bar[1]![0]" :y2="drawing.page.bar[1]![1]" :stroke-width="7.5 * drawing.page.scale" />
            <g :stroke-width="4.5 * drawing.page.scale">
              <line v-for="([a, b], i) in drawing.page.lines" :key="i" class="dnsr-line" :x1="a[0]" :y1="a[1]" :x2="b[0]" :y2="b[1]" />
              <line v-for="([a], i) in drawing.page.lines" :key="i" ref="lines" class="dnsr-line dnsr-drawn" :x1="a[0]" :y1="a[1]" style="opacity: 0" />
            </g>
            <circle class="dnsr-dot" :cx="drawing.page.dot[0]" :cy="drawing.page.dot[1]" r="1.8" />
            <circle ref="online" class="dnsr-online" :cx="drawing.page.dot[0]" :cy="drawing.page.dot[1]" r="1.8" style="opacity: 0" />
          </template>
          <template v-else-if="n.id === 'resolver'">
            <ellipse class="dnsr-track" :cx="drawing.ring.x" :cy="drawing.ring.y" :rx="drawing.ring.r" :ry="drawing.ring.r / 2" />
            <path ref="ring" class="dnsr-ring" style="opacity: 0" />
          </template>
          <template v-else>
            <path class="dnsr-groove" :d="n.grooves" />
            <circle class="dnsr-lamp" :cx="n.lamp[0]" :cy="n.lamp[1]" r="2.4" />
            <circle ref="lamps" class="dnsr-glow" :cx="n.lamp[0]" :cy="n.lamp[1]" r="2.4" style="opacity: 0" />
          </template>
          <path ref="edges" class="dnsr-edge" :d="n.tiers.map(f => f.top).join('')" style="opacity: 0" />
          <ellipse ref="ports" class="dnsr-glow" :cx="n.port[0]" :cy="n.port[1]" rx="4.3" ry="2.15" style="opacity: 0" />
          <ellipse class="dnsr-port" :cx="n.port[0]" :cy="n.port[1]" rx="4.3" ry="2.15" />
        </g>

        <g v-for="r in drawing.routes" :key="r.id" class="dnsr-route dnsr-dim" :data-away="quiet(r.id)" :data-over="over === r.id || over === 'resolver'">
          <path :d="r.d" />
          <path ref="lit" class="dnsr-lit" :d="r.d" style="opacity: 0" />
        </g>

        <g class="dnsr-dim pointer-events-none">
          <path ref="trail" class="dnsr-trail" style="opacity: 0" />
          <g ref="packet" class="dnsr-packet" style="opacity: 0">
            <circle class="dnsr-shell" r="5.6" />
            <circle class="dnsr-halo" r="6.6" />
            <circle class="dnsr-core" r="3.4" />
            <circle class="dnsr-hollow" r="4.4" />
          </g>
        </g>
      </svg>

      <div
        v-for="n in info"
        :key="n.id"
        class="absolute grid w-max -translate-x-1/2 justify-items-center"
        data-node
        :style="places[n.id].name"
        @pointerenter="enter(n.id, $event)"
        @pointerleave="leave"
      >
        <span class="flex items-center gap-1.5 text-[13px]/[18.85px] font-medium text-highlighted">
          <slot name="icon" :node="n.id">
            <UIcon v-if="n.icon && isIcon(n.icon)" :name="n.icon" class="size-3.5 shrink-0" :style="{ color: n.color }" />
            <svg v-else-if="n.icon && isPath(n.icon)" class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" :style="{ color: n.color }"><path :d="n.icon" /></svg>
            <img v-else-if="n.icon" :src="n.icon" alt="" class="size-3.5 shrink-0 object-contain">
          </slot>
          {{ n.label }}
        </span>
        <span v-if="n.meta" class="font-mono text-xs/4.5 tracking-normal text-muted @min-[640px]:@max-[839px]:hidden">{{ n.meta }}</span>
        <span ref="statuses" class="dnsr-status mt-1 rounded-full border px-2 py-0.5 text-xs/4 font-medium tracking-normal whitespace-nowrap text-toned tabular-nums" style="opacity: 0" />
        <span v-if="n.id === 'resolver'" class="grid h-0 justify-items-center">
          <span ref="record" class="dnsr-record mt-2 grid h-max w-max gap-px rounded-xl border border-default bg-default px-2.5 pt-[5px] pb-1.5" style="opacity: 0">
            <span class="hidden font-mono text-xs/4.5 text-muted @min-[640px]:block">{{ domain }}</span>
            <span class="flex items-baseline justify-between gap-2 @min-[640px]:gap-3">
              <span class="font-mono text-xs/4.5 text-highlighted">A {{ address }}</span>
              <span ref="left" class="dnsr-ttl text-xs/[17.4px] font-medium tabular-nums" />
            </span>
          </span>
        </span>
      </div>

      <span ref="chip" class="dnsr-chip pointer-events-none absolute top-0 left-0 rounded-full border bg-default px-[7px] py-px font-mono text-xs/4.5 whitespace-nowrap" style="opacity: 0" />

      <span
        v-for="n in info"
        :key="n.id"
        class="dnsr-tag pointer-events-none absolute w-max max-w-44 rounded-[11px] bg-inverted px-2 py-[3px] text-xs/[15.6px] font-medium text-inverted @min-[640px]:max-w-none"
        :data-shown="over === n.id"
        :style="places[n.id].tag"
      >{{ n.detail }}</span>
    </div>

    <div v-if="controls" class="mx-auto flex w-full max-w-160 items-start gap-3">
      <button
        v-if="!still"
        type="button"
        class="dnsr-play grid size-9 shrink-0 cursor-pointer place-items-center rounded-[13px] border bg-default text-highlighted transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--arc-accent) motion-reduce:hidden"
        :aria-label="paused ? 'Play' : 'Pause'"
        :aria-pressed="paused"
        @click="paused = !paused"
      >
        <UIcon :name="paused ? 'i-lucide-play' : 'i-lucide-pause'" class="size-4" />
      </button>
      <div class="grid min-w-0 flex-1 grid-cols-6 gap-1.5" role="group" aria-label="Lookup steps">
        <button
          v-for="(s, i) in steps"
          :key="i"
          type="button"
          class="dnsr-step flex h-9 min-w-0 flex-col cursor-pointer rounded-md pt-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--arc-accent) @min-[640px]:h-11 @min-[640px]:pt-2.5"
          :class="step === i ? 'text-highlighted' : 'text-muted hover:text-highlighted'"
          :aria-label="`Step ${i + 1} of ${steps.length}: ${s.title}`"
          :aria-current="step === i ? 'step' : undefined"
          @click="go(i)"
          @keydown="key($event, i)"
        >
          <span class="dnsr-bar block h-[3px] w-full shrink-0 overflow-hidden rounded-[2px]">
            <span ref="bars" class="block size-full rounded-[2px] bg-(--arc-accent)" style="transform: translateX(-100%)" />
          </span>
          <span class="mt-2 hidden w-full truncate text-xs/[15.6px] @min-[640px]:block">{{ s.name }}</span>
        </button>
      </div>
    </div>

    <figcaption v-if="caption" ref="words" class="grid min-h-[72.8px] justify-items-center gap-0.5 text-center text-[13px]/[18.85px] @min-[640px]:min-h-[54.6px] @min-[640px]:px-4" aria-hidden="true">
      <span class="font-medium text-highlighted">{{ steps[step]!.title }}</span>
      <span class="text-balance text-toned">{{ steps[step]!.text }}</span>
    </figcaption>
  </figure>
</template>

<style>
.dnsr {
  --dnsr-top: var(--ui-bg);
  --dnsr-left: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 70%);
  --dnsr-right: var(--ui-bg-elevated);
  --dnsr-stroke: color-mix(in oklab, var(--ui-border), var(--ui-border-accented) 45%);
  --dnsr-route: color-mix(in oklab, var(--ui-border), var(--ui-border-accented) 60%);
  --dnsr-faint: color-mix(in oklab, var(--ui-bg-elevated), var(--ui-border) 50%);
  --dnsr-line: var(--ui-bg-elevated);
  --dnsr-drawn: color-mix(in oklab, var(--ui-text-muted) 83%, var(--dnsr-top));
  --dnsr-tint: 7%;
  --dnsr-rim: 18%;
}
.dark .dnsr {
  --dnsr-top: color-mix(in oklab, var(--ui-bg-elevated), var(--ui-bg-accented) 30%);
  --dnsr-left: var(--ui-bg);
  --dnsr-right: color-mix(in oklab, var(--ui-bg), black 22%);
  --dnsr-stroke: color-mix(in oklab, var(--ui-bg-accented), var(--ui-text-dimmed) 45%);
  --dnsr-route: color-mix(in oklab, var(--ui-bg-elevated), var(--ui-bg-accented) 58%);
  --dnsr-faint: var(--ui-bg-elevated);
  --dnsr-line: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 33%);
  --dnsr-drawn: color-mix(in oklab, var(--ui-text-muted) 64%, var(--dnsr-top));
  --dnsr-tint: 11%;
  --dnsr-rim: 23%;
}
/* The shape is known before the script measures the width */
.dnsr-stage { aspect-ratio: 390 / 676; }
@container (min-width: 640px) {
  .dnsr-stage { aspect-ratio: 1000 / 612; }
}

.dnsr-stage :is(path, line, ellipse, circle):not([stroke-width], .dnsr-line) { vector-effect: non-scaling-stroke; }
.dnsr-floor { stroke: var(--dnsr-faint); stroke-dasharray: 2 4; }
.dnsr-shadow { fill: var(--dnsr-stroke); fill-opacity: 0.45; }
.dnsr-left, .dnsr-right, .dnsr-top { stroke: var(--dnsr-stroke); stroke-linejoin: round; }
.dnsr-left { fill: var(--dnsr-left); }
.dnsr-right { fill: var(--dnsr-right); }
.dnsr-top { fill: var(--dnsr-top); }
.dnsr-groove { stroke: var(--dnsr-faint); }
.dnsr-port, .dnsr-lamp { stroke: var(--dnsr-stroke); }
.dnsr-lamp { fill: var(--dnsr-top); }
.dnsr-glow { fill: var(--arc-accent); }
.dnsr-edge { stroke: var(--arc-accent); stroke-linejoin: round; transition: opacity 0.18s var(--arc-ease-standard); }
.dnsr-node[data-over='true'] .dnsr-edge { opacity: 0.75 !important; }
.dnsr-address, .dnsr-line { stroke-linecap: round; }
.dnsr-address { stroke: var(--dnsr-faint); }
.dnsr-line { stroke: var(--dnsr-line); }
.dnsr-line.dnsr-drawn { stroke: var(--dnsr-drawn); }
.dnsr-dot { fill: var(--ui-text-muted); }
.dnsr-online { fill: var(--arc-success); }
.dnsr-track, .dnsr-ring { stroke-width: 2; }
.dnsr-track { stroke: var(--dnsr-faint); }
.dnsr-ring { stroke: var(--arc-accent); stroke-linecap: round; }

.dnsr-route path { stroke: var(--dnsr-route); }
.dnsr-route .dnsr-lit { stroke: var(--arc-accent); transition: opacity 0.28s var(--arc-ease-standard); }
.dnsr-route[data-over='true'] .dnsr-lit { opacity: 0.8 !important; }
.dnsr-trail { stroke: var(--arc-accent); stroke-width: 2; stroke-opacity: 0.65; stroke-linecap: round; }
.dnsr-dim { transition: opacity 0.28s var(--arc-ease-standard); }
.dnsr-dim[data-away='true'] { opacity: 0.35; }

.dnsr-packet > * { display: none; }
.dnsr-packet > .dnsr-shell { display: block; fill: var(--ui-bg); }
.dnsr-packet[data-kind='query'] > .dnsr-core,
.dnsr-packet[data-kind='answer'] > :is(.dnsr-core, .dnsr-halo),
.dnsr-packet[data-kind='referral'] > .dnsr-hollow { display: block; }
.dnsr-core { fill: var(--arc-accent); }
.dnsr-packet[data-kind='answer'] > .dnsr-core { r: 2.6px; }
.dnsr-halo { fill: color-mix(in oklab, var(--arc-accent) 38%, var(--ui-bg)); }
.dnsr-hollow { stroke: var(--arc-accent); stroke-width: 1.75; }

.dnsr-chip { border-color: var(--ui-border); color: var(--ui-text-toned); z-index: 1; }
.dnsr-chip[data-kind='answer'] { border-color: color-mix(in oklab, var(--arc-accent) 45%, var(--ui-border)); color: var(--ui-text-highlighted); }

.dnsr-status { background: var(--ui-bg-elevated); border-color: var(--ui-border-accented); }
.dnsr-status[data-tone='accent'] { --tone: var(--arc-accent); }
.dnsr-status[data-tone='success'] { --tone: var(--arc-success); }
.dnsr-status:is([data-tone='accent'], [data-tone='success']) {
  background: color-mix(in oklab, var(--tone) var(--dnsr-tint), var(--ui-bg));
  border-color: color-mix(in oklab, var(--tone) var(--dnsr-rim), var(--ui-bg));
}
.dnsr-record { transition: border-color 0.18s var(--arc-ease-standard); }
.dnsr-record[data-hit='true'] { border-color: color-mix(in oklab, var(--arc-accent) 60%, var(--ui-border)); }
.dnsr-ttl { color: var(--arc-accent); }
.dnsr-ttl[data-expired='true'] { color: var(--ui-text-muted); }

.dnsr-tag { opacity: 0; transform: translateY(4px) scale(0.96); transition: opacity 0.14s var(--arc-ease-standard), transform 0.14s var(--arc-ease-standard); z-index: 2; }
.dnsr-tag[data-shown='true'] { opacity: 1; transform: none; }

.dnsr-play { --icon-stroke: 1.5; border-color: color-mix(in oklab, var(--ui-border) 50%, var(--ui-bg)); }
.dnsr-step { transition: color 0.14s var(--arc-ease-standard); }
.dnsr-bar { background: var(--dnsr-faint); }

@media (prefers-reduced-motion: reduce) {
  .dnsr * { transition: none; }
}
</style>
