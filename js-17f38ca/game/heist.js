// What all the big robberies share. There is one and the same place for everybody on the island, and one go at a
// time: it begins when somebody gets in or sets it off. Whoever is there then is in it, nobody else gets in, and
// whoever dies or is driven off by a cab is out until everybody has left. No job, no rank, nothing to sign up for.
// What there is to break into, and how, is up to each place (caldera.js, platform.js, jackpot.js, bullion.js).
// Who guards it is in guards.js.
import { clamp, esc } from '../core/util.js';

/** Is anybody still after what is in the player's bag? */
export const pursued = (g) => (g.big || []).some((q) => q.hot());
/** Is the player busy with one of them? 1 at the front door, 2 right in it. Then the police keep out of it: whoever is being robbed looks after that themselves. */
export const busy = (g) => { let k = 0; for (const q of g.big || []) k = Math.max(k, q.busy?.() || 0); return k; };
/** What there is to do for the player's hands in any of them. */
export function offered(g, p) { for (const q of g.big || []) { const o = q.on && q.offer(p); if (o) return o; } return null; }
/** Where a cab to this point gives up instead, and why: [[x, z, yaw], text], or null when it can go there. */
export function bend(g, x, z) { for (const q of g.big || []) { const b = q.bend(x, z); if (b) return [b, q.D.say.cab]; } return null; }

export class Heist {
  /**
   * D: { id, name, x, z, pin: [x, z] for the map, icon, col, secret: not on the map until found, near, far: metres at which
   * its moving parts are put up and taken down, order: what is shared about it, once, mask, count, part: how that is merged,
   * ahead: which times may lie in the future, stir: what counts as something having happened, hold: seconds until an empty
   * place is manned again, blow: until it is all over after the big moment, reopen: until it can be robbed again, there:
   * how close is close enough to be in it, nocab: metres, bend: where cabs stop, hunt: cars that follow [with, without the loot],
   * pay, about, rumour: what the phone says about it, the last one as long as nobody has found it, say }
   * Shared about all of them: al alarm since, vd the big moment, lt what is taken, gn guards gone, wv waves so far, wt the
   * last one, go begun at; c is who takes part: 1 in it, 2 out of it.
   */
  constructor(g, D) {
    this.g = g; this.D = D; for (const k of ['once', 'mask', 'count', 'part']) D[k] = new Set(D[k] || []); this.S = this.fresh(0); this.on = this.host = false; this.in = null; this.inT = this.leftT = -99; this.crowd = []; /* those who count */ this.mob = []; /* and everybody else the guards can see */ this.parts = []; this.prog = {}; this.heard = 0; this.newT = -99; this.last = null; this.ran = -1; (g.big ||= []).push(this);
    const vd = +(g.prof.big?.[D.id]) || 0, t = g.now(); if (vd && t - vd < D.reopen && t > vd) this.S.vd = vd;
    g.on('blips', (L) => { if (!this.known) return; const w = this.wait(), [x, z] = this.D.pin || this.mid(); L.push({ x, z, icon: D.icon || 'bank', col: D.col, label: w ? `${D.name}: ${D.say.wait} for another ${Math.ceil(w / 60)} min` : this.shutOut ? `${D.name}: ${D.say.busy}` : D.name, edge: false }); });
    g.on('death', (a) => { if (!a.isMe || this.role(a) === 2 || !(this.role(a) === 1 || (this.trouble() && this.spot(a.p, 60)))) return; this.mark(2); this.fell = this.S.vd && g.time > this.S.vd + D.blow ? 0 : this.spot(a.p, 60) ? this.S.n + 1 : 0; });
    g.on('revive', () => this.wake()); g.on('dropActor', (a) => this.guards?.men.delete(a.uid));
  }
  fresh(n) { const S = { n, hb: 0, c: {} }; for (const k of this.D.order) S[k] = 0; return S; }
  /** The middle of it. The one that moves about has its own idea of that. */
  mid() { return [this.D.x, this.D.z]; }

  // ---------------------------------------------------------------- what everybody knows
  /** Seconds until it can be robbed again; 0 when it can. */
  wait() { const S = this.S, D = this.D; return S.vd && this.g.time > S.vd + D.blow ? Math.max(0, S.vd + D.reopen - this.g.time) : 0; }
  list() { const S = this.S; return { n: S.n, l: this.D.order.map((k) => Math.round(S[k] * 100) / 100), c: Object.entries(S.c) }; }
  tell(o) { this.g.net?.tell({ t: 'hs', h: this.D.id, n: this.S.n, ...o }); }
  set(k, v) { const S = this.S, old = S[k], n = this.D.mask.has(k) ? old | v : v; if (n === old) return false; S[k] = n; this.tell({ k, v: n }); this.changed(k, old); return true; }
  clean(k, v, t) { const D = this.D; v = +v; if (!Number.isFinite(v) || v < 0) return 0; if (D.mask.has(k)) return v & 0x3fffffff; if (D.count.has(k)) return Math.min(60, v | 0); if (D.part.has(k)) return Math.min(1, v); return Math.min(v, t + (D.ahead?.[k] || 0) + 5); }
  /** Two views of the same thing. What happens only once keeps the earlier of two nearly equal times. */
  merge(k, o, v) { const D = this.D; return D.mask.has(k) ? o | v : D.once.has(k) && o && v ? (Math.abs(o - v) < 6 ? Math.min(o, v) : o) : Math.max(o, v); }
  /** One change from another player, or their whole view of it. Whoever is inside knows best. */
  net(m) {
    const S = this.S, D = this.D, t = this.g.now(), n = clamp(m.n | 0, 0, 1e6); if (Array.isArray(m.l)) { if (n !== S.n) { if ((n < S.n && !m.in) || (this.in && n < S.n)) return; this.renew(n); } const Q = this.S; D.order.forEach((k, i) => { const v = this.clean(k, m.l[i], t), old = Q[k]; Q[k] = this.merge(k, old, v); if (k === 'go' ? v && !old : k === 'vd' && v && !old && this.in) this.changed(k, old); }); if (m.in) { Q.hb = t; this.heard = clamp(m.in | 0, 1, 40); } if (Array.isArray(m.c)) this.crew(m.c); return; }
    if (Array.isArray(m.c)) { if (n === S.n) this.crew(m.c); return; }
    const k = String(m.k); if (n !== S.n || !D.order.includes(k)) return; const v = this.clean(k, m.v, t), old = S[k]; S[k] = this.merge(k, old, v); if (S[k] !== old && !(old && D.once.has(k))) this.changed(k, old);
  }

  // ---------------------------------------------------------------- who takes part
  /** 1 is in it, 2 is out of it until the next go, 0 has nothing to do with it. */
  role(a) { return this.S.c[a.isMe ? this.g.myId : a.uid] || 0; }
  /** Has anything happened yet that a new crew should not find done for them? */
  trouble() { const S = this.S; return this.D.stir.some((k) => S[k]); }
  /** Does it stay shut for this player? */
  get shutOut() { const p = this.g.player, r = p ? this.role(p) : 0; return r === 2 || (!!this.S.go && r !== 1); }
  /** Close enough to count as being there when it begins. */
  there(p) { return Math.hypot(p.x - this.D.x, p.z - this.D.z) < this.D.there || this.spot(p); }
  /** Everybody who would be in it if it began now. */
  ready() { const g = this.g, p = g.player; let n = +(!p.dead && this.role(p) !== 2 && this.there(p.p)); if (g.net?.on) for (const P of g.net.peers.values()) if (P.a && !P.a.dead && !P.away && this.role(P.a) !== 2 && this.there(P.a.p)) n++; return n; }
  /** For the phone: can one go there now? */
  get state() { const w = this.wait(), n = this.still(); return w ? `${this.D.say.wait[0].toUpperCase()}${this.D.say.wait.slice(1)} for another ${Math.ceil(w / 60)} min` : this.shutOut ? 'Closed for you until this one is over' : n && this.S.go ? `${n} in there right now` : 'Open to anybody, right now'; }
  /** Has this player heard of it yet? */
  get known() { const D = this.D; return !D.secret || !!this.g.prof.seen[D.secret]; }
  /** How many are still at it, as far as is known here. */
  still() { return this.on ? this.crowd.length : this.g.time - this.S.hb < 6 ? this.heard : 0; }
  mark(v) { const S = this.S, id = this.g.myId; if ((S.c[id] || 0) >= v) return; S.c[id] = v; this.tell({ c: [[id, v]] }); }
  /** It has begun. Every player finds out for themselves whether they were there. */
  enlist() { const g = this.g, p = g.player; if (!p || p.dead || this.role(p) || Math.abs(g.time - this.S.go) > 8 || !this.there(p.p)) return; this.mark(1); this.toldT = g.time + 1.6; }
  /** What other players say about themselves, and pass on about each other. */
  crew(L) {
    const g = this.g, S = this.S, p = g.player; for (const q of L.slice(0, 40)) { if (!Array.isArray(q)) continue; const id = String(q[0]).slice(0, 48), v = q[1] === 2 ? 2 : q[1] === 1 ? 1 : 0, old = S.c[id] || 0; if (v <= old || id === g.myId || id === '__proto__') continue; S.c[id] = v; if (v < 2 || !old || !p || p.dead || this.role(p) !== 1 || !this.spot(p.p, 45)) continue; const P = g.net?.peers.get(id); let n = 1; for (const Q of g.net?.peers.values() || []) if (Q.a && Q.a !== P?.a && !Q.a.dead && this.role(Q.a) === 1 && this.spot(Q.a.p, 45)) n++; g.hud?.note(`<b>${esc(P?.name || 'Somebody')}</b> is out of it. ${n > 1 ? `${n} of you left.` : 'It’s only you now.'}`, 'dead'); }
  }
  /** Back on their feet after dying in there: what now? */
  wake() {
    this.last = null; const g = this.g, S = this.S, T = this.D.say, n = this.fell; this.fell = 0; if (!n || n !== S.n + 1) return; const k = this.still(); g.hud?.note(k ? `You’re out. ${k} of your crew ${k > 1 ? 'are' : 'is'} still ${T.still || 'in there'}.` : S.vd ? T.gone : 'You’re out. Next time you start from the beginning.', 'dead', true); if (k) g.hud?.note(T.out, 'cars'); this.over = k || S.vd ? S.n + 1 : 0;
  }
  /** New people at every post, and a clean slate for everybody. */
  renew(n) { const g = this.g, T = this.D.say, vd = this.S.vd, over = this.over; this.S = this.fresh(n); this.newT = g.time; this.guards.clear(); this.prog = {}; this.over = 0; this.renewed?.(); if (over && n >= over) g.hud?.note(vd ? T.back : T.again, 'bank'); return this.S; }
  /** Cabs don't go all the way. Returns where they stop instead. */
  bend(x, z) { const D = this.D; return D.bend && Math.hypot(x - D.x, z - D.z) < D.nocab ? D.bend : null; }
  /** Somebody got carried in who has no business there. */
  putOut(p) { const g = this.g, [x, y, z] = this.outside(p); if (p.veh) p.leave(true); p.p.set(x, y, z); p.v.set(0, 0, 0); this.last = null; g.rig.snap = true; g.hud?.note(this.D.say.only || 'Only the crew that was here when it began gets in.', 'lock'); }
  alarm() { if (!this.S.al) this.set('al', this.g.time); }
  /** Is anybody still after what is in the bag? */
  hot() { const g = this.g, p = g.player, G = this.guards; if (!p || (!this.on && !G.H)) return false; if (this.spot(p.p, 8) || g.time - this.leftT < 14 || G.chased) return true; if (g.net?.on) for (const v of g.vehicles.values()) if (v.mode === 'remote' && v.npc?.kind === G.o.team && v.driver && !v.driver.dead && Math.hypot(v.p.x - p.p.x, v.p.z - p.p.z) < 260) return true; return false; }
  /** Where the police stay out of it before it has even begun: at the front door, with the guards outside. */
  near(p) { return this.there(p); }
  /** At it, on the way out, or with somebody from there on their heels, and for ten seconds after that. */
  busy() {
    const g = this.g, p = g.player, S = this.S, t = g.time; if (!p || p.dead) { this.busyT = this.nearT = 0; return 0; } const r = this.role(p), me = r === 1; if (this.guards.chased || (S.go ? (me && (this.spot(p.p, 120) || t - this.inT < 90)) || ((me || !this.spot(p.p, 8)) && this.hot()) : false)) this.busyT = t + 10; else if (!S.go && this.on && r !== 2 && this.near(p.p)) this.nearT = t + 10; return t < (this.busyT || 0) ? 2 : t < (this.nearT || 0) ? 1 : 0;
  }
  /** Anybody in it who suddenly is somewhere else took a cab, a bus or a job, and that counts as leaving. */
  carried(p) { const q = this.last, far = q && Math.hypot(p.p.x - q.x, p.p.z - q.z) > 60; if (q) q.copy(p.p); else this.last = p.p.clone(); if (!far || p.dead || this.role(p) !== 1) return; this.mark(2); if (!this.S.vd && this.trouble()) this.g.hud?.note(this.D.say.left, 'lock'); }
  /** Says once what the rules are. */
  begun() { const g = this.g, n = this.crowd.length; this.toldT = 0; if (this.role(g.player) !== 1 || g.player.dead) return; g.hud?.note(n > 1 ? `It’s on: the ${n} of you, nobody else. Whoever dies is out.` : 'It’s on. Die, and you start from the beginning.', this.D.icon || 'bank', true); }
  /** Remembers when it was robbed, for the next visit. */
  jot() { const P = this.g.prof; (P.big ||= {})[this.D.id] = Math.round(this.S.vd); P.save(); }

  // ---------------------------------------------------------------- one frame
  // Each place adds: build, strike (its parts), spot(p, e) on the premises, where(p) which room or null, deep(p) properly inside, begins(p),
  // outside(p) where to put people who must not be in there, changed(k, old), and if it likes: always, inside, frame, told, work, kept, renewed
  update(dt) {
    const g = this.g, p = g.player, D = this.D, t = g.time; if (!p) return; const q = this.mid(), d = Math.hypot(p.p.x - q[0], p.p.z - q[1]); this.carried(p); if (this.on ? d > D.far : d < D.near) this.on ? this.strike() : this.build(); this.clock(t, dt); this.always?.(t, dt, d, p); if (!this.on) { if (this.guards.H) this.guards.hunt(dt); return; }
    const S = this.S, C = this.crowd, M = this.mob, put = (a) => { const r = this.role(a); M.push(a); if (S.go ? r === 1 : r !== 2) C.push(a); }; C.length = M.length = 0; if (!p.dead && this.spot(p.p, 45)) put(p); if (g.net?.on) for (const P of g.net.peers.values()) { const a = P.a; if (a && !a.dead && !P.away && this.spot(a.p, 45) && Math.hypot(P.x - a.p.x, P.z - a.p.z) < 60) put(a); } let low = null; for (const a of C.length ? C : M) { const id = a.isMe ? g.myId : a.uid; if (low === null || id < low) low = id; } this.host = low !== null && low === g.myId;
    const was = this.in; this.in = p.dead ? null : this.where(p.p); if (this.shutOut) { if (!p.dead && this.deep(p.p)) { this.putOut(p); this.in = null; } } else if (!S.go && this.begins(p)) this.set('go', Math.floor(t * 4) / 4); if (this.toldT && t > this.toldT) this.begun(); if (this.in) { this.inT = t; this.inside?.(p); } else if (was) this.leftT = t;
    if (!this.in && !p.dead && t - this.inT < 60 && !this.spot(p.p, 5) && this.ran !== S.n && g.venues.bag > 50000) { this.ran = S.n; this.guards.start(D.hunt[S.vd ? 0 : 1]); } this.guards.update(dt); this.frame?.(t, dt, p); this.told?.(t, p);
  }
  /** What time does to it: an empty place is manned again, a robbed one opens again. */
  clock(t, dt) {
    const S = this.S, g = this.g, D = this.D, n = this.crowd.length; if (n) { S.hb = t; this.heard = n; } else if (!S.hb && this.trouble()) S.hb = t; if (S.vd ? t > S.vd + D.reopen : S.hb && t - S.hb > D.hold && this.trouble()) { const Q = this.renew(S.n + 1); this.kept?.(Q, S); return; }
    this.hbT = (this.hbT || 0) - dt; if (n && g.net?.on && this.hbT <= 0) { this.hbT = 2.5; if (this.crowd.includes(g.player)) this.tell({ ...this.list(), in: n }); } this.work?.(t, dt);
  }
  /** Something to hold E for. */
  act(key, text, T, at, f, o) { return { key, text, T, at, prog: this.prog, begin: () => {}, f, ...o }; }
  /** A clock or two on the side of the screen, or nothing. */
  side(h) { if (h || this.sided) this.g.hud?.side(h); this.sided = !!h; }
}
