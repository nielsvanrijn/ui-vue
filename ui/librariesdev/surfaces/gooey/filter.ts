import { h, type FunctionalComponent, type VNode } from 'vue'
import type { ShadowLayer } from './shadow'

/** Alpha-binarize matrix used before spread dilation: the goo alpha has a soft
 *  fringe past the opaque edge, and dilating it directly reads as a second hairline. */
const BINARIZE = '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 60 -29.5'

/** CSS inset emulation on the liquid: paint the colour where the silhouette is not covered by a
 *  shrunk, offset or blurred copy of itself, so the edge follows the merged goo. */
function insetPass(s: ShadowLayer, i: number): VNode[] {
  const parts: VNode[] = []
  let src = 'bin'
  // Eroded by the spread only: an offset-only inset leaves a strip along one edge and nothing else
  if (s.spread !== 0) {
    parts.push(h('feMorphology', { key: `${i}er`, in: src, operator: s.spread > 0 ? 'erode' : 'dilate', radius: Math.abs(s.spread), result: `s${i}-er` }))
    src = `s${i}-er`
  }
  if (s.x !== 0 || s.y !== 0) {
    parts.push(h('feOffset', { key: `${i}o`, in: src, dx: s.x, dy: s.y, result: `s${i}-o` }))
    src = `s${i}-o`
  }
  if (s.blur > 0) {
    parts.push(h('feGaussianBlur', { key: `${i}b`, in: src, stdDeviation: s.blur / 2, result: `s${i}-b` }))
    src = `s${i}-b`
  }
  parts.push(
    h('feComposite', { key: `${i}band`, in: 'bin', in2: src, operator: 'out', result: `s${i}-band` }),
    h('feFlood', { 'key': `${i}c`, 'flood-color': s.color, 'result': `s${i}-c` }),
    h('feComposite', { key: `${i}f`, in: `s${i}-c`, in2: `s${i}-band`, operator: 'in', result: `s${i}` }),
  )
  return parts
}

function shadowPass(s: ShadowLayer, i: number): VNode[] {
  const parts: VNode[] = []
  let src = 'shape'
  if (s.spread !== 0) {
    parts.push(h('feMorphology', { key: `${i}sp`, in: 'bin', operator: s.spread > 0 ? 'dilate' : 'erode', radius: Math.abs(s.spread), result: `s${i}-sp` }))
    src = `s${i}-sp`
  }
  if (s.blur > 0) {
    parts.push(h('feGaussianBlur', { key: `${i}b`, in: src, stdDeviation: s.blur / 2, result: `s${i}-b` }))
    src = `s${i}-b`
  }
  if (s.x !== 0 || s.y !== 0) {
    parts.push(h('feOffset', { key: `${i}o`, in: src, dx: s.x, dy: s.y, result: `s${i}-o` }))
    src = `s${i}-o`
  }
  parts.push(
    h('feFlood', { 'key': `${i}c`, 'flood-color': s.color, 'result': `s${i}-c` }),
    h('feComposite', { key: `${i}f`, in: `s${i}-c`, in2: src, operator: 'in', result: `s${i}` }),
  )
  return parts
}

export interface LiquidFilterProps {
  blur: number
  contrast: number
  shadows: ShadowLayer[]
  waviness: number
  wavinessFreq: number
}

/** The primitives inside the group's `<filter>` */
export const LiquidFilter: FunctionalComponent<LiquidFilterProps> = ({ blur, contrast, shadows, waviness, wavinessFreq }) => {
  const wavy = waviness > 0
  // The intercept tracks the slope, so the threshold stays near the crossing of the classic 18/-7 pair
  const intercept = Math.round((0.5 - contrast * (5 / 12)) * 100) / 100
  const nodes: VNode[] = [
    h('feGaussianBlur', { key: 'blur', in: 'SourceGraphic', stdDeviation: blur, result: 'blur' }),
    h('feColorMatrix', { key: 'goo', in: 'blur', type: 'matrix', values: `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${contrast} ${intercept}`, result: 'goo' }),
    h('feComposite', { key: 'shape', in: 'SourceGraphic', in2: 'goo', operator: 'atop', result: wavy ? 'shape-raw' : 'shape' }),
  ]
  if (wavy) {
    nodes.push(
      h('feTurbulence', { key: 'noise', type: 'fractalNoise', baseFrequency: wavinessFreq, numOctaves: 2, seed: 7, result: 'wave-noise' }),
      h('feDisplacementMap', { key: 'wave', in: 'shape-raw', in2: 'wave-noise', scale: waviness * 2, xChannelSelector: 'R', yChannelSelector: 'G', result: 'shape' }),
    )
  }
  if (shadows.some(s => s.inset || s.spread !== 0)) nodes.push(h('feColorMatrix', { key: 'bin', in: 'shape', type: 'matrix', values: BINARIZE, result: 'bin' }))
  nodes.push(...shadows.flatMap((s, i) => s.inset ? insetPass(s, i) : shadowPass(s, i)))
  if (shadows.length) {
    // CSS paints the first shadow of a list on top: outer passes merge in reverse below the shape, insets above it
    const index = shadows.map((s, i) => ({ inset: s.inset, name: `s${i}` }))
    const order = [...index.filter(s => !s.inset).reverse().map(s => s.name), 'shape', ...index.filter(s => s.inset).map(s => s.name)]
    nodes.push(h('feMerge', { key: 'merge' }, order.map(name => h('feMergeNode', { key: name, in: name }))))
  }
  return nodes
}
LiquidFilter.props = ['blur', 'contrast', 'shadows', 'waviness', 'wavinessFreq']
