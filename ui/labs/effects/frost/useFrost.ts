import type { MaybeRefOrGetter, Ref } from 'vue'
import { fracture, roundedPoly, shardCount, type Shard } from './fracture'
import { baked, FIELDS, GLACIER, MAX_DROPS, MAX_ICICLES, MAX_SITES, RELIGHT, SURFACE } from './glacier'
import { SHARD_FRAGMENT, SHARD_SIZES, SHARD_VERTEX, shatter, SPARK_FRAGMENT, SPARK_VERTEX } from './shatter'
import { clamp, colour, plainIce, rand, smooth, useFrostStage, View, type Engine, type Frame, type FrostOptions, type Ice } from './stage'

export type { FrostBurst, FrostOptions, FrostOrigin, FrostPreset } from './stage'

export interface Icicle { x: number, len: number, wide: number, delay: number, next: number, swell: number }
interface Drop { x: number, y: number, vy: number, r: number }

interface Block {
  view: View
  icicles: Icicle[]
  drops: Drop[]
  shards: Shard[]
  sites: Float32Array
  icicleData: Float32Array
  dropData: Float32Array
  /** What the last surface was drawn from; the same twice in a row means the ice stands still */
  look: string
  /** The surface of still ice; `kept` once it holds the current look */
  layers?: ReturnType<View['layers']>
  kept: boolean
  /** The fields the growing ice is made of, and the size and place they belong to */
  fields?: NonNullable<ReturnType<View['layers']>> & { key: string, corner: [number, number] }
  wet: boolean
  loose?: { mesh: ReturnType<View['array']>, sparks: ReturnType<View['array']> }
}

const [GROWING, STANDING] = [baked(GLACIER), baked(SURFACE)]
/** Room round the element for the fat rim, and under it for icicles and drops */
const [RIM, FALL] = [26, 100]

const SHARD_IN = ['spot', 'face', 'from', 'spin']
const SPARK_IN = ['spot', 'kind']

let view: View | undefined
function shared() {
  if (!view || view.lost || (!view.ok && !view.users)) view = new View()
  return view
}

const lengthOf = (ice: Ice, o: Icicle) => o.len * smooth(0.12 + o.delay * 0.3, 1.05, ice.cover) * (1 - smooth(0.05, 0.95, ice.melt))

function createGlacier(): Engine {
  let own: View | undefined
  const blocks = new Map<Ice, Block>()

  function freeLoose(b: Block) {
    b.loose?.mesh.free()
    b.loose?.sparks.free()
    b.loose = undefined
  }

  function join() {
    own?.leave()
    own = shared()
    own.users++
    return own
  }

  function grow(ice: Ice) {
    if (!own || own.lost) join()
    if (!own?.ok) return
    const { w, r, k } = ice
    const room = w - r * 1.1
    const n = Math.round(clamp(room / (13 * k), 3, MAX_ICICLES))
    const phase = Math.random() * 9
    const icicles = Array.from({ length: n }, (_, i): Icicle => {
      const at = (i + rand(0.2, 0.8)) / n
      // Long ones hang in groups with short ones between
      const tall = 0.5 + 0.5 * Math.sin(at * room / (24 * k) + phase)
      const len = (6 + 34 * tall ** 1.5 * rand(0.55, 1) + rand(0, 6)) * k * (0.5 + 0.5 * Math.min(1.5, ice.power))
      return { x: (at - 0.5) * room, len, wide: (2.1 + 0.095 * len / k + rand(0, 0.9)) * k, delay: Math.random(), next: rand(0, 0.5), swell: 0 }
    })
    const old = blocks.get(ice)
    blocks.set(ice, {
      shards: [], ...(old?.view === own ? old : undefined), view: own, icicles, drops: [], look: '', kept: false, wet: false,
      sites: new Float32Array(MAX_SITES * 4), icicleData: new Float32Array(MAX_ICICLES * 4), dropData: new Float32Array(MAX_DROPS * 4),
    })
  }

  function crack(ice: Ice) {
    const b = blocks.get(ice)
    if (!b) return
    const fat = 11 * ice.k * ice.power
    b.shards = fracture(roundedPoly(ice.w + fat, ice.h + fat, ice.r + fat / 2), ice.w + fat, ice.h + fat, ice.hit, Math.min(MAX_SITES, shardCount(ice.w, ice.h) - 2))
    b.shards.forEach((o, i) => b.sites.set([o.site.x, o.site.y, rand(-0.09, 0.09), rand(-0.09, 0.09)], i * 4))
  }

  function burst(ice: Ice) {
    const b = blocks.get(ice)
    if (!b || !b.view.ok || !b.shards.length) return
    freeLoose(b)
    const { mesh, sparks } = shatter(ice, b.shards, b.icicles.map(o => ({ ...o, len: lengthOf(ice, o) })))
    b.loose = { mesh: b.view.array(mesh, SHARD_SIZES), sparks: b.view.array(sparks, [4, 4]) }
    b.shards = []
  }

  /** Water gathers at the tips, lets go and falls */
  function drip(ice: Ice, b: Block, dt: number) {
    const { k } = ice
    for (const o of b.icicles) {
      if (!ice.melt || ice.melt > 0.85) o.swell = Math.max(0, o.swell - dt * 4)
      else if (o.next > 0) o.next -= dt
      else {
        o.swell += dt * 2.6
        if (o.swell >= 1 && b.drops.length < MAX_DROPS - MAX_ICICLES + 8) {
          b.drops.push({ x: o.x, y: ice.h / 2 + lengthOf(ice, o) + 2.2 * k, vy: 12, r: (1.5 + 0.4 * o.wide / k) * k * rand(0.8, 1.1) })
          o.swell = 0
          o.next = rand(0.15, 0.9)
        }
      }
    }
    let n = 0
    for (const d of b.drops) {
      d.vy += 780 * dt
      d.y += d.vy * dt
      if (d.y < ice.h / 2 + 96) b.drops[n++] = d
    }
    b.drops.length = n
    const { icicleData, dropData } = b
    icicleData.fill(0)
    dropData.fill(0)
    let at = 0
    b.icicles.forEach((o, i) => {
      const len = lengthOf(ice, o)
      icicleData.set([o.x, ice.h / 2 - 1 * k, len, o.wide * smooth(0, 0.4, ice.cover) * (1 - 0.7 * ice.melt)], i * 4)
      if (o.swell > 0 && at < MAX_DROPS) dropData.set([o.x, ice.h / 2 + len + 1.4 * k * o.swell, (0.5 + 1.5 * o.swell) * k, 0.85], at++ * 4)
    })
    b.wet = at + b.drops.length > 0
    for (const d of b.drops) if (at < MAX_DROPS) dropData.set([d.x, d.y, d.r * (1 - smooth(ice.h / 2 + 60, ice.h / 2 + 92, d.y)), clamp(1 - d.vy / 700, 0.45, 0.9)], at++ * 4)
  }

  function render(f: Frame, ice: Ice, b: Block) {
    const { view: v } = b
    const gl = v.gl!
    const size = v.open(f)
    const [l, t, r, d] = f.view
    // Close to a clipping parent the fade stays clear of the ice on the element itself
    const fades = [l > 0 ? ice.x - ice.w / 2 - l : 99, t > 0 ? ice.y - ice.h / 2 - t : 99, r < f.w ? r - ice.x - ice.w / 2 : 99, d < f.h ? d - ice.y - ice.h / 2 : 99].map(gap => clamp(gap * 0.6, 4, 24))
    const use = (name: string, fragment: string, vertex?: string, attributes?: string[]) => {
      const p = v.program(name, fragment, vertex, attributes)
      if (!p) return undefined
      const { at } = p
      gl.useProgram(p.id)
      gl.uniform2f(at.uSize ?? null, f.w, f.h)
      gl.uniform2f(at.uCentre ?? null, ice.x, ice.y)
      gl.uniform1f(at.uDpr ?? null, size.dpr)
      gl.uniform4f(at.uView ?? null, l, t, r, d)
      gl.uniform4fv(at.uFade ?? null, fades)
      gl.uniform1f(at.uTime ?? null, f.time % 900)
      gl.uniform1f(at.uDark ?? null, ice.ink.dark ? 1 : 0)
      gl.uniform1f(at.uAlpha ?? null, ice.alpha)
      gl.uniform1f(at.uK ?? null, ice.k)
      gl.uniform1f(at.uBurst ?? null, ice.burst)
      colour(gl, at.uDeep, ice.ink.deep)
      colour(gl, at.uBase, ice.ink.base)
      colour(gl, at.uCore, ice.ink.core)
      return at
    }
    const surface = (name: string, fragment: string, set?: (at: Record<string, WebGLUniformLocation | null>) => void) => {
      const at = use(name, fragment)
      if (at) {
        gl.uniform2f(at.uShift ?? null, 0, 0)
        gl.uniform2f(at.uHalf ?? null, ice.w / 2, ice.h / 2)
        gl.uniform1f(at.uRadius ?? null, ice.r)
        gl.uniform1f(at.uPower ?? null, 0.5 + 0.5 * ice.power)
        gl.uniform1f(at.uCover ?? null, ice.cover)
        gl.uniform1f(at.uMelt ?? null, ice.melt)
        gl.uniform1f(at.uCrack ?? null, ice.crack && b.shards.length ? ice.crack : 0)
        gl.uniform4f(at.uFrom ?? null, ice.from?.x ?? 0, ice.from?.y ?? 0, ice.from ? 1 : 0, 0)
        gl.uniform2f(at.uHit ?? null, ice.hit.x, ice.hit.y)
        gl.uniform4fv(at.uIcicle ?? null, b.icicleData)
        gl.uniform4fv(at.uDrop ?? null, b.dropData)
        gl.uniform4fv(at.uSite ?? null, b.sites)
        gl.uniform1i(at.uSites ?? null, b.shards.length)
        gl.uniform1i(at.uShape ?? null, 0)
        gl.uniform1i(at.uInner ?? null, 1)
        set?.(at)
        v.fill()
      }
    }
    const show = (textures: (WebGLTexture | null)[]) => textures.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
    })
    /** Works out the fields when they are not there yet; false where the browser can't */
    const lay = () => {
      const rim = RIM * Math.max(1, ice.power)
      const left = Math.max(0, Math.floor((ice.x - ice.w / 2 - rim) * size.dpr))
      const right = Math.min(size.w, Math.ceil((ice.x + ice.w / 2 + rim) * size.dpr))
      const low = Math.max(0, Math.floor((f.h - ice.y - ice.h / 2 - FALL) * size.dpr))
      const high = Math.min(size.h, Math.ceil((f.h - ice.y + ice.h / 2 + rim) * size.dpr))
      const key = [left, right, low, high, ice.x, ice.y, ice.k, size.dpr].join()
      if (b.fields?.key === key) return true
      const [w, h] = [Math.max(1, right - left), Math.max(1, high - low)]
      if (b.fields?.w !== w || b.fields.h !== h) {
        b.fields?.free()
        const made = v.layers(w, h, ['four', 'four', 'four', 'bytes'])
        b.fields = made && { ...made, key, corner: [left, low] }
      }
      if (!b.fields) return false
      Object.assign(b.fields, { key, corner: [left, low] })
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fields.fbo)
      gl.viewport(0, 0, w, h)
      gl.disable(gl.BLEND)
      surface('fields', FIELDS, at => gl.uniform2f(at.uShift ?? null, left, low))
      gl.enable(gl.BLEND)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, size.w, size.h)
      return true
    }
    /** The full surface, from the fields where that works */
    const form = (name: string, whole: string, fast: string) => {
      if (!b.fields) return surface(name, whole)
      show(b.fields.textures)
      const { corner } = b.fields
      surface(`${name} baked`, fast, (at) => {
        ['uField', 'uRight', 'uBelow', 'uAir'].forEach((key, i) => gl.uniform1i(at[key] ?? null, i))
        gl.uniform2i(at.uCorner ?? null, ...corner)
      })
    }
    if (ice.cover > 0) {
      const look = b.wet || ice.melt || ice.crack ? '' : [ice.cover, ice.power, ice.w, ice.h, ice.r, ice.k, ice.x, ice.y, f.w, size.w, size.h].join()
      const still = !!look && look === b.look
      if (!still) b.kept = false
      b.look = look
      if (still && !b.kept) {
        if (b.layers?.w !== size.w || b.layers.h !== size.h) {
          b.layers?.free()
          b.layers = v.layers(size.w, size.h, ['four', 'two'])
        }
        if (b.layers) {
          lay()
          gl.bindFramebuffer(gl.FRAMEBUFFER, b.layers.fbo)
          gl.disable(gl.BLEND)
          form('surface', SURFACE, STANDING)
          gl.enable(gl.BLEND)
          gl.bindFramebuffer(gl.FRAMEBUFFER, null)
          b.kept = true
          b.fields?.free()
          b.fields = undefined
          // A quiet moment to compile what a burst needs, which would otherwise hold it up
          v.program('shard', SHARD_FRAGMENT, SHARD_VERTEX, SHARD_IN)
          v.program('spark', SPARK_FRAGMENT, SPARK_VERTEX, SPARK_IN)
        }
      }
      if (b.kept && b.layers) {
        show(b.layers.textures)
        surface('relight', RELIGHT)
      }
      else {
        lay()
        form('glacier', GLACIER, GROWING)
      }
    }
    if (b.loose && ice.burst >= 0) {
      if (use('shard', SHARD_FRAGMENT, SHARD_VERTEX, SHARD_IN)) {
        gl.bindVertexArray(b.loose.mesh.vao)
        gl.enable(gl.CULL_FACE)
        // The far sides first, seen through the near ones
        for (const side of [gl.FRONT, gl.BACK]) {
          gl.cullFace(side)
          gl.drawArrays(gl.TRIANGLES, 0, b.loose.mesh.count)
        }
        gl.disable(gl.CULL_FACE)
      }
      if (use('spark', SPARK_FRAGMENT, SPARK_VERTEX, SPARK_IN)) {
        gl.bindVertexArray(b.loose.sparks.vao)
        gl.drawArrays(gl.POINTS, 0, b.loose.sparks.count)
      }
    }
    else if (b.loose) freeLoose(b)
    gl.bindVertexArray(null)
    v.copy(f, size)
  }

  return {
    grow,
    crack,
    burst,
    melt(ice) {
      for (const o of blocks.get(ice)?.icicles ?? []) o.next = rand(0, 0.7)
    },
    draw(f, ices) {
      let busy = false
      for (const ice of ices) {
        const b = blocks.get(ice)
        // A lost context never comes back: the ice moves to a new one, without the pieces that were flying
        if (b?.view.lost) {
          const next = own && !own.lost ? own : join()
          if (next.ok) Object.assign(b, { view: next, look: '', kept: false, layers: undefined, fields: undefined, loose: undefined })
        }
        if (!b || !b.view.ok) {
          plainIce(f, ice)
          continue
        }
        drip(ice, b, f.dt)
        if (b.drops.length) busy = true
        if (ice.cover > 0 || b.loose) render(f, ice, b)
      }
      return busy
    },
    clear() {
      for (const b of blocks.values()) {
        if (!b.view.ok) continue
        freeLoose(b)
        b.layers?.free()
        b.fields?.free()
      }
      blocks.clear()
      own?.leave()
      own = undefined
    },
  }
}

/** Clear ice: a thick, glossy block with icicles closes round the element and breaks into real chunks */
export function useFrost(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FrostOptions> = {},
) {
  return useFrostStage(canvas, target, options, createGlacier())
}
