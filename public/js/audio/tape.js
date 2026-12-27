// Plays the owner's songs. One audio element, whose place in the song follows the
// clock all players share, so everybody in a car hears the same bar.
import { RNG, hashStr } from '../core/util.js';
import { RADIO } from '../net/config.js';

const GAP = 1.4;
/** Where a song can be fetched from. */
export const fileOf = (path) => new URL('/storage/v1/object/public/heat-radio/' + path, RADIO).href;
const mixed = (s, n) => { const r = new RNG(hashStr(s.id + ':' + n)), A = [...s.tracks]; for (let i = A.length - 1; i > 0; i--) { const j = r.int(i + 1); [A[i], A[j]] = [A[j], A[i]]; } return A; };
/** Songs in the order of the nth time round, never the same one twice in a row. */
function order(s, n) { if (!s.mix || s.tracks.length < 3) return s.tracks; const A = mixed(s, n); if (A[0] === mixed(s, n - 1).pop()) [A[0], A[1]] = [A[1], A[0]]; return A; }
/** The song on a station at a moment of the shared clock, and how far into it. Below zero is the pause before it starts. */
export function playing(s, T) {
  s.len ??= s.tracks.reduce((n, t) => n + t.secs + GAP, 0); const n = Math.floor(T / s.len); if (s.n !== n) { s.n = n; s.order = order(s, n); } let u = T - n * s.len;
  for (const t of s.order) { if (u < t.secs + GAP) return { t, at: u - GAP }; u -= t.secs + GAP; } return { t: s.order[0], at: -GAP };
}

/** A tenth of a second of nothing. Phones let a page start sound later only if it did so once in a tap. */
export const quiet = () => { const n = 800, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => (b[o + i] = c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };

/** An audio element on its way to the loudspeakers: how loud the song is, a limiter, how loud it should be. */
export function deck(c, out) { const G = (v) => { const n = c.createGain(); n.gain.value = v; return n; }, el = new Audio(), lim = c.createDynamicsCompressor(), trim = G(1), vol = G(0); el.preload = 'auto'; lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 18; lim.attack.value = 0.002; lim.release.value = 0.12; c.createMediaElementSource(el).connect(trim); trim.connect(lim); lim.connect(vol); vol.connect(out); return { el, trim, vol }; }

export class Tape {
  constructor(A) { this.A = A; this.hush = null; this.s = null; this.t = null; this.bad = 0; this.again = 0; this.next = 0; this.woken = false; }
  open(ctx, out) {
    this.c = ctx; Object.assign(this, deck(ctx, out)); const el = this.el; el.crossOrigin = 'anonymous';
    el.addEventListener('error', () => { if (!this.s || !this.t) return; this.again = performance.now() + Math.min(40000, 2500 * 2 ** this.bad); if (++this.bad === 2) this.A.feed.look(20); }); el.addEventListener('playing', () => { if (this.t) this.bad = 0; });
  }
  /** Called for every early tap or key, until the browser has let us play something. */
  wake() { const el = this.el; if (this.woken || !el || this.t) return; el.src = this.hush ||= quiet(); el.play().then(() => { this.woken = true; if (!this.t) el.pause(); }, () => {}); }
  start(s) { if (this.s === s) return; this.s = s; clearTimeout(this.off); this.tick(); }
  stop(f = 0.25) { if (!this.s) return; this.s = null; this.level(0, f / 3); const el = this.el; clearTimeout(this.off); this.off = setTimeout(() => { el.pause(); this.off = setTimeout(() => { this.t = null; el.removeAttribute('src'); el.load(); }, 30000); }, f * 1000 + 150); }
  level(v, tc = 0.06) { const g = this.vol.gain, t = this.c.currentTime; if (this.v !== v) { this.v = v; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tc); } this.A.lp?.fm.set(this.s && !v ? 0.045 : 0, 1, 0, 0, 0.08); }
  load(q) { this.t = q.t; this.again = 0; this.trim.gain.value = q.t.gain; this.el.src = fileOf(q.t.path); }
  /** Several times a second: the right song, at the right place, or a little static until it arrives. */
  tick() {
    const el = this.el, s = this.s; if (!s || !el) return void this.A.lp?.fm.set(0); if (document.hidden || this.c.state !== 'running') { if (!el.paused) el.pause(); return; } const now = performance.now(), q = playing(s, this.A.g.now());
    if (q.t.path !== this.t?.path) { this.bad = 0; this.load(q); } else if (this.again) { if (now > this.again) this.load(q); } else if (q.at >= 0 && el.readyState >= 1) {
      const end = Number.isFinite(el.duration) ? el.duration - 0.2 : 1e9, off = Math.abs(el.currentTime - q.at); if (q.at < end && (el.paused || (off > 1.2 && now > this.next))) { if (off > 0.35) { el.currentTime = q.at; this.next = now + 9000; } if (el.paused) el.play().catch(() => {}); } }
    this.level(q.at < 0 || (!el.paused && el.readyState >= 3 && !el.seeking) || el.ended ? 1 : 0);
  }
}
