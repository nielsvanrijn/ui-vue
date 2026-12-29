import { BORDER, ENVIRONMENT, NOISE } from './light'

export const MAX_SITES = 30
export const MAX_ICICLES = 16
export const MAX_DROPS = 18

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uSize, uCentre, uHalf;
uniform float uDpr, uTime, uDark, uAlpha, uRadius, uK, uPower, uCover, uMelt, uCrack;
uniform vec4 uView, uFade;
uniform vec4 uFrom;
uniform vec2 uHit;
uniform vec4 uIcicle[${MAX_ICICLES}];
uniform vec4 uDrop[${MAX_DROPS}];
uniform vec4 uSite[${MAX_SITES}];
uniform int uSites;
uniform vec3 uDeep, uBase, uCore;
${NOISE}
${BORDER}
float box(vec2 p) {
  vec2 q = abs(p) - uHalf + uRadius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
float cone(vec2 p, float r1, float r2, float h) {
  p.x = abs(p.x);
  float b = (r1 - r2) / h, a = sqrt(max(1. - b * b, 0.));
  float k = dot(p, vec2(-b, a));
  if (k < 0.) return length(p) - r1;
  if (k > a * h) return length(p - vec2(0., h)) - r2;
  return dot(p, vec2(a, b)) - r1;
}
// How far the ice has come at this place; it spreads from the point that was touched
float grown(vec2 p) {
  float lag = uFrom.z * length(p - uFrom.xy) / (length(uHalf) * 2.);
  return smoothstep(0., .5, uCover * 1.35 - lag * .8);
}
// Two turned layers hide the grid that value noise shows on a glossy surface
float swell(vec2 p) { return noise(p) * .5 + noise(mat2(.8, .6, -.6, .8) * p * 1.13 + 17.) * .5; }
// What stays the same at a place while the ice comes and goes: lumps, the front's grain, waves in the sheet, ripples
vec4 field(vec2 p) {
  return vec4(
    swell(p * .055 / uK) * .7 + swell(p * .13 / uK + 4.) * .3,
    swell(p * .04 / uK) * .75 + swell(p * .11 / uK + 8.) * .25,
    swell(p * .024 / uK + 2.) * 7. + swell(p * .07 / uK + 7.) * 1.7,
    noise(p * .2));
}
// Trapped air: veils, bubbles strung out towards the core, and clouds
vec3 air(vec2 p) {
  float veil = smoothstep(.075, 0., abs(noise(p * vec2(.021, .05) / uK + 31.) - .5 + (noise(p * .11 / uK) - .5) * .16)) * smoothstep(.45, .8, noise(p * .03 / uK + 12.));
  // Bubbles of very different sizes, gathered in swarms
  vec2 cell = p / (5.2 * uK);
  vec2 id = floor(cell);
  vec2 q = (fract(cell) - .5 - (vec2(hash(id), hash(id + 7.)) - .5) * .7) * 5.2 * uK;
  float swarm = smoothstep(.52, .75, swell(p * .035 / uK + 21.));
  float size = (.25 + 1.15 * pow(hash(id + 3.), 3.)) * mix(uK, 1., .3) * step(1. - .75 * swarm, hash(id + 13.));
  float ring = length(q) - size;
  float bubble = size > .1 ? smoothstep(.55, 0., abs(ring)) * (.45 + .55 * clamp(dot(q, SUN) / size, 0., 1.)) : 0.;
  return vec3(veil, bubble, swell(p * .03 / uK + 3.) * .6 + fbm(p * .08 / uK) * .4);
}
float body(vec2 p, float g, float lump) {
  lump = mix(lump, .45, smoothstep(0., .5, uMelt));
  float low = clamp(p.y / uHalf.y, -1., 1.);
  float fat = uK * uPower * (1.4 + 9.5 * lump) * g * (.85 + .3 * low) * (1. - uMelt * 1.15);
  float d = box(p) - fat + uMelt * 1.5;
  if (p.y > uHalf.y - 10. * uK) {
    for (int i = 0; i < ${MAX_ICICLES}; i++) {
      vec4 c = uIcicle[i];
      if (c.z < .5 || abs(p.x - c.x) > c.w * 4. + 8.) continue;
      vec2 q = p - c.xy;
      q.x += sin(q.y * .16 / uK + c.x) * .5 * uK;
      d = smin(d, cone(q, c.w, .55 * uK, c.z), 5. * uK);
    }
    for (int i = 0; i < ${MAX_DROPS}; i++) {
      vec4 c = uDrop[i];
      if (c.z <= 0.) continue;
      vec2 q = p - c.xy;
      q.y *= q.y < 0. ? c.w : 1.;
      d = smin(d, length(q) - c.z, 1.7 * c.z);
    }
  }
  return d;
}
float deep() { return min(uHalf.x, uHalf.y); }
// Reach of the sheet over the glass, 1 where it is closed
float sheet(vec2 p, float g, float grain) {
  float in_ = -box(p);
  float front = deep() * 1.6 * (smoothstep(.02, .95, uCover * mix(1., g, .6)) - smoothstep(.12, .95, uMelt) * 1.1) * (.4 + 1.2 * grain) + 2. * uK + deep() * .8 * smoothstep(.7, 1., uCover) * (1. - smoothstep(.0, .4, uMelt));
  return smoothstep(front, front - 20. * uK, in_);
}
float over(vec2 p, float g, float grain) { return mix(sheet(p, g, grain), 1., smoothstep(-2., 1., box(p))); }
float height(vec2 p, vec4 f, float d, float over_) {
  // A thick rounded rim that slopes down to a thin, gently rolling sheet over the glass
  float w = 9. * uK;
  float x = max(-d, 0.) / w;
  float h = w * sqrt(1. - exp(-2.6 * x));
  float under = smoothstep(uHalf.y - 2., uHalf.y + 6., p.y);
  h *= mix(1., .45 + .55 * exp(-max(x - .7, 0.) * .75), 1. - under) * (.3 + .7 * over_);
  h += (f.z * (1. - under) * over_ * (1. - .5 * uMelt) + sin(p.y * 1.15 / uK + f.w * 3.) * .5 * under) * uK * (1. - exp(-x * 2.));
  return h;
}
uniform vec2 uShift;
vec2 place() { vec2 px = (gl_FragCoord.xy + uShift) / uDpr; px.y = uSize.y - px.y; return px; }

// The surface at one place: slope, distance to the outline, closed or not, clouds inside and cracks
#ifdef BAKED
uniform sampler2D uField, uRight, uBelow, uAir;
uniform ivec2 uCorner;
#endif
struct Ice { vec3 n; float d, there, cloudy, milk, line; };
Ice form(vec2 p) {
  float g = grown(p);
  float e = .7;
  vec2 px = p + vec2(e, 0.), py = p + vec2(0., e);
#ifdef BAKED
  ivec2 at = clamp(ivec2(gl_FragCoord.xy) - uCorner, ivec2(0), textureSize(uField, 0) - 1);
  vec4 f = texelFetch(uField, at, 0);
#else
  vec4 f = field(p);
#endif
  Ice ice = Ice(vec3(0, 0, 1), body(p, g, f.x), 0., 0., 0., 0.);
  float d = ice.d;
  if (d >= .55 || uCover <= 0.) return ice;
#ifdef BAKED
  vec4 fx = f + texelFetch(uRight, at, 0), fy = f + texelFetch(uBelow, at, 0);
  vec3 trapped = texelFetch(uAir, at, 0).xyz;
#else
  vec4 fx = field(px), fy = field(py);
  vec3 trapped = air(p);
#endif
  float there = over(p, g, f.y);
  float h = height(p, f, d, there);
  vec3 n = normalize(vec3(h - height(px, fx, body(px, g, fx.x), over(px, g, fx.y)), h - height(py, fy, body(py, g, fy.x), over(py, g, fy.y)), e));
  float crush = 0.;
  if (uCrack > 0.) {
    float reach = uCrack * length(uHalf) * 2.2 - length(p - uHit);
    vec4 own = vec4(0.);
    float best = 1e9;
    for (int i = 0; i < uSites; i++) {
      float q = distance(p, uSite[i].xy);
      if (q < best) { best = q; own = uSite[i]; }
    }
    float edge = 1e9;
    vec2 wob = (vec2(noise(p * .3), noise(p * .3 + 9.)) - .5) * 1.6;
    for (int i = 0; i < uSites; i++) {
      vec2 to = uSite[i].xy - own.xy;
      float l = length(to);
      if (l > .1) edge = min(edge, dot((uSite[i].xy + own.xy) * .5 - p + wob, to / l));
    }
    float open = smoothstep(0., 10., reach);
    ice.line = smoothstep(.95, .1, edge) * open;
    crush = exp(-edge / (3.5 * uK)) * noise(p * .7) * open * .8;
    n = normalize(n + vec3(own.zw * open, 0.));
  }
  ice.n = n;
  ice.there = there;
  ice.milk = trapped.z;
  ice.cloudy = (smoothstep(.45, .85, ice.milk) * .5 + trapped.x * .75 + trapped.y * .7 * smoothstep(.3, .6, uCover)) * there * (1. - smoothstep(0., .4, uMelt)) + crush;
  return ice;
}`

const LIGHT = `
${ENVIRONMENT}
vec4 light(Ice ice, vec2 px) {
  vec2 p = px - uCentre;
  float d = ice.d;
  float gone = 1. - smoothstep(.86, 1., uMelt);

  // Cold air sinking off the block
  float out_ = max(d, 0.);
  float fall = clamp(p.y / uHalf.y * .5 + .5, 0., 1.4);
  float breath = exp(-out_ / (5. + 15. * fall * uK)) * smoothstep(0., 2., d) * uCover * (1. - uMelt);
  if (breath > .003) breath *= smoothstep(.36, .8, fbm(vec2(p.x * .03, p.y * .021 - uTime * .32) / mix(uK, 1., .5)));
  vec4 result = vec4(mix(uBase, uCore, .3), 1.) * breath * (uDark > .5 ? .17 : .26);

  float solid = smoothstep(.55, -.55, d);
  if (solid > 0. && uCover > 0.) {
    vec3 n = ice.n;
    float there = ice.there, cloudy = ice.cloudy, milk = ice.milk, line = ice.line;
    float steep = 1. - n.z;
    vec3 r = 2. * n.z * n - vec3(0., 0., 1.);
    float fresnel = .06 + .94 * pow(steep, 2.6);
    float shine = windows(r, uTime);
    // The window mirrored in the flat of the sheet: slanted bands, bent by every bump they cross
    float slant = dot(p, vec2(.8, .6)) / uK + dot(n.xy, vec2(150., 120.)) - sin(uTime * .33) * 26.;
    float band = abs(fract(slant / 210. + .32) - .5) * 210.;
    float glare = (smoothstep(26., 18., band) + smoothstep(3.5, 1., abs(band - 34.)) * .7) * smoothstep(.35, .05, steep) * there * smoothstep(-6. * uK, -14. * uK, d);
    shine += glare * (uDark > .5 ? .3 : .6);
    float sky = heaven(r);
    // Light that entered top left is gathered on the far side
    float far = pow(clamp(dot(n.xy, SUN), 0., 1.), 1.5);
    float near = pow(clamp(-dot(n.xy, SUN), 0., 1.), 1.4);

    // The freezing front itself is bright
    float front = there * (1. - there) * 4. * smoothstep(1., .1, abs(uCover - .5) * 1.4) * (1. - uMelt);

    vec3 c;
    float a;
    if (uDark > .5) {
      vec3 body_ = mix(uDeep * .55, uBase, .25 + .45 * cloudy);
      a = (.13 + .32 * cloudy + .3 * steep) * there;
      c = body_ * a;
      c += uBase * (far * .75 + sky * fresnel * .8 + front * .22) * there;
      c += uCore * (pow(far, 3.) * .9 + shine * (.3 + fresnel) + cloudy * .16) * there;
      c *= 1. - .55 * near * (1. - shine);
      a = max(a, near * .5 * there);
      c += uCore * line * .85;
      a = max(a, max(c.r, max(c.g, c.b)));
    }
    else {
      a = (.2 + .1 * milk + .2 * cloudy + .8 * pow(steep, 1.1) + near * .45 + front * .16) * there;
      c = mix(mix(uBase, vec3(1), .18), uDeep, clamp(near * 1.25 + steep * .5 - far * .5, 0., 1.));
      c = mix(c, vec3(1), clamp(cloudy * .55 + pow(far, 2.) * .55, 0., 1.));
      float gleam = clamp(shine * (.75 + fresnel) + pow(far, 2.) * .8, 0., 1.) * there;
      a = a + gleam * (1. - a) * .9;
      c = mix(c, vec3(1), gleam);
      c = mix(c, uDeep, line * .8);
      a = max(a, line * .85);
      c *= a;
    }
    c = min(c, vec3(1.)); a = clamp(a, 0., 1.);
    vec4 lit = vec4(min(c, vec3(a)), a) * solid * gone;
    result = lit + result * (1. - lit.a);
  }
  result *= border(px) * uAlpha;
  result += (hash(gl_FragCoord.xy) - .5) / 255. * step(.004, result.a);
  return max(result, 0.);
}`

/**
 * Clear ice as a height field: the outline grown fat and lumpy, icicles and falling drops, all melted
 * together into one surface that is lit as glass.
 */
export const GLACIER = `${HEAD}${LIGHT}
out vec4 color;
void main() { vec2 px = place(); color = light(form(px - uCentre), px); }`

/** What stays the same at every place, with the steps to the places the slope is measured from, which need more precision */
export const FIELDS = `${HEAD}
layout(location = 0) out vec4 here;
layout(location = 1) out vec4 right;
layout(location = 2) out vec4 below;
layout(location = 3) out vec4 inner;
void main() {
  vec2 p = place() - uCentre;
  here = field(p);
  right = field(p + vec2(.7, 0.)) - here;
  below = field(p + vec2(0., .7)) - here;
  inner = vec4(air(p), 1.);
}`

/** A shader above that reads those fields instead of working them out */
export const baked = (shader: string) => shader.replace('#version 300 es', '#version 300 es\n#define BAKED')

/** The same in two steps for ice that stands still: its surface is kept, only the light on it moves */
export const SURFACE = `${HEAD}
layout(location = 0) out vec4 shape;
layout(location = 1) out vec4 inner;
void main() {
  Ice ice = form(place() - uCentre);
  shape = vec4(ice.n.xy, ice.d, ice.there);
  inner = vec4(ice.cloudy, ice.milk, 0., 1.);
}`

export const RELIGHT = `${HEAD}${LIGHT}
uniform sampler2D uShape, uInner;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uShape, at, 0);
  vec2 i = texelFetch(uInner, at, 0).xy;
  color = light(Ice(vec3(s.xy, sqrt(max(0., 1. - dot(s.xy, s.xy)))), s.z, s.w, i.x, i.y, 0.), place());
}`
