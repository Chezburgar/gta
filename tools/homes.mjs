// Takes the pictures of the homes for sale, inside the game itself, and puts them into public/img/homes.
//   node tools/homes.mjs              all of them (needs playwright, and python3 with Pillow for the webp files)
//   node tools/homes.mjs try out/     small ones of every room from every corner worth it, to choose from
//   node tools/homes.mjs try out/ crown '[[3, 2], "out1"]'   small ones of just these
//   node tools/homes.mjs crown,cloud  only the homes whose name contains one of these
// PICK says which rooms, and from which corner (0 to 3), counted the way "try" names its files: 'out0' is the outside,
// [room, corner, distance from the corner] a room, { p, l, f, h } a camera of its own: where it stands and where it
// looks (metres to the right, up and to the street, from the middle of the house), field of view, hour.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), ROOT = new URL('../public/', import.meta.url).pathname, OUT = join(ROOT, 'img/homes');
const PICK = {
  'Silverspire sky suite': ['out1', [3, 0], [0, 2], [7, 1]], 'Velvet Quarter studio': ['out1', [5, 2], [4, 3], [0, 2]], 'Palmera villa': ['out0', [3, 3], [2, 1], [7, 2]],
  'Tinsel Heights flat': ['out0', [4, 2], [0, 0], [2, 3]], 'Mirage Wells motel': ['out0', [4, 0], [2, 3], [6, 2]], 'Emberton bungalow': ['out2', [4, 2], [5, 3], [0, 0]], 'Gannet Point cottage': ['out0', [0, 0], [8, 0], [6, 2]],
  'Highpine lodge': ['out0', [3, 2, 1.6], [7, 1], [2, 2, 1.5]], 'Coral Strand condo': ['out1', [3, 2], [0, 0], [5, 3]], 'Crown penthouse': ['out1', [3, 2, 1.6], [4, 2, 1], [7, 2]], 'Palisade Key villa': ['out0', [4, 2], [0, 0], [12, 2]],
  'Cardigan Row house': ['out0', [2, 0], [1, 1], [7, 0]], 'Maplewood family home': ['out1', [6, 2], [5, 1], [11, 3]], 'Orchard End': ['out0', [4, 0], [1, 0], [0, 3]], 'Vesper Lane villa': ['out0', [4, 3], [1, 2], [0, 2]],
  'Cane farmhouse': ['out0', [0, 2], [3, 1], [4, 3]], 'Dune Road casita': ['out0', [2, 0], [3, 3], [1, 3]], 'Flamingo villa': ['out0', [3, 2], [7, 2], [1, 2]], 'Old Quarter loft': ['out1', [0, 3], [1, 2], [4, 0]],
  'Zenith penthouse': ['out1', [4, 2, 1.6], [2, 2, 1.5], [14, 2]], 'Nightfall bunker': [{ p: [7, 17, 50], l: [-3, 2, 12] }, [3, 2], [11, 2], [12, 3]], 'Seventh Heaven': [{ p: [40, 24, 92], l: [0, 9, 8] }, { p: [0, 3.4, 13.4], l: [0, 2.4, -14], f: 70 }, { p: [-34, 6, 40], l: [0, 14, 0], f: 70 }, [11, 3, 4]],
};
const [mode = '', to = ''] = process.argv.slice(2), TRY = mode === 'try', only = TRY ? (process.argv[4] || '') : mode, slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const srv = createServer(async (q, s) => { try { const f = join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); const b = await readFile(f); s.writeHead(200, { 'content-type': TYPE[extname(f)] || 'application/octet-stream' }); s.end(b); } catch { s.writeHead(404); s.end(); } }); await new Promise((f) => srv.listen(0, '127.0.0.1', f));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: TRY ? { width: 320, height: 180 } : { width: 960, height: 540 } }); p.setDefaultTimeout(120000);
await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?dev=1&skip=sandbox&q=${TRY ? 2 : 3}`); await p.waitForFunction('window.READY && window.GAME.player');
const homes = await p.evaluate(async () => {
  window.GAME.r.domElement.id = 'film'; document.head.append(Object.assign(document.createElement('style'), { textContent: 'body * { visibility: hidden !important } #film { visibility: visible !important }' })); const { pois } = await import('./js/world/pois.js'), { rooms } = await import('./js/world/dwell.js'), { raycast } = await import('./js/world/collide.js'), g = window.GAME; g.running = false; let T = g.time; g.now = () => T; g.rules.traffic = 0; g.sky.weather = { cloud: 0.25, rain: 0 };
  const step = (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) { T += dt; g.tick(dt); } }, LOVE = ['throne', 'aqua', 'pool', 'living', 'cinema', 'bar', 'dance', 'kitchen', 'dining', 'war', 'treasury', 'vault', 'silo', 'range', 'casino', 'slots', 'court', 'bed', 'library', 'office', 'wine', 'spa', 'gym', 'green', 'workshop', 'studio', 'deck', 'bath', 'garage', 'hall'];
  Object.assign(window, { SET: {
    async home(id) { const q = pois[id], P = g.player; await g.teleport(q.x + q.fx * 2, q.z + q.fz * 2, 0); if (g.veil?.id === id) g.veil.begin(true); step(12); const r = (this.r = g.venues.hot.find((k) => k.id === id)); P.god = true; const L = rooms(q.label).map((k, i) => ({ ...k, i })).filter((k) => !['solid', 'void', 'closet', 'dressing', 'sauna'].includes(k.names[0]) && (k.q[2] - k.q[0]) * (k.q[3] - k.q[1]) > 7); g.venues.set(r, 'sh', 1);
      const X = (u, v) => r.x + u * r.c - v * r.s, Z = (u, v) => r.z + u * r.s + v * r.c; this.cams = {}; const rank = (k) => Math.min(...k.names.map((n) => { const i = LOVE.indexOf(n); return i < 0 ? 40 : i; })); this.eye = (k, c, m = 0.5) => { const [x0, z0, x1, z1] = k.q, u = c & 1 ? x1 - m : x0 + m, v = c & 2 ? z1 - m : z0 + m, w = x0 + x1 - u, s = z0 + z1 - v, H = Math.min(k.h - 0.45, 1.75); return { p: [X(u, v), r.y + k.y + H, Z(u, v)], l: [X(w, s), r.y + k.y + H - 0.75, Z(w, s)] }; };
      L.sort((m, n) => rank(m) - rank(n)); const T2 = L.slice(0, 7).flatMap((k) => { const got = []; for (let c = 0; c < 4; c++) { const e = this.eye(k, c), dx = e.l[0] - e.p[0], dz = e.l[2] - e.p[2], n = Math.hypot(dx, dz); let s = 0; for (let a = -0.6; a <= 0.61; a += 0.2) { const x = (dx * Math.cos(a) - dz * Math.sin(a)) / n, z = (dx * Math.sin(a) + dz * Math.cos(a)) / n, h = raycast(e.p[0], e.p[1] - 0.5, e.p[2], x, 0, z, 14); s += Math.min(h ? h.t : 14, n * 1.1) / n; } got.push([s, c]); } return got.sort((m, n) => n[0] - m[0]).slice(0, 2).map(([, c]) => [k.i, c, k.names.join('+')]); }); this.L = rooms(q.label); return T2; },
    look(i, c, m) { const e = this.eye(this.L[i], c, m); return this.free(e.p, e.l, 74); },
    at(q) { const r = this.r, w = ([u, h, v]) => [r.x + u * r.c - v * r.s, r.y + h, r.z + u * r.s + v * r.c]; return this.free(w(q.p), w(q.l), q.f || 60, q.h); },
    out(k) { const r = this.r, q = r.poi, sky = !!r.street, a = [-0.62, 0.62, 0][k % 3], d = sky ? 34 : 24, fx = q.fx * Math.cos(a) - q.fz * Math.sin(a), fz = q.fx * Math.sin(a) + q.fz * Math.cos(a), y = sky ? r.y + 9 : q.y !== undefined ? q.y + 7 : r.y + 7; return this.free([r.x + fx * d, y, r.z + fz * d], [r.x, sky ? r.y : r.y + 1.4, r.z], sky ? 60 : 52); },
    free(p, l, fov, hour) { g.sky.override = hour ?? 14.2; const c = g.cam; g.player.p.set(p[0], this.r.y + 0.1, p[2]); g.player.p.y = p[1] - 1.6; g.rig.path = (dt, R) => { const k = R.cam; k.up.set(0, 1, 0); k.position.set(...p); k.lookAt(...l); if (k.fov !== fov) { k.fov = fov; k.updateProjectionMatrix(); } R.dir.set(l[0] - p[0], l[1] - p[1], l[2] - p[2]).normalize(); }; void c; step(4); for (let i = 0; i < 3; i++) { T += 1 / 60; g.tick(1 / 60); for (const m of [g.player.human.mesh, g.player.human.gunMesh]) m?.layers.set(9); g.draw(1 / 60); } g.r.getContext().finish(); },
  } }); return pois.filter((q) => q.kind === 'home').map((q) => [q.id, q.label]);
});
const tmp = TRY ? to : join(OUT, `.tmp-${process.pid}`); await mkdir(tmp, { recursive: true }); await mkdir(OUT, { recursive: true }); const done = [];
for (const [id, label] of homes) {
  if (only && !only.split(',').some((k) => label.toLowerCase().includes(k))) continue; const L = await p.evaluate((id) => window.SET.home(id), id), s = slug(label), shoot = async (n) => { const f = join(tmp, `${n}.png`); await p.screenshot({ path: f }); done.push(f); };
  const take = async (q) => { if (typeof q === 'string') await p.evaluate((n) => window.SET.out(n), +q.slice(3)); else if (q.p) await p.evaluate((q) => window.SET.at(q), q); else await p.evaluate((q) => window.SET.look(...q), q); };
  if (TRY && process.argv[5]) { const W = JSON.parse(process.argv[5]); for (let k = 0; k < W.length; k++) { await take(W[k]); await shoot(`${s}.pick.${k}`); } continue; }
  if (TRY) { for (const [i, c, n] of L) { await p.evaluate(([i, c]) => window.SET.look(i, c), [i, c]); await shoot(`${s}.${i}.${c}.${n}`); } for (let k = 0; k < 2; k++) { await p.evaluate((k) => window.SET.out(k), k); await shoot(`${s}.out.${k}`); } console.log(label, L.map((q) => q.join('.')).join(' ')); continue; }
  const W = PICK[label] || ['out0', ...L.slice(0, 3)]; for (let k = 0; k < W.length; k++) { await take(W[k]); await shoot(`${s}-${k}`); } console.log(label);
}
await b.close(); srv.close();
if (!TRY) { execFileSync('python3', ['-I', '-c', 'import sys\nfrom PIL import Image\nfor f in sys.argv[2:]:\n    n = f.split("/")[-1][:-4]\n    Image.open(f).convert("RGB").resize((640, 360), Image.LANCZOS).save(sys.argv[1] + "/" + n + ".webp", quality=74, method=6)', OUT, ...done]); await rm(tmp, { recursive: true }); }
