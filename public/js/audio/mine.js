// A player's own songs, for the radio and the earbuds. They stay in this browser:
// nothing is uploaded, and nobody else on the island hears them.
import { deck, quiet } from './tape.js';
import { look } from './song.js';

const got = (r) => new Promise((f, no) => { r.onsuccess = () => f(r.result); r.onerror = () => no(r.error); });
/** Two drawers in the browser's own database: what is known about each song, and the songs themselves. */
const shelf = {
  open() { return (this.p ??= new Promise((f, no) => { const r = indexedDB.open('heat-island-songs', 1); r.onupgradeneeded = () => { r.result.createObjectStore('songs', { keyPath: 'id' }); r.result.createObjectStore('files'); }; r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); this.p = null; }; d.onclose = () => { this.p = null; }; f(d); }; r.onerror = () => no(r.error); }).catch((e) => { this.p = null; throw e; })); },
  async work(f) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction(['songs', 'files'], 'readwrite'); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('refused')); f(t.objectStore('songs'), t.objectStore('files')); }); },
  async all() { return got((await this.open()).transaction('songs').objectStore('songs').getAll()); },
  async file(id) { const f = await got((await this.open()).transaction('files').objectStore('files').get(id)); return f?.b ? new Blob([f.b], { type: f.t }) : f; },
  /** Some browsers can't keep files as they are, but all of them can keep the bytes. */
  async put(s, file) { const w = (x) => this.work((S, F) => { F.put(x, s.id); S.put(s); }); try { await w(file); } catch (e) { if (e?.name === 'QuotaExceededError') throw e; await w({ b: await file.arrayBuffer(), t: file.type }); } },
  drop(ids) { return this.work((S, F) => { for (const id of ids) { S.delete(id); F.delete(id); } }); },
};
const shuffled = (L) => { const A = [...L]; for (let i = A.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [A[i], A[j]] = [A[j], A[i]]; } return A; };

export class Mine {
  /** changed() is called when songs come or go. */
  constructor(A, changed) {
    this.A = A; this.changed = changed; this.list = []; this.mem = new Map(); this.up = []; this.busy = 0; this.on = false; this.held = false; this.cur = null; this.has = null; this.from = 0; this.n = 0; this.sick = 0; this.again = 0; this.woken = false; this.loose = false; this.at = 0;
    this.ready = shelf.all().then((L) => { this.list = L.filter((s) => s?.id && s.secs > 0).sort((a, b) => a.at - b.at); }, () => { this.loose = true; }).then(() => { this.known = true; changed(); });
  }
  /** Which song, how far into it, and whether they come shuffled. Kept with the other settings. */
  get S() { return (this.A.g.prof.set.mine ??= { id: null, at: 0, mix: false }); }
  open(ctx, out) {
    this.c = ctx; Object.assign(this, deck(ctx, out)); const el = this.el;
    el.addEventListener('playing', () => { if (this.has) this.sick = 0; }); el.addEventListener('error', () => { if (this.has && el.getAttribute('src')) this.fail(); });
    el.addEventListener('ended', () => { if (this.has && this.has === this.cur?.id && this.on) this.load(this.step(1)); });
    // headphones pulled out, a call, another app: whoever stopped it had a reason, so it waits for a tap
    el.addEventListener('pause', () => { if (this.want && this.has && !el.ended && !document.hidden) { this.want = false; this.held = true; this.sign(); this.show?.(); } });
    const M = navigator.mediaSession, set = (k, f) => { try { M?.setActionHandler(k, f); } catch { /* not known here */ } }; set('play', () => this.pause(false)); set('pause', () => this.pause(true)); set('nexttrack', () => this.skip(1)); set('previoustrack', () => this.skip(-1));
  }
  /** Phones only let songs start later if one was played in a tap. */
  wake() { const el = this.el; if (!el || this.woken) return; if (!el.getAttribute('src')) el.src = quiet(); const p = el.play(); p?.then(() => { this.woken = true; if (!this.on || this.held || !this.has) this.rest(); }, () => {}); }

  // ---------------------------------------------------------------- playing
  start() { if (this.on) return; this.on = true; this.held = false; clearTimeout(this.off); if (!this.cur) this.load(this.S.id, this.S.at); else if (this.has !== this.cur.id) this.load(this.cur.id, this.from); else this.tick(); this.sign(); }
  stop(f = 0.25) { if (!this.on) return; this.keep(); this.on = false; this.level(0, f / 3); clearTimeout(this.off); this.off = setTimeout(() => this.rest(), f * 1000 + 150); this.sign(); }
  pause(on = !this.held) { this.held = on; if (on) { this.keep(); this.level(0, 0.04); clearTimeout(this.off); this.off = setTimeout(() => this.held && this.rest(), 180); } else { clearTimeout(this.off); this.again = 0; this.tick(); } this.sign(); this.show?.(); }
  rest() { this.want = false; if (this.el && !this.el.paused) this.el.pause(); }
  keep() { const S = this.S; if (!this.cur) return; S.id = this.cur.id; S.at = Math.round(this.place()); this.A.g.prof.save(); }
  place() { return this.from || (this.has && this.has === this.cur?.id ? this.el.currentTime : 0) || 0; }
  seek(k) { if (!this.cur) return; this.from = Math.max(0.01, k * this.cur.secs); this.tick(); }
  level(v, tc = 0.06) { const g = this.vol?.gain, t = this.c?.currentTime; if (!g || this.v === v) return; this.v = v; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tc); }
  /** The order they come in. Shuffled, the song that is on stays where it is and the rest follow. */
  line() { const S = this.S, k = !!S.mix + this.list.map((s) => s.id).join(); if (this.lk !== k) { this.lk = k; const L = this.list.map((s) => s.id), c = this.cur?.id; this.row = S.mix ? [...(L.includes(c) ? [c] : []), ...shuffled(L.filter((id) => id !== c))] : L; } return this.row; }
  step(d) { let L = this.line(), i = L.indexOf(this.cur?.id); if (!L.length) return null; if (d > 0 && i === L.length - 1 && this.S.mix && L.length > 2) { const c = L[i]; this.row = L = shuffled(L); if (L[0] === c) L.push(L.shift()); return L[0]; } return L[(i + d + L.length) % L.length]; }
  /** The next song, or the one before. A few seconds in, going back starts the song again. */
  skip(d) { if (!this.list.length) return; this.held = false; if (d < 0 && this.place() > 4) { this.seek(0); this.show?.(); return; } this.load(this.step(d)); }
  pick(id) { this.held = false; if (id === this.has && this.cur?.id === id) this.seek(0); else this.load(id); }
  mix(on) { this.S.mix = on; this.lk = ''; this.A.g.prof.save(); }
  async load(id, at = 0) {
    const s = this.list.find((q) => q.id === id) || this.list[0]; if (!s) { this.cur = this.has = null; this.rest(); return; } const n = ++this.n; this.rest(); this.level(0, 0.02); this.has = null; this.cur = s; this.from = at > 1 && at < s.secs - 8 ? at : 0; this.keep(); if (this.on) this.A.heard?.(); this.sign(); this.show?.();
    let b = null; try { b = this.mem.get(s.id) || (await shelf.file(s.id)); } catch { /* the browser has cleared it away */ } if (n !== this.n || !this.el) return; if (!b) return this.fail();
    const u = URL.createObjectURL(b); this.el.src = u; if (this.url) URL.revokeObjectURL(this.url); this.url = u; this.trim.gain.value = s.gain || 1; this.has = s.id; this.again = 0; this.tick();
  }
  /** Gone or broken: on to the next one, unless none of them work. */
  fail() { this.has = null; if (++this.sick >= Math.max(2, this.list.length)) { this.sick = 0; this.held = true; this.A.g.ui?.toast('Your songs won’t play. The browser may have cleared them away: add them again.', 6000); this.show?.(); return; } const id = this.step(1); setTimeout(() => { if (this.on && !this.has) this.load(id); }, 400); }
  /** Several times a second: plays if it should, from where it was. */
  tick() {
    const el = this.el; if (!el || !this.on || !this.has || this.held) return; if (document.hidden || this.c.state !== 'running') return this.rest(); if (this.from && el.readyState >= 1) { el.currentTime = Math.min(this.from, (el.duration || 1e9) - 1); this.from = 0; } const now = performance.now();
    if (el.paused && !el.ended && now > this.again) { this.again = now + 1200; el.play().then(() => { if (this.on && !this.held && this.has) this.want = this.woken = true; else this.rest(); }, (e) => { if (e?.name === 'NotAllowedError') this.woken = false; }); } this.level(!el.paused && el.readyState >= 3 && !el.seeking ? 1 : 0); if (now - this.at > 15000) { this.at = now; this.keep(); }
  }
  /** What the lock screen and the buttons on real earbuds see. */
  sign() { const M = navigator.mediaSession, s = this.cur; if (!M || !globalThis.MediaMetadata) return; try { if (!this.on || !s) { M.metadata = null; M.playbackState = 'none'; return; } M.metadata = new MediaMetadata({ title: s.title, artist: s.by, album: 'Heat Island', artwork: s.cover ? [{ src: s.cover, sizes: '192x192', type: 'image/jpeg' }] : [] }); M.playbackState = this.held ? 'paused' : 'playing'; } catch { /* only a nicety */ } }

  // ---------------------------------------------------------------- adding and removing
  /** Takes files, one after the other. Those that are here already are left out. Returns how many are new. */
  add(files) {
    let k = 0; this.up = this.up.filter((u) => u.state !== 'bad'); if (!this.busy) this.all = this.did = 0; for (const file of files) { const key = file.name + '|' + file.size; if (this.list.some((s) => s.key === key) || this.up.some((u) => u.key === key)) continue; k++; this.seq = Math.max(Date.now(), (this.seq || 0) + 1); this.up.push({ key, file, at: this.seq, state: 'wait' }); }
    this.all += k; if (k) { navigator.storage?.persist?.().catch(() => {}); this.work(); } this.show?.(); return k;
  }
  work() { const lanes = matchMedia('(pointer: coarse)').matches ? 1 : 2; while (this.busy < lanes) { const u = this.up.find((q) => q.state === 'wait'); if (!u) return; this.busy++; u.state = 'read'; this.read(u).catch((e) => { u.state = 'bad'; u.err = e.message; }).finally(() => { this.busy--; this.did++; this.show?.(); this.work(); }); } }
  async read(u) {
    const info = await look(u.file, true); if (!this.up.includes(u)) return; const s = { id: Math.random().toString(36).slice(2, 12) + this.list.length.toString(36), key: u.key, size: u.file.size, at: u.at, ...info };
    try { await shelf.put(s, u.file); } catch (e) { if (e?.name === 'QuotaExceededError') throw new Error('No room left for it in this browser.'); this.mem.set(s.id, u.file); this.loose = true; } this.up = this.up.filter((q) => q !== u); this.list.push(s); this.list.sort((a, b) => a.at - b.at); this.changed();
  }
  drop(ids) { const L = new Set(ids), on = this.on, next = this.cur && L.has(this.cur.id) ? this.line().slice(this.line().indexOf(this.cur.id)).find((id) => !L.has(id)) : 0; this.list = this.list.filter((s) => !L.has(s.id)); for (const id of L) this.mem.delete(id); shelf.drop([...L]).catch(() => {}); if (next !== 0) { this.n++; this.rest(); this.has = this.cur = null; this.from = 0; this.S.id = next || null; this.S.at = 0; if (on && this.list.length) this.load(next); } this.changed(); this.show?.(); }
}
