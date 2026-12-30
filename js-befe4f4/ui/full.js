// The whole screen for the game, where the browser offers it.
import { svg } from './icons.js';

const D = document, E = D.documentElement;
/** iPhones only do this for pages opened from the Home Screen. */
export const PHONE = /iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone;
export const canFull = () => !!(D.fullscreenEnabled || D.webkitFullscreenEnabled);
export const isFull = () => !!(D.fullscreenElement || D.webkitFullscreenElement);
/** Must be called from a click, a tap or a key press. */
export async function goFull() {
  if (isFull()) return true; if (!canFull()) return false;
  try { await (E.requestFullscreen ? E.requestFullscreen({ navigationUI: 'hide' }) : E.webkitRequestFullscreen()); } catch { return false; }
  // Esc then opens the menu instead of leaving, and phones turn sideways, both only where the browser can
  try { navigator.keyboard?.lock?.(['Escape'])?.catch?.(() => {}); } catch { /* not here */ } if (matchMedia('(pointer: coarse)').matches) try { await screen.orientation?.lock?.('landscape'); } catch { /* not here */ }
  return true;
}
export async function endFull() { try { navigator.keyboard?.unlock?.(); await (D.exitFullscreen ? D.exitFullscreen() : D.webkitExitFullscreen?.()); } catch { /* already left */ } }
/** Switches, and remembers what they chose for the next start. */
export async function flipFull(g) {
  if (!canFull()) { g.ui?.toast(PHONE ? 'On an iPhone: Share, then Add to Home Screen. Opened from there, the game fills the screen.' : 'This browser keeps the page in its window. Try F11.', 5200); return; }
  const on = !isFull(); g.prof.set.full = on; g.prof.save(); if (on) { if (!(await goFull())) g.ui?.toast('The browser said no. F11 does the same.'); } else await endFull();
}
/** They like it full: go back there when play starts or goes on. */
export const refill = (g) => { if (g.prof.set.full && !isFull()) goFull(); };
export const fullFace = (long) => `${svg(isFull() ? 'small' : 'full')}${long ? ` <span>${isFull() ? 'Leave full screen' : 'Full screen'}</span>` : ''}`;
/** A button that always shows what it would do next. */
export const fullBtn = (cls, long) => (canFull() || PHONE ? `<button class="${cls}" data-a="full" data-full="${long ? 1 : 0}" title="Full screen" aria-label="Full screen">${fullFace(long)}</button>` : '');
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) D.addEventListener(n, () => { for (const b of D.querySelectorAll('[data-full]')) b.innerHTML = fullFace(b.dataset.full === '1'); });
