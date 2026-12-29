// Talking to the players around you. Your voice goes straight to the browsers of
// whoever stands near you and to nobody else: the further away, the quieter, and
// past fifty meters nothing is sent at all. The microphone is asked for when the
// button is used for the first time, and whenever it is open a sign on the screen
// says so. A phone call goes the same way, only that the distance doesn't matter and
// that it sounds like a telephone.
import * as THREE from 'three';
import { clamp, smooth } from '../core/util.js';
import { raycast } from '../world/collide.js';

/** Meters: how far a voice carries, and how far off somebody has to be before it stops being sent. */
export const EAR = 45, FAR = 53;
const A = new THREE.Vector3(), B = new THREE.Vector3(), DBL = 380, TAP = 320, IDLE = 180000;
/** How loud somebody at a distance is. */
export const fall = (d) => (1 / (1 + Math.pow(d / 13, 1.8))) * (1 - smooth(30, EAR, d));

export class Voice {
  constructor(g) {
    this.g = g; g.voice = this; this.mic = null; this.press = this.locked = this.on = this.asking = false; this.hold = this.lvl = this.near = this.t = this.wallT = 0; this.floor = 0.004; this.tapT = this.downT = -1e9; this.spoke = 0; const S = g.prof.set; S.vc ??= 'push'; S.voice ??= 0.9;
    g.on('ui', (dt) => { try { this.update(dt); } catch (e) { g.fail(e); } }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.hush(); }); addEventListener('pagehide', () => this.drop());
  }
  get mode() { return this.g.prof.set.vc; }
  /** Can the others reach us, and we them? */
  get up() { return !!this.g.net?.on && !!this.g.player && (this.mode !== 'off' || !!this.g.line?.live); }

  // ---------------------------------------------------------------- the microphone
  /** The settings were changed. */
  set(mode) { this.g.prof.set.vc = mode; this.g.prof.save(); this.locked = this.press = false; if (mode === 'off') this.drop(); else if (mode === 'open' && this.g.net?.on) this.ask(); this.g.net?.tell({ t: 'me', vc: mode === 'off' ? 0 : 1 }); this.levels(); }
  /** Asks for the microphone, with a word about what it is for the first time. */
  async ask(call) {
    if (this.mic || this.asking) return; const g = this.g, S = g.prof.set, say = (t) => { g.hud?.note(t, 'mic'); this.locked = this.press = false; }; if (!navigator.mediaDevices?.getUserMedia) return say('This browser can’t use a microphone here.'); this.asking = true; let held = false;
    try {
      let st = ''; try { st = (await navigator.permissions.query({ name: 'microphone' })).state; } catch { st = S.mic ? 'granted' : ''; }
      if (st !== 'granted') { // the browser's own question needs the mouse
        if (st === 'denied') return say('This page isn’t allowed to use the microphone. You can change that next to the address at the top of your browser.'); if (!g.ui.cur) { held = true; g.input.blocked = true; g.input.unlock(); } const T = g.input.mode === 'touch', P = g.input.mode === 'pad';
        if (!(await g.ui.ask(call ? 'Use your microphone?' : 'Talk to players near you?', call ? `You’re on the phone. Your browser will ask for the microphone, so that they can hear you.${this.mode === 'off' ? '' : ` It also lets you talk to players within ${EAR} meters.`}` : `Your browser will ask for the microphone. ${T ? 'Tap the microphone button to open it, tap again to close it.' : P ? 'You can choose in the settings when it is open.' : `Hold ${g.input.name('voice')} to talk, or press it twice to leave the microphone open.`} Only players within ${EAR} meters hear you.`, 'Turn it on', 'Not now'))) { this.locked = this.press = false; return; }
      }
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); if (!this.up) { for (const t of s.getTracks()) t.stop(); return; } S.mic = true; g.prof.save(); this.plug(s);
    } catch (e) { S.mic = false; say(e?.name === 'NotFoundError' ? 'No microphone found.' : e?.name === 'NotReadableError' ? 'Another program is using the microphone.' : 'The microphone stays off: the browser said no.'); } finally { this.asking = false; if (held && !g.ui.cur) g.ui.release(); }
  }
  /** Microphone, a filter against rumble, a short delay so that the gate opens before the first word, and the gate. */
  plug(s) {
    const g = this.g; g.audio?.start(); const c = g.audio?.ctx, raw = s.getAudioTracks()[0], m = (this.mic = { s, raw, track: raw, used: performance.now() }); raw.onended = () => this.drop(); if (!c) return;
    try { m.src = c.createMediaStreamSource(s); const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 90; m.an = c.createAnalyser(); m.an.fftSize = 1024; m.buf = new Float32Array(1024); const d = c.createDelay(0.3); d.delayTime.value = 0.09; m.gate = c.createGain(); m.gate.gain.value = 0; const o = c.createMediaStreamDestination(); m.src.connect(f); f.connect(m.an); f.connect(d); d.connect(m.gate); m.gate.connect(o); m.track = o.stream.getAudioTracks()[0]; m.nodes = [m.src, f, d, m.gate]; } catch (e) { console.warn('voice', e.message); m.gate = m.an = null; m.track = raw; raw.enabled = false; }
  }
  /** Lets go of the microphone. */
  drop() { const m = this.mic; this.mic = null; this.on = false; this.hold = 0; if (!m) return; for (const L of this.links()) this.give(L, null); m.raw.onended = null; for (const n of m.nodes || []) n.disconnect(); for (const t of m.s.getTracks()) t.stop(); }
  /** A phone call is over. */
  rest() { if (this.mode === 'off') this.drop(); this.wasCall = false; }
  hush() { this.locked = this.press = false; this.hold = 0; this.gate(false); for (const L of this.links()) this.give(L, null); }
  *links() { for (const P of this.g.net?.peers.values() || []) yield P.L; }
  give(L, t) { if ((L.vs || null) === t) return; L.vs = t; try { L.tv?.sender.replaceTrack(t)?.catch(() => {}); } catch { /* the link is closing */ } }
  gate(on) { if (on === this.on) return; this.on = on; const m = this.mic; if (!m) return; if (m.gate) m.gate.gain.setTargetAtTime(on ? 1 : 0, this.g.audio.ctx.currentTime, on ? 0.006 : 0.04); else m.raw.enabled = on; }

  // ---------------------------------------------------------------- every frame
  button() {
    const g = this.g, i = g.input, now = performance.now(), touch = i.mode === 'touch', T = g.line, c = T?.cur; if (i.hit('voice') && c) { if (c.ring) T.answer(); else { c.mute = !c.mute; T.rev++; g.sfx?.('click'); if (!c.mute && !this.mic) this.ask(true); } return; } if (i.hit('voice')) {
      if (!g.net?.on) g.hud?.note('There is nobody here to talk to. Play online to meet people.', 'mic'); else if (this.mode === 'off') g.hud?.note('Voice chat is switched off in your settings.', 'mic');
      else { if (this.locked) this.locked = false; else { this.press = true; if (!touch && now - this.tapT < DBL) this.locked = true; } this.tapT = this.downT = now; this.ask(); }
    } if (this.press && !i.held('voice')) { this.press = false; if (touch && now - this.downT < TAP && !this.locked) this.locked = true; }
  }
  update(dt) {
    this.button(); this.t += dt; if (this.t < 0.04) return; dt = this.t; this.t = 0; const g = this.g, m = this.mic, now = performance.now(), c = g.audio?.ctx; if (!this.up) { if (m && (!g.net?.on || this.mode === 'off')) this.drop(); this.near = 0; if (this.locked) this.locked = false; if (g.net?.on) this.listen(dt, c); return; }
    const open = this.locked || this.mode === 'open', call = g.line?.live, tel = !!call && !call.mute; if (tel && !m && !this.asking && !this.wasCall) { this.wasCall = true; this.ask(true); } if (open && !m && !this.asking && !this.tried) { this.tried = true; this.ask(); } if (!open) this.tried = false;
    if (m) { let l = this.press ? 0.05 : 0; if (m.an) { m.an.getFloatTimeDomainData(m.buf); let s = 0; for (const x of m.buf) s += x * x; l = Math.sqrt(s / m.buf.length); this.floor = l < this.floor ? l : Math.min(0.03, this.floor + (l - this.floor) * Math.min(1, dt * 0.12)); } else if (open || tel) l = 0.05; this.lvl += (l - this.lvl) * Math.min(1, dt * 14); if (this.press) this.hold = 0.22; else if ((open || tel) && l > Math.max(0.011, this.floor * 2.4)) this.hold = 0.8; else this.hold -= dt; this.gate(this.hold > 0); if (this.on) { m.used = this.spoke = now; } else if (!open && !call && now - m.used > IDLE) this.drop(); }
    const said = !!this.mic && now - this.spoke < 2500, live = said && (this.press || open || (this.on && !call)); let n = 0; for (const P of g.net.peers.values()) { const d = P.a && P.vc ? this.dist(P.a) : 1e9; if (d < EAR) n++; this.give(P.L, (said && tel && g.line.hears(P.id)) || (live && d < (P.L.vs ? FAR : EAR)) ? this.mic.track : null); } this.near = n; if (n && this.g.input.mode !== 'pad') g.hud?.tip('voice', g.input.mode === 'touch' ? 'A player is near you. Tap [voice] to open your microphone, and again to close it.' : 'A player is near you. Hold [voice] to talk to whoever stands close, or press it twice to leave your microphone open.');
    this.listen(dt, c);
  }
  dist(a) { a.head(A); this.g.player.head(B); return A.distanceTo(B); }

  // ---------------------------------------------------------------- hearing the others
  /** Their sound arrived, or the way for it. */
  heard(L, track) { L.track = track; }
  /** The way from a link to the loudspeakers: muffling, loudness, direction. Browsers only fill a stream that also plays somewhere, hence the silent player. */
  ear(L, c) {
    if (L.ear || !L.track || !c) return L.ear; const s = new MediaStream([L.track]), el = new globalThis.Audio(); el.muted = true; el.srcObject = s; el.play?.().catch(() => {}); if (!this.bus) { this.bus = c.createGain(); this.bus.connect(this.g.audio.lim); this.levels(); }
    const src = c.createMediaStreamSource(s), an = c.createAnalyser(), lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), gn = c.createGain(), pan = c.createStereoPanner(); an.fftSize = 1024; lp.type = 'lowpass'; lp.frequency.value = 16000; hp.type = 'highpass'; hp.frequency.value = 10; gn.gain.value = 0; src.connect(an); src.connect(lp); lp.connect(hp); hp.connect(gn); gn.connect(pan); pan.connect(this.bus); return (L.ear = { el, src, an, lp, hp, gn, pan, buf: new Float32Array(1024), lvl: 0, wall: false });
  }
  shut(L) { const x = L.ear; L.ear = L.track = null; if (!x) return; x.src.disconnect(); x.pan.disconnect(); x.el.srcObject = null; }
  levels() { if (this.bus) this.bus.gain.setTargetAtTime((this.g.prof.set.voice ?? 0.9) ** 1.5 * 1.9, this.g.audio.ctx.currentTime, 0.05); }
  listen(dt, c) {
    const g = this.g, me = g.player, N = g.net, off = this.mode === 'off' || !me, T = g.line, call = me && T?.live, hear = (x) => { x.an.getFloatTimeDomainData(x.buf); let s = 0; for (const y of x.buf) s += y * y; const l = Math.sqrt(s / x.buf.length); x.lvl += (l - x.lvl) * Math.min(1, dt * (l > x.lvl ? 22 : 7)); return x.lvl > 0.006; }; let loud = 0; this.wallT -= dt; const look = this.wallT <= 0; if (look) this.wallT = 0.25;
    for (const P of N.peers.values()) {
      const L = P.L, a = P.a, x = this.ear(L, c); if (!x) continue; let vol = 0, pan = 0, cut = 15000, low = 10; const d = a && !off && !N.mutes.has(P.id) ? this.dist(a) : 1e9;
      if (call && d > 9 && T.hears(P.id) && !N.mutes.has(P.id)) { vol = 1; cut = 3300; low = 330; if (hear(x)) loud = 1; } // on the phone
      else if (d < EAR) {
        const v = a.veh, mine = v && v === me.veh; if (mine) vol = 1; else { // walls and closed cars take the edge off
          vol = fall(d); if (look) { B.sub(A); const l = B.length(); x.wall = l > 1.2 && !!raycast(A.x, A.y, A.z, B.x / l, B.y / l, B.z / l, l - 0.7, true); } cut = 15000 * Math.exp(-d / 70); if (x.wall) { vol *= 0.5; cut = Math.min(cut, 950); } const box = (v && !v.M.open ? 1 : 0) + (me.veh && !me.veh.M.open ? 1 : 0); if (box) { vol *= 0.75 ** box; cut = Math.min(cut, box > 1 ? 1500 : 2600); }
          a.head(A); const e = g.cam.matrixWorld.elements, q = A.sub(g.camPos), l = q.length() || 1; pan = clamp((q.x * e[0] + q.y * e[1] + q.z * e[2]) / l, -1, 1) * 0.75 * smooth(0.5, 3, d); }
        if (hear(x)) loud = Math.max(loud, vol);
      } else x.lvl = 0;
      const t = c.currentTime; x.gn.gain.setTargetAtTime(vol, t, 0.06); x.lp.frequency.setTargetAtTime(cut, t, 0.08); x.hp.frequency.setTargetAtTime(low, t, 0.08); x.pan.pan.setTargetAtTime(pan, t, 0.08); if (a) { a.talk = x.lvl; a.human.chat = clamp(x.lvl * 9, 0, 1); }
    }
    // the music steps back while somebody close is speaking
    const h = loud > 0.15 || call ? 0.4 : 1; if (h === 1 && this.hushT > 0) this.hushT -= dt; else { if (h < 1) this.hushT = 1.2; if (g.audio && (g.audio.hushed ?? 1) !== h) { g.audio.hushed = h; g.audio.levels(); } } if (me) me.human.chat = this.on ? clamp(this.lvl * 9, 0, 1) : 0;
  }
  /** What the sign on the screen says: nothing, or whether you can be heard and by how many. */
  sign() { if (!this.up || (this.g.line?.live && !this.locked && this.mode !== 'open')) return ''; if (this.asking) return 'wait|Waiting for your microphone'; if (!this.mic) return ''; const n = this.near; if (this.on) return `on|${n ? (n > 1 ? `${n} players can hear you` : 'One player can hear you') : 'Nobody is close enough to hear you'}`; return this.locked || this.mode === 'open' ? 'open|Microphone open' : ''; }
}
