<script lang="ts">
type KeyDef = { id: string, label: string, x: number, y: number, w: number, h: number, cls?: string }

// German Mac layout in scene units (the frame is 2200 × 1200, the board 1575 × 634)
function row(y: number, x: number, ids: string[], w = 96, h = 96): KeyDef[] {
  return ids.map((id, i) => ({ id, label: id, x: x + i * (w + 10), y, w, h }))
}

const KEYS: KeyDef[] = [
  { id: 'Escape', label: 'esc', x: 24, y: 24, w: 149, h: 56, cls: 'ui-gk-key--mod ui-gk-key--sm' },
  ...Array.from({ length: 12 }, (_, i) => ({ id: `F${i + 1}`, label: `F${i + 1}`, x: 183 + i * 106, y: 24, w: 96, h: 56, cls: 'ui-gk-key--fkey' })),
  { id: 'TouchID', label: '', x: 1455, y: 24, w: 96, h: 56, cls: 'ui-gk-key--touchid' },
  ...row(90, 24, ['^', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'ß', '´']),
  { id: 'Backspace', label: '⌫', x: 1402, y: 90, w: 149, h: 96, cls: 'ui-gk-key--mod' },
  { id: 'Tab', label: '⇥', x: 24, y: 196, w: 149, h: 96, cls: 'ui-gk-key--mod' },
  ...row(196, 183, ['q', 'w', 'e', 'r', 't', 'z', 'u', 'i', 'o', 'p', 'ü', '+']),
  { id: 'Enter', label: '↩', x: 1455, y: 196, w: 96, h: 202, cls: 'ui-gk-key--mod' },
  { id: 'CapsLock', label: '⇪', x: 24, y: 302, w: 149, h: 96, cls: 'ui-gk-key--mod' },
  ...row(302, 183, ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ö', 'ä', '#']),
  { id: 'ShiftLeft', label: '⇧', x: 24, y: 408, w: 122.5, h: 96, cls: 'ui-gk-key--mod' },
  ...row(408, 156.5, ['<', 'y', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-']),
  { id: 'ShiftRight', label: '⇧', x: 1322.5, y: 408, w: 228.5, h: 96, cls: 'ui-gk-key--mod' },
  { id: 'Fn', label: 'fn', x: 24, y: 514, w: 96, h: 96, cls: 'ui-gk-key--mod ui-gk-key--sm' },
  { id: 'ControlLeft', label: '⌃', x: 130, y: 514, w: 96, h: 96, cls: 'ui-gk-key--mod' },
  { id: 'AltLeft', label: '⌥', x: 236, y: 514, w: 96, h: 96, cls: 'ui-gk-key--mod' },
  { id: 'MetaLeft', label: '⌘', x: 342, y: 514, w: 122.5, h: 96, cls: 'ui-gk-key--mod' },
  { id: 'Space', label: '', x: 474.5, y: 514, w: 520, h: 96 },
  { id: 'MetaRight', label: '⌘', x: 1004.5, y: 514, w: 122.5, h: 96, cls: 'ui-gk-key--mod' },
  { id: 'AltRight', label: '⌥', x: 1137, y: 514, w: 96, h: 96, cls: 'ui-gk-key--mod' },
  { id: 'ArrowLeft', label: '←', x: 1243, y: 514, w: 96, h: 96, cls: 'ui-gk-key--mod ui-gk-key--arrow' },
  { id: 'ArrowUp', label: '↑', x: 1349, y: 514, w: 96, h: 45.5, cls: 'ui-gk-key--mod ui-gk-key--arrow ui-gk-key--half' },
  { id: 'ArrowDown', label: '↓', x: 1349, y: 564.5, w: 96, h: 45.5, cls: 'ui-gk-key--mod ui-gk-key--arrow ui-gk-key--half' },
  { id: 'ArrowRight', label: '→', x: 1455, y: 514, w: 96, h: 96, cls: 'ui-gk-key--mod ui-gk-key--arrow' },
]
const BY_ID = new Map(KEYS.map(k => [k.id, k]))
const MODIFIERS = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'Fn', 'CapsLock'])

// Characters typed with Shift on this layout, and the key that carries them
const SHIFTED: Record<string, string> = {
  '?': 'ß', '!': '1', '"': '2', '§': '3', '$': '4', '%': '5', '&': '6', '/': '7', '(': '8', ')': '9', '=': '0',
  ':': '.', ';': ',', '_': '-', '*': '+', '\'': '#', '>': '<', '°': '^', '`': '´',
}

/** Key and Shift needed to type a character, or null when the board has no such key */
function keyFor(char: string): { id: string, shift: boolean } | null {
  if (char === ' ') return { id: 'Space', shift: false }
  if (BY_ID.has(char)) return { id: char, shift: false }
  const lower = char.toLowerCase()
  if (lower !== char && BY_ID.has(lower)) return { id: lower, shift: true }
  if (SHIFTED[char]) return { id: SHIFTED[char]!, shift: true }
  return null
}

/** Key on the drawn board for a real keyboard event */
function keyForEvent(event: KeyboardEvent): string | null {
  const named: Record<string, string> = { Shift: event.code === 'ShiftRight' ? 'ShiftRight' : 'ShiftLeft', Control: 'ControlLeft', Alt: event.code === 'AltRight' ? 'AltRight' : 'AltLeft', Meta: event.code === 'MetaRight' ? 'MetaRight' : 'MetaLeft' }
  if (named[event.key]) return named[event.key]!
  if (BY_ID.has(event.key) && event.key.length > 1) return event.key
  return event.key.length === 1 ? keyFor(event.key)?.id ?? null : null
}

// Neighbour on the board for the one typo per round
const ROWS = ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnm']
function neighbour(char: string) {
  const r = ROWS.find(x => x.includes(char.toLowerCase()))
  if (!r) return null
  const i = r.indexOf(char.toLowerCase())
  return r[i + 1] ?? r[i - 1] ?? null
}

/** Small deterministic random, so every round types with the same uneven rhythm */
function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const DEFAULT_PROMPTS = ['Find a quiet hike near Zermatt', 'Plan a sunrise climb for Saturday', 'What should I pack for two days?']

// The floor outline: five heights that sway on a 6 s cycle, each in its own phase (drawing units of the colour layer)
const SWAY = [[565.8, 45, 1.82], [291.3, 60, 0], [361.3, 60, 1], [565.8, 45, -0.82], [428.8, 60, -2.64]] as const
function floorPath(ms: number, scale: number, shift: number) {
  const [a, b, c, d, e] = SWAY.map(([mid, amp, phase]) => mid + amp * Math.sin((ms / 6000) * 2 * Math.PI + phase))
  const p = (n: number) => (n * scale - shift).toFixed(1)
  return `M${p(926.8)} ${p(a!)}C${p(926.8)} ${p(a!)} ${p(302.1)} ${p(b! + 6)} ${p(291.3)} ${p(b!)}V${p(1222.8)}H${p(3155.8)}V${p(c!)}`
    + `L${p(2493.8)} ${p(d!)}H${p(2189.3)}L${p(1898.8)} ${p(e!)}H${p(1510.8)}L${p(1230.8)} ${p(a!)}H${p(926.8)}Z`
}
const colorFloor = (ms: number) => floorPath(ms, 1, 291.3)
const lightFloor = (ms: number) => floorPath(ms, 2904.96 / 3447.1, 245.5)

type Wave = { id: number, x: number }
type Hit = { id: number, x: number, color: string }
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, useId } from 'vue'

export interface GlowKeyboardProps {
  /** Prompts the demo types one after another; each one is sent with Enter */
  prompts?: string[]
  /** Placeholder of the chat input */
  placeholder?: string
  /** Accessible name of the scene */
  label?: string
}

const props = withDefaults(defineProps<GlowKeyboardProps>(), {
  prompts: () => DEFAULT_PROMPTS,
  placeholder: 'Ask AI anything...',
  label: 'AI chat input above a glass keyboard and a moving colour gradient',
})
const emit = defineEmits<{ submit: [text: string] }>()

const id = `ui-gk${useId().replace(/[^\w-]/g, '')}`
const root = ref<HTMLDivElement>()
const colorPath = ref<SVGPathElement>()
const lightPath = ref<SVGPathElement>()
const input = ref<HTMLInputElement>()
const text = ref('')
const down = reactive(new Set<string>())
const waves = ref<Wave[]>([])
const hits = ref<Hit[]>([])
const entered = ref(false)
const paused = ref(false)

let reduced = false
let visible = false
let demoOn = true
let serial = 0
const timers = new Set<ReturnType<typeof setTimeout>>()

function later(ms: number, fn: () => void) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}

// A press: the key sinks in, a wave rises from the floor below it and the input glow flashes above it
function press(keyId: string) {
  down.add(keyId)
  const key = BY_ID.get(keyId)
  if (!key || MODIFIERS.has(keyId) || reduced) return
  const c = key.x + key.w / 2
  const n = ++serial
  waves.value.push({ id: n, x: 1100 + (c - 787.5) * 1.25 })
  const f = Math.min(1, Math.max(0, c / 1575))
  hits.value.push({ id: n, x: 1100 + (c - 787.5) * 0.66 - 170, color: `${255}, ${Math.round(27 + 43 * f)}, ${Math.round(65 - 30 * f)}` })
  later(1400, () => {
    waves.value = waves.value.filter(w => w.id !== n)
    hits.value = hits.value.filter(h => h.id !== n)
  })
}
// The flash grows and softens as it fades: one ease-out over all keyframes, so it runs as WAAPI rather than CSS
const flashed = new WeakSet<Element>()
function flash(el: unknown) {
  if (!(el instanceof HTMLElement) || flashed.has(el) || !root.value) return
  flashed.add(el)
  const u = root.value.clientWidth / 2200
  const blur = (n: number) => `blur(${n * u}px)`
  el.animate([
    { opacity: 0, filter: blur(14), transform: 'scale(0.8, 1)' },
    { opacity: 0.6, filter: blur(22), transform: `translateY(${-2 * u}px) scale(1.1, 1.35)`, offset: 0.15 },
    { opacity: 0, filter: blur(30), transform: 'scale(1.2, 1.15)' },
  ], { duration: 1100, easing: 'ease-out' })
}
function release(keyId: string) {
  down.delete(keyId)
}

// --- Demo: types each prompt with an uneven rhythm, Shift for capitals and one corrected typo ---

type Step = [wait: number, run: () => void]
let steps: Step[] = []
let stepAt = 0
let round = 0
let stepTimer: ReturnType<typeof setTimeout> | undefined

function stroke(list: Step[], char: string, gap: number, hold: number) {
  const k = keyFor(char)
  if (!k) {
    list.push([gap, () => (text.value += char)])
    return
  }
  const shift = 'ShiftLeft'
  // As in the original, a space lands in the text when its key comes back up
  const onRelease = char === ' '
  if (k.shift) list.push([gap, () => press(shift)])
  list.push([k.shift ? 85 : gap, () => {
    press(k.id)
    if (!onRelease) text.value += char
  }])
  list.push([hold, () => {
    release(k.id)
    if (onRelease) text.value += char
  }])
  if (k.shift) list.push([55, () => release(shift)])
}

function plan(prompt: string, index: number): Step[] {
  const rnd = random(31 + index * 7)
  const list: Step[] = []
  const typoAt = index === 0 ? Math.min(prompt.length - 1, prompt.indexOf(' ', 5) + 2) : -1
  for (let i = 0; i < prompt.length; i++) {
    const char = prompt[i]!
    const gap = 115 + rnd() * 110 + (prompt[i - 1] === ' ' ? 110 : 0)
    const hold = 148 + rnd() * 37
    if (i === typoAt) {
      const wrong = neighbour(char)
      if (wrong) {
        stroke(list, wrong, gap, hold)
        list.push([395, () => press('Backspace')])
        list.push([150, () => {
          release('Backspace')
          text.value = text.value.slice(0, -1)
        }])
      }
    }
    stroke(list, char, i === typoAt ? 190 : gap, hold)
  }
  list.push([1800, () => press('Enter')])
  list.push([180, () => {
    release('Enter')
    emit('submit', text.value)
    text.value = ''
  }])
  list.push([900, () => {}])
  return list
}

function runDemo() {
  clearTimeout(stepTimer)
  if (!demoOn || !visible || reduced || !props.prompts.length) return
  if (stepAt >= steps.length) {
    steps = plan(props.prompts[round % props.prompts.length]!, round % props.prompts.length)
    round++
    stepAt = 0
  }
  const [wait, run] = steps[stepAt]!
  stepTimer = setTimeout(() => {
    run()
    stepAt++
    runDemo()
  }, wait)
}

function stopDemo() {
  if (!demoOn) return
  demoOn = false
  clearTimeout(stepTimer)
  down.clear()
  text.value = ''
}

// --- The viewer takes over ---

function onSceneDown(event: PointerEvent) {
  if (event.target !== input.value) {
    event.preventDefault()
    input.value?.focus()
  }
}
function onKeyDown(event: KeyboardEvent) {
  const k = keyForEvent(event)
  if (k && !event.repeat) press(k)
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault()
    if (text.value.trim()) emit('submit', text.value)
    text.value = ''
  }
}
function onKeyUp(event: KeyboardEvent) {
  const k = keyForEvent(event)
  if (k) release(k)
  // A released Shift can leave its letter key behind; clear stragglers
  if (event.key === 'Shift') ['ShiftLeft', 'ShiftRight'].forEach(release)
}
function onBlur() {
  down.clear()
}

// Page time, as in the original, so every instance sways in step
let swayFrame = 0
function sway(now: number) {
  colorPath.value?.setAttribute('d', colorFloor(now))
  lightPath.value?.setAttribute('d', lightFloor(now))
  swayFrame = requestAnimationFrame(sway)
}

let io: IntersectionObserver | undefined
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  requestAnimationFrame(() => (entered.value = true))
  io = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting
    paused.value = !visible
    cancelAnimationFrame(swayFrame)
    if (visible && !reduced) swayFrame = requestAnimationFrame(sway)
    if (visible) later(stepAt === 0 && round === 0 ? 1500 : 0, runDemo)
    else clearTimeout(stepTimer)
  })
  if (root.value) io.observe(root.value)
})
onBeforeUnmount(() => {
  io?.disconnect()
  cancelAnimationFrame(swayFrame)
  clearTimeout(stepTimer)
  timers.forEach(clearTimeout)
})
</script>

<template>
  <div
    ref="root"
    class="ui-gk"
    role="group"
    :aria-label="label"
    :data-in="entered || undefined"
    :data-paused="paused || undefined"
    @pointerdown="onSceneDown"
  >
    <div class="ui-gk-frame">
      <!-- Colour floor and a white plus-lighter layer; every press adds a blob that rises and sinks back -->
      <div class="ui-gk-floor ui-gk-floor--color" aria-hidden="true">
        <div class="ui-gk-bleed">
          <svg viewBox="-291.3 -291.3 3447.1 1514.1" preserveAspectRatio="none">
            <defs>
              <linearGradient :id="`${id}-floor`" x1="0" y1="132" x2="0" y2="603" gradientUnits="userSpaceOnUse">
                <stop stop-color="#FF7700" />
                <stop offset="0.302885" stop-color="#FF0055" />
                <stop offset="0.673077" stop-color="#0073FF" />
              </linearGradient>
            </defs>
            <path ref="colorPath" :d="colorFloor(0)" :fill="`url(#${id}-floor)`" />
            <ellipse v-for="w in waves" :key="w.id" class="ui-gk-wave" :fill="`url(#${id}-floor)`" rx="230" ry="320" :cx="w.x + 290" cy="609" />
          </svg>
        </div>
      </div>
      <div class="ui-gk-floor ui-gk-floor--light" aria-hidden="true">
        <div class="ui-gk-bleed">
          <svg viewBox="-245.5 -245.5 2905 1276" preserveAspectRatio="none">
            <path ref="lightPath" :d="lightFloor(0)" fill="#fff" fill-opacity="0.8" />
            <ellipse v-for="w in waves" :key="w.id" class="ui-gk-wave ui-gk-wave--light" fill="#fff" fill-opacity="0.8" rx="200" ry="260" :cx="w.x + 65" cy="479.5" />
          </svg>
        </div>
      </div>

      <div class="ui-gk-composer">
        <div class="ui-gk-glow ui-gk-glow--soft" aria-hidden="true" />
        <div class="ui-gk-glow-mid" aria-hidden="true" />
        <div
          v-for="h in hits"
          :key="h.id"
          :ref="flash"
          class="ui-gk-hit"
          aria-hidden="true"
          :style="{ left: `calc(${h.x} * var(--ui-gk-u))`, background: `radial-gradient(closest-side, rgba(${h.color}, 0.95), rgba(${h.color}, 0))` }"
        />
        <div class="ui-gk-glow ui-gk-glow--hard" aria-hidden="true" />
        <div class="ui-gk-ring" aria-hidden="true" />
        <div class="ui-gk-input">
          <div class="ui-gk-glass" aria-hidden="true" />
          <svg class="ui-gk-orb" viewBox="0 0 96 96" aria-hidden="true">
            <defs>
              <radialGradient :id="`${id}-orb`" cx="48" cy="9.6" r="86" gradientUnits="userSpaceOnUse">
                <stop offset="0.22" stop-color="#FF7700" />
                <stop offset="1" stop-color="#FF2A91" />
              </radialGradient>
              <!-- Soft white light along the inside of the edge -->
              <radialGradient :id="`${id}-orb-edge`" cx="48" cy="48" r="48" gradientUnits="userSpaceOnUse">
                <stop offset="0.55" stop-color="#fff" stop-opacity="0" />
                <stop offset="1" stop-color="#fff" stop-opacity="0.75" />
              </radialGradient>
            </defs>
            <circle cx="48" cy="48" r="48" :fill="`url(#${id}-orb)`" />
            <circle cx="48" cy="48" r="48" :fill="`url(#${id}-orb-edge)`" />
          </svg>
          <span class="ui-gk-field">
            <span class="ui-gk-caret" aria-hidden="true" />
            <input
              ref="input"
              v-model="text"
              class="ui-gk-prompt"
              type="text"
              :placeholder="placeholder"
              :aria-label="placeholder"
              autocomplete="off"
              spellcheck="false"
              @focus="stopDemo"
              @blur="onBlur"
              @keydown="onKeyDown"
              @keyup="onKeyUp"
            >
          </span>
          <div class="ui-gk-glass ui-gk-glass--inner" aria-hidden="true" />
        </div>
      </div>

      <div class="ui-gk-keyboard" aria-hidden="true">
        <span
          v-for="k in KEYS"
          :key="k.id"
          class="ui-gk-key"
          :class="k.cls"
          :data-down="down.has(k.id) || undefined"
          :style="{
            left: `calc(${k.x} * var(--ui-gk-u))`,
            top: `calc(${k.y} * var(--ui-gk-u))`,
            width: `calc(${k.w} * var(--ui-gk-u))`,
            height: `calc(${k.h} * var(--ui-gk-u))`,
          }"
        >{{ k.label }}</span>
      </div>
    </div>
  </div>
</template>

<style>
.ui-gk {
  --ui-gk-bg: #fafafa;
  --ui-gk-floor-light: 1;
  --ui-gk-ring: 1;
  --ui-gk-input-border: #fff;
  --ui-gk-input-bg: rgba(255, 255, 255, 0.9);
  --ui-gk-input-inner: #fff;
  --ui-gk-caret: rgba(175, 175, 175, 0.4);
  --ui-gk-text: #676767;
  --ui-gk-placeholder: #afafaf;
  --ui-gk-board-border: rgba(255, 255, 255, 0.55);
  --ui-gk-board-bg: rgba(255, 255, 255, 0.16);
  --ui-gk-board-inner: rgba(255, 255, 255, 0.5);
  --ui-gk-board-shadow: rgba(0, 0, 0, 0.05);
  --ui-gk-key-bg: rgba(255, 255, 255, 0.72);
  --ui-gk-key-edge: inset 0 0 0 transparent;
  --ui-gk-key-drop: rgba(0, 0, 0, 0.05);
  --ui-gk-key-inner: rgba(255, 255, 255, 0.6);
  --ui-gk-key-text: rgba(20, 20, 30, 0.5);
  --ui-gk-touchid: rgba(20, 20, 30, 0.25);
  --ui-gk-key-down-bg: rgba(206, 206, 214, 0.97);
  --ui-gk-key-down-text: rgba(20, 20, 30, 0.9);
  --ui-gk-key-down-inner: rgba(0, 0, 0, 0.08);
  container-type: inline-size;
  width: 100%;
  font-family: inherit;
  -webkit-font-smoothing: antialiased;
  cursor: text;
}
.ui-gk-frame {
  --ui-gk-u: calc(100cqw / 2200);
  position: relative;
  aspect-ratio: 2200 / 1200;
  overflow: hidden;
  isolation: isolate;
  background: var(--ui-gk-bg);
}
.ui-gk-frame > * {
  position: absolute;
  margin: 0;
}

/* Floor: drawn at a quarter size and scaled up, so the big blur stays cheap */
.ui-gk-floor--color {
  left: calc(-290 * var(--ui-gk-u));
  top: calc(753 * var(--ui-gk-u));
  width: calc(2864.5 * var(--ui-gk-u));
  height: calc(931.5 * var(--ui-gk-u));
}
.ui-gk-floor--light {
  left: calc(-65 * var(--ui-gk-u));
  top: calc(922 * var(--ui-gk-u));
  width: calc(2414 * var(--ui-gk-u));
  height: calc(785 * var(--ui-gk-u));
  mix-blend-mode: plus-lighter;
  opacity: var(--ui-gk-floor-light);
}
.ui-gk-bleed {
  position: absolute;
  inset: -31.27% -10.17%;
  transform-origin: 50% 70%;
  will-change: transform;
}
.ui-gk-bleed svg {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
  width: 25%;
  height: 25%;
  overflow: visible;
  transform: scale(4);
  transform-origin: 0 0;
}
.ui-gk-floor--color svg {
  filter: blur(calc(145 * var(--ui-gk-u) / 4));
}
.ui-gk-floor--light svg {
  filter: blur(calc(122 * var(--ui-gk-u) / 4));
}
.ui-gk-floor--color .ui-gk-bleed {
  animation: ui-gk-drift-color 6s ease-in-out infinite;
}
.ui-gk-floor--light .ui-gk-bleed {
  animation: ui-gk-drift-light 6s ease-in-out infinite;
}
@keyframes ui-gk-drift-color {
  0%,
  100% {
    transform: none;
  }
  33% {
    transform: translate(calc(-120 * var(--ui-gk-u)), calc(-20 * var(--ui-gk-u))) scale(1.05, 1.08);
  }
  66% {
    transform: translate(calc(100 * var(--ui-gk-u)), calc(12 * var(--ui-gk-u))) scale(0.98, 0.96);
  }
}
@keyframes ui-gk-drift-light {
  0%,
  100% {
    transform: none;
  }
  33% {
    transform: translate(calc(-100 * var(--ui-gk-u)), calc(-10 * var(--ui-gk-u))) scale(1.03, 1);
  }
  66% {
    transform: translate(calc(85 * var(--ui-gk-u)), calc(10 * var(--ui-gk-u))) scale(0.98, 0.94);
  }
}

/* A wave shoots up out of the floor and sinks back slowly */
.ui-gk-wave {
  /* cy rather than a transform, so the blob rises through the fixed floor gradient */
  animation: ui-gk-wave 1.35s both;
}
.ui-gk-wave--light {
  animation-name: ui-gk-wave-light;
}
@keyframes ui-gk-wave {
  0% {
    cy: 609px;
    animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
  }
  10% {
    cy: 139px;
    animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1);
  }
  100% {
    cy: 609px;
  }
}
@keyframes ui-gk-wave-light {
  0% {
    cy: 479.5px;
    animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
  }
  10% {
    cy: 147.5px;
    animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1);
  }
  100% {
    cy: 479.5px;
  }
}

/* Composer */
.ui-gk-composer {
  inset: 0;
}
.ui-gk-composer > * {
  position: absolute;
}
.ui-gk-glow {
  left: calc(578.36 * var(--ui-gk-u));
  top: calc(230 * var(--ui-gk-u));
  width: calc(1037.79 * var(--ui-gk-u));
  height: calc(152.94 * var(--ui-gk-u));
  border-radius: calc(163.86 * var(--ui-gk-u));
}
.ui-gk-glow::before,
.ui-gk-glow::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  filter: var(--ui-gk-glow-blur);
}
.ui-gk-glow::before {
  background-image: linear-gradient(to right, var(--ui-gk-glow-a), var(--ui-gk-glow-b));
}
/* The colours swap sides by cross-fading a mirrored copy */
.ui-gk-glow::after {
  background-image: linear-gradient(to right, var(--ui-gk-glow-b), var(--ui-gk-glow-a));
  opacity: 0;
  animation: ui-gk-swap 6s ease-in-out infinite;
}
.ui-gk-glow--soft {
  --ui-gk-glow-a: rgba(255, 119, 0, 0.3);
  --ui-gk-glow-b: rgba(255, 0, 85, 0.3);
  --ui-gk-glow-blur: blur(calc(54 * var(--ui-gk-u)));
}
.ui-gk-glow--hard {
  --ui-gk-glow-a: #f70;
  --ui-gk-glow-b: #f05;
  --ui-gk-glow-blur: blur(calc(9.5 * var(--ui-gk-u)));
}
.ui-gk-glow-mid {
  left: calc(817.25 * var(--ui-gk-u));
  top: calc(230 * var(--ui-gk-u));
  width: calc(560 * var(--ui-gk-u));
  height: calc(152.94 * var(--ui-gk-u));
  border-radius: calc(76.47 * var(--ui-gk-u));
  background: radial-gradient(closest-side, rgba(255, 60, 45, 0.75), rgba(255, 60, 45, 0));
  filter: blur(calc(22 * var(--ui-gk-u)));
  animation: ui-gk-breathe 4s ease-in-out infinite;
}
.ui-gk-hit {
  top: calc(230 * var(--ui-gk-u));
  width: calc(340 * var(--ui-gk-u));
  height: calc(152.94 * var(--ui-gk-u));
  border-radius: calc(76.47 * var(--ui-gk-u));
  pointer-events: none;
  opacity: 0;
}
@keyframes ui-gk-swap {
  50% {
    opacity: 1;
  }
}
@keyframes ui-gk-breathe {
  0%,
  100% {
    transform: none;
    opacity: 0.7;
  }
  25% {
    transform: translateY(calc(-16 * var(--ui-gk-u))) scaleY(1.4);
    opacity: 1;
  }
  50% {
    transform: scaleY(1.1);
    opacity: 0.8;
  }
  75% {
    transform: translateY(calc(16 * var(--ui-gk-u))) scaleY(1.45);
    opacity: 1;
  }
}
/* White rim that fades out towards both ends */
.ui-gk-ring {
  left: calc(576.86 * var(--ui-gk-u));
  top: calc(228.5 * var(--ui-gk-u));
  width: calc(1040.79 * var(--ui-gk-u));
  height: calc(155.94 * var(--ui-gk-u));
  border: calc(3 * var(--ui-gk-u)) solid transparent;
  border-radius: calc(77.97 * var(--ui-gk-u));
  background: linear-gradient(to right, rgba(255, 255, 255, 0) 0%, #fff 25%, #fff 75%, rgba(255, 255, 255, 0) 100%) border-box;
  mask:
    linear-gradient(#000 0 0) padding-box exclude,
    linear-gradient(#000 0 0);
  filter: blur(calc(5.74 * var(--ui-gk-u)));
  mix-blend-mode: plus-lighter;
  opacity: var(--ui-gk-ring);
}
.ui-gk-input {
  left: calc(577 * var(--ui-gk-u));
  top: calc(230 * var(--ui-gk-u));
  width: calc(1046 * var(--ui-gk-u));
  height: calc(152.94 * var(--ui-gk-u));
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: calc(20.59 * var(--ui-gk-u));
  padding: calc(27.31 * var(--ui-gk-u));
  border: calc(1.37 * var(--ui-gk-u)) solid var(--ui-gk-input-border);
  border-radius: calc(109.24 * var(--ui-gk-u));
}
.ui-gk-glass {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
}
.ui-gk-input > .ui-gk-glass {
  background: var(--ui-gk-input-bg);
  backdrop-filter: blur(calc(25.48 * var(--ui-gk-u)));
}
.ui-gk-input > .ui-gk-glass--inner {
  background: none;
  backdrop-filter: none;
  box-shadow:
    inset 0 0 calc(35.91 * var(--ui-gk-u)) 0 var(--ui-gk-input-inner),
    inset 0 0 calc(35.91 * var(--ui-gk-u)) 0 var(--ui-gk-input-inner);
}
.ui-gk-orb {
  position: relative;
  flex: none;
  width: calc(95.59 * var(--ui-gk-u));
  height: calc(95.59 * var(--ui-gk-u));
}
.ui-gk-field {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
  gap: calc(8.19 * var(--ui-gk-u));
  min-width: 0;
}
.ui-gk-caret {
  flex: none;
  width: calc(2.73 * var(--ui-gk-u));
  height: calc(60.08 * var(--ui-gk-u));
  background: var(--ui-gk-caret);
  animation: ui-gk-blink 1.06s step-end infinite;
}
.ui-gk-field:has(.ui-gk-prompt:not(:placeholder-shown)) .ui-gk-caret {
  visibility: hidden;
}
@keyframes ui-gk-blink {
  50% {
    opacity: 0;
  }
}
.ui-gk-prompt {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  font: inherit;
  font-size: calc(46.43 * var(--ui-gk-u));
  line-height: normal;
  color: var(--ui-gk-text);
  caret-color: var(--ui-gk-placeholder);
}
.ui-gk-prompt::placeholder {
  color: var(--ui-gk-placeholder);
  opacity: 1;
}
.ui-gk-prompt:placeholder-shown {
  caret-color: transparent;
}
.ui-gk .ui-gk-prompt:focus-visible {
  outline: none;
}

/* Glass keyboard */
.ui-gk-keyboard {
  left: calc(312.5 * var(--ui-gk-u));
  top: calc(440 * var(--ui-gk-u));
  width: calc(1575 * var(--ui-gk-u));
  height: calc(634 * var(--ui-gk-u));
  box-sizing: border-box;
  border: calc(1.5 * var(--ui-gk-u)) solid var(--ui-gk-board-border);
  border-radius: calc(52 * var(--ui-gk-u));
  background: var(--ui-gk-board-bg);
  backdrop-filter: blur(calc(24 * var(--ui-gk-u)));
  box-shadow:
    inset 0 0 calc(30 * var(--ui-gk-u)) var(--ui-gk-board-inner),
    0 calc(22 * var(--ui-gk-u)) calc(48 * var(--ui-gk-u)) var(--ui-gk-board-shadow);
}
.ui-gk-key {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: calc(20 * var(--ui-gk-u));
  background-color: var(--ui-gk-key-bg);
  box-shadow:
    var(--ui-gk-key-edge),
    0 calc(1.5 * var(--ui-gk-u)) 0 var(--ui-gk-key-drop),
    inset 0 0 calc(12 * var(--ui-gk-u)) var(--ui-gk-key-inner);
  font-size: calc(44 * var(--ui-gk-u));
  line-height: 1;
  color: var(--ui-gk-key-text);
  user-select: none;
  transition:
    transform 0.28s ease-out,
    background-color 0.28s ease-out,
    color 0.28s ease-out,
    box-shadow 0.28s ease-out;
}
.ui-gk-key--mod {
  font-size: calc(36 * var(--ui-gk-u));
}
.ui-gk-key--sm {
  font-size: calc(26 * var(--ui-gk-u));
}
.ui-gk-key--fkey {
  font-size: calc(22 * var(--ui-gk-u));
  border-radius: calc(14 * var(--ui-gk-u));
}
.ui-gk-key--arrow {
  font-size: calc(28 * var(--ui-gk-u));
}
.ui-gk-key--half {
  font-size: calc(22 * var(--ui-gk-u));
  border-radius: calc(12 * var(--ui-gk-u));
}
.ui-gk-key--touchid {
  border-radius: calc(14 * var(--ui-gk-u));
}
.ui-gk-key--touchid::after {
  content: '';
  width: calc(30 * var(--ui-gk-u));
  height: calc(30 * var(--ui-gk-u));
  box-sizing: border-box;
  border: calc(2 * var(--ui-gk-u)) solid var(--ui-gk-touchid);
  border-radius: 50%;
}
.ui-gk-key[data-down] {
  transform: translateY(calc(3 * var(--ui-gk-u))) scale(0.9);
  background-color: var(--ui-gk-key-down-bg);
  color: var(--ui-gk-key-down-text);
  box-shadow:
    inset 0 0 0 transparent,
    0 0 0 transparent,
    inset 0 calc(2 * var(--ui-gk-u)) calc(6 * var(--ui-gk-u)) var(--ui-gk-key-down-inner);
  transition-duration: 0.06s;
}

/* Entrance: the composer rises first, the keyboard follows */
.ui-gk:not([data-in]) .ui-gk-composer,
.ui-gk:not([data-in]) .ui-gk-keyboard {
  opacity: 0;
}
.ui-gk[data-in] .ui-gk-composer {
  animation: ui-gk-rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) 0.15s backwards;
}
.ui-gk[data-in] .ui-gk-keyboard {
  animation: ui-gk-rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) 0.45s backwards;
}
@keyframes ui-gk-rise {
  from {
    opacity: 0;
    transform: translateY(calc(60 * var(--ui-gk-u)));
  }
}

.ui-gk[data-paused] * {
  animation-play-state: paused;
}

@media (prefers-reduced-motion: reduce) {
  .ui-gk-bleed,
  .ui-gk-glow::after,
  .ui-gk-glow-mid,
  .ui-gk-caret,
  .ui-gk[data-in] .ui-gk-composer,
  .ui-gk[data-in] .ui-gk-keyboard {
    animation: none;
  }
  .ui-gk-key {
    transition: none;
  }
}

:where(.dark, [data-theme='dark']) .ui-gk {
  --ui-gk-bg: #111113;
  --ui-gk-floor-light: 0.3;
  --ui-gk-ring: 0.55;
  --ui-gk-input-border: rgba(255, 255, 255, 0.14);
  --ui-gk-input-bg: rgba(24, 24, 27, 0.88);
  --ui-gk-input-inner: rgba(255, 255, 255, 0.04);
  --ui-gk-caret: rgba(255, 255, 255, 0.3);
  --ui-gk-text: #e4e4e7;
  --ui-gk-placeholder: #737378;
  --ui-gk-board-border: rgba(255, 255, 255, 0.08);
  --ui-gk-board-bg: rgba(14, 14, 16, 0.5);
  --ui-gk-board-inner: rgba(255, 255, 255, 0.03);
  --ui-gk-board-shadow: rgba(0, 0, 0, 0.5);
  --ui-gk-key-bg: rgba(32, 32, 35, 0.86);
  --ui-gk-key-edge: inset 0 calc(1.5 * var(--ui-gk-u)) 0 rgba(255, 255, 255, 0.08);
  --ui-gk-key-drop: rgba(0, 0, 0, 0.6);
  --ui-gk-key-inner: rgba(0, 0, 0, 0.18);
  --ui-gk-key-text: rgba(235, 235, 245, 0.6);
  --ui-gk-touchid: rgba(235, 235, 245, 0.22);
  --ui-gk-key-down-bg: rgba(56, 56, 62, 0.97);
  --ui-gk-key-down-text: rgba(255, 255, 255, 0.95);
  --ui-gk-key-down-inner: rgba(0, 0, 0, 0.4);
}
</style>
