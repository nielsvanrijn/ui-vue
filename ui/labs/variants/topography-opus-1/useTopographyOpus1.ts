import type { MaybeRefOrGetter, Ref } from 'vue'
import { useTopographyStage, type TopographyOptions } from './stage'

export type { TopographyBurst, TopographyOptions, TopographyOrigin, TopographyPreset } from './stage'

const LINES = `
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  Ground a = land(p);
  float line = stroke(reach(a, round(a.h)), uWidth);
  // Where lines crowd they thin out, or steep ground would turn into a solid patch
  float room = 1. / max(length(a.slope), 1e-6);
  line *= mix(.45, 1., smoothstep(uWidth, uWidth * 3.5, room)) * mix(.82, .86, uDark);
  o = vec4(uInk * line, line);
}`

/** Pure contour lines: thin, even and crisp */
export function useTopographyOpus1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  options: MaybeRefOrGetter<TopographyOptions> = {},
) {
  return useTopographyStage(canvas, options, { fragment: LINES })
}
