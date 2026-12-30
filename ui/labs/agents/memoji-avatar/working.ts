import { CapsuleGeometry, Color, CurvePath, ExtrudeGeometry, Group, LineCurve3, Mesh, MeshStandardMaterial, Path, Shape, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import type { Object3D, Scene } from 'three'
import type { Target } from './avatar'

export interface Work {
  /** `t` and `dt` in seconds; `amount` (0–1) fades the props and `target` receives the pose */
  update: (t: number, dt: number, amount: number, target: Target) => void
  dispose: () => void
}

const TAU = Math.PI * 2
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
function smooth(x: number) {
  const c = clamp01(x)
  return c * c * (3 - 2 * c)
}
// Overshoots a little before settling at 1
function pop(x: number) {
  const c = clamp01(x) - 1
  return 1 + 2.7 * c * c * c + 1.7 * c * c
}
const bump = (x: number) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0)

function setBoth(w: Target['w'], name: string, v: number) {
  w[`${name}Left`] = v
  w[`${name}Right`] = v
}

/** Task cards pop up around the head and get ticked off */
export function tasks(scene: Scene): Work {
  const BEAT = 1.1, CHECK_AT = 0.46
  const corners = [
    { x: 0.142, y: 0.258, color: 0x3b82f6 },
    { x: -0.142, y: 0.004, color: 0xf97316 },
    { x: -0.142, y: 0.258, color: 0xa855f7 },
    { x: 0.142, y: 0.004, color: 0xec4899 },
  ]
  const green = new Color(0x22c55e)

  const s = 0.021, r = 0.013
  const square = new Shape()
  square.absarc(s, s, r, 0, Math.PI / 2)
  square.absarc(-s, s, r, Math.PI / 2, Math.PI)
  square.absarc(-s, -s, r, Math.PI, Math.PI * 1.5)
  square.absarc(s, -s, r, Math.PI * 1.5, TAU)
  const tileGeo = new ExtrudeGeometry(square, { depth: 0.008, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 3, curveSegments: 8 })
  const lineGeo = new CapsuleGeometry(0.0036, 0.032, 4, 10).rotateZ(Math.PI / 2)
  const tick = new CurvePath<Vector3>()
  const a = new Vector3(-0.018, 0.001, 0)
  const b = new Vector3(-0.005, -0.013, 0)
  const c = new Vector3(0.019, 0.015, 0)
  tick.add(new LineCurve3(a, b))
  tick.add(new LineCurve3(b, c))
  const tickGeo = new TubeGeometry(tick, 40, 0.0052, 10)
  const capGeo = new SphereGeometry(0.0052, 12, 8)
  const white = new MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.5 })

  const tiles = corners.map((corner) => {
    const base = new Color(corner.color)
    const material = new MeshStandardMaterial({ color: base, roughness: 0.35 })
    const group = new Group()
    const lines = new Group()
    for (const [i, y] of [0.012, 0, -0.012].entries()) {
      const line = new Mesh(lineGeo, white)
      line.position.set(i === 2 ? -0.006 : 0, y, 0)
      if (i === 2) line.scale.x = 0.65
      lines.add(line)
    }
    const check = new Group()
    check.add(new Mesh(tickGeo, white))
    for (const p of [a, c]) {
      const cap = new Mesh(capGeo, white)
      cap.position.copy(p)
      check.add(cap)
    }
    lines.position.z = check.position.z = 0.013
    group.add(new Mesh(tileGeo, material), lines, check)
    group.visible = false
    scene.add(group)
    return { ...corner, base, material, group, lines, check }
  })

  return {
    update(t, _dt, amount, target) {
      tiles.forEach((tile, i) => {
        const start = (Math.floor((t / BEAT - i) / 4) * 4 + i) * BEAT
        const age = (t - start) / BEAT
        const size = pop(age / 0.24) * (1 - smooth((age - 1.05) / 0.35)) * amount
        tile.group.visible = start >= 0 && size > 0.002
        if (!tile.group.visible) return
        const done = smooth((age - CHECK_AT) / 0.1)
        const side = Math.sign(tile.x)
        tile.group.scale.setScalar(size * (1 + 0.15 * bump((age - CHECK_AT) / 0.24)))
        tile.group.position.set(tile.x, tile.y + 0.02 * smooth((age - 1.05) / 0.35), 0.05)
        tile.group.rotation.set(0, -side * 0.3 + (1 - smooth(age / 0.3)) * side * 1.6, -side * 0.08)
        tile.material.color.lerpColors(tile.base, green, done)
        tile.lines.scale.setScalar(Math.max(0.001, 1 - done))
        tile.check.scale.setScalar(Math.max(0.001, pop((age - CHECK_AT) / 0.2)))
        tile.check.visible = age > CHECK_AT
      })

      const { w } = target
      const beat = Math.floor(t / BEAT), u = t / BEAT - beat
      const { x, y } = corners[beat % 4]!
      const side = Math.sign(x), up = y > 0.125 ? 1 : -1
      const nod = bump((u - CHECK_AT) / 0.34)
      const happy = smooth((u - CHECK_AT) / 0.1) * (1 - smooth((u - 0.88) / 0.12))
      target.rate = 13
      target.morphRate = 14
      target.lookX = side * 0.85
      target.lookY = up * 0.55
      target.yaw = side * 0.25
      target.pitch = -up * 0.14 + nod * 0.2
      target.roll = side * 0.09
      target.y = 0.004 * bump(u / 0.3)
      setBoth(w, 'browDown', 0.45 * (1 - happy))
      setBoth(w, 'browOuterUp', 0.5 * happy)
      w.browInnerUp = 0.35 * happy
      setBoth(w, 'mouthPress', 0.4 * (1 - happy))
      setBoth(w, 'mouthSmile', 0.1 + 0.75 * happy)
      setBoth(w, 'cheekSquint', 0.35 * happy)
      w.jawOpen = 0.12 * happy
    },
    dispose() {
      for (const { group, material } of tiles) {
        scene.remove(group)
        material.dispose()
      }
      for (const g of [tileGeo, lineGeo, tickGeo, capGeo]) g.dispose()
      white.dispose()
    },
  }
}

/** Gears turn, pressure builds up and steam blows out of the ears */
export function steam(scene: Scene, head: Object3D): Work {
  const CYCLE = 3.6, CHUG = 0.3, BLOW = 2.4

  function gearGeometry(teeth: number, radius: number) {
    const shape = new Shape()
    const tooth = radius * 0.24, step = TAU / teeth
    for (let i = 0; i < teeth; i++) {
      for (const [f, rr] of [[-0.3, radius - tooth / 2], [-0.17, radius + tooth / 2], [0.17, radius + tooth / 2], [0.3, radius - tooth / 2]] as const) {
        const angle = (i + f) * step
        shape[i === 0 && f === -0.3 ? 'moveTo' : 'lineTo'](Math.cos(angle) * rr, Math.sin(angle) * rr)
      }
    }
    shape.closePath()
    const hole = new Path()
    hole.absarc(0, 0, radius * 0.36, 0, TAU, true)
    shape.holes.push(hole)
    return new ExtrudeGeometry(shape, { depth: 0.012, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 24 })
  }

  const orange = new MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.15 })
  const steel = new MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.3 })
  const bigGeo = gearGeometry(10, 0.055), smallGeo = gearGeometry(6, 0.033)
  const gears = new Group()
  const big = new Mesh(bigGeo, orange), small = new Mesh(smallGeo, steel), right = new Mesh(bigGeo, steel)
  const mesh = Math.PI * 1.3
  big.position.set(-0.13, 0.285, -0.19)
  small.position.set(-0.13 + Math.cos(mesh) * 0.09, 0.285 + Math.sin(mesh) * 0.09, -0.19)
  right.position.set(0.135, 0.28, -0.19)
  gears.add(big, small, right)
  gears.visible = false
  scene.add(gears)

  const puffGeo = new SphereGeometry(1, 16, 12)
  const puffMat = new MeshStandardMaterial({ color: 0xd5deec, roughness: 1 })
  const PUFFS = 28
  const puffs = Array.from({ length: PUFFS }, () => {
    const ball = new Mesh(puffGeo, puffMat)
    ball.visible = false
    head.add(ball)
    return { mesh: ball, age: 1, life: 1, side: 1, size: 0, lift: 0, z: 0 }
  })
  let next = 0, lastChug = -1, blowClock = 0, spin = 0

  function emit(side: number, size: number, life: number) {
    const p = puffs[next++ % PUFFS]!
    p.age = 0
    p.life = life * (0.85 + Math.random() * 0.3)
    p.side = side
    p.size = size * (0.8 + Math.random() * 0.4)
    p.lift = 0.06 + Math.random() * 0.05
    p.z = (Math.random() - 0.5) * 0.03
  }

  return {
    update(t, dt, amount, target) {
      const c = t % CYCLE
      const blowing = c > BLOW
      const pressure = smooth(c / BLOW)
      const blow = smooth((c - BLOW) / 0.1) * (1 - smooth((c - 3.2) / 0.35))
      const chug = Math.floor(t / CHUG), side = chug % 2 ? 1 : -1

      if (amount > 0.5) {
        if (!blowing && chug !== lastChug) emit(side, 0.014 + 0.007 * pressure, 0.7)
        if (blow > 0.5) {
          for (blowClock += dt; blowClock > 0.07; blowClock -= 0.07) {
            emit(1, 0.022, 0.6)
            emit(-1, 0.022, 0.6)
          }
        }
      }
      lastChug = chug

      for (const p of puffs) {
        p.age += dt / p.life
        const size = p.size * smooth(p.age / 0.35) * (1 - smooth((p.age - 0.5) / 0.5)) * amount
        p.mesh.visible = p.age < 1 && size > 0.0003
        if (!p.mesh.visible) continue
        const out = 1 - (1 - p.age) ** 2
        p.mesh.position.set(p.side * (0.122 + 0.042 * out), 0.045 + p.lift * p.age, p.z)
        p.mesh.scale.setScalar(size)
      }

      spin += dt * (1.6 + 2.4 * pressure * (blowing ? 0 : 1) + 7 * blow)
      big.rotation.z = spin
      // Teeth of the small gear fall between those of the big one
      small.rotation.z = mesh + Math.PI - (Math.PI - (mesh - spin) * 10) / 6
      right.rotation.z = -spin
      gears.visible = amount > 0
      for (const g of gears.children) g.scale.setScalar(Math.max(0.001, amount))

      const { w } = target
      const strain = blowing ? 0 : 0.35 + 0.65 * pressure
      const beat = Math.abs(Math.sin((t / CHUG) * Math.PI))
      target.rate = 16
      target.morphRate = 12
      target.roll = blowing ? 0 : side * (0.05 + 0.05 * pressure)
      target.yaw = blowing ? Math.sin(t * 45) * 0.02 * blow : side * 0.04
      target.pitch = blowing ? -0.1 * blow : 0.06 + 0.07 * pressure
      target.y = beat * 0.005 + blow * 0.006
      target.lookY = blow * 0.15
      setBoth(w, 'browDown', 0.9 * strain)
      setBoth(w, 'eyeSquint', 0.6 * strain)
      w.cheekPuff = 0.75 * pressure * (blowing ? 0 : 1)
      setBoth(w, 'mouthPress', 0.6 * strain)
      setBoth(w, 'eyeWide', 0.9 * blow)
      setBoth(w, 'browOuterUp', 0.8 * blow)
      w.browInnerUp = 0.7 * blow
      w.mouthFunnel = 0.6 * blow
      w.jawOpen = 0.35 * blow
    },
    dispose() {
      scene.remove(gears)
      for (const p of puffs) head.remove(p.mesh)
      for (const d of [bigGeo, smallGeo, puffGeo, orange, steel, puffMat]) d.dispose()
    },
  }
}
