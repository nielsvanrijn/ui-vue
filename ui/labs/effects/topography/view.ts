import { PAD, type Land } from './land'

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`

/**
 * What every map shader starts with. `land(p)` gives height, slope and curvature on a smooth spline through
 * the grid; `reach` gives the distance in px to where the surface meets a level, from its slope and curvature,
 * so a line keeps its width on steep and nearly flat ground alike.
 */
export const LAND = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uLand;
uniform vec2 uSize;
uniform float uCell, uDpr, uLevels, uWidth, uDark;
uniform vec3 uInk;
out vec4 o;

struct Ground { float h; vec2 slope; float bend; };

Ground land(vec2 p) {
  vec2 q = p / uCell + ${PAD}.;
  ivec2 i = ivec2(floor(q));
  vec2 f = q - vec2(i), g = 1. - f;
  vec4 wx = vec4(g.x * g.x * g.x, 3. * f.x * f.x * f.x - 6. * f.x * f.x + 4., 3. * g.x * g.x * g.x - 6. * g.x * g.x + 4., f.x * f.x * f.x) / 6.;
  vec4 wy = vec4(g.y * g.y * g.y, 3. * f.y * f.y * f.y - 6. * f.y * f.y + 4., 3. * g.y * g.y * g.y - 6. * g.y * g.y + 4., f.y * f.y * f.y) / 6.;
  vec4 dx = vec4(-g.x * g.x, 3. * f.x * f.x - 4. * f.x, 4. * g.x - 3. * g.x * g.x, f.x * f.x) / 2.;
  vec4 dy = vec4(-g.y * g.y, 3. * f.y * f.y - 4. * f.y, 4. * g.y - 3. * g.y * g.y, f.y * f.y) / 2.;
  vec4 cx = vec4(g.x, 3. * f.x - 2., 3. * g.x - 2., f.x);
  vec4 cy = vec4(g.y, 3. * f.y - 2., 3. * g.y - 2., f.y);
  float h = 0.;
  vec2 d = vec2(0.);
  vec3 c = vec3(0.);
  for (int n = 0; n < 4; n++) {
    ivec2 at = i + ivec2(-1, n - 1);
    vec4 row = vec4(texelFetch(uLand, at, 0).r, texelFetch(uLand, at + ivec2(1, 0), 0).r, texelFetch(uLand, at + ivec2(2, 0), 0).r, texelFetch(uLand, at + ivec2(3, 0), 0).r);
    float v = dot(row, wx), s = dot(row, dx);
    h += v * wy[n];
    d += vec2(s * wy[n], v * dy[n]);
    c += vec3(dot(row, cx) * wy[n], s * dy[n], v * cy[n]);
  }
  d *= uLevels / uCell;
  c *= uLevels / (uCell * uCell);
  float steep = dot(d, d);
  float bend = steep > 1e-12 ? (d.x * d.x * c.x + 2. * d.x * d.y * c.y + d.y * d.y * c.z) / steep : 0.;
  return Ground((h - .5) * uLevels, d, bend);
}

float reach(Ground a, float level) {
  float up = level - a.h, steep = length(a.slope);
  float s = steep * steep + 2. * a.bend * up;
  return s <= 0. ? 1e3 : 2. * abs(up) / max(steep + sqrt(s), 1e-6);
}

/** Coverage of a line of this width at this distance, over one device pixel */
float stroke(float far, float width) { return clamp((width * .5 - far) * uDpr + .5, 0., 1.) * min(1., width * uDpr); }
`

export interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

/** One WebGL context for every map on the page; each copies its part onto its own 2D canvas */
export class View {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGL2RenderingContext | null
  users = 0
  private programs = new Map<string, Program | undefined>()
  private texture: WebGLTexture | null = null
  private empty: WebGLVertexArrayObject | null = null

  constructor() {
    this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
    this.cv.addEventListener('webglcontextlost', () => {
      this.programs.clear()
      this.texture = this.empty = null
    })
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && !this.lost
  }

  private program(fragment: string): Program | undefined {
    if (this.programs.has(fragment)) return this.programs.get(fragment)
    const gl = this.gl!
    const id = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, LAND + fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(id, shader)
    }
    gl.linkProgram(id)
    let made: Program | undefined
    if (gl.getProgramParameter(id, gl.LINK_STATUS)) {
      made = { id, at: {} }
      const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < n; i++) {
        const { name } = gl.getActiveUniform(id, i)!
        made.at[name] = gl.getUniformLocation(id, name)
      }
    }
    this.programs.set(fragment, made)
    return made
  }

  /** Draws the land with a shader and copies it to the 2D canvas; false when that is not possible */
  draw(ctx: CanvasRenderingContext2D, land: Land, fragment: string, dpr: number, values: Record<string, number | number[]>) {
    if (!this.ok) return false
    const gl = this.gl!
    const p = this.program(fragment)
    if (!p) return false
    const { width: w, height: h } = ctx.canvas
    // It only grows, so maps of different sizes don't reallocate it in turn
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    this.empty ??= gl.createVertexArray()
    this.texture ??= gl.createTexture()
    gl.bindVertexArray(this.empty)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, land.nx, land.ny, 0, gl.RED, gl.FLOAT, land.heights)
    gl.viewport(0, 0, w, h)
    gl.disable(gl.BLEND)
    gl.useProgram(p.id)
    gl.uniform1i(p.at.uLand ?? null, 0)
    gl.uniform2f(p.at.uSize ?? null, land.w, land.h)
    gl.uniform1f(p.at.uCell ?? null, land.cell)
    gl.uniform1f(p.at.uDpr ?? null, dpr)
    for (const name in values) {
      const at = p.at[name]
      const v = values[name]!
      if (!at) continue
      if (typeof v === 'number') gl.uniform1f(at, v)
      else if (v.length === 2) gl.uniform2f(at, v[0]!, v[1]!)
      else gl.uniform3f(at, v[0]!, v[1]!, v[2]!)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(this.cv, 0, this.cv.height - h, w, h, 0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
    return true
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

/** Without WebGL2: the same lines as straight pieces from cell to cell */
export function plainMap(ctx: CanvasRenderingContext2D, land: Land, levels: number, width: number) {
  const { heights, nx, ny, cell } = land
  const p = [0, 0, 0, 0, 0, 0, 0, 0]
  ctx.beginPath()
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const at = j * nx + i
      const c = [heights[at]!, heights[at + 1]!, heights[at + nx + 1]!, heights[at + nx]!].map(v => (v - 0.5) * levels)
      for (let level = Math.ceil(Math.min(...c)); level <= Math.max(...c); level++) {
        let n = 0
        for (let e = 0; e < 4; e++) {
          const a = c[e]!
          const b = c[(e + 1) % 4]!
          if ((a < level) === (b < level)) continue
          const t = (level - a) / (b - a)
          p[n++] = (i - PAD + (e === 0 ? t : e === 1 ? 1 : e === 2 ? 1 - t : 0)) * cell
          p[n++] = (j - PAD + (e === 0 ? 0 : e === 1 ? t : e === 2 ? 1 : 1 - t)) * cell
        }
        for (let e = 0; e + 3 < n; e += 4) {
          ctx.moveTo(p[e]!, p[e + 1]!)
          ctx.lineTo(p[e + 2]!, p[e + 3]!)
        }
      }
    }
  }
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.stroke()
}
