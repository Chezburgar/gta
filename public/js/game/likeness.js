// What the police know about you. They don't know you by magic: all they have is a
// description in three parts, the clothes, the face and the vehicle, and each part only
// if somebody saw it. They pick you out when what they see fits what they were told.
// Change enough of it out of their sight and they are looking for somebody else.
import { clamp } from '../core/util.js';

const R = Math.random, plain = (l) => { const c = l?.cols || {}; return { l: l || {}, c }; };
const NAMED = [['black', '#101114'], ['black', '#22262e'], ['grey', '#495057'], ['grey', '#8d99ae'], ['white', '#f1f1ee'], ['cream', '#ede0d4'], ['beige', '#c9b99a'], ['brown', '#7f5539'], ['brown', '#4a2f1c'], ['red', '#e03040'], ['dark red', '#7d1620'], ['pink', '#ff2e63'], ['pink', '#ff99c8'], ['orange', '#ff6b35'], ['orange', '#f4a261'], ['yellow', '#ffd23f'], ['lime', '#c5e03a'], ['green', '#6fb52a'], ['green', '#2f7d4f'], ['dark green', '#1d4030'], ['teal', '#0d8a93'], ['turquoise', '#5fd0c6'], ['light blue', '#5cc4ee'], ['blue', '#2b62c8'], ['navy', '#16305a'], ['purple', '#7030a0'], ['lilac', '#b79ae0']].map(([n, h]) => [n, parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
/** A colour the way a witness would say it. */
export function colour(h) { const m = /^#?([0-9a-f]{6})/i.exec(h || ''); if (!m) return 'dark'; const v = parseInt(m[1], 16), r = v >> 16, g = v >> 8 & 255, b = v & 255; let best = 'dark', bd = 1e9; for (const [n, x, y, z] of NAMED) { const q = (r + x) / 2, d = (2 + q / 256) * (r - x) ** 2 + 4 * (g - y) ** 2 + (3 - q / 256) * (b - z) ** 2; if (d < bd) { bd = d; best = n; } } return best; }
const TOPS = { shirt: 'shirt', tee: 'T-shirt', tank: 'tank top', polo: 'polo shirt', hoodie: 'hoodie', jacket: 'jacket', suit: 'suit', longsleeve: 'sweater', dress: 'dress', bikini: 'bikini', uniform: 'uniform' }, PATS = { 1: 'flowery ', 2: 'striped ', 3: 'checked ', 4: 'camouflage ', 10: 'spotted ' }, BOTS = { jeans: 'jeans', chinos: 'pants', shorts: 'shorts', cargo: 'cargo pants', joggers: 'joggers', leggings: 'leggings', swim: 'swimming trunks', skirt: 'skirt', uniform: 'pants' }, HATS = { cap: 'cap', capback: 'cap', beanie: 'beanie', straw: 'straw hat', boonie: 'bush hat', cowboy: 'cowboy hat', hard: 'hard hat', helmet: 'racing helmet', gas: 'gas mask', crown: 'crown' };
/** “red flowery shirt, black jeans, straw hat” */
export function clothes(look) { const { l, c } = plain(look), L = [l.top === 'bare' ? 'no shirt' : `${colour(c.top)} ${PATS[l.pat] || ''}${TOPS[l.top] || 'top'}`]; if (l.top !== 'dress') L.push(`${colour(c.bot)} ${BOTS[l.bot] || 'pants'}`); if (HATS[l.hat]) L.push(HATS[l.hat]); return L.join(', '); }
/** “short brown hair, beard” */
export function features(look) { const { l, c } = plain(look), n = colour(c.hair), hue = { yellow: 'blond', beige: 'blond', cream: 'blond', orange: 'ginger', 'dark red': 'red' }[n] || n, h = { short: 'short', side: 'short', buzz: 'cropped', quiff: 'short', long: 'long', bob: 'shoulder-length', curly: 'curly', pony: 'tied-back', highpony: 'tied-back', crew: 'cropped', undercut: 'cropped', wavy: 'long wavy', bangs: 'long', pixie: 'very short', slick: 'slicked-back', spikes: 'spiky' }[l.hair], T = { afro: 'afro', mohawk: 'mohawk', bun: 'hair in a bun', topknot: 'topknot', puffs: 'hair in two puffs', dreads: 'dreadlocks', cornrows: 'cornrows', braids: 'braids', mullet: 'mullet', thin: 'thinning hair', recede: 'hair, balding' }[l.hair], F = l.face || {}, B = { stubble: ', stubble', goatee: ', goatee', mustache: ', mustache', handlebar: ', handlebar mustache', long: ', long beard', full: ', full beard' }[l.beard] || (l.beard ? ', beard' : ''), M = F.m > 2 && F.m < 6 ? ', scar on the face' : F.m === 7 ? ', face tattoo' : F.m === 1 ? ', freckles' : ''; return (l.hair === 'bald' ? 'bald' : T ? `${hue} ${T}` : `${h || 'short'} ${hue} hair`) + B + M; }
export const ride = (v) => `${colour(v.paint?.[0] || v.D.colors?.[0])} ${v.D.name}`;
export const hidden = (l) => !!l?.mask || l?.hat === 'helmet' || l?.hat === 'gas';
const WEAR = ['top', 'bot', 'shoe', 'hat', 'glasses', 'vest', 'pack', 'pat', 'botPat'], TINT = ['top', 'bot', 'shoe', 'acc', 'inner'];
/** What somebody has on, without the person inside. */
export const outfit = (l) => ({ ...Object.fromEntries([...WEAR, 'gloves', 'belt', 'vneck', 'seed'].filter((k) => l[k] !== undefined && l[k] !== null && l[k] !== false).map((k) => [k, l[k]])), cols: Object.fromEntries(TINT.filter((k) => l.cols?.[k]).map((k) => [k, l.cols[k]])) });
/** The same person in other clothes. */
export function dressed(l, o) { const q = structuredClone(l); for (const k of [...WEAR, 'gloves', 'belt', 'vneck', 'seed']) delete q[k]; Object.assign(q, structuredClone({ ...o, cols: undefined })); q.hat ??= null; q.glasses ??= null; q.cols = { ...l.cols, ...o.cols }; return q; }
const clothKey = (l) => WEAR.map((k) => l[k] || 0).join() + ['top', 'bot'].map((k) => l.cols?.[k]).join(), faceKey = (l) => [l.body, l.hair, l.beard || 0, l.cols?.skin, l.cols?.hair, JSON.stringify(l.face || 0)].join();
const PARTS = ['cloth', 'face', 'car'];

export class Likeness {
  constructor(H) { this.H = H; this.g = H.g; this.wipe(); }
  wipe() { this.know = { cloth: null, face: null, car: null }; this.sus = 0; this.memo = null; this.faceT = 0; this.why = null; this.lost = false; this.hot = 0; }
  /** What there is to see of the player right now. */
  now(p) { const l = p.look, v = p.veh, k = l === this.lk && l.mask === this.lm ? this.keys : (this.keys = [clothKey(l), faceKey(l)]); this.lk = l; this.lm = l.mask; return { cloth: k[0], face: hidden(l) ? null : k[1], car: v ? v.uid + '|' + (v.paint?.[0] || '') : null, shut: !!v && !v.M.open && v.type !== 'bike' && v.type !== 'boat', v }; }
  words(p, k) { return k === 'car' ? (p.veh ? ride(p.veh) : '') : k === 'face' ? features(p.look) : clothes(p.look); }
  /** What a witness could tell about this moment. */
  snap(p) { const n = this.now(p); return { t: this.g.time, x: p.p.x, z: p.p.z, shut: n.shut, mask: hidden(p.look), cloth: [n.cloth, this.words(p, 'cloth')], face: n.face && [n.face, this.words(p, 'face')], car: n.car && [n.car, this.words(p, 'car')] }; }
  /** People also see what you drive off in. */
  follow(c, p) { const S = c.sn; if (S && !S.car && p.veh && this.g.time - S.t < 14 && Math.hypot(p.p.x - S.x, p.p.z - S.z) < 60) S.car = [this.now(p).car, this.words(p, 'car')]; }
  /** Somebody gives them a description. Returns the parts that were news, in words. */
  report(S, how) {
    if (!S || how === 'alarm' || how === 'silent' || !S.cloth) return []; const L = [], put = (k) => { const q = S[k]; if (!q || this.know[k]?.[0] === q[0]) return; this.know[k] = q; L.push(k); };
    if (S.car && how !== 'cctv') put('car'); if (!S.shut) put('cloth'); if (S.face && !S.shut && (how === 'cctv' || how === 'cop' || R() < 0.5)) put('face'); return L;
  }
  /** They are looking straight at you. */
  all(p) { const S = this.snap(p), was = this.know; this.know = { cloth: S.cloth, face: S.face || this.know.face, car: S.car || this.know.car }; this.sus = 1; return PARTS.filter((k) => this.know[k] && this.know[k][0] !== was[k]?.[0]); }
  /** Which parts of the description still fit? */
  fits(p) { const n = this.now(p), K = this.know, o = { cloth: !!K.cloth && K.cloth[0] === n.cloth, face: !!K.face && K.face[0] === n.face, car: !!K.car && K.car[0] === n.car }; o.known = !!(K.cloth || K.face || K.car); o.any = o.cloth || o.face || o.car; return o; }
  /** Seconds a pair of eyes at distance d needs to be sure, and what gives you away. */
  need(p, d) {
    const n = this.now(p), f = this.fits(p), g = this.g, H = this.H, L = [], close = !n.shut || d < 15; if (f.car && d < 95) L.push([0.35 + d / 75, 'car']); if (f.cloth && close && d < 75) L.push([(n.shut ? 1.8 : 0.45) + d / 45, 'cloth']); if (f.face && close && d < 34) L.push([(n.shut ? 2.2 : 0.8) + d / 14, 'face']);
    if (g.time - H.fired < 5 && d < 90) L.push([0.2 + d / 200, 'gun']); else if (!p.veh && p.gun && p.D?.cls !== 'melee' && d < 48) L.push([1.1 + d / 26, 'gun']); if (hidden(p.look) && p.look.mask && close && d < 42) L.push([2.1 + d / 18, 'mask']); if (p.veh?.cop && d < 60) L.push([0.8 + d / 60, 'car']);
    const at = Math.hypot(p.p.x - H.last.x, p.p.z - H.last.z); if (H.level && !f.known && at < 55 && d < 40) L.push([(p.running || (p.veh && p.veh.speed > 16) ? 1.6 : 3.4) + d / 16, 'near']); return L.length ? L.reduce((a, b) => (b[0] < a[0] ? b : a)) : null;
  }
  /** One step. eye: how far away the nearest officer is who has a clear view of you. Returns whether they know it is you. */
  look(p, eye, dt, was) {
    const H = this.H; if (eye === null) { this.sus = Math.max(0, this.sus - dt * (this.sus >= 1 ? 0.22 : 0.3)); if (this.sus < 1 && was) this.sus = Math.min(this.sus, 0.92); return false; } if (H.pin) { this.sus = 1; this.why = 'tv'; return true; }
    if (was) { this.sus = 1; this.track(p, eye, dt); return true; } const N = this.need(p, eye); if (!N) { this.sus = Math.max(0, this.sus - dt * 0.25); return false; } this.sus += dt / N[0]; if (this.sus < 1) return false; this.sus = 1; this.why = N[1]; this.track(p, eye, dt); return true;
  }
  /** While they see you, they see what you change into as well. */
  track(p, d, dt) { const n = this.now(p), K = this.know, near = !n.shut || d < 12; if (n.car && K.car?.[0] !== n.car) K.car = [n.car, this.words(p, 'car')]; if (near && d < 75 && K.cloth?.[0] !== n.cloth) K.cloth = [n.cloth, this.words(p, 'cloth')]; if (n.face && near && d < 30 && K.face?.[0] !== n.face) { this.faceT += dt; if (this.faceT > 1.2) { K.face = [n.face, this.words(p, 'face')]; this.faceT = 0; } } }
  /** How fast they lose interest: nothing fits any more, nothing was ever known, or they know exactly. */
  fade(p) { const f = this.fits(p); if (!f.known) return 1.35; if (!f.any) return 2.5; return !f.car && this.now(p).shut ? 1.6 : 1; }
  /** They give up the chase, but nobody forgets a face that quickly. */
  remember(l) { this.sus = 0; this.memo = l > 1 && this.fits(this.g.player).known ? { l, t: this.g.time + 70 + l * 15 } : null; if (!this.memo) this.wipe(); }
  update(p, dt) { const g = this.g; if (this.memo && (g.time > this.memo.t || !this.fits(p).any)) this.wipe(); const H = this.H, f = H.level ? this.fits(p) : null, lost = !!f && f.known && !f.any && !H.seen; if (lost !== this.lost) { this.lost = lost; if (lost) { this.sus = 0; g.hud?.note('<b>Nothing about you fits the description any more.</b> Stay calm and walk away.', 'mask'); } } }
  /** For the HUD: 0 unknown, 1 they know and it still fits, 2 they know, but you have changed it. */
  state(p) { if (!this.H.level && !this.memo) return ''; const f = this.fits(p); return PARTS.map((k) => (!this.know[k] ? 0 : f[k] ? 1 : 2)).join(''); }
  /** “red flowery shirt, black jeans; blue Vesper” */
  tell(L = PARTS) { return L.filter((k) => this.know[k]).map((k) => (k === 'car' ? 'a ' : '') + this.know[k][1]).join('; '); }
  meter() { return clamp(this.sus, 0, 1); }
}
