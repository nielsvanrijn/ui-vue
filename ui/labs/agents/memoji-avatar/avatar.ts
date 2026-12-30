import { CanvasTexture, PerspectiveCamera, Sprite, SpriteMaterial, SRGBColorSpace } from 'three'
import type { Group, Mesh } from 'three'
import type { Stage } from './stage'
import { ponder } from './thinking'
import type { MemojiAvatarState } from './types'
import { steam, tasks } from './working'

/** What a state asks for in a frame; the avatar eases toward it */
export interface Target {
  /** Head rotation in radians: + is down, to the viewer's right, clockwise */
  pitch: number
  yaw: number
  roll: number
  y: number
  /** Gaze from -1 to 1: + is to the viewer's right, up */
  lookX: number
  lookY: number
  /** Brightness of the main light */
  key: number
  /** ARKit blend shape weights */
  w: Record<string, number>
  /** Easing speed of the head and of the face */
  rate: number
  morphRate: number
}

const CHANNELS = ['pitch', 'yaw', 'roll', 'y', 'lookX', 'lookY', 'key'] as const
/** Seconds into a state that make a telling still */
const STILL_AT: Record<MemojiAvatarState, number> = { 'idle': 0.4, 'thinking': 2, 'working': 0.8, 'working-hard': 2.9, 'sleeping': 2.4 }

const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
const rest = (): Target => ({ pitch: 0, yaw: 0, roll: 0, y: 0, lookX: 0, lookY: 0, key: 1.6, w: {}, rate: 5, morphRate: 6 })

function drawZ() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.font = 'bold 96px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 10
  g.strokeStyle = '#ffffff'
  g.strokeText('Z', 64, 68)
  g.fillStyle = '#5b6cdb'
  g.fillText('Z', 64, 68)
  const texture = new CanvasTexture(c)
  texture.colorSpace = SRGBColorSpace
  return texture
}

export function createAvatar(stage: Stage, model: Group, first: MemojiAvatarState) {
  const { scene, key } = stage
  const root = model.getObjectByName('memoji')
  const head = model.getObjectByName('head_JNT')
  if (!root || !head) throw new Error('This model has no "memoji" and "head_JNT" nodes')
  const eyes = ['L_eye_pivot', 'R_eye_pivot'].flatMap(n => model.getObjectByName(n) ?? [])
  const faces: Mesh[] = []
  model.traverse((o) => {
    if ((o as Mesh).morphTargetDictionary) faces.push(o as Mesh)
  })
  scene.add(model)

  const camera = new PerspectiveCamera(26, 1, 0.01, 10)
  camera.position.set(0, 0.125, 0.86)

  const works = ([['thinking', ponder], ['working', tasks], ['working-hard', steam]] as const)
    .map(([name, create]) => ({ name, amount: 0, time: 0, play: create(scene, head) }))
  const zTexture = drawZ()
  const zs = Array.from({ length: 4 }, () => {
    const sprite = new Sprite(new SpriteMaterial({ map: zTexture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    sprite.visible = false
    scene.add(sprite)
    return { sprite, age: 1 }
  })

  let state = first
  let now = rest()
  let t = 0
  let blinkAt = -1
  let nextBlink = 1 + Math.random() * 2
  let glance = { x: 0, y: 0 }
  let nextGlance = 0.5
  let nextZ = 0
  let zCount = 0

  function setMorph(name: string, v: number) {
    for (const m of faces) {
      const i = m.morphTargetDictionary![name]
      if (i !== undefined) m.morphTargetInfluences![i] = v
    }
  }

  function blink() {
    if (t >= nextBlink) {
      blinkAt = t
      nextBlink = t + 2.2 + Math.random() * 3.2
    }
    const s = (t - blinkAt) / 0.16
    return s >= 0 && s <= 1 ? Math.sin(s * Math.PI) : 0
  }

  function idle(target: Target) {
    if (t >= nextGlance) {
      glance = { x: (Math.random() * 2 - 1) * 0.55, y: (Math.random() * 2 - 1) * 0.3 }
      nextGlance = t + 1 + Math.random() * 2.2
    }
    target.lookX = glance.x
    target.lookY = glance.y
    target.yaw = glance.x * 0.25 + Math.sin(t * 0.5) * 0.06
    target.pitch = -glance.y * 0.12 + Math.sin(t * 0.7) * 0.02
    target.roll = Math.sin(t * 0.4) * 0.05
    target.y = Math.sin(t * 1.8) * 0.0015
    const { w } = target
    w.mouthSmileLeft = w.mouthSmileRight = 0.35
    w.cheekSquintLeft = w.cheekSquintRight = 0.12
    w.browInnerUp = 0.1
  }

  function sleep(target: Target) {
    const breath = Math.sin(t * Math.PI * 2 / 4.4) * 0.5 + 0.5
    // Now and then the head sinks a little further and jerks back
    const sink = Math.max(0, Math.sin(t * 0.7)) ** 8
    target.pitch = 0.34 + breath * 0.05 + sink * 0.12
    target.roll = 0.24
    target.yaw = 0.12
    target.y = breath * 0.004 - 0.004
    target.lookY = -0.4
    target.key = 1.25
    const { w } = target
    w.eyeBlinkLeft = w.eyeBlinkRight = 1
    w.jawOpen = 0.14 + breath * 0.14
    w.mouthFunnel = 0.25 * breath
    w.cheekPuff = 0.25 * breath
  }

  function apply(target: Target, dt: number) {
    for (const k of CHANNELS) now[k] = damp(now[k], target[k], target.rate, dt)
    for (const n in target.w) now.w[n] ??= 0
    for (const n in now.w) {
      const isBlink = n.startsWith('eyeBlink')
      const to = target.w[n] ?? 0
      // Blinks follow at once, the rest eases
      now.w[n] = isBlink && state !== 'sleeping' ? to : damp(now.w[n]!, to, isBlink ? 4 : target.morphRate, dt)
      setMorph(n, now.w[n]!)
    }
    const { lookX: x, lookY: y } = now
    setMorph('eyeLookOutLeft', Math.max(0, x))
    setMorph('eyeLookInRight', Math.max(0, x))
    setMorph('eyeLookInLeft', Math.max(0, -x))
    setMorph('eyeLookOutRight', Math.max(0, -x))
    for (const side of ['Left', 'Right']) {
      setMorph(`eyeLookUp${side}`, Math.max(0, y))
      setMorph(`eyeLookDown${side}`, Math.max(0, -y))
    }
    for (const e of eyes) e.rotation.set(-y * 0.35, x * 0.45, 0)
    head!.rotation.set(now.pitch, now.yaw, -now.roll, 'YXZ')
    root!.position.y = now.y
    key.intensity = now.key
  }

  function floatZs(dt: number) {
    if (state === 'sleeping' && t >= nextZ) {
      nextZ = t + 1.3
      zs[zCount++ % zs.length]!.age = 0
    }
    for (const z of zs) {
      const a = z.age += dt / 3.2
      z.sprite.visible = a < 1
      if (a >= 1) continue
      z.sprite.position.set(0.085 + a * 0.05 + Math.sin(a * 6) * 0.01, 0.185 + a * 0.08, 0.1)
      z.sprite.scale.setScalar(0.028 + a * 0.03)
      z.sprite.material.opacity = Math.min(1, a * 5, (1 - a) * 2.5)
    }
  }

  /** `dt` in seconds */
  function update(dt: number) {
    t += dt
    const target = rest()
    if (state === 'sleeping') {
      sleep(target)
    }
    else {
      target.w.eyeBlinkLeft = target.w.eyeBlinkRight = blink()
      if (state === 'idle') idle(target)
    }
    for (const work of works) {
      const active = state === work.name
      if (!active && !work.amount) continue
      if (!work.amount) work.time = 0
      work.time += dt
      work.amount = damp(work.amount, active ? 1 : 0, 6, dt)
      if (!active && work.amount < 0.001) work.amount = 0
      // Keeps running while it fades out, so its props can leave; its pose is then ignored
      work.play.update(work.time, dt, work.amount, active ? target : rest())
    }
    apply(target, dt)
    floatZs(dt)
  }

  return {
    camera,
    update,
    setState(v: MemojiAvatarState) {
      state = v
    },
    /** Jumps to a still that tells the state */
    settle() {
      now = { ...rest(), w: Object.fromEntries(Object.keys(now.w).map(n => [n, 0])) }
      glance = { x: 0, y: 0 }
      t = nextZ = 0
      blinkAt = -1
      nextGlance = nextBlink = Infinity
      for (const z of zs) z.age = 1
      for (const work of works) {
        if (work.amount) work.play.update(0, 0, 0, rest())
        work.amount = 0
      }
      while (t < STILL_AT[state]) update(1 / 30)
      nextGlance = nextBlink = t + 1
    },
    dispose() {
      for (const work of works) work.play.dispose()
      for (const z of zs) z.sprite.material.dispose()
      zTexture.dispose()
      scene.clear()
    },
  }
}

export type Avatar = ReturnType<typeof createAvatar>
