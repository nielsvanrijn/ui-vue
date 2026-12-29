import { onMounted, watch } from 'vue'
import { attachMetalBend } from './engine/bend/bend'
import { BEND } from './engine/bend/config'
import type { BendConfig } from './engine/bend/config'
import { resolveTarget } from './types'
import type { MetalFxTarget } from './types'

/** The pointer presses a liquid dent into the ring; `target` is the `<MetalFx>` */
export function useMetalBend(target: MetalFxTarget, getConfig: () => BendConfig = () => BEND) {
  onMounted(() => {
    watch(() => resolveTarget(target), (el, _, onCleanup) => {
      if (el) onCleanup(attachMetalBend(el, getConfig))
    }, { immediate: true, flush: 'post' })
  })
}
