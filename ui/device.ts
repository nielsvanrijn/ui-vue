import { computed, onMounted, readonly, ref } from 'vue'
import type { Ref } from 'vue'

export type Need = 'webgl2' | 'float-targets'
export type Speed = 'high' | 'low'
export type Level = 'full' | 'lighter' | 'off'

/** What an effect asks of a device, and what it shows when it does not get it */
export interface Support {
  needs?: Need[]
  /** When one of the needs is missing. Default `off` */
  without?: 'lighter' | 'off'
  /** On a slow device. Leave out when there is no lighter version */
  slow?: 'lighter' | 'off'
}

const KEY = 'ui-vue:speed'
const found: Partial<Record<Need, boolean>> = {}

/** One throw-away context answers every question about WebGL */
function probe() {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 1
  const gl = cv.getContext('webgl2')
  found.webgl2 = !!gl
  found['float-targets'] = false
  if (!gl) return
  if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 1, 1)
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer())
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0)
    found['float-targets'] = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext()
}

/** Whether the browser has a feature; asked once. True on the server */
export function can(need: Need) {
  if (typeof document === 'undefined') return true
  if (found[need] === undefined) probe()
  return found[need]!
}

const state = ref<Speed>('high')
/** Set by a person, so measuring no longer changes it */
let chosen = false
let read = false

/** `low` once effects stuttered on this device, for the rest of the session. The same for the whole page */
export const speed = readonly(state)

function recall() {
  if (read || typeof window === 'undefined') return
  read = true
  setTimeout(calm, 600)
  let kept: string | null = null
  try {
    kept = sessionStorage.getItem(KEY)
  }
  catch { /* Storage can be blocked */ }
  chosen = !!kept?.endsWith('!')
  if (kept?.startsWith('low')) state.value = 'low'
  else if (!chosen && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2) state.value = 'low'
}

function keep(v: Speed, own: boolean) {
  state.value = v
  chosen = own
  read = true
  try {
    sessionStorage.setItem(KEY, own ? `${v}!` : v)
  }
  catch { /* Storage can be blocked */ }
}

/** A person's own choice; it wins over what is measured */
export const setSpeed = (v: Speed) => keep(v, true)

/** Frames that still belong to starting up: shaders compile, the page renders */
const SKIP = 8
const WINDOW = 30
/** Never called slow: 60 frames a second on a faster screen, and an even 30 as in Low Power Mode */
const LEAST = 24
const MOST = 40

const gaps: number[] = []
/** Shortest usual time between frames so far: the pace of the screen */
let pace = Infinity
let bad = 0
let watchers = 0
let raf = 0
let last = 0
let skip = 0

/** Learns the pace from the sorted lower quarter, which a few late frames do not change */
function learn(list: number[]) {
  list.sort((a, b) => a - b)
  pace = Math.min(pace, list[Math.floor(list.length / 4)]!)
}

/** Looks at the screen's pace once before an effect works hard, so an even but halved rate is recognised */
function calm() {
  const list: number[] = []
  let before = 0
  const step = (now: number) => {
    if (before) list.push(now - before)
    before = now
    if (list.length < 20) requestAnimationFrame(step)
    else learn(list)
  }
  requestAnimationFrame(step)
}

function judge() {
  learn(gaps)
  const limit = Math.min(MOST, Math.max(LEAST, pace * 1.6))
  bad = gaps.filter(g => g > limit).length > gaps.length / 4 ? bad + 1 : 0
  gaps.length = 0
  if (bad > 1) keep('low', false)
}

function look(now: number) {
  raf = 0
  if (!watchers || chosen || state.value === 'low') return
  // A gap this long is a hidden tab or a phone that slept
  if (now - last > 1000) skip = SKIP
  else if (skip) skip--
  else if (gaps.push(now - last) >= WINDOW) judge()
  last = now
  raf = requestAnimationFrame(look)
}

/**
 * Times the page's frames until the returned function is called. Call it while an effect draws at its full rate,
 * not while it rests: it keeps the page awake.
 */
export function watchPace() {
  recall()
  watchers++
  if (!raf) {
    last = performance.now()
    skip = SKIP
    raf = requestAnimationFrame(look)
  }
  let on = true
  return () => {
    if (on) watchers--
    on = false
  }
}

/** What to show on this device. For code outside a component */
export function levelOf(support: Support): Level {
  recall()
  if (support.needs?.some(n => !can(n))) return support.without ?? 'off'
  return state.value === 'low' && support.slow ? support.slow : 'full'
}

/** What to show on this device, in a component; `full` until mounted, like the server's render */
export function useLevel(support: () => Support | undefined): Readonly<Ref<Level>> {
  const ready = ref(false)
  onMounted(() => (ready.value = true))
  return computed(() => {
    const s = support()
    return ready.value && s ? levelOf(s) : 'full'
  })
}
