import { readFileSync, utimesSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Plugin } from 'vite'

// Serves a file's text for the docs' Code tab. The server build rewrites `typeof window` and
// `import.meta.*` even inside string literals, so the text is shipped base64-encoded.
function uiSource(): Plugin {
  const prefix = '\0ui-source:'
  return {
    name: 'ui-source',
    enforce: 'pre',
    resolveId(id, importer) {
      if (!id.endsWith('?ui-source') || !importer) return
      return prefix + resolve(dirname(importer.replace(/\?.*$/, '')), id.slice(0, -'?ui-source'.length))
    },
    load(id) {
      if (!id.startsWith(prefix)) return
      const file = id.slice(prefix.length)
      this.addWatchFile(file)
      const b64 = readFileSync(file).toString('base64')
      return `export default new TextDecoder().decode(Uint8Array.from(atob(${JSON.stringify(b64)}), c => c.charCodeAt(0)))`
    },
  }
}

// ui/ is outside srcDir, so Vite doesn't rerun the catalog's import.meta.glob when a file is added
// or removed there; touching the catalog makes it rescan
function uiCatalogWatch(): Plugin {
  const ui = resolve(import.meta.dirname, 'ui')
  const catalog = resolve(import.meta.dirname, 'app/utils/catalog.ts')
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    name: 'ui-catalog-watch',
    apply: 'serve',
    configureServer(server) {
      server.watcher.add(ui)
      const onChange = (file: string) => {
        if (!file.startsWith(ui) || !/\.(vue|ts)$/.test(file)) return
        clearTimeout(timer)
        timer = setTimeout(() => {
          const now = new Date()
          utimesSync(catalog, now, now)
        }, 150)
      }
      server.watcher.on('add', onChange)
      server.watcher.on('unlink', onChange)
    },
  }
}

// Below iOS 16.4 and Chrome 111 the page's modules or colours fail, so this is plain old JavaScript
const TOO_OLD = `(function () {
  var S = window.HTMLScriptElement
  if (S && S.supports && S.supports('importmap') && window.CSS && CSS.supports('color', 'oklch(0.5 0.1 20)')) return
  var note = document.createElement('p')
  note.setAttribute('role', 'status')
  note.style.cssText = 'margin:0;padding:12px 16px;background:#fef3c7;color:#451a03;font:14px/20px sans-serif'
  note.textContent = 'This browser is too old for the live previews. They need iOS 16.4, Chrome 111 or Firefox 128, or newer.'
  document.body.insertBefore(note, document.body.firstChild)
})()`

export default defineNuxtConfig({
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  app: { head: { script: [{ innerHTML: TOO_OLD, tagPosition: 'bodyClose' }] } },
  // The original serves Inter as a variable font; static weights render text slightly differently
  fonts: { families: [{ name: 'Inter', provider: 'google', weights: ['100 900'], styles: ['normal', 'italic'] }] },
  devtools: { enabled: true },
  compatibilityDate: '2026-12-01',
  vite: { plugins: [uiSource(), uiCatalogWatch()] },
  hooks: {
    // Every page would otherwise list all 2,300 demo and source chunks as prefetch links
    'build:manifest'(manifest) {
      for (const chunk of Object.values(manifest)) chunk.prefetch = false
    },
  },
  icon: {
    // Inline SVG, as UIcon renders in plain Vue, so ui/icons.css can set stroke widths
    mode: 'svg',
    // selfhst isn't in Nuxt Icon's list of known collections, so bundle it explicitly
    serverBundle: { collections: ['lucide', 'logos', 'simple-icons', 'selfhst', 'hugeicons'] },
    // A static build (GitHub Pages) has no icon endpoint, so ship every icon the source names
    // The scan skips selfhst icons, so those are listed by hand
    clientBundle: {
      scan: { globInclude: ['app/**/*.{vue,ts}', 'ui/**/*.{vue,ts}'] },
      icons: ['selfhst:adobe-acrobat', 'selfhst:google-gemini', 'selfhst:grok', 'selfhst:microsoft-excel', 'selfhst:microsoft-excel-2018', 'selfhst:microsoft-powerpoint', 'selfhst:microsoft-word', 'selfhst:microsoft-word-2018', 'selfhst:stripe'],
      sizeLimitKb: 2048,
    },
  },
  typescript: {
    // The collection is only loaded through import.meta.glob, so typecheck it explicitly
    tsConfig: { include: ['../ui/**/*'] },
  },
})
