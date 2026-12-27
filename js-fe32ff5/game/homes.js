// Other people's houses. Pick the lock quietly or go in through the window. Some have
// an alarm that starts counting, and somebody may be asleep, or sitting right there.
// Nobody outside knows a thing until a neighbour, the alarm or the owner calls.
import * as THREE from 'three';
import { clamp, damp, hash2, rand2 } from '../core/util.js';
import { makeBox, addBox, removeBox, raycast } from '../world/collide.js';
import { indoors } from '../render/materials.js';
import { SAY } from './peds.js';
import { inside, lz } from './rooms.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)];
/** Seconds between the first beep and the bell. */
export const COUNT = 28;
Object.assign(SAY, {
  'home sleep': ['Zzz… five more minutes…', 'Zzz… sell the boat, Linda…', 'Mmmh… no, officer… zzz…', 'Zzz… it was like that when I got here…'],
  'home stir': ['…hm? Is that the cat?', '…we don’t have a cat.', 'Who’s there? If it’s ghosts, I’m not in.'],
  'home wake': ['HEY! What are you doing in my house?!', 'Who ARE you?!', 'Is that my television?!', 'We have a doorbell, you know!'],
  'home brave': ['Wrong house, pal!', 'I’ve been waiting my whole life for this!', 'Get off my rug!'], 'home phone': ['I’m calling the police!', 'Hello? Police? Yes. Yes, again.', 'They’re still here! Come quickly! And bring milk!'],
  'home cower': ['Take what you want! Just not the cat!', 'I’m not here. Nobody is here. This is a very quiet lamp.', 'I didn’t see anything! I don’t even have my glasses on!'],
  'home hands': ['Okay! The jewellery is in the bedroom!', 'Take the guitar. PLEASE take the guitar.', 'Mind the plants! Take anything but the plants!'], 'home bell': ['Whatever it is, I already have two!', 'We gave at the office!', 'Nobody’s home! …Wait.', 'If it’s about the lawn, I know!'],
});

export class Homes {
  constructor(V) { this.V = V; this.g = V.g; }
  late() { const h = this.g.sky.hour; return h < 6.5 || h > 22.3; }
  cast(r, add) { const n = Math.floor(this.g.time / 900), k = rand2(r.id, n, 23), kind = (i) => ['city', 'suit', 'worker', 'tourist'][hash2(r.id, i, 9) % 4]; if (this.late()) { const m = k < 0.2 ? 0 : k < 0.6 ? 1 : 2; for (let i = 0; i < m; i++) add('z' + i, 'sleeper', r.beds[i], kind(i)); } else { const m = k < 0.52 ? 0 : k < 0.84 ? 1 : 2; for (let i = 0; i < m; i++) add('w' + i, 'resident', r.folk[(n + i) % r.folk.length], kind(i)); } }
  /** A panelled door on its hinge. */
  leaf(r, L) {
    const g = this.g, P = new THREE.Group(), M = (c, o = {}) => indoors(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.05, ...o })), add = (geo, m, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; P.add(q); }, w = L.w - 0.06, h = L.h - 0.05; add(new THREE.BoxGeometry(w, h, 0.055), M(L.col), w / 2, h / 2, 0);
    for (const [y, k] of [[0.55, 0.62], [1.5, 0.8]]) for (const s of [-1, 1]) add(new THREE.BoxGeometry(w * 0.68, k, 0.012), M(new THREE.Color(L.col).multiplyScalar(0.72)), w / 2, y, s * 0.032); for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.035, 10, 8), M('#d9a441', { metalness: 0.7, roughness: 0.3 }), w - 0.09, 1.02, s * 0.065); add(new THREE.BoxGeometry(0.2, 0.035, 0.01), M('#d9a441', { metalness: 0.7, roughness: 0.3 }), w / 2, 0.98, 0.035);
    const c = Math.cos(L.yaw), s = Math.sin(L.yaw); P.position.set(L.x - c * w / 2, L.y + 0.01, L.z + s * w / 2); P.rotation.y = L.yaw; g.scene.add(P); return P;
  }
  /** The front door, and blankets for whoever is in bed. */
  furnish(r) {
    const L = r.lock; r.leaf = this.leaf(r, L); r.parts.push(r.leaf); r.sw = this.V.st(r.id).dn ? 1 : 0; if (!this.V.st(r.id).dn) { r.col = makeBox(L.x, L.z, -L.yaw, L.w / 2, 0.05, L.y - 0.1, L.y + L.h, 'wood'); addBox(r.col); } r.nav = null;
    r.men.forEach((q) => { if (q.job !== 'sleeper') return; const b = q.at, sx = Math.sin(b.yaw), cz = Math.cos(b.yaw), m = this.V.mesh(r, new THREE.BoxGeometry(0.72, 0.2, 1.28, 6, 2, 8), pick(['#8a5a6a', '#4f6b85', '#6a7a4a']), b.x + sx * 0.32, b.y + 0.1, b.z + cz * 0.32, b.yaw, { metalness: 0, roughness: 0.95 }), p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.05) p.setY(i, 0.04 + 0.1 * Math.cos(p.getX(i) * 3.6) + 0.015 * Math.sin(p.getZ(i) * 9 + i)); m.geometry.computeVertexNormals(); q.rug = m; });
  }
  opened(r, fx) { if (r.col) { removeBox(r.col); r.col = null; } r.nav = null; if (fx) this.g.sfx?.('doorOpen', r.lock); }
  awake(r) { return !!(this.V.st(r.id).cm & 1); }
  wake(r, by) { if (this.awake(r)) return; this.V.set(r, 'cm', 1); if (by) this.V.claim(r); }
  /** A sudden noise. k: 1 wakes everybody. */
  bang(r, k, by) { r.noise = Math.min(1, (r.noise || 0) + k); r.heardT = this.g.time; if (r.noise >= 1) this.wake(r, by); }
  /** The first step inside, and everything forced open: from now on there is something to report. */
  enter(r, at) { const g = this.g, H = g.heat; r.guiltT = g.time; if (r.crime && (r.crime.done || H?.open(r.crime))) { r.crime.t = g.time; return; } r.crime = H?.crime('break', { at: at || r }) || null; }
  /** Glass, in the middle of the night. */
  smash(r, by) { this.bang(r, 0.72, by); if (by === this.g.player && !inside(r, by.p, 0) && Math.hypot(by.v.x, by.v.z) < 5) this.g.hud?.tip('window', '[jump] climbs in through the window. Next time, run and jump straight through it.'); if (by === this.g.player) this.enter(r, { x: by.p.x, y: by.p.y, z: by.p.z }); }

  tick(r, dt) {
    const g = this.g, V = this.V, S = V.st(r.id), p = g.player, L = r.lock; if (r.leaf) { r.sw = damp(r.sw, S.dn ? 1 : 0, 4, dt); r.leaf.rotation.y = L.yaw + r.sw * 1.75; } if (S.dn && r.col) this.opened(r);
    // who is in there, and how much of a racket are they making?
    const mine = p && !p.dead && inside(r, p.p, 0); let n = 0; for (const P of V.players()) { if (P.dead || P.veh || !inside(r, P.p, 0.1)) continue; const sp = Math.hypot(P.v.x, P.v.z); n += P.crouch ? 0 : sp > 6 ? 0.46 : sp > 3.2 ? 0.115 : 0; if (P.air > 0.2) n += 0.2; }
    if (!this.awake(r)) { r.noise = clamp((r.noise || 0) + (n - 0.045) * dt, 0, 1); if (r.noise >= 1) this.wake(r, p); if (mine && r.noise > 0.5 && !r.hinted) { r.hinted = true; const q = r.men.find((m) => m.a && m.job === 'sleeper'); if (q) g.peds.say(q.a, 'home stir'); } }
    if (mine) { if (!r.entered) { r.entered = true; V.claim(r); if (r.men.some((q) => q.job === 'sleeper')) g.hud?.tip('home', 'Somebody is asleep in here. Crouch to stay quiet: running, jumping and breaking things wakes them up.'); } this.enter(r); }
    // the box on the wall wants a number
    if (r.alarmed && !S.sh && !S.al && (r.beep > 0 || mine)) { const was = Math.floor((r.beep || 0) * (r.beep > COUNT * 0.6 ? 2 : 1)); if (!r.beep) g.hud?.tip('beep', 'That beeping is a burglar alarm. Cut the box in the hall before its ring is full, or be gone.'); r.beep = (r.beep || 0) + dt; if (Math.floor(r.beep * (r.beep > COUNT * 0.6 ? 2 : 1)) !== was) g.sfx?.('beep', { x: r.panel.p[0], y: r.panel.p[1], z: r.panel.p[2] }); if (r.beep > COUNT) { V.start(r, p); V.alarm(r); this.wake(r, p); } }
  }
  /** Signs over sleepers, alarm boxes and people on the phone. */
  signs(r, L) { const g = this.g, S = this.V.st(r.id), p = g.player; if (!p || r.d > 30) return; if (r.beep > 0 && !S.sh && !S.al) L.push({ x: r.panel.p[0], y: r.panel.p[1], z: r.panel.p[2], h: 0.32, icon: 'bell', col: '#d81e4e', k: r.beep / COUNT }); if (!inside(r, p.p, 1.5)) return; for (const q of r.men) { const a = q.a; if (!a || a.dead) continue; if (q.job === 'sleeper' && !this.awake(r)) L.push({ x: a.p.x, y: a.p.y, z: a.p.z, h: 0.95, icon: 'zzz', col: '#6a55d8', k: r.noise || 0, who: a }); else if (a.ai?.call > 0 && !a.ai.called) L.push({ x: a.p.x, y: a.p.y, z: a.p.z, h: 2.2, icon: 'phone', col: '#e2571e', k: a.ai.call, who: a }); } }

  // ---------------------------------------------------------------- the people who live there
  think(a, r, q, dt) {
    const g = this.g, V = this.V, m = a.ai, now = g.time, b = r.rob; if (q.job === 'sleeper' && !m.up) { if (!this.awake(r) && !b) { a.wx = a.wz = 0; a.emote = 'sleep'; a.yaw = q.at.yaw; if (R() < dt * 0.05) g.peds.say(a, 'home sleep'); return; } m.up = true; m.t = rr(0.2, 0.9); }
    if (m.t0 === undefined && q.job === 'sleeper') { m.t0 = now + rr(0.3, 1.2); } if (m.t0 > now) { a.wx = a.wz = 0; a.emote = 'sleep'; return; } if (q.job === 'sleeper' && !m.out) { m.out = true; const u = r.up[r.beds.indexOf(q.at)] || r.up[0]; a.p.set(u.x, u.y + 0.02, u.z); a.v.set(0, 0, 0); a.yaw = u.yaw; a.emote = null; if (q.rug) q.rug.visible = false; }
    if (m.gun) return V.shootOut(a, r, q, dt); const by = m.by && !m.by.gone && !m.by.dead ? m.by : b?.by; if (now - (m.aim ?? -99) < 0.5) m.press = now; if (!m.alert && !b) return this.quiet(a, r, q, dt); if (!by || by.dead || by.gone) return this.quiet(a, r, q, dt); m.alert = true;
    if (!m.n) { m.n = now + rr(0.5, 1.2); g.peds.say(a, 'home wake'); } if (now < m.n) return V.stand(a, by, dt, null); if (!m.plan) { const k = R(); m.plan = k < 0.3 ? 'gun' : k < 0.86 ? 'phone' : 'cower'; if (now - (m.press ?? -99) < 0.6 && m.plan === 'gun' && R() < 0.6) m.plan = 'phone'; g.peds.say(a, m.plan === 'gun' ? 'home brave' : m.plan === 'phone' ? 'home phone' : 'home cower'); }
    if (now - (m.press ?? -99) < 5) { if (!m.beg) { m.beg = true; g.peds.say(a, 'home hands'); } return V.stand(a, by, dt, 'hands'); } if (m.plan === 'gun') { m.gun = true; a.pack = 'samovar'; return; } if (m.plan === 'cower') return V.stand(a, null, dt, 'cower');
    // away from the stranger, then the phone
    if (!m.den) { let bd = -1; m.den = a.p.clone(); for (const h of [...r.hide, ...r.folk]) { const d = Math.hypot(h.x - by.p.x, h.z - by.p.z) - Math.hypot(h.x - a.p.x, h.z - a.p.z) * 0.6; if (d > bd) { bd = d; m.den = h; } } m.walk = now + 5; } if (now < m.walk && !V.go(a, m.den.x, m.den.z, 4.2, dt, 0.5)) return; V.stand(a, null, dt, 'phone'); if (m.called) { a.emote = 'cower'; return; } m.call = (m.call || 0) + dt / 6.5; if (m.call >= 1) { m.called = true; V.snitch(r, by, 'call'); }
  }
  /** Minding their own business until they see or hear somebody. */
  quiet(a, r, q, dt) {
    const g = this.g, V = this.V, m = a.ai; m.t = (m.t ?? rr(6, 16)) - dt; const P = m.at || (q.job === 'sleeper' ? r.folk[0] : q.at); if (V.go(a, P.x, P.z, 1.3, dt, 0.4)) { a.face(P.yaw, 5, dt); a.emote = m.pose || null; if (m.t < 0) { m.t = rr(9, 24); m.at = pick(r.folk); m.pose = R() < 0.3 ? 'phone' : null; } }
    let see = 0, who = null; for (const p of V.players()) { if (p.dead || p.veh || !inside(r, p.p, 0)) continue; const dx = p.p.x - a.p.x, dz = p.p.z - a.p.z, d = Math.hypot(dx, dz), f = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - a.yaw), Math.cos(Math.atan2(dx, dz) - a.yaw))), sp = Math.hypot(p.v.x, p.v.z); if (!p.crouch && sp > 3 && d < (sp > 6 ? 9 : 4.5)) { see = Math.max(see, sp > 6 ? 1.6 : 0.8); who = p; } else if (!p.crouch && d < 2.6) { see = Math.max(see, 0.75); who = p; } if (d > 12 || f > 1.35) continue; const l = Math.hypot(d, 0.2) || 1, y0 = a.p.y + 1.6, dy = p.p.y + (p.crouch ? 0.7 : 1.3) - y0; if (raycast(a.p.x, y0, a.p.z, dx / l, dy / l, dz / l, l - 0.5, true)) continue; const k = d < 3 ? 4 : p.crouch ? 1 : 2; if (k > see) { see = k; who = p; } }
    m.see = clamp((m.see || 0) + (see ? see * 0.9 : -0.5) * dt, 0, 1); if (m.see >= 1) { m.alert = true; m.by = who; m.plan = null; m.n = 0; V.start(r, who); }
  }

  // ---------------------------------------------------------------- the door
  offers(r, p, add) {
    const g = this.g, V = this.V, S = V.st(r.id), L = r.lock, soft = (o, f) => { if (o) o.begin = f || (() => {}); return o; }, out = lz(r, p.p.x, p.p.z) > r.b - 0.05;
    if (!S.dn) { if (out) { const o = soft(add('lock', L.s, 1.25, '[use] Ring the bell · hold to pick the lock', 5.2, () => { V.set(r, 'dn', 1); g.sfx?.('unlock', p.p); this.enter(r, { x: p.p.x, y: p.p.y, z: p.p.z }); })); if (o) o.tap = () => this.ring(r); } else add('in', L.i, 1.0, '[use] Open the front door', 0, () => { V.set(r, 'dn', 1); }); }
    if (r.beep > 0 && !S.sh && !S.al) soft(add('panel', r.panel.s, 1.05, 'Hold [use] to cut the alarm', 2.6, () => { V.set(r, 'sh', 1); g.sfx?.('zap', p.p); g.fx.sparks(...r.panel.p, 10); }, 0.5));
  }
  ring(r) { const g = this.g; if ((r.bellT || 0) > g.time) return; r.bellT = g.time + 2.2; g.sfx?.('chime', r.lock); const L = r.men.filter((q) => q.a && !q.a.dead), up = L.find((q) => q.job === 'resident' || this.awake(r)); if (up) setTimeout(() => g.hud?.note(`Through the door: “${pick(SAY['home bell'])}”`, 'home'), 900); else { this.bang(r, 0.3); setTimeout(() => g.hud?.note(this.late() ? 'Nobody comes to the door. Did you hear snoring?' : 'Nobody comes to the door.', 'home'), 1200); } }
}
