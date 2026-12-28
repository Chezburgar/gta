// Connections between browsers. Finds the other players through a meeting point,
// then keeps one WebRTC link per player with a fast and a safe channel.
import { iceServers, SERVER, MEET, MAX_PLAYERS, TURN_USERNAME } from './config.js';

const late = (ms, why) => new Promise((_, f) => setTimeout(() => f(new Error(why)), ms)), rest = (ms) => new Promise((f) => setTimeout(f, ms));
/** Seconds until somebody without a link gets another try. */
const PAUSE = [2, 8, 20, 45, 90, 300];

let own = null;
/** Was this page sent by server/server.js? Then that is the meeting point too. */
async function hosted() { if (own !== null) return own; if (document.documentElement.dataset.files) return (own = false); try { const r = await Promise.race([fetch('api/status', { cache: 'no-store' }), late(5000, 'x')]); own = r.ok && /json/.test(r.headers.get('content-type')) && (await r.json()).game === 'heat-island'; } catch { return false; } return own; }
/** How many people are on the public islands right now? null if nobody can say. */
export async function crowd() { if (SERVER) return null; try { const r = await Promise.race([fetch((await hosted()) ? 'api/status' : MEET), late(9000, 'x')]), q = await r.json(); return r.ok && Number.isFinite(q.open) ? q.open : null; } catch { return null; } }

/** Our own server (server/server.js). */
class Own {
  constructor(url) { this.url = url; }
  open({ mode, room, name }) { return Promise.race([late(9000, 'The game server didn’t answer.'), new Promise((ok, no) => { const ws = (this.ws = new WebSocket(this.url)); let up = false; ws.onopen = () => ws.send(JSON.stringify({ t: 'join', mode, room, name })); ws.onerror = () => no(new Error('The game server can’t be reached.')); ws.onclose = () => { if (!up) no(new Error('The game server closed the door.')); else this.onDown?.(); }; ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'welcome') { up = true; this.beat = setInterval(() => ws.readyState === 1 && ws.send('{"t":"ping"}'), 25000); ok({ ...m, peers: (m.peers || []).map((p) => [p.id, p.name]) }); } else if (m.t === 'err') no(new Error(m.why)); else if (m.t === 'peer') this.onHello?.(m.id, m.name); else if (m.t === 'sig') this.onSig?.(m.from, m.d); else if (m.t === 'left') this.onGone?.(m.id); }; })]); }
  send(to, d) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'sig', to, d })); }
  close() { clearInterval(this.beat); this.onDown = null; this.ws?.close(); }
}
/** The meeting point for plain web hosting: a small function that knows who is on which
 *  island and passes on the few lines two browsers need to find each other. One question
 *  is always waiting there and gets its answer as soon as there is mail. If the line
 *  breaks, it simply asks again: your place is kept, and so are the links to the others. */
class Meet {
  constructor(url, turn) { this.url = url; this.turn = turn; this.first = true; this.on = false; this.got = 0; this.out = []; this.gone = () => this.bye(); }
  async ask(m, ms = 12000) { const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms); try { const r = await fetch(this.url, { method: 'POST', body: JSON.stringify(m), signal: stop.signal, cache: 'no-store', credentials: 'omit' }), q = await r.json().catch(() => null); if (!r.ok || !q) throw Object.assign(new Error('meet'), { code: q?.error || 'server' }); return q; } finally { clearTimeout(t); } }
  async open({ mode, room, name }) {
    const WHY = { full: 'That room is full.', many: 'Too many players share your internet connection.', busy: 'Every island is full right now.', code: 'That room code doesn’t work. Use letters and numbers, at least three.' }; let r = null; for (let i = 0; !r; i++) try { r = await this.ask({ a: 'join', name, room: mode === 'public' ? undefined : room }); } catch (e) { if (WHY[e.code]) throw new Error(WHY[e.code]); if (i > 2) throw new Error(navigator.onLine === false ? 'You’re offline.' : 'The meeting point for players can’t be reached.'); await rest(500 + i * 1200); }
    const pass = r.turn || (this.turn ? { credential: this.turn } : null); this.me = { id: r.id, key: r.key, isle: r.isle, off: r.off }; this.name = name; this.on = true; this.hot = performance.now() + 30000; addEventListener('pagehide', this.gone); setTimeout(() => this.listen(), 0); return { id: r.id, room: r.room, now: r.now, ice: Array.isArray(r.ice) && r.ice.length ? r.ice : iceServers(pass), relay: !!pass, policy: 'all', peers: r.who };
  }
  /** Keeps a question waiting. While links are being made, the answers come faster. */
  async listen() {
    let bad = 0, heard = performance.now(), down = false; while (this.on) { const at = performance.now(), hurry = at < this.hot; try { const q = await this.ask({ a: 'post', ...this.me, name: this.name, got: this.got, wait: bad ? 0 : hurry ? 10 : 45, hurry }, 62000); if (!this.on) return; bad = 0; heard = performance.now(); if (down) { down = false; this.onBack?.(); } for (const [n, from, d] of q.mail) if (n > this.got) { this.got = n; this.hot = heard + 12000; this.onSig?.(from, d); } this.onList?.(q.who, at); } catch { if (!this.on) return; bad++; if (!down && performance.now() - heard > 90000) { down = true; this.onDown?.(); } await rest(Math.min(15000, 400 * 2 ** bad) * (0.7 + Math.random() * 0.6)); } }
  }
  /** Lines for other players go out together, a few times a second at most. */
  send(to, d) { this.out.push([to, d, 0]); this.hot = performance.now() + 12000; this.t ??= setTimeout(() => this.flush(), 170); }
  async flush() { const L = this.out.splice(0, 50), at = performance.now(); let ok = true; try { const q = await this.ask({ a: 'post', ...this.me, name: this.name, got: this.got, out: L.map(([to, d]) => [to, d]) }); if (this.on) this.onList?.(q.who, at); } catch { ok = false; this.out.unshift(...L.filter((o) => ++o[2] < 4)); } this.t = this.on && this.out.length ? setTimeout(() => this.flush(), ok ? 60 : 1500) : null; }
  bye() { if (this.on) try { navigator.sendBeacon(this.url, JSON.stringify({ a: 'bye', ...this.me })); } catch { /* the list forgets us by itself */ } }
  close() { this.bye(); this.on = false; this.out.length = 0; clearTimeout(this.t); removeEventListener('pagehide', this.gone); }
}

export class Mesh {
  constructor(h) { this.h = h; this.links = new Map(); this.tries = new Map(); this.left = new Set(); this.on = false; }
  /** Enters an island through whichever meeting point this copy of the game has. */
  async join(o) {
    if (typeof RTCPeerConnection === 'undefined') throw new Error('This browser can’t connect to other players.'); const sig = SERVER ? new Own(SERVER) : (await hosted()) ? new Own(new URL('ws', location.href.split(/[?#]/)[0]).href.replace(/^http/, 'ws')) : new Meet(MEET, o.turn);
    const w = await sig.open(o), now = performance.now(); this.sig = sig; this.id = w.id; this.room = w.room; this.relay = w.relay; this.conf = { iceServers: w.relay || !o.turn ? w.ice : iceServers({ username: TURN_USERNAME, credential: o.turn }), iceTransportPolicy: w.policy === 'relay' ? 'relay' : 'all', bundlePolicy: 'max-bundle' }; this.on = true;
    sig.onHello = (id, name) => { if (id === this.id) return; this.tries.set(id, { name, n: 0, at: 0 }); if (!this.links.has(id) && this.links.size < MAX_PLAYERS - 1) this.link(id, true, name); }; sig.onSig = (id, d) => this.signal(id, d); sig.onList = (L, at) => this.roll(L, at); sig.onGone = (id) => { this.tries.delete(id); const L = this.links.get(id); if (L && !L.ready) this.cut(id); else if (L) setTimeout(() => { if (this.links.get(id) === L && performance.now() - L.heard > 1900) this.cut(id); }, 3600); }; sig.onDown = () => this.h.down?.(); sig.onBack = () => this.h.back?.();
    clearInterval(this.pulse); this.pulse = setInterval(() => this.beat(performance.now()), 1500); for (const [id, name] of w.peers) { this.tries.set(id, { name, n: 0, at: now + 9000 }); if (sig.first) this.link(id, true, name); } return w;
  }
  /** Who was on the island at a moment, says the meeting point. */
  roll(who, at) { const on = new Map(who); for (const L of [...this.links.values()]) if (!L.ready && L.born < at && !on.has(L.id)) this.cut(L.id); for (const [id, name] of on) if (id !== this.id && !this.left.has(id) && !this.tries.has(id)) this.tries.set(id, { name, n: 0, at: at + 7000 }); for (const id of [...this.tries.keys()]) if (!on.has(id)) this.tries.delete(id); }
  /** Everybody should have a link with everybody. Whoever hasn't gets another try, after longer and longer pauses; one side starts, the other a little later. */
  mend(now) { for (const [id, T] of this.tries) { const L = this.links.get(id); if (L) { T.at = 0; if (L.ready) T.n = 0; } else if (!T.at) T.at = now + PAUSE[Math.min(T.n++, PAUSE.length - 1)] * 1000 + (this.id < id ? 0 : 6000); else if (now > T.at && this.links.size < MAX_PLAYERS - 1) { T.at = 0; this.link(id, true, T.name); } } }
  /** Regular signs of life, also while the tab is hidden. Whoever stays silent has gone. */
  beat(now) { const slept = now - (this.beatT || now) > 5000; this.beatT = now; const d = new DataView(new ArrayBuffer(5)); d.setUint8(0, 9); d.setUint32(1, now >>> 0, true); for (const L of [...this.links.values()]) { if (!L.ready) continue; if (slept) L.heard = now; if (now - L.heard > 12000) this.cut(L.id); else this.fast(L, d.buffer); } this.mend(now); }
  /** k tells this attempt from earlier and later ones between the same two. */
  link(id, first, name, k = Math.random().toString(36).slice(2, 9)) {
    const pc = new RTCPeerConnection(this.conf), L = { id, name, pc, first, k, ready: false, q: [], born: performance.now() }; this.links.set(id, L); L.fast = pc.createDataChannel('s', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }); L.safe = pc.createDataChannel('r', { negotiated: true, id: 1, ordered: true }); L.fast.binaryType = L.safe.binaryType = 'arraybuffer';
    if (first) try { L.tv = pc.addTransceiver('audio', { direction: 'sendrecv' }); } catch { /* no voices then */ } pc.ontrack = (e) => { if (e.track.kind === 'audio') this.h.voice?.(L, e.track); }; // the way for voices is there from the start, but nothing goes over it until somebody speaks
    pc.onicecandidate = (e) => { if (e.candidate) this.sig?.send(id, { c: e.candidate.toJSON(), k }); }; const up = () => { if (L.ready || L.fast.readyState !== 'open' || L.safe.readyState !== 'open') return; L.ready = true; L.heard = performance.now(); clearTimeout(L.t); this.h.up(L); this.route(L); }; L.fast.onopen = L.safe.onopen = up; L.safe.onclose = () => this.cut(id); L.safe.onmessage = (e) => { L.heard = performance.now(); if (typeof e.data !== 'string' || e.data.length > 60000) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object') this.h.msg(L, m); }; L.fast.onmessage = (e) => { L.heard = performance.now(); if (e.data instanceof ArrayBuffer) this.h.raw(L, e.data); };
    pc.onconnectionstatechange = () => { const s = pc.connectionState; if (s === 'failed') { if (first && !L.again) { L.again = true; this.offer(L, true); } else if (!first && !L.again) L.again = true; else this.cut(id); } else if (s === 'closed') this.cut(id); else if (s === 'connected') { L.again = false; if (L.ready) this.route(L); } }; L.t = setTimeout(() => { if (!L.ready) { if (pc.remoteDescription) this.h.miss?.(L); this.cut(id); } }, 28000); if (first) this.offer(L); return L;
  }
  async offer(L, restart) { try { await L.pc.setLocalDescription(await L.pc.createOffer({ iceRestart: !!restart })); this.sig?.send(L.id, { s: { type: L.pc.localDescription.type, sdp: L.pc.localDescription.sdp }, name: this.h.name(), k: L.k }); } catch { if (this.links.get(L.id) === L) this.cut(L.id); } }
  async signal(id, d) {
    if (!d || typeof d !== 'object') return; let L = this.links.get(id); try {
      if (d.s?.type === 'offer') { if (L && L.k !== d.k) { if (L.first && !L.ready && this.id < id) return; this.cut(id); L = null; } // (both called at once: the call of the smaller id counts. Otherwise they are starting over)
        if (!L) { if (this.links.size >= MAX_PLAYERS - 1) return; L = this.link(id, false, String(d.name || '').slice(0, 20), d.k); } await L.pc.setRemoteDescription(d.s); if (!L.tv && (L.tv = L.pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio'))) L.tv.direction = 'sendrecv'; await L.pc.setLocalDescription(await L.pc.createAnswer()); this.sig?.send(id, { s: { type: L.pc.localDescription.type, sdp: L.pc.localDescription.sdp }, k: L.k }); }
      else if (!L || L.k !== d.k) return; else if (d.s) await L.pc.setRemoteDescription(d.s); else if (d.c && !L.pc.remoteDescription) { L.q.push(d.c); return; } else if (d.c) await L.pc.addIceCandidate(d.c).catch(() => {});
      for (const c of L.q.splice(0)) await L.pc.addIceCandidate(c).catch(() => {});
    } catch (e) { console.warn('signal', e.message); }
  }
  /** Notes whether a link runs directly or through the relay. */
  async route(L) { try { const S = await L.pc.getStats(); let pair = null; S.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = S.get(r.selectedCandidatePairId); }); if (!pair) S.forEach((r) => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; }); if (pair) { L.relay = [pair.localCandidateId, pair.remoteCandidateId].some((k) => S.get(k)?.candidateType === 'relay'); } } catch { /* stats are optional */ } }
  safe(L, m) { if (L.safe.readyState === 'open') { try { L.safe.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* closing */ } } }
  fast(L, b) { if (L.fast.readyState === 'open' && L.fast.bufferedAmount < 65536) { try { L.fast.send(b); } catch { /* closing */ } } }
  cut(id, quiet) { const L = this.links.get(id); if (!L) return; this.links.delete(id); clearTimeout(L.t); const was = L.ready; L.ready = false; L.pc.onconnectionstatechange = L.safe.onclose = null; this.h.shut?.(L); try { L.pc.close(); } catch { /* already gone */ } if (was && !quiet) this.h.lost(L); }
  /** Somebody said goodbye: no new tries for them. */
  bye(id) { this.left.add(id); this.tries.delete(id); this.cut(id); }
  leave() { this.on = false; this.tries.clear(); clearInterval(this.pulse); for (const id of [...this.links.keys()]) this.cut(id); this.sig?.close(); this.sig = null; }
}
