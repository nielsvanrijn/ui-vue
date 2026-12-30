/* One animation frame loop for every avatar on the page. Subscribers get
   the seconds since their last tick; the loop stops while the tab is
   hidden and while nobody is subscribed. */

import { addTicker } from '../../../motion';

type Tick = (dt: number) => void;

/** The last pointer position on the page, NaN while it is away. */
export const pointer = { x: NaN, y: NaN };

let wired = false;
function wire() {
  if (wired || typeof document === 'undefined') return;
  wired = true;
  document.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer.x = NaN; pointer.y = NaN; });
  window.addEventListener('blur', () => { pointer.x = NaN; pointer.y = NaN; });
}

/* port: on the page's shared loop, at 60 a second on a faster screen too */
export function subscribe(fn: Tick): () => void {
  wire();
  return addTicker((dt) => fn(Math.min(0.1, dt / 1000)), 60);
}
