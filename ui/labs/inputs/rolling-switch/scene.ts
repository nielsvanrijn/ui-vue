import { BALL, CUT, END, LIFT } from './motion'
import type { Springs } from './motion'

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec4 pose; // ball, left, middle, right
uniform vec3 wood, stone, metal;
uniform int looks;
uniform float night;
out vec4 colour;

const float END = ${END.toFixed(5)}, BALL = ${BALL.toFixed(2)}, CUT = ${CUT.toFixed(2)}, LIFT = ${LIFT.toFixed(2)};
const float WIDE = .74, CAP = .56, LOW = .07;
const float GROOVE = .535, SUNK = .13;
// A wide, soft lamp beside the camera
const vec3 LAMP = normalize(vec3(.38, .42, .82));
const vec3 SUN = normalize(vec3(-.20, .80, -.62));

float hash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + 1.), f.x), f.y), f.z);
}
float cloud(vec3 p) { return .55 * noise(p) + .28 * noise(p * 2.1 + 7.) + .17 * noise(p * 4.3 + 3.); }

float corner(float a, float b, float r) {
  return length(max(vec2(a, b) + r, 0.)) + min(max(a, b) + r, 0.) - r;
}
float top(float lift) { return LOW + LIFT * lift + CAP; }

// Height of the groove's middle line under the ball; between two blocks it eases from one to the other
float track(float x) {
  return mix(mix(top(pose.y), top(pose.z), smoothstep(-CUT - .1, -CUT + .1, x)), top(pose.w), smoothstep(CUT - .1, CUT + .1, x)) + SUNK - .03;
}

// Distance, and what it is: 1 cap, 2 stone, 3 metal, 4 ball
vec2 block(vec3 p, float from, float to, float lift, float below) {
  float round_ = length(vec2(p.x - clamp(p.x, -END, END), p.z)) - WIDE;
  float side = max(from - p.x, p.x - to) + .003;
  float high = top(lift), foot = high - CAP;
  float cap = corner(round_, max(foot + .006 - p.y, p.y - high), .03);
  float groove = length(p - vec3(clamp(p.x, -END, END), high + SUNK, 0.)) - GROOVE;
  float k = .03, d = cap, e = -groove, m = max(k - abs(d - e), 0.) / k;
  // The cut comes last and stays sharp: blocks at one height read as one surface
  cap = corner(max(d, e) + m * m * k * .25, side, .006);
  float base = corner(corner(round_ + .012, side + .006, .02), p.y - foot, .008);
  return cap < base ? vec2(cap, 1.) : vec2(base, below);
}
vec2 near(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec2 scene(vec3 p) {
  vec2 d = vec2(length(p - vec3(pose.x, track(pose.x), 0.)) - BALL, 4.);
  d = near(d, block(p, -9., -CUT, pose.y, 2.));
  d = near(d, block(p, -CUT, CUT, pose.z, 3.));
  return near(d, block(p, CUT, 9., pose.w, 2.));
}

vec3 normal(vec3 p) {
  vec2 e = vec2(.0012, -.0012);
  return normalize(e.xyy * scene(p + e.xyy).x + e.yyx * scene(p + e.yyx).x + e.yxy * scene(p + e.yxy).x + e.xxx * scene(p + e.xxx).x);
}

// Sun through a window: soft bars of shade lie over everything
float window(vec3 p) {
  vec3 across = normalize(cross(SUN, vec3(0, 1, 0)));
  float v = dot(p, across);
  float bars = smoothstep(-.35, .35, sin(v * 2.1 + .9) + .35 * sin(v * 4.7 + 2.));
  return mix(.62, 1., bars);
}

float shade(vec3 p, float soft) {
  float lit = 1., t = .03;
  for (int i = 0; i < 28; i++) {
    float d = scene(p + SUN * t).x;
    lit = min(lit, .5 + .5 * d / (soft * t));
    if (lit < 0. || t > 5.) break;
    t += clamp(d * .8, .03, .3);
  }
  lit = max(lit, 0.);
  return lit * lit * (3. - 2. * lit);
}

float open(vec3 p, vec3 n) {
  float dark = 0., weight = 1.;
  for (int i = 1; i < 6; i++) {
    float h = .07 * float(i);
    dark += (h - scene(p + n * h).x) * weight;
    weight *= .72;
  }
  return clamp(1. - 1.5 * dark, .12, 1.);
}

// Year rings round a heart at the given place, which leans a little through the block
vec3 timber(vec3 p, vec2 heart, float seed) {
  vec2 q = p.xy - heart - vec2(.42 * p.z + .25 * p.z * p.z, .2 * p.z);
  float ring = length(q * vec2(1., .62)) * 14.5;
  ring += .9 * (noise(p * vec3(1.3, .9, 1.3) + seed) - .5) + .22 * noise(p * vec3(5., 9., 9.) + seed) + .07 * noise(p * 31.);
  float part = fract(ring), width = fwidth(ring);
  float late = pow(part, 2.6) * (1. - smoothstep(.93, 1., part));
  // Rings too fine to draw melt together
  late = mix(late, .25, smoothstep(.3, .9, width));
  float year = noise(vec3(floor(ring) * 3.7, seed, 1.)) - .5;
  float fibre = noise(p * vec3(85., 9., 60.) + seed) - .5;
  float tone = .72 * late + .16 * year + .12 * fibre + .22 * (noise(p * 1.6 + seed * 5.) - .5);
  return wood * mix(vec3(1.10, 1.09, 1.06), vec3(.62, .46, .32), clamp(tone + .05, 0., 1.));
}

float crack(vec3 p, float thin) {
  p += .16 * vec3(noise(p * 4.), noise(p * 4. + 5.), noise(p * 4. + 9.)) + .05 * vec3(noise(p * 15.), noise(p * 15. + 5.), noise(p * 15. + 9.));
  return 1. - smoothstep(0., thin, abs(noise(p * 2.6) - .5));
}
vec3 rock(vec3 p) {
  float cover = smoothstep(.44, .64, cloud(p * 1.7 + 3.));
  float mist = cloud(p * 2.3 + 8.), dust = smoothstep(.5, .72, cloud(p * 5. + 40.));
  float lines = max(crack(p * 1.25, .024) * cover, .7 * crack(p * 2.6 + 12., .034) * smoothstep(.4, .6, cloud(p * 2.1 + 31.)));
  return stone * (1.24 - .22 * mist - .13 * dust - .55 * lines);
}

vec3 sky(vec3 d) {
  float up = d.y * .5 + .5;
  vec3 c = mix(vec3(.46, .38, .30), vec3(.80, .84, .90), smoothstep(.35, .85, up));
  return c + vec3(1.9, 1.8, 1.65) * smoothstep(.72, .95, dot(d, LAMP));
}

// What polished metal mirrors: the pale floor with its bars of light, and a dark room behind
vec3 around(vec3 p, vec3 d) {
  if (d.y > -.02) return sky(d);
  float far = p.y / -d.y;
  vec3 q = p + d * far;
  float bars = smoothstep(-1., 1.05, sin(q.x * 3.4 - q.z * 2.2 + 1.4) + .35 * sin(q.x * 7.3 - q.z * 4.1));
  vec3 c = mix(vec3(.40, .34, .28), vec3(1.35, 1.30, 1.2), bars);
  return c * mix(.45, 1., smoothstep(0., .5, far)) * mix(1., .7, smoothstep(2., 5., far));
}

// Colour and cover of one look from the camera
vec4 see(vec2 pixel) {
  float yaw = -.62, pitch = .55;
  vec3 dir = -vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 right = vec3(cos(yaw), 0., -sin(yaw)), up = cross(right, dir);
  vec2 uv = (pixel - .5 * size) / size.x * 5.9;
  vec3 from = vec3(.12, .95, 0.) + right * uv.x + up * uv.y - dir * 7.;

  float t = 3., id = 0.;
  for (int i = 0; i < 90; i++) {
    vec3 p = from + dir * t;
    vec2 d = scene(p);
    // Along an edge the steps run out just before the surface
    if (d.x < .0008 || (i == 89 && d.x < .01)) { id = d.y; break; }
    if (p.y < 0. || t > 14.) break;
    t += d.x * .92;
  }

  vec3 p = from + dir * t;
  if (id < .5 || p.y < 0.) {
    p = from + dir * (-from.y / dir.y);
    float lit = shade(p + vec3(0., .002, 0.), .13);
    float fade = 1. - smoothstep(.55, 1., length(uv / vec2(2.9, 2.9 * size.y / size.x)));
    float dark = (1. - lit) * .34 + (1. - window(p)) * .2 * lit + (1. - open(p, vec3(0, 1, 0))) * .3;
    vec3 ink = mix(vec3(.37, .31, .22), vec3(.03), night);
    return vec4(ink, 1.) * clamp(dark * mix(1.5, 1.2, night), 0., 1.) * fade;
  }

  vec3 n = normal(p), base;
  float rough = .5, metallic = 0.;
  float lift = p.x < -CUT ? pose.y : p.x > CUT ? pose.w : pose.z;
  float piece = p.x < -CUT ? 1. : p.x > CUT ? 3. : 2.;
  vec3 own = p - vec3(0., LIFT * lift, 0.);
  if (id < 1.5) {
    float to = p.x < -CUT ? -CUT : p.x > CUT ? END + WIDE : CUT;
    base = timber(own - vec3(0., LOW, 0.), vec2(to - .16, CAP - .1), piece);
  }
  else if (id < 2.5) { base = rock(own + piece * 3.); rough = .2; }
  else if (id < 3.5) {
    // Polished, with a trace of fine specks
    float worn = smoothstep(.30, .55, .45 * noise(own * 26.) + .3 * noise(own * 61.) + .25 * cloud(own * 2.4 + 2.));
    base = metal * mix(.9, 1., worn);
    rough = .25;
    metallic = 1.;
    n = normalize(n + .05 * (vec3(noise(own * 5.), noise(own * 5. + 7.), noise(own * 5. + 13.)) - .5));
  }
  else {
    float turn = -(pose.x + END) / BALL;
    vec3 q = p - vec3(pose.x, track(pose.x), 0.);
    q.xy = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q.xy;
    float seam = smoothstep(.0, .012, abs(q.y + .03));
    if (q.y > -.03) base = timber(q * 1.15, vec2(.34, -.3), 4.);
    else { base = rock(q * 1.2 + 20.); rough = .22; }
    base *= mix(.35, 1., seam);
  }

  float sun = max(dot(n, SUN), 0.) * shade(p + n * .006, .07) * window(p);
  float air = open(p, n);
  // Light that comes back from the pale floor
  float floor_ = max(-n.y * .5 + .5, 0.) * exp(-p.y * .5);
  float lamp = max(dot(n, LAMP), 0.);
  vec3 light = sun * vec3(1.85, 1.68, 1.42) + air * (mix(.16, .62, n.y * .5 + .5) * vec3(.90, .97, 1.08) + floor_ * vec3(.60, .50, .38) + lamp * vec3(1.10, 1.07, 1.01));

  vec3 mirror = reflect(dir, n);
  float edge = pow(1. - max(dot(n, -dir), 0.), 5.);
  vec3 half_ = normalize(SUN - dir);
  float glint = pow(max(dot(n, half_), 0.), mix(160., 22., rough)) * mix(1.1, .2, rough) * sun
    + pow(max(dot(n, normalize(LAMP - dir)), 0.), mix(90., 26., rough)) * .16 * air;
  vec3 c = metallic > .5
    ? base * (around(p, mirror) * (.3 + .7 * air) + light * .16) + glint * metal
      // The brightest reflections bleach
      + .5 * pow(max(around(p, mirror) - .75, 0.), vec3(1.4)) * air
    : base * light * .62 + (edge * .3 + .035) * (1. - rough) * sky(mirror) * air + glint;
  c = min(c * (1. + c * .18) / (1. + c * .45), 1.);
  c = mix(c, c * c * (3. - 2. * c), .28);
  return vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}

void main() {
  vec4 sum = vec4(0.);
  for (int y = 0; y < looks; y++)
    for (int x = 0; x < looks; x++)
      sum += see(gl_FragCoord.xy + (vec2(x, y) + .5) / float(looks) - .5);
  colour = sum / float(looks * looks);
}`

/** Linear RGB, 0 to 1 */
export type Tone = [number, number, number]

/** Returns undefined when WebGL is missing or refuses */
export function createScene(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true })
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
  const places = { size: at('size'), pose: at('pose'), looks: at('looks'), wood: at('wood'), night: at('night'), stone: at('stone'), metal: at('metal') }

  return {
    draw(springs: Springs, tones: { wood: Tone, stone: Tone, metal: Tone }, night: boolean, looks: number) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(places.size, canvas.width, canvas.height)
      gl.uniform4f(places.pose, springs.ball.at, springs.left.at, springs.middle.at, springs.right.at)
      gl.uniform1i(places.looks, looks)
      gl.uniform1f(places.night, night ? 1 : 0)
      for (const name of ['wood', 'stone', 'metal'] as const) gl.uniform3fv(places[name], tones[name])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
