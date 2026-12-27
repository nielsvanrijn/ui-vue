import type { Light, Shape } from './starlight'

/** Floats per point handed to `render`: x, y, size, weight, tone, haze */
export const POINT = 6

const POINTS = `#version 300 es
in vec4 at;
in vec2 tint;
uniform vec2 uSize;
uniform float uDpr, uHaze, uRich;
uniform vec3 uMain, uCool, uSoft;
out vec4 vInk;
vec3 toneAt(float t) {
  return t < 1. ? mix(uMain, uSoft, smoothstep(0., 1., t)) : mix(uSoft, uCool, smoothstep(1., 2., t));
}
void main() {
  gl_Position = vec4((at.xy / uSize * 2. - 1.) * vec2(1., -1.), 0., 1.);
  // The haze is every grain again, much wider and a shade cooler than the grain itself
  float size = mix(at.z * 2.6, 17. + at.z * 9., uHaze);
  float w = mix(at.w, tint.y, uHaze);
  gl_PointSize = max(1.5, size * uDpr);
  // Thin gas shows purer colour than the grains in it
  vec3 c = pow(toneAt(tint.x + uHaze * .3), vec3(1. + uHaze * uRich));
  vInk = vec4(c, 1.) * w * min(1., size * uDpr / 1.5);
}`

const POINT_INK = `#version 300 es
precision highp float;
in vec4 vInk;
out vec4 o;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float d = dot(p, p);
  if (d > 1.) discard;
  o = vInk * (exp(-d * 4.) - .0183);
}`

const COVER = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`

const DEVELOP = `#version 300 es
precision highp float;
uniform sampler2D uGrains, uCloud;
uniform vec2 uSize, uCloudScale;
uniform vec4 uShape;
uniform float uDpr, uRadius, uDark, uFront, uTime;
uniform vec3 uCore;
out vec4 o;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 px = gl_FragCoord.xy / uDpr;
  vec2 p = vec2(px.x, uSize.y - px.y);
  vec2 q = abs(p - uShape.xy) - uShape.zw + uRadius;
  float sd = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
  vec4 grains = texelFetch(uGrains, ivec2(gl_FragCoord.xy), 0);
  vec4 cloud = texture(uCloud, gl_FragCoord.xy * uCloudScale);
  // Ridged noise combs the haze into filaments
  vec2 n = p * .028;
  vec2 warp = vec2(noise(n + uTime * .11), noise(n.yx + 9.3 - uTime * .09));
  float ridge = 1. - abs(noise(n * 1.7 + warp * 2.4) * 2. - 1.);
  float fine = 1. - abs(noise(n * 4.1 + warp * 3.1 + 4.) * 2. - 1.);
  vec4 haze = cloud * (.36 + 1.05 * ridge * ridge + .4 * fine * ridge);
  // The dust hangs behind the element, whose edge picks up its light
  float open = mix(smoothstep(-1., .6, sd), 1., uFront);
  vec4 all = grains * open + haze * mix(open, 1., .12) + cloud * exp(-sd * sd * 1.1) * 1.5 * (1. - uFront);
  if (uDark > .5) {
    vec3 c = 1. - exp(-all.rgb * 1.5);
    c += (hash(gl_FragCoord.xy) - .5) / 255. * step(.002, all.a);
    c = clamp(c, 0., 1.);
    o = vec4(c, max(c.r, max(c.g, c.b)));
  } else {
    float a = 1. - exp(-all.a * 1.25);
    vec3 c = all.rgb / max(all.a, 1e-4);
    c = mix(c, uCore, smoothstep(1.6, 5., all.a) * .8);
    a = clamp(a + (hash(gl_FragCoord.xy) - .5) / 255. * step(.002, all.a), 0., 1.);
    o = vec4(c * a, a);
  }
}`

const CLOUD = 6
const MAX_PIXELS = 1_400_000

interface Target { texture: WebGLTexture, buffer: WebGLFramebuffer }

/** One WebGL canvas for the whole page: grains add up in a floating-point buffer and are developed like film */
class Darkroom {
  readonly cv = document.createElement('canvas')
  private gl = this.cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false })
  private points?: WebGLProgram
  private develop?: WebGLProgram
  private at = new Map<string, WebGLUniformLocation | null>()
  private grains?: Target
  private cloud?: Target
  private pointBuffer?: WebGLBuffer | null
  private pointLayout?: WebGLVertexArrayObject | null
  private coverLayout?: WebGLVertexArrayObject | null
  private users = new Set<object>()
  readonly ready: boolean

  constructor() {
    this.ready = this.setup()
  }

  get lost() {
    return !this.gl || this.gl.isContextLost()
  }

  private program(vertex: string, fragment: string) {
    const gl = this.gl!
    const program = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined
    const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(program, i)!
      this.at.set((vertex === POINTS ? 'p.' : 'd.') + name, gl.getUniformLocation(program, name))
    }
    return program
  }

  private setup() {
    const gl = this.gl
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return false
    this.points = this.program(POINTS, POINT_INK)
    this.develop = this.program(COVER, DEVELOP)
    if (!this.points || !this.develop) return false
    this.coverLayout = gl.createVertexArray()
    gl.bindVertexArray(this.coverLayout)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const cover = gl.getAttribLocation(this.develop, 'at')
    gl.enableVertexAttribArray(cover)
    gl.vertexAttribPointer(cover, 2, gl.FLOAT, false, 0, 0)
    this.pointLayout = gl.createVertexArray()
    this.pointBuffer = gl.createBuffer()
    gl.bindVertexArray(this.pointLayout)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer)
    for (const [name, size, offset] of [['at', 4, 0], ['tint', 2, 16]] as const) {
      const where = gl.getAttribLocation(this.points, name)
      gl.enableVertexAttribArray(where)
      gl.vertexAttribPointer(where, size, gl.FLOAT, false, POINT * 4, offset)
    }
    return true
  }

  private target(w: number, h: number): Target {
    const gl = this.gl!
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value)
    const buffer = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    return { texture, buffer }
  }

  private free() {
    for (const t of [this.grains, this.cloud]) {
      if (!t) continue
      this.gl?.deleteTexture(t.texture)
      this.gl?.deleteFramebuffer(t.buffer)
    }
    this.grains = this.cloud = undefined
  }

  join(user: object) {
    this.users.add(user)
  }

  leave(user: object) {
    this.users.delete(user)
    if (this.users.size) return
    this.free()
    this.cv.width = this.cv.height = 1
  }

  /** Draws `count` points and paints the result over the whole of `ctx`, which is `w` by `h` CSS px */
  render(ctx: CanvasRenderingContext2D, w: number, h: number, data: Float32Array, count: number, light: Light, s: Shape, front: number, time: number) {
    const gl = this.gl!
    const { at, cv } = this
    const dpr = Math.min(ctx.canvas.width / w, 2, Math.sqrt(MAX_PIXELS / (w * h)))
    const pw = Math.ceil(w * dpr)
    const ph = Math.ceil(h * dpr)
    // Grows only, so elements of different sizes don't reallocate it in turn
    if (cv.width < pw || cv.height < ph || !this.grains) {
      this.free()
      cv.width = Math.max(cv.width, pw)
      cv.height = Math.max(cv.height, ph)
      this.grains = this.target(cv.width, cv.height)
      this.cloud = this.target(Math.ceil(cv.width / CLOUD), Math.ceil(cv.height / CLOUD))
    }
    const color = (name: string, c: { r: number, g: number, b: number }) => gl.uniform3f(at.get(name)!, c.r / 255, c.g / 255, c.b / 255)

    gl.useProgram(this.points!)
    gl.bindVertexArray(this.pointLayout!)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer!)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW, 0, count * POINT)
    gl.uniform2f(at.get('p.uSize')!, w, h)
    gl.uniform1f(at.get('p.uRich')!, light.dark ? 1.3 : 0)
    color('p.uMain', light.main)
    color('p.uCool', light.cool)
    color('p.uSoft', light.soft)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.clearColor(0, 0, 0, 0)
    for (const [target, scale] of [[this.grains!, 1], [this.cloud!, CLOUD]] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer)
      gl.viewport(0, 0, pw / scale, ph / scale)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(at.get('p.uDpr')!, dpr / scale)
      gl.uniform1f(at.get('p.uHaze')!, scale > 1 ? 1 : 0)
      gl.drawArrays(gl.POINTS, 0, count)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, pw, ph)
    gl.disable(gl.BLEND)
    gl.useProgram(this.develop!)
    gl.bindVertexArray(this.coverLayout!)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.cloud!.texture)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.grains!.texture)
    gl.uniform1i(at.get('d.uGrains')!, 0)
    gl.uniform1i(at.get('d.uCloud')!, 1)
    gl.uniform2f(at.get('d.uSize')!, w, h)
    const cw = Math.ceil(cv.width / CLOUD)
    const ch = Math.ceil(cv.height / CLOUD)
    gl.uniform2f(at.get('d.uCloudScale')!, Math.floor(pw / CLOUD) / pw / cw, Math.floor(ph / CLOUD) / ph / ch)
    gl.uniform4f(at.get('d.uShape')!, s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2)
    gl.uniform1f(at.get('d.uRadius')!, s.r)
    gl.uniform1f(at.get('d.uDpr')!, dpr)
    gl.uniform1f(at.get('d.uDark')!, light.dark ? 1 : 0)
    gl.uniform1f(at.get('d.uFront')!, front)
    gl.uniform1f(at.get('d.uTime')!, time % 500)
    color('d.uCore', light.core)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    ctx.globalAlpha = 1
    ctx.drawImage(cv, 0, cv.height - ph, pw, ph, 0, 0, w, h)
  }
}

let room: Darkroom | undefined

/** The shared renderer, or undefined where WebGL 2 or float buffers are missing */
export function darkroom() {
  if (!room || (room.ready && room.lost)) room = new Darkroom()
  return room.ready && !room.lost ? room : undefined
}
