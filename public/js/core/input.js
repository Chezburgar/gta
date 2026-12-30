// Keyboard, mouse, gamepad and touch, all turned into the same named actions.
import { clamp } from './util.js';

/** Action -> key codes. Digits pick weapon slots. */
export const BINDS = {
  fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], sprint: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], crouch: ['KeyC'], roll: ['KeyX'], fire: ['Mouse0'], aim: ['Mouse2'], reload: ['KeyR'], use: ['KeyE'], enter: ['KeyF'], ride: ['KeyG'], swap: ['KeyQ'], wheel: ['Tab'], cam: ['KeyV'], map: ['KeyM'], phone: ['KeyB', 'KeyP'], jobs: ['KeyJ'], chat: ['KeyT', 'Enter'], horn: ['KeyH'], lights: ['KeyL'], radio: ['KeyN'], voice: ['KeyY'], track: ['Period'], trackB: ['Comma'], emote: ['KeyZ'], menu: ['Escape'], god: ['KeyK'], heal: ['KeyU'], boost: ['KeyI'], mask: ['Semicolon'], scores: ['KeyO'], pitchU: ['ArrowUp'], pitchD: ['ArrowDown'], next: ['WheelDown'], prev: ['WheelUp'],
};
for (let i = 0; i < 10; i++) BINDS['slot' + i] = ['Digit' + i];
const PAD = { jump: 0, roll: 1, reload: 2, enter: 3, wheel: 4, ride: 5, aim: 6, fire: 7, map: 8, menu: 9, sprint: 10, crouch: 11, phone: 12, horn: 13, radio: 14, use: 15 }, WALK = new Set(['fwd', 'back', 'left', 'right', 'sprint', 'aim']);
const PAD_CAR = { jump: 5, aim: 4, fire: 1, enter: 3, horn: 10, roll: 11, sprint: 0, map: 8, menu: 9, phone: 12, lights: 13, radio: 14, use: 15, cam: 2 };
export const KEYNAME = (c) => ({ Space: 'Space', ShiftLeft: 'Shift', Tab: 'Tab', Escape: 'Esc', Enter: 'Enter', Mouse0: 'LMB', Mouse2: 'RMB', ArrowUp: '↑', ArrowDown: '↓', Period: '.', Comma: ',', Semicolon: ';' }[c] || c.replace(/^Key|^Digit/, ''));
const TOUCHNAME = { use: 'Use', enter: 'Car button', ride: 'Car button', jump: 'Jump', roll: 'Roll', crouch: 'Duck', fire: 'Fire', aim: 'Aim', reload: 'Load', wheel: 'Guns', swap: 'Next', phone: 'Phone', jobs: 'Phone', map: 'Minimap', sprint: 'Boost', horn: 'Honk', radio: 'Music button', voice: 'the microphone', track: 'Skip', menu: 'Menu', cam: 'Camera', chat: 'Chat', emote: 'Phone', fwd: 'Stick', back: 'Stick', left: 'Stick', right: 'Stick', lights: 'Lights', scores: 'Menu', heal: 'the tablet', boost: 'the pen', mask: 'the mask' };
const PADNAME = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'Back', 9: 'Start', 10: 'L3', 11: 'R3', 12: '↑', 13: '↓', 14: '←', 15: '→' };

export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.pressed = new Set(); this.freed = new Set(); this.lx = 0; this.ly = 0; this.sens = 1; this.invert = false; this.mode = 'mouse'; this.locked = false; this.noLock = false; this.blocked = true; this.driving = false; this.pad = { x: 0, y: 0, rx: 0, ry: 0, lt: 0, rt: 0, b: [] }; this.touch = { x: 0, y: 0, on: false, b: new Set() }; this.edge = 0; this.want = false; this.onLockLost = null; this.onKey = null; this.wheelAcc = 0; this.zoomed = 1; this.lastMove = 0; this.by = new Map();
    for (const [a, cs] of Object.entries(BINDS)) for (const c of cs) { if (!this.by.has(c)) this.by.set(c, []); this.by.get(c).push(a); }
    const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); };
    addEventListener('keydown', (e) => { if (typing(e)) return; if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey)) e.preventDefault(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (this.onKey && this.onKey(e) === true) { e.preventDefault(); return; } if (!e.repeat) this.press(e.code); this.mode = 'mouse'; });
    addEventListener('keyup', (e) => this.lift(e.code)); addEventListener('blur', () => this.clear()); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('mousedown', (e) => { if (performance.now() - (this.lastTouch ?? -1e9) < 900) return; this.mode = 'mouse'; if (this.want && !this.locked && !this.noLock) { this.lock(); return; } if (this.noLock) el.classList.add('hidecur'); this.press('Mouse' + e.button); }); addEventListener('mouseup', (e) => this.lift('Mouse' + e.button));
    addEventListener('mousemove', (e) => { if (!this.want || this.blocked) return; if (!this.locked && !this.noLock) return; const mx = clamp(e.movementX || 0, -260, 260), my = clamp(e.movementY || 0, -260, 260); this.lx += mx * 0.0021; this.ly += my * 0.0021; if (mx || my) this.lastMove = performance.now(); if (this.noLock) this.edge = e.clientX < 6 ? -1 : e.clientX > innerWidth - 7 ? 1 : 0; });
    el.addEventListener('wheel', (e) => { if (this.blocked) return; e.preventDefault(); this.wheelAcc += e.deltaY; if (Math.abs(this.wheelAcc) > 40) { this.press(this.wheelAcc > 0 ? 'WheelDown' : 'WheelUp'); this.wheelAcc = 0; } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (this.locked) this.ever = true; if (this.locked && !this.want) { document.exitPointerLock(); return; } if (was && !this.locked) { this.clear(); if (this.want) this.onLockLost?.(); } }); document.addEventListener('pointerlockerror', () => this.refuse());
  }
  refuse() { if (this.locked || this.ever) return; if (this.fails === undefined) this.fails = 0; if (++this.fails > 1) this.noLock = true; }
  /** Captures the mouse. Must be called from a click or key press. */
  lock() { this.want = true; if (this.mode === 'touch' || this.noLock || this.locked) return; try { const p = this.el.requestPointerLock?.({ unadjustedMovement: true }); if (p?.catch) p.catch((e) => { if (e?.name === 'NotSupportedError') { try { const q = this.el.requestPointerLock(); q?.catch?.(() => this.refuse()); } catch { this.refuse(); } } else { this.refuse(); } }); else if (!this.el.requestPointerLock) this.noLock = true; } catch { this.refuse(); } }
  unlock() { this.want = false; this.el.classList.remove('hidecur'); if (document.pointerLockElement) document.exitPointerLock(); this.clear(); }
  press(c) { const as = this.by.get(c); if (!as) return; for (const a of as) { if (!this.down.has(a)) this.pressed.add(a); if (!c.startsWith('Wheel')) this.down.add(a); } }
  lift(c) { const as = this.by.get(c); if (as) for (const a of as) { if (this.down.delete(a)) this.freed.add(a); } }
  clear() { for (const a of this.down) this.freed.add(a); this.down.clear(); }
  /** Virtual button used by the touch layer. */
  tap(a, on) { this.mode = 'touch'; if (on) { if (!this.down.has(a)) this.pressed.add(a); this.down.add(a); } else if (this.down.delete(a)) this.freed.add(a); }
  /** While the talk wheel is open you can still walk and keep your aim. */
  free(a) { return !this.blocked || (this.walk && WALK.has(a)); }
  held(a) { return this.free(a) && this.down.has(a); }
  hit(a) { return !this.blocked && this.pressed.has(a); }
  /** Pressed even while a menu is open. */
  raw(a) { return this.pressed.has(a); }
  gone(a) { return this.freed.has(a); }
  /** Movement stick, x right and y forward, length at most 1. */
  move() { if (this.blocked && !this.walk) return [0, 0]; let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0), y = (this.held('fwd') ? 1 : 0) - (this.held('back') ? 1 : 0); if (this.pad.x || this.pad.y) { x += this.pad.x; y -= this.pad.y; } if (this.touch.on) { x += this.touch.x; y -= this.touch.y; } const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; }
  /** Pedal position from -1 to 1. */
  pedal() { if (this.blocked) return 0; const k = (this.held('fwd') ? 1 : 0) - (this.held('back') ? 1 : 0); return clamp(k + this.pad.rt - this.pad.lt + (this.touch.on || this.touch.b.size ? (this.touch.b.has('gas') ? 1 : 0) - (this.touch.b.has('brk') ? 1 : 0) : 0), -1, 1); }
  frame(dt) {
    const list = navigator.getGamepads?.() || []; let p = null; for (const q of list) if (q && q.connected && q.mapping === 'standard') { p = q; break; } const P = this.pad; if (p) { const dz = (v) => { const a = Math.abs(v); return a < 0.16 ? 0 : Math.sign(v) * (a - 0.16) / 0.84; }; P.x = dz(p.axes[0]); P.y = dz(p.axes[1]); P.rx = dz(p.axes[2]); P.ry = dz(p.axes[3]); P.lt = p.buttons[6]?.value || 0; P.rt = p.buttons[7]?.value || 0; if (P.x || P.y || P.rx || P.ry || p.buttons.some((b) => b.pressed)) { this.mode = 'pad'; } const map = this.driving ? PAD_CAR : PAD; for (const a in map) { const b = p.buttons[map[a]], on = b && (b.pressed || b.value > 0.4), was = P.b[a]; if (on && !was) { this.pressed.add(a); this.down.add(a); } else if (!on && was) { this.down.delete(a); this.freed.add(a); } P.b[a] = on; } if (!this.driving) { P.lt = P.rt = 0; } if (P.rx || P.ry) { this.lx += P.rx * Math.abs(P.rx) * 3.4 * dt; this.ly += P.ry * Math.abs(P.ry) * 2.4 * dt; this.lastMove = performance.now(); } } else P.x = P.y = P.rx = P.ry = P.lt = P.rt = 0;
    if (this.noLock && this.edge && this.want && !this.blocked) this.lx += this.edge * dt * 1.9;
  }
  /** Look movement since the last call, in radians. */
  look() { const k = this.sens / this.zoomed, r = [this.lx * k, this.ly * k * (this.invert ? -1 : 1)]; this.lx = this.ly = 0; return this.blocked ? [0, 0] : r; }
  end() { this.pressed.clear(); this.freed.clear(); }
  /** What to print for an action on the device in use. */
  name(a) { if (this.mode === 'touch') return TOUCHNAME[a] || a; if (this.mode === 'pad') { const m = this.driving ? PAD_CAR : PAD; return PADNAME[m[a]] || '?'; } return KEYNAME(BINDS[a]?.[0] || '?'); }
}
