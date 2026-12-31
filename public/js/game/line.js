// The line between players: phone calls that reach across the whole island, and
// Splash, the app that moves money from one player to another. Both go straight
// from browser to browser. What a voice sounds like on the phone is in audio/voice.js.
import { esc, fmtMoney } from '../core/util.js';

/** Seconds a phone rings, the most people on one call, and the most money in one go. */
const RING = 26, CREW = 8, MOST = 100e6;
const code = () => Math.floor(Math.random() * 1e9).toString(36) + Math.floor(Math.random() * 1e9).toString(36), txt = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n).trim();
export class Line {
  constructor(g) {
    /* cur: { id, ring: it rings at our end, from, on: who -> 1 on it, 0 still ringing there, t, up: seconds connected, mute } */
    this.g = g; g.line = this; this.cur = null; this.past = []; this.asks = []; this.got = new Set(); this.beepT = 0; this.rev = 0; g.prof.owed ??= []; g.prof.splash ??= []; g.on('ui', (dt) => { try { this.update(dt); } catch (e) { g.fail(e); } });
  }
  peer(id) { return this.g.net?.on ? this.g.net.peers.get(id) : null; }
  name(id) { return this.peer(id)?.name || 'Somebody'; }
  say(t, icon = 'phone') { this.g.hud?.note(t, icon); this.rev++; }
  tell(id, m) { if (this.peer(id)) this.g.net.tellTo(id, m); }

  // ---------------------------------------------------------------- calls
  /** The call we are talking on, if there is one. */
  get live() { const c = this.cur; if (!c || c.ring) return null; for (const v of c.on.values()) if (v) return c; return null; }
  /** Is this player on the line with us right now? */
  hears(id) { const c = this.cur; return !!c && !c.ring && c.on.get(id) === 1; }
  /** Rings somebody up, or adds them to the call. Returns what is in the way of it. */
  dial(id) {
    const P = this.peer(id), c = this.cur; if (!P?.hi) return 'They’re not on the island any more.'; if (c?.ring) return 'Your phone is ringing. Answer that first.'; if (c?.on.has(id)) return 'You’re already on the phone with them.'; if (c && c.on.size >= CREW - 1) return 'That’s as many as one call can hold.';
    const q = c || (this.cur = { id: code(), ring: false, from: null, on: new Map(), rt: new Map(), t: 0, up: 0, mute: false }); this.tell(id, { t: 'cl', k: 'ring', c: q.id, w: [...q.on].filter(([, v]) => v).map(([k]) => k) }); q.on.set(id, 0); q.rt.set(id, RING + 2); this.beepT = 0.3; this.rev++; this.g.audio?.start?.(); return '';
  }
  answer() { const c = this.cur; if (!c?.ring) return; c.ring = false; c.t = 0; for (const id of c.on.keys()) { c.on.set(id, 1); this.tell(id, { t: 'cl', k: 'yes', c: c.id }); } this.up(); }
  /** Somebody is on the line: the microphone is wanted now. */
  up() { const g = this.g; this.rev++; g.sfx?.('beep'); g.audio?.start?.(); g.voice?.ask(true); g.hud?.tip('call-on', g.input.mode === 'touch' ? 'You’re on the phone. Tap the call at the top to mute yourself or hang up.' : 'You’re on the phone. [voice] mutes you, [phone] opens the call to hang up or add somebody.'); }
  /** Hangs up, or sends a ringing phone away. */
  hang() { const c = this.cur; if (!c) return; if (c.ring) { this.tell(c.from, { t: 'cl', k: 'no', c: c.id }); this.keep(c.from, 'missed'); } else for (const id of c.on.keys()) this.tell(id, { t: 'cl', k: 'bye', c: c.id }); this.end(); }
  end() { this.cur = null; this.rev++; this.g.voice?.rest(); this.g.sfx?.('tick'); }
  keep(id, how) { const n = this.name(id); this.past = [{ id, n, how, at: Date.now() }, ...this.past.filter((q) => q.id !== id)].slice(0, 12); }
  /** Somebody is no longer part of it. */
  off(id, why) { const c = this.cur; if (!c?.on.has(id)) return; const was = c.on.get(id); c.on.delete(id); c.rt?.delete(id); if (why) this.say(why); if (!c.on.size) { void was; this.end(); } else this.rev++; }
  net(P, m) {
    const g = this.g, c = this.cur, id = txt(m.c, 24), n = `<b>${esc(P.name)}</b>`; if (!id) return; if (m.k === 'ring') {
      if (g.net.mutes.has(P.id) || c?.id === id) return; const now = performance.now(), no = (w) => this.tell(P.id, { t: 'cl', k: 'no', c: id, w }); if ((P.ringT || 0) > now) return no('busy'); P.ringT = now + 5000;
      if (c && !c.ring && c.on.get(P.id) === 0) { /* both dialled at the same moment: one of the two calls wins */ if (g.net.id < P.id) return; c.id = id; c.on.set(P.id, 1); this.tell(P.id, { t: 'cl', k: 'yes', c: id }); return this.up(); }
      if (c) { this.keep(P.id, 'missed'); this.say(`${n} tried to call you.`); return no('busy'); } if (g.prof.set.calls === false) { this.keep(P.id, 'missed'); return no('off'); }
      this.cur = { id, ring: true, from: P.id, on: new Map([[P.id, 1]]), rt: new Map(), t: 0, up: 0, mute: false }; for (const k of (Array.isArray(m.w) ? m.w : []).slice(0, CREW - 2)) if (this.peer(k)) this.cur.on.set(k, 1); this.beepT = 0; this.rev++; g.audio?.start?.(); return;
    }
    if (c?.id !== id) return; if (m.k === 'yes') { const had = c.on.get(P.id); if (had === 1 || (had === undefined && c.on.size >= CREW - 1)) return; c.on.set(P.id, 1); c.rt.delete(P.id); if (c.ring) return; if (had === undefined) this.say(`${n} is on the call now.`); else this.keep(P.id, 'out'); this.up(); }
    else if (m.k === 'no') { if (c.on.get(P.id) === 0) { this.keep(P.id, 'out'); this.off(P.id, m.w === 'busy' ? `${n} is on another call.` : m.w === 'off' ? `${n} isn’t taking calls.` : `${n} didn’t pick up.`); } }
    else if (m.k === 'bye') { if (c.ring && P.id === c.from) { this.keep(P.id, 'missed'); this.say(`You missed a call from ${n}.`); this.end(); } else this.off(P.id, c.ring ? '' : `${n} hung up.`); }
  }

  // ---------------------------------------------------------------- money
  /** Sends somebody money. It leaves here at once and comes back if it never arrives. Returns what is in the way of it. */
  pay(id, a, note) {
    const g = this.g, p = g.prof, P = this.peer(id); a = Math.floor(+a); if (!P?.hi) return 'They’re not on the island any more.'; if (g.rules.sandbox) return 'Money means nothing in the sandbox.'; if (!(a >= 1)) return 'Type an amount first.'; if (a > MOST) return `Not more than ${fmtMoney(MOST)} at a time.`; if (a > p.cash) return 'You don’t have that much.'; if ((this.payT || 0) > performance.now()) return 'One at a time.'; this.payT = performance.now() + 600;
    const i = code(), m = txt(note, 60); p.cash -= a; p.owed.push({ i, a, to: id, n: P.name, m }); p.save(true); g.hud?.money(-a); g.sfx?.('till'); this.tell(id, { t: 'mo', k: 'pay', i, a, m }); this.rev++; return '';
  }
  /** Asks somebody for money. */
  ask(id, a, note) { const P = this.peer(id); a = Math.floor(+a); if (!P?.hi) return 'They’re not on the island any more.'; if (!(a >= 1) || a > MOST) return 'Type an amount first.'; if ((this.payT || 0) > performance.now()) return 'One at a time.'; this.payT = performance.now() + 600; this.tell(id, { t: 'mo', k: 'ask', i: code(), a, m: txt(note, 60) }); return ''; }
  drop(q) { this.asks = this.asks.filter((k) => k !== q); this.rev++; }
  write(d, n, a, m) { const S = this.g.prof.splash; S.unshift({ d, n: txt(n, 18), a, m, t: Date.now() }); S.length = Math.min(S.length, 30); this.rev++; }
  /** Money that never got there. */
  refund(q, why) { const g = this.g, p = g.prof; p.owed = p.owed.filter((k) => k !== q); p.cash += q.a; p.save(true); g.hud?.money(q.a); this.say(`${fmtMoney(q.a)} for <b>${esc(q.n)}</b> ${why}. You have it back.`, 'cash'); }
  money(P, m) {
    const g = this.g, p = g.prof, i = txt(m.i, 24), a = Math.floor(+m.a), note = txt(m.m, 60), quote = note ? ` “${esc(note)}”` : '', n = `<b>${esc(P.name)}</b>`; if (!i) return; const q = p.owed.find((k) => k.i === i && k.to === P.id);
    if (m.k === 'ok') { if (!q) return; p.owed = p.owed.filter((k) => k !== q); this.write(-1, q.n, q.a, q.m); p.save(); this.say(`You sent ${n} <b>${fmtMoney(q.a)}</b>.`, 'cash'); } else if (m.k === 'no') { if (q) this.refund(q, 'didn’t go through'); }
    else if (m.k === 'pay') { if (this.got.has(i)) return this.tell(P.id, { t: 'mo', k: 'ok', i }); if (!(a >= 1 && a <= MOST) || g.rules.sandbox || !g.player) return this.tell(P.id, { t: 'mo', k: 'no', i }); this.got.add(i); p.cash += a; this.write(1, P.name, a, note); p.save(true); g.hud?.money(a); g.sfx?.('cash'); g.hud?.note(`${n} sent you <b>${fmtMoney(a)}</b>.${quote}`, 'cash', true); this.tell(P.id, { t: 'mo', k: 'ok', i }); }
    else if (m.k === 'ask') { if (g.net.mutes.has(P.id) || !(a >= 1 && a <= MOST) || (P.askT || 0) > performance.now()) return; P.askT = performance.now() + 2500; this.asks = [{ i, id: P.id, n: P.name, a, m: note }, ...this.asks.filter((k) => k.id !== P.id)].slice(0, 8); this.say(`${n} would like <b>${fmtMoney(a)}</b> from you.${quote} It’s in Splash on your phone.`, 'cash'); g.sfx?.('msg'); }
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g, c = this.cur, on = !!g.net?.on; if (g.player && g.prof.owed.length) for (const q of [...g.prof.owed]) if (!this.peer(q.to)) this.refund(q, 'never arrived'); if (this.asks.length) this.asks = this.asks.filter((q) => this.peer(q.id)); if (!c) return; if (!on || !g.player) { this.cur = null; this.rev++; g.voice?.rest(); return; }
    c.t += dt; for (const id of [...c.on.keys()]) if (!this.peer(id)) { this.off(id, 'The line went dead.'); if (this.cur !== c) return; } if (this.live) c.up += dt; for (const [id, t] of c.rt) { if (t - dt <= 0) { this.tell(id, { t: 'cl', k: 'bye', c: c.id }); this.keep(id, 'out'); this.off(id, `<b>${esc(this.name(id))}</b> didn’t pick up.`); if (this.cur !== c) return; } else c.rt.set(id, t - dt); }
    if (c.ring && c.t > RING) { this.keep(c.from, 'missed'); this.say(`You missed a call from <b>${esc(this.name(c.from))}</b>.`); this.tell(c.from, { t: 'cl', k: 'no', c: c.id }); this.end(); return; } this.beepT -= dt; if (this.beepT <= 0) { if (c.ring) { this.beepT = 2.6; g.sfx?.('ring'); } else if (!this.live) { this.beepT = 3.2; g.sfx?.('tone'); } else this.beepT = 1; }
  }
  /** For the card on the screen and the phone: who it is, and what is going on. */
  sign() { const c = this.cur; if (!c) return null; const L = [...c.on.keys()].map((id) => this.name(id)), who = L.length > 2 ? `${L[0]} and ${L.length - 1} others` : L.join(' and '), s = Math.floor(c.up), talk = [...c.on].some(([id, v]) => v && (this.peer(id)?.L.ear?.lvl || 0) > 0.006); return { who: c.ring ? this.name(c.from) : who, st: c.ring ? 'in' : this.live ? 'on' : 'out', clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, mute: c.mute, talk, more: c.ring ? c.on.size - 1 : 0 }; }
}
