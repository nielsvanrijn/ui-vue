<script lang="ts">
type Part = { key: string, digit: number } | { key: string, char: string }
type Roll = { pos: number, from: number, to: number }

/** "$48,240" → parts keyed from the right, so the ones column keeps its identity when the number grows */
function split(text: string): Part[] {
  const chars = Array.from(text)
  const parts: Part[] = []
  let d = 0
  let s = 0
  for (let i = chars.length - 1; i >= 0; i--) {
    const c = chars[i]!
    if (c >= '0' && c <= '9') parts.unshift({ key: `d${d++}`, digit: c.charCodeAt(0) - 48 })
    else parts.unshift({ key: `s${s++}`, char: c })
  }
  return parts
}

const mod10 = (n: number) => ((n % 10) + 10) % 10
const ease = (t: number) => 1 - (1 - t) ** 4
/** The stack holds 0–9 plus a trailing 0, so 9 → 0 rolls seamlessly */
const place = (el: HTMLElement, pos: number) => {
  el.style.transform = `translateY(${(-mod10(pos) / 11) * 100}%)`
}
const CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface NumberTickerProps {
  /** The number to show */
  value: number
  /** Intl.NumberFormat options, e.g. { style: 'currency', currency: 'USD' } */
  format?: Intl.NumberFormatOptions
  /** Locale for formatting, e.g. "en-US"; defaults to the browser's */
  locale?: string
  /** Length of a roll in ms */
  duration?: number
  /** Wait before the first count-in, in ms */
  delay?: number
}

const props = withDefaults(defineProps<NumberTickerProps>(), {
  format: undefined,
  locale: undefined,
  duration: 900,
  delay: 0,
})

// NaN or ∞ (no data yet, a division by zero) shows a dash instead of the raw word
const text = computed(() => (Number.isFinite(props.value) ? new Intl.NumberFormat(props.locale, props.format).format(props.value) : '–'))
const parts = computed(() => split(text.value))

const root = ref<HTMLElement>()
const started = ref(false)
const entering = ref(new Set<string>())
const rolls = new Map<string, Roll>()
const stacks = new Map<string, HTMLElement>()
let seen = new Set(parts.value.filter(p => 'digit' in p).map(p => p.key))
let prev = 0
let up = true

// Columns that show up after the first render slide in (e.g. 9,999 → 10,000)
watch(parts, (now) => {
  const keys = new Set(now.filter(p => 'digit' in p).map(p => p.key))
  const next = new Set([...entering.value].filter(k => keys.has(k)))
  for (const k of keys) if (!seen.has(k)) next.add(k)
  seen = keys
  entering.value = next
})

function setStack(key: string, el: unknown) {
  if (el instanceof HTMLElement) {
    stacks.set(key, el)
    place(el, rolls.get(key)?.pos ?? 0)
  }
  else {
    stacks.delete(key)
  }
}

let io: IntersectionObserver | undefined
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  const el = root.value
  if (!el || typeof IntersectionObserver === 'undefined') {
    started.value = true
    return
  }
  io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    io?.disconnect()
    timer = setTimeout(() => (started.value = true), props.delay)
  }, { threshold: 0.3 })
  io.observe(el)
})
onBeforeUnmount(() => {
  io?.disconnect()
  clearTimeout(timer)
})

// Roll every digit column to its new value
watch([parts, started, () => props.value, () => props.duration], (_, __, onCleanup) => {
  if (!started.value) return
  const value = props.value
  // Same value again (e.g. a format change) keeps the last direction
  if (value !== prev) up = value > prev
  prev = value
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const keys = new Set<string>()

  for (const p of parts.value) {
    if (!('digit' in p)) continue
    keys.add(p.key)
    const r = rolls.get(p.key) ?? { pos: 0, from: 0, to: 0 }
    const delta = up ? mod10(p.digit - r.pos) : -mod10(r.pos - p.digit)
    r.from = r.pos
    r.to = r.pos + delta
    if (reduce) r.pos = r.from = r.to
    rolls.set(p.key, r)
  }
  for (const k of rolls.keys()) if (!keys.has(k)) rolls.delete(k)

  const apply = () => {
    for (const [k, r] of rolls) {
      const el = stacks.get(k)
      if (el) place(el, r.pos)
    }
  }
  if (reduce) return apply()

  let raf = 0
  const t0 = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - t0) / props.duration)
    const e = ease(t)
    for (const r of rolls.values()) r.pos = r.from + (r.to - r.from) * e
    apply()
    if (t < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  onCleanup(() => cancelAnimationFrame(raf))
}, { flush: 'post' })
</script>

<template>
  <span ref="root" class="ntk" aria-live="polite">
    <span class="ntk-sr">{{ text }}</span>
    <span class="ntk-track" aria-hidden="true">
      <template v-for="p in parts" :key="p.key">
        <span v-if="'digit' in p" class="ntk-col" :data-enter="entering.has(p.key) || undefined">
          <span :ref="el => setStack(p.key, el)" class="ntk-stack">
            <span v-for="(n, i) in CELLS" :key="i" class="ntk-cell">{{ n }}</span>
          </span>
        </span>
        <span v-else class="ntk-static">{{ p.char }}</span>
      </template>
    </span>
  </span>
</template>

<style>
.ntk {
  --ntk-lh: 1.15em;
  --ntk-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  display: inline-flex;
  line-height: var(--ntk-lh);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ntk-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.ntk-track {
  display: inline-flex;
  align-items: flex-start;
  height: var(--ntk-lh);
  line-height: var(--ntk-lh);
}
.ntk-col {
  display: inline-block;
  height: var(--ntk-lh);
  overflow: hidden;
  /* Soft top and bottom edges while digits pass through */
  mask-image: linear-gradient(transparent, #000 14%, #000 86%, transparent);
}
.ntk-col[data-enter] { animation: ntk-in 450ms var(--ntk-ease) backwards; }
.ntk-stack {
  display: flex;
  flex-direction: column;
  will-change: transform;
}
.ntk-cell,
.ntk-static {
  display: block;
  height: var(--ntk-lh);
  text-align: center;
}
.ntk-static { white-space: pre; }

@keyframes ntk-in {
  from { opacity: 0; transform: translateY(-35%); }
}
@media (prefers-reduced-motion: reduce) {
  .ntk-col[data-enter] { animation: none; }
}
</style>
