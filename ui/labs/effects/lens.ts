/** For a vertex shader: takes a point in css px to its place on a pane, which may cover only a part of the view */
export const ON_PANE = `
uniform vec4 uMap;
vec2 onPane(vec2 p) { return p * uMap.xy + uMap.zw; }`

/** For a fragment shader: where it is, in css px from the top left of the view */
export const HERE = `
uniform vec2 uFoot;
uniform float uDpr;
vec2 here() { return uFoot + vec2(gl_FragCoord.x, -gl_FragCoord.y) / uDpr; }`

export interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

/** A rectangle in css px that grows round what is drawn */
export class Area {
  l = Infinity
  t = Infinity
  r = -Infinity
  b = -Infinity

  reset() {
    this.l = this.t = Infinity
    this.r = this.b = -Infinity
  }

  add(x: number, y: number, reach: number) {
    if (x - reach < this.l) this.l = x - reach
    if (x + reach > this.r) this.r = x + reach
    if (y - reach < this.t) this.t = y - reach
    if (y + reach > this.b) this.b = y + reach
  }

  join(o: Area) {
    this.l = Math.min(this.l, o.l)
    this.t = Math.min(this.t, o.t)
    this.r = Math.max(this.r, o.r)
    this.b = Math.max(this.b, o.b)
  }
}

/** The view a picture belongs to: its size in css px and in the px of the target */
export interface Sight { w: number, h: number, pw: number, ph: number, scale: number }

/** The part of a view that is drawn, in whole px from its top left */
export interface Pane { x: number, y: number, w: number, h: number, map: [number, number, number, number], foot: [number, number], scale: number }

/** The pane round an area, or undefined when nothing of it is in view */
export function paneOf(a: Area, s: Sight): Pane | undefined {
  const [kx, ky] = [s.pw / s.w, s.ph / s.h]
  const x = Math.max(0, Math.floor(a.l * kx))
  const y = Math.max(0, Math.floor(a.t * ky))
  const w = Math.min(s.pw, Math.ceil(a.r * kx)) - x
  const h = Math.min(s.ph, Math.ceil(a.b * ky)) - y
  if (!(w > 0 && h > 0)) return undefined
  return {
    x, y, w, h, scale: s.scale,
    map: [2 * kx / w, -2 * ky / h, -2 * x / w - 1, 2 * (y + h) / h - 1],
    foot: [x / s.scale, s.h - (s.ph - y - h) / s.scale],
  }
}

export function aim(gl: WebGL2RenderingContext, { at }: Program, p: Pane) {
  gl.uniform4fv(at.uMap ?? null, p.map)
  gl.uniform2fv(at.uFoot ?? null, p.foot)
  gl.uniform1f(at.uDpr ?? null, p.scale)
}

/** A size that holds `need` with room to spare, so a picture that spreads asks for new memory only a few times */
export const roomFor = (now: number, need: number, full: number) =>
  now >= need ? now : need * 2 >= full ? full : Math.min(full, Math.ceil(need * 1.5 / 64) * 64)

/** Size in css px of the squares a layer is divided in */
const CELL = 16

/** One layer out of focus. Only the squares that something touches are blurred and laid over the picture. */
export class Soft {
  readonly area = new Area()
  pane?: Pane
  private cells = new Uint8Array(0)
  private cols = 0
  private rows = 0
  private runs = new Float32Array(64)
  count = 0
  vao?: WebGLVertexArrayObject
  private buffer?: WebGLBuffer
  target?: Target

  /** Starts over for a view of this size in css px */
  reset(w: number, h: number) {
    this.area.reset()
    this.pane = undefined
    this.count = 0
    this.cols = Math.ceil(w / CELL)
    this.rows = Math.ceil(h / CELL)
    const n = this.cols * this.rows
    if (this.cells.length < n) this.cells = new Uint8Array(n)
    else this.cells.fill(0, 0, n)
  }

  /** Something is drawn here; `reach` is its radius with the blur included */
  mark(x: number, y: number, reach: number) {
    const l = Math.max(0, Math.floor((x - reach) / CELL))
    const r = Math.min(this.cols - 1, Math.floor((x + reach) / CELL))
    const t = Math.max(0, Math.floor((y - reach) / CELL))
    const b = Math.min(this.rows - 1, Math.floor((y + reach) / CELL))
    if (l > r || t > b) return
    // Plain loops: `fill` and arrays cost more than the few squares themselves
    for (let j = t; j <= b; j++) for (let i = l; i <= r; i++) this.cells[j * this.cols + i] = 1
  }

  /** Joins the touched squares of a row; true when there are any */
  gather(gl: WebGL2RenderingContext, quad: WebGLBuffer) {
    const { cells, cols, rows, area } = this
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (!cells[j * cols + i]) continue
        const from = i
        while (i < cols && cells[j * cols + i]) i++
        const o = this.count++ * 4
        if (o + 4 > this.runs.length) {
          const more = new Float32Array(this.runs.length * 2)
          more.set(this.runs)
          this.runs = more
        }
        const l = this.runs[o] = from * CELL
        const t = this.runs[o + 1] = j * CELL
        const r = this.runs[o + 2] = i * CELL
        const b = this.runs[o + 3] = (j + 1) * CELL
        if (l < area.l) area.l = l
        if (t < area.t) area.t = t
        if (r > area.r) area.r = r
        if (b > area.b) area.b = b
      }
    }
    if (!this.count) return false
    if (!this.vao) {
      this.vao = gl.createVertexArray()
      this.buffer = gl.createBuffer()
      gl.bindVertexArray(this.vao)
      for (const [slot, buffer, size] of [[0, quad, 2], [1, this.buffer, 4]] as const) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.enableVertexAttribArray(slot)
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 0, 0)
        gl.vertexAttribDivisor(slot, slot)
      }
      gl.bindVertexArray(null)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer!)
    gl.bufferData(gl.ARRAY_BUFFER, this.runs.subarray(0, this.count * 4), gl.DYNAMIC_DRAW)
    return true
  }
}

interface Target { w: number, h: number, fbo: WebGLFramebuffer, tex: WebGLTexture }

/** Lays a blurred layer over the picture; `vAt` is the spot in the layer's texture */
export const LAY_VERTEX = `#version 300 es
layout(location=0) in vec2 at;
layout(location=1) in vec4 iRun;
uniform vec4 uPick;
out vec2 vAt;${ON_PANE}
void main() {
  vec2 p = mix(iRun.xy, iRun.zw, at);
  vAt = p * uPick.xy + uPick.zw;
  gl_Position = vec4(onPane(p), 0., 1.);
}`

const LAY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
uniform sampler2D uSoft;
out vec4 color;
void main() { color = texture(uSoft, vAt); }`

const TAPS = 28
/** Evenly spread over a disc, written out because an array of constants is slow to index on some phones */
const disc = (taps: number) => Array.from({ length: taps }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / taps)
  const a = i * 2.399963
  return `tap(vec2(${(Math.cos(a) * r).toFixed(6)}, ${(Math.sin(a) * r).toFixed(6)}))`
}).join('\n    + ')

const blurWith = (taps: number) => `#version 300 es
precision highp float;
uniform sampler2D uLoose;
uniform vec2 uTexel;
uniform vec4 uRim;
uniform float uRadius;
out vec4 color;
vec4 tap(vec2 d) { return texture(uLoose, clamp(gl_FragCoord.xy + d * uRadius, uRim.xy, uRim.zw) * uTexel); }
void main() {
  color = (${disc(taps)}) / ${taps}.;
}`

/**
 * A round lens blur for small layers: a layer is drawn and blurred at its own size and scaled up once.
 * All of it happens before the picture itself is opened, as phones pay for every change of target.
 */
export class Lens {
  private readonly quad: WebGLBuffer
  private loose?: Target

  constructor(private readonly gl: WebGL2RenderingContext, private readonly program: (name: string, vertex: string, fragment: string) => Program | undefined, taps = TAPS) {
    this.quad = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    // Compiled up front, so the first piece out of focus doesn't hold up a frame
    this.blur(taps)
    this.plain()
  }

  private blur = (taps: number) => this.program(`blur-${taps}`, LAY_VERTEX, blurWith(taps))
  private plain = () => this.program('lay', LAY_VERTEX, LAY_FRAGMENT)

  private room(old: Target | undefined, p: Pane, s: Sight): Target {
    if (old && old.w >= p.w && old.h >= p.h) return old
    const { gl } = this
    const w = roomFor(old?.w ?? 0, p.w, s.pw)
    const h = roomFor(old?.h ?? 0, p.h, s.ph)
    if (old) {
      gl.deleteTexture(old.tex)
      gl.deleteFramebuffer(old.fbo)
    }
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR)
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    return { w, h, fbo, tex }
  }

  private open(t: Target, p: Pane) {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
    gl.viewport(0, 0, p.w, p.h)
    // Without a scissor, so nothing old has to be read back
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  private runs(soft: Soft) {
    const { gl } = this
    gl.bindVertexArray(soft.vao!)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, soft.count)
  }

  /** Draws a layer through `paint` and blurs it by `radius` css px, at `scale` px per css px */
  prepare(soft: Soft, w: number, h: number, scale: number, radius: number, paint: (p: Pane) => void, taps = TAPS) {
    const { gl } = this
    if (!soft.gather(gl, this.quad)) return
    const sight = { w, h, pw: Math.ceil(w * scale), ph: Math.ceil(h * scale), scale }
    const pane = paneOf(soft.area, sight)
    const blur = this.blur(taps)
    if (!pane || !blur) return
    this.loose = this.room(this.loose, pane, sight)
    soft.target = this.room(soft.target, pane, sight)
    this.open(this.loose, pane)
    paint(pane)
    this.open(soft.target, pane)
    gl.disable(gl.BLEND)
    gl.useProgram(blur.id)
    aim(gl, blur, pane)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.loose.tex)
    gl.uniform1i(blur.at.uLoose ?? null, 0)
    gl.uniform2f(blur.at.uTexel ?? null, 1 / this.loose.w, 1 / this.loose.h)
    // The sides of the view, where the outer px carry on
    const foot = sight.ph - pane.y - pane.h
    gl.uniform4f(blur.at.uRim ?? null, 0.5 - pane.x, 0.5 - foot, sight.pw - pane.x - 0.5, sight.ph - foot - 0.5)
    // Scaling up softens a little by itself, which comes off the radius
    gl.uniform1f(blur.at.uRadius ?? null, Math.sqrt(Math.max((radius * scale) ** 2 - 2 / 3, 0.25)))
    this.runs(soft)
    gl.enable(gl.BLEND)
    soft.pane = pane
  }

  /** Lays a prepared layer over the picture, through a program of its own if it has one */
  lay(soft: Soft, pane: Pane, own?: Program) {
    const { gl } = this
    const p = own ?? this.plain()
    if (!soft.pane || !p || !soft.target) return
    const { map } = soft.pane
    const [kx, ky] = [soft.pane.w / soft.target.w / 2, soft.pane.h / soft.target.h / 2]
    gl.useProgram(p.id)
    aim(gl, p, pane)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, soft.target.tex)
    gl.uniform1i(p.at.uSoft ?? null, 0)
    gl.uniform4f(p.at.uPick ?? null, map[0] * kx, map[1] * ky, (map[2] + 1) * kx, (map[3] + 1) * ky)
    this.runs(soft)
  }
}
