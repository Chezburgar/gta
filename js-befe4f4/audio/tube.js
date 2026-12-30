// Songs from YouTube, for the car and for the earbuds. YouTube's own player plays them,
// out of sight, and only the player who picked them hears them. Searching goes through a
// server function that keeps the key, and the answers are remembered here for a while:
// YouTube allows only so many searches a day.
import { MUSIC } from '../net/config.js';

const DAY = 864e5, KEEP = 'heat-island-music', SEEN = 'heat-island-found', PICTURE = false, WIDE = 356, HIGH = 200;
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const plain = (s) => (/&[#\w]+;/.test(s) ? new DOMParser().parseFromString(s, 'text/html').documentElement.textContent : s), low = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const song = (s) => (s && /^[\w-]{11}$/.test(s.id) ? { id: s.id, t: String(s.t || '').slice(0, 120), by: String(s.by || '').slice(0, 80), s: Math.max(0, Math.round(+s.s) || 0) } : null), songs = (L) => (Array.isArray(L) ? L.map(song).filter(Boolean) : []);
/** YouTube titles carry a lot of small print. */
const trim = (t) => t.replace(/\s*[([][^)\]]*(official|lyric|audio|video|visuali[sz]er|\bhd\b|\bhq\b|4k|\bmv\b|m\/v|remaster)[^)\]]*[)\]]/gi, '').replace(/\s*[-–|]\s*(official\s*)?(music\s*)?(video|audio|lyrics?|visuali[sz]er)\s*$/i, '').trim() || t;
const made = (v) => { const by = plain(String(v.channel || '')).replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim(); let t = trim(plain(String(v.title || ''))), who = by; const m = /^(.{2,70}?)\s+[-–—]\s+(.+)$/.exec(t); if (m && low(by) && (low(m[1]).includes(low(by)) || low(by).includes(low(m[1])))) { who = m[1]; t = m[2]; } return song({ id: v.id, t, by: who, s: v.seconds }); };
const same = (a, b) => { const x = low(a.t.replace(/[([].*/, '')) || low(a.t), y = low(b.t.replace(/[([].*/, '')) || low(b.t); const has = (p, q, by) => q.includes(p) && (p.length > 6 || (by.length > 2 && q.includes(by))); return x === y || has(x, y, low(a.by)) || has(y, x, low(b.by)); };
export const thumb = (s) => `https://i.ytimg.com/vi/${s.id}/mqdefault.jpg`;
const shuffled = (L) => { const A = [...L]; for (let i = A.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [A[i], A[j]] = [A[j], A[i]]; } return A; };

// ------------------------------------------------------------------ looking for songs
async function ask(path, q) {
  const u = MUSIC + path + '?' + Object.entries(q).filter(([, v]) => v !== '').map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&'), c = new AbortController(), t = setTimeout(() => c.abort(), path === 'radio' ? 45000 : 14000); let d;
  try { const r = await fetch(u, { signal: c.signal }); d = await r.json(); } catch { throw new Error('off'); } finally { clearTimeout(t); } if (d?.error || !Array.isArray(d?.items)) throw new Error(/quota/i.test(JSON.stringify(d?.error || '')) ? 'full' : 'odd'); return d.items;
}
/** What was found before, so nothing is asked for twice. */
async function once(key, ms, f) { const M = read(SEEN, {}), h = M[key]; if (h && Date.now() - h.at < ms) return songs(h.L); let L; try { L = await f(); } catch (e) { if (h && Date.now() - h.at < 20 * DAY) return songs(h.L); throw e; } if (L.length) { const K = read(SEEN, {}); K[key] = { at: Date.now(), L }; const all = Object.entries(K).sort((a, b) => b[1].at - a[1].at).slice(0, 40); write(SEEN, Object.fromEntries(all)); } return L; }
export const linkOf = (q) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/.exec(q)?.[1] || null;
export const find = (q) => { q = q.trim().replace(/\s+/g, ' ').slice(0, 90); return once('s:' + q.toLowerCase(), 4 * DAY, async () => { const L = (await ask('yt/search', { q, category: 10, max: 30 })).map(made).filter(Boolean); if (!L.length) return L; try { const by = new Map((await ask('yt/videos', { ids: L.map((s) => s.id).join(',') })).map((v) => [v.id, v.seconds])); for (const s of L) s.s = by.get(s.id) || 0; } catch { /* then without how long they are */ } return L; }); };
export const chart = (region = 'US') => once('c:' + region, DAY / 4, async () => (await ask('yt/popular', { category: 10, max: 40, region })).map(made).filter(Boolean));
/** One song by its link. It plays even if nothing more can be found out about it. */
export async function byLink(id) { try { const v = (await ask('yt/videos', { ids: id }))[0]; if (v) return made(v); } catch { /* the player will tell us */ } return song({ id, t: '', by: '', s: 0 }); }
/** Songs like this one. These cost many searches, so each browser gets only a few a day, and then the chart has to do. */
export async function alike(s, not = []) { const n = Math.floor(Date.now() / DAY), C = read('heat-island-alike', {}); if (C.d === n && C.n >= 5) throw new Error('full'); write('heat-island-alike', { d: n, n: C.d === n ? C.n + 1 : 1 }); return (await ask('radio', { artist: s.by, title: s.t, max: 5, exclude: not.map((q) => q.id).slice(-40).join(',') })).map(made).filter(Boolean); }

// ------------------------------------------------------------------ YouTube's player
let api = null;
const player = () => (api ??= new Promise((ok, no) => { if (globalThis.YT?.Player) return ok(globalThis.YT); const s = document.createElement('script'), bad = () => { clearTimeout(t); api = null; s.remove(); no(new Error('off')); }, t = setTimeout(bad, 20000), was = globalThis.onYouTubeIframeAPIReady; globalThis.onYouTubeIframeAPIReady = () => { was?.(); clearTimeout(t); ok(globalThis.YT); }; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = bad; document.head.append(s); }));

export class Tube {
  /** changed() is called when there is something to play, or no longer. */
  constructor(A, changed) {
    const L = read(KEEP, {}); this.A = A; this.changed = changed; this.liked = songs(L.liked); this.recent = songs(L.recent).slice(0, 60); this.lists = (Array.isArray(L.lists) ? L.lists : []).filter((l) => l?.id && l.name).map((l) => ({ id: String(l.id), name: String(l.name).slice(0, 40), songs: songs(l.songs) })); this.q = songs(L.q); this.i = Math.min(Math.max(0, L.i | 0), Math.max(0, this.q.length - 1)); this.from = +L.at || 0; this.mix = !!L.mix; this.live = this.q.length > 0;
    this.on = this.held = this.had = this.ask = this.ready = false; this.loaded = null; this.state = -1; this.again = this.at = this.wait = 0; this.no = new Set(); this.alt = []; this.spot = null; try { indexedDB.deleteDatabase('heat-island-songs'); } catch { /* an older version's drawer */ }
  }
  get cur() { return this.q[this.i] || null; }
  keep() { this.at = performance.now(); write(KEEP, { liked: this.liked, recent: this.recent, lists: this.lists, q: this.q, i: this.i, at: Math.round(this.place()), mix: this.mix }); }

  // ---------------------------------------------------------------- what plays
  /** Plays these, from the given one on. */
  set(list, id) { const L = songs(list).slice(0, 200), c = L.find((s) => s.id === id) || L[0]; if (!c) return; this.alt = L; this.row = L.map((s) => s.id); this.q = this.mix ? [c, ...shuffled(L.filter((s) => s !== c))] : L; this.go(this.q.indexOf(c)); }
  /** Out of a search: the song that was picked, then the others, but not ten versions of the same one. */
  one(list, id) { const L = songs(list), c = L.find((s) => s.id === id); if (!c) return; const Q = [c]; for (const s of L) if (!Q.some((q) => same(q, s)) && s.s < 900) Q.push(s); this.set(Q, id); this.alt = L; }
  go(i, at = 0) { const had = this.live; this.i = i; this.from = at; this.held = false; this.loaded = null; this.had = this.ask = false; const c = this.cur; this.live = !!c; if (c) this.recent = [c, ...this.recent.filter((s) => s.id !== c.id)].slice(0, 60); this.keep(); if (had !== this.live) this.changed(); if (this.on) this.A.heard?.(); this.tick(); this.show?.(); }
  /** After the last song a long list starts again, a short one goes on with songs like it. */
  async next() { if (this.i + 1 < this.q.length) return this.go(this.i + 1); if (this.q.length >= 8) return this.go(0); const c = this.cur, n = this.q.length; if (this.loaded === c?.id && this.P && this.state === 1) this.P.pauseVideo(); await this.more(); if (this.cur === c && this.i === n - 1) this.go(this.q.length > n ? n : 0); }
  /** Adds songs like the one that is on. Returns how many. */
  more() { return (this.busy ??= (async () => { const c = this.cur; if (!c) return 0; this.show?.(); let L = []; try { L = await alike(c, this.q); } catch { /* the chart, then */ } if (!L.length) try { L = shuffled(await chart()); } catch { /* nothing to be had */ } L = L.filter((s) => !this.q.some((q) => q.id === s.id || same(q, s))).slice(0, 12); this.q.push(...L); this.row?.push(...L.map((s) => s.id)); return L.length; })().finally(() => { this.busy = null; this.keep(); this.show?.(); })); }
  skip(d) { if (!this.cur) return; this.held = false; if (d > 0) { this.next(); return; } if (this.place() > 4 || this.q.length < 2) { this.seek(0); this.show?.(); return; } this.go((this.i - 1 + this.q.length) % this.q.length); }
  /** Shuffled, the song that is on stays and what follows is mixed. Back again, they come in the order they had. */
  shuffle(on = !this.mix) { const c = this.cur; this.mix = on; if (c) { if (on) { this.row = this.q.map((s) => s.id); this.q = [c, ...shuffled(this.q.filter((s) => s !== c))]; this.i = 0; } else if (this.row) { const at = new Map(this.row.map((id, i) => [id, i])); this.q = [...this.q].sort((a, b) => (at.get(a.id) ?? 1e6) - (at.get(b.id) ?? 1e6)); this.i = this.q.indexOf(c); } } this.keep(); this.show?.(); }
  add(s, now) { const c = this.cur; s = song(s); if (!s || c?.id === s.id) return; this.q = this.q.filter((q) => q.id !== s.id); this.i = c ? this.q.indexOf(c) : 0; this.q.splice(now && c ? this.i + 1 : this.q.length, 0, s); this.row?.push(s.id); if (!c) { this.from = 0; this.live = true; this.changed(); } this.keep(); this.show?.(); }
  cut(i) { if (i === this.i) { if (this.q.length === 1) return this.clear(); this.q.splice(i, 1); this.go(i % this.q.length); return; } this.q.splice(i, 1); if (i < this.i) this.i--; this.keep(); this.show?.(); }
  clear() { this.q = []; this.row = null; this.go(0); this.hush(); }
  heart(s) { const k = this.liked.some((q) => q.id === s.id); this.liked = k ? this.liked.filter((q) => q.id !== s.id) : [song(s), ...this.liked]; this.keep(); this.show?.(); return !k; }

  // ---------------------------------------------------------------- playing
  start() { if (this.on) return; this.on = true; this.held = false; this.again = 0; this.t0 = performance.now(); this.tick(); }
  stop() { if (!this.on) return; this.keep(); this.on = false; this.hush(); this.face(); }
  pause(on = !this.held) { this.held = on; if (on) { this.keep(); this.hush(); } else { this.again = 0; this.t0 = performance.now(); this.tick(); } this.show?.(); }
  hush() { if (this.P && this.ready && (this.state === 1 || this.state === 3) && performance.now() > (this.shh || 0)) { this.shh = performance.now() + 400; this.P.pauseVideo(); } }
  place() { const t = this.had && this.loaded === this.cur?.id ? this.P.getCurrentTime?.() : 0; return t || this.from || 0; }
  length() { const c = this.cur; return (this.had && this.loaded === c?.id && this.P.getDuration?.()) || c?.s || 0; }
  seek(k) { const s = k * this.length(); if (this.had && this.loaded === this.cur?.id) this.P.seekTo(s, true); else this.from = s; }
  level() { const S = this.A.g.prof.set, v = Math.round(100 * Math.min(1, 1.3 * (S.vol ?? 0.8) ** 1.6 * (S.music ?? 0.6) ** 1.6 * (this.A.hushed ?? 1))); if (v !== this.v) { this.v = v; this.P.setVolume(v); } }
  make() {
    if (this.making || performance.now() < this.wait) return; this.making = true; const B = (this.box ??= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'tube off', innerHTML: '<div class="vid"></div><p></p>' })));
    player().then((YT) => { const n = document.createElement('div'); B.firstChild.replaceChildren(n); this.P = new YT.Player(n, { width: WIDE, height: HIGH, playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0, playsinline: 1, origin: location.origin }, events: { onReady: () => { this.ready = true; this.t0 = performance.now(); this.v = null; this.P.unMute?.(); this.level(); this.tick(); }, onStateChange: (e) => this.turn(e.data), onError: () => this.fail() } }); }, () => { this.making = false; this.wait = performance.now() + 6000; if (this.lost = (this.lost || 0) + 1, this.lost > 2) { this.lost = 0; this.held = true; this.A.g.ui?.toast('YouTube can’t be reached from here.', 5000); this.show?.(); } });
  }
  /** YouTube says what its player is doing. */
  turn(st) {
    this.state = st; const c = this.cur, now = performance.now(); if (st === 1) { if (this.loaded !== c?.id || !this.on || this.held) return this.hush(); this.had = true; this.ask = false; this.lost = 0; if (!c.t || !c.s) { const D = this.P.getVideoData?.() || {}; if (!c.t && D.title) Object.assign(c, made({ id: c.id, title: D.title, channel: D.author, seconds: this.P.getDuration?.() })); c.s ||= Math.round(this.P.getDuration?.() || 0); this.keep(); } this.show?.(); }
    // stopped by a click on the video, by real earbuds or by a call: then it waits. Just before a song ends this comes too, so look again.
    else if (st === 2 && this.on && !this.held && this.had && !document.hidden) { this.again = now + 1500; clearTimeout(this.pT); this.pT = setTimeout(() => { if (this.state === 2 && this.on && !this.held && !document.hidden && this.loaded === this.cur?.id) { this.held = true; this.keep(); this.show?.(); } }, 700); } else if (st === 0 && this.on && this.loaded === c?.id && this.had) { this.had = false; this.next(); }
  }
  /** Taken down, or not allowed outside YouTube: another version of the same song, or the next one. */
  fail() { const c = this.cur; if (!c || this.loaded !== c.id) return; this.no.add(c.id); const twin = this.alt.find((s) => !this.no.has(s.id) && same(s, c)); this.recent = this.recent.filter((s) => s.id !== c.id); if (twin) { this.q[this.i] = twin; return this.go(this.i); } this.A.g.ui?.toast(`YouTube doesn’t let “${c.t || 'that song'}” play here.`, 4200); this.q.splice(this.i, 1); if (!this.q.length) return this.clear(); this.go(this.i % this.q.length); }
  /** Browsers let sound start only after a tap, and iPhones only after one on the video itself. */
  wake() { if (this.ask && this.P && this.on && !this.held) this.P.playVideo(); }
  /** Several times a second: makes the player do what it should. */
  tick() {
    const c = this.cur, P = this.P, now = performance.now(); if (!this.on || !c || this.held || document.hidden) return this.hush(); if (!P) return this.make(); if (!this.ready) return; this.level();
    if (this.loaded !== c.id) { this.loaded = c.id; this.had = this.ask = this.ad = false; this.state = -1; this.t0 = this.mvT = now; this.again = now + 1800; P.loadVideoById({ videoId: c.id, startSeconds: this.from > 3 && !(c.s && this.from > c.s - 8) ? Math.floor(this.from) : 0 }); return; }
    const st = this.state; if (st === 1) { const t = P.getCurrentTime?.() || 0; if (t !== this.mv) { this.mv = t; this.mvT = now; this.ad = false; } else if (now - this.mvT > 3000) this.ad = true; if (now - this.at > 15000) this.keep(); if (this.i === this.q.length - 1 && this.q.length < 8 && this.near !== c.id && this.place() > 20) { this.near = c.id; this.more(); } return; }
    if (st !== 3 && st !== 0 && !this.ask) { if (now > this.again) { this.again = now + 1500; P.playVideo(); } if (!this.had && now - this.t0 > 4000) { this.ask = true; this.show?.(); } }
  }

  // ---------------------------------------------------------------- where the video is
  /** Every frame. The video stays hidden (PICTURE = true brings it back) unless it needs a hand: an iPhone wants the first tap on it, and while it says it plays but stands still there is most likely an ad to skip. Taking it out of the page would start it anew, so it floats above. */
  face() {
    const B = this.box; if (!B) return; const D = document, spot = this.spot, on = this.on && !!this.cur, hand = on && !this.held && (this.ask || (this.ad && this.state === 1)), vis = hand || (PICTURE && on && (spot || !this.held)), k = vis ? (spot ? 'seat' : 'dock') : on && !this.held ? 'hid' : 'off', cls = 'tube ' + k + (hand ? ' ask' : ''); if (B.className !== cls) { B.className = cls; if (hand) B.lastChild.textContent = this.ask ? 'Tap the video to start it' : 'An ad? Skip it here'; } if (vis) { const [x, y, w] = spot ? this.over(spot.getBoundingClientRect()) : this.dock(), t = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(w / WIDE).toFixed(4)})`; if (t !== this.pos) { this.pos = t; B.style.transform = t; } }
    // a click on the video takes the keyboard with it: give it back
    if (D.activeElement?.tagName === 'IFRAME' && B.contains(D.activeElement)) { if ((this.kb = (this.kb || 0) + 1) > 20) { this.kb = 0; D.activeElement.blur(); window.focus(); } } else this.kb = 0;
  }
  over(r) { const w = Math.min(r.width, r.height * WIDE / HIGH); return [r.left + (r.width - w) / 2, r.top + (r.height - w * HIGH / WIDE) / 2, w]; }
  /** Above the little map, or between the notes and the money on a phone. */
  dock() {
    const W = innerWidth, H = innerHeight, now = performance.now(); if (this.dk && now - this.dkT < 400) return this.dk; this.dkT = now; const D = document, map = D.querySelector('#hud .stamp')?.getBoundingClientRect(), up = D.querySelector('#hud .street')?.getBoundingClientRect(), touch = D.body.classList.contains('touch'); let x, y, w;
    if (!map?.width) { w = Math.min(300, W * (W < H ? 0.34 : 0.24)); x = W < H ? W - w - 14 : W * 0.57; y = W < H ? H - w * HIGH / WIDE - 14 : H * 0.1; } else if (touch) { w = Math.min(190, W * 0.21); x = W * 0.57; y = 12; if (W < H) { const b = D.querySelector('#hud .side')?.getBoundingClientRect(); w = W * 0.34; x = W - w - 14; y = Math.max(H * 0.215, b?.height ? b.bottom + 10 : 0); } } else { w = map.width; x = map.left; y = Math.min(map.top, up?.height ? up.top : 1e9) - w * HIGH / WIDE - 12; } return (this.dk = [x, y, w]);
  }
}
