import type { MaybeRefOrGetter, Ref } from 'vue'
import { useAuroraStage, type AuroraOptions, type Engine } from './stage'
import { SKY } from './view'

export type { AuroraBurst, AuroraOptions, AuroraOrigin, AuroraPreset } from './stage'

const VERTEX = `#version 300 es
out vec2 vAt;  // 0–1 from the top left
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vAt = vec2(p.x, -p.y) * .5 + .5;
  gl_Position = vec4(p, 0., 1.);
}`

/**
 * The element is the night side of a planet. Rays stand on it along lines from a point deep below, so
 * they fan out round the shoulders; altitude is the distance to the outline.
 */
const CROWN = `${SKY}
in vec2 vAt;
out vec4 o;

float box(vec2 p) {
  vec2 q = abs(p) - uBox.zw + uRadius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
}

void main() {
  vec2 p = vAt * uSize - uBox.xy;  // px from the element's centre, y down
  float d = box(p);
  o = vec4(0.);
  if (d < -2. || d > uReach) return;
  // Where the ray through this point meets the top: its name along the crown
  float deep = uBox.z * 1.45 + uBox.w * 1.4 + uReach * .3;
  float rise = deep - uBox.w - p.y;
  float fan = atan(p.x, max(rise, 1.));
  float edge = atan(uBox.z, deep);
  float a = fan / edge;                // -1 and 1 at the corners
  float x = a * uBox.z;
  // Round the shoulders the light thins out, and it never reaches the underside
  float rim = smoothstep(uBox.w * .7, -uBox.w - 2. * uK, p.y);
  float crown = smoothstep(uBox.w * .1, -uBox.w - 5. * uK, p.y) * smoothstep(1.45, .55, abs(a));

  float far = abs(x - uFrom) / (2. * uBox.z);
  float open = smoothstep(0., 1., clamp(uOpen * 1.6 - far * 1.1, 0., 1.));
  float w = wave(x);
  float v = d / uReach;
  float t = uFlow;

  // Airglow: a hairline of light at one height all the way round, with the dark of the lower air under it
  float height = (4.5 + 3.5 * uK) * (.4 + .6 * open) + uLift * 7.;
  float line = (d - height) / (d > height ? 2.6 + 1.2 * uK : 1.3);
  float glow = exp(-line * line) * (.34 + .5 * w) + .15 * exp(-max(0., d - height) / (9. * uK)) * smoothstep(0., height, d);
  o.xy += vec2(.55, .5) * glow * rim * open * (1. - uLift * .7);

  // The oval lies on the globe, seen from the side: a near and a far stretch of the same winding band
  float n = mix(2.1, 3.4, smoothstep(.5, 1., uK));
  for (int i = 0; i < 9; i++) {
    float j = float(i) / 8.;
    float q = uSeed + j * .55;
    // Neighbouring strands share their winding, so together they read as one folded sheet
    float m = a * n + .5 * sin(a * n * 1.3 + t * .23 + q * 2.1) + .28 * sin(a * n * 2.7 - t * .17 + q * 3.7);
    float bend = sin(m + t * .12 + q * 1.6);
    float hem = height / uReach + (.05 + .075 * j + .055 * bend) * open + uLift * .16;
    float swell = shift(m * .85 + q * 2., t * .17);
    float ray = x + bend * 9. * uK + j * 7. * uK;
    float fine = shift(ray * .13 / uK + uSeed, t * .3);
    float finer = shift(ray * .4 / uK + uSeed * 3., t * .55);
    float tall = (.36 + .42 * swell + .22 * fine + .06 * finer) * open * (1. + .2 * w);
    float h = (v - hem) / max(tall, .01);
    float foot = smoothstep(-.05, .06 + .25 * uLift, h) * smoothstep(1., .35, h);
    if (foot <= 0.) continue;
    float light = (.07 + 1.15 * swell * swell) * (.16 + 1.25 * fine * fine + .5 * finer * finer) * (1. - .4 * j);
    light *= smoothstep(uLift * 1.25 - .3, uLift * 1.25 + .1, fine * .6 + swell * .4 + .12);
    light *= (1. + .5 * uSurge) * (1. + 1.7 * w) * foot * crown;
    o += light * .46 * vec4(
      1.1 * exp(-max(h, 0.) * 4.6),
      .32 * exp(-pow((h - .25) / .2, 2.)),
      .4 * exp(-pow((h - .5) / .26, 2.)),
      .45 * exp(-pow(h / .06, 2.)) * swell);
  }
  o *= uLight * smoothstep(1., .8, v);
}`

function createCrown(): Engine {
  return {
    draw(view, s, f) {
      const at = view.use('crown', CROWN, VERTEX, s, f)
      if (at) view.gl!.drawArrays(view.gl!.TRIANGLES, 0, 3)
    },
  }
}

/** The aurora as seen from orbit, crowning the element */
export function useAuroraOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<AuroraOptions> = {},
) {
  return useAuroraStage(canvas, target, options, createCrown())
}
