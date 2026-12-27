import type { MaybeRefOrGetter, Ref } from 'vue'
import { FRAGMENT, VERTEX } from './shader'
import { prime, snapshot, useSandStage, type Act, type Body, type Engine, type Ink, type Rgb, type SandOptions } from './stage'

export type { SandBurst, SandOptions, SandOrigin, SandPreset } from './stage'

const UNIFORMS = ['uSize', 'uDpr', 'uTime', 'uDark', 'uFlow', 'uView', 'uBox', 'uRadius', 'uGone', 'uSide', 'uFar', 'uPress', 'uSand', 'uPage', 'uGround', 'uTint', 'uPic', 'uPuff', 'uPuffMore', 'uDune', 'uNeck'] as const

/** Progress at which the whole element has turned to sand, so the real one can go or come back unseen */
const DRY = 0.36

interface Gpu {
  gl: WebGL2RenderingContext
  at: Record<typeof UNIFORMS[number], WebGLUniformLocation | null>
  pic: WebGLTexture | null
}

/** The one element that is turning to sand or back */
interface Slab {
  body: Body
  picture?: HTMLCanvasElement
  ground: Rgb
  gone: number
  back: boolean
  /** Which way the sheet creeps: 1 downwind, -1 when it drifts back in from upwind */
  side: number
  x: number
  y: number
  pace: number
}

function setup(canvas: HTMLCanvasElement): Gpu | undefined {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return undefined
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const slot = gl.getAttribLocation(program, 'at')
  gl.enableVertexAttribArray(slot)
  gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 0, 0)
  const pic = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, pic)
  for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  return { gl, pic, at: Object.fromEntries(UNIFORMS.map(name => [name, gl.getUniformLocation(program, name)])) as Gpu['at'] }
}

function createDrift(): Engine {
  let gpu: Gpu | undefined
  let host: HTMLCanvasElement | undefined
  let slab: Slab | undefined
  const puffs: { x: number, y: number, age: number, power: number, wide: number, seed: number }[] = []
  const heap = { x: 0, y: 0, r: 0, wear: 0, neck: 0, top: 0 }
  const puffA = new Float32Array(12)
  const puffB = new Float32Array(12)
  let flow = Math.random() * 500
  let speed = 60
  let ink: Ink | undefined

  /** An element that has to make way for the next one jumps to its end state */
  function finish() {
    if (!slab) return
    if (slab.back) {
      slab.body.veil.show()
      slab.body.state = 'solid'
    }
    else {
      slab.body.veil.hide()
      slab.body.state = 'gone'
    }
    slab = undefined
  }

  function lift(body: Body, act: Act, gone: number): Slab {
    prime(body.el)
    const picture = snapshot(body.el, 2)
    const data = picture.getContext('2d', { willReadFrequently: true })!.getImageData(Math.min(picture.width - 1, 16), picture.height >> 1, 1, 1).data
    const a = data[3]! / 255
    const { page } = body.ink
    return {
      body, picture, gone, back: gone > 0, side: 1, x: act.x, y: act.y, pace: 1,
      ground: { r: page.r + (data[0]! - page.r) * a, g: page.g + (data[1]! - page.g) * a, b: page.b + (data[2]! - page.b) * a },
    }
  }

  function step(s: Slab, dt: number) {
    const slow = s.gone < DRY
    if (s.back) s.gone -= dt * (slow ? 0.62 : 0.5)
    else s.gone += dt * (slow ? 0.72 : 0.36) * s.pace
    if (s.gone >= DRY) s.body.veil.hide()
    else s.body.veil.show()
    if (s.back && s.gone <= 0) finish()
    else if (!s.back && s.gone >= 1) finish()
  }

  return {
    dissolve(body, act) {
      ink = body.ink
      if (slab && slab.body !== body) finish()
      slab ??= lift(body, act, 0.001)
      slab.back = false
      slab.pace = 0.7 + 0.3 * act.power
    },
    restore(body, act) {
      ink = body.ink
      if (slab && slab.body !== body) finish()
      if (!slab) {
        slab = lift(body, act, 1)
        slab.side = -1
      }
      slab.back = true
    },
    gust(body, act) {
      ink = body.ink
      if (puffs.length > 2) puffs.shift()
      puffs.push({ x: body.x + act.x, y: body.y + act.y, age: 0, power: act.power, wide: Math.min(1.7, 1 + body.w / 260), seed: Math.random() * 50 })
    },
    draw(f, pour) {
      const { dt, view, canvas } = f
      if (!gpu || host !== canvas || gpu.gl.isContextLost()) {
        gpu = setup(canvas)
        host = canvas
      }
      if (pour) ink = pour.body.ink
      if (!gpu || !ink) {
        finish()
        puffs.length = 0
        return false
      }
      const { gl, at } = gpu
      if (slab) step(slab, dt)
      for (let i = puffs.length - 1; i >= 0; i--) {
        puffs[i]!.age += dt
        if (puffs[i]!.age > 1.5) puffs.splice(i, 1)
      }

      const level = pour?.level ?? 0
      if (pour) {
        const { body } = pour
        heap.x = body.x + body.w / 2
        heap.top = body.y + body.h
        heap.y = Math.min(heap.top + 60, view.b - 34)
      }
      if (level > 0) {
        const room = Math.min((heap.y - heap.top) * 1.35, (view.r - view.l) / 2 - 26)
        const goal = room * (0.42 + 0.58 * level)
        // Volume grows evenly, so the radius slows down as the dune gets bigger
        heap.r += heap.r < goal ? dt * (4 + 26 * level) * Math.min(1, (goal - heap.r) / 6) * (34 / (heap.r + 14)) : (goal - heap.r) * dt * 1.6
        heap.wear += (0.1 - heap.wear) * Math.min(1, dt * 3)
      }
      else if (heap.r > 0) {
        heap.wear = Math.min(1, heap.wear + dt * 0.75)
        heap.r *= Math.exp(-dt * 0.5)
        if (heap.wear >= 1) heap.r = heap.wear = 0
      }
      heap.neck = level

      const busy = !!slab && slab.gone > DRY * 0.6
      speed += ((busy ? 250 : heap.r && !level ? 230 : 70) - speed) * (1 - Math.exp(-dt * 3))
      flow += speed * dt

      gl.viewport(0, 0, canvas.width, canvas.height)
      if (slab?.picture) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, slab.picture)
        slab.picture = undefined
      }
      const rgb = (to: WebGLUniformLocation | null, c: Rgb) => gl.uniform3f(to, c.r / 255, c.g / 255, c.b / 255)
      gl.uniform2f(at.uSize, f.w, f.h)
      gl.uniform1f(at.uDpr, canvas.height / f.h)
      gl.uniform1f(at.uTime, f.time)
      gl.uniform1f(at.uDark, ink.dark ? 1 : 0)
      gl.uniform1f(at.uFlow, flow)
      gl.uniform4f(at.uView, view.l, view.t, view.r, view.b)
      rgb(at.uSand, ink.sand)
      rgb(at.uPage, ink.page)
      gl.uniform1f(at.uGone, slab ? slab.gone : 0)
      if (slab) {
        const b = slab.body
        gl.uniform4f(at.uBox, b.x, b.y, b.w, b.h)
        gl.uniform1f(at.uRadius, b.r)
        gl.uniform1f(at.uSide, slab.side)
        gl.uniform2f(at.uPress, slab.x, slab.y)
        gl.uniform1f(at.uFar, Math.hypot(Math.max(slab.x, b.w - slab.x), Math.max(slab.y, b.h - slab.y)))
        gl.uniform1f(at.uTint, b.ink.own ? 0.86 : 1)
        rgb(at.uGround, slab.ground)
      }
      puffA.fill(0)
      puffs.forEach((p, i) => {
        puffA.set([p.x, p.y, p.age, p.power], i * 4)
        puffB.set([p.wide, p.seed, 0, 0], i * 4)
      })
      gl.uniform4fv(at.uPuff, puffA)
      gl.uniform4fv(at.uPuffMore, puffB)
      gl.uniform4f(at.uDune, heap.x, heap.y, heap.r, heap.wear)
      gl.uniform4f(at.uNeck, heap.x, heap.top, 0, heap.neck)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return !!slab || puffs.length > 0 || heap.r > 0
    },
    clear() {
      finish()
      puffs.length = 0
      heap.r = heap.wear = heap.neck = 0
      if (gpu && !gpu.gl.isContextLost()) gpu.gl.texImage2D(gpu.gl.TEXTURE_2D, 0, gpu.gl.RGBA, 1, 1, 0, gpu.gl.RGBA, gpu.gl.UNSIGNED_BYTE, new Uint8Array(4))
    },
  }
}

/** Sand as a lit surface: one shader draws the element as a relief that wind ripples wear down and carry off */
export function useSandDustOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SandOptions> = {},
) {
  return useSandStage(canvas, target, options, createDrift())
}
