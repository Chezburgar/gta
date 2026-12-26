// On-screen controls: a stick that appears under the left thumb, dragging
// anywhere else to look, and buttons that suit what you are doing.
import { el, $ } from './hud.js';
import { svg } from './icons.js';
import { SEATGUNS } from '../game/player.js';
import { armsOf } from '../combat/vehguns.js';
import { clamp } from '../core/util.js';

/** id: [action, face, right, bottom, size, when it shows]. Distances in em. A '+' before the action marks a pedal. */
const B = {
  fire: ['fire', 'Fire', 1.1, 4.6, 5.2, (s) => s.foot && !s.swim && !s.chute], aim: ['aim', 'target', 6.9, 6.6, 3.7, (s) => s.foot && s.gun && !s.swim && !s.chute, 1], jump: ['jump', 'Jump', 1.9, 0.5, 3.7, (s) => s.foot && !s.chute], roll: ['roll', 'Roll', 6.3, 1.5, 3.7, (s) => s.foot && s.ground], crouch: ['crouch', 'Duck', 10.6, 0.7, 3.7, (s) => s.foot && !s.chute && (s.ground || s.swim)], reload: ['reload', 'Load', 11, 5.2, 3.4, (s) => s.foot && s.clip], guns: ['wheel', 'guns', 1.4, 10.4, 3.7, (s) => s.foot && !s.swim && !s.chute], use: ['use', 'Use', 6.2, 11, 4.2, (s) => s.prompt], enter: ['enter', 'cars', 10.9, 9.2, 4, (s) => s.foot && (s.near || s.chute)],
  gas: ['+gas', 'Go', 1.1, 2.4, 5.4, (s) => s.drive && !s.heli], brk: ['+brk', 'Stop', 7.2, 1.1, 4.4, (s) => s.drive && !s.heli], up: ['jump', 'Up', 1.1, 4.6, 5.2, (s) => s.heli], down: ['crouch', 'Down', 2, 0.5, 3.7, (s) => s.heli], hand: ['jump', 'Slide', 12.4, 0.8, 3.7, (s) => s.drive && s.wheels], nitro: ['sprint', 'flame', 7.6, 6.2, 3.7, (s) => s.nitro], vfire: ['fire', 'Fire', 11.9, 5.4, 4.2, (s) => s.shoot], vaim: ['aim', 'target', 11.9, 10.2, 3.5, (s) => s.shoot && !s.arms, 1], swap: ['swap', 'Next', 7.4, 10.4, 3.5, (s) => s.multi], exit: ['enter', 'Exit', 1.7, 8.4, 3.6, (s) => s.veh],
};
/** Narrow, upright screens stack the same buttons higher: [right, bottom]. */
const TALL = { crouch: [6.9, 11.1], reload: [11.3, 8.4], enter: [1.3, 14.8], use: [6.4, 15.6], hand: [7.6, 6.4], nitro: [1.9, 8.4], exit: [1.7, 12.7], vfire: [6.9, 10.9], vaim: [7.2, 15.8], swap: [1.8, 17.2] };
/** The small row above the stick. */
const ROW = { menu: ['menu', 'gear'], phone: ['phone', 'phone'], cam: ['cam', 'arrow'], chat: ['chat', 'mic', (s) => s.net], radio: ['radio', 'music', (s) => s.veh], horn: ['horn', 'Honk', (s) => s.drive && s.wheels] };
const face = (f) => (/^[a-z]+$/.test(f) ? svg(f) : `<span>${f}</span>`);

export class Touch {
  constructor(g) {
    this.g = g; g.touch = this; this.on = false; this.key = ''; this.ptr = new Map(); const btn = (id, a, f) => `<button data-b="${id}" data-a="${a}" tabindex="-1" aria-label="${id}" hidden>${face(f)}</button>`;
    this.root = el(`<div class="tch" hidden><div class="look"></div><div class="stick"><i></i></div><div class="maphit"></div>${Object.entries(B).map(([k, b]) => btn(k, b[0], b[1])).join('')}<div class="trow">${Object.entries(ROW).map(([k, b]) => btn(k, b[0], b[1])).join('')}</div></div>`); document.body.append(this.root); this.stick = $('.stick', this.root); this.knob = $('i', this.stick); this.map = $('.maphit', this.root); this.btn = Object.fromEntries([...this.root.querySelectorAll('button')].map((b) => [b.dataset.b, b]));
    this.place(); addEventListener('resize', () => this.place());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.wake(); }, true); const R = this.root, o = { passive: false }; R.addEventListener('pointerdown', (e) => this.down(e), o); for (const n of ['pointermove', 'pointerup', 'pointercancel']) R.addEventListener(n, (e) => this[n === 'pointermove' ? 'move' : 'up'](e), o); R.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('touchmove', (e) => { if (e.cancelable && R.contains(e.target)) e.preventDefault(); }, o); g.on('ui', () => this.update());
  }
  place() { const tall = innerWidth < 560 && innerHeight > innerWidth; this.root.classList.toggle('tall', tall); this.mr = 0; for (const [k, b] of Object.entries(B)) { const s = this.btn[k].style, [x, y] = (tall && TALL[k]) || [b[2], b[3]]; s.right = `calc(max(12px, env(safe-area-inset-right)) + ${x}em)`; s.bottom = `calc(max(12px, env(safe-area-inset-bottom)) + ${y}em)`; s.width = s.height = b[4] + 'em'; } }
  /** Called on the first touch. A key press or mouse click switches back. */
  wake() { const i = this.g.input; i.mode = 'touch'; i.lastTouch = performance.now(); if (document.pointerLockElement) { i.want = false; document.exitPointerLock(); setTimeout(() => { if (!i.blocked) i.want = true; }, 300); } if (this.on) return; this.on = true; document.body.classList.add('touch'); this.size(); this.key = ''; }
  sleep() { this.on = false; this.drop(); this.root.hidden = true; document.body.classList.remove('touch'); }
  size() { this.root.style.setProperty('--t', this.g.prof.set.touch || 1); }
  buzz() { try { navigator.vibrate?.(7); } catch { /* not allowed */ } }
  press(b, on) { const a = b.dataset.a, i = this.g.input; b.classList.toggle('dn', on); if (a[0] === '+') { on ? i.touch.b.add(a.slice(1)) : i.touch.b.delete(a.slice(1)); i.mode = 'touch'; } else i.tap(a, on); }
  down(e) {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); const i = this.g.input, t = e.target.closest('button'), q = { x: e.clientX, y: e.clientY, k: 'look' }; this.wake(); try { this.root.setPointerCapture(e.pointerId); } catch { /* already gone */ } if (t) { q.k = 'btn'; q.b = t; const hold = B[t.dataset.b]?.[6]; if (hold) { q.tog = true; this.press(t, !t.classList.contains('dn')); } else this.press(t, true); q.look = ['fire', 'vfire', 'aim', 'vaim'].includes(t.dataset.b); this.buzz(); }
    else if (e.target === this.map) { q.k = 'map'; i.tap('map', true); setTimeout(() => i.tap('map', false), 60); } else if (e.clientX < innerWidth * 0.44 && e.clientY > innerHeight * 0.36 && ![...this.ptr.values()].some((p) => p.k === 'stick')) { q.k = 'stick'; const r = this.stick.offsetWidth / 2, x = clamp(e.clientX, r, innerWidth * 0.44), y = clamp(e.clientY, r, innerHeight - r); q.x = x; q.y = y; this.stick.style.cssText = `left:${x - r}px;top:${y - r}px;bottom:auto`; this.lean(q, e.clientX, e.clientY); } this.ptr.set(e.pointerId, q);
  }
  lean(q, x, y) { const i = this.g.input, r = this.stick.offsetWidth / 2, dx = (x - q.x) / r, dy = (y - q.y) / r, l = Math.hypot(dx, dy), k = l > 1 ? 1 / l : 1, z = l < 0.14 ? 0 : 1; i.touch.on = true; i.touch.x = dx * k * z; i.touch.y = dy * k * z; i.mode = 'touch'; this.knob.style.transform = `translate(${dx * k * r * 0.72}px,${dy * k * r * 0.72}px)`; const run = !this.g.player?.veh && l > (this.run ? 0.95 : 1.12) && dy < 0.35; if (run !== !!this.run) { this.run = run; i.tap('sprint', run); this.stick.classList.toggle('run', run); } }
  move(e) { const q = this.ptr.get(e.pointerId); if (!q) return; e.preventDefault(); if (q.k === 'stick') return this.lean(q, e.clientX, e.clientY); if (q.k === 'look' || q.look) { const i = this.g.input, s = 2.6 / Math.min(innerWidth, innerHeight); i.lx += (e.clientX - q.x) * s; i.ly += (e.clientY - q.y) * s * 0.8; q.x = e.clientX; q.y = e.clientY; } }
  up(e) { const q = this.ptr.get(e.pointerId); if (!q) return; this.ptr.delete(e.pointerId); if (q.k === 'stick') this.level(); else if (q.k === 'btn' && !q.tog) this.press(q.b, false); }
  level() { const i = this.g.input; i.touch.on = false; i.touch.x = i.touch.y = 0; this.stick.style.cssText = ''; this.knob.style.transform = ''; if (this.run) { this.run = false; i.tap('sprint', false); this.stick.classList.remove('run'); } }
  /** Lets go of everything. */
  drop() { this.ptr.clear(); this.level(); this.g.input.touch.b.clear(); for (const b of Object.values(this.btn)) if (b.classList.contains('dn')) { b.classList.remove('dn'); if (b.dataset.a[0] !== '+') this.g.input.down.delete(b.dataset.a); } }
  update() {
    const g = this.g, i = g.input, p = g.player; if (this.on && i.mode === 'mouse') return this.sleep(); if (!this.on) return; const show = !!p && !i.blocked && !g.ui.cur && !p.dead; if (this.root.hidden === show) { this.root.hidden = !show; if (!show) this.drop(); } if (!show) return; const v = p.veh, D = p.D, seat0 = v && p.seat === 0, arms = seat0 ? armsOf(v).length : 0;
    const s = { foot: !v && !p.human.rag, veh: !!v, drive: seat0, heli: seat0 && v.type === 'heli', wheels: seat0 && (v.type === 'car' || v.type === 'bike'), gun: D && D.cls !== 'melee' && D.cls !== 'thrown', clip: D && D.ammo && !v && (p.mags[p.gun] ?? D.mag) < D.mag, swim: p.swim, chute: p.chute > 0, ground: p.ground, prompt: !!g.prompt && /\[use\]/.test(g.prompt.text || ''), near: !v && (this.nt = (this.nt || 0) - 1) < 0 ? ((this.nt = 8), (this.nv = !!p.nearest())) : this.nv, nitro: seat0 && !!v.tune?.nitro, arms, shoot: v && (arms > 0 || (D && SEATGUNS.has(D.cls) && !v.M.closed)), multi: arms > 1 || g.shots.some((q) => q.type === 'stick' && q.by === p && q.stuck), net: !!g.net?.on };
    const fall = s.foot && !p.ground && !p.swim && !p.chute && p.alt > 7, key = JSON.stringify(s) + fall; if (key !== this.key) { this.key = key; for (const [k, b] of Object.entries(B)) { const on = !!b[5](s), n = this.btn[k]; if (n.hidden === on) { n.hidden = !on; if (!on && n.classList.contains('dn')) this.press(n, false); } } for (const [k, b] of Object.entries(ROW)) this.btn[k].hidden = b[2] ? !b[2](s) : false; const J = this.btn.jump; J.classList.toggle('hot', fall); J.firstChild.textContent = s.swim ? 'Up' : fall ? 'Open' : 'Jump'; this.btn.crouch.firstChild.textContent = s.swim ? 'Dive' : 'Duck'; this.btn.gas.firstChild.textContent = v?.type === 'plane' ? 'Power' : 'Go'; }
    if (!this.mr || (this.mr = this.mr - 1) <= 0) { this.mr = 60; const r = g.hud.mini.getBoundingClientRect(); this.map.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; }
  }
}
/** Phones: use the whole screen and turn it sideways where the browser allows it. */
export const goFull = () => { try { const d = document.documentElement, f = d.requestFullscreen?.({ navigationUI: 'hide' }); f?.then?.(() => screen.orientation?.lock?.('landscape')?.catch?.(() => {}))?.catch?.(() => {}); } catch { /* not here */ } };
