import type { MaybeRefOrGetter, Ref } from 'vue'
import { clamp01, GATHER, gatherAt, LENGTH, rand, RELEASE, rgba, smooth, TAU, usePsychicField, type Engine, type Frame, type PsychicOptions, type Rgb, type Subject } from './field'

export type { PsychicBurst, PsychicOptions, PsychicOrigin, PsychicPreset } from './field'

const VERTEX = `
attribute vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`

const FRAGMENT = `
precision highp float;
uniform vec2 uSize;
uniform float uDpr, uTime, uDark, uRadius, uAura, uLift;
uniform vec2 uCentre, uHalf, uFloat;
uniform vec2 uTurn;
uniform vec4 uWave[4];
uniform vec4 uWaveMore[4];
uniform vec4 uFocus;
uniform vec4 uBlast;
uniform vec3 uDeep, uBase, uWarm, uCore;

float hash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z) * 2. - 1.;
}
float fbm(vec3 p) {
  return noise(p) * .55 + noise(p * 2.03 + 7.1) * .28 + noise(p * 4.1 + 3.7) * .14;
}
float box(vec2 p) {
  vec2 q = abs(p) - uHalf + uRadius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
}
float line(float d, float w) { return w * w / (d * d + w * w) * exp(-abs(d) / 16.); }

// Height of the pressure wave, x in wave widths from the front
float crest(float x) {
  return exp(-x * x * .5) + .42 * exp(-(x + 3.4) * (x + 3.4) * .42) + .2 * exp(-(x + 6.6) * (x + 6.6) * .36);
}
// Light piles up where a lens folds it: brightness is the inverse of how far the rays spread
float caustic(float x, float k) {
  float e = .06;
  float bend = (crest(x + e) - 2. * crest(x) + crest(x - e)) / (e * e);
  return min(1. / (abs(1. + k * bend) + .11) - .9, 7.);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, gl_FragCoord.y) / uDpr;
  px.y = uSize.y - px.y;
  vec2 world = px - uCentre;
  vec2 p = world - uFloat;
  p = vec2(p.x * uTurn.x + p.y * uTurn.y, p.y * uTurn.x - p.x * uTurn.y);
  float solid = box(p);
  vec4 light = vec4(0.);
  vec2 bent = p;
  float stir = 0.;

  // A focus is a point mass: everything behind it is drawn round it
  float hold = uFocus.z;
  vec2 fp = p - uFocus.xy;
  float fr = length(fp) + .001;
  if (hold > 0.) {
    float ein = 20. * hold * uFocus.w;
    bent -= fp * min(ein * ein / (fr * fr + 30.), 3.) * smoothstep(120., 20., fr);
  }

  for (int i = 0; i < 4; i++) {
    vec4 w = uWave[i];
    if (w.w <= 0.) continue;
    vec4 m = uWaveMore[i];
    vec2 o = p - w.xy;
    // An oval front reaches every side of a wide element at about the same time
    float reach = length(o * vec2(m.w, 1.)) + .001;
    vec2 dir = o / (length(o) + .001);
    // The front runs ahead in places, so the ring breathes instead of being compass drawn
    float uneven = noise(vec3(dir * 1.7, m.z + w.z * .9));
    float x = (reach * (1. + uneven * .022) - m.x) / m.y;
    float h = crest(x) * w.w;
    bent -= dir * h * 9.;
    stir += h;
    float k = (.62 + .38 * uneven) * (.55 + .75 * w.w);
    float rim = smoothstep(-13., -1., x) * w.w * mix(1.9, 1.15, uDark);
    float inside = mix(.36, 1., smoothstep(-2., 2., solid));
    light.x += max(0., caustic(x + .34, k * .92)) * rim * .17 * inside;
    light.y += max(0., caustic(x, k)) * rim * .2 * inside;
    light.z += max(0., caustic(x - .34, k * 1.08)) * rim * .17 * inside;
    light.w += pow(max(0., caustic(x, k)) * .22, 2.4) * rim * .8 * inside;
    // The thin air the wave leaves behind still glows
    light.y += exp(-abs(x + 3.) * .42) * w.w * .1 * inside;

    // Afterimages of the element, shed one by one and dragged along by the wave
    float t = w.z;
    for (int j = 0; j < 3; j++) {
      float n = float(j);
      float born = .05 + n * .08;
      float life = clamp((t - born) / .75, 0., 1.);
      float show = smoothstep(0., .12, life) * (1. - life) * (1. - life) * w.w * (1. - n * .2);
      float grow = (1. - (1. - life) * (1. - life)) * (13. + n * 13.);
      vec2 q = p + dir * h * -7.;
      float d = box(q) - grow;
      light.x += line(d + 1.4, 1.3) * show * .42;
      light.y += line(d, 1.1) * show * .5;
      light.z += line(d - 1.4, 1.3) * show * .42;
    }
  }

  float d = box(bent);
  float power = max(uAura, uLift * .85);
  // Beyond this distance nothing of the aura is left
  if (power > .002 && abs(d) < 80.) {
    vec2 up = vec2(0., uTime * 26.);
    vec3 q = vec3((bent + up) * .017, uTime * .16);
    vec2 warp = vec2(fbm(q), fbm(q + 19.7));
    float body = fbm(vec3((bent + up * 1.25) * vec2(.024, .015) + warp * 1.25, uTime * .2));
    float ridge = 1. - abs(fbm(vec3((bent + up * 1.7) * vec2(.036, .014) + warp * 1.9 + 5., uTime * .24)) * 1.9);
    float top = clamp(.5 - bent.y / (uHalf.y * 2. + 30.), 0., 1.);
    float tall = mix(5., 21., power) * (.72 + top * .75) * (1. + warp.x * .8);
    float air = smoothstep(-1.5, 1.5, d) * exp(-max(d, 0.) / tall) * smoothstep(mix(40., 70., top), 14., d);
    float veil = smoothstep(-.35, .7, body + .12);
    float wisp = pow(clamp(ridge, 0., 1.), mix(6., 2.6, smoothstep(0., 34., d))) * smoothstep(-.55, .35, body);
    float close = exp(-max(d, 0.) / 5.);
    float fire = air * (.35 + .65 * power);
    light.x += fire * veil * .8;
    light.y += fire * (veil * .42 + wisp * .75);
    light.z += fire * wisp * (.5 + warp.y) * .75;
    light.w += fire * wisp * wisp * (.24 + close * .5) * (.4 + .6 * power);
    // Light clings to the outline and seeps a little way in
    float seep = line(d, 1.1) * (.55 + .45 * body) + exp(-abs(d) / 5.) * .22;
    light.y += seep * (.3 + .7 * power);
    light.w += line(d, .8) * power * (.18 + .4 * wisp);
  }
  else light.y += line(d, 1.1) * min(1., stir + hold) * .7;
  light.w += line(d, 1.) * min(1., stir * stir) * .35;

  // Floating: rings of pressed space under the element hold it up
  if (uLift > 0.) {
    vec2 g = vec2(world.x / (uHalf.x * .82 + 10.), (world.y - uHalf.y - 15.) / 13.);
    float r = length(g);
    float under = smoothstep(-2., 5., solid) * uLift;
    float press = pow(.5 + .5 * sin(r * 8. + uTime * 6.), 2.) * exp(-r * r * 2.6);
    light.y += (press * .3 + exp(-r * r * 2.) * .42) * under;
    light.z += press * under * .12 + exp(-r * r * 9.) * under * .22;
  }

  if (hold > 0.) {
    float g = hold;
    // Angle as a direction keeps the streaks seamless; the twist tightens towards the middle
    float lr = log(fr + 3.);
    float a = atan(fp.y, fp.x) + lr * 1.5 - uTime * 3.;
    float flow = uTime * 3.4;
    float s1 = noise(vec3(cos(a) * 3.1, sin(a) * 3.1, lr * 1.6 + flow));
    float s2 = noise(vec3(cos(a) * 7.3, sin(a) * 7.3, lr * 1.2 + flow * 1.3 + 9.));
    float streak = pow(clamp(1. - abs(s1 * .75 + s2 * .5) * 2.1, 0., 1.), 3.);
    float wide = mix(74., 13., g * g);
    float cloud = exp(-pow(fr / wide, 2.)) * smoothstep(92., 48., fr) * smoothstep(0., .25, g);
    light.x += cloud * (.3 + .5 * streak) * .8;
    light.y += cloud * streak * .95;
    light.z += cloud * streak * smoothstep(0., 40., fr) * .6;
    light.w += cloud * pow(streak, 2.5) * g * .7;
    float ein = 20. * g * uFocus.w;
    light.y += line(fr - ein, 2.4) * g * .75;
    light.w += line(fr - ein, .8) * g * g * (.65 + .35 * sin(atan(fp.y, fp.x) * 2. + uTime * 9.));
    light.w += g * g * 7. / (fr * fr + 5.);
    light.z += g * g * 24. / (fr * fr + 34.);
  }

  // The release throws the gathered light out in rays
  if (uBlast.w > 0.) {
    vec2 b = p - uBlast.xy;
    float r = length(b) + .001;
    vec2 u = b / r;
    float rays = noise(vec3(u * 9., uBlast.w * .7 + 3.)) * .5 + noise(vec3(u * 21., 5.)) * .55;
    rays = pow(clamp(.56 + rays * .7, 0., 1.), 2.6);
    float head = uBlast.z * (.7 + rays * .5);
    float body = smoothstep(head, head * .35, r) * smoothstep(head * .02 - 20., head * .55, r);
    float fade = uBlast.w * uBlast.w;
    light.y += rays * body * fade * .95;
    light.z += rays * rays * body * fade * .6;
    light.w += rays * rays * body * fade * .75 + pow(uBlast.w, 6.) * exp(-r / 15.) * mix(.5, 3.2, uDark);
    light.x += exp(-r / 26.) * fade * mix(.3, .7, uDark);
    light.y += exp(-r * r / 900.) * fade * uBlast.w * mix(.3, .8, uDark);
  }

  // Nothing may reach the border of the canvas
  vec2 rim = min(px, uSize - px);
  light *= smoothstep(0., 22., min(rim.x, rim.y));

  float grain = (hash(vec3(gl_FragCoord.xy, 3.)) - .5) / 255.;
  if (uDark > .5) {
    vec3 c = uDeep * light.x + uBase * light.y + uWarm * light.z + uCore * light.w;
    c = 1. - exp(-c * 1.35);
    c = max(c + grain * step(.004, c), 0.);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }
  else {
    float sum = dot(light, vec4(1.)) + .0001;
    vec3 c = (uDeep * light.x + uBase * light.y + uWarm * light.z + uCore * light.w * 1.6) / (sum + light.w * .6);
    float a = 1. - exp(-(light.x * .75 + light.y + light.z * .9 + light.w * 1.5) * 1.05);
    a = clamp(a + grain * step(.004, a), 0., .96);
    gl_FragColor = vec4(c * a, a);
  }
}`

const NAMES = ['uSize', 'uDpr', 'uTime', 'uDark', 'uRadius', 'uAura', 'uLift', 'uCentre', 'uHalf', 'uFloat', 'uTurn', 'uWave', 'uWaveMore', 'uFocus', 'uBlast', 'uDeep', 'uBase', 'uWarm', 'uCore'] as const
type Uniforms = Record<typeof NAMES[number], WebGLUniformLocation | null>

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
class Glass {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGLRenderingContext | null
  readonly at = {} as Uniforms
  users = 0

  constructor() {
    this.gl = this.cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
    if (this.gl && !this.build(this.gl) && !this.lost) this.gl = null
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  private build(gl: WebGLRenderingContext) {
    const program = gl.createProgram()
    if (!program) return false
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)
      if (!shader) return false
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const at = gl.getAttribLocation(program, 'at')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    for (const name of NAMES) this.at[name] = gl.getUniformLocation(program, name)
    return true
  }

  /** Grows only, so instances of different sizes don't reallocate it in turn */
  fit(w: number, h: number) {
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

let glass: Glass | undefined
function shared() {
  if (!glass || glass.lost) glass = new Glass()
  return glass
}

interface Mote { tilt: number, wide: number, tall: number, speed: number, phase: number, size: number }

const MAX_PIXELS = 1_100_000
/** Px per layout px in the lighter version */
const LIGHT_DENSITY = 1.25

function createLens(): Engine {
  const waves = new Float32Array(16)
  const more = new Float32Array(16)
  const focus = new Float32Array(4)
  const blast = new Float32Array(4)
  let own: Glass | undefined
  let motes: Mote[] = []

  /** Fills the uniforms for one element's bursts */
  function read(s: Subject) {
    waves.fill(0)
    more.fill(0)
    focus.fill(0)
    blast.fill(0)
    const { shape: g } = s
    let n = 0
    for (const b of s.bursts) {
      const burst = b.preset === 'focus' ? b.age - RELEASE : b.preset === 'pulse' ? b.age : -1
      if (b.preset === 'focus') {
        const gather = gatherAt(b.age)
        if (gather > 0) focus.set([b.x, b.y, gather, (0.8 + b.power * 0.2) * (1 - 0.38 * smooth(GATHER, RELEASE, b.age) + 0.05 * Math.sin(b.age * 60))])
      }
      if (burst < 0 || n > 3) continue
      const strong = b.preset === 'focus' ? 1.2 : 1
      const life = clamp01(burst / (LENGTH.pulse - 0.1))
      const flat = ((g.h / 2 + 74) / (g.w / 2 + 74)) ** 0.85
      const far = g.h / 2 + 74
      // The front starts at the press and grows into a ring round the whole element
      const drift = (1 - life) ** 2.3
      waves.set([b.x * drift, b.y * drift, burst, Math.min(1.35, b.power * strong) * smooth(0, 0.05, life) * (1 - life) ** 1.05], n * 4)
      more.set([far * (1 - (1 - life) ** 2.3), 4.6 + life * 6.5, b.seed, flat], n * 4)
      n++
      if (b.preset === 'focus') {
        const fade = clamp01(1 - burst / 0.62)
        blast.set([b.x, b.y, far * 1.05 * (1 - (1 - clamp01(burst / 0.5)) ** 2.6), fade])
      }
    }
  }

  function render(f: Frame, s: Subject, view: Glass, gl: WebGLRenderingContext) {
    const { at } = view
    const { ink, shape: g, pose } = s
    const dpr = Math.min(f.dpr, f.light ? LIGHT_DENSITY : 2, Math.sqrt(MAX_PIXELS / (f.w * f.h)))
    const w = Math.ceil(f.w * dpr)
    const h = Math.ceil(f.h * dpr)
    view.fit(w, h)
    gl.viewport(0, 0, w, h)
    const turn = pose.turn * Math.PI / 180
    gl.uniform2f(at.uSize, f.w, f.h)
    gl.uniform1f(at.uDpr, dpr)
    gl.uniform1f(at.uTime, f.time % 600)
    gl.uniform1f(at.uDark, ink.dark ? 1 : 0)
    gl.uniform1f(at.uRadius, g.r)
    gl.uniform1f(at.uAura, s.aura)
    gl.uniform1f(at.uLift, s.lift)
    gl.uniform2f(at.uCentre, s.x, s.y)
    gl.uniform2f(at.uHalf, g.w / 2 * pose.scale, g.h / 2 * pose.scale)
    gl.uniform2f(at.uFloat, pose.x, pose.y)
    gl.uniform2f(at.uTurn, Math.cos(turn), Math.sin(turn))
    gl.uniform4fv(at.uWave, waves)
    gl.uniform4fv(at.uWaveMore, more)
    gl.uniform4fv(at.uFocus, focus)
    gl.uniform4fv(at.uBlast, blast)
    const tint = (where: WebGLUniformLocation | null, c: Rgb) => gl.uniform3f(where, c.r / 255, c.g / 255, c.b / 255)
    tint(at.uDeep, ink.deep)
    tint(at.uBase, ink.base)
    tint(at.uWarm, ink.warm)
    tint(at.uCore, ink.core)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    f.ctx.globalCompositeOperation = ink.dark ? 'lighter' : 'source-over'
    f.ctx.drawImage(view.cv, 0, view.cv.height - h, w, h, 0, 0, w / dpr, h / dpr)
  }

  /** Motes on tilted orbits; the far half passes behind the element */
  function orbit(f: Frame, s: Subject) {
    const { ctx } = f
    const { ink, shape: g, lift } = s
    if (!motes.length) {
      motes = Array.from({ length: 16 }, (_, i) => ({
        tilt: rand(-0.16, 0.16), wide: rand(14, 40), tall: rand(0.16, 0.5), speed: rand(1.7, 3) * (1 - i % 3 * 0.12), phase: rand(0, TAU), size: rand(0.7, 1.5),
      }))
    }
    ctx.save()
    ctx.translate(s.x + s.pose.x, s.y + s.pose.y * 0.6)
    ctx.lineCap = 'round'
    ctx.globalCompositeOperation = ink.dark ? 'lighter' : 'source-over'
    for (const m of motes) {
      const a = g.w / 2 + m.wide * (1.5 - 0.5 * lift)
      const b = (g.h / 2 + m.wide * 0.7) * m.tall
      let px = 0
      let py = 0
      for (let k = 7; k >= 0; k--) {
        const t = m.phase + (f.time - k * 0.022) * m.speed
        const x0 = Math.cos(t) * a
        const y0 = Math.sin(t) * b
        const x = x0 * Math.cos(m.tilt) - y0 * Math.sin(m.tilt)
        const y = x0 * Math.sin(m.tilt) + y0 * Math.cos(m.tilt)
        const z = Math.sin(t)
        const hidden = z < 0 && Math.abs(x) < g.w / 2 + 1 && Math.abs(y) < g.h / 2 + 1
        const near = 0.62 + 0.38 * z
        if (k < 7 && !hidden) {
          ctx.beginPath()
          ctx.moveTo(px, py)
          ctx.lineTo(x, y)
          ctx.lineWidth = m.size * near * (1 - k / 9) * 1.5
          ctx.strokeStyle = rgba(k ? ink.base : ink.core, lift * near * (1 - k / 7.5) * (k ? 0.6 : 1))
          ctx.stroke()
          if (!k) {
            const r = m.size * near * 5
            const glow = ctx.createRadialGradient(x, y, 0, x, y, r)
            glow.addColorStop(0, rgba(ink.core, lift * near * (ink.dark ? 1 : 0.5)))
            glow.addColorStop(0.22, rgba(ink.warm, lift * near * (ink.dark ? 0.6 : 0.2)))
            glow.addColorStop(1, rgba(ink.base, 0))
            ctx.fillStyle = glow
            ctx.beginPath()
            ctx.arc(x, y, r, 0, TAU)
            ctx.fill()
          }
        }
        px = x
        py = y
      }
    }
    ctx.restore()
  }

  /** Without WebGL: the outline's glow and nothing else */
  function plain(f: Frame, s: Subject) {
    const { shape: g, ink } = s
    let level = s.aura * 0.8
    for (const b of s.bursts) level = Math.max(level, b.preset === 'lift' ? s.lift : Math.sin(clamp01(b.age / LENGTH[b.preset]) * Math.PI))
    for (const [width, alpha] of [[14, 0.12], [6, 0.25], [1.5, 0.9]] as const) {
      f.ctx.beginPath()
      f.ctx.roundRect(s.x + s.pose.x - g.w / 2, s.y + s.pose.y - g.h / 2, g.w, g.h, g.r)
      f.ctx.lineWidth = width
      f.ctx.strokeStyle = rgba(ink.base, alpha * level)
      f.ctx.stroke()
    }
  }

  return {
    draw(f, subjects) {
      if (!subjects.length) return false
      // A lost context never comes back, so every instance takes the new one
      if (!own || own.lost) {
        own?.leave()
        own = shared()
        own.users++
      }
      for (const s of subjects) {
        const gl = own.gl
        if (gl && !own.lost) {
          read(s)
          render(f, s, own, gl)
        }
        else plain(f, s)
        if (s.lift > 0) orbit(f, s)
      }
      return false
    },
    clear() {
      own?.leave()
      own = undefined
      motes = []
    },
  }
}

/** The force as a lens: a shader bends the light round the element, with waves, a drifting aura and a point of gravity */
export function useLensPsychicForce(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PsychicOptions> = {},
) {
  return usePsychicField(canvas, target, options, createLens())
}
