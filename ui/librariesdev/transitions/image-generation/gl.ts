// The few parts of three.js the renderer uses, under the same names and with the same results, on raw WebGL.
// It draws one full-screen shape per material; there is no scene, camera or colour management.

export interface IUniform<T = unknown> { value: T }

export const NoBlending = 0
export const NormalBlending = 1
export const UnsignedByteType = 1009
export const FloatType = 1015
export const HalfFloatType = 1016
export type TextureDataType = typeof UnsignedByteType | typeof FloatType | typeof HalfFloatType

export class Vector2 {
  constructor(public x = 0, public y = 0) {}
  set(x: number, y: number) {
    this.x = x
    this.y = y
    return this
  }
}

/** Raw channels: no conversion between colour spaces, on the way in or out */
export class Color {
  r: number
  g: number
  b: number
  constructor(hex = 0xffffff) {
    this.r = (hex >> 16 & 255) / 255
    this.g = (hex >> 8 & 255) / 255
    this.b = (hex & 255) / 255
  }

  setRGB(r: number, g: number, b: number) {
    this.r = r
    this.g = g
    this.b = b
    return this
  }
}

export interface ShaderMaterialOptions {
  vertexShader: string
  fragmentShader: string
  defines?: Record<string, string | number>
  uniforms: Record<string, IUniform>
  blending?: typeof NoBlending | typeof NormalBlending
}

export class ShaderMaterial {
  /** Set by the renderer that compiled it */
  release: (() => void) | null = null
  constructor(readonly options: ShaderMaterialOptions) {}
  dispose() {
    this.release?.()
    this.release = null
  }
}

export class Texture {}

/** RGBA, nearest neighbour, no mipmaps, no depth */
export class WebGLRenderTarget {
  readonly texture = new Texture()
  readonly viewport = { x: 0, y: 0, z: 0, w: 0, set(x: number, y: number, z: number, w: number) { Object.assign(this, { x, y, z, w }) } }
  release: (() => void) | null = null
  constructor(public width: number, public height: number, readonly type: TextureDataType) {
    this.viewport.set(0, 0, width, height)
  }

  setSize(width: number, height: number) {
    if (width === this.width && height === this.height) return
    this.width = width
    this.height = height
    this.viewport.set(0, 0, width, height)
    this.dispose()
  }

  dispose() {
    this.release?.()
    this.release = null
  }
}

interface Program {
  program: WebGLProgram
  /** Null when the shader did not compile */
  uniforms: { name: string, type: number, location: WebGLUniformLocation }[] | null
}

type Context = WebGLRenderingContext | WebGL2RenderingContext
type Rect = [x: number, y: number, width: number, height: number]

const PRECISION = 'precision highp float;\nprecision highp int;\n'
const VERTEX_300 = '#version 300 es\n#define attribute in\n#define varying out\n#define texture2D texture\n'
// GLSL 1.00 names, so the shaders (and custom ones) keep their syntax on WebGL 2
const FRAGMENT_300 = `#version 300 es
#define varying in
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define gl_FragDepthEXT gl_FragDepth
#define texture2D texture
#define textureCube texture
#define texture2DProj textureProj
#define texture2DLodEXT textureLod
#define texture2DProjLodEXT textureProjLod
#define textureCubeLodEXT textureLod
#define texture2DGradEXT textureGrad
#define texture2DProjGradEXT textureProjGrad
#define textureCubeGradEXT textureGrad
`

export interface WebGLRendererOptions extends WebGLContextAttributes { canvas: HTMLCanvasElement }

export class WebGLRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly gl: Context
  private readonly isWebGL2: boolean
  private pixelRatio = 1
  private width: number
  private height: number
  private viewport: Rect
  private scissor: Rect
  private scissorTest = false
  private target: WebGLRenderTarget | null = null
  // Everything that lives on the GPU; emptied when the context comes back after a loss
  private programs = new WeakMap<ShaderMaterial, Program>()
  private targets = new WeakMap<WebGLRenderTarget, WebGLFramebuffer>()
  private textures = new WeakMap<Texture, WebGLTexture>()

  constructor({ canvas, ...attributes }: WebGLRendererOptions) {
    this.canvas = canvas
    const options = { depth: false, stencil: false, ...attributes }
    const gl2 = canvas.getContext('webgl2', options)
    const gl = gl2 ?? canvas.getContext('webgl', options)
    if (!gl) throw new Error('img-fx: WebGL unavailable')
    this.gl = gl
    this.isWebGL2 = !!gl2
    this.width = canvas.width
    this.height = canvas.height
    this.viewport = [0, 0, this.width, this.height]
    this.scissor = [0, 0, this.width, this.height]
    this.init()
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  private init() {
    const { gl } = this
    // Without these the matching render targets are incomplete, and the caller tries a narrower type
    for (const name of this.isWebGL2
      ? ['EXT_color_buffer_float', 'EXT_color_buffer_half_float']
      : ['OES_texture_float', 'WEBGL_color_buffer_float', 'OES_texture_half_float', 'EXT_color_buffer_half_float']) gl.getExtension(name)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  private onRestored = () => {
    this.programs = new WeakMap()
    this.targets = new WeakMap()
    this.textures = new WeakMap()
    this.target = null
    this.init()
  }

  getContext() {
    return this.gl
  }

  getPixelRatio() {
    return this.pixelRatio
  }

  setPixelRatio(value: number) {
    this.pixelRatio = value
    this.setSize(this.width, this.height)
  }

  /** CSS pixels, as with the viewport and the scissor below */
  setSize(width: number, height: number) {
    this.width = width
    this.height = height
    this.canvas.width = Math.floor(width * this.pixelRatio)
    this.canvas.height = Math.floor(height * this.pixelRatio)
    this.setViewport(0, 0, width, height)
  }

  setViewport(...rect: Rect) {
    this.viewport = rect
  }

  setScissor(...rect: Rect) {
    this.scissor = rect
  }

  setScissorTest(enabled: boolean) {
    this.scissorTest = enabled
  }

  setRenderTarget(target: WebGLRenderTarget | null) {
    const { gl } = this
    this.target = target
    gl.bindFramebuffer(gl.FRAMEBUFFER, target && (this.targets.get(target) ?? this.createTarget(target)))
  }

  /** Clears the current target and draws the material over all of its viewport */
  render(material: ShaderMaterial) {
    const { gl, target } = this
    const scale = (rect: Rect) => rect.map(v => Math.floor(v * this.pixelRatio)) as Rect
    if (target) gl.viewport(target.viewport.x, target.viewport.y, target.viewport.z, target.viewport.w)
    else gl.viewport(...scale(this.viewport))
    if (!target && this.scissorTest) {
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(...scale(this.scissor))
    }
    else { gl.disable(gl.SCISSOR_TEST) }
    gl.clear(gl.COLOR_BUFFER_BIT)

    const { program, uniforms } = this.programs.get(material) ?? this.compile(material)
    if (!uniforms) return
    gl.useProgram(program)
    let unit = 0
    for (const { name, type, location } of uniforms) {
      const value = material.options.uniforms[name]?.value
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, value instanceof Texture ? this.textures.get(value) ?? null : null)
        gl.uniform1i(location, unit++)
      }
      else if (value instanceof Vector2) { gl.uniform2f(location, value.x, value.y) }
      else if (value instanceof Color) { gl.uniform3f(location, value.r, value.g, value.b) }
      else if (typeof value === 'number') {
        if (type === gl.INT || type === gl.BOOL) gl.uniform1i(location, value)
        else gl.uniform1f(location, value)
      }
    }
    if (material.options.blending === NoBlending) gl.disable(gl.BLEND)
    else gl.enable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private compile(material: ShaderMaterial): Program {
    const { gl } = this
    const { vertexShader, fragmentShader, defines = {}, uniforms } = material.options
    const head = PRECISION + Object.entries(defines).map(([name, value]) => `#define ${name} ${value}\n`).join('')
    const program = gl.createProgram()
    const shaders = ([
      [gl.VERTEX_SHADER, `${this.isWebGL2 ? VERTEX_300 : ''}${head}attribute vec3 position;\n${vertexShader}`],
      [gl.FRAGMENT_SHADER, `${this.isWebGL2 ? FRAGMENT_300 : ''}${head}${fragmentShader}`],
    ] as const).map(([type, source]) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      return shader
    })
    gl.bindAttribLocation(program, 0, 'position')
    gl.linkProgram(program)

    const entry: Program = { program, uniforms: null }
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
      entry.uniforms = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number }, (_, i) => {
        const { name, type } = gl.getActiveUniform(program, i)!
        return { name, type, location: gl.getUniformLocation(program, name)! }
      }).filter(u => u.name in uniforms)
    }
    else if (!gl.isContextLost()) {
      console.error('img-fx: shader error', gl.getProgramInfoLog(program), ...shaders.map(s => gl.getShaderInfoLog(s)))
    }
    for (const shader of shaders) gl.deleteShader(shader)
    this.programs.set(material, entry)
    material.release = () => {
      gl.deleteProgram(program)
      this.programs.delete(material)
    }
    return entry
  }

  private createTarget(target: WebGLRenderTarget): WebGLFramebuffer {
    const { gl } = this
    const texture = gl.createTexture()!
    const framebuffer = gl.createFramebuffer()!
    let format: number = gl.RGBA
    let type: number = gl.UNSIGNED_BYTE
    if (target.type === FloatType) {
      type = gl.FLOAT
      if ('RGBA32F' in gl) format = gl.RGBA32F
    }
    else if (target.type === HalfFloatType) {
      type = 'HALF_FLOAT' in gl ? gl.HALF_FLOAT : gl.getExtension('OES_texture_half_float')?.HALF_FLOAT_OES ?? gl.UNSIGNED_BYTE
      if ('RGBA16F' in gl) format = gl.RGBA16F
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST)
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, format, target.width, target.height, 0, gl.RGBA, type, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    this.targets.set(target, framebuffer)
    this.textures.set(target.texture, texture)
    target.release = () => {
      gl.deleteFramebuffer(framebuffer)
      gl.deleteTexture(texture)
      this.targets.delete(target)
      this.textures.delete(target.texture)
    }
    return framebuffer
  }

  /** Gives the context back at once: browsers allow a page only a handful */
  dispose() {
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
