// What you can say to whom, and what comes of it. The talk wheel (ui/menus.js) asks who
// is there and what fits, and tells this file what was picked. Kind words keep people off
// the phone and loosen tongues, mean ones have a price, and orders are obeyed by those who
// have a reason to: the gun in your hand against the nerve of whoever hears them.
// Hostages live here too: who you hold, where they go and what the police do about it.
import { clamp, esc, fmtMoney } from '../core/util.js';
import { SAY } from '../data/lines.js';
import { nearestPoi } from '../world/pois.js';
import { walkTo, flee, sees } from './npc.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const COPS = new Set(['police', 'swat']), HARD = new Set(['gang', 'guard', 'cartel', 'sicario', 'capo', 'merc', 'army']), GRIM = new Set(['kill', 'copkill', 'runover', 'player']);
/** id: [icon, label, tone, what it is likely to do, row in data/lines.js]. Tones: n nice, m mean, o an order. */
const SAID = {
  hello: ['people', 'Say hello', 'n', 'People you greet are slower to call the police'], nice: ['heart', 'Compliment', 'n', 'They like you: no calls for a while, and better tips'], ask: ['find', 'Ask for a tip', 'n', 'With luck they mark something useful on your map'], sorry: ['check', 'Say sorry', 'n', 'May calm them down or make them hang up'], thanks: ['star', 'Say thanks', 'n', 'Costs nothing'],
  shoo: ['arrow', 'Send away', 'm', 'Most people leave. Brave ones talk back'], insult: ['flame', 'Insult', 'm', 'Timid people leave, brave ones hit back'], idle: ['talk', 'Think out loud', 'n', 'Whatever is on your mind'],
  calm: ['shield', 'Calm down', 'n', 'Less panic: no running, no calls, no heroics'], handsup: ['hanger', 'Hands up', 'o', 'They stand still with their hands up'], ground: ['skull', 'Get down', 'o', 'They lie low and don’t call anybody'], crowd: ['people', 'Everybody down', 'o', 'Everyone around you gets down and stays off the phone'], wallet: ['cash', 'Hand it over', 'o', 'Their money. The police call it a mugging'], take: ['lock', 'Take hostage', 'o', 'The police won’t shoot while you hold somebody'],
  nocall: ['phone', 'No police', 'o', 'They hang up and forget the number'], run: ['speed', 'Run!', 'o', 'They run and don’t look back'],
  walk: ['arrow', 'With me', 'o', 'They walk in front of you'], wait: ['pause', 'Wait here', 'o', 'They stay put. Not for ever'], getin: ['cars', 'In the car', 'o', 'They take a seat in the closest car'], free: ['check', 'Let go', 'n', 'They’re free. The police like that'], backoff: ['shield', 'Back off!', 'm', 'The police give you more room'], trade: ['people', 'Make a deal', 'n', 'They pull back, you let the hostage go, and they lose interest'],
  innocent: ['mask', 'Wasn’t me', 'n', 'Works only when little happened and no gun is out'], giveup: ['hanger', 'Give up', 'n', 'They hold fire and arrest you. Bail is half price'], taunt: ['flame', 'Taunt', 'm', 'Every officer around comes for you'],
  officer: ['police', 'Greet', 'n', 'An officer who likes you lets more pass'], decoy: ['eye', 'Send elsewhere', 'o', 'They run off to look. Not twice in a row'], copmock: ['flame', 'Mock', 'm', 'A warning first, then a fine'],
  faster: ['clock', 'Faster!', 'o', 'They fill the bag nearly twice as fast'], opensafe: ['bank', 'The safe first', 'o', 'Whoever has the key opens the safe before the till'], button: ['bell', 'No alarm!', 'o', 'Hands stay away from the button for a while'], drop: ['guns', 'Drop the gun', 'o', 'Works best with yours pointed at them'], rob: ['cash', 'It’s a robbery', 'o', 'You know what this does'],
  peace: ['heart', 'No trouble', 'n', 'They let you pass, unless you hurt one of them'], getout: ['cars', 'Get out!', 'o', 'The driver leaves you the car, or steps on it'],
  follow: ['arrow', 'Follow me', 'o', 'They come along'], hold: ['pause', 'Stay here', 'o', 'They hold this place'], attack: ['target', 'Get them', 'o', 'They go for whoever you point at'], easynow: ['shield', 'Hold fire', 'o', 'Nobody shoots until you say so'], help: ['bell', 'Call for help', 'o', 'Marks you on the map of everyone close by and your crew'], watch: ['eye', 'Watch out', 'o', 'Marks what you point at for the others'], goodjob: ['star', 'Nice work', 'n', 'They earned it'],
};
/** The row that belongs to an option, where it isn't "me " and its id. */
const ROW = { idle: null, rob: 'me stickup', getout: 'me jack' };
const NAME = { police: 'Officer', swat: 'Officer', gang: 'Gang member', army: 'Soldier', guard: 'Guard', cartel: 'Cartel', tourist: 'Tourist', beach: 'Sunbather', runner: 'Runner', suit: 'Office worker' }, JOB = { clerk: 'Clerk', guard: 'Guard', boss: 'Manager', dance: 'Dancer', staff: 'Staff', guest: 'Customer' };
const PATIENCE = [90, 100, 85, 70, 55, 45];

export class Words {
  constructor(g) {
    this.g = g; g.words = this; this.H = null; this.feel = new WeakMap(); this.fired = -99; this.grace = 0; this.gave = 0; this.soft = false; this.mock = 0; this.mockT = -99; this.lied = -999; this.tried = false; this.pings = []; this.calls = []; this.killT = -99;
    g.on('shot', (a) => { if (a === g.player) { this.fired = g.time; this.gave = 0; } }); g.on('heat', (l) => { if (!l) this.tried = false; }); g.on('busted', () => { this.soft = !!this.gave; this.gave = 0; if (this.H) this.lose('free'); }); g.on('revive', () => { this.gave = 0; this.grace = 0; });
    g.on('death', (a, by) => { if (by === g.player && a !== by) this.killT = g.time; if (this.H?.a === a) { this.H = null; a.heldBy = null; g.hud?.note('Your hostage is dead. <b>Nothing holds the police back now.</b>', 'skull'); } else if (a === g.player && this.H) this.lose('free'); });
    g.on('dropActor', (a) => { if (this.H?.a === a) this.H = null; }); g.on('blips', (L) => { for (const q of this.pings) L.push({ x: q.x, z: q.z, icon: q.icon, col: q.col }); if (this.H && this.H.mode !== 'walk') L.push({ x: this.H.a.p.x, z: this.H.a.p.z, icon: 'lock', col: '#ffc145' }); });
  }
  // ---------------------------------------------------------------- who is there
  /** How frightening the player looks to a: 0 to 1. */
  threat(a) { const p = this.g.player, G = p.D, gun = G && G.cls !== 'melee' && G.cls !== 'thrown', d = a ? flat(a.p, p.p) : 5; if (!G) return 0.12; if (!gun) return G.cls === 'melee' ? 0.5 : 0.55; if (p.aim && (p.over === a || !a || d < 4 || Math.cos(Math.atan2(a.p.x - p.p.x, a.p.z - p.p.z) - p.yaw) > 0.9)) return 0.95; return d < 12 ? 0.7 : 0.45; }
  armed() { return this.threat(null) >= 0.5; }
  /** 0: does anything you say, 1: fears nobody. */
  nerve(a) { const m = a.ai || {}; if (a.grit === undefined) a.grit = HARD.has(a.sort) || COPS.has(a.sort) ? rr(0.6, 1) : m.brave !== undefined && !m.fixed ? m.brave * 0.85 : rr(0.1, 0.8); return a.grit; }
  /** Do they do it? */
  obeys(a, k = 0) { return this.threat(a) + k - this.nerve(a) * 0.55 + R() * 0.2 > 0.4; }
  odds(a, k = 0) { const x = this.threat(a) + k - this.nerve(a) * 0.55; return clamp((x + 0.2 - 0.4) / 0.2, 0, 1); }
  mood(a) { let f = this.feel.get(a); if (!f) this.feel.set(a, (f = { like: 0, ask: -99, rude: 0 })); return f; }
  front(max, ok) { const p = this.g.player, L = []; for (const q of this.g.actors.values()) { if (q === p || q.dead || q.gone || q.veh || q.hidden || q.human.rag || (ok && !ok(q))) continue; const dx = q.p.x - p.p.x, dz = q.p.z - p.p.z, d = Math.hypot(dx, dz); if (d > max || Math.abs(q.p.y - p.p.y) > 2.5) continue; const yaw = this.g.rig?.yaw ?? p.yaw, f = d < 1.5 ? 1 : (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d; if (f < -0.2) continue; L.push([d * (1.7 - 0.7 * f), q]); } return L.sort((a, b) => a[0] - b[0]).map((q) => q[1]); }
  sort(a) { const m = a.ai; if (a.kind === 'player') return 'player'; if (this.g.muscle?.list.has(a)) return 'friend'; if (COPS.has(a.sort)) return this.g.heat?.level && this.g.heat.cops.has(a) ? 'cops' : a.room !== undefined || a.mission ? 'extra' : 'cop'; if (a.mission || m?.hs || (m?.fixed && a.room === undefined)) return 'extra'; if (a.room !== undefined || m?.room !== undefined) return 'staff'; return HARD.has(a.sort) ? 'gang' : 'civ'; }
  /** Civilians who could be taken along. */
  grabs(a) { return !!a && !a.dead && !a.veh && !a.mission && a.kind !== 'player' && !COPS.has(a.sort) && !HARD.has(a.sort) && !a.friend && !(a.ai?.fixed && a.room === undefined) && a.sort !== 'guard' && !(this.man(a) && ['guard', 'boss'].includes(this.man(a).job)); }
  man(a) { const r = this.g.venues?.here; return r?.men?.find((q) => q.a === a) || null; }
  near(d) { let n = 0; for (const a of this.g.heat?.cops || []) if (!a.dead && !a.gone && flat(a.p, this.g.player.p) < d) n++; if (!n && this.g.heat?.level) for (const v of this.g.heat.units) if (!v.dead && !v.gone && flat(v.p, this.g.player.p) < d) n++; return n; }
  /** Who the next words are meant for. */
  who() {
    const g = this.g, p = g.player, h = g.heat?.level || 0, V = g.venues, room = V?.here, rob = room && !room.home && !room.lock ? room.rob : null, over = p.over, aimed = p.aim && over && !over.dead && over.p.distanceTo(p.p) < 18; if (this.H) return { kind: 'held', a: this.H.a };
    if (aimed && !over.body) { const s = this.sort(over); if (s === 'staff' && rob) return { kind: 'room', a: over, r: room }; return { kind: s, a: over, r: room }; } if (rob && (rob.mine || rob.by === p)) return { kind: 'room', a: this.front(9, (q) => this.man(q))[0] || null, r: room };
    const cop = h && this.front(26, (q) => COPS.has(q.sort))[0]; if (cop) return { kind: 'cops', a: cop }; const a = this.front(6.5)[0]; if (over?.body && over.speed < 7 && over.p.distanceTo(p.p) < (p.aim ? 14 : 6) && !over.dead && (over.npc || (over.driver && over.driver.kind !== 'player')) && !over.cop && !over.mission && over.type !== 'heli' && over.type !== 'plane' && (p.aim || !a)) return { kind: 'driver', v: over, a: over.driver || null };
    if (a) return { kind: this.sort(a), a, r: room }; if (h && this.near(45)) return { kind: 'cops', a: [...g.heat.cops].find((q) => !q.dead && !q.veh && flat(q.p, p.p) < 45) || null }; const f = [...(g.muscle?.list || [])].find((q) => !q.dead && flat(q.p, p.p) < 40); if (f) return { kind: 'friend', a: f, all: true }; return { kind: 'none', a: null };
  }
  /** What fits, clockwise from the top. The first one is what a second press of the button says. */
  options(T) {
    const g = this.g, a = T.a, m = a?.ai, arm = this.armed(), upset = m && ['call', 'fight', 'flee'].includes(m.mode), grab = arm && this.front(4.5, (q) => this.grabs(q))[0], L = this.list(T, a, m, arm, upset, grab); if (grab && !this.H && !L.includes('take') && !T.v) L.push('take'); void g; return L.filter((k, i) => L.indexOf(k) === i).slice(0, 8);
  }
  list(T, a, m, arm, upset, grab) {
    const g = this.g, h = g.heat?.level || 0; switch (T.kind) {
      case 'held': { const H = this.H, car = this.ride(9); return [H.mode === 'walk' ? 'calm' : 'walk', 'free', ...(car && !a.veh ? ['getin'] : []), ...(H.mode === 'wait' || a.veh ? [] : ['wait']), ...(h ? ['backoff', ...(H.deal ? [] : ['trade']), 'giveup'] : []), ...(H.mode === 'walk' ? [] : ['calm'])]; }
      case 'room': { const M = T.r.men.filter((q) => q.a && !q.a.dead && !q.a.gone), S = g.venues.st(T.r.id), L = ['faster']; if (T.r.safe && !S.sf && M.some((q) => q.safe)) L.push('opensafe'); L.push('crowd'); if (M.some((q) => q.job === 'guard' && !q.a.ai?.yield)) L.push('drop'); if (!S.al) L.push('button'); if (grab) L.push('take'); L.push('insult', 'calm'); if (g.heat?.level && this.near(60)) L.push('giveup'); return L; }
      case 'cops': return ['innocent', 'giveup', 'taunt', ...(g.muscle?.list.size ? ['attack', 'easynow'] : [])];
      case 'cop': return ['officer', 'thanks', 'decoy', 'copmock', 'sorry'];
      case 'gang': return m?.mode === 'fight' ? ['peace', 'drop', 'insult', ...(arm ? ['wallet'] : [])] : ['peace', 'nice', ...(arm ? ['drop', 'wallet'] : []), 'shoo', 'insult', 'hello'];
      case 'staff': return ['hello', 'nice', 'ask', ...(arm && T.r && !T.r.closed && !T.r.home && !T.r.lock ? ['rob'] : []), 'insult', 'thanks'];
      case 'extra': return ['hello', 'nice', 'thanks', 'insult'];
      case 'driver': return ['getout', 'nocall', 'insult', 'sorry'];
      case 'player': return ['hello', 'nice', 'follow', 'hold', 'watch', 'help', 'goodjob', 'insult'];
      case 'friend': return ['follow', 'hold', 'attack', 'easynow', 'goodjob', 'thanks'];
      case 'none': return ['idle', ...(g.net?.on ? ['help', 'watch'] : []), ...(h ? ['taunt', 'giveup'] : [])];
    }
    const aimed = this.threat(a) > 0.9, still = m && (m.mode === 'hands' || (m.mode === 'words' && (m.how === 'hands' || m.how === 'down'))); if (arm && !aimed && !upset && !still) return ['hello', 'nice', 'ask', 'insult', 'shoo', 'handsup', 'take', 'wallet'];
    if (still) return ['calm', 'sorry', 'nocall', 'ground', 'take', 'wallet', 'run', 'insult'];
    if (arm) { const n = this.crowd(12).length; return upset && !aimed ? ['nocall', 'calm', 'sorry', 'handsup', 'take', 'wallet', 'run', 'insult'] : ['handsup', 'calm', 'sorry', n > 2 ? 'crowd' : 'ground', 'take', 'wallet', 'nocall', 'run']; }
    return upset ? ['sorry', 'calm', 'nocall', 'shoo', 'insult', 'nice'] : ['hello', 'nice', 'ask', 'sorry', 'handsup', 'wallet', 'shoo', 'insult'];
  }
  /** Everything the wheel shows about one option. */
  card(id, T) { const [icon, label, tone, tip] = SAID[id]; return { id, icon, label, tone, tip: this.guess(id, T) || tip }; }
  guess(id, T) {
    const a = T.a, g = this.g; if (id === 'wallet' && T.kind === 'gang') return 'Their pride is worth more than your aim'; if (a && ['handsup', 'ground', 'wallet', 'take', 'shoo', 'run', 'nocall'].includes(id) && T.kind !== 'held') { const o = this.odds(a, id === 'shoo' || id === 'run' ? 0.3 : id === 'nocall' ? 0.15 : 0), t = SAID[id][3]; return `${t}. ${o > 0.95 ? 'They’ll do it' : o > 0.4 ? 'They might refuse' : this.armed() ? 'They look stubborn' : 'Not without a weapon in your hand'}`; }
    if (id === 'innocent' && (g.heat.level > 1 || g.time - this.fired < 30)) return 'Nobody will believe that now'; if (id === 'ask' && a && this.mood(a).like > 0) return 'They like you. Worth a try'; if (id === 'trade') return `Chances: ${['', 'very good', 'good', 'fair', 'poor', 'bad'][g.heat.level] || 'fair'}. ${SAID.trade[3]}`; return null;
  }
  title(T) {
    const a = T.a, g = this.g, m = a?.ai; if (T.kind === 'none') return ['Nobody here', 'Talk to yourself']; if (T.kind === 'driver') return ['Driver', T.v.speed < 1 ? 'Standing still' : 'Driving']; if (T.kind === 'held') { const H = this.H; return ['Your hostage', H.broke ? 'The police have stopped caring' : H.shield && g.heat?.level ? `The police hold back for ${Math.ceil(H.pat)} s` : H.calm > 1 ? 'Trusts you a little' : 'Scared to death']; }
    if (T.kind === 'room') { const q = a && this.man(a); return [q ? JOB[q.job] || 'Everyone' : 'Everyone', 'Everybody in here listens']; } if (T.kind === 'cops') return ['The police', this.gave ? 'About to arrest you' : g.heat.level > 1 ? 'Ready to shoot' : 'Want to arrest you']; if (T.kind === 'player') return [esc(a.name || 'Player'), 'Another player']; if (T.kind === 'friend') return [esc(T.all ? 'Your bodyguards' : a.name || 'Bodyguard'), a.ai?.post ? 'Holding this place' : 'Follows you'];
    const f = this.feel.get(a), q = this.man(a), n = q ? JOB[q.job] : NAME[a.sort] || (T.kind === 'gang' ? 'Tough one' : T.kind === 'extra' ? esc(a.name || 'Somebody') : 'Passer-by'), s = m?.mode === 'call' ? 'Calling the police!' : m?.mode === 'fight' ? 'Furious' : m?.mode === 'flee' ? 'Running away' : m?.mode === 'hands' || (m?.mode === 'words' && m.how !== 'stay') ? (m.how === 'go' ? 'Leaving' : m.how === 'post' ? 'Having a look' : 'Does what you say') : f?.like > 0 ? 'Likes you' : f?.rude ? 'Offended' : this.armed() && T.kind !== 'cop' ? 'Looks at your gun' : this.nerve(a) > 0.7 ? 'Looks sure of themselves' : 'Minds their own business'; return [n, s];
  }

  // ---------------------------------------------------------------- saying it
  /** Out loud, with everything that follows. */
  say(T, id) {
    const g = this.g, M = g.mouth, p = g.player; if (!SAID[id] || p.dead) return false; const row = id in ROW ? ROW[id] : SAY['me ' + id] ? 'me ' + id : id === 'hello' ? 'me hello' : null; if (!row) { M.small(); return true; } if (!M.out(row, true, true)) return false; const a = T.a, end = M.busy - g.time; this.t = g.time; if (a && a.kind !== 'player' && !a.dead) { M.face(a, end + 1.5); a.sayT = Math.max(a.sayT || 0, g.time + end + 1.5); }
    this.after(id === 'hello' || id === 'nice' ? end * 0.7 : Math.min(0.55, end * 0.5), () => this.act(T, id, Math.max(0.1, M.busy - g.time + 0.15))); return true;
  }
  after(s, f) { this.calls.push({ at: this.g.time + s, f }); }
  /** Somebody answers once the player is done talking. */
  back(a, k, s = 0.2) { this.after(s, () => { if (!a || a.dead || a.gone) return; a.sayT = 0; this.g.peds.say(a, k); }); }
  /** Grown-up lines are on: people lose it sooner, and it gets physical. */
  get wild() { return !!this.g.prof.set.adult; }
  /** A hard shove that puts the player on the ground, if they are still within reach. */
  shove(a, s) { this.after(s, () => { const p = this.g.player, x = p.p.x - a.p.x, z = p.p.z - a.p.z, d = Math.hypot(x, z) || 1; if (a.dead || a.gone || a.veh || p.dead || p.veh || d > 3.2 || Math.abs(p.p.y - a.p.y) > 1.2) return; a.face(Math.atan2(x, z), 99, 1); a.human.play('swing', 0.4); p.knock([x / d * 5, 2.2, z / d * 5], null, 1); this.g.sfx?.('punch', p.p); }); }
  /** Makes sure this game runs that person. */
  own(a) { const g = this.g; if (!a || a.dead || a.gone) return false; if (a.mode === 'remote') g.net?.claim(a); if (a.mode === 'remote') return false; if (!a.ai) g.peds.adopt(a, 'idle', a.p.x, a.p.z); return true; }
  /** Puts somebody on the spot: hands, down, stay or go. */
  put(a, how, t, o = {}) { const g = this.g, m = a.ai, P = g.peds; if (P.callers.has(a)) P.hang(a, 90); P.list.add(a); a.aim = false; a.hostile = false; m.mode = 'words'; m.how = how; m.t = t; m.fT = 0; m.hush = Math.max(m.hush || 0, g.time + t + (o.hush ?? 30)); m.x = o.x; m.z = o.z; m.next = o.next; a.emote = null; }
  crowd(d) { const p = this.g.player, L = []; for (const a of this.g.actors.values()) if (a !== p && !a.dead && !a.gone && !a.veh && !a.human.rag && flat(a.p, p.p) < d && Math.abs(a.p.y - p.p.y) < 3 && this.sort(a) === 'civ' && a.ai?.mode !== 'fight') L.push(a); return L; }
  act(T, id, end) {
    const g = this.g, a = T.a, p = g.player; if (p.dead || (a && (a.gone || a.dead) && T.kind !== 'room')) return; g.emit('said', id, T); if (id === 'help' || id === 'watch') return this.ping(id); if (id === 'take') return this.seize(a && this.grabs(a) && flat(a.p, p.p) < 5 ? a : this.front(4.5, (q) => this.grabs(q))[0], end); if (id === 'giveup') return this.yield(); if (id === 'taunt') return this.taunt();
    switch (T.kind) { case 'held': return this.H && this.lead(id, end); case 'room': return this.stickup(T, id, end); case 'cops': return id === 'innocent' ? this.innocent(a, end) : this.team(id); case 'cop': return this.officer(a, id, end); case 'friend': return this.team(id); case 'player': return ['follow', 'hold'].includes(id) ? this.ping(id) : 0; case 'driver': return this.driver(T.v, id, end); case 'none': return; case 'gang': return this.gang(a, id, end); case 'extra': return this.back(a, id === 'insult' ? 'back rude' : 'back hey', end); case 'staff': return id === 'rob' ? g.venues.start(T.r, p) : this.civ(a, id, end, true); }
    return this.civ(a, id, end);
  }

  // ---------------------------------------------------------------- people on the street
  civ(a, id, end, work) {
    const g = this.g, P = g.peds, p = g.player, now = g.time; if (!this.own(a)) return this.back(a, id === 'insult' ? 'back rude' : 'back hey', end); const m = a.ai, f = this.mood(a), calling = m.mode === 'call', cross = calling || m.mode === 'fight', busy = m.mode === 'words' || m.mode === 'hands', stay = () => { if (!work && !busy && m.mode !== 'flee' && a.emote !== 'sit') this.put(a, 'stay', end + 2.6, { hush: 20 }); };
    if (['handsup', 'ground', 'crowd', 'wallet', 'nocall', 'run', 'calm'].includes(id) && work) { this.back(a, 'back refuse', end); return; }
    switch (id) {
      case 'hello': if (cross) return this.back(a, 'back nosorry', end); f.like = Math.max(f.like, 0.3); m.hush = Math.max(m.hush || 0, now + 45); stay(); if (!work && !busy) a.emote = R() < 0.4 ? 'wave' : null; return this.back(a, work ? 'hello' : 'back hey', end);
      case 'nice': if (cross && R() > 0.3) return this.back(a, 'back nosorry', end); if (cross) this.put(a, 'stay', end + 3, { hush: 120 }); f.like = Math.min(3, f.like + 1); f.rude = 0; m.hush = Math.max(m.hush || 0, now + 120); stay(); this.back(a, 'back nice', end); if (f.like === 1) g.hud?.tip('liked', 'Somebody who likes you won’t call the police for a while and may have a tip if you ask.'); return;
      case 'thanks': return this.back(a, 'back hey', end);
      case 'ask': return this.tip(a, f, cross, end, stay);
      case 'sorry': { const grim = now - this.killT < 25 || GRIM.has(m.c?.k), k = grim ? 0.2 : m.mode === 'fight' ? 0.6 : 0.78; if (!cross && m.mode !== 'flee') { f.rude = 0; stay(); return this.back(a, 'back sorry', end); } if (R() < k + f.like * 0.1) { this.put(a, 'stay', end + 2.5, { hush: 180 }); f.rude = 0; if (calling) g.hud?.note('They <b>hung up</b>.', 'phone'); return this.back(a, 'back sorry', end); } return this.back(a, 'back nosorry', end); }
      case 'calm': if (calling && !this.obeys(a, 0.25)) return this.back(a, 'back nosorry', end); if (m.mode === 'flee' && R() < 0.35) return; m.hush = Math.max(m.hush || 0, now + 90); if (busy) { m.t = Math.max(m.t, 12); this.back(a, 'held calm', end); return; } this.put(a, 'stay', end + 5, { hush: 90 }); return this.back(a, this.armed() ? 'held calm' : 'back sorry', end);
      case 'shoo': case 'run': if (!this.obeys(a, 0.3)) { f.rude++; return this.temper(a, f, end, 'back refuse'); } this.put(a, 'go', id === 'run' ? 16 : 9, { hush: 60, x: p.p.x, z: p.p.z }); if (id === 'run') this.back(a, 'back obey', end); return;
      case 'insult': f.rude++; f.like = Math.min(0, f.like - 1); return this.temper(a, f, end, 'back rude');
      case 'nocall': { const L = this.armed() ? [a, ...this.crowd(10).filter((q) => q !== a)] : [a]; let n = 0, yes = false; for (const q of L) { if (!this.own(q) || !this.obeys(q, 0.15)) continue; if (q === a) yes = true; if (q.ai.mode === 'call') { this.put(q, 'hands', 6, { hush: 280 }); n++; } else q.ai.hush = g.time + 280; } for (const [v] of P.wheels) if (this.armed() && flat(v.p, p.p) < 16) { P.wheels.delete(v); n++; } if (n) g.hud?.note(n > 1 ? `<b>${n} people</b> hung up.` : 'They <b>hung up</b>.', 'phone'); if (yes && m.mode !== 'words' && !busy) this.put(a, 'hands', 5, { hush: 280 }); return this.back(a, yes ? 'back obey' : 'back refuse', end); }
      case 'crowd': case 'ground': case 'handsup': { const L = id === 'crowd' ? this.crowd(13) : [a]; let n = 0; for (const q of L) if (this.own(q) && this.obeys(q)) { this.put(q, id === 'handsup' ? 'hands' : 'down', id === 'handsup' ? 14 : 26, { hush: 60 }); n++; } if (L.length > 1) g.hud?.note(`<b>${n} of ${L.length}</b> got down.`, 'people'); if (!n || (id !== 'crowd' && !n)) return this.temper(a, f, end, 'back refuse', true); this.back(L.includes(a) && m.mode === 'words' ? a : L.find((q) => q.ai.mode === 'words'), 'back obey', end); return; }
      case 'wallet': if (!this.obeys(a)) { f.rude++; if (!m.robbed) g.heat?.crime('petty', { at: a.p, who: a }); return this.temper(a, f, end, 'back refuse', true); } if (m.robbed || f.broke) { this.put(a, 'hands', 6); return this.back(a, 'back refuse', end); } f.broke = m.robbed = true; this.put(a, 'hands', 7, { hush: 0 }); a.human.play('grab', 0.5); return this.after(Math.min(0.9, end), () => { if (!a.dead && !a.gone) g.emit('mug', a); });
    }
  }
  /** What offended people do, by nerve. */
  temper(a, f, end, row, hold) { const g = this.g, p = g.player, m = a.ai, n = this.nerve(a) + f.rude * 0.08 - (this.threat(a) > 0.5 ? 0.35 : 0), mad = this.wild && row === 'back rude', hot = n > (mad ? 0.45 : 0.72) && !hold; this.back(a, mad && hot ? 'back rage' : mad && this.threat(a) > 0.5 && R() < 0.6 ? 'back panic' : row, end); if (hot) { if (mad) this.shove(a, end + 1.6); this.after(end + 0.8, () => { if (a.dead || !a.ai || a.gone || a.ai.mode === 'held') return; if (g.peds.callers.has(a)) g.peds.hang(a, 20); m.mode = 'fight'; m.foe = p; m.t = 14; a.hostile = true; a.emote = null; }); return; } if (n > 0.3 || hold) { if (m.mode !== 'fight' && m.mode !== 'call') this.put(a, 'stay', end + 1.8, { hush: 0, next: 'go' }); return; } this.put(a, 'go', 8, { hush: 0, x: p.p.x, z: p.p.z }); }
  tip(a, f, cross, end, stay) {
    const g = this.g, p = g.player, now = g.time; stay(); if (cross || f.rude > 1 || now - f.ask < 90 || R() > 0.45 + f.like * 0.3) { if (!cross) f.ask = now; return this.back(a, cross ? 'back nosorry' : 'back notip', end); } f.ask = now; this.back(a, 'back tip', end); const V = g.venues, bag = (V?.bag || 0) > 0; let q, n;
    if (g.heat?.level) { q = nearestPoi(p.p.x, p.p.z, ['spray']); n = 'a spray shop. New paint, new papers'; } else if (bag && g.fence?.closest()) { const s = g.fence.closest(); q = { x: s[1], z: s[2] }; n = 'somebody who buys what’s in your bag'; } else if (p.hp < p.maxHp * 0.5) { q = nearestPoi(p.p.x, p.p.z, ['hospital', 'pharmacy']); n = 'somewhere to get patched up'; } else { q = nearestPoi(p.p.x + rr(-350, 350), p.p.z + rr(-350, 350), ['bank', 'jewel', 'casino', 'pawn', 'store', 'museum', 'gas']); n = `${esc(q?.label || 'a place')}. Lots of cash, they say`; }
    if (q) this.after(end + 0.9, () => { g.maps?.setWay(q.x, q.z); g.hud?.note(`Marked on your map: <b>${n}</b>`, 'find'); g.sfx?.('msg'); });
  }

  gang(a, id, end) {
    const g = this.g, p = g.player, now = g.time; if (!this.own(a)) return this.back(a, 'gang', end); const m = a.ai, f = this.mood(a), all = []; for (const q of g.actors.values()) if (!q.dead && !q.veh && q.ai && !q.mission && q.mode !== 'remote' && !q.ai.fixed && q.sort === a.sort && flat(q.p, a.p) < 18) all.push(q);
    if (id === 'peace' || id === 'nice' || id === 'hello') { const sore = now - (a.lastHit?.t ?? -99) < 12 || now - this.killT < 20, ok = m.mode === 'fight' ? !sore && id === 'peace' && R() < 0.7 : R() < 0.85 - f.rude * 0.25; if (!ok) return this.back(a, 'gang hot', end); for (const q of all) { q.ai.cool = now + 90; if (q.ai.mode === 'fight') { q.hostile = q.aim = false; q.equip?.(null); this.put(q, 'stay', end + 2, { hush: 60 }); } } if (m.mode !== 'words') this.put(a, 'stay', end + 2, { hush: 60 }); return this.back(a, 'gang ok', end); }
    if (id === 'drop' || id === 'wallet') { if (this.obeys(a, 0.05)) { const w = a.gun || a.pack; if (id === 'drop' && w) { g.life?.drop('gun', a.p.x + 0.6, a.p.y + 0.5, a.p.z + 0.4, w); a.pack = null; a.equip(null); } this.put(a, 'hands', 9, { hush: 60 }); if (id === 'wallet' && !m.robbed) { m.robbed = true; this.after(0.8, () => { if (!a.dead) g.emit('mug', a); }); } return this.back(a, 'gang drop', end); } this.back(a, 'gang nodrop', end); return this.after(end * 0.6, () => { if (!a.dead && a.ai) g.peds.provoke(a, p); }); }
    f.rude++; if (id === 'shoo' && R() < 0.3) { this.back(a, 'gang ok', end); return this.put(a, 'go', 8, { x: p.p.x, z: p.p.z }); } const wild = this.wild; this.back(a, wild ? 'gang rage' : 'gang hot', end); if (wild && !this.armed()) this.shove(a, end + 1.2); this.after(end + (wild ? 1.5 : 0.3), () => { for (const q of all) if (!q.dead && q.ai && (q === a || R() < (wild ? 0.95 : 0.6))) { q.ai.cool = 0; g.peds.provoke(q, p); } });
  }

  driver(v, id, end) {
    const g = this.g, p = g.player; if (!v || v.gone || v.dead || !v.npc) return; if (g.net && v.mode === 'remote') g.net.claim(v); if (v.mode === 'remote') return; g.peds.wheels.has(v) && id === 'sorry' && R() < 0.5 && g.peds.wheels.delete(v); if (id === 'nocall') { const n = g.peds.wheels.delete(v); if (n) g.hud?.note('They <b>hung up</b>.', 'phone'); return; } v.wake?.(); const d = v.driver; if (!d || d.kind === 'player') return; if (id === 'insult') { if (!this.wild) { this.back(d, 'honk', end); return; } if (this.armed() || v.speed > 7 || R() > 0.35 + this.nerve(d) * 0.5) { if (v.ai) v.ai.rush = 9; this.back(d, R() < 0.5 ? 'drive rage' : 'honk', end); return; } v.ctl.thr = 0; v.ctl.hand = 1; if (v.ai) v.ai.calm = 6; this.back(d, 'drive out', end); this.after(end + 1.6, () => { if (v.gone || v.driver !== d || d.dead || p.dead) return; d.leave(false); v.npc = null; v.keep = false; g.traffic?.cars.delete(v); v.ai = null; v.ctl.hand = 1; g.sfx?.('door', v.p); g.peds.adopt(d, 'fight', p.p.x, p.p.z, p); d.ai.t = 18; d.hostile = true; }); return; } if (id !== 'getout') return;
    if (this.threat(null) - this.nerve(d) * 0.4 + R() * 0.2 > 0.35 && v.speed < 7) { v.ctl.thr = 0; v.ctl.hand = 1; if (v.ai) v.ai.calm = 6; this.after(0.35, () => { if (v.gone || v.driver !== d || d.dead) return; const at = { x: v.p.x, y: v.p.y, z: v.p.z }; d.leave(false); v.npc = null; v.keep = false; g.traffic?.cars.delete(v); v.ai = null; v.ctl.hand = 1; g.sfx?.('door', v.p); g.peds.adopt(d, 'flee', p.p.x, p.p.z, p); g.heat?.crime('jack', { at, who: d }); this.back(d, 'jack', 0.3); }); return; } if (v.ai) v.ai.rush = 9; this.back(d, 'back refuse', end * 0.7);
  }

  // ---------------------------------------------------------------- during a robbery
  stickup(T, id, end) {
    const g = this.g, r = T.r, V = g.venues, now = g.time, b = r.rob, men = r.men.filter((q) => q.a?.ai && !q.a.dead && q.a.mode !== 'remote'), a = T.a, S = V.st(r.id); if (!b) return; b.last = now; const clerks = men.filter((q) => q.job === 'clerk' || q.job === 'boss'), one = clerks.find((q) => q.a === a) || clerks[0], ans = (k, q = one) => q && this.back(q.a, k, end);
    switch (id) {
      case 'faster': b.warn = now + end; for (const q of clerks) { q.a.ai.press = now + 6; q.a.ai.fear = Math.max(q.a.ai.fear || 0, 1); } return ans('back obey');
      case 'opensafe': { const q = men.find((o) => o.safe) || one; if (!q) return; if (q.a.ai.nerve && R() < 0.5) return ans('back refuse', q); q.a.ai.first = 'safe'; q.a.ai.fear = 1; q.a.ai.go = true; q.a.ai.press = now + 9; b.warn = now; g.hud?.note('The <b>safe</b> first, then the till.', 'bank'); return ans('safe', q); }
      case 'button': for (const q of clerks) { q.a.ai.noBtn = now + 28; q.a.ai.press = Math.max(q.a.ai.press || 0, now + 2); } return ans(S.al ? 'back refuse' : 'back obey');
      case 'calm': for (const q of men) { const m = q.a.ai; if (m.nerve && R() < 0.7) m.nerve = false; m.noBtn = Math.max(m.noBtn || 0, now + 12); m.easy = now + 60; } return ans('held calm', men.find((q) => q.a === a) || one);
      case 'crowd': { let n = 0; for (const q of men) if (['guest', 'staff', 'dance'].includes(q.job)) { const m = q.a.ai; m.n = now - 1; if (m.plan === 'run' && R() < 0.15) continue; m.plan = 'cower'; m.den = null; m.held = 0; m.easy = now + 60; q.a.ai.scare = now + 30; n++; } const q = men.find((o) => o.a.ai.plan === 'cower'); if (n) g.hud?.note(`<b>${n}</b> ${n > 1 ? 'people stay' : 'person stays'} on the floor.`, 'people'); return q && this.back(q.a, 'back obey', end); }
      case 'drop': { let ok = 0, no = null; for (const q of men) { if (q.job !== 'guard') continue; const m = q.a.ai; if (m.yield) continue; const k = (this.threat(q.a) > 0.9 ? 0.8 : 0.4) - (m.gun ? 0.35 : 0) - (m.hit ? 0.2 : 0); if (R() < k) { m.yield = m.tried = true; m.gun = false; m.press = now + 14; q.a.aim = q.a.hostile = false; q.a.equip(null); q.a.emote = 'hands'; ok++; this.back(q.a, 'yield', end); } else { m.tried = true; no = q.a; } } if (no) this.back(no, 'gang nodrop', end); if (ok) g.hud?.note(ok > 1 ? `<b>${ok} guards</b> put their guns down.` : 'The guard <b>put the gun down</b>.', 'guns'); return; }
      case 'insult': if (one && R() < 0.25 && one.a.ai.nerve === undefined) one.a.ai.nerve = true; b.warn = now; return ans('back rude');
    }
  }

  // ---------------------------------------------------------------- the police
  officer(a, id, end) {
    const g = this.g, p = g.player, now = g.time, f = this.mood(a); if (!this.own(a)) return this.back(a, 'cop hey', end); const stay = () => { if (a.ai.mode !== 'words' || a.ai.how !== 'post') this.put(a, 'stay', end + 2.5); };
    if (id === 'officer' || id === 'thanks') { f.like = Math.min(2, f.like + 1); this.mock = Math.max(0, this.mock - 1); stay(); return this.back(a, 'cop hey', end); } if (id === 'sorry') { this.mock = Math.max(0, this.mock - 1); stay(); return this.back(a, this.mock ? 'cop belief' : 'cop hey', end); }
    if (id === 'decoy') { if (now - this.lied < 170) { stay(); this.lied -= 40; return this.back(a, 'cop again', end); } this.lied = now; const q = rr(0, 6.28), d = rr(48, 70); let x = p.p.x + Math.sin(q) * d, z = p.p.z + Math.cos(q) * d; const e = this.away(p.p, d); if (e) [x, z] = e; let n = 0; for (const o of [...g.peds.list]) if (COPS.has(o.sort) && !o.dead && !o.veh && o.mode !== 'remote' && !o.ai?.fixed && flat(o.p, a.p) < 18) { this.put(o, 'post', 26, { x: x + rr(-3, 3), z: z + rr(-3, 3) }); n++; } g.hud?.note(n > 1 ? `<b>${n} officers</b> run off to have a look. You have about half a minute.` : 'The officer <b>runs off to have a look</b>. You have about half a minute.', 'eye'); return this.back(a, 'cop decoy', end * 0.8); }
    if (id === 'copmock') { stay(); if (f.like > 0) { f.like = 0; return this.back(a, 'cop warned', end); } this.mock = now - this.mockT > 150 ? 1 : this.mock + 1; this.mockT = now; if (this.mock < 2) return this.back(a, 'cop warned', end); const n = Math.min(this.mock < 3 ? 100 : 250, g.prof.cash); this.back(a, this.wild ? 'cop rage' : n > 0 ? 'cop fine' : 'cop warned', end); if (this.wild && this.mock > 2) this.shove(a, end + 1.3); if (n > 0) this.after(end + 1, () => { if (g.life.pay(n)) g.hud?.note(`Disorderly conduct: <b>${fmtMoney(n)}</b>`, 'police'); }); }
  }
  /** Somewhere on a sidewalk about that far off. */
  away(q, d) { const P = nearestPoi(q.x + rr(-1, 1) * d, q.z + rr(-1, 1) * d, null), l = P ? Math.hypot(P.x - q.x, P.z - q.z) : 0; return P && l > 30 && l < 120 ? [P.x + (P.fx || 0) * 2, P.z + (P.fz || 0) * 2] : null; }
  innocent(a, end) {
    const g = this.g, H = g.heat, p = g.player, calm = H.level === 1 && g.time - this.fired > 30 && !p.gun && !(H.pin > 0) && !g.prof.mask?.on, ok = calm && !this.tried && R() < 0.5; this.tried = true; if (!ok) return this.back(a, 'cop doubt', end); this.grace = g.time + end + 2; this.back(a, 'cop belief', end); this.after(end + 0.6, () => { if (H.level !== 1 || p.dead) return; H.clear(false); H.safe = g.time + 6; g.hud?.note('They <b>believe you</b>.', 'check'); });
  }
  yield() { const g = this.g, p = g.player; if (!g.heat?.level) return; if (this.H) this.lose('free'); if (p.veh) return; p.equip(null); g.hud?.weapon?.(true); p.emote = 'hands'; this.gave = g.time; g.hud?.tip('gaveup', 'Stand still with your hands up. The police hold their fire and bail costs half. Move, and it’s off.'); const a = g.talk?.cops(p.p, 40); if (a) this.back(a, 'cop quiet', 1.4); }
  taunt() { const g = this.g, H = g.heat; if (!H?.level) return; H.hide = 0; H.mark(g.player.p); H.t = Math.min(H.t, 1); g.hud?.note('Every officer around <b>knows where you are</b>.', 'flame'); const a = g.talk?.cops(g.player.p, 50); if (a) this.back(a, 'cop', 1); }
  /** One officer facing somebody with a hostage, or somebody they just made a deal with. Called instead of fighting. */
  stand(a, p, dt, d) {
    const g = this.g, H = this.H, m = a.ai, far = this.grace > g.time ? 30 : H?.deal > g.time ? 27 : H?.room > g.time ? 19 : 12.5, dx = (a.p.x - p.p.x) / (d || 1), dz = (a.p.z - p.p.z) / (d || 1), see = sees(g, a, p, 70); m.post = null; m.raid = false; a.emote = null; a.crouch = false; a.aim = see && !(this.grace > g.time);
    if (d < far - 1.5) { a.wx = dx * (d < far * 0.6 ? 4 : 2.4); a.wz = dz * (d < far * 0.6 ? 4 : 2.4); a.face(Math.atan2(-dx, -dz), 7, dt); } else if (d > far + 5 || !see) walkTo(a, p.p.x, p.p.z, 4.4, dt); else { a.wx = a.wz = 0; a.face(Math.atan2(-dx, -dz), 7, dt); a.pitch = 0; } if (H && !(this.grace > g.time) && (this.yell || 0) < g.time && d < 32) { this.yell = g.time + rr(6, 10); a.sayT = 0; g.peds.say(a, 'cop held'); } return 0;
  }
  /** Do the police hold their fire right now? */
  get shield() { return !!this.H?.shield || this.grace > this.g.time; }

  // ---------------------------------------------------------------- hostages
  /** The closest car somebody could be told to get into. */
  ride(max) { const p = this.g.player; if (p.veh) return p.veh.seats.some((q, i) => i > 0 && !q) ? p.veh : null; const v = p.nearest(max); return v && v.type !== 'heli' && v.type !== 'plane' && v.speed < 3 && !v.driver && v.seats.some((q, i) => i > 0 && !q) ? v : null; }
  seize(a, end) {
    const g = this.g, p = g.player, now = g.time; if (!a || this.H) return; if (!this.obeys(a, 0.2)) return this.own(a) ? this.temper(a, this.mood(a), end, 'back refuse', true) : 0; const r = g.venues?.here, q = this.man(a); if (q && r) { if (a.mode === 'remote') g.net?.claim(a); if (a.mode === 'remote') return; if (!r.rob) g.venues.start(r, p); g.venues.release(a, r, q, p); } if (!this.own(a)) return; const P = g.peds; if (P.callers.has(a)) P.hang(a, 60); P.list.add(a);
    a.emote = null; a.aim = a.hostile = false; a.heldBy = p; const b = this.nerve(a); a.ai = { mode: 'held', fixed: true, stay: true, brave: b, hush: now + 200 }; this.H = { a, mode: 'walk', t: now, far: 0, bare: 0, calm: 0, pat: PATIENCE[g.heat?.level || 0], shield: false, deal: 0, room: 0, asks: -99, backs: 0 }; g.heat?.crime('hostage', { at: a.p, who: null }); this.back(a, 'held', end); g.sfx?.('grab', a.p); g.emit('hostage', a);
    g.hud?.tip('held1', '[horn] tells your hostage what to do: wait, get in the car, calm down. As long as you hold them and don’t shoot, the police hold their fire too.'); g.hud?.tip('held2', 'The police won’t wait for ever. Make a deal with them: they pull back, you let the hostage go, and you get a head start.');
  }
  lead(id, end) {
    const g = this.g, p = g.player, H = this.H, a = H.a, now = g.time; switch (id) {
      case 'walk': H.mode = 'walk'; H.v = null; if (a.veh && a.veh !== p.veh) a.leave(false); return this.back(a, 'back obey', end); case 'wait': H.mode = 'wait'; H.v = null; H.t = now; return this.back(a, 'held', end);
      case 'getin': H.v = this.ride(10); if (!H.v) return; H.mode = 'car'; H.t = now; return this.back(a, 'back obey', end); case 'calm': H.calm = Math.min(3, H.calm + 1); if (H.calm < 3) H.pat += 6; return this.back(a, 'held calm', end); case 'free': return this.lose('free', end);
      case 'backoff': { if (H.backs++ < 2) { H.room = now + 18; H.pat += 9; g.hud?.note('The police <b>step back</b>.', 'police'); const c = g.talk?.cops(p.p, 40); if (c) this.back(c, 'cop held', end); } else { H.pat -= 6; const c = g.talk?.cops(p.p, 40); if (c) this.back(c, 'cop nodeal', end); } return; }
      case 'trade': { const L = g.heat?.level || 1, c = g.talk?.cops(p.p, 60) || [...(g.heat?.cops || [])].find((q) => !q.dead && !q.veh); if (now - H.asks < 20 || !L) { if (c) this.back(c, 'cop nodeal', end); return; } H.asks = now; if (R() < 0.98 - L * 0.13 + H.calm * 0.04 && !H.broke) { H.deal = now + end + 45; H.pat = Math.max(H.pat, 50); if (c) this.back(c, 'cop deal', end); g.hud?.note('<b>Deal.</b> They pull back. Let the hostage go within 45 seconds and you get a head start.', 'people'); } else { if (c) this.back(c, 'cop nodeal', end); H.pat -= 10; g.hud?.note('<b>No deal.</b> Try again in a little while.', 'people'); } }
    }
  }
  /** Not a hostage any more. how: free, or ran. */
  lose(how, end = 0.2) {
    const g = this.g, H = this.H, a = H?.a, p = g.player; if (!H) return; this.H = null; a.heldBy = null; if (a.dead || a.gone) return; if (a.veh) a.leave(false); a.emote = null; a.ai = { mode: 'flee', x: p.p.x, z: p.p.z, t: 14, fT: 0, brave: 0.2, hush: how === 'free' ? g.time + 60 : 0 }; g.peds.list.add(a); if (how === 'ran') { g.hud?.note('Your hostage <b>got away</b>.', 'people'); a.sayT = 0; g.peds.say(a, 'held free'); const c = g.heat?.crime('hostage', { at: a.p, who: a }); if (c) g.peds.phone(a, c); return; }
    this.back(a, 'held free', Math.max(0.3, end)); const T = g.heat; if (!T?.level || p.dead || p.busted) return; const c = g.talk?.cops(p.p, 60); if (c) this.back(c, 'cop freed', end + 1.6); if (H.deal > g.time) { this.grace = g.time + 11; const l = T.level; if (l < 2) { T.clear(false); T.safe = g.time + 6; g.hud?.note('A deal is a deal. <b>They let you go.</b>', 'check'); } else { T.set(l - 1); g.hud?.note('A deal is a deal. <b>You have ten seconds.</b> Run!', 'speed'); } } else if (H.shield) { T.pts *= 0.92; T.sync(); this.grace = g.time + 4; }
  }
  /** Where a hostage goes. Called from peds.js for as long as they are on foot. */
  held(a, dt) {
    const g = this.g, H = this.H, p = g.player; if (!H || H.a !== a) { a.heldBy = null; a.ai = { mode: 'flee', x: p.p.x, z: p.p.z, t: 10, fT: 0, brave: 0.2 }; return; } a.aim = false; const hands = () => { a.emote = 'hands'; };
    if (H.mode === 'car' && H.v) { const v = H.v, s = v.seats.findIndex((q, i) => i > 0 && !q); if (v.gone || v.dead || s < 0) { H.mode = 'walk'; return; } a.emote = null; const l = walkTo(a, v.p.x, v.p.z, 3.4, dt); if (l < v.body.W / 2 + 1.7 || l < v.body.L / 2 + 0.8) a.enter(v, s); return; }
    if (H.mode === 'wait') { a.wx = a.wz = 0; a.emote = H.calm > 1 ? 'sit' : 'cower'; return; }
    if (p.veh) { const v = p.veh, s = v.seats.findIndex((q, i) => i > 0 && !q); if (s > 0 && v.speed < 7 && !v.air) { a.emote = null; const l = walkTo(a, v.p.x, v.p.z, 5, dt); if (l < v.body.W / 2 + 1.9 || l < v.body.L / 2 + 0.8) a.enter(v, s); } else hands(); return; }
    const y = p.yaw, x = p.p.x + Math.sin(y) * 0.62 + Math.cos(y) * 0.4, z = p.p.z + Math.cos(y) * 0.62 - Math.sin(y) * 0.4, dx = x - a.p.x, dz = z - a.p.z, d = Math.hypot(dx, dz); if (d > 1.7) { a.emote = null; walkTo(a, x, z, d > 4 ? 6 : 4.6, dt); return; } hands(); const k = Math.min(d * 7, 5.6); a.wx = d > 0.06 ? dx / d * k + p.v.x * 0.5 : p.v.x; a.wz = d > 0.06 ? dz / d * k + p.v.z * 0.5 : p.v.z; a.face(y, 10, dt);
  }
  /** Somebody who was told something. Called from peds.js. */
  mind(a, m, dt, me) {
    const g = this.g, face = () => { a.wx = a.wz = 0; if (me) a.face(Math.atan2(me.p.x - a.p.x, me.p.z - a.p.z), 6, dt); }, over = m.t < 0; switch (m.how) {
      case 'hands': face(); a.emote = 'hands'; break; case 'down': a.wx = a.wz = 0; a.emote = 'cower'; break; case 'stay': face(); if (a.emote === 'hands' || a.emote === 'cower') a.emote = null; break; case 'go': a.emote = null; flee(g, a, m.x ?? me.p.x, m.z ?? me.p.z, dt, 4.8); break; case 'post': a.emote = null; if (walkTo(a, m.x, m.z, 5, dt) < 2) { a.wx = a.wz = 0; a.lookY = Math.sin(g.time * 1.6) * 0.9; } break; }
    if (!over) return; a.emote = null; const scared = m.how === 'hands' || m.how === 'down'; if (scared || m.next === 'go') { m.mode = 'flee'; m.x = me.p.x; m.z = me.p.z; m.t = scared ? 10 : 3; m.fT = 0; m.next = null; } else g.peds.rejoin(a);
  }

  // ---------------------------------------------------------------- your own people and other players
  team(id) {
    const g = this.g, M = g.muscle, p = g.player; if (!M?.list.size) return; const L = [...M.list].filter((a) => !a.dead); if (id === 'follow') { for (const a of L) a.ai.post = null; M.cease = 0; } else if (id === 'hold') { for (const a of L) a.ai.post = [a.p.x, a.p.z]; g.hud?.note(L.length > 1 ? 'Your bodyguards <b>hold this place</b>.' : `<b>${esc(L[0].name)}</b> holds this place.`, 'people'); }
    else if (id === 'easynow') { M.cease = g.time + 90; M.foe = null; for (const a of L) a.aim = false; g.hud?.note('They <b>hold their fire</b>, whatever happens. For a minute and a half.', 'shield'); } else if (id === 'attack') { let t = p.over?.body ? p.over.driver : p.over; if (!t || t === p || M.list.has(t) || t.dead) { let bd = 60; t = null; for (const a of g.actors.values()) if (a.hostile && !a.dead && !a.friend && a.kind !== 'player') { const d = flat(a.p, p.p); if (d < bd) { bd = d; t = a; } } } if (!t) { g.hud?.note('Point at somebody first.', 'target'); return; } M.cease = 0; M.foe = t; M.foeT = g.time + 40; for (const a of L) a.ai.post = null; } else if (id === 'goodjob' || id === 'thanks') for (const a of L) { a.emote = 'salute'; this.after(1.6, () => { if (a.emote === 'salute') a.emote = null; }); }
  }
  ping(id) { const g = this.g, p = g.player, at = id === 'watch' && p.target ? p.target : p.p, far = Math.hypot(at.x - p.p.x, at.z - p.p.z) > 180, q = far ? p.p : at; if (!g.net?.on) return; g.net.tell({ t: 'pg', k: id, x: Math.round(q.x * 10) / 10, z: Math.round(q.z * 10) / 10 }); if (id === 'help' || id === 'watch') g.hud?.note(id === 'help' ? 'Players close by and your crew <b>see where you are</b>.' : 'The others <b>see the spot on their map</b>.', id === 'help' ? 'bell' : 'eye'); }
  /** Another player wants something. */
  heard(P, k, x, z) { const g = this.g, p = g.player; if (!p || !P.a) return; const mate = g.net.crew?.has?.(P.id), d = Math.hypot(P.a.p.x - p.p.x, P.a.p.z - p.p.z); if (!mate && d > (k === 'help' ? 350 : 60)) return; const T = { help: ['needs help', 'bell', '#ff2e63'], watch: ['says: watch out', 'eye', '#ffc145'], follow: ['wants you to follow', 'arrow', '#1fb5a8'], hold: ['wants you to wait here', 'pause', '#1fb5a8'] }[k]; if (!T) return; g.hud?.note(`<b>${esc(P.name)}</b> ${T[0]}.`, T[1]); g.sfx?.('msg'); this.pings = this.pings.filter((q) => q.id !== P.id); this.pings.push({ id: P.id, x, z, icon: T[1], col: T[2], till: g.time + (k === 'help' ? 40 : 18) }); }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g, p = g.player, now = g.time; for (let i = this.calls.length - 1; i >= 0; i--) if (this.calls[i].at < now) { const [q] = this.calls.splice(i, 1); if (q.at > now - 4) q.f(); } if (this.pings.length) this.pings = this.pings.filter((q) => q.till > now); if (!p) return; if (this.gave && (p.emote !== 'hands' || p.veh || p.dead || !g.heat?.level)) { this.gave = 0; if (g.heat?.level && !p.busted && !p.dead) g.hud?.note('You’re <b>not giving up</b> after all.', 'police'); }
    const H = this.H; if (!H) return; const a = H.a, v = p.veh, d = flat(a.p, p.p), L = g.heat?.level || 0; if (a.gone || a.dead) { this.H = null; return; } if (a.mode === 'remote') { this.H = null; a.heldBy = null; return; } if (a.veh) { if (v && v !== a.veh) { a.leave(false); H.mode = 'walk'; H.v = null; } else if (v === a.veh) { H.mode = 'walk'; H.v = null; H.rode = true; } else if (H.mode !== 'car' && H.rode) { H.rode = false; a.leave(false); } } else H.rode = false; if (a.human.rag) return;
    // do they stay?
    const lead = H.mode === 'walk' && !a.veh, bare = !this.armed() && !a.veh; H.bare = bare ? H.bare + dt : 0; H.far = lead && d > 9 ? H.far + dt : 0; const alone = H.mode !== 'walk' && d > 14 && now - H.t > 35 + H.calm * 25; if (H.far > 5 || H.bare > 12 + H.calm * 7 || alone || d > 120) return this.lose('ran'); if (H.bare > 6 && !H.told) { H.told = true; g.hud?.note('Without a weapon in your hand your hostage <b>won’t stay long</b>.', 'people'); }
    // and do the police wait?
    const close = (lead && d < 2.6) || (a.veh && a.veh === v), cops = L ? this.near(60) : 0; if (L && cops && close && !H.broke) { H.pat -= dt * (H.deal > now ? 0.4 : 1); if (H.pat < 15 && !H.warned) { H.warned = true; g.hud?.note('The police are <b>losing patience</b>. Make a deal or get out of here.', 'police'); } if (H.pat <= 0) { H.broke = true; const c = g.talk?.cops(p.p, 50); if (c) this.back(c, 'cop nodeal', 0); g.hud?.note('<b>The police are done waiting.</b>', 'police'); } } else if (!cops && !H.broke) H.pat = Math.min(PATIENCE[L] + 20, H.pat + dt * 0.5); H.shield = close && !H.broke && now - this.fired > 4; H.close = close && lead; if (R() < dt * 0.06 && close) g.peds.say(a, H.calm > 1 ? 'held calm' : 'held');
  }
}
