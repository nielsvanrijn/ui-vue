import { Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three'
import type { Scene } from 'three'
import type { Work } from './working'

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}

/** x, y and radius of the balls that make up the cloud */
const CLOUD = [[0, 0.004, 0.03], [-0.028, -0.004, 0.022], [0.029, -0.003, 0.021], [-0.014, 0.014, 0.021], [0.015, 0.015, 0.022], [0.012, -0.012, 0.021], [-0.012, -0.012, 0.021]] as const
/** The bubbles that lead up to it, nearest to the head first */
const TRAIL = [[0.136, 0.178, 0.006], [0.128, 0.199, 0.0095]] as const
/** Seconds for looking up at the thought, off to the other side and back */
const CYCLE = 7

/** Looks up and ponders, with a thought cloud whose dots ripple */
export function ponder(scene: Scene): Work {
  const ball = new SphereGeometry(1, 24, 18)
  const white = new MeshStandardMaterial({ color: 0xe6edfb, roughness: 0.9 })
  const ink = new MeshStandardMaterial({ color: 0x5b6cdb, roughness: 0.4 })

  const thought = new Group()
  thought.visible = false
  const cloud = new Group()
  for (const [x, y, r] of CLOUD) {
    const puff = new Mesh(ball, white)
    puff.position.set(x, y, 0)
    puff.scale.set(r, r, r * 0.5)
    cloud.add(puff)
  }
  const dots = [-0.022, 0, 0.022].map((x) => {
    const dot = new Mesh(ball, ink)
    dot.position.set(x, 0, 0.018)
    cloud.add(dot)
    return dot
  })
  const trail = TRAIL.map(([x, y]) => {
    const bubble = new Mesh(ball, white)
    bubble.position.set(x, y, 0.1)
    return bubble
  })
  thought.add(cloud, ...trail)
  scene.add(thought)

  return {
    update(t, _dt, amount, target) {
      thought.visible = amount > 0
      // One after the other, from the head up to the cloud
      trail.forEach((bubble, i) => bubble.scale.setScalar(Math.max(0.0001, TRAIL[i]![2] * smooth(amount * 2.5 - i * 0.4) * (1 + 0.12 * Math.sin(t * 2.6 - i)))))
      cloud.scale.setScalar(Math.max(0.0001, smooth(amount * 2 - 0.9)))
      cloud.position.set(0.118, 0.247 + Math.sin(t * 1.6) * 0.003, 0.09)
      dots.forEach((dot, i) => {
        const wave = Math.max(0, Math.sin(t * 4.2 - i * 0.9))
        dot.scale.setScalar(0.0058 + 0.0022 * wave)
        dot.position.y = 0.007 * wave - 0.001
      })

      // 0 while it looks at the thought, 1 while it stares off to the other side
      const c = t % CYCLE
      const away = smooth((c - 3.6) / 0.5) * (1 - smooth((c - 6) / 0.5))
      const { w } = target
      target.rate = 4.5
      target.lookX = 0.6 - 1.25 * away
      target.lookY = 0.75 - 0.1 * away
      target.yaw = 0.2 - 0.38 * away + Math.sin(t * 0.9) * 0.02
      target.pitch = -0.13 + Math.sin(t * 1.3) * 0.015
      target.roll = -0.15 + 0.07 * away
      // One brow up and the mouth pulled to one side
      w.browOuterUpLeft = 0.75 * (1 - away)
      w.browDownRight = 0.5 * (1 - away)
      w.browInnerUp = 0.25 + 0.35 * away
      w.eyeSquintLeft = w.eyeSquintRight = 0.25 * away
      w.mouthPucker = 0.35
      w.mouthLeft = 0.5 * (1 - away)
      w.mouthRight = 0.5 * away
      w.mouthShrugLower = 0.3
    },
    dispose() {
      scene.remove(thought)
      for (const d of [ball, white, ink]) d.dispose()
    },
  }
}
