export type Rgb = [number, number, number]

export interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

/** A half-float picture in which overlapping sheets of light add up */
export interface Plate { w: number, h: number, light: WebGLTexture, open: () => void, close: () => void, free: () => void }

interface Mesh { vao: WebGLVertexArrayObject | null, index: WebGLBuffer | null, points: WebGLBuffer | null, feed: WebGLTransformFeedback | null }

const FULL = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`

const NOTHING = `#version 300 es
precision mediump float;
void main() {}`

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
class Bench {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGL2RenderingContext | null
  users = 0
  private floats = false
  private samples = 0
  private programs = new Map<string, Program>()
  private meshes = new Map<string, Mesh>()

  constructor() {
    const gl = this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
    if (!gl) return
    this.floats = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
    if (!this.floats) return
    gl.getExtension('OES_texture_half_float_linear')
    const counts = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null
    this.samples = Math.min(4, counts?.[0] ?? 0)
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && this.floats && !this.lost
  }

  /** Compiles on first use. Without a vertex shader it covers the viewport and gives `uv`. */
  use(fragment: string, vertex = FULL, keep?: string): Program {
    const gl = this.gl!
    const key = vertex + fragment
    let made = this.programs.get(key)
    if (!made) {
      const id = gl.createProgram()!
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type)!
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(id, shader)
      }
      if (keep) gl.transformFeedbackVaryings(id, [keep], gl.INTERLEAVED_ATTRIBS)
      gl.linkProgram(id)
      made = { id, at: {} }
      if (gl.getProgramParameter(id, gl.LINK_STATUS)) {
        const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
        for (let i = 0; i < n; i++) {
          const name = gl.getActiveUniform(id, i)!.name
          made.at[name.replace('[0]', '')] = gl.getUniformLocation(id, name)
        }
      }
      this.programs.set(key, made)
    }
    gl.useProgram(made.id)
    return made
  }

  /** The points and triangles of a sheet of `nx` by `ny` cells (at most 65,536 points), with room for two numbers per point */
  private mesh(nx: number, ny: number): Mesh {
    const gl = this.gl!
    const key = `${nx},${ny}`
    const known = this.meshes.get(key)
    if (known) return known
    if (this.meshes.size > 5) {
      for (const old of this.meshes.values()) {
        gl.deleteBuffer(old.index)
        gl.deleteBuffer(old.points)
        gl.deleteTransformFeedback(old.feed)
        gl.deleteVertexArray(old.vao)
      }
      this.meshes.clear()
    }
    const order = new Uint16Array(nx * ny * 6)
    for (let y = 0, i = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const a = y * (nx + 1) + x
        const c = a + nx + 1
        // Alternating diagonals leave no grain in one direction
        order.set((x + y) & 1 ? [a, a + 1, c, a + 1, c + 1, c] : [a, a + 1, c + 1, a, c + 1, c], i)
        i += 6
      }
    }
    const made: Mesh = { vao: gl.createVertexArray(), index: gl.createBuffer(), points: gl.createBuffer(), feed: gl.createTransformFeedback() }
    gl.bindVertexArray(made.vao)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made.index)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, made.points)
    gl.bufferData(gl.ARRAY_BUFFER, (nx + 1) * (ny + 1) * 8, gl.DYNAMIC_COPY)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, made.feed)
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, made.points)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
    this.meshes.set(key, made)
    return made
  }

  /** Works out `keep`, a vec2, once for every point of a sheet; `sheet` then has it as its attribute 0 */
  work(vertex: string, keep: string, nx: number, ny: number, set: (at: Program['at']) => void) {
    const gl = this.gl!
    const { feed } = this.mesh(nx, ny)
    set(this.use(NOTHING, vertex, keep).at)
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feed)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS, 0, (nx + 1) * (ny + 1))
    gl.endTransformFeedback()
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
    gl.disable(gl.RASTERIZER_DISCARD)
  }

  /** Draws a sheet of `nx` by `ny` cells, once per colour; the vertex shader places the corners by `gl_VertexID` */
  sheet(nx: number, ny: number, copies: number) {
    const gl = this.gl!
    gl.bindVertexArray(this.mesh(nx, ny).vao)
    gl.drawElementsInstanced(gl.TRIANGLES, nx * ny * 6, gl.UNSIGNED_SHORT, 0, copies)
    gl.bindVertexArray(null)
  }

  fill() {
    this.gl!.drawArrays(this.gl!.TRIANGLES, 0, 3)
  }

  plate(w: number, h: number): Plate {
    const gl = this.gl!
    const light = gl.createTexture()!
    // The halo reads up to the fifth
    const levels = Math.min(5, Math.floor(Math.log2(Math.max(w, h))) + 1)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, light)
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const into = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, into)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, light, 0)
    let fine: WebGLFramebuffer | null = null
    let store: WebGLRenderbuffer | null = null
    if (this.samples > 1) {
      store = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, store)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA16F, w, h)
      fine = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fine)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return {
      w, h, light,
      open: () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fine ?? into)
        gl.viewport(0, 0, w, h)
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE)
      },
      close: () => {
        gl.disable(gl.BLEND)
        if (fine) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fine)
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into)
          gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
          // Spares the GPU of a phone from writing all samples back to memory
          gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0])
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, light)
        gl.generateMipmap(gl.TEXTURE_2D)
        // The shared canvas only grows, so instances don't reallocate it in turn
        if (this.cv.width < w) this.cv.width = w
        if (this.cv.height < h) this.cv.height = h
        gl.viewport(0, 0, w, h)
      },
      free: () => {
        gl.deleteTexture(light)
        gl.deleteFramebuffer(into)
        gl.deleteFramebuffer(fine)
        gl.deleteRenderbuffer(store)
      },
    }
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

let shared: Bench | undefined

export type { Bench }

export function getBench() {
  if (!shared || shared.lost) shared = new Bench()
  return shared
}

/** Resolves any CSS colour (vars, oklch, …) by painting it; the last value is its alpha */
export function resolve(host: Element, css: string): [...Rgb, number] | undefined {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.color = css
  if (!probe.style.color) return undefined
  host.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const cv = document.createElement('canvas')
  cv.width = cv.height = 1
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  if (!ctx) return undefined
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return [r! / 255, g! / 255, b! / 255, a! / 255]
}
