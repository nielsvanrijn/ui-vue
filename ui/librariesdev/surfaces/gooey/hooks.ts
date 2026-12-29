import { inject, onActivated, onBeforeUnmount, onDeactivated, onMounted, onUnmounted, readonly, ref } from 'vue'
import { LIQUID, type LiquidContext } from './context'

export function useLiquid(): LiquidContext {
  const context = inject(LIQUID, null)
  if (!context) throw new Error('<LiquidItem> must be placed inside <Liquid>.')
  return context
}

export function useReducedMotion() {
  const reduced = ref(false)
  let query: MediaQueryList | undefined
  const read = () => { reduced.value = !!query?.matches }
  onMounted(() => {
    query = window.matchMedia('(prefers-reduced-motion: reduce)')
    read()
    query.addEventListener('change', read)
  })
  onBeforeUnmount(() => query?.removeEventListener('change', read))
  return readonly(reduced)
}

/**
 * Runs `start` once mounted and the function it returns once the element has left the page. A
 * `<Transition>` keeps an element in the page after its component is unmounted, and the liquid has
 * to stay with it for that long. Also stops and starts again with `<KeepAlive>`.
 */
export function useInPage(element: () => Element | null, start: () => () => void) {
  let node: Element | null = null
  let stop: (() => void) | undefined
  let frame = 0

  function begin() {
    cancelAnimationFrame(frame)
    node = element()
    stop ??= start()
  }
  function end() {
    cancelAnimationFrame(frame)
    if (node?.isConnected) {
      frame = requestAnimationFrame(end)
      return
    }
    stop?.()
    stop = undefined
  }

  onMounted(begin)
  onActivated(begin)
  onDeactivated(end)
  onUnmounted(end)
}

const SVG = 'http://www.w3.org/2000/svg'

export function svgElement<K extends keyof SVGElementTagNameMap>(tag: K, style: Partial<CSSStyleDeclaration> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag)
  Object.assign(el.style, style)
  return el
}

/** The element an item follows: the first one in it that is laid out, so `v-if` and `v-show` can swap it */
export function followedElement(host: HTMLElement | null): HTMLElement | null {
  for (const child of host?.children ?? []) {
    if (child.getClientRects().length) return child as HTMLElement
  }
  return null
}
