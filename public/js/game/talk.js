// What people say to each other, into their phones and about you: they notice the gun in
// your hand, the rain, the car you came in and how long you have been standing there.
import { districtAt } from '../world/terrain.js';
import { SAY, TALKS, rough } from '../data/lines.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)], PLACE = { beach: 'sand', pine: 'cold', cane: 'farm', mirage: 'strip' }, CHATS = Object.keys(SAY).filter((k) => k.startsWith('chat '));
/** How long before anybody says something of this kind again. */
const PAUSE = { armed: 14, wanted: 25, dance: 20, bleeding: 40, rush: 25, stare: 12, wheels: 30, wreck: 40, honk: 5, 'cop idle': 20, gang: 18 };

export class Talk {
  constructor(g) {
    this.g = g; g.talk = this; this.t = 0; this.next = 0; this.quiet = new Map(); this.runs = new Set(); this.soon = []; this.used = []; this.still = 0; this.copT = 0; this.horn = 0; this.drawn = -99;
    g.on('shot', (a) => { if (a?.isMe) this.drawn = g.time; });
    g.on('mug', (a) => this.later(0.35, () => { a.sayT = 0; g.peds.say(a, 'mugged'); }));
    g.on('blast', (x, y, z) => { const a = this.near(x, z, 55, (q) => q.ai.mode !== 'fight'); if (a && R() < 0.8) this.later(rr(0.5, 1.1), () => { a.sayT = 0; g.peds.say(a, 'boom'); }); });
    g.on('death', (a) => { if (a.kind === 'player' && !a.isMe) return; if (a.sort === 'police' || a.sort === 'swat') { const o = this.cops(a.p, 35, a); if (o) this.later(rr(0.5, 1), () => { o.sayT = 0; g.peds.say(o, 'cop down'); }); return; } const o = this.near(a.p.x, a.p.z, 22, (q) => q !== a && q.ai.mode !== 'fight'); if (o && R() < 0.6) this.later(rr(2, 4.5), () => g.peds.say(o, 'body')); });
    g.on('busted', () => { const p = g.player, a = p && this.cops(p.p, 9); if (a) { a.sayT = 0; g.peds.say(a, 'cop bust'); } });
  }
  later(s, f) { this.soon.push({ at: this.g.time + s, f }); }
  near(x, z, r, ok) { let b = null, bd = r; for (const a of this.g.peds?.list || []) { if (a.dead || a.gone || a.veh || !a.ai || a.human.rag || a.dist > 40 || a.sort === 'police' || !ok(a)) continue; const d = Math.hypot(a.p.x - x, a.p.z - z); if (d < bd) { bd = d; b = a; } } return b; }
  cops(at, r, not) { let b = null, bd = r; for (const a of this.g.heat?.cops || []) { if (a === not || a.dead || a.gone || a.human.rag) continue; const d = Math.hypot(a.p.x - at.x, a.p.z - at.z); if (d < bd) { bd = d; b = a; } } return b; }
  ready(k, now) { if ((this.quiet.get(k) || 0) > now) return false; this.quiet.set(k, now + (PAUSE[k] || 8) * rr(0.8, 1.3)); return true; }

  update(dt) {
    const g = this.g, p = g.player, now = g.time; for (let i = this.soon.length - 1; i >= 0; i--) if (this.soon[i].at < now) { const [q] = this.soon.splice(i, 1); if (q.at > now - 3) q.f(); } if (!p || !g.peds || g.cine) return;
    if (p.aim) this.drawn = now; this.still = Math.hypot(p.v.x, p.v.z) < 0.4 && !p.veh ? this.still + dt : 0; this.t -= dt; if (this.t > 0) return; this.t = 0.2; for (const c of this.runs) this.step(c, now); if (p.dead) return; this.open(now); this.chase(p, now); if (now > this.next && !(g.heat?.level > 1)) this.remark(p, now);
  }

  // ---------------------------------------------------------------- about you
  remark(p, now) {
    const g = this.g, v = p.veh, sp = v ? v.speed : Math.hypot(p.v.x, p.v.z); let a = null, bd = v ? 9 : 7; for (const q of g.peds.list) { if (q.dead || q.gone || q.veh || q.human.rag || !q.ai || (q.sayT || 0) > now || !['walk', 'idle', 'cross', 'wait'].includes(q.ai.mode) || q.run || q.sort === 'army') continue; const d = Math.hypot(q.p.x - p.p.x, q.p.z - p.p.z); if (d < bd) { bd = d; a = q; } } if (!a) return;
    const honk = v && v.horn && now > this.horn, calm = a.sort === 'police' ? 'cop idle' : a.sort === 'gang' ? 'gang' : null, say = (k, look = true) => { if (!this.ready(k, now)) return false; if (look && a.ai.mode === 'idle' && a.emote !== 'sit') a.face?.(Math.atan2(p.p.x - a.p.x, p.p.z - a.p.z), 12, 0.2); g.peds.say(a, k); this.next = now + rr(6, 11); return true; };
    if (calm) { if (R() < 0.12) say(calm); return; } if (honk) { this.horn = now + 4; if (R() < 0.6 && say('honk')) return; }
    if (v) { if (sp > 7 || bd > 8) return; if (v.type === 'car' || v.type === 'bike') { if (v.hp < v.maxHp * 0.4) { if (R() < 0.3) say('wreck'); } else if ((v.D.price || 0) > 180000 && R() < 0.25) say('wheels'); } return; }
    if (p.gun && !p.seatAt && this.gunny(p) && R() < 0.35) { if (say('armed')) return; } if (g.heat?.level === 1 && R() < 0.3 && say('wanted')) return; if (['dance', 'hula', 'robot'].includes(p.emote) && R() < 0.4 && say('dance')) return; if (p.hp < p.maxHp * 0.4 && bd < 5 && R() < 0.3 && say('bleeding')) return; if (sp > 6 && bd < 4 && R() < 0.3 && say('rush')) return; if (this.still > 2.5 && bd < 1.9 && a.ai.mode === 'idle' && say('stare')) return;
    if (R() < 0.12) { const d = districtAt(p.p.x, p.p.z, 40)?.id, L = []; if (g.sky.rain > 0.3) L.push('rain', 'rain'); if (a.ai.beach) L.push('sand', 'sand'); else if (g.ski?.near) L.push('snow', 'snow', 'snow'); else if (PLACE[d] && PLACE[d] !== 'sand') L.push(PLACE[d]); if (g.night > 0.6) L.push('night'); L.push('idle'); say(pick(L), false); }
  }
  /** A gun people notice: anything bigger than a pistol, or a pistol that was up a moment ago. One held low at the hip gets by. */
  gunny(p) { const c = p.D?.cls; return !!c && c !== 'melee' && c !== 'thrown' && (p.aim || this.g.time - this.drawn < 7 || p.human.gun?.info?.two !== 'pistol'); }

  // ---------------------------------------------------------------- the police
  /** The right words for an officer who has you in sight. */
  cop(a) { const g = this.g, p = g.player, now = g.time, H = g.heat; if (now < this.copT || !p || g.words?.shield || g.words?.gave) return; const sp = Math.hypot(p.v.x, p.v.z), k = p.veh ? 'cop car' : now - (H.fired || -99) < 12 || (p.aim && this.gunny(p)) ? 'cop gun' : sp > 4.5 ? 'cop run' : 'cop'; this.copT = now + rr(1.8, 3.4); a.sayT = Math.min(a.sayT || 0, now + 1); g.peds.say(a, k); }
  /** From the car behind you, over the loudspeaker. */
  chase(p, now) { const g = this.g; if (!p.veh || !g.heat?.level || now < (this.carT || 0)) return; this.carT = now + 1; for (const v of g.vehNear(p.p.x, p.p.z, 45)) { const d = v.driver; if (!v.siren || !d || d === p || d.dead || d.sort !== 'police') continue; this.carT = now + rr(9, 16); d.sayT = 0; g.peds.say(d, 'cop car', { horn: true }); return; } }

  // ---------------------------------------------------------------- with each other
  /** Two people standing together, or one with a phone, close enough to be heard. */
  open(now) {
    const g = this.g, adult = g.prof.set.adult; if (this.runs.size > 1 || (this.openT || 0) > now) return; for (const a of g.peds.list) {
      if (a.ai?.mode !== 'idle' || a.dead || a.dist > 17 || (a.chatT || 0) > now || a.run || (a.sayT || 0) > now) continue; const o = a.mate, V = g.audio?.voices; if (o && !o.dead && !o.gone && o.ai?.mode === 'idle' && !o.run) { const f = (q) => (g.audio?.fem(q) ? 'f' : 'm'), k = f(a) + f(o), who = k === 'fm' ? 'mf' : k, P = k === 'fm' ? [o, a] : [a, o], L = TALKS.map((t, i) => [t, i]).filter(([t, i]) => t.who === who && (adult || !t.say.some((l) => rough(l[1]))) && !this.used.includes(i)); if (!L.length) { this.used.length = 0; continue; } const [t, i] = pick(L); this.used.push(i); const c = V?.talks?.[i]; if (c) P.forEach((q, n) => { q.vc = c[n]; }); this.run({ P, L: t.say, gap: [0.15, 0.5] }, now); return; }
      if (a.emote === 'phone' && a.sort !== 'police') { const v = V?.of(a), L = CHATS.filter((k) => !this.used.includes(k) && (adult || !SAY[k].some(rough)) && (!v || V.has(v, SAY[k][0]))); if (!L.length) { if (R() < 0.2) this.used = this.used.filter((u) => typeof u === 'number'); continue; } const k = pick(L); this.used.push(k); this.run({ P: [a], L: SAY[k].map((t) => [0, t]), gap: [1.3, 2.8] }, now); return; }
    }
  }
  run(c, now) { c.i = 0; c.at = now + 0.3; for (const a of c.P) { a.run = c; a.ai.t = Math.max(a.ai.t || 0, 25); } this.runs.add(c); this.openT = now + 6; }
  step(c, now) {
    // nobody keeps chatting next to somebody with a gun out
    const g = this.g, p = g.player, near = p?.gun && !p.seatAt && this.gunny(p) && c.i < c.L.length && c.P.find((a) => a.dist < 9 && a.sort !== 'gang' && !a.dead); if (near) { c.i = c.L.length; c.at = 0; near.sayT = 0; g.peds.say(near, 'armed'); for (const a of c.P) if (a.ai?.mode === 'idle') a.ai.t = rr(0.8, 1.8); this.next = now + 5; }
    const off = c.P.some((a) => a.dead || a.gone || a.human.rag || a.ai?.mode !== 'idle') || c.i >= c.L.length || c.P[0].dist > 34; if (off) { if (now < c.at && c.i >= c.L.length) return; for (const a of c.P) { a.run = null; a.chatT = now + rr(25, 60); } this.runs.delete(c); return; } if (now < c.at) return;
    const [n, t] = c.L[c.i++], a = c.P[n]; a.sayT = now + 1; if (c.P[1]) { const o = c.P[1 - n]; for (const [q, z] of [[a, o], [o, a]]) q.face?.(Math.atan2(z.p.x - q.p.x, z.p.z - q.p.z), 30, 0.2); a.emote = c.i % 2 ? 'shrug' : null; o.emote = null; } const V = g.audio?.voices, q = V?.ix ? V.line(V.of(a), t) : { t, sec: 0 }; g.emit('say', a, t, q); c.at = now + (q.sec || 0.8 + t.length * 0.055) + rr(...c.gap);
  }
}
