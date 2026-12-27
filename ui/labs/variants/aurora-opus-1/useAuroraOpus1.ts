import type { MaybeRefOrGetter, Ref } from 'vue'
import { useAuroraStage, type AuroraOptions, type Engine } from './stage'
import { SKY } from './view'

export type { AuroraBurst, AuroraOptions, AuroraOrigin, AuroraPreset } from './stage'

const RAYS = 380
const SHEETS = 3

/**
 * Every ray is a soft upright streak standing on a folded line seen from the side. Where that line turns
 * towards the viewer its rays bunch up, which is what makes a real curtain bright along its folds.
 */
const RAY_VERTEX = `${SKY}
out vec2 vAt;
out vec4 vRay;  // brightness, length in px, fringe, how far it has lifted off
void main() {
  int sheet = gl_InstanceID / ${RAYS};
  float s = float(sheet);
  float u = (float(gl_InstanceID % ${RAYS}) + .5) / ${RAYS}. * 2. - 1.;
  float q = uSeed + s * 9.7;
  float t = uFlow * (1. - s * .13);
  float n = mix(.62, 1., smoothstep(.5, 1., uK));
  float sway = 1. + .35 * uSurge;

  // The fold in plan: three slow waves, x and depth a quarter turn apart so the cloth can double back
  float a = u * 4.6 * n + t * .21 + q, b = u * 8.7 * n - t * .17 + q * 1.7, c = u * 15.1 * n + t * .29 + q * 2.3;
  float x = u * (.86 - .1 * s) + sway * (.105 * sin(a) + .062 * sin(b) + .02 * sin(c)) / n + (s - 1.) * .05 * sin(t * .13 + q);
  float z = .62 * cos(a) + .4 * cos(b) + .16 * cos(c);
  float depth = 1.16 - .13 * s + .15 * z;
  float px = x * uSpan / depth;

  // It unfolds outwards from where it was called
  float far = abs(px - uFrom) / (2. * uSpan);
  float open = smoothstep(0., 1., clamp(uOpen * 1.55 - far * 1.1, 0., 1.)) * (.6 + .4 * uOpen);

  float swell = shift(px * .021 / uK + q, t * .16);
  float fine = shift(px * .33 + u * 19. + q, t * .5);
  float finer = shift(u * 190. + q * 3., t * .9);
  float w = wave(px);
  float tall = uReach * (.62 + .5 * swell + .26 * fine) * (.9 - .09 * s) / depth * open * (1. + .16 * w);
  tall = min(tall, uReach * .97);
  float hem = uReach * (.035 + .15 * smoothstep(1.3, .82, depth) + .03 * s) * open - 3.;
  hem += uLift * uReach * (.12 + .2 * fine);

  float light = (.12 + 1.15 * swell * swell) * (.22 + 1.2 * fine * fine + .4 * finer * finer);
  light *= smoothstep(1., .4, abs(u)) * (1. - .16 * s) * (1. + .5 * uSurge) * (1. + 1.5 * w);
  // Thinning out takes the weak rays first
  light *= uLight * smoothstep(uLift * 1.25 - .3, uLift * 1.25 + .1, fine * .6 + swell * .4 + .12);

  float soft = (2.6 - .6 * s) * (.6 + .4 * uK);
  float side = (gl_VertexID & 1) == 0 ? -1. : 1.;
  float up = gl_VertexID < 2 ? -.04 : 1.;
  // Rays follow the field, which leans outwards a little
  float lean = (px / uSpan * .13 + .035 * sin(t * .19 + q)) * tall;
  vec2 p = vec2(uBox.x + px + lean * up + side * soft * 2.4, uBox.y - uBox.w - hem - tall * up);
  vAt = vec2(side * 2.4, up);
  vRay = vec4(light * uSpan * 2. / ${RAYS}. / soft * .5, tall, .35 + .65 * swell + w, uLift);
  gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., 0., 1.);
}`

const RAY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
in vec4 vRay;
out vec4 o;
void main() {
  float v = vAt.y;
  float foot = smoothstep(-.035, .05 + .3 * vRay.w, v) * smoothstep(1., .5, v);
  vec4 tone = vec4(
    1.1 * exp(-max(v, 0.) * 5.5) + .1 * exp(-max(v, 0.) * 2.2),
    .3 * exp(-pow((v - .26) / .2, 2.)),
    .3 * exp(-pow((v - .48) / .26, 2.)),
    .5 * exp(-pow((v - .012) / .035, 2.)) * vRay.z * vRay.z);
  o = tone * foot * vRay.x * exp(-.5 * vAt.x * vAt.x);
}`

function createFolds(): Engine {
  return {
    draw(view, s, f) {
      const at = view.use('folds', RAY_FRAGMENT, RAY_VERTEX, s, f)
      if (at) view.gl!.drawArraysInstanced(view.gl!.TRIANGLE_STRIP, 0, 4, RAYS * SHEETS)
    },
  }
}

/** Three hanging curtains of light behind the element, bright where their folds turn towards you */
export function useAuroraOpus1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<AuroraOptions> = {},
) {
  return useAuroraStage(canvas, target, options, createFolds())
}
