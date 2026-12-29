import type { MaybeRefOrGetter, Ref } from 'vue'
import { createCannon } from './cannon'
import { createPopper } from './popper'
import { createRain } from './rain'
import { useConfettiStage, type ConfettiOptions } from './stage'

export type { ConfettiBurst, ConfettiKind, ConfettiOptions, ConfettiOrigin, ConfettiPreset } from './stage'

/** Paper confetti on a canvas over the room around an element. See `Confetti.vue` for a wrapper. */
export function useConfetti(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<ConfettiOptions> = {},
) {
  return useConfettiStage(canvas, target, options, { cannon: createCannon, rain: createRain, popper: createPopper })
}
