#!/usr/bin/env node
// Captures a still of every item's demo stage, in dark and light, for the cards on the collection pages.
// Needs the dev server running (pnpm dev); see README.md. Per-item crops and wait conditions: previews.config.mjs.
//
//   pnpm previews [--only <collection|slug|collection/slug|collection/category folder>[,…]] [--force] [--base http://localhost:3000]
//
// Env: PLAYWRIGHT_MODULE (import path of playwright, default "playwright"),
//      PLAYWRIGHT_CHROMIUM (executablePath of a Chromium build, optional).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { categories as categoryHints, items as itemHints } from './previews.config.mjs'

const root = resolve(import.meta.dirname, '..')
const outDir = join(root, 'public/previews')
const manifestFile = join(root, 'app/assets/previews.json')

// Output size in px; the cards show the image at 16:10
const W = 800
const H = 500
const QUALITY = 0.75
// Narrowest frame in CSS px, so small demos are enlarged at most about 1.6 times
const MIN_FRAME = 560
// Time for intro animations after the demo has mounted (PREVIEWS_SETTLE overrides it)
const SETTLE_MS = Number(process.env.PREVIEWS_SETTLE) || 1500
// Room around what a demo draws
const PAD = 40

const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const option = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const only = option('--only')
const force = flag('--force')
const base = (option('--base') ?? process.env.PREVIEWS_BASE ?? 'http://localhost:3120').replace(/\/$/, '')

function listItems() {
  const items = []
  for (const collection of readdirSync(join(root, 'ui'), { withFileTypes: true })) {
    if (!collection.isDirectory()) continue
    const cDir = join(root, 'ui', collection.name)
    for (const category of readdirSync(cDir, { withFileTypes: true })) {
      if (!category.isDirectory()) continue
      for (const item of readdirSync(join(cDir, category.name), { withFileTypes: true })) {
        const meta = join(cDir, category.name, item.name, 'meta.ts')
        if (!item.isDirectory() || !existsSync(meta)) continue
        if (/\bhidden:\s*true/.test(readFileSync(meta, 'utf8'))) continue
        const hint = { ...categoryHints[`${collection.name}/${category.name}`], ...itemHints[`${collection.name}/${item.name}`] }
        items.push({ collection: collection.name, category: category.name, slug: item.name, hint })
      }
    }
  }
  return items
}

const fileOf = (item, theme) => join(outDir, item.collection, `${item.slug}-${theme}.webp`)

function matches(item) {
  if (!only) return true
  const { collection, category, slug } = item
  return only.split(',').some(o => [collection, slug, `${collection}/${slug}`, `${collection}/${category}`].includes(o))
}

async function openBrowser() {
  const mod = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
  const chromium = mod.chromium ?? mod.default?.chromium
  return chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
    // Software WebGL, for the canvas effects
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
}

async function themedPage(browser, theme) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 1600 },
    deviceScaleFactor: 2,
    colorScheme: theme,
  })
  await context.addInitScript((t) => {
    localStorage.setItem('nuxt-color-mode', t)
    // The dev server's own overlays
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = '#nuxt-devtools-container, nuxt-devtools-frame, nuxt-error-overlay, vite-error-overlay { display: none !important; }'
      document.head.append(style)
    })
  }, theme)
  return context.newPage()
}

async function capture(page, item) {
  const { until, settle = until ? 600 : SETTLE_MS, minFrame = MIN_FRAME, pad = PAD, frame, units } = item.hint
  await page.goto(`${base}/${item.collection}/${item.slug}`, { waitUntil: 'load', timeout: 60_000 })
  const stage = page.locator('[data-preview-stage]').first()
  await stage.waitFor({ timeout: 30_000 })
  // The demo is an async component: wait until it has rendered something with a size
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-preview-stage]')
    const child = el?.querySelector(':scope > div > *')
    return !!child && child.getBoundingClientRect().height > 0
  }, null, { timeout: 30_000 })
  await page.evaluate(async () => {
    // Lazy images out of view never load, so give up on them after a while
    const imgs = [...document.querySelectorAll('[data-preview-stage] img')]
    const ready = Promise.all([document.fonts.ready, ...imgs.map(img => (img.complete ? null : img.decode().catch(() => null)))])
    await Promise.race([ready, new Promise(r => setTimeout(r, 5000))])
  })
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
  await page.mouse.move(0, 0)
  if (until) await page.waitForFunction(until, null, { timeout: 40_000, polling: 50 })
  await page.waitForTimeout(settle)

  const box = await stage.boundingBox()
  const align = await stage.getAttribute('data-preview-stage')
  if (!box || box.width < 10 || box.height < 10) throw new Error('stage has no size')
  const ratio = W / H
  let clip
  if (frame) {
    const k = box.width / (units ?? box.width)
    const width = Math.min(frame.width * k, box.width, box.height * ratio)
    const height = width / ratio
    clip = {
      x: box.x + Math.min(frame.x * k, box.width - width),
      y: box.y + Math.min(frame.y * k, box.height - height),
      width,
      height,
    }
  }
  else if (align) {
    // Frame what the demo draws, with some room, so small demos are not lost in a large stage
    const art = await stage.evaluate((el) => {
      const s = el.getBoundingClientRect()
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const node of el.querySelectorAll(':scope > div *')) {
        if (node.closest('svg') !== node && node.closest('svg')) continue
        // Only the part that its scrolling or clipping ancestors leave visible
        const r = DOMRect.fromRect(node.getBoundingClientRect())
        for (let a = node.parentElement; a && a !== el; a = a.parentElement) {
          if (getComputedStyle(a).overflow === 'visible') continue
          const c = a.getBoundingClientRect()
          const [left, top] = [Math.max(r.left, c.left), Math.max(r.top, c.top)]
          r.width = Math.min(r.right, c.right) - left
          r.height = Math.min(r.bottom, c.bottom) - top
          r.x = left
          r.y = top
        }
        // Also skips 1 × 1 px text for screen readers
        if (r.width < 1 || r.height < 1 || r.width * r.height <= 1) continue
        // Layout wrappers span the stage; what is drawn are leaves, text and boxes with a fill or border
        const css = getComputedStyle(node)
        if (css.visibility === 'hidden' || Number(css.opacity) === 0) continue
        const drawn = !node.children.length || node.tagName === 'svg'
          || [...node.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
          || css.backgroundColor !== 'rgba(0, 0, 0, 0)' || css.backgroundImage !== 'none' || Number.parseFloat(css.borderTopWidth) > 0
        // Full-stage layers (backdrops) and effect overlays say nothing about where the demo is
        const covers = r.width >= s.width * 0.9 && r.height >= s.height * 0.9
        const overlay = css.pointerEvents === 'none' && /absolute|fixed/.test(css.position) && /^(canvas|svg)$/i.test(node.tagName)
        if (!drawn || covers || overlay) continue
        x0 = Math.min(x0, Math.max(r.left, s.left))
        y0 = Math.min(y0, Math.max(r.top, s.top))
        x1 = Math.max(x1, Math.min(r.right, s.right))
        y1 = Math.max(y1, Math.min(r.bottom, s.bottom))
      }
      return x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null
    })
    if (art) {
      let w = Math.max(art.width + 2 * pad, minFrame, (art.height + 2 * pad) * ratio)
      w = Math.min(w, box.width, box.height * ratio)
      const h = w / ratio
      const cx = art.x + art.width / 2
      const cy = align === 'top' ? art.y - pad + h / 2 : art.y + art.height / 2
      const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
      clip = {
        x: clamp(cx - w / 2, box.x, box.x + box.width - w),
        y: clamp(cy - h / 2, box.y, box.y + box.height - h),
        width: w,
        height: h,
      }
    }
  }
  // Otherwise crop the stage to the output's ratio, trimming the sides or the bottom
  if (!clip) {
    clip = box.width / box.height > ratio
      ? { x: box.x + (box.width - box.height * ratio) / 2, y: box.y, width: box.height * ratio, height: box.height }
      : { x: box.x, y: box.y, width: box.width, height: box.width / ratio }
  }
  // Inset by a pixel so the stage's ring and rounded corners stay out; the card draws its own frame
  clip = { x: clip.x + 1, y: clip.y + 1, width: clip.width - 2, height: clip.height - 2 }
  return page.screenshot({ clip, type: 'png' })
}

// Scales the screenshot down and encodes it as WebP in the browser, so no image library is needed
async function encode(page, png) {
  const url = await page.evaluate(async ({ b64, w, h, q }) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, w, h)
    const px = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer)
    if (px.every(p => p === px[0])) return ''
    return canvas.toDataURL('image/webp', q)
  }, { b64: png.toString('base64'), w: W, h: H, q: QUALITY })
  if (!url) throw new Error('the still is one flat colour; the page may have reloaded')
  if (!url.startsWith('data:image/webp')) throw new Error('this browser cannot encode WebP')
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
}

function writeManifest(items) {
  const known = new Set(items.map(i => `${i.collection}/${i.slug}`))
  const manifest = {}
  const orphans = []
  if (existsSync(outDir)) {
    for (const collection of readdirSync(outDir).sort()) {
      const dir = join(outDir, collection)
      for (const file of readdirSync(dir).sort()) {
        const m = file.match(/^(.+)-dark\.webp$/)
        if (!m) continue
        const key = `${collection}/${m[1]}`
        const light = join(dir, `${m[1]}-light.webp`)
        if (!existsSync(light)) continue
        if (!known.has(key)) orphans.push(key)
        // A short content hash, so a re-captured image is not served from a stale cache
        const hash = createHash('sha1').update(readFileSync(join(dir, file))).update(readFileSync(light)).digest('hex').slice(0, 8)
        manifest[key] = hash
      }
    }
  }
  mkdirSync(dirname(manifestFile), { recursive: true })
  writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
  return { count: Object.keys(manifest).length, orphans }
}

function timeout(promise, ms) {
  let timer
  const fail = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`timed out after ${ms / 1000} s`)), ms)))
  return Promise.race([promise, fail]).finally(() => clearTimeout(timer))
}

async function main() {
  const items = listItems()
  const todo = items.filter(matches).filter(i => force || !existsSync(fileOf(i, 'dark')) || !existsSync(fileOf(i, 'light')))
  console.log(`${todo.length} of ${items.length} items to capture from ${base}`)

  if (todo.length) {
    const res = await fetch(base).catch(() => null)
    if (!res?.ok) throw new Error(`No site at ${base}; start it with pnpm dev, or pass --base`)

    const browser = await openBrowser()
    const failed = []
    try {
      const dark = await themedPage(browser, 'dark')
      const light = await themedPage(browser, 'light')
      const encoder = await browser.newPage()
      for (const [n, item] of todo.entries()) {
        const label = `${item.collection}/${item.slug}`
        try {
          const [d, l] = await timeout(Promise.all([capture(dark, item), capture(light, item)]), 120_000)
          mkdirSync(join(outDir, item.collection), { recursive: true })
          const sizes = []
          for (const [theme, png] of [['dark', d], ['light', l]]) {
            const webp = await encode(encoder, png)
            writeFileSync(fileOf(item, theme), webp)
            sizes.push(`${(webp.length / 1024).toFixed(1)} KB`)
          }
          console.log(`[${n + 1}/${todo.length}] ${label}  ${sizes.join(' / ')}`)
        }
        catch (error) {
          if (!browser.isConnected()) throw error
          failed.push(label)
          console.error(`[${n + 1}/${todo.length}] ${label}  FAILED: ${error.message.split('\n')[0]}`)
        }
      }
    }
    finally {
      await browser.close()
    }
    if (failed.length) {
      console.error(`\nFailed (${failed.length}): ${failed.join(', ')}`)
      process.exitCode = 1
    }
  }

  const { count, orphans } = writeManifest(items)
  console.log(`Manifest: ${count} previews in ${manifestFile.slice(root.length + 1)}`)
  if (orphans.length) console.warn(`No item for: ${orphans.join(', ')}`)
}

await main()
