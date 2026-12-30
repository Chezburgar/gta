// What your own character says: a word when something happens to them, and whatever fits
// the moment when you press the button. Everybody close by hears it, in the voice picked
// in the character screen. The lines are the rows starting with "me" in data/lines.js.
import { SAY, heard } from '../data/lines.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)];
/** How often they say something about it, and how long before they do again. */
const RULE = {
  'me stickup': [1, 5], 'me hands': [0.8, 7], 'me loot': [0.4, 11], 'me full': [0.9, 25], 'me out': [0.85, 40], 'me trunk': [0.7, 25], 'me sold': [0.9, 20],
  'me jack': [0.9, 5], 'me ride': [0.6, 60], 'me wreck': [0.6, 60], 'me crash': [0.55, 14], 'me honk': [0.35, 14], 'me jump': [0.75, 20], 'me fast': [0.6, 90],
  'me heat': [0.85, 40], 'me hot': [0.9, 80], 'me chase': [0.7, 28], 'me clear': [0.9, 20], 'me busted': [1, 5], 'me back': [0.9, 5],
  'me fight': [0.2, 24], 'me kill': [0.4, 14], 'me load': [0.3, 22], 'me dry': [0.9, 14], 'me hurt': [0.35, 9], 'me low': [0.9, 40], 'me heal': [0.7, 15], 'me rush': [0.9, 10],
  'me boom': [0.6, 14], 'me bump': [0.5, 14], 'me oops': [0.7, 14], 'me buy': [0.4, 50], 'me wear': [0.7, 25], 'me home': [0.8, 240],
  'me ski': [0.8, 45], 'me trick': [0.6, 18], 'me tumble': [0.85, 12], 'me won': [1, 5], 'me lost': [0.9, 5], 'me fly': [0.8, 120], 'me fall': [0.9, 25], 'me swim': [0.8, 90], 'me sneak': [0.9, 400], 'me dance': [0.7, 45],
};
/** These don't wait for a pause: they cut off what was being said. */
const NOW = new Set(['me stickup', 'me jack', 'me busted', 'me hurt', 'me crash', 'me jump', 'me fall', 'me tumble', 'me oops', 'me won', 'me rush']);
const DANCE = ['dance', 'hula', 'robot'];

export class Mouth {
  constructor(g) {
    this.g = g; g.mouth = this; this.busy = 0; this.last = 0; this.quiet = new Map(); this.soon = []; this.was = {}; this.next = rr(40, 80); this.fast = 0; 
    const me = (a) => a && a === g.player, on = (n, f) => g.on(n, f);
    on('holdup', () => this.say('me stickup')); on('threat', () => this.say('me hands', 0.3)); on('full', () => this.say('me full', 0.4)); on('stowed', () => this.say('me trunk', 0.9)); on('sold', () => this.say('me sold', 3.4));
    on('jacked', (v, o, by) => { if (me(by)) { this.jackT = g.time; this.say('me jack'); } });
    on('enter', (v, seat) => { if (seat || g.time - (this.jackT || -99) < 4) return; const air = v.type === 'plane' || v.type === 'heli'; if (air) this.say('me fly', 1.5); else if (v.hp < v.maxHp * 0.5) this.say('me wreck', 1); else if ((v.D.price || 0) > 120000) this.say('me ride', 1); });
    on('crash', (dv) => { if (dv > 7) this.say('me crash', 0.25); });
    on('heat', (l, up) => { if (up && l) this.say(l > 3 ? 'me hot' : 'me heat', 0.8); }); on('cooled', () => this.say('me clear', 1)); on('busted', () => this.say('me busted', 0.5));
    on('death', (a, by, kind) => { if (me(a)) { this.died = true; this.soon.length = 0; return; } if (!me(by)) return; if (by.veh && /car|crash|veh/.test(kind || '') && !a.hostile) this.say('me oops', 0.3); else if (a.hostile || a.kind === 'player') this.say('me kill', 0.5); });
    on('spawned', () => { this.soon.length = 0; this.busy = 0; }); on('shot', (a) => { if (me(a) && (g.heat?.level || g.time - (this.hitT || -99) < 8)) this.say('me fight', 0.2); });
    on('hurtBy', (a, by, n) => { if (!me(a) || a.dead || n < 2) return; this.hitT = g.time; if (a.hp < a.maxHp * 0.28 && this.say('me low', 0.4)) return; this.say('me hurt'); });
    on('reload', () => this.say('me load', 0.1)); on('noammo', () => this.say('me dry', 0.2)); on('med', (k) => this.say(k === 'fix' ? 'me heal' : 'me rush', 0.7));
    on('blast', (x, y, z) => { const p = g.player; if (p && Math.hypot(p.p.x - x, p.p.z - z) < 38) this.say('me boom', 0.7); });
    on('brush', () => this.say('me bump', 1.3)); on('paid', () => { if (g.ui?.cur && !['look', 'phone', 'title'].includes(g.ui.cur.name)) this.say('me buy', 0.4); }); on('wear', () => this.say('me wear', 0.5));
    on('trick', () => this.say('me trick', 0.3)); on('tumble', () => this.say('me tumble', 1.4)); on('raced', (won) => this.say(won ? 'me won' : 'me lost', 0.6));
  }
  /** By themselves: does it come out this time? */
  say(k, wait = 0) {
    const g = this.g, now = g.time, [p, gap] = RULE[k] || [1, 5]; if (g.prof.set.talk === false || (this.quiet.get(k) || 0) > now) return false; this.quiet.set(k, now + 1); if (R() > p) return false;
    this.quiet.set(k, now + gap * rr(0.8, 1.3) + wait); if (wait) { this.soon.push({ k, at: now + wait }); return true; } return this.out(k);
  }
  /** Out loud. */
  out(k, own, cut) {
    const g = this.g, p = g.player, now = g.time; if (!p || p.dead || (g.cine && !own) || !SAY[k]) return false; if (now < this.busy && !cut && !(NOW.has(k) && !this.now)) return false; if (!own && !NOW.has(k) && now < this.last + 2.5) return false;
    const q = g.audio?.voices?.pick(p, k) || { t: pick(heard(SAY[k], g.prof.set.adult)), sec: 0 }; if (!q.t) return false; const L = q.sec || 1 + q.t.length * 0.05; this.now = NOW.has(k); this.busy = now + L + 0.2; this.last = now + L; this.next = now + rr(60, 130); p.sayT = now + L; g.emit('say', p, q.t, q); return true;
  }
  /** Whoever is spoken to turns round and stays that way for s seconds. */
  face(a, s) { if (['idle', 'walk', 'wait'].includes(a.ai?.mode) && a.emote !== 'sit') { if (a.ai.mode === 'idle') a.ai.t = Math.max(a.ai.t || 0, s + 1); this.turn = { a, till: this.g.time + s }; } }
  /** Nobody to talk to: whatever fits the moment. */
  small() {
    const g = this.g, p = g.player, k = p.sk && !p.sk.lift ? 'me ski' : p.swim ? 'me swim' : p.chute > 0 ? 'me fall' : DANCE.includes(p.emote) ? 'me dance' : (g.heat?.level || 0) > 0 ? (R() < 0.5 ? 'me fight' : 'me chase') : this.mood(); return this.out(k, true, true);
  }
  mood() { const g = this.g, L = ['me idle', 'me idle']; if (g.sky.rain > 0.3) L.push('me rain', 'me rain', 'me rain'); else if (g.night > 0.6) L.push('me night', 'me night'); return pick(L); }

  update(dt) {
    const g = this.g, p = g.player, now = g.time, W = this.was; if (!p) return; for (let i = this.soon.length - 1; i >= 0; i--) if (this.soon[i].at < now) { const [q] = this.soon.splice(i, 1); if (q.at > now - 1.5 && !this.out(q.k) && now < this.busy && !q.again) this.soon.push({ k: q.k, at: this.busy + 0.3, again: true }); }
    const T = this.turn; if (T) { if (now > T.till || T.a.dead || T.a.gone || T.a.ai?.mode === 'flee') this.turn = null; else { T.a.wx = T.a.wz = 0; T.a.face(Math.atan2(p.p.x - T.a.p.x, p.p.z - T.a.p.z), 7, dt); } }
    if (p.dead) { W.dead = true; return; } if (W.dead) { W.dead = false; if (this.died) { this.died = false; this.say('me back', 1.6); } } const v = p.veh, V = g.venues, r = V?.here;
    if (!v && !p.busted && !g.ui?.cur && g.input.hit('horn')) { const W = g.words, T = W.who(), L = W.options(T); if (L.length > 1) g.ui.open('talk'); else W.say(T, L[0]); } if (!v && !g.ui?.cur && (this.near = (this.near || 0) + dt) > 45 ) g.hud?.tip('talk', g.input.mode === 'touch' ? 'Tap Say to talk: be kind, be rude or give orders. It matters.' : '[horn] lets you talk: be kind, be rude or give orders. It matters.');
    // the bag, the shop you robbed and your own front door
    const bag = V?.bag || 0; if (bag > (W.bag || 0) + 1 && p.sayT !== now) this.say('me loot', 0.2); W.bag = bag; if (r !== W.room) { if (!r && W.rob && bag > 0) this.say('me out', 1); if (r?.home && g.living?.own(r.id)) this.say('me home', 1.2); W.room = r; W.rob = false; } if (r?.rob?.mine) W.rob = true;
    // at the wheel, in the air, in the water, on skis
    if (v && p.seat === 0) { if (v.horn && !W.horn) this.say('me honk', 0.5); W.horn = !!v.horn; const air = v.type === 'plane' || v.type === 'heli' || v.type === 'boat'; if (!air && g.life.airT > 0.7) this.say('me jump'); this.fast = !air && v.speed > 52 ? this.fast + dt : 0; if (this.fast > 2.5) this.say('me fast'); if (g.heat?.level > 1 && v.speed > 14) this.say('me chase'); } else { W.horn = false; this.fast = 0; }
    const k = p.sk && !p.sk.lift ? p.sk : null, sp = Math.hypot(p.v.x, p.v.z); if (k && sp > 7 && !W.ski) { W.ski = true; this.say('me ski'); } if (!k) W.ski = false; if (k && k.air > 0.9) this.say('me jump'); if (!v && !k && ((p.chute > 0 && !W.chute) || (!p.ground && !p.swim && p.v.y < -13))) this.say('me fall'); W.chute = p.chute > 0; if (p.swim && !W.swim) this.say('me swim', 0.8); W.swim = !!p.swim; const d = DANCE.includes(p.emote); if (d && !W.dance) this.say('me dance', 1); W.dance = d;
    // nothing going on
    if (now > this.next) { this.next = now + rr(70, 150); if (g.prof.set.talk !== false && !(g.heat?.level) && !k && !p.swim && !g.ui?.cur && !g.input.blocked && !r?.rob && R() < 0.8) this.out(this.mood()); }
  }
  /** Deep in a place full of guards. */
  sneak() { this.say('me sneak', 1); }
}
