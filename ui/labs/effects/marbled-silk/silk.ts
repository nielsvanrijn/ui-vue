import { STRIP } from './colours'
import { createField } from './field'

/** How far a pixel is carried along with full folds, in units of the pattern */
const REACH = 5

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`

// Every pixel is carried along a slowly changing flow, and takes its colour from where it ends up.
// Neighbours that end up in different places leave a crease between them.
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 size, origin;
uniform float time, scale, folds, bands, cell;
uniform int steps;
uniform sampler2D strip, field;
out vec4 colour;

vec2 row(ivec2 c, vec3 w) {
  return w.x * texelFetch(field, c, 0).rg + w.y * texelFetch(field, c + ivec2(1, 0), 0).rg + w.z * texelFetch(field, c + ivec2(2, 0), 0).rg;
}

// The field between its grid points, as a quadratic spline. The card's own mixing is too coarse: the creases fray
vec2 look(vec2 p) {
  vec2 at = (p - origin) / cell + .5;
  vec2 i = floor(at), f = at - i, g = 1. - f;
  vec3 x = vec3(.5 * g.x * g.x, .5 + f.x * g.x, .5 * f.x * f.x);
  vec3 y = vec3(.5 * g.y * g.y, .5 + f.y * g.y, .5 * f.y * f.y);
  ivec2 c = ivec2(i) - 1;
  return y.x * row(c, x) + y.y * row(c + ivec2(0, 1), x) + y.z * row(c + ivec2(0, 2), x);
}

vec2 flow(vec2 p) {
  float angle = look(p).r;
  return vec2(cos(angle), sin(angle));
}

vec2 place(vec2 pixel) {
  return (pixel - .5 * size) / min(size.x, size.y) * scale;
}

float trace(vec2 pixel) {
  vec2 p = place(pixel);
  float h = folds / float(steps);
  for (int i = 0; i < steps; i++) p += h * flow(p);
  return (look(p).g + p.x * .1 + p.y * .07) * bands + time * .02;
}

void main() {
  float at = trace(gl_FragCoord.xy);
  // A crease runs along the flow, so one look across it finds those that fall between two pixels
  vec2 along = flow(place(gl_FragCoord.xy));
  float change = max(fwidth(at), abs(trace(gl_FragCoord.xy + vec2(-along.y, along.x)) - at));
  vec3 sum = textureLod(strip, vec2(at, .5), 0.).rgb;
  // Only the creases need more than one look
  if (change > .01) {
    float lod = clamp(log2(change * 512. * .3), 0., 9.);
    sum = vec3(0.);
    for (int i = 0; i < 8; i++) {
      vec2 off = vec2(float(i) + .5, mod(float(i) * 3. + 1.5, 8.)) / 8. - .5;
      sum += textureLod(strip, vec2(trace(gl_FragCoord.xy + off * 1.3), .5), lod).rgb / 8.;
    }
  }
  colour = vec4(sum, 1.);
}`

export interface SilkLook { time: number, scale: number, folds: number, bands: number, seed: number, steps: number }

/** Returns undefined when WebGL is missing or refuses */
export function createSilk(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!gl) return
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, 'corner')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const places = { size: at('size'), origin: at('origin'), time: at('time'), scale: at('scale'), folds: at('folds'), bands: at('bands'), cell: at('cell'), steps: at('steps') }

  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.uniform1i(at('strip'), 0)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST)
  gl.uniform1i(at('field'), 1)

  return {
    setStrip(strip: Float32Array) {
      gl.activeTexture(gl.TEXTURE0)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, STRIP, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(strip))
      gl.generateMipmap(gl.TEXTURE_2D)
    },
    draw(look: SilkLook) {
      const { width, height } = canvas
      const unit = look.scale / Math.min(width, height)
      const reach = REACH * look.folds
      const field = createField(width * unit, height * unit, reach, look.seed, look.time)
      gl.activeTexture(gl.TEXTURE1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, field.cols, field.rows, 0, gl.RG, gl.FLOAT, field.data)
      gl.viewport(0, 0, width, height)
      gl.uniform2f(places.size, width, height)
      gl.uniform2f(places.origin, field.left, field.bottom)
      gl.uniform1f(places.cell, field.step)
      gl.uniform1f(places.folds, reach)
      gl.uniform1f(places.time, look.time)
      gl.uniform1f(places.scale, look.scale)
      gl.uniform1f(places.bands, look.bands)
      gl.uniform1i(places.steps, look.steps)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
