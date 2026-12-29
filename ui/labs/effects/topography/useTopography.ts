import { toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { createLabels, FIRST, INDEX } from './labels'
import { useTopographyStage, type Engine, type Frame, type TopographyOptions } from './stage'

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

const SURVEY = `
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  Ground a = land(p);
  float level = round(a.h), place = (level - ${FIRST}.) / ${INDEX}.;
  float index = 1. - min(1., abs(place - round(place)) * ${INDEX}.);
  float width = uWidth * mix(.8, 1.6, index);
  float line = stroke(reach(a, level), width);
  float room = 1. / max(length(a.slope), 1e-6);
  line *= mix(mix(.4, 1., smoothstep(uWidth, uWidth * 3.5, room)) * .56, .92, index);
  o = vec4(uInk * line, line);
}`

/**
 * A living contour map. Plain: thin, even lines. `survey`: every fifth line heavier,
 * with elevations that ride along with it and a height for every pin.
 */
export function useTopography(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  options: MaybeRefOrGetter<TopographyOptions & { survey?: boolean }> = {},
) {
  const labels = createLabels()
  const survey = () => !!toValue(options).survey
  const engine: Engine = {
    get fragment() { return survey() ? SURVEY : LINES },
    get text() { return survey() },
    advance: (f: Frame) => survey() ? labels.advance(f) : undefined,
    over: (f: Frame) => survey() ? labels.draw(f) : undefined,
  }
  return useTopographyStage(canvas, options, engine)
}
