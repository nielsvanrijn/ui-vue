<script lang="ts">
export type IssuePriority = 'urgent' | 'high' | 'medium' | 'low'

export interface AgentIssue {
  id: string
  title: string
  /** Two short sentences – what happened and what the agent does about it */
  text?: string
  /** Iconify name of a small glyph for the kind of work */
  icon?: string
  /** Tint of the icon tile */
  color?: string
  /** Where the work lives */
  ref?: { kind: 'pr' | 'merged' | 'branch', label: string }
  time?: string
  priority?: IssuePriority
  /** How many users it touches */
  users?: number
  /** Size of the change */
  diff?: { add: number, del: number }
  /** The agent on it – its pixel mark comes from the id unless a 9-cell `pattern` is given */
  owner?: { id: string, name: string, color?: string, pattern?: string, working?: boolean }
}

type Style = Record<string, string | number>

// Cards behind the front one: offset, scale and opacity per depth
const DEPTH = [
  { y: 0, s: 1, o: 1 },
  { y: -10, s: 0.95, o: 0.85 },
  { y: -20, s: 0.9, o: 0.6 },
  { y: -30, s: 0.85, o: 0.35 },
]
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import IssueBody, { REF_ICON } from './IssueBody.vue'

export interface AgentIssueStackProps {
  issues: AgentIssue[]
  /** Stack – the cards behind peek out; cycle – strips above and below the open card */
  variant?: 'stack' | 'cycle'
  /** Goes on to the next issue by itself; hover, focus, a hidden tab and reduced motion pause it */
  autoPlay?: boolean
  /** How long each issue stays in front, in ms (never under 1200) */
  interval?: number
  /** Name of the carousel for screen readers */
  label?: string
}

const props = withDefaults(defineProps<AgentIssueStackProps>(), {
  variant: 'stack',
  autoPlay: true,
  interval: 3200,
  label: 'Issues',
})
const emit = defineEmits<{ change: [issue: AgentIssue, index: number] }>()

const index = ref(0)
const n = computed(() => props.issues.length)
const leaving = ref<number | null>(null)
let leaveTimer: ReturnType<typeof setTimeout> | undefined

function go(to: number) {
  if (!n.value) return
  const next = ((to % n.value) + n.value) % n.value
  if (next === index.value) return
  const forward = next === (index.value + 1) % n.value
  clearTimeout(leaveTimer)
  leaving.value = forward && props.variant === 'stack' ? index.value : null
  leaveTimer = setTimeout(() => (leaving.value = null), 280)
  index.value = next
  emit('change', props.issues[next]!, next)
}
watch(n, (len) => {
  if (index.value >= len) index.value = Math.max(0, len - 1)
})

const hovered = ref(false)
const focused = ref(false)
const hidden = ref(false)
const reduced = ref(false)
const paused = computed(() => hovered.value || focused.value)
const playing = computed(() => props.autoPlay && !paused.value && !hidden.value && !reduced.value && n.value > 1)

let timer: ReturnType<typeof setInterval> | undefined
function schedule() {
  clearInterval(timer)
  if (playing.value) timer = setInterval(() => go(index.value + 1), Math.max(1200, props.interval || 3200))
}
const onVisibility = () => (hidden.value = document.hidden)
onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('visibilitychange', onVisibility)
  watch([playing, () => props.interval], schedule, { immediate: true })
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(leaveTimer)
  document.removeEventListener('visibilitychange', onVisibility)
})

function onKey(e: KeyboardEvent) {
  const map: Record<string, () => void> = {
    ArrowRight: () => go(index.value + 1),
    ArrowDown: () => go(index.value + 1),
    ArrowLeft: () => go(index.value - 1),
    ArrowUp: () => go(index.value - 1),
    Home: () => go(0),
    End: () => go(n.value - 1),
  }
  const fn = map[e.key]
  if (!fn) return
  e.preventDefault()
  fn()
}

// Focus ring only for the keyboard
const keyboard = ref(false)

// Swipe on the front card: left goes on, right goes back
let startX: number | null = null
function down(e: PointerEvent) {
  startX = e.clientX
}
function up(e: PointerEvent) {
  if (startX == null) return
  const dx = e.clientX - startX
  startX = null
  if (Math.abs(dx) > 40) go(index.value + (dx < 0 ? 1 : -1))
}

function depth(i: number) {
  return (i - index.value + n.value) % n.value
}

function stackStyle(i: number): Style {
  // The old front card drops down and fades before it joins the back
  if (leaving.value === i) {
    return { transform: 'translateY(28px) scale(0.96)', opacity: 0, zIndex: n.value + 1, boxShadow: 'var(--ais-front-sh)', transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out' }
  }
  const d = depth(i)
  const p = DEPTH[Math.min(d, 3)]!
  return {
    transform: d ? `translateY(${p.y}px) scale(${p.s})` : 'none',
    opacity: d > 3 ? 0 : p.o,
    zIndex: n.value - d,
    boxShadow: d ? 'var(--ais-back-sh)' : 'var(--ais-front-sh)',
  }
}

// Cycle: the open card, one strip above (next) and one below (previous)
function slot(i: number) {
  const d = depth(i)
  if (d === 0) return 0
  if (d === 1) return 1
  if (d === n.value - 1 && n.value > 2) return -1
  return d === 2 ? 2 : -2
}
function cycleStyle(i: number): Style {
  const s = slot(i)
  if (s === 0) return { top: '52px', left: 0, right: 0, height: '164px', borderRadius: '14px', zIndex: 3, boxShadow: 'var(--ais-front-sh)' }
  const top = { 1: 0, 2: -22, '-1': 224, '-2': 246 }[s]!
  const inset = Math.abs(s) === 1 ? '14px' : '24px'
  return { top: `${top}px`, left: inset, right: inset, height: '44px', borderRadius: '11px', zIndex: Math.abs(s) === 1 ? 2 : 1, opacity: Math.abs(s) === 1 ? 1 : 0, boxShadow: 'var(--ais-back-sh)' }
}
</script>

<template>
  <section
    class="ais relative mx-auto w-full max-w-90 text-[13px] leading-5 tracking-[-0.15px] text-(--ais-text)"
    :data-variant="variant"
    aria-roledescription="carousel"
    :aria-label="label"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
  >
    <div
      class="relative rounded-2xl outline-none"
      :class="keyboard && 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary'"
      tabindex="0"
      :aria-live="paused ? 'polite' : 'off'"
      @keydown="keyboard = true; onKey($event)"
      @pointerdown="keyboard = false"
      @focus="focused = true"
      @blur="focused = false"
    >
      <!-- Stack: the cards behind sit a little higher, smaller and fainter -->
      <div v-if="variant === 'stack'" class="relative h-[194px]">
        <article
          v-for="(issue, i) in issues"
          :key="issue.id"
          class="ais-card absolute inset-x-0 top-[30px] h-[164px] origin-top rounded-[14px] bg-(--ais-card)"
          :style="stackStyle(i)"
          role="group"
          aria-roledescription="slide"
          :aria-label="`${i + 1} of ${n}: ${issue.title}`"
          :aria-hidden="depth(i) !== 0 || undefined"
          :inert="depth(i) !== 0 || undefined"
          @pointerdown="depth(i) === 0 && down($event)"
          @pointerup="depth(i) === 0 && up($event)"
        >
          <IssueBody :issue="issue" class="ais-fade" :class="depth(i) !== 0 && leaving !== i && 'opacity-0'" />
        </article>
      </div>

      <!-- Cycle: the open card grows out of the strip above and folds into the strip below -->
      <div v-else class="relative h-[268px]">
        <article
          v-for="(issue, i) in issues"
          :key="issue.id"
          class="ais-slot absolute overflow-hidden bg-(--ais-card)"
          :class="Math.abs(slot(i)) === 1 && 'cursor-pointer'"
          :style="cycleStyle(i)"
          role="group"
          aria-roledescription="slide"
          :aria-label="`${i + 1} of ${n}: ${issue.title}`"
          :aria-hidden="slot(i) !== 0 || undefined"
          @click="Math.abs(slot(i)) === 1 && go(index + slot(i))"
          @pointerdown="slot(i) === 0 && down($event)"
          @pointerup="slot(i) === 0 && up($event)"
        >
          <div class="ais-fade absolute inset-x-0 top-0 flex h-11 items-center gap-2 pr-3 pl-[9px]" :class="slot(i) === 0 && 'opacity-0'">
            <span class="ais-tile grid size-[26px] shrink-0 place-items-center rounded-[7px]" :style="{ '--ais-tint': issue.color ?? 'currentColor' }">
              <UIcon :name="issue.icon ?? 'i-lucide-circle-dot'" class="size-[15px]" />
            </span>
            <span class="min-w-0 flex-auto truncate text-xs font-medium text-(--ais-strip)">{{ issue.title }}</span>
            <span v-if="issue.ref" class="flex min-w-0 items-center gap-1 text-xs font-medium text-(--ais-dim)">
              <UIcon :name="REF_ICON[issue.ref.kind]" class="size-3.5 shrink-0" />
              <span class="truncate">{{ issue.ref.label }}</span>
            </span>
          </div>
          <IssueBody :issue="issue" class="ais-fade absolute inset-x-0 top-0 h-[164px] w-full" :class="slot(i) !== 0 && 'opacity-0'" :inert="slot(i) !== 0 || undefined" />
        </article>
      </div>
    </div>

    <nav v-if="variant === 'stack' && n > 1" class="mt-3.5 flex items-center justify-center gap-2">
      <button type="button" aria-label="Previous issue" class="ais-nav" @click="go(index - 1)">
        <UIcon name="i-lucide-chevron-left" class="size-4" />
      </button>
      <span class="w-11 text-center text-xs tabular-nums text-(--ais-dim)">{{ index + 1 }} / {{ n }}</span>
      <button type="button" aria-label="Next issue" class="ais-nav" @click="go(index + 1)">
        <UIcon name="i-lucide-chevron-right" class="size-4" />
      </button>
    </nav>
  </section>
</template>

<style>
.ais {
  --ais-card: #fff;
  --ais-text: rgb(0 0 0 / 0.61);
  --ais-dim: rgb(0 0 0 / 0.45);
  --ais-strong: #000;
  --ais-strip: rgb(0 0 0 / 0.88);
  --ais-bar: rgb(0 0 0 / 0.62);
  --ais-urgent: #ff6a4d;
  --ais-tile-a: 12%;
  --ais-front-sh: 0 0 0 0.5px rgb(0 0 0 / 0.07), 0 10px 28px -12px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  --ais-back-sh: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .ais {
  --ais-card: #1c1c1e;
  --ais-text: rgb(255 255 255 / 0.62);
  --ais-dim: rgb(255 255 255 / 0.45);
  --ais-strong: #fff;
  --ais-strip: rgb(255 255 255 / 0.9);
  --ais-bar: rgb(255 255 255 / 0.7);
  --ais-tile-a: 20%;
  --ais-front-sh: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 10px 28px -12px rgb(0 0 0 / 0.7);
  --ais-back-sh: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
}
.ais-tile {
  color: var(--ais-tint);
  background: color-mix(in srgb, var(--ais-tint) var(--ais-tile-a), transparent);
}
.ais-card {
  transition: transform 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease;
  touch-action: pan-y;
}
.ais-slot {
  transition-property: top, left, right, height, border-radius, opacity, box-shadow;
  transition-duration: 400ms;
  transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  touch-action: pan-y;
}
.ais-fade {
  transition: opacity 250ms ease;
}
.ais-nav {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--ais-card);
  box-shadow: var(--ais-back-sh);
  color: var(--ais-text);
  cursor: pointer;
  outline: none;
}
.ais-nav:hover {
  color: var(--ais-strong);
}
.ais-nav:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .ais *,
  .ais *::before {
    animation: none !important;
    transition: none !important;
  }
}
</style>
