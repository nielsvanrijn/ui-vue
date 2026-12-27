import type { MaybeRefOrGetter, Ref } from 'vue'
import { ColdAir } from './cold'
import {
  CRYSTAL_FRAGMENT, CRYSTAL_SIZES, CRYSTAL_VERTEX, growCrystals, HEAD, INK, lowTips, NEEDLE, SPARK_FRAGMENT, SPARK_VERTEX, tearLoose,
} from './crystals'
import { ENVIRONMENT, NOISE } from './light'
import { beadSprite, clamp, colour, plainIce, rand, smooth, useFrostStage, View, type Engine, type Frame, type FrostOptions, type Ice, type Ink } from './stage'

export type { FrostBurst, FrostOptions, FrostOrigin, FrostPreset } from './stage'

/** The film of grown-together grains on the element, each with its own facet, and the rime along the rim */
const FILM = `${HEAD}${INK}
uniform vec2 uHalf;
uniform float uRadius;
${NOISE}
${ENVIRONMENT}
void main() {
  vec2 px = gl_FragCoord.xy / uDpr;
  px.y = uSize.y - px.y;
  vec2 p = px - uCentre;
  vec2 q = abs(p) - uHalf + uRadius;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
  if (d > 9. * uK) { color = vec4(0.); return; }
  float deep = min(uHalf.x, uHalf.y);
  vec2 g = p / (12.5 * mix(uK, 1., .35));
  vec2 id = floor(g);
  float one = 9., two = 9.;
  vec2 own = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = id + vec2(x, y);
    // Every grain is a plate lying its own way, longer than it is wide
    float way = hash(c + 19.) * 6.283;
    vec2 o = g - c - .5 - (vec2(hash(c), hash(c + 41.)) - .5) * .82;
    float l = length(vec2(dot(o, vec2(cos(way), sin(way))) * .74, dot(o, vec2(-sin(way), cos(way))) * 1.3));
    if (l < one) { two = one; one = l; own = c; }
    else two = min(two, l);
  }
  vec2 tilt = vec2(hash(own + 5.), hash(own + 77.)) - .5;
  float melt = smoothstep(.02 + .14 * hash(own + 9.), .5 + .25 * hash(own + 9.), uMelt);
  // Whole grains join at the freezing front, one by one
  float cloud = noise(own * .21);
  float front = uCover * deep * 1.75 * (.35 + .95 * cloud + .3 * hash(own + 3.)) + deep * .8 * smoothstep(.75, 1., uCover);
  float in_ = max(-d, 0.);
  float there = smoothstep(.6, -.6, d) * smoothstep(front, front - 5. * uK, in_) * (1. - melt);
  float edge = exp(-in_ / (deep * .3));
  float seam = smoothstep(.09, .0, two - one);
  vec3 n = normalize(vec3(tilt * 1.15 + (one * (g - own - .5)) * .5, 1.));
  vec3 r = 2. * n.z * n - vec3(0., 0., 1.);
  float shine = windows(r, uTime * 1.3);
  float lit = clamp(dot(n, normalize(vec3(-.5, -.68, .9))), 0., 1.);
  float wave = uCrack > 0. ? exp(-pow((uCrack * 1.4 - length(p - uHit) / 220. - .12) * 8., 2.)) : 0.;
  // Rime: a crumbly white crust the needles are rooted in
  float crumb = noise(p * .34 / uK) * .6 + noise(p * .9 / uK + 4.) * .5;
  float crust = (.4 + 4.4 * crumb) * uK * min(1., uCover * 2.) * (1. - uMelt);
  float rime = smoothstep(crust + .7, crust - 1.6, abs(d + .6 * uK) * (d > 0. ? 1. : .75)) * (1. - smoothstep(.4, .75, uMelt));
  float grit = noise(p * 1.3 / mix(uK, 1., .5)) * .6 + lit * .5;
  vec3 c;
  float a;
  if (uDark > .5) {
    c = mix(uDeep * .7, uBase, lit * .8 + .1) * there * (.09 + .34 * edge);
    c += uCore * there * (shine * (.07 + .5 * edge) + seam * (.05 + .2 * edge) + wave * .5);
    a = there * (.12 + .36 * edge);
    c = mix(c, mix(uBase, uCore, clamp(grit, 0., 1.)) * (.6 + .4 * grit), rime * .85);
    a = max(a, rime * .85);
  }
  else {
    vec3 grain = mix(uBase, vec3(1), smoothstep(.45, .95, lit) * .55 * (.3 + .7 * edge));
    grain = mix(grain, uDeep, seam * .3);
    grain = mix(grain, vec3(1), clamp(shine * (.25 + .75 * edge) + wave * .5, 0., 1.));
    a = there * (.22 + .44 * edge + shine * .3 * edge);
    c = grain * a;
    vec3 snow = mix(uBase, vec3(1), smoothstep(.3, .8, grit));
    c = mix(c, snow, rime * .9);
    a = mix(a, 1., rime * .9);
  }
  a = clamp(max(a, max(c.r, max(c.g, c.b)) * step(.5, uDark)), 0., 1.);
  color = vec4(min(c, vec3(a)), a) * border();
}`

const AIR = `${HEAD}${INK}
uniform sampler2D uMist;
uniform vec2 uGrid, uHalf;
uniform float uCell, uRadius;
${NOISE}
// Smooth lookup: straight blending between cells would show their corners
float mist(vec2 px) {
  vec2 at = px / uCell - .5;
  vec2 i = floor(at), f = fract(at);
  vec2 s = f * f * (3. - 2. * f);
  float soft = texture(uMist, (i + s + .5) / uGrid).r;
  float wide = (texture(uMist, (at + vec2(1.1, .4) + .5) / uGrid).r + texture(uMist, (at + vec2(-.4, 1.1) + .5) / uGrid).r + texture(uMist, (at + vec2(-1.1, -.4) + .5) / uGrid).r + texture(uMist, (at + vec2(.4, -1.1) + .5) / uGrid).r) * .25;
  return mix(soft, wide, .6);
}
void main() {
  vec2 px = gl_FragCoord.xy / uDpr;
  px.y = uSize.y - px.y;
  vec2 p = px - uCentre;
  vec2 q = abs(p) - uHalf + uRadius;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
  vec2 drift = vec2(uTime * 3., -uTime * 15.);
  vec2 bend = (vec2(fbm((p + drift) * .04), fbm((p + drift) * .04 + 50.)) - .5) * 15. * mix(uK, 1., .3);
  float m = mist(px + bend);
  float wisp = fbm((p + bend * 1.6 + drift * 1.3) * vec2(.05, .036) / mix(uK, 1., .5));
  float dense = 1. - exp(-2.1 * max(0., m * (.2 + 1.7 * wisp * wisp * 1.6) - .05));
  float shade = clamp(.55 + (m - mist(px + bend - vec2(5., 7.))) * 2.6 + (wisp - .5) * 1.1, 0., 1.);
  float a = dense * smoothstep(-3.5 * uK, 2.5, d);
  vec3 c = uDark > .5 ? mix(mix(uDeep, uBase, .5), mix(uBase, uCore, .6), shade) : mix(mix(uBase, vec3(.8), .25), mix(uBase, vec3(1), .65), shade);
  a *= (uDark > .5 ? .12 + .46 * shade : .62) * border();
  a += (hash(gl_FragCoord.xy) - .5) / 255. * step(.004, a);
  color = vec4(c * a, a);
}`

type Mesh = ReturnType<View['array']>

interface Drip { x: number, y: number, vy: number, r: number, size: number, wait: number, tip: ReturnType<typeof lowTips>[number] }

interface Crown {
  view: View
  data: Float32Array
  mesh: Mesh
  air?: ColdAir
  texture: WebGLTexture | null
  loose?: { needles: Mesh, sparks: Mesh }
  drips: Drip[]
  drop?: HTMLCanvasElement
  dropInk?: Ink
}

let view: View | undefined
function shared() {
  if (!view || (!view.ok && !view.users)) view = new View()
  return view
}

function createCrystals(): Engine {
  let own: View | undefined
  const crowns = new Map<Ice, Crown>()

  function freeLoose(c: Crown) {
    c.loose?.needles.free()
    c.loose?.sparks.free()
    c.loose = undefined
  }

  function grow(ice: Ice) {
    if (!own) {
      own = shared()
      own.users++
    }
    if (!own.ok) return
    const old = crowns.get(ice)
    old?.mesh.free()
    const data = growCrystals(ice)
    crowns.set(ice, {
      texture: old?.texture ?? own.gl!.createTexture(), loose: old?.loose, air: old?.air,
      view: own, data, mesh: own.array(data, CRYSTAL_SIZES, { data: NEEDLE, size: 3 }), drips: [],
    })
  }

  function burst(ice: Ice) {
    const c = crowns.get(ice)
    if (!c || !c.view.ok) return
    freeLoose(c)
    const { needles, sparks } = tearLoose(ice, c.data)
    c.loose = { needles: c.view.array(needles, CRYSTAL_SIZES, { data: NEEDLE, size: 3 }), sparks: c.view.array(sparks, [4, 4]) }
    c.air?.blow(ice.hit.x, ice.hit.y, 260 * (0.5 + 0.5 * ice.k))
  }

  function melt(ice: Ice) {
    const c = crowns.get(ice)
    if (!c) return
    const tips = lowTips(ice, c.data)
    const n = Math.round(clamp(ice.w / 9, 6, 30))
    c.drips = Array.from({ length: tips.length ? n : 0 }, () => {
      const tip = tips[Math.floor(Math.random() * tips.length)]!
      return { x: 0, y: 0, vy: 0, r: 0, size: rand(2, 3.5) * (0.5 + 0.5 * ice.k), wait: rand(0.1, 1.75), tip }
    })
  }

  function moveAir(f: Frame, ice: Ice, c: Crown) {
    const cols = c.air ? Math.ceil(f.w / c.air.cell) : 0
    if (!c.air || cols !== c.air.cols || Math.ceil(f.h / c.air.cell) !== c.air.rows) c.air = ColdAir.fit(f.w, f.h, ice)
    const flood = ice.phase === 'freeze' ? 0.7 + 0.5 * (1 - smooth(1.8, 3.6, ice.age)) : ice.phase === 'thaw' ? 1.15 * (1 - smooth(0.6, 0.95, ice.melt)) : 0.6
    const flow = ice.cover > 0 ? (0.25 + 0.75 * smooth(0, 0.7, ice.cover)) * flood * (0.6 + 0.4 * ice.power) : 0
    c.air.step(f.dt, f.time, flow, ice.phase === 'thaw' ? smooth(0.05, 0.45, ice.melt) : 0)
    c.air.bleed()
  }

  function drawDrips(f: Frame, ice: Ice, c: Crown) {
    if (!c.drips.length) return
    const { ctx, dt } = f
    if (c.dropInk !== ice.ink) {
      c.drop = beadSprite(ice.ink)
      c.dropInk = ice.ink
    }
    ctx.save()
    ctx.translate(ice.x, ice.y)
    const floor = ice.h / 2 + 88
    let n = 0
    for (const o of c.drips) {
      if ((o.wait -= dt) > 0) {
        c.drips[n++] = o
        continue
      }
      if (o.r < 1) {
        // Hangs on the shrinking tip until it is too heavy
        const m = smooth(o.tip.rnd * 0.4, o.tip.rnd * 0.4 + 0.55, ice.melt)
        const len = o.tip.len * (1 - m)
        o.r = Math.min(1, o.r + dt * 2.4)
        o.x = o.tip.x + o.tip.dx * len
        o.y = o.tip.y + o.tip.dy * len + o.size * o.r * 0.7
      }
      else {
        o.vy += 780 * dt
        o.y += o.vy * dt
      }
      if (o.y > floor) continue
      c.drips[n++] = o
      const stretch = Math.min(0.55, o.vy / 620)
      const rx = o.size * o.r * (1 - stretch * 0.3)
      const ry = o.size * o.r * (1.1 + stretch)
      ctx.globalAlpha = 1 - smooth(floor - 36, floor, o.y)
      ctx.drawImage(c.drop!, o.x - rx, o.y - ry, rx * 2, ry * 2)
    }
    c.drips.length = n
    ctx.restore()
  }

  function render(f: Frame, ice: Ice, c: Crown) {
    const { view: v } = c
    const gl = v.gl!
    const size = v.open(f)
    const use = (name: string, fragment: string, vertex?: string, attributes?: string[]) => {
      const p = v.program(name, fragment, vertex, attributes)
      if (!p) return undefined
      const { at } = p
      gl.useProgram(p.id)
      gl.uniform2f(at.uSize ?? null, f.w, f.h)
      gl.uniform2f(at.uCentre ?? null, ice.x, ice.y)
      gl.uniform2f(at.uHalf ?? null, ice.w / 2, ice.h / 2)
      gl.uniform1f(at.uRadius ?? null, ice.r)
      gl.uniform2f(at.uHit ?? null, ice.hit.x, ice.hit.y)
      gl.uniform1f(at.uDpr ?? null, size.dpr)
      gl.uniform1f(at.uTime ?? null, f.time % 900)
      gl.uniform1f(at.uDark ?? null, ice.ink.dark ? 1 : 0)
      gl.uniform1f(at.uAlpha ?? null, ice.alpha)
      gl.uniform1f(at.uK ?? null, ice.k)
      gl.uniform1f(at.uCover ?? null, ice.cover)
      gl.uniform1f(at.uMelt ?? null, ice.melt)
      gl.uniform1f(at.uCrack ?? null, ice.crack)
      gl.uniform1f(at.uBurst ?? null, -1)
      colour(gl, at.uDeep, ice.ink.deep)
      colour(gl, at.uBase, ice.ink.base)
      colour(gl, at.uCore, ice.ink.core)
      return at
    }
    const needles = (mesh: Mesh, loose: boolean) => {
      const at = use('crystal', CRYSTAL_FRAGMENT, CRYSTAL_VERTEX, ['corner', 'root', 'axis', 'look', 'fly'])
      if (!at) return
      if (loose) {
        gl.uniform1f(at.uBurst ?? null, ice.burst)
        gl.uniform1f(at.uCover ?? null, 1)
        gl.uniform1f(at.uMelt ?? null, 0)
        gl.uniform1f(at.uCrack ?? null, 0)
      }
      gl.enable(gl.DEPTH_TEST)
      gl.bindVertexArray(mesh.vao)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, NEEDLE.length / 3, mesh.count)
      gl.disable(gl.DEPTH_TEST)
    }
    if (ice.cover > 0) {
      if (use('film', FILM)) v.fill()
      needles(c.mesh, false)
    }
    if (c.air?.alive) {
      const at = use('air', AIR)
      if (at) {
        gl.bindTexture(gl.TEXTURE_2D, c.texture)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, c.air.cols, c.air.rows, 0, gl.RED, gl.UNSIGNED_BYTE, c.air.pixels)
        for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR)
        for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE)
        gl.uniform2f(at.uGrid ?? null, c.air.cols, c.air.rows)
        gl.uniform1f(at.uCell ?? null, c.air.cell)
        v.fill()
      }
    }
    if (c.loose && ice.burst >= 0) {
      needles(c.loose.needles, true)
      const at = use('spark', SPARK_FRAGMENT, SPARK_VERTEX, ['spot', 'kind'])
      if (at) {
        gl.uniform1f(at.uBurst ?? null, ice.burst)
        gl.bindVertexArray(c.loose.sparks.vao)
        gl.drawArrays(gl.POINTS, 0, c.loose.sparks.count)
      }
    }
    else if (c.loose) freeLoose(c)
    gl.bindVertexArray(null)
    v.copy(f, size)
  }

  return {
    grow,
    crack() {},
    burst,
    melt,
    draw(f, ices) {
      let busy = false
      for (const ice of ices) {
        const c = crowns.get(ice)
        if (!c || !c.view.ok) {
          plainIce(f, ice)
          continue
        }
        if (!ice.reduced && (ice.cover > 0 || c.air?.alive)) moveAir(f, ice, c)
        const lively = !!c.loose || !!c.air?.alive
        if (ice.cover > 0 || lively) render(f, ice, c)
        drawDrips(f, ice, c)
        if (c.drips.length || (lively && !ice.cover)) busy = true
      }
      return busy
    },
    clear() {
      for (const c of crowns.values()) {
        if (!c.view.ok) continue
        c.mesh.free()
        c.view.gl!.deleteTexture(c.texture)
        freeLoose(c)
      }
      crowns.clear()
      own?.leave()
      own = undefined
    },
  }
}

/** Crystals: crowns of faceted needles stand up along the outline while cold air pours off the element */
export function useFrostOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FrostOptions> = {},
) {
  return useFrostStage(canvas, target, options, createCrystals())
}
