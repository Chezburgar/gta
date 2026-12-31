// Doing jobs together. Heists and hits run on the starter's computer and the
// crew sees the same goals; races and brawls run everywhere from a shared start.
import { clamp, esc } from '../core/util.js';
import { JOBS } from '../data/jobs.js';

const TAGS = ['<b>', '</b>', '<em>', '</em>', '<br>', '<span>', '</span>', '<div class="r">', '<div class="r on">', '</div>'].map((t) => [esc(t), t]);
/** Text that came from another player, with only these few tags left alive. */
export const tidy = (h, n = 3000) => { let s = esc(String(h ?? '').slice(0, n)); for (const [a, b] of TAGS) s = s.replaceAll(a, b); return s.replace(/&amp;(amp|lt|gt|quot|#39);/g, '&$1;'); };
const fin = (x, lo, hi, d = 0) => { x = +x; return Number.isFinite(x) ? clamp(x, lo, hi) : d; }, ICON = /^[a-z]{1,10}$/;
/** 'own': everyone plays their own copy. 'co': one shared script. */
export const shareOf = (j) => (j.pts || j.score || j.zone ? 'own' : j.co ? 'co' : null);

export function crewWork(net) {
  const g = net.g; let want = null, t = 0, last = '', lastT = 0; const J = () => g.jobs, cur = () => g.jobs?.cur, names = (c) => { const o = {}; for (const id of c.list) o[id] = id === net.id ? g.prof.name : net.peers.get(id)?.name || c.names?.[id] || 'Player'; return o; }, crew = (c, m) => { for (const id of c.list) if (id !== net.id) net.tellTo(id, m); };
  const side = (c) => { const co = shareOf(c.def) === 'co', team = co && c.list.length > 1 ? 'crew' : null; J().crewIds.clear(); for (const id of c.list) if (id !== net.id) J().crewIds.add(id); if (g.player && !c.def.score && !c.def.zone) g.player.team = team; for (const P of net.peers.values()) if (P.a) P.a.team = team && c.list.includes(P.id) ? team : null; };
  const listFix = (l) => (Array.isArray(l) ? [...new Set(l.slice(0, 16).map(String))].filter((id) => id === net.id || net.peers.has(id)) : []), namesFix = (o) => { const r = {}; if (o && typeof o === 'object') for (const k of Object.keys(o).slice(0, 24)) r[k.slice(0, 24)] = String(o[k]).slice(0, 18); return r; };
  const W = {
    has: (id) => !!J()?.crewIds.has(id), shares: (mission) => !!mission && cur()?.id === mission,
    /** The invitation to show to people who arrive later. */
    open: () => { const c = cur(); return c && !c.guest && c.host === net.id && c.inv && (shareOf(c.def) === 'co' || c.open) ? [{ id: c.id, j: c.def.id }] : []; },
    team: (P) => { const c = cur(); if (c?.list.includes(P.id)) side(c); }, reset: () => { want = null; last = ''; },
    left: (P) => { const c = cur(); if (J()) J().invites = J().invites.filter((i) => i.from !== P.id); if (want?.from === P.id) want = null; if (!c || !c.list?.includes(P.id)) return; c.list = c.list.filter((id) => id !== P.id); c.peers?.delete(P.id); side(c); if (c.guest && c.host === P.id) J().fail('The one running it left the island'); else if (!c.guest && c.host === net.id) crew(c, { t: 'cl', id: c.id, l: c.list, n: names(c) }); },
    update(dt) {
      t -= dt; if (want && want.till < g.time) want = null; if (t > 0) return; t = 0.25; const c = cur(); if (!c || c.list.length < 2) return; const S = shareOf(c.def), host = c.host === net.id;
      if (S === 'co' && host) { const r1 = (x) => Math.round(x * 10) / 10, m = { t: 'js', id: c.id, g: c.goalH || '', p: c.goalP ? c.goalP.map(r1) : 0, k: c.marks.slice(0, 12).map((q) => [r1(q.x), r1(q.y), r1(q.z), q.h ?? 2.5, q.icon || 0, q.col || 0, q.foe ? 1 : 0, q.near || 0]), s: c.sideS || '', tm: c.timer == null ? null : Math.round(c.timer), b: c.bar || 0, d: c.drops.filter((d) => !d.gone && d.kind === 'cash').map((d) => [r1(d.x), r1(d.y), r1(d.z)]).slice(0, 12) }, s = JSON.stringify(m); if (s !== last || g.time - lastT > 2.5) { last = s; lastT = g.time; crew(c, m); } }
      else if (S === 'own' && c.go && !c.open) { if (c.peers) crew(c, { t: 'rp', id: c.id, s: Math.round(c.myS || 0), f: c.fin || 0, ai: host ? J().racers.map((r) => [r.name, Math.round(r.s), r.fin || 0, r.out ? 1 : 0]) : 0 }); if (host && c.score && (lastT = (lastT + 1) % 3) === 0) { const nm = {}; for (const a of c.men) if (a.botId) nm[a.botId] = a.name; crew(c, { t: 'sc', id: c.id, s: [...c.score].map(([k, n]) => [k, Math.round(n * 10) / 10]), nm }); } }
    },
    msg(P, m) {
      const c = cur(), mine = c && c.id === m.id, fromHost = mine && c.host === P.id; switch (m.t) {
        case 'inv': { const def = JOBS.find((j) => j.id === m.j); if (!def || def.broken || !shareOf(def) || J().invites.some((i) => i.id === m.id)) return; J().invites = [...J().invites.filter((i) => i.from !== P.id), { id: String(m.id).slice(0, 32), def, from: P.id, name: P.name, till: g.time + (shareOf(def) === 'own' ? 26 : 150) }]; g.hud?.note(`<b>${esc(P.name)}</b> is starting <b>${esc(def.name)}</b>. Join in from the Jobs page of your phone.`, def.icon || 'case'); g.sfx?.('msg'); return; }
        case 'un': J().invites = J().invites.filter((i) => i.id !== m.id); return;
        case 'jn': { const co = mine && shareOf(c.def) === 'co'; if (!mine || c.guest || c.host !== net.id || c.list.length >= (c.def.score || c.def.zone ? 16 : 8) || !(co || c.open)) { net.tellTo(P.id, { t: 'no', id: m.id }); return; } if (!c.list.includes(P.id)) c.list.push(P.id); (c.names ||= {})[P.id] = P.name; side(c); crew(c, { t: 'cl', id: c.id, l: c.list, n: names(c) }); net.tellTo(P.id, { t: 'ok', id: c.id, l: c.list, n: names(c) }); g.hud?.note(`<b>${esc(P.name)}</b> joined your job.`, 'people'); last = ''; if (co && c.awayTo) net.tellTo(P.id, { t: 'ja', id: c.id, p: c.awayTo }); return; }
        case 'no': if (want?.id === m.id) { want = null; g.hud?.note('Too late, they’ve already started.', 'case'); } return;
        case 'ok': { if (want?.id !== m.id || want.from !== P.id) return; const i = want; if (shareOf(i.def) === 'co') { want = null; if (c) return; J().guest({ ...i, list: listFix(m.l) }); const n = cur(); n.names = namesFix(m.n); side(n); } else { i.till = g.time + 60; g.hud?.note('You’re in. It starts in a moment.', 'flag'); } return; }
        case 'cl': if (fromHost) { c.list = listFix(m.l); c.names = namesFix(m.n); side(c); } return;
        case 'go': { if (want?.id !== m.id || want.from !== P.id || c) return; const i = want; want = null; const l = listFix(m.l); if (!l.includes(net.id)) return; const n = J().start(i.def, { id: i.id, host: P.id, list: l, at: fin(m.at, g.time, g.time + 30, g.time + 8), seed: fin(m.sd, 0, 2e9) | 0 }); if (n) { n.names = namesFix(m.n); side(n); } else net.tellTo(P.id, { t: 'lv', id: i.id }); return; }
        case 'js': { if (!fromHost || !c.guest) return; const goal = tidy(m.g, 400); if (goal !== c.goalH) { c.goalH = goal; g.hud?.goal(goal); if (goal) g.sfx?.('goal'); } const p = Array.isArray(m.p) ? m.p.map((x) => fin(x, -13000, 13000)) : null, key = p ? p.join() : ''; if (key !== c.gk) { c.gk = key; if (p) J().at(p[0], p[2], { y: p[1], r: p[3] || 0 }); else J().at(null); } c.marks = (Array.isArray(m.k) ? m.k : []).slice(0, 12).map((q) => ({ x: fin(q[0], -13000, 13000), y: fin(q[1], -200, 3000), z: fin(q[2], -13000, 13000), h: fin(q[3], 0, 30), icon: ICON.test(q[4]) ? q[4] : undefined, col: /^#[0-9a-f]{3,8}$/i.test(q[5]) ? q[5] : undefined, foe: !!q[6], near: q[7] ? +q[7] : undefined })); c.sideS = tidy(m.s, 2500); if (m.tm == null) c.tmEnd = c.timer = null; else c.tmEnd = g.time + fin(m.tm, 0, 3600); c.bar = Array.isArray(m.b) ? [tidy(m.b[0], 90), fin(m.b[1], 0, 1)] : null; const D = Array.isArray(m.d) ? m.d.slice(0, 12) : []; while (c.drops.length > D.length) { const d = c.drops.pop(); if (!d.gone) g.life.lose(d); } D.forEach((d, i) => { const x = fin(d[0], -13000, 13000), y = fin(d[1], -200, 3000), z = fin(d[2], -13000, 13000); let o = c.drops[i]; if (!o || o.gone) o = c.drops[i] = g.life.drop('cash', x, y, z, 0, { keep: true, r: 0.01 }); o.x = x; o.y = y; o.z = z; }); return; }
        case 'je': { if (!fromHost) { if (want?.id === m.id) { want = null; g.hud?.note('The host called it off.', 'case'); } return; } if (!c.guest) return; const def = c.def; J().stop(); if (m.ok) { const r = m.r || {}; J().reward(def, { pay: fin(r.pay ?? J().pay(def), 0, 2e6), title: r.title ? tidy(r.title, 60) : undefined, sub: r.sub ? tidy(r.sub, 120) : undefined, lost: !!r.lost }); } else { g.hud?.banner('Job’s off', tidy(m.r?.why, 120), 'dead', 3800); g.sfx?.('fail'); } return; }
        case 'lv': if (mine && !c.guest && c.list.includes(P.id)) { c.list = c.list.filter((id) => id !== P.id); c.peers?.delete(P.id); side(c); if (c.host === net.id) crew(c, { t: 'cl', id: c.id, l: c.list, n: names(c) }); } return;
        case 'jt': if (fromHost && c.guest) { g.hud?.note(`<b>${esc(String(m.w).slice(0, 40))}</b> ${tidy(m.m, 300)}`, 'phone'); g.sfx?.('msg'); } return;
        case 'ja': if (fromHost && c.guest && Array.isArray(m.p) && g.player && !g.player.dead) { const i = Math.max(1, c.list.indexOf(net.id)); g.heat?.clear(true); if (g.heat) g.heat.safe = g.time + 4; g.teleport(fin(m.p[0], -6100, 12200) + (i % 2 ? 2 : -2) * Math.ceil(i / 2), fin(m.p[1], -6100, 12200) + 1.5, fin(m.p[2], -9, 9)); } return;
        case 'rp': { if (!mine || !c.peers || !c.list.includes(P.id)) return; c.peers.set(P.id, { s: fin(m.s, 0, 1e5), fin: fin(m.f, 0, 1e5) }); if (fromHost && Array.isArray(m.ai)) m.ai.slice(0, 8).forEach((r, i) => { if (!Array.isArray(r)) return; if (r[3]) c.peers.delete('ai' + i); else c.peers.set('ai' + i, { s: fin(r[1], 0, 1e5), fin: fin(r[2], 0, 1e5) }); }); return; }
        case 'sc': { if (!fromHost || !c.score || !Array.isArray(m.s)) return; Object.assign((c.names ||= {}), namesFix(m.nm)); for (const q of m.s.slice(0, 24)) if (Array.isArray(q) && (c.score.has(q[0]) || /^b\d+$/.test(q[0]))) c.score.set(q[0], fin(q[1], 0, 999)); return; }
      }
    },
  };
  // ---------------------------------------------------------------- called by the job engine
  Object.assign(net, {
    jobStart(c, n) { if (!net.on) return; last = ''; if (n) return; const S = shareOf(c.def); if (!S) return; c.inv = true; net.tell({ t: 'inv', id: c.id, j: c.def.id }); },
    joinJob(i) { want = { ...i, till: g.time + 12 }; net.tellTo(i.from, { t: 'jn', id: i.id }); g.hud?.note(`Asking <b>${esc(i.name)}</b> for a place.`, 'case'); },
    jobGo(c) { c.names = names(c); side(c); crew(c, { t: 'go', id: c.id, l: c.list, n: c.names, at: c.at0, sd: c.seed }); net.tell({ t: 'un', id: c.id }); },
    jobEnd(c, ok, r) { if (!net.on || c.host !== net.id || !c.inv) return; net.tell({ t: 'un', id: c.id }); if (shareOf(c.def) === 'co' || c.open) crew(c, { t: 'je', id: c.id, ok, r: { pay: r?.pay ?? (ok ? J().pay(c.def) : 0), title: r?.title, sub: r?.sub, lost: r?.lost, why: r?.why } }); },
    leaveJob(c) { net.tellTo(c.host, { t: 'lv', id: c.id }); },
    jobText(c, who, m) { if (c && !c.guest && c.host === net.id && shareOf(c.def) === 'co') crew(c, { t: 'jt', id: c.id, w: who, m }); },
    jobAway(c, x, z, y) { if (c && c.host === net.id && shareOf(c.def) === 'co') { c.awayTo = [x, z, y]; crew(c, { t: 'ja', id: c.id, p: c.awayTo }); } },
    raceDone(c, time) { crew(c, { t: 'rp', id: c.id, s: 1e5, f: time, ai: 0 }); },
  });
  return W;
}
