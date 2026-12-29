import type { InjectionKey, Ref } from 'vue'

/** What moves with the clock; only the parts that read it render while time passes */
export interface TraceAxis {
  /** The clock as drawn, in ms: glides from one value of `now` to the next */
  at: Readonly<Ref<number>>
  /** Where the glide on its way began, null when it rests */
  from: Readonly<Ref<number | null>>
  /** Where that glide goes: the clock as given */
  to: Readonly<Ref<number>>
  /** Ms across the full width */
  range: Readonly<Ref<number>>
  /** Id of the run on show */
  run: Readonly<Ref<string>>
}
export const traceAxisKey: InjectionKey<TraceAxis> = Symbol('trace-axis')
