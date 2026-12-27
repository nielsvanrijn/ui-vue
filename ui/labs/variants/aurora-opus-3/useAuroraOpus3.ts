import type { MaybeRefOrGetter, Ref } from 'vue'
import { createRibbon, NODES, type Ribbon } from './ribbon'
import { useAuroraStage, type AuroraOptions, type Engine, type Sky } from './stage'
import { SKY, type View } from './view'

export type { AuroraBurst, AuroraOptions, AuroraOrigin, AuroraPreset } from './stage'

const RAYS = 1100

/**
 * The ribbon hangs in the sky and is seen from the ground: its far end touches the horizon, which is the
 * top edge of the element, and its near end passes overhead, larger and higher.
 */
const RAY_VERTEX = `${SKY}
uniform sampler2D uRibbon;  // across, depth
out vec2 vAt;
out vec4 vRay;  // brightness, sharpness of the foot, fringe, how far it has lifted off

vec2 node(int i) { return texelFetch(uRibbon, ivec2(clamp(i, 0, ${NODES - 1}), 0), 0).xy; }
vec2 along(float s) {
  float at = s * ${NODES - 1}.;
  int i = int(at);
  float f = at - float(i);
  vec2 a = node(i - 1), b = node(i), c = node(i + 1), d = node(i + 2);
  return b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
}

void main() {
  float s = (float(gl_InstanceID) + .5) / ${RAYS}.;
  vec2 at = along(s);
  float near = 1. / at.y;             // 1 close by, small at the horizon
  float px = at.x * near * uSpan;

  // It flows out of the horizon, head first
  float head = 1.5 * (1. - exp(-uOpen * 2.6));
  float open = smoothstep(0., .3, head - s);
  float w = wave(px);
  float t = uFlow;
  float q = s * 24. + uSeed;
  float swell = shift(q * .32 - t * .1, t * .15);
  float fine = shift(q * 5.5, t * .45);
  float finer = shift(q * 19., t * .8);

  float air = uReach * near;
  float hem = uReach * .64 * (near - .35) * (.3 + .7 * open) * (.7 + .3 * min(1., uOpen)) + uLift * air * (.1 + .16 * fine);
  float tall = air * (.56 + .34 * swell + .22 * fine) * (.35 + .65 * open) * (.55 + .45 * min(1., uOpen)) * (1. + .16 * w);
  float room = uReach * 1.02 - hem;
  tall = room * (1. - exp(-tall / room * 1.15));

  float light = (.42 + .95 * swell * swell) * (.25 + .95 * fine * fine + .4 * finer * finer);
  // Where it turns towards us its rays pile up; let only some of that through
  vec2 next = along(min(1., s + .006));
  light *= clamp(length(vec2(next.x / next.y - at.x * near, (1. / next.y - near) * .4)) * 62., .03, 1.);
  // Dimmer and denser towards the horizon, gone before the near end passes out of sight
  light *= smoothstep(0., .1, s) * smoothstep(1., .86, s) * open;
  light *= (1. + .5 * uSurge) * (1. + 1.5 * w + 1.3 * exp(-pow((head - s - .12) / .1, 2.)) * step(head, 1.3));
  light *= uLight * smoothstep(uLift * 1.25 - .3, uLift * 1.25 + .1, fine * .6 + swell * .4 + .12);

  float soft = (.9 + 1.5 * near) * (.6 + .4 * uK);
  float side = (gl_VertexID & 1) == 0 ? -1. : 1.;
  float up = gl_VertexID < 2 ? -.04 : 1.;
  // All rays point at the same spot high above
  float lean = px / uSpan * .22 * tall;
  vec2 p = vec2(uBox.x + px + lean * up + side * soft * 2.4, uBox.y - uBox.w - hem - tall * up);
  vAt = vec2(side * 2.4, up);
  vRay = vec4(light * uSpan * 2.6 / ${RAYS}. / soft * .72, near, .3 + .7 * swell + w, uLift);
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
    1.1 * exp(-max(v, 0.) * 5.) + .1 * exp(-max(v, 0.) * 2.2),
    .3 * exp(-pow((v - .26) / .2, 2.)),
    .32 * exp(-pow((v - .5) / .25, 2.)),
    .45 * exp(-pow((v - .012) / .035, 2.)) * vRay.z * vRay.z);
  o = tone * foot * vRay.x * exp(-.5 * vAt.x * vAt.x);
}`

interface Bed { ribbon: Ribbon, view?: View, texture?: WebGLTexture }

function createRiver(): Engine {
  const beds = new Map<Sky, Bed>()

  function forget(s: Sky) {
    const b = beds.get(s)
    if (b?.texture && b.view?.ok) b.view.gl!.deleteTexture(b.texture)
    beds.delete(s)
  }

  return {
    begin(s) {
      const b = beds.get(s)
      if (b) b.ribbon = createRibbon(s.seed)
      else beds.set(s, { ribbon: createRibbon(s.seed) })
    },
    advance(s, dt) {
      if (dt) beds.get(s)?.ribbon.step(dt * (1 + s.surge * 1.4), s.flow, s.waves.map(o => ({ x: o.x / s.span, age: o.age, power: o.power })))
    },
    draw(view, s, f) {
      const gl = view.gl!
      const b = beds.get(s)
      if (!b) return
      if (b.view !== view || !b.texture || !gl.isTexture(b.texture)) {
        b.view = view
        b.texture = gl.createTexture()
        gl.bindTexture(gl.TEXTURE_2D, b.texture)
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, NODES, 1)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      }
      const at = view.use('river', RAY_FRAGMENT, RAY_VERTEX, s, f)
      if (!at) return
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, b.texture)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NODES, 1, gl.RG, gl.FLOAT, b.ribbon.points)
      gl.uniform1i(at.uRibbon ?? null, 0)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, RAYS)
    },
    forget,
  }
}

/** One ribbon of light in perspective, from the element's top edge to overhead, that winds itself into curls */
export function useAuroraOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<AuroraOptions> = {},
) {
  return useAuroraStage(canvas, target, options, createRiver())
}
