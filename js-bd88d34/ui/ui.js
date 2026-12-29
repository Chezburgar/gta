// Menu manager: one screen at a time over the game, with mouse, keyboard,
// gamepad and touch navigation.
import { esc, clamp } from '../core/util.js';
import { el, $ } from './hud.js';
import { svg } from './icons.js';
import { BINDS } from '../core/input.js';

export const SCREENS = {};
export const act = (n, f) => { n.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled || !n.contains(b)) return; f(b.dataset.a, b.dataset.v, b, e); }); return n; };
export const xb = `<button class="xbtn" data-a="x" aria-label="Close">${svg('x')}</button>`;
export class UI {
  constructor(g, maps, thumbs, studio) {
    this.g = g; g.ui = this; this.maps = maps; this.thumbs = thumbs; this.studio = studio; this.cur = null; this.hist = []; const R = (this.root = el('<div id="ui"><div class="fade"></div></div>')); document.body.append(R); this.fader = $('.fade', R); this.padWas = []; const inp = g.input; inp.onKey = (e) => this.key(e); inp.onLockLost = () => { if (!this.cur && g.player && !this.quiet) this.open('pause'); }; g.on('fade', (b) => this.fader.classList.toggle('on', !!b)); g.on('ui', (dt) => this.update(dt));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.cur && e.target?.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); if (this.cur.name !== 'title') this.back(); } }); addEventListener('keydown', () => document.body.classList.add('kbd')); addEventListener('pointerdown', () => document.body.classList.remove('kbd')); R.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && e.target.closest('button') !== this.ov) { this.ov = e.target.closest('button'); if (this.ov) g.sfx?.('hover'); } }); R.addEventListener('click', (e) => { if (e.target.closest('button')) g.sfx?.('click'); });
  }
  get busy() { return !!this.cur; }
  /** Opens a screen; the current one is remembered so Back returns to it. */
  open(name, arg = {}, o = {}) { const S = SCREENS[name]; if (!S) return null; if (this.cur) { if (!o.swap && !this.cur.light) this.hist.push([this.cur.name, this.cur.arg]); this.drop(); } else this.hist = []; const c = S(this, arg); if (!c) { this.release(); return null; } this.cur = c; c.name = name; c.arg = arg; this.root.append(c.el); if (!c.keepInput) { this.g.input.blocked = true; this.g.input.unlock(); } this.g.hud?.show(!c.hide && !!this.g.player); c.ready?.(); return c; }
  drop() { const c = this.cur; if (!c) return; this.cur = null; c.close?.(); c.el.remove(); }
  /** Closes everything and hands control back to the game. */
  close() { this.drop(); this.hist = []; this.release(); }
  release() { const g = this.g; if (!g.player) return; g.hud?.show(true); g.input.blocked = false; g.input.end(); g.input.lock(); }
  back() { const h = this.hist.pop(); if (h) { const keep = this.hist; this.drop(); this.open(h[0], h[1], { swap: true }); this.hist = keep; } else if (this.cur?.name !== 'title') this.close(); }
  toast(t, ms = 2600) { this.tt?.remove(); const n = (this.tt = el(`<div class="toast" role="status">${esc(t)}</div>`)); this.root.append(n); clearTimeout(this.tT); this.tT = setTimeout(() => n.remove(), ms); }
  /** A yes or no question. */
  ask(title, text, yes, no = 'Cancel', danger) { return new Promise((f) => { const n = el(`<div class="shade" role="dialog" aria-modal="true"><div class="panel center" style="width:min(27em,calc(100vw - 24px))"><div class="head"><h2>${title}</h2></div><div class="form"><p>${text}</p><div style="display:flex;gap:.6em;justify-content:flex-end"><button class="btn" data-a="n">${no}</button><button class="btn ${danger ? 'pink' : 'go'}" data-a="y">${yes}</button></div></div></div></div>`); act(n, (a) => { n.remove(); this.modal = null; f(a === 'y'); }); this.root.append(n); this.modal = { n, no: () => { n.remove(); this.modal = null; f(false); } }; $('[data-a=y]', n).focus({ preventScroll: true }); }); }

  // ------------------------------------------------------------ navigation
  key(e) {
    const c = this.cur; if (this.modal) { if (e.code === 'Escape') { this.modal.no(); return true; } return this.arrows(e, this.modal.n); } if (!c) return false; if (e.type === 'keydown' && c.key?.(e)) return true; if (c.keepInput) return false; if (e.code === 'Escape' || e.code === 'Backspace') { if (c.name === 'title') return true; this.back(); return true; } if (c.toggle && BINDS[c.toggle].includes(e.code)) { this.close(); return true; } return this.arrows(e, c.el);
  }
  arrows(e, root) { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (d) { if (document.activeElement?.type === 'range' && d[0]) return false; this.move(d[0], d[1], root); return true; } if (e.code === 'Enter' || e.code === 'Space') { const a = document.activeElement; if (a && root.contains(a) && (a.tagName === 'BUTTON' || a.tagName === 'A')) { if (!e.repeat) a.click(); return true; } return e.code === 'Space'; } if (e.code === 'Tab') return false; return true; }
  /** Moves focus to the closest control in a direction. */
  move(dx, dy, root = this.modal?.n || this.cur?.el) { if (!root) return; const L = [...root.querySelectorAll('button:not([disabled]),input,a[href]')].filter((n) => n.offsetParent && n.tabIndex >= 0); if (!L.length) return; const a = document.activeElement; if (!root.contains(a)) { (root.querySelector('.go,.item.on,.on') || L[0]).focus(); return; } const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e9; for (const n of L) { if (n === a) continue; const q = n.getBoundingClientRect(), x = clamp(cx, q.left, q.right), y = clamp(cy, q.top, q.bottom), X = dx ? (dx > 0 ? q.left - r.right : r.left - q.right) : Math.abs(x - cx), Y = dy ? (dy > 0 ? q.top - r.bottom : r.top - q.bottom) : Math.abs(y - cy); if ((dx && X < -4) || (dy && Y < -4)) continue; const s = dx ? X + Y * 3 : Y + X * 3; if (s < bs) { bs = s; best = n; } } if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }
  pads() { const p = [...(navigator.getGamepads?.() || [])].find((q) => q && q.connected && q.mapping === 'standard'); if (!p) return; const W = this.padWas, ax = p.axes, B = p.buttons.map((b) => b.pressed); B[20] = ax[1] < -0.6; B[21] = ax[1] > 0.6; B[22] = ax[0] < -0.6; B[23] = ax[0] > 0.6; const hit = (i) => B[i] && !W[i]; const c = this.cur; if (c?.raw && !this.modal) { if (hit(1)) this.back(); else c.pad?.(hit, p); } else if (this.modal || (c && !c.keepInput)) { if (hit(12) || hit(20)) this.move(0, -1); if (hit(13) || hit(21)) this.move(0, 1); if (hit(14) || hit(22)) this.move(-1, 0); if (hit(15) || hit(23)) this.move(1, 0); if (hit(0)) { const a = document.activeElement; if (a && a !== document.body) a.click(); else this.move(0, 1); } if (hit(1)) this.modal ? this.modal.no() : this.back(); if (hit(9) && c?.name === 'pause') this.close(); c?.pad?.(hit, p); } this.padWas = B; }

  // ------------------------------------------------------------ every frame
  update(dt) {
    const g = this.g, i = g.input; this.pads(); const c = this.cur; if (g.studio?.on || c) this.thumbs.work(7); if (c) { c.tick?.(dt); return; } if (!g.player || i.blocked) return; if (i.hit('map')) this.open('map'); else if (i.hit('phone')) this.open('phone'); else if (i.hit('jobs')) this.open('phone', { app: 'jobs' }); else if (i.hit('menu')) this.open('pause'); else if (i.hit('god') && g.godly) this.open('god'); else if (i.hit('wheel')) this.open('wheel'); else if (i.hit('emote') && !g.player.veh) this.open('emotes'); else if (i.hit('chat') && g.net?.on) this.open('chat'); this.tunes(i, dt); this.scores(i.held('scores'));
  }
  /** A tap on the radio button is the next station, or puts the earbuds in. Held, it opens everything there is to hear. */
  tunes(i, dt) { const A = this.g.audio; if (i.hit('radio')) this.rT = 0; else if (this.rT == null) { if (i.hit('track')) A?.skip(1); else if (i.hit('trackB')) A?.skip(-1); return; } if (!i.held('radio')) { this.rT = null; A?.nextStation(1); } else if ((this.rT += dt) > 0.42) { this.rT = null; this.open('music'); } }
  scores(on) { if (!on) { this.sc?.remove(); this.sc = null; return; } if (this.sc) return; const L = this.g.net?.roster?.() || []; this.sc = el(`<div class="scores"><h3>${this.g.net?.on ? esc(this.g.net.title()) : 'Playing solo'}</h3><table><tr><th>Player</th><th>Rank</th><th>Kills</th><th>Deaths</th><th>Ping</th></tr>${L.map((p) => `<tr><td style="color:${p.col}">${esc(p.name)}</td><td>${p.rank}</td><td>${p.kills}</td><td>${p.deaths}</td><td>${p.ping == null ? '–' : p.ping + ' ms'}</td></tr>`).join('')}</table></div>`); this.root.append(this.sc); }
}
export { el, $, svg, esc };
