// Life behind the shop doors: staff, customers, hold-ups, safes and vaults, and
// the money you still have to get away with. None of it is a mission. Whatever you
// do in a room, the people in it answer. The police only hear about it when a camera
// sees you, somebody reaches the alarm button or a customer gets out and phones.
import * as THREE from 'three';
import { clamp, damp, rand2, hash2, fmtMoney, smooth } from '../core/util.js';
import { makeBox, addBox, removeBox, raycast } from '../world/collide.js';
import { PROPS } from '../world/props.js';
import { pois } from '../world/pois.js';
import { GUN, GLIST, AMMO } from '../data/guns.js';
import { fight, walkTo, NAV } from './npc.js';
import { SAY } from './peds.js';
import { inside, path, via, lx, lz, wx, wz } from './rooms.js';
import { G as U, indoors } from '../render/materials.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)], V3 = THREE.Vector3, A = new V3(), flat = (p, q) => Math.hypot(p[0] - q.x, p[2] - q.z);
/** What each kind of place holds and how its people take a gun in the face.
 *  bell: seconds until whoever watches the cameras has noticed. brave: how often the one behind the counter fights back. */
const SHOP = { who: 'clerk', crowd: ['city', 'tourist', 'worker', 'beach'], till: [180, 460], safe: [900, 1900], brave: 0.1, gun: 'samovar', bell: [11, 19], crime: 'rob', slow: 5.2 };
const KIND = {
  store: SHOP, gas: SHOP, guns: { ...SHOP, who: 'worker', crowd: ['gang', 'farmer', 'city'], till: [300, 850], safe: [2400, 4300], brave: 0.7, gun: 'barnstorm-12', bell: [10, 16] }, clothes: { ...SHOP, who: 'city', crowd: ['tourist', 'city', 'beach'], till: [260, 720], safe: [1500, 2900], brave: 0.03 },
  mods: { ...SHOP, who: 'worker', crowd: ['city'], till: [260, 680], safe: [1800, 3300], brave: 0.3, gun: 'deacon-45' }, spray: { ...SHOP, who: 'worker', crowd: ['city'], till: [260, 700], safe: [1900, 3400], brave: 0.25, gun: 'deacon-45' }, cars: { ...SHOP, who: 'suit', crowd: ['suit', 'tourist'], till: [120, 420], safe: [5200, 9400], brave: 0.02, bell: [8, 13] },
  jewel: { ...SHOP, who: 'suit', crowd: ['suit', 'tourist'], till: [400, 950], safe: [3600, 6800], brave: 0.04, bell: [6, 10], crime: 'bank' }, bank: { ...SHOP, who: 'suit', crowd: ['city', 'suit', 'worker', 'tourist'], till: [1500, 3400], brave: 0, bell: [8, 13], crime: 'bank' },
  club: { ...SHOP, crowd: ['city', 'beach', 'tourist'], till: [500, 1150], safe: [3000, 5800], brave: 0.2, gun: 'deacon-45' }, hospital: { ...SHOP, who: 'medic', crowd: ['city', 'tourist'], brave: 0, calm: true, bell: [4, 8] }, police: { ...SHOP, who: 'police', crowd: ['city', 'tourist'], calm: true, brave: 1, gun: 'deacon-45', bell: [0.4, 1] },
};
Object.assign(SAY, {
  hello: ['Welcome in. Mind the wet floor.', 'You break it, you bought it.', 'We take cash, card and compliments.', 'Shout if you need anything. I’ll be here. Always.'],
  'hello store': ['Morning! Fridges are on the left.', 'Welcome to Nite Owl. We never close. I never sleep.', 'The hot dogs are older than they look.', 'Two for one on everything we can’t sell.'], 'hello gas': ['Pump number two sticks. So does the floor.', 'Restroom key is on the hubcap.', 'No smoking. I mean it. Look at the ceiling.'],
  'hello guns': ['Looking for something loud?', 'Safety’s on. Yours, not theirs.', 'Everything on the wall works. So does the one under this counter.'], 'hello clothes': ['That shirt says a lot. Let’s get it to stop.', 'Fitting rooms are at the back. Mirrors are kind today.', 'Ooh. We can fix this.'],
  'hello mods': ['Bring it in, we’ll make it louder.', 'If it rolls, we can ruin its warranty.', 'Mind the oil. And the other oil.'], 'hello spray': ['Any colour you like, no questions you don’t.', 'Never seen that car before. See how easy that was?', 'Nice wheels. Whose are they?'],
  'hello cars': ['Kick the tyres. Gently. They’re imported.', 'A test drive? In this economy?', 'You look like a convertible person.', 'Everything here is one careful owner away.'], 'hello jewel': ['Please don’t breathe on the glass.', 'Browsing is free. Everything else isn’t.', 'Do come in. Do wipe your feet.'],
  'hello bank': ['Next, please. Oh, it’s only you.', 'Your money is safe with us. Mostly.', 'Take a number. There is no number.'], 'hello club': ['Drinks at the bar, secrets extra.', 'You’re on the list. There is no list.', 'Coat check’s closed. So is the coat.'],
  'hello hospital': ['Take a seat. Is that yours or someone else’s?', 'If you can shout, you can wait.', 'Name, date of birth, number of bullet holes?'], 'hello police': ['Here to confess? The form is by the door.', 'Lost property is over there. So are the lost people.', 'You look familiar. Poster familiar.'],
  stickup: ['Okay! Okay! It’s the owner’s money anyway!', 'Not again. It’s only Tuesday!', 'I started this job on Monday!', 'Take it! Take the chewing gum too!', 'Please, I have a half-finished sandwich to live for!'],
  safe: ['There’s a safe in the back. I’ll open it!', 'The safe! I know the code! It’s one-two-three-four!', 'You want the safe as well? Fine. FINE.'], empty: ['That’s everything! I swear!', 'We only keep what’s in the drawer!', 'It’s all in the bag. Please go!'], brave: ['Not in MY shop!', 'You picked the wrong counter, pal!', 'I’ve been waiting eleven years for this!'], boss: ['I’ll open the vault! Don’t hurt anyone!', 'I have a pension! Please!', 'The code changes every day. Today it’s my birthday.'],
  crowd: ['I’m just here for milk!', 'I left my wallet at the beach!', 'Is this one of those flash mobs?', 'I knew I should have shopped online!', 'Oh no no no no.'], yield: ['They don’t pay me enough for this.', 'Easy. Easy! It’s not my money.'], guard: ['Drop it! Now!', 'Security! Hands up!', 'Wrong bank, sunshine!'], alarm: ['The alarm! They pressed the alarm!'], siege: ['We know you’re in there!', 'Come out with your hands up. And the money.', 'The building is surrounded. Mostly.', 'Nobody has to get hurt! Except possibly you!'], raid: ['Going in!', 'Go, go, go!', 'Mind the wet floor!'], door: ['RUN!', 'Somebody call the police!'],
});
/** Things that happened in a place, shared by everyone on the island. Masks only ever gain bits until the place resets. */
const FIELDS = { tl: 1, at: 1, cs: 1, cg: 1, lt: 1, gn: 1, gw: 1, sf: 0, vd: 0, dr: 0, dj: 0, dk: 0, al: 0, sh: 0, cm: 1 }, fresh = () => ({ u: 0, tl: 0, at: 0, cs: 0, cg: 0, lt: 0, gn: 0, gw: 0, sf: 0, vd: 0, dr: 0, dj: 0, dk: 0, al: 0, sh: 0, cm: 0 });
/** Where the cameras hang under the ceiling: from left to right (-1 to 1) and from the back wall to the street (0 to 1). */
const CAMS = { store: [[-1, 0]], gas: [[-1, 0]], guns: [[-1, 0]], clothes: [[1, 0]], mods: [[-1, 0]], spray: [[-0.2, 0]], cars: [[-1, 0], [1, 1]], jewel: [[-1, 0], [1, 1]], bank: [[-1, 0.376], [1, 1], [0.6, 0]], club: [[-1, 0], [-1, 1]], hospital: [[-1, 0], [1, 0]], police: [[-1, 1]] };
const NEAR = 62, FAR = 92, DRILL = 46;

export class Venues {
  constructor(g) {
    this.g = g; g.venues = this; this.hot = []; this.state = new Map(); this.here = null; this.scanT = 0; this.bag = 0; this.bagT = 0; this.runT = -99; this.items = new Map(); this.nk = 0; this.bells = []; this.drills = []; this.mat = null; NAV.via = (a, x, z) => (this.hot.length ? via(this.hot, a, x, z) : null); const me = (a) => a && a === g.player;
    g.on('shot', (a, W, mz, ends) => { if (!a || a.ai?.room !== undefined) return; for (const r of this.hot) { if (r.d > 60) break; const hit = ends.some((e) => inside(r, e, 0.4)); if (me(a) && hit && r.cams) for (const e of ends) this.lens(r, mz, e); if (inside(r, a.p, 1) || hit) this.loud(r, a, W.silent); } });
    g.on('hurtBy', (a, by) => { const r = this.of(a); if (!r || a.dead) return; if (by?.kind === 'player') { this.start(r, by); if (a.ai) { a.ai.hit = g.time; a.ai.by = by; } } });
    g.on('death', (a, by) => { const r = this.of(a), q = r?.men.find((m) => m.uid === a.uid); if (q && a.mode !== 'remote') { this.set(r, 'gn', q.bit); q.a = null; a.ai = { mode: 'x', fixed: false }; g.peds.list.add(a); } if (r && by?.kind === 'player') this.start(r, by); if (me(a) && this.bag > 0) { const n = this.bag; this.bag = 0; g.hud?.note(`The <b>${fmtMoney(n)}</b> you were carrying is gone.`, 'bag'); } });
    g.on('busted', () => { if (this.bag > 0) g.hud?.note(`The police took the <b>${fmtMoney(this.bag)}</b> you were carrying.`, 'police'); this.bag = 0; });
    g.on('blast', (x, y, z, d, rad, by) => { if (!me(by)) return; for (const r of this.hot) if (r.d < 70 && inside(r, { x, y, z }, 2)) this.blown(r, x, y, z, by); });
    g.on('broke', (c, v, V, type, by) => { if (c.loot && me(by)) { this.set(c.loot.r, 'cs', 1 << c.loot.k); this.start(c.loot.r, by); this.loud(c.loot.r, by, true); this.wired(c.loot.r); } else if (type === 'pane' && by?.kind === 'player') for (const r of this.hot) if (r.d < 40 && r.panes?.includes(c)) { this.start(r, by); this.loud(r, by); this.wired(r); } });
    g.on('unpark', (v) => { if (v.spot?.cls !== 'show' || !me(v.driver)) return; const r = this.hot.find((q) => q.kind === 'cars' && inside(q, v.p, 0)); if (r) { this.start(r, g.player); this.loud(r, g.player); this.wired(r); } });
  }
  /** The room somebody works or shops in. */
  of(a) { return a.room === undefined ? null : this.hot.find((q) => q.id === a.room) || null; }
  // ---------------------------------------------------------------- what happened where
  st(id) { let S = this.state.get(id); if (!S) this.state.set(id, (S = fresh())); return S; }
  /** Changes something about a place and tells everybody. */
  set(r, k, v, quiet) { const S = this.st(r.id), n = FIELDS[k] ? S[k] | v : v; if (n === S[k] && k !== 'dk') return; S[k] = n; S.u = Math.max(S.u, this.g.time + (r.kind === 'bank' ? 780 : 540)); if (!quiet) this.g.net?.tell({ t: 'vn', i: r.id, k, v: n, u: Math.round(S.u) }); this.show(r); }
  list() { const L = [], t = this.g.time; for (const [i, S] of this.state) if (S.u > t) L.push([i, Math.round(S.u), ...Object.keys(FIELDS).map((k) => S[k])]); return L.slice(0, 120); }
  /** From another player: one change, or everything when we first meet. */
  got(m) { const t = this.g.now(), ok = (x, hi) => (Number.isFinite(+x) ? clamp(+x, 0, hi) : 0), one = (i, u, F) => { i |= 0; if (!pois[i]) return; const S = this.st(i); if (S.u && S.u < t) Object.assign(S, fresh()); S.u = Math.max(S.u, Math.min(ok(u, 1e12), t + 900)); for (const k in F) if (k in FIELDS) S[k] = FIELDS[k] ? S[k] | (ok(F[k], 65535) | 0) : ok(F[k], 1e12); const r = this.hot.find((q) => q.id === i); if (r) this.show(r); }; if (m.l) { const K = Object.keys(FIELDS); for (const e of Array.isArray(m.l) ? m.l.slice(0, 120) : []) if (Array.isArray(e) && e[1] > t) one(e[0], e[1], Object.fromEntries(K.map((k, j) => [k, e[j + 2]]))); } else one(m.i, m.u, { [String(m.k)]: m.v }); }
  /** Makes the room look like its state. */
  show(r) {
    if (!r.on) return; const S = this.st(r.id), W = this.g.world, fx = !r.fresh; (r.loot || []).forEach((l, i) => { if (S.lt >> i & 1 && !l.was) l.was = W.breakProp({ prop: l.prop }); }); (r.cases || []).forEach((c, i) => { if (S.cs >> i & 1 && c.c && !c.c.dead) { const o = W.breakProp(c.c); if (o) { c.c.was = o; if (fx) { this.g.fx.shatter(o); this.g.sfx?.('glass', A.set(...c.p)); } } } if (S.cg >> i & 1 && !c.cover) this.cover(r, c); });
    if (S.vd && !r.open) { r.open = true; r.nav = null; if (r.col) { removeBox(r.col); r.col = null; } if (fx) { this.g.sfx?.('vault', A.set(r.vault.x, r.vault.y + 1.2, r.vault.z)); if (r.guilty) this.charge(r, 'vault'); } if (r.drill) r.drill = null; } if (S.sf && !r.safeOn && r.safe) this.openSafe(r); if (S.al && !r.rang) { r.rang = true; if (fx && r.guilty) this.report(r, 'alarm'); } (r.cams || []).forEach((m, i) => { if (!(S.cm >> i & 1) || m.off) return; m.off = true; if (m.led) m.led.visible = false; if (fx) { this.g.fx.sparks(m.x, m.y, m.z, 16); this.g.sfx?.('zap', A.set(m.x, m.y, m.z)); } });
  }
  /** Everything goes back to normal once enough time has passed. */
  reset(r) { Object.assign(this.st(r.id), fresh()); this.mend(r); this.strip(r); this.furnish(r); }
  /** Glass back in the frames, money back on the shelves. */
  mend(r) { const W = this.g.world; for (const l of r.loot || []) if (l.was) { W.mend(l, l.was); l.was = null; } for (const c of [...(r.cases || []).map((q) => q.c), ...(r.panes || [])]) if (c?.was && c.dead) { W.mend(c, c.was); c.was = null; } r.rang = r.guilty = r.open = r.safeOn = r.met = r.told = false; r.prog = r.nav = r.rob = r.drill = r.crime = r.look = null; r.view = 0; for (const m of r.cams || []) m.off = false; }
  /** The end of a session: nobody remembers anything. */
  clear() { const g = this.g; this.bag = this.bagT = 0; this.items.clear(); for (const r of this.hot) this.close(r); for (const t of g.world?.live.values() || []) for (const r of t.rooms || []) this.mend(r); this.hot = []; this.state.clear(); this.here = null; g.indoor = false; if (g.spray) g.spray.work = null; g.cash?.clear(); }

  // ---------------------------------------------------------------- rooms coming and going
  scan() {
    const g = this.g, c = g.player ? g.player.p : g.camPos, L = []; for (const t of g.world.live.values()) if (t.rooms) for (const r of t.rooms) { r.d = Math.hypot(r.x - c.x, r.z - c.z); if (r.d < 130) L.push(r); } for (const r of this.hot) if (!L.includes(r)) this.close(r); L.sort((a, b) => a.d - b.d); this.hot = L; let left = [10, 16, 26, 34][g.q];
    for (const r of L) { if (!r.on) this.open(r); const S = this.st(r.id); if (S.u && g.time > S.u) { if (this.crowdIn(r)) S.u = g.time + 45; else this.reset(r); } for (const q of r.men) left -= this.keep(r, q, left > 0); }
  }
  open(r) { r.on = true; r.fresh = true; r.men = this.cast(r); if (r.poi) r.poi.room = r; this.furnish(r); this.show(r); r.fresh = false; r.rang = !!this.st(r.id).al; }
  close(r) { r.on = false; if (r.poi?.room === r) r.poi.room = null; for (const q of r.men) if (q.a) this.away(q); this.strip(r); r.men = []; r.rob = r.look = null; if (this.here === r) this.here = null; }
  /** The movable parts: vault door and spray shutter. */
  furnish(r) {
    const g = this.g; r.parts = []; if (r.vault) { const v = r.vault, P = (r.door = new THREE.Group()), m = new THREE.Mesh(PROPS.vaultdoor.hi, this.metal()), side = 1.3; m.castShadow = m.receiveShadow = true; m.position.set(side, 0, 0.05); P.add(m); P.position.set(v.x - Math.cos(v.yaw) * side, v.y + 1.25, v.z + Math.sin(v.yaw) * side); P.rotation.y = v.yaw; g.scene.add(P); r.parts.push(P); r.swing = this.st(r.id).vd ? 1 : 0; r.open = !!this.st(r.id).vd; if (!r.open) { r.col = makeBox(v.x, v.z, -v.yaw, 1.27, 0.16, v.y - 0.1, v.y + 2.6, 'metal'); addBox(r.col); r.nav = null; } }
    if (r.shut) { const s = r.shut, m = (r.shutter = new THREE.Mesh(PROPS.shutter.hi, this.metal())); m.castShadow = true; m.position.set(s.x, s.y + s.h, s.z); m.rotation.y = s.yaw; m.scale.set(s.w, 0.01, 1); m.visible = false; g.scene.add(m); r.parts.push(m); r.shutK = 0; }
    this.hang(r);
  }
  /** The cameras under the ceiling. */
  hang(r) {
    const g = this.g, a = r.a - 0.42, z0 = r.zb + 0.42, z1 = r.b - 0.5; r.cams = (CAMS[r.kind] || []).map(([u, k]) => { const x = u * a, v = z0 + (z1 - z0) * k, m = { x: wx(r, x, v), y: r.y + r.h - 0.42, z: wz(r, x, v), sees: false, t: 0, off: false }; m.home = m.yaw = Math.atan2(r.x + (r.serve ? (r.serve.x - r.x) * 0.5 : 0) - m.x, r.z + (r.serve ? (r.serve.z - r.z) * 0.5 : 0) - m.z); m.pitch = 0.42; return m; });
    const M = (this.camMat ||= [indoors(new THREE.MeshStandardMaterial({ color: '#e6e8e6', roughness: 0.45, metalness: 0.2 })), indoors(new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.3, metalness: 0.5 })), new THREE.MeshBasicMaterial({ color: '#ff1f3c' })]), Q = (this.camGeo ||= [new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8).translate(0, 0.2, 0), new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14).translate(0, 0.38, 0), new THREE.BoxGeometry(0.15, 0.13, 0.36).translate(0, 0, 0.05), new THREE.BoxGeometry(0.19, 0.02, 0.44).translate(0, 0.077, 0.08), new THREE.CylinderGeometry(0.05, 0.055, 0.06, 12).rotateX(Math.PI / 2).translate(0, -0.005, 0.25), new THREE.SphereGeometry(0.016, 6, 5).translate(0.052, 0.045, 0.235)]);
    for (const m of r.cams) { const o = new THREE.Group(), h = new THREE.Group(), add = (to, i, mat) => { const q = new THREE.Mesh(Q[i], M[mat]); to.add(q); return q; }; add(o, 0, 0); add(o, 1, 0); add(h, 2, 0); add(h, 3, 0); add(h, 4, 1); m.led = add(h, 5, 2); h.rotation.order = 'YXZ'; o.add(h); o.position.set(m.x, m.y, m.z); m.head = h; g.scene.add(o); r.parts.push(o); if (this.st(r.id).cm >> r.cams.indexOf(m) & 1) { m.off = true; m.led.visible = false; } }
  }
  /** Did a bullet on its way from o to e go through one of the cameras? */
  lens(r, o, e) { r.cams.forEach((m, i) => { if (m.off) return; const dx = e.x - o.x, dy = e.y - o.y, dz = e.z - o.z, l2 = dx * dx + dy * dy + dz * dz || 1, t = clamp(((m.x - o.x) * dx + (m.y - o.y) * dy + (m.z - o.z) * dz) / l2, 0, 1); if (Math.hypot(o.x + dx * t - m.x, o.y + dy * t - m.y, o.z + dz * t - m.z) < 0.27) this.set(r, 'cm', 1 << i); }); }
  /** They turn after you, and whoever sits at the screens takes a moment to look up. */
  film(r, S, dt) {
    const g = this.g, p = g.player, now = g.time, hot = !!r.crime && !!g.heat?.open(r.crime), on = p && !p.dead && this.here === r; r.look = null; (r.cams || []).forEach((m, i) => {
      if (m.off) { m.pitch = damp(m.pitch, 1.15, 5, dt); m.sees = false; } else if (on) { m.t -= dt; if (m.t <= 0) { m.t = 0.2; const dx = p.p.x - m.x, dy = p.p.y + 1.35 - m.y, dz = p.p.z - m.z, l = Math.hypot(dx, dy, dz) || 1; m.sees = !raycast(m.x, m.y, m.z, dx / l, dy / l, dz / l, l - 0.4, true); } if (m.sees) { const q = Math.atan2(p.p.x - m.x, p.p.z - m.z), d = Math.atan2(Math.sin(q - m.yaw), Math.cos(q - m.yaw)); m.yaw += d * Math.min(1, dt * 4); m.pitch = damp(m.pitch, Math.atan2(m.y - p.p.y - 1.2, Math.hypot(p.p.x - m.x, p.p.z - m.z)), 4, dt); if (!r.look) r.look = m; } } else m.sees = false;
      if (!m.sees && !m.off) { const q = m.home + Math.sin(now * 0.45 + i * 2 + r.id) * 0.55; m.yaw += Math.atan2(Math.sin(q - m.yaw), Math.cos(q - m.yaw)) * Math.min(1, dt * 1.4); m.pitch = damp(m.pitch, 0.42, 2, dt); } if (m.head) { m.head.rotation.set(m.pitch, m.yaw, 0); if (m.led && !m.off) m.led.visible = now * (hot && m.sees ? 6 : 1.1) % 1 < 0.6; } });
    if (!hot || S.al) { r.look = null; r.view = 0; return; } if (!r.look) { r.view = Math.max(0, (r.view || 0) - dt * 0.1); return; } if (!(r.view > 0)) g.hud?.tip('cctv', 'The camera is watching you. Shoot it before the ring is full, and nobody will ever know who it was.'); r.view = (r.view || 0) + dt / (r.slow ||= rr(...KIND[r.kind].bell)); if (r.view >= 1) { r.view = r.slow = 0; this.report(r, 'cctv'); }
  }
  strip(r) { for (const m of r.parts || []) this.g.scene.remove(m); r.parts = []; if (r.col) { removeBox(r.col); r.col = null; } if (r.shutCol) { removeBox(r.shutCol); r.shutCol = null; } for (const c of r.cases || []) c.cover = null; r.door = r.shutter = r.rig = null; r.safeOn = false; }
  metal() { return (this.mat ||= indoors(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.55 }))); }
  mesh(r, geo, col, x, y, z, yaw, o = {}) { const m = new THREE.Mesh(geo, indoors(new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, metalness: 0.2, ...o }))); m.position.set(x, y, z); m.rotation.y = yaw; this.g.scene.add(m); r.parts.push(m); return m; }
  /** An emptied display case. */
  cover(r, c) { const a = Math.atan2(c.s[0] - c.p[0], c.s[2] - c.p[2]), m = this.mesh(r, new THREE.BoxGeometry(c.w - 0.07, 0.012, 0.57), '#2a1022', c.p[0], c.p[1] - 0.028, c.p[2], a); m.rotation.order = 'YXZ'; m.rotation.x = 0.177; c.cover = m; }
  openSafe(r) { r.safeOn = true; const s = r.safe, a = Math.atan2(s.f[0] - s.p[0], s.f[2] - s.p[2]), sx = Math.sin(a), sz = Math.cos(a); this.mesh(r, new THREE.PlaneGeometry(0.66, 0.72), '#050607', s.f[0] - sx * 0.008, s.f[1], s.f[2] - sz * 0.008, a); const d = this.mesh(r, new THREE.BoxGeometry(0.68, 0.76, 0.07).translate(0.34, 0, 0), '#4a5157', s.f[0] - sz * 0.34 + sx * 0.05, s.f[1], s.f[2] + sx * 0.34 + sz * 0.05, a - 1.95, { metalness: 0.6 }); d.castShadow = true; }

  // ---------------------------------------------------------------- who is in
  cast(r) {
    const K = KIND[r.kind], L = [], hour = this.g.sky.hour, late = hour < 6 || hour > 20.5, add = (id, job, at, kind, o = {}) => { if (at) L.push({ id, job, at, kind, uid: `r${r.id}_${id}`, bit: 1 << L.length, a: null, w: 0, ...o }); }, n = Math.floor(this.g.time / 900); add('c0', 'clerk', r.clerk, K.who, { till: 0, safe: true }); (r.guards || []).forEach((p, i) => add('g' + i, 'guard', p, r.kind === 'police' ? 'police' : r.kind === 'club' ? 'suit' : 'guard')); add('b0', 'boss', r.boss, 'suit');
    (r.more || []).forEach((p, i) => add('m' + i, 'clerk', p, K.who, { till: i + 1 })); (r.staff || []).forEach((p, i) => add('s' + i, 'staff', p, K.who)); if (r.dj) add('j0', 'dance', r.dj, 'city'); (r.guests || []).forEach((p, i) => { if (rand2(r.id * 7 + i, n, 11) < (r.dark ? (late ? 0.95 : 0.4) : late ? 0.35 : 0.68)) add('v' + i, 'guest', p, K.crowd[hash2(r.id + i, n, 3) % K.crowd.length]); }); (r.dancers || []).forEach((p, i) => { if (late || i < 2) add('d' + i, 'dance', p, K.crowd[hash2(r.id + i, n, 5) % K.crowd.length]); }); return L;
  }
  /** Makes sure somebody is where they should be; returns 1 when they are. */
  keep(r, q, room) {
    const g = this.g, S = this.st(r.id); let a = g.actors.get(q.uid); if (S.gn & q.bit) { q.a = null; return 0; } if (a && (a.dead || a.free)) { if (a.mode !== 'remote' && (a.dist > 60 || !g.seen(a.p.x, a.p.y + 1, a.p.z))) g.dropActor(a); q.a = null; return 0; }
    if (a) { a.room = r.id; q.a = a; if (a.mode !== 'remote') { if (r.d > FAR) { this.away(q); return 0; } if (a.ai?.room !== r.id) this.fit(a, r, q); } return 1; } q.a = null; if (r.d > NEAR || !room || (g.loading && !g.player)) return 0;
    // whoever is closest brings the place to life, the others wait for them
    if (g.net?.on) { for (const P of g.net.peers.values()) { const d = P.a ? Math.hypot(P.x - r.x, P.z - r.z) : 1e9; if (d < NEAR && (d < r.d - 1 || (Math.abs(d - r.d) <= 1 && P.id < g.myId))) { q.w += 0.25; if (q.w < 3) return 0; } } q.w = 0; }
    a = g.addPed(q.kind, q.at.x, q.at.z, { uid: q.uid, seed: hash2(r.id, q.bit, 17) % 9973, y: q.at.y, yaw: q.at.yaw, owner: g.myId, hp: q.job === 'guard' ? 135 : 100, armor: q.job === 'guard' ? 40 : 0 }); a.room = r.id; q.a = a; this.fit(a, r, q); return 1;
  }
  fit(a, r, q) { a.ai = { mode: 'room', fixed: true, room: r.id, q, t: rr(3, 14), aim: -99, press: -99 }; a.room = r.id; this.g.peds?.list.delete(a); if (q.job === 'guard') a.pack = 'deacon-45'; }
  /** Out of range: somebody else takes over, or they go home. */
  away(q) { const a = q.a; q.a = null; if (!a || a.gone || a.mode === 'remote') return; if (!this.g.net?.pass(a)) this.g.dropActor(a); }
  /** Lets somebody run out into the street, where they are an ordinary passer-by again. */
  release(a, r, q, by) { this.set(r, 'gn', q.bit); q.a = null; a.room = undefined; a.free = true; a.emote = null; const p = by || this.g.player; this.g.peds.adopt(a, 'flee', p ? p.p.x : r.x, p ? p.p.z : r.z, by); a.ai.brave = 0.2; a.ai.t = 16; if (by === this.g.player && this.g.heat?.open(r.crime) && R() < 0.8) this.g.peds.phone(a, r.crime); }
  /** Every player's character on the island, mine first. */
  *players() { const g = this.g; if (g.player) yield g.player; if (g.net?.on) for (const P of g.net.peers.values()) if (P.a) yield P.a; }
  crowdIn(r, m = 1.5) { for (const P of this.players()) if (!P.dead && inside(r, P.p, m)) return true; return false; }

  // ---------------------------------------------------------------- hold-ups
  /** Somebody has started something in here. */
  start(r, by) {
    const g = this.g, K = KIND[r.kind], mine = by === g.player, S = this.st(r.id); if (!r.rob) { r.rob = { t: g.time, by, last: g.time, warn: -99, mine, at: Infinity }; if (mine && S.al && g.time - S.al > 100) { r.rang = false; this.set(r, 'al', 0); } for (const q of r.men) if (q.a?.ai) { q.a.ai.plan = null; q.a.ai.n = 0; } }
    if (mine) { r.rob.mine = true; this.claim(r); const H = g.heat; if (r.crime && r.crime.done && H && !H.level && g.time - r.crime.t > 60) { r.crime = null; r.told = false; } if (!r.crime || (!r.crime.done && !H?.open(r.crime))) r.crime = H?.crime(K.crime, { at: r }) || null; if (r.crime) r.crime.t = g.time; if (!r.guilty) { r.guilty = true; if (S.al) this.report(r, 'alarm'); } r.guiltT = g.time; } r.rob.last = g.time;
  }
  /** One more thing on the bill. They hear of it at once when they know about the rest. */
  charge(r, k) { const H = this.g.heat; if (H?.crime(k, { at: r }) && (this.st(r.id).al || r.told)) H.tell(r.x, r.z, 'alarm'); }
  /** The glass has contacts on it: the bell goes off a moment later. */
  wired(r) { if (r.rob) r.rob.at = Math.min(r.rob.at, this.g.time + rr(0.8, 2)); }
  loud(r, by, soft) { if (by?.kind !== 'player') { for (const q of r.men) if (q.a?.ai && q.job !== 'guard') q.a.ai.scare = this.g.time + 12; return; } this.start(r, by); r.rob.warn = this.g.time; void soft; }
  /** The one doing the robbing runs the people in the room, so they react without delay. */
  claim(r) { const N = this.g.net; if (!N?.on) return; for (const q of r.men) { const a = q.a; if (!a || a.mode !== 'remote') continue; const O = N.peers.get(a.owner)?.a; if (!O || !inside(r, O.p, 4)) N.claim(a); } }
  alarm(r) { if (this.st(r.id).al) return; this.set(r, 'al', this.g.time); }
  report(r, how) { r.told = this.g.time; this.g.heat?.tell(r.x, r.z, how, rr(4.5, 8)); }
  /** Who is pointing a gun at whom? */
  threats(r) {
    for (const P of this.players()) { const G = P.D; if (P.dead || P.veh || !P.aim || !G || G.cls === 'melee' || G.cls === 'thrown' || !inside(r, P.p, 2.5)) continue; let a = null; if (P.isMe) { const o = P.over; if (o && o.room === r.id && !o.dead) a = o; } else { let bd = 0.13; const X = Math.sin(P.yaw) * Math.cos(P.pitch), Y = Math.sin(P.pitch), Z = Math.cos(P.yaw) * Math.cos(P.pitch); for (const q of r.men) { if (!q.a || q.a.dead) continue; q.a.chest(A).sub(P.p); A.y -= 1.35; const d = A.length() || 1, e = Math.acos(clamp((A.x * X + A.y * Y + A.z * Z) / d, -1, 1)); if (e < bd) { bd = e; a = q.a; } } }
      if (!a || a.p.distanceTo(P.p) > 16) continue; this.start(r, P); if (a.ai) { a.ai.aim = this.g.time; a.ai.by = P; } }
  }

  update(dt) {
    const g = this.g, p = g.player; this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 0.25; this.scan(); } this.here = null; if (p && !p.dead) for (const r of this.hot) if (r.d < 40 && inside(r, p.p, 0.3)) { this.here = r; break; } g.indoor = !!this.here; if (this.here && !this.here.met) { this.here.met = true; if (!p.veh) { g.hud?.tip('shop', 'Walk up to the counter to buy something. Point a gun at whoever stands behind it and you get a different kind of service.'); const c = this.here.men[0]?.a; if (c && !this.here.rob && !this.here.dark) g.peds.say(c, R() < 0.2 ? 'hello' : 'hello ' + this.here.kind); } }
    this.lamps(); this.bells.length = this.drills.length = 0; for (const r of this.hot) { if (r.d > 100) break; this.tick(r, dt); } this.purse(dt, p);
  }
  /** The closest rooms light up whoever is in them. */
  lamps() { const t = this.g.time; for (let i = 0; i < 3; i++) { const r = this.hot[i], c = U.uRc.value[i]; if (!r || r.d > 110) { c.set(0, 0, 0); U.uRb.value[i].set(0, 0, 0, 0); continue; } const m = (r.b + r.zb) / 2; U.uRa.value[i].set(wx(r, 0, m), wz(r, 0, m), r.c, r.s); U.uRb.value[i].set(r.a, (r.b - r.zb) / 2, r.y - 0.6, r.y + r.h); if (r.dark) c.set(0.3 + 0.14 * Math.sin(t * 1.9), 0.16 + 0.06 * Math.sin(t * 2.7 + 2), 0.36 + 0.16 * Math.sin(t * 2.3 + 4)); else c.set(0.66, 0.635, 0.585); } }
  tick(r, dt) {
    const g = this.g, S = this.st(r.id), now = g.time; this.threats(r); const b = r.rob; if (b) { if (this.crowdIn(r, 2)) b.last = now; if (b.mine && !S.al && now > b.at) this.alarm(r); if (now - b.last > 26) { r.rob = null; for (const q of r.men) if (q.a?.ai && q.a.mode !== 'remote') { q.a.emote = null; q.a.hostile = false; q.a.aim = false; if (q.a.gun) q.a.equip(null); this.fit(q.a, r, q); } } } if (r.guilty && !b && now - r.guiltT > 200) { r.guilty = r.told = false; r.crime = null; } this.film(r, S, dt); if (S.al && now - S.al < 95) this.bells.push({ r, x: r.x, y: r.y + r.h - 0.4, z: r.z });
    for (const q of r.men) { const a = q.a; if (!a || a.gone || a.dead || a.mode === 'remote' || a.human.rag || a.ai?.room !== r.id) continue; this.think(a, r, q, dt); }
    if (r.door) { r.swing = damp(r.swing, S.vd ? 1 : 0, 0.9, dt); r.door.rotation.y = r.vault.yaw - r.swing * 1.9; r.door.children[0].rotation.z = S.vd ? smooth(0, 0.4, r.swing) * 2.4 : 0; if (S.dr && !S.vd) this.drill(r, S, dt); }
    if (r.shutter) { const k = (r.shutK = clamp(r.shutK + (S.sh ? dt : -dt) / 1.5, 0, 1)), m = r.shutter, s = r.shut; m.visible = k > 0.005; m.scale.y = Math.max(0.01, s.h * k); m.position.y = s.y + s.h * (1 - k); if (k > 0.6 && !r.shutCol) { r.shutCol = makeBox(s.x, s.z, -s.yaw, s.w / 2, 0.08, s.y, s.y + s.h, 'metal'); addBox(r.shutCol); } else if (k < 0.6 && r.shutCol) { removeBox(r.shutCol); r.shutCol = null; } }
  }

  // ---------------------------------------------------------------- the people
  think(a, r, q, dt) {
    const g = this.g, m = a.ai, now = g.time, b = r.rob; if (m.gun) return this.shootOut(a, r, q, dt); if (!b) { if (m.scare > now) { a.wx = a.wz = 0; a.emote = 'cower'; return; } return this.idle(a, r, q, dt); } const by = m.by && !m.by.gone && !m.by.dead ? m.by : b.by, aimed = now - m.aim < 0.55; m.see = aimed; if (aimed) { m.fear = (m.fear || 0) + dt; m.press = now; } a.lookY = 0;
    if (r.kind === 'police' && q.kind === 'police') { m.gun = true; a.pack = 'deacon-45'; if (b.mine) g.heat?.set(Math.max(3, g.heat.level)); return; } if (q.job === 'guard') return this.guard(a, r, q, dt, by, aimed); if (q.job === 'clerk' && !KIND[r.kind].calm) return this.clerk(a, r, q, dt, by, aimed); if (q.job === 'boss') return this.boss(a, r, q, dt, by, aimed); this.crowd(a, r, q, dt, by, aimed);
  }
  stand(a, by, dt, emote) { a.wx = a.wz = 0; a.emote = emote; if (by && emote !== 'cower') a.face(Math.atan2(by.p.x - a.p.x, by.p.z - a.p.z), 6, dt); }
  /** Goes somewhere in the room; true once there. */
  go(a, x, z, sp, dt, near = 0.45) { if (Math.hypot(x - a.p.x, z - a.p.z) < near) { a.wx = a.wz = 0; return true; } a.emote = null; walkTo(a, x, z, sp, dt); return false; }
  idle(a, r, q, dt) {
    const g = this.g, m = a.ai, P = m.at || q.at; m.t -= dt; if (!this.go(a, P.x, P.z, q.job === 'guest' || q.job === 'staff' ? 1.35 : 2.2, dt, 0.35)) return; a.face(P.yaw, 5, dt); const p = g.player, d = p ? Math.hypot(p.p.x - a.p.x, p.p.z - a.p.z) : 99; if (q.job === 'dance') { a.emote = 'dance'; return; } if (q.job === 'boss') { a.emote = 'sit'; return; } a.emote = m.pose || null; a.lookY = d < 6 && p ? clamp(Math.atan2(p.p.x - a.p.x, p.p.z - a.p.z) - a.yaw, -0.9, 0.9) : 0; if (m.t > 0) return;
    m.t = rr(9, 26); m.pose = null; if (q.job === 'guest') { const L = r.guests.filter((s) => s !== P && !r.men.some((o) => o !== q && (o.a?.ai?.at || o.at) === s)); if (L.length && R() < 0.75) m.at = pick(L); m.pose = R() < 0.25 ? 'phone' : null; } else if (q.job === 'staff') { const L = [...r.staff, ...(r.guests || [])]; m.at = R() < 0.4 ? q.at : pick(L); }
  }
  crowd(a, r, q, dt, by, aimed) {
    const g = this.g, m = a.ai, now = g.time, b = r.rob; if (!m.plan) { m.n ||= now + rr(0.1, 0.7); if (now < m.n) return this.stand(a, by, dt, null); const k = R(); m.plan = q.job === 'dance' || r.kind === 'hospital' ? (k < 0.6 ? 'run' : 'cower') : k < 0.3 ? 'run' : k < 0.72 ? 'cower' : 'hands'; if (m.plan === 'run') { const o = r.doors[0]; if (!path(r, a.p.x, a.p.z, o.ox, o.oz)) m.plan = 'cower'; } if (R() < 0.5) g.peds.say(a, m.plan === 'run' ? 'door' : 'crowd'); }
    if (aimed) { m.held = (m.held || 0) + dt; if (m.plan === 'run' && a.p.distanceTo(by.p) < 7 && !m.froze) { m.froze = true; if (R() < 0.6) m.plan = 'hands'; } if (m.held > 1.6 && !m.robbed && by.isMe && m.plan !== 'run') { m.robbed = true; g.emit('mug', a); } }
    if (m.plan === 'run') { const d = r.doors.find((o) => o.k !== 'b') || r.doors[0]; if (lz(r, a.p.x, a.p.z) > r.b + 1.1) { this.release(a, r, q, by); return; } this.go(a, d.ox + (d.ox - d.x) * 0.8, d.oz + (d.oz - d.z) * 0.8, 5.2, dt, 0.3); return; }
    if (m.plan === 'hands') { this.stand(a, by, dt, 'hands'); if (now - m.press > 9 && now - b.t > 9 && R() < dt * 0.12) m.plan = 'run'; return; } if (!m.den) { let bd = 5; m.den = a.p.clone(); for (const h of r.hide || []) { const d = Math.hypot(h.x - a.p.x, h.z - a.p.z); if (d < bd && R() < 0.6) { bd = d; m.den = h; } } } if (this.go(a, m.den.x, m.den.z, 3.6, dt, 0.5)) this.stand(a, null, dt, 'cower');
  }
  guard(a, r, q, dt, by, aimed) { const g = this.g, m = a.ai, now = g.time; m.n ||= now + rr(0.55, 1.25); if (aimed && !m.hit && now < m.n + 0.4 && a.p.distanceTo(by.p) < 7 && !m.yield && !m.tried) { m.tried = true; if (R() < 0.7) { m.yield = true; g.peds.say(a, 'yield'); } } if (m.yield) { this.stand(a, by, dt, 'hands'); if (m.hit || (now - m.press > 5 && R() < dt * 0.3)) m.yield = false; return; } if (now < m.n) { a.wx = a.wz = 0; a.face(Math.atan2(by.p.x - a.p.x, by.p.z - a.p.z), 7, dt); return; } m.gun = true; g.peds.say(a, 'guard'); }
  shootOut(a, r, q, dt) { const g = this.g, m = a.ai, by = m.by && !m.by.gone && !m.by.dead ? m.by : r.rob?.by; if (!by || by.dead || by.gone || !r.rob || Math.hypot(by.p.x - r.x, by.p.z - r.z) > 60) { m.gun = false; a.aim = false; a.hostile = false; return; } if (!a.gun) a.equip(a.pack || KIND[r.kind].gun); a.hostile = by.isMe; a.emote = null; r.rob.last = Math.max(r.rob.last, g.time - 12); if (q.job === 'guard' && !this.st(r.id).al && (m.radio = (m.radio || 0) + dt) > 2.6) this.alarm(r); fight(g, a, by, dt, { acc: q.job === 'guard' ? 0.44 : 0.3, speed: 4.4, react: 0.65, range: 13 }); }
  /** Behind the counter: hands up, fill the bag, open the safe. Or reach for the shotgun. */
  clerk(a, r, q, dt, by, aimed) {
    const g = this.g, m = a.ai, K = KIND[r.kind], S = this.st(r.id), now = g.time, b = r.rob; if (m.nerve === undefined) m.nerve = q.till === 0 && R() < K.brave; if (m.nerve && now - b.t > 1.2 && (m.hit || (!aimed && now - m.aim > 0.8) || now - b.t > 6)) { m.gun = true; a.pack = K.gun; g.peds.say(a, 'brave'); return; }
    const job = q.till !== undefined && r.tills?.[q.till] && !(S.tl >> q.till & 1) ? 'till' : q.safe && r.safe && !S.sf ? 'safe' : null; if (aimed && !m.spoke) { m.spoke = true; g.peds.say(a, 'stickup'); } if (now - b.warn < 0.3) m.press = Math.max(m.press, now + 3.5); const pushed = now - m.press < (!m.go ? 2.4 : job === 'safe' ? 9 : 4.5), d = Math.hypot(by.p.x - a.p.x, by.p.z - a.p.z);
    if (!job) { this.stand(a, by, dt, aimed ? 'hands' : 'cower'); return; } if (!pushed || d > 14) { const idle = now - Math.max(m.press, b.t); this.stand(a, by, dt, idle > 7 ? 'cower' : 'hands'); if (!S.al && idle > 3.5 && !m.btn && R() < dt * 0.3) { m.btn = true; a.human.play('grab', 0.5); this.alarm(r); } return; } if (!m.go && (m.fear || 0) < 0.7 && now - b.warn > 3) return this.stand(a, by, dt, 'hands'); m.go = true;
    if (job === 'safe' && !m.told) { m.told = now; g.peds.say(a, 'safe'); } if (job === 'safe' && now - m.told < 1.2) return this.stand(a, by, dt, 'hands'); const T = job === 'till' ? r.tills[q.till] : r.safe; if (!this.go(a, T.s[0], T.s[2], 3, dt)) { if (job === 'safe') m.press = Math.max(m.press, now - 3); return; } a.emote = null; a.wx = a.wz = 0; a.face(Math.atan2(T.p[0] - a.p.x, T.p[2] - a.p.z), 9, dt); const k = job + 'K'; m[k] = (m[k] || 0) + dt * (now - b.warn < 6 ? 1.8 : 1) / (job === 'till' ? K.slow : 6.5); m.beat = (m.beat || 0) - dt; if (m.beat <= 0) { m.beat = 0.62; a.human.play('grab', 0.5, R() < 0.5 ? 1 : -1); g.sfx?.(job === 'till' ? 'drawer' : 'tick', a.p); }
    if (m[k] < 1) return; if (job === 'till') { this.set(r, 'tl', 1 << q.till); const x = T.p[0] + (T.p[0] - T.s[0]) * 0.3, z = T.p[2] + (T.p[2] - T.s[2]) * 0.3; g.sfx?.('till', a.p); this.spill(x, T.p[1] + 0.16, z, rr(...K.till)); if (!(q.safe && r.safe)) g.peds.say(a, 'empty'); } else { this.set(r, 'sf', 1); g.sfx?.('bolt', a.p); this.spill(T.s[0], r.y + 0.2, T.s[2], rr(...K.safe)); g.peds.say(a, 'empty'); }
  }
  /** The manager knows the code. */
  boss(a, r, q, dt, by, aimed) { const g = this.g, m = a.ai, S = this.st(r.id), now = g.time; if (S.vd || !r.vault) return this.stand(a, by, dt, aimed ? 'hands' : 'cower'); if (aimed && !m.spoke) { m.spoke = true; g.peds.say(a, 'boss'); } if ((m.fear || 0) < 0.8 || now - m.press > 2.6) { this.stand(a, by, dt, now - m.press > 6 && now - r.rob.t > 6 ? 'cower' : 'hands'); if (!S.al && now - Math.max(m.press, r.rob.t) > 3 && R() < dt * 0.35) this.alarm(r); return; } const P = r.vault.pad; if (!this.go(a, P[0], P[2], 2.8, dt)) return; a.emote = null; a.face(r.vault.yaw + Math.PI, 9, dt); m.k = (m.k || 0) + dt / 3.8; m.beat = (m.beat || 0) - dt; if (m.beat <= 0) { m.beat = 0.42; a.human.play('grab', 0.35); g.sfx?.('tick', a.p); } if (m.k > 1) this.set(r, 'vd', 1); }

  // ---------------------------------------------------------------- doing it yourself
  /** What is within reach in this room. */
  offers(r, p) {
    const S = this.st(r.id), g = this.g, K = KIND[r.kind], L = [], add = (key, at, reach, text, T, f, bias = 0) => { const d = flat(at, p.p); if (d < reach && Math.abs(at[1] - p.p.y) < 2.1) L.push({ key, text, T, f, d: d - bias, at }); }, go = () => this.start(r, p); if (K.calm) return L;
    (r.tills || []).forEach((t, i) => { if (!(S.tl >> i & 1)) add('t' + i, t.s, 0.95, 'Hold [use] to empty the till', 3.4, () => { go(); this.set(r, 'tl', 1 << i); g.sfx?.('till', p.p); this.carry(rr(...K.till)); }); }); if (r.safe && !S.sf) add('safe', r.safe.s, 1.15, 'Hold [use] to crack the safe. Explosives are quicker', 13, () => { go(); this.set(r, 'sf', 1); this.carry(rr(...K.safe)); });
    (r.atms || []).forEach((t, i) => { if (!(S.at >> i & 1)) add('a' + i, t.s, 1.05, 'Hold [use] to break open the cash machine', 8, () => { go(); this.set(r, 'at', 1 << i); this.carry(rr(700, 1700)); g.fx.sparks(t.p[0], t.p[1] + 0.2, t.p[2], 14); g.sfx?.('zap', p.p); this.alarm(r); }); });
    (r.cases || []).forEach((c, i) => { if (S.cg >> i & 1) return; if (!(S.cs >> i & 1)) add('k' + i, c.s, 1.15, '[use] Smash the glass', 0, () => { p.human.play('swing', 0.42); p.face(Math.atan2(c.p[0] - p.p.x, c.p[2] - p.p.z), 99, 1); go(); if (c.c && !c.c.dead) g.breakProp(c.c, new V3(c.p[0] - p.p.x, 0, c.p[2] - p.p.z).normalize().multiplyScalar(4), null, p); else this.set(r, 'cs', 1 << i); }); else add('j' + i, c.s, 1.2, 'Hold [use] to grab the jewellery', 1.1, () => { go(); this.set(r, 'cg', 1 << i); this.carry(rr(1600, 3600)); }, 0.2); });
    if (r.vault && !S.vd) { if (!S.dr) add('drill', r.vault.s, 1.5, 'Hold [use] to set up the drill. Or blow the door. Or find the manager', 2.6, () => { go(); this.set(r, 'dj', 0); this.set(r, 'dk', 0); this.set(r, 'dr', g.time); r.drill = { k: 0, jam: [rr(0.25, 0.42), rr(0.62, 0.84)] }; g.sfx?.('clang', p.p); }); else if (S.dj) add('jam', r.vault.s, 1.7, 'The drill is stuck. Hold [use] to free it', 1.7, () => { this.set(r, 'dj', 0); g.sfx?.('clunk', p.p); }); else add('dk', r.vault.s, 1.7, `The drill is through ${Math.round(S.dk * 100)}% of the door`, 0, () => {}); }
    if (S.vd) (r.loot || []).forEach((l, i) => { if (!(S.lt >> i & 1)) add('l' + i, l.s, 1.3, l.kind === 'depot' ? 'Hold [use] to force the deposit boxes' : l.kind === 'goldpile' ? 'Hold [use] to take the gold' : 'Hold [use] to take the cash', l.kind === 'depot' ? 3.6 : l.kind === 'goldpile' ? 3.2 : 2.2, () => { go(); this.set(r, 'lt', 1 << i); this.carry(l.v * rr(0.9, 1.1)); }); });
    if (r.crates) r.crates.forEach((c, i) => { if (!(S.gw >> (4 + i) & 1)) add('c' + i, c.s, 1.1, 'Hold [use] to open the crates', 2.4, () => { go(); this.set(r, 'gw', 1 << (4 + i)); for (const k in AMMO) g.life.giveAmmo(k, AMMO[k][1] * 0.35); p.armor = 100; g.sfx?.('equip', p.p); g.hud?.weapon(true); g.hud?.note('Ammo for everything you carry, and a vest.', 'guns'); }); }); if (r.kind === 'guns') for (let i = 0; i < 3; i++) if (!(S.gw >> i & 1)) { add('w', [r.clerk.x, r.clerk.y, r.clerk.z], 2.3, 'Hold [use] to take a gun off the wall', 1.8, () => { go(); this.set(r, 'gw', 1 << i); this.wall(); }, -0.4); break; } return L;
  }
  wall() { const g = this.g, P = g.prof, L = GLIST.filter((q) => q.price && q.price < 90000 && !P.guns[q.id] && q.cls !== 'thrown' && q.cls !== 'melee'), q = L.length ? pick(L) : null; if (!q) { for (const k in AMMO) g.life.giveAmmo(k, AMMO[k][1] * 0.2); return; } g.life.give(q.id); g.sfx?.('equip', g.player.p); g.hud?.note(`Off the wall: a <b>${q.name}</b>`, 'guns'); }
  /** Prompts and holding the key. True when this room wants the prompt. */
  use(p, dt) {
    const g = this.g, r = this.here, rest = () => { if (this.busy) { this.busy = false; p.busy = false; } return false; }; if (p.veh || p.dead || p.human.rag || p.entering || (p.out && !p.out.free)) return rest(); let b = null; if (r) for (const o of this.offers(r, p)) if (!b || o.d < b.d) b = o; if (!b && !r) b = g.cash?.offer(p); if (!b) return rest(); if (!b.T) { rest(); g.prompt = { text: b.text }; if (g.input.hit('use')) b.f(); return true; }
    const P = b.prog || (r.prog ||= {}), on = g.input.held('use'); let k = P[b.key] || 0; if (on) { if (!k) b.begin ? b.begin() : this.start(r, p); if (r) r.guiltT = g.time; k += dt / b.T; p.wx = p.wz = 0; p.emote = null; p.busy = this.busy = true; p.face(Math.atan2(b.at[0] - p.p.x, b.at[2] - p.p.z) + (flat(b.at, p.p) < 0.3 ? 0 : 0), 0, dt); this.beat = (this.beat || 0) - dt; if (this.beat <= 0) { this.beat = 0.5; p.human.play('grab', 0.42, R() < 0.5 ? 1 : -1); g.sfx?.(b.key === 'safe' ? 'tick' : b.key[0] === 'a' || b.key[0] === 'l' ? 'clunk' : 'drawer', p.p); } } else { rest(); k = Math.max(0, k - dt * 0.03); } if (k >= 1) { delete P[b.key]; rest(); b.f(); k = 0; } else P[b.key] = k; g.prompt = { text: b.text, hold: true, k }; return true;
  }
  blown(r, x, y, z, by) { const g = this.g, S = this.st(r.id), K = KIND[r.kind], at = (q, d) => q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) < d; this.start(r, by); this.loud(r, by); if (r.safe && !S.sf && at(r.safe.p, 2.4)) { this.set(r, 'sf', 1); this.spill(r.safe.s[0], r.y + 0.25, r.safe.s[2], rr(...K.safe)); } (r.atms || []).forEach((t, i) => { if (!(S.at >> i & 1) && at(t.p, 2.4)) { this.set(r, 'at', 1 << i); this.spill(t.s[0], r.y + 0.25, t.s[2], rr(700, 1700)); } }); if (r.vault && !S.vd && at([r.vault.x, r.vault.y + 1.2, r.vault.z], 3.4)) { this.set(r, 'vd', 1); g.fx.sparks(r.vault.x, r.vault.y + 1.2, r.vault.z, 30); } (r.cams || []).forEach((m, i) => { if (!m.off && Math.hypot(m.x - x, m.y - y, m.z - z) < 5) this.set(r, 'cm', 1 << i); }); this.alarm(r); }
  drill(r, S, dt) {
    const g = this.g, v = r.vault, c = Math.cos(v.yaw), s = Math.sin(v.yaw); if (!r.rig) { const m = (r.rig = new THREE.Group()), M = (geo, col, x, y, z, rx = 0) => { const q = new THREE.Mesh(geo, indoors(new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.4 }))); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; m.add(q); }; M(new THREE.BoxGeometry(0.3, 0.32, 0.52), '#ff7a1a', 0, 0, 0.5); M(new THREE.CylinderGeometry(0.05, 0.03, 0.42, 8), '#c3c8cb', 0, 0, 0.12, Math.PI / 2); M(new THREE.BoxGeometry(0.1, 0.1, 0.3), '#17181b', 0, 0.2, 0.5); for (const k of [-1, 1]) M(new THREE.BoxGeometry(0.05, 1.2, 0.05), '#3b4147', k * 0.3, -0.55, 0.5); m.position.set(v.x + s * 0.2, v.y + 1.15, v.z + c * 0.2); m.rotation.y = v.yaw; g.scene.add(m); r.parts.push(m); }
    const D = r.drill; if (!S.dj) { this.drills.push({ x: v.x, y: v.y + 1.2, z: v.z }); r.rig.position.y = v.y + 1.15 + Math.sin(g.time * 90) * 0.004; if (R() < dt * 26) g.fx.sparks(v.x + s * 0.2, v.y + 1.15, v.z + c * 0.2, 2, s, 0.4, c, 0.6); } if (!D) return; if (S.dj) return; D.k += dt / DRILL; if (D.jam.length && D.k > D.jam[0]) { D.jam.shift(); this.set(r, 'dj', 1); g.sfx?.('clang', r.rig.position); return; } D.t = (D.t || 0) - dt; if (D.t <= 0) { D.t = 0.7; this.set(r, 'dk', +Math.min(0.99, D.k).toFixed(3)); } if (D.k >= 1) { this.set(r, 'vd', 1); this.alarm(r); }
  }

  // ---------------------------------------------------------------- the bag
  /** Money goes in the bag. It is yours once nobody is after you. */
  carry(n) { n = Math.round(n); const g = this.g; this.bag += n; this.bagT = 0; this.runT = g.time; g.sfx?.('cash'); if (g.heat?.level) g.heat.add(Math.min(26, n / 1000)); g.hud?.tip('bag', 'The money is yours once you’re well away from here and nobody is after you.'); }
  purse(dt, p) {
    if (!(this.bag > 0) || !p || p.dead) return; const g = this.g, near = this.hot.some((r) => r.d < 45 && r.guilty && r.rob); if (g.heat?.level || near || g.heat?.pending()) { this.bagT = 0; return; } this.bagT += dt; if (this.bagT < 4) return; const n = this.bag; this.bag = 0; g.earn(n, { xp: 60 + n * 0.012 }); const s = g.prof.stats; s.robbed = (s.robbed || 0) + n; g.hud?.note(`You got away with <b>${fmtMoney(n)}</b>`, 'bag', n > 20000); g.sfx?.('goal');
  }
  /** Money lying around for anyone to take. */
  spill(x, y, z, v, life = 240) { const k = `${this.g.myId}.${(this.nk++).toString(36)}`; v = Math.round(v); this.place(k, x, y, z, v, life); this.g.net?.around(x, z, 400, { t: 'vb', k, p: [x, y, z].map((q) => +q.toFixed(2)), v, s: life }); }
  place(k, x, y, z, v, life) { const g = this.g; if (this.items.has(k)) return; const d = g.life.drop('bag', x, y, z, v, { life, still: true, fall: () => {}, r: 1.25, on: () => { this.items.delete(k); g.net?.tell({ t: 'vx', k }); if (this.here) this.start(this.here, g.player); this.carry(v); } }); this.items.set(k, { d, x, z }); for (const [q, it] of this.items) if (it.d.gone) this.items.delete(q); }
  /** Messages about loose money. */
  net(m, P) { if (m.t === 'vn') return this.got(m); const k = String(m.k || '').slice(0, 40); if (m.t === 'vx') { const it = this.items.get(k); if (it) { this.g.life.lose(it.d); this.items.delete(k); } return; } if (m.t === 'vb' && Array.isArray(m.p) && k.startsWith(P.id)) { const [x, y, z] = m.p.map(Number); if ([x, y, z].every((q) => Number.isFinite(q) && Math.abs(q) < 7000)) this.place(k, x, y, z, clamp(+m.v || 0, 0, 250000), clamp(+m.s || 60, 5, 400)); } }

  // ---------------------------------------------------------------- questions from other parts of the game
  /** Is somebody there to serve you? */
  serves(r) { const c = r.men[0]?.a; return !!c && !c.dead && !r.rob && !(this.st(r.id).tl & 1) && !this.st(r.id).al; }
  /** The bay a vehicle is standing in. */
  bay(v) { if (!v) return null; for (const r of this.hot) { if (r.d > 40) break; if (!r.bays) continue; for (const b of r.bays) { const dx = v.p.x - b.x, dz = v.p.z - b.z, f = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw), s = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw); if (f < b.b + 0.6 && f - v.body.L / 2 > -b.b - (r.shut ? 0.1 : 1.8) && Math.abs(s) < b.a - 0.4 && Math.abs(v.p.y - b.y) < 3) return { r, b }; } } return null; }
  /** The vehicle standing in a workshop, closest to the player. */
  parked(r) { const p = this.g.player.p; let b = null, bd = 1e9; if (r.bays) for (const v of this.g.vehicles.values()) { if (v.dead || v.gone || Math.hypot(v.p.x - r.x, v.p.z - r.z) > 30 || (v.driver && v.driver !== this.g.player) || this.bay(v)?.r !== r) continue; const d = v.p.distanceTo(p); if (d < bd) { bd = d; b = v; } } return b; }
  /** Where police should wait when the one they want is indoors. */
  front(p) { const r = this.here; if (!r || p !== this.g.player) return null; const d = r.doors.find((o) => o.k !== 'b') || r.doors[0]; return { r, x: d.ox, z: d.oz, nx: d.ox - d.x, nz: d.oz - d.z }; }
}
void GUN; void lx;
