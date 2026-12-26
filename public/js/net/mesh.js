// Connections between browsers. Finds the other players through a signalling
// service, then keeps one WebRTC link per player with a fast and a safe channel.
import { iceServers, SERVER, BROKER, MAX_PLAYERS, TURN_USERNAME } from './config.js';

const rid = () => { const a = new Uint8Array(6); crypto.getRandomValues(a); return [...a].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); };
const late = (ms, why) => new Promise((_, f) => setTimeout(() => f(new Error(why)), ms));

/** Our own server (server/server.js). */
class Own {
  constructor(url) { this.url = url; }
  open({ mode, room, name }) { return Promise.race([late(9000, 'The game server didn’t answer.'), new Promise((ok, no) => { const ws = (this.ws = new WebSocket(this.url)); let up = false; ws.onopen = () => ws.send(JSON.stringify({ t: 'join', mode, room, name })); ws.onerror = () => no(new Error('The game server can’t be reached.')); ws.onclose = () => { if (!up) no(new Error('The game server closed the door.')); else this.onDown?.(); }; ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'welcome') { up = true; this.beat = setInterval(() => ws.readyState === 1 && ws.send('{"t":"ping"}'), 25000); ok(m); } else if (m.t === 'err') no(new Error(m.why)); else if (m.t === 'peer') this.onHello?.(m.id, m.name); else if (m.t === 'sig') this.onSig?.(m.from, m.d); else if (m.t === 'left') this.onGone?.(m.id); }; })]); }
  send(to, d) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'sig', to, d })); }
  close() { clearInterval(this.beat); this.onDown = null; this.ws?.close(); }
}
/** A public PeerJS broker, for copies of the game on plain web hosting. Every
 *  island is a fixed list of 16 addresses; you take the first free one. */
class Broker {
  constructor(url, turn) { this.url = url; this.turn = turn; this.addr = new Map(); this.id = rid() + rid().slice(0, 2); }
  claim(slot) { return new Promise((ok, no) => { const ws = new WebSocket(`${this.url}?key=peerjs&id=${slot}&token=${rid()}&version=1.5.4`), t = setTimeout(() => { ws.close(); no(new Error('The meeting service didn’t answer.')); }, 7000); ws.onerror = () => { clearTimeout(t); no(new Error('The meeting service can’t be reached.')); }; ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'OPEN') { clearTimeout(t); ok(ws); } else if (m.type === 'ID-TAKEN') { clearTimeout(t); ws.close(); ok(null); } else if (m.type === 'ERROR') { clearTimeout(t); ws.close(); no(new Error('The meeting service said no.')); } }; }); }
  async open({ mode, room, name }) {
    this.name = name; for (let r = 1; r <= (mode === 'public' ? 6 : 1); r++) { const base = 'heat-island-1-' + (mode === 'public' ? 'pub' + r : 'r-' + room); for (let n = 0; n < MAX_PLAYERS; n++) { const ws = await this.claim(`${base}-${n}`); if (!ws) continue; this.ws = ws; this.slot = n; this.base = base; ws.onmessage = (e) => this.got(e); ws.onclose = () => this.onDown?.(); this.beat = setInterval(() => ws.readyState === 1 && ws.send('{"type":"HEARTBEAT"}'), 5000); this.greet = () => { for (let i = 0; i < MAX_PLAYERS; i++) if (i !== n) this.put(`${base}-${i}`, { k: 'hello', id: this.id, name }); }; setTimeout(this.greet, 20); return { id: this.id, room: mode === 'public' ? null : room, now: null, ice: iceServers(this.turn ? { username: TURN_USERNAME, credential: this.turn } : null), relay: !!this.turn, policy: 'all', peers: [] }; } } throw new Error(mode === 'public' ? 'Every island is full.' : 'That room is full.');
  }
  put(dst, payload) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type: 'OFFER', dst, payload })); }
  got(e) { let m; try { m = JSON.parse(e.data); } catch { return; } const p = m.payload; if (m.type !== 'OFFER' || !p || typeof p.id !== 'string') return; const id = p.id.slice(0, 16); this.addr.set(id, m.src); if (p.k === 'hello') this.onHello?.(id, String(p.name || '').slice(0, 20)); else if (p.k === 'sig') this.onSig?.(id, p.d); }
  send(to, d) { const a = this.addr.get(to); if (a) this.put(a, { k: 'sig', id: this.id, d }); }
  close() { clearInterval(this.beat); if (this.ws) { this.ws.onclose = null; this.ws.close(); } }
}

export class Mesh {
  constructor(h) { this.h = h; this.links = new Map(); this.on = false; }
  /** Finds out which service is available and enters an island. */
  async join(o) {
    if (typeof RTCPeerConnection === 'undefined') throw new Error('This browser can’t connect to other players.'); let sig = null; if (SERVER) sig = new Own(SERVER); else { let own = false; try { const r = await Promise.race([fetch('api/status', { cache: 'no-store' }), late(5000, 'x')]); own = r.ok && (await r.json()).game === 'heat-island'; } catch { /* plain hosting */ } sig = own ? new Own(new URL('ws', location.href.split(/[?#]/)[0]).href.replace(/^http/, 'ws')) : new Broker(o.broker || BROKER, o.turn); }
    const w = await sig.open(o); this.sig = sig; this.id = w.id; this.room = w.room; this.relay = w.relay; this.conf = { iceServers: w.relay || !o.turn ? w.ice : iceServers({ username: TURN_USERNAME, credential: o.turn }), iceTransportPolicy: w.policy === 'relay' ? 'relay' : 'all', bundlePolicy: 'max-bundle' }; this.on = true; sig.onHello = (id, name) => { if (id !== this.id && !this.links.has(id) && this.links.size < MAX_PLAYERS - 1) this.link(id, true, name); }; sig.onSig = (id, d) => this.signal(id, d); sig.onGone = (id) => { const L = this.links.get(id); if (L && !L.ready) this.cut(id); else if (L) setTimeout(() => { if (this.links.get(id) === L && performance.now() - L.heard > 1900) this.cut(id); }, 3600); }; clearInterval(this.pulse); this.pulse = setInterval(() => this.beat(performance.now()), 1500); sig.onDown = () => this.h.down?.(); return w;
  }
  /** Regular signs of life, also while the tab is hidden. Whoever stays silent has gone. */
  beat(now) { const slept = now - (this.beatT || now) > 5000; this.beatT = now; const d = new DataView(new ArrayBuffer(5)); d.setUint8(0, 9); d.setUint32(1, now >>> 0, true); for (const L of [...this.links.values()]) { if (!L.ready) continue; if (slept) L.heard = now; if (now - L.heard > 12000) this.cut(L.id); else this.fast(L, d.buffer); } }
  link(id, first, name) {
    const pc = new RTCPeerConnection(this.conf), L = { id, name, pc, first, ready: false, q: [], born: performance.now() }; this.links.set(id, L); L.fast = pc.createDataChannel('s', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }); L.safe = pc.createDataChannel('r', { negotiated: true, id: 1, ordered: true }); L.fast.binaryType = L.safe.binaryType = 'arraybuffer';
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send(id, { c: e.candidate.toJSON() }); }; const up = () => { if (L.ready || L.fast.readyState !== 'open' || L.safe.readyState !== 'open') return; L.ready = true; L.heard = performance.now(); clearTimeout(L.t); this.h.up(L); this.route(L); }; L.fast.onopen = L.safe.onopen = up; L.safe.onclose = () => this.cut(id); L.safe.onmessage = (e) => { L.heard = performance.now(); if (typeof e.data !== 'string' || e.data.length > 60000) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object') this.h.msg(L, m); }; L.fast.onmessage = (e) => { L.heard = performance.now(); if (e.data instanceof ArrayBuffer) this.h.raw(L, e.data); };
    pc.onconnectionstatechange = () => { const s = pc.connectionState; if (s === 'failed') { if (first && !L.again) { L.again = true; this.offer(L, true); } else if (!first && !L.again) L.again = true; else this.cut(id); } else if (s === 'closed') this.cut(id); else if (s === 'connected') { L.again = false; if (L.ready) this.route(L); } }; L.t = setTimeout(() => { if (!L.ready) { this.h.miss?.(L); this.cut(id); } }, 28000); if (first) this.offer(L); return L;
  }
  async offer(L, restart) { try { await L.pc.setLocalDescription(await L.pc.createOffer({ iceRestart: !!restart })); this.sig.send(L.id, { s: L.pc.localDescription.toJSON ? L.pc.localDescription.toJSON() : L.pc.localDescription, name: this.h.name() }); } catch { this.cut(L.id); } }
  async signal(id, d) {
    if (!d || typeof d !== 'object') return; let L = this.links.get(id); try { if (d.s) { if (d.s.type === 'offer') { if (L && L.first && !L.ready && this.id < id) return; if (L && L.first) { this.cut(id, true); L = null; } if (!L) { if (this.links.size >= MAX_PLAYERS - 1) return; L = this.link(id, false, String(d.name || '').slice(0, 20)); } await L.pc.setRemoteDescription(d.s); await L.pc.setLocalDescription(await L.pc.createAnswer()); this.sig.send(id, { s: { type: L.pc.localDescription.type, sdp: L.pc.localDescription.sdp } }); } else if (L) await L.pc.setRemoteDescription(d.s); for (const c of L?.q.splice(0) || []) await L.pc.addIceCandidate(c).catch(() => {}); } else if (d.c && L) { if (L.pc.remoteDescription) await L.pc.addIceCandidate(d.c).catch(() => {}); else L.q.push(d.c); } } catch (e) { console.warn('signal', e.message); }
  }
  /** Notes whether a link runs directly or through the relay. */
  async route(L) { try { const S = await L.pc.getStats(); let pair = null; S.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = S.get(r.selectedCandidatePairId); }); if (!pair) S.forEach((r) => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; }); if (pair) { L.relay = [pair.localCandidateId, pair.remoteCandidateId].some((k) => S.get(k)?.candidateType === 'relay'); } } catch { /* stats are optional */ } }
  safe(L, m) { if (L.safe.readyState === 'open') { try { L.safe.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* closing */ } } }
  fast(L, b) { if (L.fast.readyState === 'open' && L.fast.bufferedAmount < 65536) { try { L.fast.send(b); } catch { /* closing */ } } }
  cut(id, quiet) { const L = this.links.get(id); if (!L) return; this.links.delete(id); clearTimeout(L.t); const was = L.ready; L.ready = false; L.pc.onconnectionstatechange = L.safe.onclose = null; try { L.pc.close(); } catch { /* already gone */ } if (was && !quiet) this.h.lost(L); }
  leave() { this.on = false; clearInterval(this.pulse); for (const id of [...this.links.keys()]) this.cut(id); this.sig?.close(); this.sig = null; }
}
