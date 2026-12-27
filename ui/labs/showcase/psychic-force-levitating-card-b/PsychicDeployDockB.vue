<script lang="ts">
export interface DockRelease {
  id: string
  /** Shown on the token itself, so keep it short: a version or number */
  version: string
  title: string
  meta?: string
}

export interface DockEnvironment {
  id: string
  name: string
  icon?: string
  /** Any CSS colour for this environment's force; defaults to `color` */
  color?: string
}

/** Release id per environment id */
export type DockValue = Record<string, string | undefined>

type Status = 'busy' | 'failed'

interface Carry {
  release: DockRelease
  /** Picked with a tap or the keyboard: it hovers until an environment is chosen */
  armed: boolean
  over: number
  moving?: 'in' | 'back'
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import PsychicForce from '../../effects/psychic-force/PsychicForce.vue'

const props = withDefaults(defineProps<{
  releases: DockRelease[]
  environments: DockEnvironment[]
  /** Does the deploy; the socket works until it settles, and a rejection puts the previous release back */
  action?: (release: DockRelease, environment: DockEnvironment) => unknown
  /** Any CSS colour for the force */
  color?: string
  disabled?: boolean
}>(), {
  action: undefined,
  color: '#8b5cf6',
  disabled: false,
})

const live = defineModel<DockValue>({ default: () => ({}) })

const emit = defineEmits<{
  deploy: [release: DockRelease, environment: DockEnvironment]
  failed: [release: DockRelease, environment: DockEnvironment]
}>()

type Force = InstanceType<typeof PsychicForce>

const root = useTemplateRef<HTMLElement>('root')
const token = useTemplateRef<HTMLElement>('token')
const lifts = [useTemplateRef<Force>('liftA'), useTemplateRef<Force>('liftB')] as const
const wells: Force[] = []

const carry = shallowRef<Carry>()
const status = reactive<Record<string, Status | undefined>>({})
/** Goes up with every landing, to replay the token's entrance */
const landed = reactive<Record<string, number>>({})
const announcement = ref('')

const releaseOf = (id: string | undefined) => props.releases.find(r => r.id === id)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const tint = (env: DockEnvironment) => env.color ?? props.color

const sockets = computed(() => props.environments.map((env, i) => {
  const release = releaseOf(live.value[env.id])
  const state = status[env.id]
  const over = carry.value?.over === i && carry.value.moving !== 'back'
  return {
    env, release, state, over, color: tint(env),
    line: state === 'busy' ? 'Deploying…' : state === 'failed' ? 'Failed' : release ? 'Live' : 'Empty',
    aura: state === 'busy' ? 0.45 : over ? 0.35 : 0,
  }
}))

const whereLive = (id: string) => props.environments.filter(e => live.value[e.id] === id)

/** Middle of an element in the dock's own space */
function middle(selector: string) {
  const el = root.value?.querySelector<HTMLElement>(selector)
  if (!el || !root.value) return undefined
  const a = el.getBoundingClientRect()
  const b = root.value.getBoundingClientRect()
  return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 }
}
const homeOf = (id: string) => middle(`[data-home="${CSS.escape(id)}"]`)
const wellAt = (i: number) => middle(`[data-well="${i}"]`)

// The token trails its goal on a spring; on release it is pulled in
const pos = { x: 0, y: 0 }
const goal = { x: 0, y: 0 }
const speed = { x: 0, y: 0 }
let raf = 0
let last = 0
let fall: { x: number, y: number, at: number, time: number, done: () => void } | undefined

function paint() {
  if (token.value) token.value.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px, 0)`
}

function loop(now: number) {
  raf = 0
  const dt = Math.min(0.032, (now - last) / 1000)
  last = now
  if (fall) {
    fall.at += dt
    const t = Math.min(1, fall.at / fall.time)
    const e = t * t * (3 - 2 * t)
    pos.x = fall.x + (goal.x - fall.x) * e
    pos.y = fall.y + (goal.y - fall.y) * e
    paint()
    if (t >= 1) {
      const { done } = fall
      fall = undefined
      return done()
    }
  }
  else {
    const n = Math.ceil(dt / 0.008)
    for (let i = 0; i < n; i++) {
      for (const k of ['x', 'y'] as const) {
        speed[k] += ((goal[k] - pos[k]) * 300 - speed[k] * 24) * dt / n
        pos[k] += speed[k] * dt / n
      }
    }
    paint()
    if (Math.hypot(goal.x - pos.x, goal.y - pos.y) < 0.1 && Math.hypot(speed.x, speed.y) < 1) return
  }
  raf = requestAnimationFrame(loop)
}

function run() {
  if (raf) return
  last = performance.now()
  raf = requestAnimationFrame(loop)
}

function aim(x: number, y: number) {
  goal.x = x
  goal.y = y
  if (calm()) Object.assign(pos, goal)
  run()
}

/** A lift lands by itself after a while, so two forces take turns to keep the token up */
let turn = 0
let relay: ReturnType<typeof setTimeout> | undefined
function levitate() {
  const force = lifts[turn++ % 2]!.value
  if (!carry.value || !force) return
  force.trigger(undefined, { preset: 'lift', intensity: 0.8 })
  relay = setTimeout(levitate, 1720)
}

function pick(release: DockRelease, armed: boolean) {
  const home = homeOf(release.id)
  if (!home || props.disabled || carry.value) return
  carry.value = { release, armed, over: -1 }
  Object.assign(pos, home)
  Object.assign(goal, home)
  Object.assign(speed, { x: 0, y: 0 })
  fall = undefined
  void nextTick(() => {
    paint()
    levitate()
    if (armed) {
      aim(home.x, home.y - 10)
      announcement.value = `${release.version} picked. Choose an environment, or press Escape to put it back.`
    }
  })
}

/** Hands the token to an environment, or back to its row */
function send(i: number) {
  const c = carry.value
  if (!c || c.moving) return
  const to = i < 0 ? homeOf(c.release.id) : wellAt(i)
  carry.value = { ...c, over: i, moving: i < 0 ? 'back' : 'in' }
  const done = () => {
    clearTimeout(relay)
    carry.value = undefined
    if (i >= 0) void deploy(c.release, i)
  }
  if (!to || calm()) return done()
  Object.assign(goal, to)
  fall = { ...pos, at: 0, time: i < 0 ? 0.28 : 0.18, done }
  run()
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function deploy(release: DockRelease, i: number) {
  const env = props.environments[i]
  if (!env) return
  const before = live.value[env.id]
  live.value = { ...live.value, [env.id]: release.id }
  status[env.id] = 'busy'
  landed[env.id] = (landed[env.id] ?? 0) + 1
  announcement.value = `Deploying ${release.version} to ${env.name}.`
  emit('deploy', release, env)
  await nextTick()
  const at = root.value?.querySelector(`[data-well="${i}"]`)?.getBoundingClientRect()
  if (at) wells[i]?.trigger({ x: at.left + at.width / 2, y: at.top + at.height / 2 }, { preset: 'focus', intensity: 0.75 })
  try {
    // The light needs its time to gather and burst, also when the deploy is instant
    await Promise.all([Promise.resolve(props.action?.(release, env)), wait(1500)])
    status[env.id] = undefined
    announcement.value = `${release.version} is live on ${env.name}.`
    wells[i]?.trigger(undefined, { preset: 'pulse', intensity: 0.75 })
  }
  catch {
    live.value = { ...live.value, [env.id]: before }
    status[env.id] = 'failed'
    announcement.value = `Deploying ${release.version} to ${env.name} failed.`
    emit('failed', release, env)
  }
}

// Dragging
let press: { id: number, x: number, y: number, release: DockRelease } | undefined
let dragged = false

function onDown(e: PointerEvent, release: DockRelease) {
  dragged = false
  if (e.button !== 0 || props.disabled || carry.value) return
  // A finger drags the token; on the rest of the row it scrolls the page
  if (e.pointerType === 'touch' && !(e.target instanceof Element && e.target.closest('[data-home]'))) return
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, release }
}

function onMove(e: PointerEvent) {
  if (!press || e.pointerId !== press.id || !root.value) return
  if (!dragged) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return
    dragged = true
    root.value.setPointerCapture(e.pointerId)
    pick(press.release, false)
  }
  const c = carry.value
  if (!c || c.moving) return
  const base = root.value.getBoundingClientRect()
  let x = e.clientX - base.left
  let y = e.clientY - base.top
  let over = -1
  let best = 86
  props.environments.forEach((env, i) => {
    const w = wellAt(i)
    const d = w && status[env.id] !== 'busy' ? Math.hypot(w.x - x, w.y - y) : Infinity
    if (d < best) {
      best = d
      over = i
    }
  })
  const well = over < 0 ? undefined : wellAt(over)
  if (well) {
    // A socket pulls harder the closer the token gets
    const pull = Math.min(1, (1 - best / 86) * 1.7)
    x += (well.x - x) * pull
    y += (well.y - y) * pull
  }
  aim(x, y)
  if (over !== c.over) carry.value = { ...c, over }
}

function onUp(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  press = undefined
  if (dragged) send(e.type === 'pointercancel' ? -1 : carry.value?.over ?? -1)
}

/** A tap or Enter arms a release; a second one puts it back */
function onRelease(e: MouseEvent, release: DockRelease) {
  // The click that ends a drag; a click from the keyboard has no detail
  if (dragged && e.detail > 0) {
    dragged = false
    return
  }
  const c = carry.value
  if (!c) return pick(release, true)
  if (c.armed) send(-1)
}

function hover(i: number) {
  const c = carry.value
  const env = props.environments[i]
  const well = wellAt(i)
  if (!c?.armed || c.moving || !env || !well || status[env.id] === 'busy') return
  carry.value = { ...c, over: i }
  aim(well.x, well.y - 12)
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !carry.value) return
  e.preventDefault()
  press = undefined
  const { release } = carry.value
  send(-1)
  announcement.value = `${release.version} put back.`
  root.value?.querySelector<HTMLElement>(`[data-row="${CSS.escape(release.id)}"]`)?.focus()
}

function onWell(i: number) {
  const env = props.environments[i]
  if (carry.value?.armed && env && status[env.id] !== 'busy') send(i)
}

onBeforeUnmount(() => {
  clearTimeout(relay)
  if (raf) cancelAnimationFrame(raf)
})
</script>

<template>
  <div
    ref="root"
    class="pd relative w-full"
    :class="{ 'select-none': carry }"
    :style="{ '--pd-color': color }"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @keydown="onKey"
  >
    <div class="grid gap-2" :style="{ gridTemplateColumns: `repeat(${environments.length}, minmax(0, 1fr))` }">
      <div v-for="(s, i) in sockets" :key="s.env.id" class="flex flex-col items-center text-center" :style="{ '--pd-tint': s.color }">
        <PsychicForce
          :ref="el => { if (el) wells[i] = el as Force }"
          target="[data-well]"
          :color="s.color"
          :aura="s.aura"
        >
          <button
            type="button"
            :data-well="i"
            :tabindex="carry?.armed ? 0 : -1"
            :aria-disabled="!carry?.armed || s.state === 'busy'"
            :aria-label="`${s.env.name}: ${s.release ? `${s.release.version}, ` : ''}${s.line}`"
            class="pd-well grid size-20 place-items-center rounded-[26px] outline-none"
            :class="{ 'pd-open': carry && s.state !== 'busy', 'pd-over': s.over, 'cursor-pointer': carry?.armed && s.state !== 'busy' }"
            @click="onWell(i)"
            @pointerenter="hover(i)"
            @focus="hover(i)"
          >
            <span
              v-if="s.release"
              :key="`${s.release.id}-${landed[s.env.id] ?? 0}`"
              class="pd-token"
              :class="{ 'pd-arrive': s.state === 'busy', 'pd-yield': s.over }"
            >{{ s.release.version }}</span>
            <UIcon v-else :name="s.env.icon ?? 'i-lucide-box'" class="size-6 text-dimmed" />
          </button>
        </PsychicForce>
        <span class="mt-3.5 text-[13px]/5 font-medium text-highlighted">{{ s.env.name }}</span>
        <span class="mt-0.5 flex items-center gap-1.5 text-xs" :class="s.state === 'failed' ? 'text-error' : 'text-muted'">
          <span
            class="size-1.5 rounded-full"
            :class="[s.state === 'failed' ? 'bg-error' : s.release ? 'pd-dot' : 'bg-accented', { 'pd-blink': s.state === 'busy' }]"
          />
          {{ s.line }}
        </span>
      </div>
    </div>

    <ul class="mt-12 grid gap-1.5">
      <li v-for="r in releases" :key="r.id">
        <button
          type="button"
          :data-row="r.id"
          :disabled="disabled"
          :aria-pressed="carry?.release.id === r.id"
          class="pd-row flex w-full items-center gap-3.5 rounded-2xl p-2.5 pr-4 text-left outline-none"
          :class="{ 'pd-away': carry?.release.id === r.id }"
          @pointerdown="onDown($event, r)"
          @click="onRelease($event, r)"
        >
          <span :data-home="r.id" class="pd-home touch-none">
            <span v-if="carry?.release.id !== r.id" class="pd-token">{{ r.version }}</span>
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[13px]/5 font-medium text-highlighted">{{ r.title }}</span>
            <span v-if="r.meta" class="block truncate text-xs/4.5 text-muted">{{ r.meta }}</span>
          </span>
          <span class="flex shrink-0 gap-1" aria-hidden="true">
            <span
              v-for="env in whereLive(r.id)"
              :key="env.id"
              class="pd-chip grid size-6 place-items-center rounded-lg"
              :style="{ '--pd-tint': tint(env) }"
            >
              <UIcon :name="env.icon ?? 'i-lucide-box'" class="size-3.5" />
            </span>
          </span>
        </button>
      </li>
    </ul>

    <div v-if="carry" ref="token" aria-hidden="true" class="pointer-events-none absolute top-0 left-0 z-30">
      <div class="absolute -translate-1/2">
        <PsychicForce ref="liftA" target="[data-float]" :color="color">
          <PsychicForce ref="liftB" target="[data-float]" :color="color">
            <span data-float class="pd-token pd-float" :class="{ 'pd-sink': carry.moving }">{{ carry.release.version }}</span>
          </PsychicForce>
        </PsychicForce>
      </div>
    </div>

    <span class="sr-only" aria-live="polite">{{ announcement }}</span>
  </div>
</template>

<style>
.pd-token {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  border-radius: 16px;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
  background: linear-gradient(160deg, color-mix(in oklab, var(--pd-tint, var(--pd-color)) 82%, #fff), var(--pd-tint, var(--pd-color)) 45%, color-mix(in oklab, var(--pd-tint, var(--pd-color)) 74%, #000));
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.3), inset 0 0 0 1px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.2);
}

.pd-well {
  --pd-line: var(--ui-border-accented);
  position: relative;
  background: color-mix(in oklab, var(--ui-bg-accented) 35%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--pd-line) 70%, transparent), inset 0 3px 8px rgb(0 0 0 / 0.07);
  transition: background-color 0.25s, box-shadow 0.25s;
}

.dark .pd-well {
  background: color-mix(in oklab, var(--ui-bg) 60%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--pd-line) 60%, transparent), inset 0 4px 12px rgb(0 0 0 / 0.35);
}

.pd-well.pd-open {
  --pd-line: color-mix(in oklab, var(--pd-tint) 70%, var(--ui-border));
}

.pd-well.pd-over {
  background: color-mix(in oklab, var(--pd-tint) 16%, transparent);
}

.pd-dot {
  background: var(--pd-tint);
}

.pd-chip {
  color: var(--pd-tint);
  background: color-mix(in oklab, var(--pd-tint) 12%, transparent);
}

.pd-row {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04);
  transition: background-color 0.2s, box-shadow 0.2s;
}

.dark .pd-row {
  background: color-mix(in oklab, var(--ui-bg-elevated) 75%, transparent);
}

.pd-row:enabled {
  cursor: grab;
}

.pd-row:enabled:hover {
  box-shadow: 0 0 0 1px var(--ui-border-accented), 0 1px 2px rgb(0 0 0 / 0.04);
}

.pd-row.pd-away {
  background: transparent;
}

.pd-row:focus-visible,
.pd-well:focus-visible {
  box-shadow: 0 0 0 2px var(--pd-color);
}

.pd-home {
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  border-radius: 16px;
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--pd-color) 35%, transparent);
  background: color-mix(in oklab, var(--pd-color) 8%, transparent);
}

.pd-float {
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.35), inset 0 0 0 1px rgb(255 255 255 / 0.1), 0 22px 24px -10px rgb(0 0 0 / 0.4);
}

.pd-sink {
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.3), 0 2px 3px rgb(0 0 0 / 0.2);
  transition: box-shadow 0.18s;
}

/* The release that is about to be replaced makes room */
.pd-well .pd-token {
  transition: scale 0.25s, opacity 0.25s;
}

.pd-well .pd-yield {
  scale: 0.7;
  opacity: 0.25;
}

/* Pressed into the point of light, and out again when it bursts */
.pd-arrive {
  animation: pd-arrive 1.35s both;
}

@keyframes pd-arrive {
  0% { scale: 1; filter: none; animation-timing-function: cubic-bezier(0.6, 0, 0.8, 0.4); }
  62% { scale: 0.32; filter: brightness(1.8); animation-timing-function: cubic-bezier(0.1, 0.9, 0.3, 1); }
  76% { scale: 1.12; filter: brightness(1.2); animation-timing-function: ease-in-out; }
  100% { scale: 1; filter: none; }
}

.pd-blink {
  animation: pd-blink 0.9s ease-in-out infinite alternate;
}

@keyframes pd-blink {
  to { opacity: 0.25; }
}

@media (prefers-reduced-motion: reduce) {
  .pd-arrive,
  .pd-blink {
    animation: none;
  }

  .pd-well,
  .pd-row,
  .pd-sink,
  .pd-well .pd-token {
    transition: none;
  }
}
</style>
