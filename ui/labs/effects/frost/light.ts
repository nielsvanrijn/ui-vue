export const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 5.) * .28 + noise(p * 4.3 + 9.) * .17; }`

/** Fades the ice out where the canvas ends or a clipping parent would cut it off */
export const BORDER = `
const vec2 SUN = vec2(.55, .835);
float border(vec2 px) {
  vec4 m = smoothstep(vec4(0.), uFade, vec4(px - uView.xy, uView.zw - px));
  return min(min(m.x, m.y), min(m.z, m.w));
}`

/** The room the ice stands in: a pale sky, a large window top left, a strip light low on the right */
export const ENVIRONMENT = `
float pane(vec2 r, vec2 at, vec2 half_, float a, float soft) {
  r -= at;
  r = vec2(r.x * cos(a) + r.y * sin(a), r.y * cos(a) - r.x * sin(a));
  vec2 q = abs(r) - half_;
  return smoothstep(soft, -soft, max(q.x, q.y));
}
float windows(vec3 r, float t) {
  vec2 sway = vec2(sin(t * .5), cos(t * .37)) * .1;
  return pane(r.xy, vec2(-.4, -.55) + sway, vec2(.3, .17), -.5, .07)
    + pane(r.xy, vec2(-.02, -.2) + sway * 2., vec2(.42, .035), -.62, .05) * .32
    + pane(r.xy, vec2(.62, .5) - sway, vec2(.2, .035), -.6, .05) * .8;
}
float heaven(vec3 r) { return smoothstep(.7, -.8, r.y) * .8 + .1; }`
