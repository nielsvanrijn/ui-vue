import type { MaybeRefOrGetter, Ref } from 'vue'
import { useTopographyStage, type Frame, type TopographyOptions } from './stage'

export type { TopographyBurst, TopographyOptions, TopographyOrigin, TopographyPreset } from './stage'

/**
 * Every level is the cut edge of a sheet lying on the one below. Edges towards the lamp catch the light,
 * edges away from it drop a soft shadow on the next sheet down.
 */
const RELIEF = `
uniform vec2 uLamp;
uniform float uReach;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  Ground a = land(p);
  float steep = length(a.slope);
  vec2 to = uLamp - p;
  float away = length(to);
  // Close to the lamp the light comes from above, so the sides even out instead of flipping
  float side = dot(-a.slope / max(steep, 1e-6), to / (away + 46.));
  float near = 1. / (1. + away * away / (uReach * uReach));
  float lit = smoothstep(-.15, 1., side) * near;
  float dim = smoothstep(.1, 1., -side);

  float above = reach(a, floor(a.h) + 1.), below = reach(a, floor(a.h));
  float far = min(above, below), room = 1. / max(steep, 1e-6);
  float line = stroke(far, uWidth * mix(1., 1.55, max(lit, dim * .55)));
  float crowd = mix(.5, 1., smoothstep(uWidth, uWidth * 3.5, room));
  float drop = dim * exp(-above / min(9., room * .45 + 1.5)) * (1. - exp(-room / 6.));
  // On nearly level ground there is no side to light; the slope turns every way there
  float tilt = smoothstep(.005, .028, steep);
  drop *= tilt;
  float n = (grain(gl_FragCoord.xy) - .5) / 255.;

  if (uDark > .5) {
    float halo = lit * tilt * (exp(-far / 3.2) * .3 + exp(-min(above + 2., below) / 13.) * .13);
    float face = near * (.035 + .05 * smoothstep(-.4, 1., side) * tilt);
    float shade = drop * .62;
    float glow = clamp(halo + face + n, 0., 1.);
    float ink = line * crowd * clamp(.28 + .22 * near + .95 * lit, 0., 1.);
    vec4 c = vec4(uInk * glow, glow + shade * (1. - glow));
    o = vec4(uInk * ink, ink) + c * (1. - ink);
  } else {
    float face = (1. - near) * .035 + .035 * dim * tilt;
    float shade = clamp(drop * .26 + face + n, 0., 1.);
    float ink = line * crowd * clamp(.62 - .5 * lit + .38 * dim, 0., 1.);
    float all = ink + shade * (1. - ink);
    o = vec4(uInk * all, all);
  }
}`

/** The map as a stack of cut sheets under a lamp that wanders by itself and comes along with the pointer */
export function useTopographyOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  options: MaybeRefOrGetter<TopographyOptions> = {},
) {
  const lamp = { x: 0, y: 0, vx: 0, vy: 0, set: false }
  let time = Math.random() * 20

  function advance({ land, dt, speed, reduced, hand }: Frame) {
    time += dt * speed
    // The mapmaker's light: from the top left, unless something leads it elsewhere
    const x = hand?.x ?? land.w * (reduced ? 0.2 : 0.5 + 0.38 * Math.sin(time * 0.21))
    const y = hand?.y ?? land.h * (reduced ? 0.1 : 0.42 + 0.38 * Math.sin(time * 0.33 + 1))
    if (!lamp.set || reduced) Object.assign(lamp, { x, y, vx: 0, vy: 0, set: true })
    const rate = hand ? 6 : 2
    lamp.vx += ((x - lamp.x) * rate * rate - 2 * rate * lamp.vx) * dt
    lamp.vy += ((y - lamp.y) * rate * rate - 2 * rate * lamp.vy) * dt
    lamp.x += lamp.vx * dt
    lamp.y += lamp.vy * dt
    const pace = Math.hypot(lamp.vx, lamp.vy)
    return pace > 90 ? 'fast' : pace > 3 ? 'slow' : undefined
  }

  return useTopographyStage(canvas, options, {
    fragment: RELIEF,
    advance,
    uniforms: ({ land }) => ({ uLamp: [lamp.x, lamp.y], uReach: 130 + 0.27 * land.w }),
  })
}
