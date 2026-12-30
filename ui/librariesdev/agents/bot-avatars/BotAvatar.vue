<script lang="ts">
import type { CSSProperties } from 'vue'
import { SHAPE_PATHS } from './shapes'
import { bakesPending } from './plastic'

/** The longest an avatar waits for its material before it shows anyway */
const SHOW_WITHIN = 4000
/** How far the pointer's pull reaches, in head widths */
const REACH = 3

/** A 0–1 number from a string: the instance id, so two avatars side by side never blink in step */
function hashSeed(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : 1))
/** In steps, so a slider does not bake a pile per pixel */
const step = (v: number, lo: number, hi: number) => Math.round(clamp(v, lo, hi) * 20) / 20

// The textures of a body are kept per Path2D, so avatars with one outline must share it
const pathCache = new Map<string, Path2D>()
function bodyPath(d: string) {
  let path = pathCache.get(d)
  if (!path) pathCache.set(d, path = new Path2D(d))
  return path
}

// One piece per subpath, so each thin part rounds on its own
const partsCache = new Map<string, Path2D[]>()
function partPaths(d: string) {
  let parts = partsCache.get(d)
  if (!parts) partsCache.set(d, parts = d.split(/(?=M)/).filter(s => s.trim()).map(s => new Path2D(s)))
  return parts
}

// Avatars waiting for their material show together, once all are ready and no bake is under way
interface Waiter { ready: boolean, show: () => void }
const waiters = new Set<Waiter>()
function showReady() {
  if (bakesPending() || [...waiters].some(w => !w.ready)) return
  const all = [...waiters]
  waiters.clear()
  for (const w of all) w.show()
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { levelOf, useLevel, watchPace } from '../../../device'
import { autoInk, richer, shade } from './color'
import { draw, LIGHT_DEFAULTS, OVERSCAN, RISE, type DrawConfig } from './draw'
import { restPose, Sim } from './engine'
import { createPace, FULL, LIGHTER } from './pace'
import { hurry, onLanded, stockLights, takeMissed, warmPlastic } from './plastic'
import { botAvatarPresets, stateLabels } from './presets'
import { SHAPE_PARTS } from './shapes'
import { AVATARS_SUPPORT } from './support'
import { pointer, subscribe } from './ticker'
import type { BotAvatarProps, BotAvatarShading, BotAvatarState } from './types'

const props = withDefaults(defineProps<BotAvatarProps>(), {
  type: 'clover',
  state: 'default',
  size: 64,
  speed: 1,
  paused: false,
  shading: 'fabric',
  hat: 'none',
  glasses: 'none',
  headphones: false,
  bowTie: false,
  accessoryColor: '#27272b',
  depth: 0.65,
  roundness: 1,
  furLength: 1,
  furDensity: 1.6,
  furFuzz: 0.9,
  furClumps: 0.4,
  furCurl: 0.7,
  furGravity: 0.9,
  interactive: true,
  theme: 'auto',
  turn: 1,
  whirl: 0,
  whirlSize: 1,
  whirlWidth: 1,
  whirlLength: 1,
  whirlTilt: 1,
  jumpHeight: 26,
  jumpTime: 0.68,
  jumpStretch: 1,
  jumpSquash: 1.15,
  jumpSquashTime: 0.37,
  jumpSquashEase: 'pulse',
  jumpGroundTime: 0.11,
  jumpGroundEase: 'pulse',
  jumpRiseTime: 0.33,
  jumpRiseEase: 'pulse',
  jumpClickSquashTime: 0.24,
  jumpSpin: 1,
  jumpLean: 6,
  jumpEvery: 8,
  jumpLand: 0,
})

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const level = useLevel(() => AVATARS_SUPPORT)
const id = useId()

const preset = computed(() => botAvatarPresets[props.type] ?? botAvatarPresets.clover)
const faceKind = computed(() => props.face ?? preset.value.face)
const stateKey = computed<BotAvatarState>(() => props.state in stateLabels ? props.state : 'default')
const shadingMode = computed<BotAvatarShading>(() => props.shading === true ? 'crisp' : props.shading === false ? 'flat' : props.shading)
/** Drawn from baked textures, which take a moment to make */
const material = computed(() => shadingMode.value === 'plastic' || shadingMode.value === 'fabric')
const customPath = computed(() => props.path?.trim() || null)
/** Names the outline in the material caches, so avatars with one outline share a bake */
const outlineKey = computed(() => customPath.value ? `path:${hashSeed(customPath.value)}:${customPath.value.length}` : props.type)
const look = computed(() => `${shadingMode.value}|${outlineKey.value}|${props.size}`)
const frozen = computed(() => props.paused || !(props.speed > 0))
const reduced = ref(false)
const still = computed(() => frozen.value || reduced.value)
const shown = ref(!material.value)

const body = computed(() => {
  const color = props.color ?? preset.value.color
  const brightness = props.brightness ?? preset.value.brightness ?? 1
  const saturation = props.saturation ?? preset.value.saturation ?? 1.5
  // Past 1.5 the colour itself is as saturated as it goes: the rest deepens it and tints the light
  const vivid = clamp(saturation, 1.5, 2.5) - 1.5
  return {
    vivid,
    color: richer(
      brightness === 1 && saturation === 1
        ? color
        : shade(color, (Math.min(2, Math.max(0, brightness)) - 1) * 0.35, (Math.min(1.5, Math.max(0, saturation)) - 1) * 0.5),
      vivid,
    ),
  }
})

const fur = computed(() => ({
  length: step(props.furLength, 0.3, 2.5),
  density: step(props.furDensity, 0.3, 2),
  fuzz: step(props.furFuzz, 0, 1),
  clumps: step(props.furClumps, 0, 1),
  curl: step(props.furCurl, 0, 1),
  gravity: step(props.furGravity, 0, 1),
}))

function buildConfig(): DrawConfig {
  const lit = LIGHT_DEFAULTS[shadingMode.value === 'fabric' ? 'fabric' : 'other']
  const parts = customPath.value ? undefined : SHAPE_PARTS[props.type]
  return {
    path: bodyPath(customPath.value ?? SHAPE_PATHS[props.type] ?? SHAPE_PATHS.clover),
    parts: parts ? partPaths(parts) : undefined,
    face: faceKind.value,
    faceX: preset.value.faceX,
    faceY: preset.value.faceY,
    faceScale: preset.value.faceScale,
    color: body.value.color,
    ink: props.ink ?? autoInk(body.value.color),
    vivid: body.value.vivid,
    shading: shadingMode.value,
    shadow: clamp(props.shadow ?? lit.shadow, 0, 2),
    highlight: clamp(props.highlight ?? lit.highlight, 0, 2),
    depth: clamp(props.depth, 0.2, 2),
    roundness: clamp(props.roundness, 0, 1),
    fur: fur.value,
    light: props.light ?? lit.light,
    rim: clamp(props.rim ?? lit.rim, 0, 2),
    spread: clamp(props.spread ?? lit.spread, 0.4, 2.5),
    backLight: props.backLight,
    lightFront: props.lightFront,
    shine: props.shine,
    sheen: props.sheen,
    backSoftness: props.backSoftness,
    typeKey: outlineKey.value,
    still: still.value,
    furOnIdle: true,
    theme: props.theme === 'auto' ? undefined : props.theme,
    whirl: {
      strength: clamp(props.whirl, 0, 2),
      size: clamp(props.whirlSize, 0.6, 1.6),
      width: clamp(props.whirlWidth, 0.4, 2),
      length: clamp(props.whirlLength, 0.4, 1.6),
      tilt: clamp(props.whirlTilt, 0.5, 1.8),
    },
    wear: {
      hat: props.hat,
      glasses: props.glasses,
      headphones: props.headphones,
      bowTie: props.bowTie,
      color: props.accessoryColor,
      fabric: shadingMode.value === 'fabric',
    },
  }
}

let sim: Sim | undefined
let config: DrawConfig | undefined
const pace = createPace()
let lastSize = 0
let lastLook: string | undefined

/** Chosen once: another sharpness needs a new pile, just when the device has no time for one */
let sharpest = 2
const ratio = () => Math.min(sharpest, devicePixelRatio || 1)
const numericSize = () => typeof props.size === 'number' ? props.size : 64

function currentPose() {
  const rest = restPose(stateKey.value)
  const held = props.pose
  if (held) return { ...rest, yaw: held.yaw ?? 0, pitch: held.pitch ?? rest.pitch, roll: held.roll ?? rest.roll }
  return reduced.value || !sim ? rest : sim.pose
}

/** `held`: with the light of the last picture */
function paint(held = false) {
  const ctx = canvas.value?.getContext('2d')
  if (!canvas.value || !ctx || !config) return
  // A hidden ancestor measures 0: keep the last size rather than wipe the canvas
  const px = canvas.value.clientWidth / OVERSCAN || lastSize || numericSize()
  const dpr = ratio()
  const want = Math.round(px * OVERSCAN * dpr)
  if (canvas.value.width !== want || canvas.value.height !== want) canvas.value.width = canvas.value.height = want
  lastSize = px
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  config.dpr = dpr
  config.holdLight = held
  draw(ctx, px, currentPose(), config)
}

// A still avatar has no next frame, so it is drawn again as its bakes land until it needs no stand-in
let stopSettling: (() => void) | undefined
function endSettle() {
  stopSettling?.()
  stopSettling = undefined
}
function settle() {
  takeMissed()
  paint()
  if (!takeMissed()) endSettle()
  else stopSettling ??= onLanded(settle)
}

// Before the first show: hidden until it can be drawn in its material, with its bakes hurried
const waiter: Waiter = { ready: false, show: () => shown.value = true }
let endWait: (() => void) | undefined
function prepare() {
  takeMissed()
  paint()
  waiter.ready = !takeMissed()
  showReady()
}
function wait() {
  waiters.add(waiter)
  hurry(true)
  const off = onLanded(prepare)
  const timer = setTimeout(waiter.show, SHOW_WITHIN)
  endWait = () => {
    endWait = undefined
    off()
    clearTimeout(timer)
    hurry(false)
    waiters.delete(waiter)
    showReady()
  }
}

// Once shown, a new shape, material or size keeps the old picture until its own bakes are done
let endHold: (() => void) | undefined
function hold() {
  warm()
  if (!bakesPending()) return
  hurry(true)
  const release = () => {
    endHold?.()
    update()
  }
  const off = onLanded(() => {
    if (!bakesPending()) release()
  })
  const timer = setTimeout(release, SHOW_WITHIN)
  endHold = () => {
    endHold = undefined
    off()
    clearTimeout(timer)
    hurry(false)
  }
}

/** Queues the material's bakes */
function warm() {
  if (!material.value || !config) return
  const angle = (config.light ?? 295) * Math.PI / 180
  const lights = stockLights(Math.sin(angle), -Math.cos(angle))
  if (props.backLight !== undefined) {
    const back = props.backLight * Math.PI / 180
    lights.bx = Math.sin(back)
    lights.by = -Math.cos(back)
  }
  if (props.lightFront !== undefined) lights.front = Math.min(85, Math.max(0, props.lightFront)) * Math.PI / 180
  warmPlastic(outlineKey.value, config.path, numericSize() * ratio(), props.depth, shadingMode.value === 'fabric', fur.value, config.light, lights)
}

function update() {
  if (!canvas.value) return
  config = buildConfig()
  pace.reset()
  if (sim) sim.setState(stateKey.value)
  else sim = new Sim(Math.min(1, Math.max(0, props.seed ?? hashSeed(id))), stateKey.value)
  sim.setTurn(clamp(props.turn, 0, 2))
  sim.setJump({
    height: props.jumpHeight,
    time: Math.max(0.2, props.jumpTime),
    stretch: props.jumpStretch,
    spin: Math.max(0, Math.round(props.jumpSpin)),
    lean: props.jumpLean,
    every: props.jumpEvery,
    land: props.jumpLand,
    squash: props.jumpSquash,
    squashTime: Math.max(0.05, props.jumpSquashTime),
    squashEase: props.jumpSquashEase,
    groundTime: Math.max(0, props.jumpGroundTime),
    groundEase: props.jumpGroundEase,
    riseTime: Math.max(0.05, props.jumpRiseTime),
    riseEase: props.jumpRiseEase,
    clickSquashTime: Math.max(0.05, props.jumpClickSquashTime),
  })
  if (shown.value && material.value && lastLook !== undefined && lastLook !== look.value && !endHold) hold()
  lastLook = look.value
  if (endHold) return
  if (!shown.value) return prepare()
  if (still.value) return settle()
  endSettle()
  paint()
}

function tick(dt: number) {
  if (!sim || !canvas.value) return
  let x = 0, y = 0, strength = 0
  if (props.interactive && !props.pose && !Number.isNaN(pointer.x)) {
    const r = canvas.value.getBoundingClientRect()
    const box = r.width / OVERSCAN || 1
    const dx = (pointer.x - (r.left + r.width / 2)) / box
    const dy = (pointer.y - (r.top + r.height / 2 + RISE * box)) / box
    const d = Math.hypot(dx, dy)
    // Full pull up close, gone by REACH
    strength = d < 1 ? 1 : d > REACH ? 0 : 1 - (d - 1) / (REACH - 1)
    x = dx / Math.max(1, d)
    y = dy / Math.max(1, d)
  }
  sim.setPointer(x, y, strength)
  sim.update(dt * props.speed)
  // Not drawn while it waits: those frames go to its bakes
  if (!shown.value || endHold) return
  const pose = currentPose()
  // A pile that lands or a stand-in that is replaced shows in a pose that stands still too
  if (material.value && bakesPending()) pace.reset()
  const rate = level.value === 'full' ? FULL : LIGHTER
  if (pace.due(pose, dt * 1000, lastSize || numericSize(), ratio(), rate)) paint(!pace.draw(pose, rate))
  // Baking holds the page up on a quick device too, so that is not timed
  if (rate === FULL && pace.quick && !bakesPending()) unwatch ??= watchPace()
  else rest()
}

// The shared frame loop, only while it moves and is on screen
let unsubscribe: (() => void) | undefined
let observer: IntersectionObserver | undefined
let unwatch: (() => void) | undefined
function rest() {
  unwatch?.()
  unwatch = undefined
}
function stop() {
  rest()
  unsubscribe?.()
  unsubscribe = undefined
}
function loop() {
  stop()
  observer?.disconnect()
  if (still.value || !canvas.value) return
  observer = new IntersectionObserver((entries) => {
    if (entries.at(-1)?.isIntersecting) unsubscribe ??= subscribe(tick)
    else stop()
  })
  observer.observe(canvas.value)
}

function poke() {
  if (props.interactive && !still.value && !props.pose) sim?.poke()
}

let warmTimer: ReturnType<typeof setTimeout> | undefined
function warmSoon() {
  clearTimeout(warmTimer)
  warmTimer = setTimeout(warm, 1)
}

let motion: MediaQueryList | undefined
const readMotion = () => reduced.value = !!motion?.matches

onMounted(() => {
  if (levelOf(AVATARS_SUPPORT) !== 'full') sharpest = 1.5
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', readMotion)
  readMotion()
  if (!shown.value) wait()
  update()
  warmSoon()
  loop()
  watch([() => ({ ...props, pose: { ...props.pose } }), reduced, shown], update, { flush: 'post' })
  watch(shown, () => endWait?.(), { flush: 'post' })
  watch([look, () => props.depth, fur, () => props.light, () => props.backLight, () => props.lightFront], warmSoon, { flush: 'post' })
  watch(still, loop, { flush: 'post' })
})
onBeforeUnmount(() => {
  motion?.removeEventListener('change', readMotion)
  clearTimeout(warmTimer)
  observer?.disconnect()
  stop()
  endSettle()
  endWait?.()
  endHold?.()
})

// The canvas is larger than its box and pulls itself back in, so a hop is not clipped and the layout stays `size`
const canvasStyle = computed<CSSProperties>(() => {
  const times = (k: number) => typeof props.size === 'number' ? `${props.size * k}px` : `calc(${props.size} * ${k})`
  const side = (OVERSCAN - 1) / 2
  return {
    display: 'inline-block',
    flex: 'none',
    verticalAlign: 'middle',
    width: times(OVERSCAN),
    height: times(OVERSCAN),
    margin: `${times(-side - RISE)} ${times(-side)} ${times(RISE - side)}`,
    opacity: shown.value ? 1 : 0,
    transition: 'opacity 0.3s ease-out',
  }
})

defineExpose({ element: canvas })
</script>

<template>
  <canvas
    ref="canvas"
    :data-bot-avatar="type"
    :data-face="faceKind"
    :data-state="stateKey"
    role="img"
    :aria-label="`${preset.label} bot, ${stateLabels[stateKey]}`"
    :style="canvasStyle"
    @click="poke"
  />
</template>
