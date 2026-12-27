export const VERTEX = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`

export const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uDpr, uTime, uDark, uFlow;
uniform vec4 uView;
uniform vec4 uBox;
uniform float uRadius, uGone, uSide, uFar;
uniform vec2 uPress;
uniform vec3 uSand, uPage, uGround;
uniform float uTint;
uniform sampler2D uPic;
uniform vec4 uPuff[3];
uniform vec4 uPuffMore[3];
uniform vec4 uDune;
uniform vec4 uNeck;
out vec4 frag;

const float TAU = 6.2831853;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y) * 2. - 1.;
}
float fbm(vec2 p) { return noise(p) * .6 + noise(p * 2.1 + 9.) * .28 + noise(p * 4.3 + 4.) * .14; }

float box(vec2 q) {
  vec2 d = abs(q - uBox.zw * .5) - uBox.zw * .5 + uRadius;
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - uRadius;
}
vec4 pic(vec2 q) { return texture(uPic, clamp(q / uBox.zw, 0., 1.)); }

// Where the sand now at q lay in the element: the sheet creeps downwind, unevenly, while it thins
vec2 origin(vec2 q) {
  float creep = smoothstep(.34, 1., uGone);
  float lane = .55 + .5 * noise(vec2(q.y * .021 + 4., uFlow * .0012));
  return q - vec2(uSide * creep * creep * 130. * lane, creep * 16. * noise(vec2(q.x * .013 - uFlow * .004, q.y * .02)));
}

// How much of the element has turned to sand here, spreading from the press
float dried(vec2 q) {
  return smoothstep(0., .07, uGone - .23 * distance(q, uPress) / uFar - .03 * noise(q * .09) - .005);
}

// Wind ripples: long gentle backs, short steep fronts, with forks where they drift past one another
float ripple(vec2 q) {
  float bend = noise(vec2(q.y * .026, q.x * .012)) * 5.4 + noise(q * vec2(.036, .05) + 6.) * 2.7;
  float x = q.x * .4 + bend - uFlow * .055;
  float t = fract(x / TAU);
  return t < .72 ? smoothstep(0., 1., t / .72) : 1. - smoothstep(0., 1., (t - .72) / .28);
}

// Height of the sheet of sand, in units of its first thickness; x is height, y how much sand there is
vec2 sheet(vec2 q) {
  vec2 o = origin(q);
  float wild = smoothstep(.34, .75, uGone);
  float edge = box(o) + wild * (6. * noise(q * .06 + uFlow * .003) + 4.);
  float inside = 1. - smoothstep(-1. - 5. * wild, .4, edge);
  float u = clamp(o.x / uBox.z, 0., 1.);
  float r = .44 + .34 * (uSide > 0. ? u : 1. - u) + .13 * fbm(o * vec2(.012, .03) + 3.);
  float thick = (1. - smoothstep(r - .1, r + .13, uGone)) * inside;
  float amp = smoothstep(.1, .42, uGone);
  float w = ripple(q);
  float thin = smoothstep(1., .25, thick);
  // Once the sheet is thin only the crests are left, and they are the last to go
  float sand = smoothstep(.02, .3, thick - thin * (1. - w) * .85);
  return vec2(thick * .9 + amp * w * (.42 + .6 * thin) * step(.001, thick), sand);
}

float raised(vec2 q) {
  vec4 c = pic(q);
  return min(1., length(c.rgb - uGround) * 1.5) * c.a;
}

vec3 grainy(vec3 c, float seed, float light) { return c * light * (.8 + .34 * seed); }

// One round grain per cell: its light, or 0
float dot1(vec2 cell, vec2 inCell, vec2 r) {
  vec2 c = vec2(hash(cell + 3.7), hash(cell + 11.1)) * (1. - 2. * r) + r;
  return smoothstep(1., .55, length((inCell - c) / r));
}

vec4 over(vec4 a, vec3 c, float k) { return vec4(a.rgb * (1. - k) + c * k, a.a + (1. - a.a) * k); }

vec4 relief(vec2 p, vec4 col) {
  vec2 q = p - uBox.xy;
  if (uGone <= 0. || q.x < -150. || q.x > uBox.z + 170. || q.y < -30. || q.y > uBox.w + 30.) return col;
  float dry = dried(q);
  if (dry <= 0.) return col;
  vec2 h = sheet(q);
  // The sheet lies on the page and throws a short shadow to the lower right
  float shade = sheet(q - vec2(2.6, 2.2)).y * dry * smoothstep(.36, .5, uGone);
  if (shade > 0.) col = over(col, vec3(0.), shade * mix(.2, .4, uDark) * (1. - h.y));
  if (h.y <= 0.) return col;
  vec2 o = origin(q);
  vec4 own = pic(o);
  if (own.a < .06) return col;
  own.rgb = mix(uPage, own.rgb, own.a);

  float e = .8;
  float letters = 1. - smoothstep(.3, .62, uGone);
  float hx = sheet(q + vec2(e, 0)).x - sheet(q - vec2(e, 0)).x;
  float hy = sheet(q + vec2(0, e)).x - sheet(q - vec2(0, e)).x;
  vec2 slope = vec2(hx, hy) * 2.1;
  slope += vec2(raised(o + vec2(.7, 0)) - raised(o - vec2(.7, 0)), raised(o + vec2(0, .7)) - raised(o - vec2(0, .7))) * letters * .75;
  float soft = fbm(q * .05) * .1;

  vec2 g = o / 1.05;
  vec2 cell = floor(g);
  float seed = hash(cell);
  float turn = hash(cell + 41.) * TAU;
  slope += vec2(cos(turn), sin(turn)) * .34 + (fract(g) - .5) * .5;
  vec3 n = normalize(vec3(-slope, 1.));
  vec3 sun = normalize(vec3(-.74, -.5, .55));
  float lit = max(0., dot(n, sun));
  float light = mix(.74, .4, uDark) + mix(.5, 1.05, uDark) * lit + soft;
  // Quartz faces flash as they turn in the wind
  float flash = step(.988, hash(cell + 7.)) * pow(.5 + .5 * sin(uTime * 5. + seed * 60.), 6.);

  float apart = min(1., length(own.rgb - mix(uPage, uGround, 1.)) * 2.2);
  float m = uTint * mix(1., .34, apart);
  vec3 c = grainy(mix(own.rgb, uSand, m), seed, light) + flash * uSand * .9;
  float there = step(hash(cell + 19.), h.y * 1.02);
  // Loose grains stand apart as dots
  there *= mix(dot1(cell, fract(g), vec2(.42)), 1., smoothstep(.35, .95, h.y));
  float front = step(hash(floor(q / 1.05) + 5.), dry);
  return over(col, c, there * front * (1. - smoothstep(.94, 1., uGone)));
}

// Low streams of sand over the ground, like snakes, in layers of their own speed
vec4 streams(vec2 p, vec4 col) {
  vec2 q = p - uBox.xy;
  float act = smoothstep(.3, .5, uGone) * (1. - smoothstep(.86, 1., uGone));
  float dune = uDune.w;
  if (act <= 0. && dune <= 0.) return col;
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float v = 1.15 + f * .42;
    vec2 w = p;
    w.y += 19. * noise(vec2(p.x * .0125 - uFlow * .0075 + f * 9., p.y * .016)) + 6. * noise(vec2(p.x * .034 - uFlow * .019, p.y * .03 + f * 5.));
    float band = noise(vec2(w.x * .009 - uFlow * .0085 * v + f * 17., w.y * .085)) * .5 + .5;
    float gustly = noise(vec2(w.x * .019 - uFlow * .016 * v, w.y * .028 + f * 3.)) * .5 + .5;
    float d = pow(band, 3.4) * (.12 + 1.35 * gustly * gustly);
    float where = 0.;
    if (act > 0.) {
      float u = q.x / uBox.z;
      float tail = uSide > 0. ? smoothstep(.0, .25, u - (uGone - .5) * 1.1) : 1. - smoothstep(.75, 1., u);
      where = act * tail * smoothstep(-16., 8., w.y - uBox.y) * smoothstep(-16., 8., uBox.y + uBox.w - w.y);
    }
    if (dune > 0.) {
      float x = p.x - uDune.x;
      float up = uDune.y - p.y;
      where = max(where, dune * smoothstep(-uDune.z, 0., x) * smoothstep(-14., -2., up) * smoothstep(uDune.z * .62, uDune.z * .1, up + max(0., x) * .12));
    }
    d *= where;
    if (d <= .004) continue;
    float len = 2.3 + f * 1.1;
    vec2 g = vec2(0., w.y / 1.12);
    // Every row starts somewhere else, or the grains would line up in columns
    g.x = (w.x - uFlow * v) / len + hash(vec2(floor(g.y), f + 8.)) * 97.;
    vec2 cell = floor(g);
    float seed = hash(cell + f * 31.);
    float on = step(hash(cell + f * 57. + 2.), d * 1.5) * dot1(cell, fract(g), vec2(.46, .46));
    float l = mix(.86, .72, uDark) + .42 * seed;
    col = over(col, vec3(uSand), min(d, 1.) * .15 * (1. + uDark));
    col = over(col, uSand * l * (seed > .96 ? 1.5 : 1.), on * .95);
  }
  return col;
}

// A puff: grains keep their place in a cloud that swells, slows down and leans into the wind
vec4 puffs(vec2 p, vec4 col) {
  for (int i = 0; i < 3; i++) {
    vec4 b = uPuff[i];
    if (b.w <= 0.) continue;
    float t = b.z;
    float fade = 1. - smoothstep(.25, 1.5, t);
    for (int k = 0; k < 4; k++) {
      float f = float(k);
      float grow = 1. + (3.6 + f * 1.5) * b.w * (1. - exp(-t * (4.6 - f * .5)));
      vec2 o = p - b.xy - vec2(76. * t * t + 22. * t, -(34. + 10. * f) * t * (1. - .32 * t)) * b.w;
      // Slow, wide turbulence: anything finer would smear the grains into threads
      o += vec2(noise(p * .013 + f * 7. - t * .5), noise(p * .013 + f * 7. + 40. + t * .5)) * 24. * min(t * 2.2, 1.3);
      vec2 s = o / grow;
      s.x /= uPuffMore[i].x;
      float r = length(s) / 10.;
      if (r > 1.6) continue;
      float a = atan(s.y, s.x);
      float curl = fbm(vec2(cos(a), sin(a)) * 1.9 + f * 3. + uPuffMore[i].y) * .34 + noise(s * .42 + f * 5.) * .22;
      // The cloud rolls up at its rim and clears in the middle
      float rim = smoothstep(1.12 + curl, .55 + curl, r) * mix(1., smoothstep(.0, .75, r), smoothstep(.05, .3, t));
      float d = rim * fade;
      if (d <= .01) continue;
      float lit = .5 - .5 * dot(normalize(o + .01), normalize(vec2(.74, .5)));
      col = over(col, uSand * mix(.95, .72 + .4 * lit, uDark), d * d * mix(.17, .24, uDark) / (1. + t * 4.));
      float size = .36 + .07 * f;
      float spin = f * 1.1 + .4;
      vec2 g = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * s / size + f * 100.;
      g.x += hash(vec2(floor(g.y), f)) * 31.;
      vec2 cell = floor(g);
      float seed = hash(cell);
      // Grains keep their size while the cells grow with the cloud
      float px = (seed > .92 ? .95 : .66) / (size * grow);
      float on = step(hash(cell + 23.), d * .8) * dot1(cell, fract(g), min(vec2(px / uPuffMore[i].x, px), vec2(.5)));
      float l = mix(.86, .62, uDark) + .45 * seed * mix(.6, 1., uDark) + .25 * lit * uDark;
      col = over(col, uSand * l * (seed > .965 ? 1.5 : 1.), on * min(1., fade * 1.6));
    }
  }
  return col;
}

const float TILT = .4;
const float RISE = .92;

// Height of the dune at a point on the ground
float dune(vec2 g) {
  float a = atan(g.y, g.x);
  float R = uDune.z * (1. + .07 * noise(vec2(a * 1.4, 3.)) + .03 * noise(vec2(a * 5., 8.)));
  // Steeper on the lee side, drawn out against the wind
  g.x *= g.x < 0. ? .86 : 1.1;
  float r = sqrt(dot(g, g) + 7.);
  float s = max(0., 1. - r / R);
  float h = uDune.z * .56 * s * (.84 + .2 * s);
  float back = smoothstep(6., -30., g.x) * smoothstep(0., .25, s) * smoothstep(.9, .55, s);
  h += back * .8 * ripple(g * vec2(1.25, 1.) + 50.);
  return h;
}

vec4 heap(vec2 p, vec4 col) {
  float R = uDune.z;
  if (R < 1.) return col;
  vec2 s = p - uDune.xy;
  if (abs(s.x) > R * 1.9 || s.y > R * TILT * 1.3 || s.y < -R) return col;
  // Walks from the near edge of the dune to the far one until the line of sight meets sand
  float near = R * 1.2;
  float last = near;
  float hit = 1e4;
  for (int i = 0; i < 30; i++) {
    float z = mix(near, -near, float(i) / 29.);
    // Past this the line of sight is under the ground
    if (z * TILT < s.y) break;
    float h = dune(vec2(s.x, z));
    if (h > .25 && z * TILT - h * RISE <= s.y) { hit = z; break; }
    last = z;
  }
  // The low foot slips between two steps, so look where the line of sight meets the ground
  float ground = s.y / TILT;
  if (hit > 1e3 && dune(vec2(s.x, ground)) > .25) hit = ground;
  vec3 sun = normalize(vec3(-.72, .52, .3));
  if (hit > 1e3) {
    // Bare ground: is there sand between it and the sun?
    vec2 g = vec2(s.x, s.y / TILT);
    float dark = 0.;
    for (int i = 1; i < 12; i++) {
      float t = float(i) * R * .11;
      dark = max(dark, smoothstep(0., 3., dune(g + sun.xz * t) - sun.y * t));
    }
    return over(col, vec3(0.), dark * mix(.16, .4, uDark) * smoothstep(1.9, 1., length(g) / R));
  }
  for (int i = 0; i < 6; i++) {
    float z = (hit + last) * .5;
    float h = dune(vec2(s.x, z));
    if (h > .25 && z * TILT - h * RISE <= s.y) hit = z;
    else last = z;
  }
  vec2 g = vec2(s.x, hit);
  float e = .9;
  vec3 n = normalize(vec3(dune(g - vec2(e, 0)) - dune(g + vec2(e, 0)), 2. * e, dune(g - vec2(0, e)) - dune(g + vec2(0, e))));
  float r = length(g);
  float a = atan(g.y, g.x);
  // Small avalanches run down in tongues
  float run = noise(vec2(a * 4.5, uTime * .8)) * .5 + .5;
  float slide = smoothstep(.62, .85, run * (.7 + .5 * noise(vec2(a * 11., r * .06 - uTime * 1.6)))) * uNeck.w;
  vec2 still = floor(p / 1.05);
  vec2 moving = floor(vec2(a * max(r, 6.) / 1.2, (r - uTime * 46.) / 2.));
  float seed = mix(hash(still), hash(moving), step(.4, slide));
  float turn = hash(still + 41.) * TAU;
  n = normalize(n + vec3(cos(turn), 0., sin(turn)) * .2 + slide * .12);
  float self = 0.;
  float y = dune(g);
  for (int i = 1; i < 6; i++) self = max(self, smoothstep(0., 2.5, dune(g + sun.xz * float(i) * R * .09) - y - sun.y * float(i) * R * .09));
  float light = mix(.66, .36, uDark) + mix(.5, .92, uDark) * max(0., dot(n, sun)) * (1. - self * .6) + slide * .1;
  light *= .82 + .18 * smoothstep(0., 7., y);
  vec3 c = grainy(uSand, seed, light) + step(.99, seed) * uSand * .45;
  float there = step(hash(still + 77.), smoothstep(.1, .9, y) + .15) * step(uDune.w * 1.05 - .05, hash(still + 91.) * .8 + .25 * y / (R * .5));
  return over(col, c, there);
}

vec4 stream(vec2 p, vec4 col) {
  float k = uNeck.w;
  if (k <= 0.) return col;
  float top = uNeck.y;
  float foot = uDune.y - dune(vec2(0.)) * RISE + 1.;
  float fall = p.y - top;
  float x = p.x - uNeck.x;
  if (abs(x) < 60. && fall > 0. && p.y < foot + 1.) {
    float v0 = 70., G = 620.;
    float v = sqrt(v0 * v0 + 2. * G * fall);
    float t = (v - v0) / G;
    // The thread narrows as it speeds up
    float wide = (1. + 2.1 * k) * sqrt(v0 / v) * 1.5 + .5 + 5. * t * t;
    x -= 1.6 * noise(vec2((t - uTime) * 6., 2.));
    float body = 1. - smoothstep(wide * .6, wide * 1.25, abs(x));
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      vec2 g = vec2(x / 1.15 + f * .5, (uTime - t) * (150. - f * 40.) + f * 7.);
      vec2 cell = floor(g);
      float seed = hash(cell + f * 13.);
      float on = step(hash(cell + 29. + f), body * (.55 + .4 * k)) * dot1(cell, fract(g), vec2(.48, .5));
      col = over(col, uSand * (mix(.86, .7, uDark) + .4 * seed), on);
    }
  }
  // Grains that jump off the top where the stream lands
  for (int i = 0; i < 22; i++) {
    float f = float(i);
    if (f > 6. + 16. * k) break;
    float beat = uTime * (1.9 + hash(vec2(f, 1.)) * 1.2) + hash(vec2(f, 2.)) * 9.;
    float id = floor(beat);
    float t = fract(beat) * .42;
    vec2 v = vec2((hash(vec2(f, id)) - .42) * 120., -50. - 90. * hash(vec2(id, f + 3.)));
    vec2 at = vec2(uNeck.x, foot) + v * t + vec2(18. * t, 420. * t * t);
    float d = length(p - at);
    col = over(col, uSand * mix(.95, 1.05, uDark), smoothstep(1.15, .5, d) * smoothstep(.42, .3, t));
  }
  return col;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec4 pile = heap(p, vec4(0.));
  vec4 col = stream(p, vec4(0.));
  col = relief(p, col);
  col = streams(p, col);
  col = puffs(p, col);
  float room = min(min(p.x - uView.x, uView.z - p.x), min(p.y - uView.y, uView.w - p.y));
  // Flying sand fades out well before an edge would cut it off; the dune stands clear of it
  col *= smoothstep(0., 34., room);
  frag = min(col + pile * smoothstep(0., 8., room) * (1. - min(col.a, 1.)), vec4(1.));
  frag.rgb = min(frag.rgb, vec3(frag.a));
}`
