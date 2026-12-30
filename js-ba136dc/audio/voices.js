// Recorded voices. Every voice is one file with all of its lines behind each other, and
// voices/index.json says where each line starts. A person keeps the same voice for life:
// it follows from who they are, and a little from their number, so ten people with the
// same voice still don't sound the same.
import { hashStr } from '../core/util.js';
import { SAY, heard, rough } from '../data/lines.js';
import { voiceOf } from '../data/people.js';

const R = Math.random, KEEP = 48, LAW = new Set(['police', 'swat']), HARD = new Set(['army', 'gang', 'cartel', 'sicario', 'capo', 'guard', 'merc']), HOARSE = /^(cal |rig |jack |gold |ring spot|van|guard|gang)/, BADGE = /^(cop|you$|search|siege|raid|post)/,
  BAGGY = /^(cop|you$|search|call|cal chase|guard)/; // nobody shouts about a bag that isn’t there

export class Voices {
  constructor(A) { this.A = A; this.ix = null; this.packs = new Map(); this.bufs = new Map(); this.on = new Map(); this.late = []; this.warmT = 9; this.open(); }
  async open() {
    try { const r = await fetch('voices/index.json', { cache: 'no-cache' }); if (!r.ok) return; const D = await r.json(); this.no = new Map(D.lines.map((t, i) => [t, i])); this.talks = D.talks || []; this.pool = {}; for (const [id, v] of Object.entries(D.voices)) { v.id = id; (this.pool[v.role + (v.f ? 'f' : 'm')] ??= []).push(v); } this.ix = D; } catch { /* no recordings in this copy: people mumble */ }
  }
  has(v, t) { const i = this.no.get(t); return i !== undefined && !!v.c[i]; }
  /** The voice somebody has. */
  of(a, k = '') {
    if (!this.ix) return null; if (a.kind === 'player') return this.ix.voices[voiceOf(a.look)] || null; if (a.vc) return this.ix.voices[a.vc] || null; const role = LAW.has(a.sort) || BADGE.test(k) ? 'cop' : HARD.has(a.sort) || HOARSE.test(k) ? 'hard' : 'civ', s = this.A.fem(a) ? 'f' : 'm', L = this.pool[role + s] || this.pool['civ' + s]; if (!L) return null; const v = L[hashStr(String(a.uid)) % L.length]; a.vc = v.id; return v;
  }
  /** One of the lines for this moment, best one that this voice has on tape and that nobody has said just now. */
  pick(a, k) {
    let L = SAY[k]; if (!L) return null; L = heard(L, this.adult); if (!L.length) return null; if (BAGGY.test(k) && !((this.A.g.fence?.g.venues.bag || 0) >= 1500)) L = L.filter((t) => !/\bbag\b/.test(t)); const v = this.of(a, k); let T = v ? L.filter((t) => this.has(v, t)) : L, w = v; if (v && !T.length) { w = [...(this.pool[v.role + (v.f ? 'f' : 'm')] || []), ...(this.pool['civ' + (v.f ? 'f' : 'm')] || [])].find((q) => L.some((t) => this.has(q, t))) || null; T = w ? L.filter((t) => this.has(w, t)) : L; }
    const F = T.filter((t) => !this.late.includes(t)), t = (F.length ? F : T)[Math.floor(R() * (F.length || T.length))]; this.late.push(t); if (this.late.length > 14) this.late.shift(); return this.line(w, t);
  }
  get adult() { return !!this.A.g.prof?.set.adult; }
  /** What somebody else’s person said, or something like it when it is too rough for this player. */
  tame(v, t) { if (this.adult || !rough(t)) return t; for (const k in SAY) if (SAY[k].includes(t)) { const L = heard(SAY[k], false).filter((q) => (!v || this.has(v, q)) && (/\bbag\b/.test(t) || !/\bbag\b/.test(q))); if (L.length) return L[Math.floor(R() * L.length)]; } return null; }
  line(v, t) { const c = v && this.has(v, t) ? v.c[this.no.get(t)] : null; return { t, v: c ? v.id : null, sec: c ? c[2] / 1000 : 0 }; }

  /** One line of a voice somebody is thinking of taking, right in your ear. */
  async sample(id) {
    const A = this.A, v = this.ix?.voices[id], L = ['me won', 'me ride', 'me hello', 'me sold'].flatMap((k) => heard(SAY[k] || [], false)).filter((t) => v && this.has(v, t) && t !== this.tried); if (!L.length || !A.ctx) return; const t = (this.tried = L[Math.floor(R() * L.length)]), n = (this.trial = {}); const b = await this.clip(v, this.no.get(t)); if (!b || this.trial !== n || A.ctx.state !== 'running') return;
    try { this.tryS?.stop(); } catch { /* over already */ } const s = (this.tryS = A.ctx.createBufferSource()), g = A.ctx.createGain(); s.buffer = b; g.gain.value = 1.3; s.connect(g); g.connect(A.fx); s.start();
  }

  load(v) { let p = this.packs.get(v.id); if (!p) { p = { raw: null }; p.get = fetch(`voices/${v.id}.mp3?v=${v.v}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('missing')))).then((b) => (p.raw = b), () => { setTimeout(() => this.packs.delete(v.id), 20000); return null; }); this.packs.set(v.id, p); } return p; }
  async clip(v, i) { const key = v.id + i, c = v.c[i]; let b = this.bufs.get(key); if (b) { this.bufs.delete(key); this.bufs.set(key, b); return b; } const raw = await this.load(v).get; if (!raw) return null; b = await this.A.ctx.decodeAudioData(raw.slice(c[0], c[0] + c[1])); this.bufs.set(key, b); if (this.bufs.size > KEEP) this.bufs.delete(this.bufs.keys().next().value); return b; }

  /** Says it. Returns false when there is no recording of it, so that something else can be heard. A voice that still has to be fetched gets a moment. */
  speak(a, q, o = {}) {
    const A = this.A, v = q?.v && this.ix?.voices[q.v]; if (!v || !A.ctx || a.dist > 75) return false; const i = this.no.get(q.t), loud = /!/.test(q.t); this.stop(a); const me = { a, loud, at: performance.now() }; this.on.set(a, me);
    this.clip(v, i).then((b) => {
      const c = A.ctx; if (!b || this.on.get(a) !== me || c.state !== 'running' || performance.now() - me.at > 1600) { if (this.on.get(a) === me) this.on.delete(a); return; } const s = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), pn = c.createStereoPanner(), h = (hashStr(a.uid + 'v') % 100) / 100; s.buffer = b; s.playbackRate.value = 0.955 + h * 0.1; lp.type = 'lowpass'; g.gain.value = 0; let n = s;
      // out of a car it comes through the loudspeaker on the roof
      if (o.horn) { const hp = c.createBiquadFilter(), w = c.createWaveShaper(); hp.type = 'highpass'; hp.frequency.value = 620; w.curve = (this.hard ??= Float32Array.from({ length: 257 }, (_, k) => Math.tanh((k - 128) / 128 * 4.5))); s.connect(hp); hp.connect(w); n = w; me.horn = true; } n.connect(lp); lp.connect(g); g.connect(pn); pn.connect(A.fx); if (A.send) { const e = c.createGain(); e.gain.value = loud || o.horn ? 0.3 : 0.1; pn.connect(e); e.connect(A.send); }
      Object.assign(me, { s, lp, g, pn }); this.place(me, true); s.start(); s.onended = () => { if (this.on.get(a) === me) this.on.delete(a); };
    }).catch(() => { if (this.on.get(a) === me) this.on.delete(a); }); return true;
  }
  /** Where it comes from, while it goes on. */
  place(m, now) { const A = this.A, c = A.ctx, a = m.a, T = c.currentTime, s = A.spat(a.p.x, a.p.y + 1.6, a.p.z, m.horn ? 22 : m.loud ? 11 : 6), room = a.room !== undefined && this.A.g.venues?.here?.id !== a.room, v = (m.horn ? 0.75 : m.loud ? 1.15 : 0.95) * s.g * (room ? 0.4 : 1), f = Math.min(m.horn ? 3400 : 17000, s.lp, room ? 900 : 17000); if (now) { m.g.gain.value = v; m.pn.pan.value = s.pan; m.lp.frequency.value = f; } else { m.g.gain.setTargetAtTime(v, T, 0.05); m.pn.pan.setTargetAtTime(s.pan, T, 0.05); m.lp.frequency.setTargetAtTime(f, T, 0.08); } }
  stop(a) { const m = this.on.get(a); if (!m) return; this.on.delete(a); if (m.s) { const T = this.A.ctx.currentTime; m.g.gain.cancelScheduledValues(T); m.g.gain.setTargetAtTime(0, T, 0.03); try { m.s.stop(T + 0.15); } catch { /* over already */ } } }
  update(dt) {
    for (const [a, m] of this.on) { if (a.dead || a.gone || a.human?.rag) this.stop(a); else if (m.s) this.place(m); }
    // your own voice comes first. On computers all others follow one after the other; phones get each one when somebody uses it. Those of other players wait until they speak
    if (this.ix && (this.warmT -= dt) < 0) { this.warmT = 2.5; const own = this.ix.voices[voiceOf(this.A.g.player?.look || this.A.g.prof.look)]; if (own && !this.packs.has(own.id)) { this.load(own); return; } if (navigator.connection?.saveData || document.body.classList.contains('touch')) return; for (const v of Object.values(this.ix.voices)) if (v.role !== 'me' && !this.packs.has(v.id)) { this.load(v); return; } this.warmT = 1e9; }
  }
}
