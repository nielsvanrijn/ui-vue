<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull } from '../../spring'
import { between, LANE, lineOf, pointAt, readAt } from './toc'
import type { Article, Line, TocProgressItem } from './toc'

const props = withDefaults(defineProps<{
  /** Headings in document order */
  items: TocProgressItem[]
  /** Element that scrolls the article; by default the nearest scrolling ancestor of the first heading, or the page */
  scrollContainer?: HTMLElement | null
  /** Pixels from the top of the scroll view at which a heading counts as reached, and to which a jump scrolls */
  offset?: number
  /** The current heading, controlled; the line follows the scroll either way */
  activeId?: string
  /** Minutes for the whole article; an estimate at 230 words a minute by default */
  readingTime?: number
  /** Heading above the list and name of the navigation; empty hides it */
  title?: string
  showTimeLeft?: boolean
  /** Name of the navigation when `title` is empty */
  label?: string
}>(), {
  scrollContainer: undefined,
  offset: 96,
  activeId: undefined,
  readingTime: undefined,
  title: 'On this page',
  showTimeLeft: true,
  label: 'On this page',
})
const emit = defineEmits<{
  /** The marker reached another heading */
  'update:activeId': [id: string]
  /** A heading in the list was chosen, before the scroll starts */
  'navigate': [id: string]
}>()

/** Spring of the reading position */
const STIFFNESS = 490
const WORDS_A_MINUTE = 230

const id = useId()
const root = useTemplateRef<HTMLElement>('root')
const list = useTemplateRef<HTMLElement>('list')
const fill = useTemplateRef<SVGPathElement>('fill')
const marker = useTemplateRef<SVGCircleElement>('marker')
const hole = useTemplateRef<SVGCircleElement>('hole')

const line = shallowRef<Line>()
const reached = ref(0)
const minutes = ref<number>()
const moving = ref(false)

const current = computed(() => {
  const given = props.activeId === undefined ? -1 : props.items.findIndex(item => item.id === props.activeId)
  return given < 0 ? reached.value : given
})
const timeLeft = computed(() => minutes.value === undefined ? undefined : minutes.value ? `${minutes.value} min left` : 'Finished')

let scroller: HTMLElement | undefined
let listening: HTMLElement | Window | undefined
let article: Article = { tops: [], view: 0, max: 0, offset: 0 }
let words = 0
let counted = -1
let reduced: MediaQueryList | undefined

let position = 0
let speed = 0
let goal = 0
/** A chosen heading that stays current although the scroll ends past it */
let chosen: { index: number, scroll: number, there: boolean } | undefined

const scrollTop = () => scroller ? scroller.scrollTop : window.scrollY
const scrolls = (el: Element) => /auto|scroll|overlay/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight

function findScroller(heading?: Element | null) {
  if (props.scrollContainer) return props.scrollContainer
  for (let el = heading?.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (scrolls(el)) return el
  }
}

const observed = new Set<Element>()
let sizes: ResizeObserver | undefined
function observe(el: Element | null | undefined) {
  if (!el || observed.has(el)) return
  observed.add(el)
  sizes?.observe(el)
}

/** What ends a jump halfway; without `scrollend` any sign of the reader taking over has to do */
const ends = () => 'onscrollend' in window ? ['scrollend'] : ['wheel', 'touchmove', 'pointerdown']
function listen(to?: HTMLElement | Window) {
  if (to === listening) return
  listening?.removeEventListener('scroll', follow)
  for (const name of ends()) listening?.removeEventListener(name, interrupt)
  listening = to
  to?.addEventListener('scroll', follow, { passive: true })
  for (const name of ends()) to?.addEventListener(name, interrupt, { passive: true })
}

/** The only place that reads layout: on mount and when something resizes */
function measure() {
  if (!list.value) return
  const rows = [...list.value.children] as HTMLElement[]
  line.value = lineOf(rows.map((el, i) => ({ level: props.items[i]?.level ?? 1, top: el.offsetTop, height: el.offsetHeight })))

  const headings = props.items.map(item => document.getElementById(item.id))
  const first = headings.find(Boolean)
  scroller = findScroller(first)
  listen(scroller ?? window)
  observe(scroller ?? document.body)
  if (scroller) for (const el of scroller.children) observe(el)

  const box = scroller ?? document.documentElement
  const origin = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop - scroller.scrollTop : -window.scrollY
  let last = 0
  const tops = headings.map(el => (last = Math.max(last, el ? el.getBoundingClientRect().top - origin : last)))
  const view = scroller ? scroller.clientHeight : window.innerHeight
  article = { tops: [...tops, Math.max(last, box.scrollHeight)], view, max: box.scrollHeight - view, offset: props.offset }

  if (props.readingTime === undefined && counted !== box.scrollHeight) {
    counted = box.scrollHeight
    const text = scroller ?? first?.closest<HTMLElement>('article, main') ?? document.body
    words = text.innerText.trim().split(/\s+/).length
  }
  if (chosen?.there) chosen.scroll = scrollTop()
  aim()
  // A resize moves the line along at once
  arrive()
}

function aim() {
  goal = readAt(article, scrollTop())
  if (chosen) goal = Math.min(goal, chosen.index)
  if (chosen && article.max <= 0) goal = chosen.index
}

function follow() {
  if (chosen) {
    const there = Math.abs(scrollTop() - chosen.scroll) <= 1
    if (there) chosen.there = true
    else if (chosen.there) chosen = undefined
  }
  aim()
  if (reduced?.matches || !onScreen.value) arrive()
  else moving.value = true
}

function interrupt() {
  if (!chosen || chosen.there || Math.abs(scrollTop() - chosen.scroll) <= 1) return
  chosen = undefined
  follow()
}

function arrive() {
  position = goal
  speed = 0
  moving.value = false
  paint()
}

function paint() {
  const shape = line.value
  if (!shape?.points.length) return
  const length = between(shape.stops, position)
  const [x, y] = pointAt(shape, length)
  const at = `translate(${x.toFixed(2)} ${y.toFixed(2)})`
  fill.value?.setAttribute('stroke-dasharray', `${length.toFixed(2)} 100000`)
  fill.value?.style.setProperty('opacity', length > 0.05 ? '1' : '0')
  marker.value?.setAttribute('transform', at)
  hole.value?.setAttribute('transform', at)

  const { tops } = article
  const n = props.items.length
  const now = Math.max(0, Math.min(n - 1, Math.floor(position + 0.01)))
  if (now !== reached.value) {
    reached.value = now
    emit('update:activeId', props.items[now]!.id)
  }
  const from = tops[0] ?? 0
  const share = tops[n]! > from ? (between(tops, position) - from) / (tops[n]! - from) : 0
  minutes.value = n && position > n - 0.01 ? 0 : Math.max(1, Math.ceil((props.readingTime ?? words / WORDS_A_MINUTE) * (1 - share) - 0.001))
}

const onScreen = useTicker(root, (ms) => {
  ;[position, speed] = pull(position, speed, goal, STIFFNESS, Math.min(ms, 64))
  if (Math.abs(goal - position) < 0.0005 && Math.abs(speed) < 0.005) arrive()
  else paint()
}, { active: moving })
// Out of view nothing moves, but the current heading stays right
watch(onScreen, on => !on && moving.value && arrive())

function choose(e: MouseEvent, index: number) {
  const item = props.items[index]!
  const heading = document.getElementById(item.id)
  if (!heading || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  emit('navigate', item.id)
  const scroll = Math.max(0, Math.min(article.max, Math.ceil(article.tops[index]! - props.offset)))
  chosen = { index, scroll, there: false }
  // Only a heading that the scroll ends past needs holding
  if (article.max > 0 && (index === props.items.length - 1 || readAt(article, scroll) < index + 1)) chosen = undefined
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
  heading.focus({ preventScroll: true })
  ;(scroller ?? window).scrollTo({ top: scroll, behavior: reduced?.matches ? 'instant' : 'smooth' })
  follow()
}

function move(e: KeyboardEvent) {
  const links = [...list.value!.querySelectorAll('a')]
  const at = links.indexOf(e.target as HTMLAnchorElement)
  const last = links.length - 1
  const to = { ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last }[e.key]
  if (to === undefined || at < 0 || e.metaKey || e.ctrlKey || e.altKey) return
  e.preventDefault()
  links[to]!.focus()
}

onMounted(() => {
  reduced = matchMedia('(prefers-reduced-motion: reduce)')
  sizes = new ResizeObserver(measure)
  observe(list.value)
  window.addEventListener('resize', measure)
  measure()
})
watch([() => props.items, () => props.scrollContainer, () => props.offset, () => props.readingTime], () => {
  counted = -1
  measure()
}, { flush: 'post', deep: 1 })
watch(line, paint, { flush: 'post' })
onBeforeUnmount(() => {
  sizes?.disconnect()
  listen()
  window.removeEventListener('resize', measure)
})
</script>

<template>
  <nav ref="root" class="arc-toc grid gap-2.5" :aria-labelledby="title ? `${id}-title` : undefined" :aria-label="title ? undefined : label">
    <div v-if="title || showTimeLeft" class="flex items-center justify-between gap-3 pl-0.5">
      <p v-if="title" :id="`${id}-title`" class="min-w-0 text-[13px]/[18.85px] font-medium tracking-[-0.005em] text-highlighted">
        {{ title }}
      </p>
      <span v-if="showTimeLeft" class="ml-auto grid shrink-0 justify-items-end text-xs/[17.4px] tracking-[-0.005em] whitespace-nowrap tabular-nums">
        <Transition name="arc-toc-roll">
          <span v-if="timeLeft" :key="timeLeft" class="col-start-1 row-start-1 flex items-center gap-1" :class="minutes ? 'text-muted' : 'text-toned'">
            <UIcon v-if="!minutes" name="i-hugeicons-tick-02" class="arc-toc-done size-3.5" />
            {{ timeLeft }}
          </span>
        </Transition>
      </span>
    </div>

    <div class="relative">
      <svg v-if="line?.points.length" class="pointer-events-none absolute top-0 left-0 z-1 overflow-visible" width="40" :height="line.height" fill="none" aria-hidden="true">
        <mask :id="`${id}-hole`" maskUnits="userSpaceOnUse" x="-8" y="-8" width="56" :height="line.height + 16">
          <rect x="-8" y="-8" width="56" :height="line.height + 16" fill="#fff" />
          <circle ref="hole" r="5.5" fill="#000" />
        </mask>
        <g :mask="`url(#${id}-hole)`">
          <path class="arc-toc-track" :d="line.d" />
          <path ref="fill" class="arc-toc-fill" :d="line.d" style="opacity: 0" />
        </g>
        <circle ref="marker" class="arc-toc-marker" r="3.5" />
      </svg>
      <ol ref="list" class="relative" @keydown="move">
        <li v-for="(item, i) in items" :key="item.id">
          <a
            :href="`#${item.id}`"
            class="arc-toc-link block rounded-[10px] py-1 pr-2 text-[13px]/[18.85px] tracking-[-0.005em] wrap-break-word focus-visible:outline-2 focus-visible:outline-offset-2"
            :style="{ paddingLeft: `${22 + ((item.level ?? 1) - 1) * LANE}px` }"
            :data-state="i === current ? 'current' : i < current ? 'read' : 'ahead'"
            :aria-current="i === current ? 'location' : undefined"
            @click="choose($event, i)"
          >{{ item.label }}</a>
        </li>
      </ol>
    </div>
  </nav>
</template>

<style>
.arc-toc {
  --arc-toc-track: var(--ui-border);
}
.dark .arc-toc {
  --arc-toc-track: color-mix(in oklab, var(--ui-border), var(--ui-border-accented) 60%);
}
.arc-toc-track { stroke: var(--arc-toc-track); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
.arc-toc-fill { stroke: var(--toc-accent, var(--arc-accent)); stroke-width: 2; stroke-linejoin: round; }
.arc-toc-marker { fill: var(--toc-accent, var(--arc-accent)); }

.arc-toc-link { color: var(--ui-text-muted); transition: color 0.18s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard); }
.arc-toc-link[data-state='read'] { color: var(--ui-text-toned); }
.arc-toc-link:hover { color: var(--ui-text-highlighted); }
.arc-toc-link[data-state='current'] { color: var(--toc-accent, var(--arc-link)); font-weight: 500; }
.arc-toc-link:focus-visible { background: color-mix(in oklab, var(--ui-text-highlighted) 4.5%, transparent); outline-color: color-mix(in oklab, var(--toc-accent, var(--arc-link)) 72%, transparent); }

.arc-toc-done { --icon-stroke: 1.6; color: var(--arc-success); }
.arc-toc-roll-enter-active, .arc-toc-roll-leave-active { transition: opacity 0.18s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring), filter 0.18s var(--arc-ease-standard); }
.arc-toc-roll-enter-from { opacity: 0; filter: blur(3px); transform: translateY(70%); }
.arc-toc-roll-leave-to { opacity: 0; filter: blur(3px); transform: translateY(-70%); }

@media (prefers-reduced-motion: reduce) {
  .arc-toc-link { transition: none; }
  .arc-toc-roll-enter-from, .arc-toc-roll-leave-to { filter: none; transform: none; }
}
</style>
