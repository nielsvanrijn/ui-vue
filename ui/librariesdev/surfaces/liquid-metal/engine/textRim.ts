import { gaussBlur } from './glow/bake';
import { paintTextRun } from './textMask';

/**
 * Figma inner shadow on the text (1471:40930): white 90 %, offset 0/1,
 * blur 0.5 — a hairline of light along the top inside edge of every glyph.
 * CSS has no inner shadow for text, so it's computed: glyph alpha minus the
 * same alpha shifted down by the offset leaves exactly that top rim, which is
 * then blurred and drawn white on an overlay above the metal.
 */
export interface TextInnerShadow { offsetY: number; blur: number; alpha: number }
export const FIGMA_INNER_SHADOW: TextInnerShadow = { offsetY: 1, blur: 0.5, alpha: 0.9 };
/** Tuned on the demo's "Plan Pro" card. */
export const METAL_TEXT_DEFAULTS = Object.freeze({ metalOpacity: 0.62, shaderScale: 2.8, glowGain: 2.5, innerShadow: FIGMA_INNER_SHADOW });

export function drawInnerShadow(cv: HTMLCanvasElement, root: HTMLElement, textEl: HTMLElement, sh: TextInnerShadow): void {
  const dpr = window.devicePixelRatio || 1;
  const rr = root.getBoundingClientRect();
  const w = Math.max(1, Math.round(rr.width * dpr)), h = Math.max(1, Math.round(rr.height * dpr));
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  const og = off.getContext('2d', { willReadFrequently: true });
  const g = cv.getContext('2d');
  if (!og || !g) return;
  og.fillStyle = '#fff';
  paintTextRun(og, root, textEl, dpr);
  const d = og.getImageData(0, 0, w, h).data;
  const n = w * h;
  const a = new Float32Array(n);
  for (let i = 0, j = 3; i < n; i++, j += 4) a[i] = d[j]! / 255;
  const shift = Math.max(1, Math.round(sh.offsetY * dpr)) * w;
  const rim = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const above = i >= shift ? a[i - shift]! : 0;
    // Coverage the shifted glyph doesn't cover — the strip along the top
    // edge. A difference, not a product: on anti-aliased side edges both
    // values are partial and a product lit every edge of every glyph.
    rim[i] = Math.max(0, a[i]! - above);
  }
  const blurred = gaussBlur(rim, w, h, sh.blur * dpr);
  cv.width = w; cv.height = h;
  cv.style.width = `${rr.width}px`; cv.style.height = `${rr.height}px`;
  const img = g.createImageData(w, h);
  const o = img.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    o[j] = 255; o[j + 1] = 255; o[j + 2] = 255;
    // Inner shadow: clipped to the glyph, so the blur never leaks outside
    // the letterform (it read as a halo, worst when zoomed in).
    o[j + 3] = Math.round(Math.min(1, blurred[i]! * a[i]! * sh.alpha) * 255);
  }
  g.putImageData(img, 0, 0);
}
