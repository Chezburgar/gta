// Every texture in the game is painted here at load time. No image files.
import * as THREE from 'three';
import { RNG, clamp, lerp, noise2, smooth } from '../core/util.js';
import { insideAtlas } from './inside.js';

const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const gray = (v) => rgb(v, v, v);

function speckle(ctx, w, h, amt, rng, coarse = 0) {
  const im = ctx.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    let n = (rng.next() - 0.5) * amt;
    if (coarse) n += tileNoise(x / w, y / h, 6, 5) * coarse;
    d[o] = clamp(d[o] + n, 0, 255); d[o + 1] = clamp(d[o + 1] + n, 0, 255); d[o + 2] = clamp(d[o + 2] + n, 0, 255);
  }
  ctx.putImageData(im, 0, 0);
}
/** Periodic noise so textures tile without seams. */
export function tileNoise(u, v, freq, seed) {
  const f = (x, y) => noise2(x, y, seed);
  const x = u * freq, y = v * freq, a = smooth(0, 1, u), b = smooth(0, 1, v);
  return lerp(lerp(f(x, y), f(x - freq, y), a), lerp(f(x, y - freq), f(x - freq, y - freq), a), b);
}

// ---------------------------------------------------------------- facades
/** name -> [windows across, windows up, metres wide, metres tall] per texture tile */
export const FACADES = {
  glassGrid: [4, 4, 12, 15.2], glassBand: [4, 4, 14, 15.2], glassFin: [4, 4, 12, 15.2], office: [4, 4, 15, 14.4], ribbon: [4, 4, 16, 14.4],
  brick: [4, 4, 13, 13.2], brickArch: [4, 4, 14, 13.6], stucco: [4, 4, 14, 13.2], balcony: [4, 4, 17, 13.2], deco: [4, 4, 13, 14],
  panel: [4, 4, 13, 12.8], warehouse: [4, 1, 20, 8], metal: [0, 0, 6, 6], concrete: [0, 0, 8, 8], shopA: [2, 1, 12, 4.6],
  shopB: [2, 1, 12, 4.6], lobby: [2, 1, 12, 5.6], siding: [0, 0, 4, 4], sidingWin: [2, 1, 9, 3.2], brickPlain: [0, 0, 4, 4],
  stuccoPlain: [0, 0, 8, 8], roofGravel: [0, 0, 10, 10], roofTile: [0, 0, 4, 4], roofShingle: [0, 0, 5, 5], roofMetal: [0, 0, 6, 6],
  wood: [0, 0, 4, 4], garage: [1, 1, 5, 3], door: [1, 1, 1.4, 2.6], hotel: [4, 4, 18, 13.2], stone: [0, 0, 5, 5],
};
export const FID = Object.fromEntries(Object.keys(FACADES).map((k, i) => [k, i]));

function glass(ctx, m, x, y, w, h, base = [58, 78, 92], opt = {}) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  g.addColorStop(0, rgb(base[0] * 1.35, base[1] * 1.35, base[2] * 1.35)); g.addColorStop(0.5, rgb(...base)); g.addColorStop(1, rgb(base[0] * 0.7, base[1] * 0.72, base[2] * 0.76));
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  if (opt.curtain) { ctx.fillStyle = `rgba(225,215,196,${opt.curtain})`; const cw = w * (opt.cw || 0.28); ctx.fillRect(x, y, cw, h); ctx.fillRect(x + w - cw, y, cw, h); }
  if (opt.blind) { ctx.fillStyle = 'rgba(214,212,204,.55)'; ctx.fillRect(x, y, w, h * opt.blind); }
  m.fillStyle = rgb(255, opt.gloss ?? 235, 0); m.fillRect(x, y, w, h);
}

function facadeLayers(S, rng) {
  const out = {}, P = S / 256;
  const mk = (name, base, draw, gloss = 20) => {
    const c = cv(S), k = cv(S), ctx = c.getContext('2d', { willReadFrequently: true }), m = k.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = typeof base === 'number' ? gray(base) : rgb(...base); ctx.fillRect(0, 0, S, S);
    m.fillStyle = rgb(0, gloss, 0); m.fillRect(0, 0, S, S);
    ctx.save(); m.save(); ctx.scale(P, P); m.scale(P, P); draw(ctx, m); ctx.restore(); m.restore();
    out[name] = [ctx, m];
  };
  const cells = (f) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) f(i * 64, j * 64, i, j); };
  const shade = (ctx, x, y, w, h, a) => { ctx.fillStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`; ctx.fillRect(x, y, w, h); };
  const bricks = (ctx, x0, y0, w, h, bw, bh, lo = 176, hi = 236) => {
    ctx.fillStyle = gray(150); ctx.fillRect(x0, y0, w, h);
    for (let r = 0; r * bh < h; r++) for (let q = -1; q * bw < w; q++) {
      const v = rng.range(lo, hi), x = x0 + q * bw + (r % 2 ? bw / 2 : 0); ctx.fillStyle = rgb(v, v * 0.985, v * 0.97);
      const xa = Math.max(x0, x + 0.6), xb = Math.min(x0 + w, x + bw - 0.6); if (xb > xa) ctx.fillRect(xa, y0 + r * bh + 0.6, xb - xa, bh - 1.2);
    }
  };

  mk('glassGrid', 200, (c, m) => cells((x, y) => { const v = rng.range(0.86, 1.12); glass(c, m, x + 2, y + 2, 60, 60, [66 * v, 88 * v, 104 * v]); shade(c, x + 2, y + 50, 60, 12, -0.18); shade(c, x, y, 64, 2, -0.35); shade(c, x, y, 2, 64, -0.35); }), 160);
  mk('glassBand', 214, (c, m) => cells((x, y) => { const v = rng.range(0.9, 1.1); glass(c, m, x, y + 6, 64, 42, [60 * v, 82 * v, 98 * v]); shade(c, x, y + 48, 64, 2, -0.4); shade(c, x, y + 4, 64, 2, -0.25); shade(c, x + 31, y + 6, 2, 42, -0.45); shade(c, x, y + 6, 2, 42, -0.45); }), 70);
  mk('glassFin', 226, (c, m) => cells((x, y) => { const v = rng.range(0.88, 1.12); glass(c, m, x + 9, y, 55, 60, [54 * v, 74 * v, 90 * v]); shade(c, x + 9, y, 4, 64, -0.4); shade(c, x, y, 3, 64, 0.35); shade(c, x + 36, y, 1.5, 60, -0.4); shade(c, x + 9, y + 60, 55, 4, -0.5); }), 90);
  mk('office', 212, (c, m) => cells((x, y) => { shade(c, x + 6, y + 6, 52, 46, -0.5); glass(c, m, x + 10, y + 11, 46, 40, [52, 66, 78], { blind: rng.chance(0.4) ? rng.range(0.15, 0.7) : 0 }); shade(c, x + 32, y + 11, 2, 40, -0.55); shade(c, x, y + 58, 64, 2, -0.2); shade(c, x + 6, y + 52, 52, 3, 0.25); }));
  mk('ribbon', 206, (c, m) => cells((x, y) => { glass(c, m, x, y + 12, 64, 30, [50, 64, 76], { blind: rng.chance(0.35) ? rng.range(0.2, 0.8) : 0 }); shade(c, x, y + 9, 64, 3, -0.5); shade(c, x, y + 42, 64, 3, 0.3); shade(c, x + 63, y + 12, 2, 30, -0.4); shade(c, x, y + 62, 64, 1.5, -0.22); }));
  mk('brick', 200, (c, m) => { bricks(c, 0, 0, 256, 256, 12, 5.33); cells((x, y) => { shade(c, x + 15, y + 9, 34, 5, 0.55); shade(c, x + 14, y + 52, 36, 4, 0.6); shade(c, x + 14, y + 56, 36, 2, -0.35); shade(c, x + 16, y + 14, 32, 38, -0.6); glass(c, m, x + 18, y + 16, 28, 35, [48, 56, 64], { curtain: rng.chance(0.55) ? 0.75 : 0 }); shade(c, x + 18, y + 32, 28, 2.5, 0.65); shade(c, x + 31, y + 16, 1.6, 35, 0.6); }); });
  mk('brickArch', 200, (c, m) => { bricks(c, 0, 0, 256, 256, 12, 5.33, 170, 228); cells((x, y, i, j) => { c.fillStyle = gray(238); c.beginPath(); c.arc(x + 32, y + 26, 18, Math.PI, 0); c.rect(x + 14, y + 26, 36, 28); c.fill(); glass(c, m, x + 18, y + 26, 28, 26, [44, 52, 58], { curtain: rng.chance(0.4) ? 0.6 : 0 }); c.fillStyle = rgb(52, 62, 70); c.beginPath(); c.arc(x + 32, y + 26, 14, Math.PI, 0); c.fill(); m.fillStyle = rgb(255, 230, 0); m.beginPath(); m.arc(x + 32, y + 26, 14, Math.PI, 0); m.fill(); shade(c, x + 31, y + 13, 1.8, 39, 0.55); if (rng.chance(0.25)) { c.fillStyle = gray(182); c.fillRect(x + 20, y + 42, 24, 13); shade(c, x + 21, y + 44, 22, 1.5, -0.4); shade(c, x + 21, y + 48, 22, 1.5, -0.4); m.fillStyle = rgb(0, 60, 0); m.fillRect(x + 20, y + 42, 24, 13); } }); });
  mk('stucco', 232, (c, m) => cells((x, y) => { shade(c, x + 8, y + 12, 9, 40, -0.32); shade(c, x + 47, y + 12, 9, 40, -0.32); for (let k = 0; k < 9; k++) { shade(c, x + 9, y + 14 + k * 4.2, 7, 1.4, -0.22); shade(c, x + 48, y + 14 + k * 4.2, 7, 1.4, -0.22); } shade(c, x + 17, y + 11, 30, 42, -0.45); glass(c, m, x + 19, y + 13, 26, 39, [54, 68, 78], { curtain: rng.chance(0.5) ? 0.7 : 0 }); shade(c, x + 31, y + 13, 2, 39, 0.7); shade(c, x + 15, y + 53, 34, 3, 0.4); }));
  mk('balcony', 230, (c, m) => cells((x, y) => { shade(c, x + 5, y + 5, 54, 48, -0.42); glass(c, m, x + 8, y + 10, 30, 42, [50, 66, 78], { curtain: rng.chance(0.5) ? 0.6 : 0, cw: 0.2 }); shade(c, x + 22, y + 10, 2, 42, 0.55); shade(c, x + 41, y + 10, 16, 42, -0.12); shade(c, x + 2, y + 52, 60, 5, 0.5); shade(c, x + 2, y + 57, 60, 3, -0.45); c.fillStyle = 'rgba(40,44,48,.8)'; c.fillRect(x + 3, y + 33, 58, 2); for (let k = 0; k < 15; k++) c.fillRect(x + 4 + k * 4, y + 34, 1, 18); }));
  mk('deco', 236, (c, m) => cells((x, y, i, j) => { shade(c, x, y, 8, 64, 0.5); shade(c, x + 8, y, 2, 64, -0.3); shade(c, x + 56, y, 2, 64, -0.18); shade(c, x + 16, y + 8, 34, 44, -0.45); glass(c, m, x + 18, y + 10, 30, 40, [50, 70, 78], { blind: rng.chance(0.3) ? 0.4 : 0 }); shade(c, x + 32, y + 10, 2, 40, 0.5); shade(c, x + 18, y + 29, 30, 2, 0.5); shade(c, x + 14, y + 54, 38, 6, -0.12); for (let k = 0; k < 4; k++) shade(c, x + 16 + k * 9, y + 55, 5, 4, 0.4); }));
  mk('panel', 216, (c, m) => cells((x, y) => { shade(c, x, y, 64, 1.6, -0.4); shade(c, x, y, 1.6, 64, -0.4); const w = 24; shade(c, x + 18, y + 14, 30, 32, -0.25); glass(c, m, x + 21, y + 17, w, 26, [50, 62, 70], { blind: rng.chance(0.4) ? 0.6 : 0, curtain: rng.chance(0.3) ? 0.6 : 0 }); shade(c, x + 21, y + 43, w, 2, 0.4); }));
  const corr = (c, pitch, lo) => { for (let x = 0; x < 256; x += pitch) { const g = c.createLinearGradient(x, 0, x + pitch, 0); g.addColorStop(0, `rgba(0,0,0,${lo})`); g.addColorStop(0.35, 'rgba(255,255,255,.22)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${lo})`); c.fillStyle = g; c.fillRect(x, 0, pitch, 256); } };
  mk('warehouse', 204, (c, m) => { corr(c, 8, 0.3); for (let i = 0; i < 4; i++) { shade(c, i * 64 + 8, 26, 48, 44, -0.55); glass(c, m, i * 64 + 10, 28, 44, 40, [70, 82, 84]); for (let k = 1; k < 4; k++) shade(c, i * 64 + 10 + k * 11, 28, 1.6, 40, -0.55); shade(c, i * 64 + 10, 47, 44, 1.6, -0.55); } shade(c, 0, 226, 256, 30, -0.3); shade(c, 0, 224, 256, 2, 0.3); }, 70);
  mk('metal', 206, (c) => { corr(c, 16, 0.32); shade(c, 0, 126, 256, 2.5, -0.35); shade(c, 0, 252, 256, 3, -0.35); }, 90);
  mk('concrete', 200, (c) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { shade(c, i * 128, j * 128, 128, 1.6, -0.3); shade(c, i * 128, j * 128, 1.6, 128, -0.3); for (const [a, b] of [[14, 14], [114, 14], [14, 114], [114, 114]]) { c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(i * 128 + a, j * 128 + b, 2.2, 0, 7); c.fill(); } } });
  const shop = (c, m, shutters) => { for (let i = 0; i < 2; i++) { const x = i * 128; shade(c, x, 0, 128, 60, -0.06); shade(c, x, 58, 128, 4, -0.4); if (shutters && i) { c.fillStyle = gray(150); c.fillRect(x + 8, 62, 112, 180); for (let k = 0; k < 30; k++) shade(c, x + 8, 62 + k * 6, 112, 1.5, -0.3); m.fillStyle = rgb(0, 90, 0); m.fillRect(x + 8, 62, 112, 180); } else { shade(c, x + 6, 62, 116, 172, -0.7); glass(c, m, x + 9, 65, 70, 150, [70, 84, 90]); glass(c, m, x + 84, 65, 34, 172, [58, 70, 76]); c.fillStyle = 'rgba(245,225,170,.28)'; c.fillRect(x + 12, 150, 64, 62); for (let k = 0; k < 7; k++) { c.fillStyle = rgb(rng.range(90, 250), rng.range(80, 220), rng.range(70, 200)); c.globalAlpha = 0.55; c.fillRect(x + 14 + k * 9, 212 - rng.range(18, 58), 7, 60); c.globalAlpha = 1; } c.fillStyle = gray(190); c.fillRect(x + 6, 216, 74, 22); c.fillRect(x + 111, 146, 2.5, 26); shade(c, x + 80, 62, 3, 176, 0.5); } shade(c, x + 122, 58, 12, 198, 0.08); } shade(c, 0, 238, 256, 18, -0.35); };
  mk('shopA', 216, (c, m) => shop(c, m, false)); mk('shopB', 210, (c, m) => shop(c, m, true));
  mk('lobby', 206, (c, m) => { for (let i = 0; i < 2; i++) { const x = i * 128; glass(c, m, x + 16, 16, 112, 232, [62, 82, 94]); for (const k of [0.33, 0.66]) shade(c, x + 16 + 112 * k, 16, 2.5, 232, -0.6); shade(c, x + 16, 92, 112, 3, -0.6); shade(c, x, 0, 16, 256, 0.35); shade(c, x + 14, 0, 3, 256, -0.4); } shade(c, 0, 0, 256, 14, -0.1); shade(c, 0, 248, 256, 8, -0.4); });
  const clap = (c) => { for (let y = 0; y < 256; y += 13) { shade(c, 0, y, 256, 2.4, -0.3); shade(c, 0, y + 2.4, 256, 2, 0.3); } };
  mk('siding', 230, clap);
  mk('sidingWin', 230, (c, m) => { for (let y = 0; y < 256; y += 17) { shade(c, 0, y, 256, 3, -0.28); } for (let i = 0; i < 2; i++) { const x = i * 128 + 34; shade(c, x - 6, 60, 72, 118, 0.85); shade(c, x, 66, 60, 104, -0.6); glass(c, m, x + 2, 68, 56, 100, [58, 70, 80], { curtain: 0.7, cw: 0.24 }); shade(c, x + 28, 68, 4, 100, 0.8); shade(c, x + 2, 115, 56, 4, 0.8); shade(c, x - 9, 176, 78, 7, 0.7); shade(c, x - 9, 183, 78, 4, -0.3); } });
  mk('brickPlain', 200, (c) => bricks(c, 0, 0, 256, 256, 16, 7.11));
  mk('stuccoPlain', 234, (c) => { for (let k = 0; k < 26; k++) shade(c, rng.range(0, 256), rng.range(0, 256), rng.range(4, 30), rng.range(1, 3), -0.05); });
  mk('roofGravel', 172, (c) => { for (let k = 0; k < 900; k++) shade(c, rng.range(0, 256), rng.range(0, 256), rng.range(1, 3), rng.range(1, 3), rng.range(-0.25, 0.25)); shade(c, 0, 127, 256, 1.5, -0.2); shade(c, 127, 0, 1.5, 256, -0.2); }, 5);
  mk('roofTile', [206, 120, 82], (c) => { for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 21.33) { const v = rng.range(0.82, 1.14); const g = c.createLinearGradient(x, 0, x + 21, 0); g.addColorStop(0, rgb(120 * v, 62 * v, 42 * v)); g.addColorStop(0.45, rgb(226 * v, 134 * v, 92 * v)); g.addColorStop(1, rgb(120 * v, 60 * v, 40 * v)); c.fillStyle = g; c.fillRect(x, y, 21.33, 32); } for (let y = 0; y < 256; y += 32) shade(c, 0, y, 256, 4, -0.4); });
  mk('roofShingle', 190, (c) => { for (let y = 0; y < 256; y += 16) for (let x = -20; x < 256; x += 26) { const v = rng.range(150, 214); c.fillStyle = gray(v); c.fillRect(x + (y / 16 % 2) * 13, y, 25, 15); } for (let y = 0; y < 256; y += 16) shade(c, 0, y, 256, 2.5, -0.45); });
  mk('roofMetal', 204, (c) => { for (let x = 0; x < 256; x += 32) { shade(c, x, 0, 3, 256, 0.45); shade(c, x + 3, 0, 3, 256, -0.38); } }, 120);
  mk('wood', [190, 146, 100], (c) => { for (let x = 0; x < 256; x += 32) { const v = rng.range(-0.16, 0.14); shade(c, x, 0, 32, 256, v); shade(c, x, 0, 2.5, 256, -0.55); for (let k = 0; k < 6; k++) shade(c, x + rng.range(4, 28), rng.range(0, 200), 1, rng.range(20, 90), -0.14); } });
  mk('garage', 236, (c, m) => { for (let j = 0; j < 4; j++) { shade(c, 0, j * 64, 256, 3, -0.4); shade(c, 0, j * 64 + 3, 256, 2, 0.4); if (j) for (let i = 0; i < 4; i++) { shade(c, i * 64 + 7, j * 64 + 12, 50, 42, -0.1); shade(c, i * 64 + 9, j * 64 + 14, 46, 38, 0.1); } } for (let i = 0; i < 4; i++) glass(c, m, i * 64 + 8, 12, 48, 40, [60, 70, 78]); shade(c, 0, 0, 5, 256, 0.6); shade(c, 251, 0, 5, 256, 0.6); }, 60);
  mk('door', 210, (c, m) => { shade(c, 0, 0, 256, 256, 0.3); shade(c, 28, 14, 200, 242, -0.5); shade(c, 34, 20, 188, 236, 0.25); for (const [y, h] of [[34, 80], [134, 100]]) { shade(c, 58, y, 140, h, -0.22); shade(c, 66, y + 7, 124, h - 14, 0.12); } glass(c, m, 78, 44, 100, 58, [60, 72, 80]); c.fillStyle = rgb(222, 190, 100); c.beginPath(); c.arc(206, 146, 8, 0, 7); c.fill(); });
  mk('hotel', 238, (c, m) => cells((x, y) => { glass(c, m, x + 3, y + 8, 58, 42, [58, 84, 98], { curtain: rng.chance(0.4) ? 0.5 : 0, cw: 0.16 }); shade(c, x + 31, y + 8, 2, 42, 0.5); shade(c, x, y + 50, 64, 5, 0.6); shade(c, x, y + 55, 64, 5, -0.4); c.fillStyle = 'rgba(180,220,230,.4)'; c.fillRect(x + 2, y + 34, 60, 16); shade(c, x, y, 3, 64, 0.35); }), 40);
  mk('stone', 206, (c) => { for (let r = 0; r < 8; r++) for (let q = -1; q < 5; q++) { const v = rng.range(176, 232); c.fillStyle = rgb(v, v * 0.98, v * 0.94); c.fillRect(q * 64 + (r % 2) * 32 + 1.5, r * 32 + 1.5, 61, 29); } for (let r = 0; r < 8; r++) shade(c, 0, r * 32, 256, 1.5, -0.45); });
  for (const k in out) speckle(out[k][0], S, S, 12, rng, k.startsWith('glass') || k === 'garage' ? 0 : 16);
  return out;
}

function toArrayTexture(layers, S, srgb, aniso) {
  const n = layers.length, data = new Uint8Array(S * S * 4 * n);
  layers.forEach((ctx, i) => { // flip so v goes up the wall
    const src = ctx.getImageData(0, 0, S, S).data;
    for (let y = 0; y < S; y++) data.set(src.subarray(y * S * 4, (y + 1) * S * 4), (i * S * S + (S - 1 - y) * S) * 4);
  });
  const t = new THREE.DataArrayTexture(data, S, S, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------- ground
/** name -> metres covered along the road (roads) or per tile (surfaces) */
export const GROUNDS = {
  street: 16, avenue: 16, highway: 16, road: 16, dirt: 14, asphalt: 9, sidewalk: 6, plaza: 8, grass: 9, parking: 10, concrete: 10, gravel: 7, boardwalk: 5, crosswalk: 4, runway: 60, sand: 9, tiles: 6, track: 16, field: 40, dirtlot: 12,
  floor: 10, lino: 4, carpet: 5, marble: 6, parquet: 4, dance: 8, // indoors: these stay dry and lit
};
export const GID = Object.fromEntries(Object.keys(GROUNDS).map((k, i) => [k, i]));
// 'in:tiles' is the same picture as 'tiles', but under a roof: no rain on it, no sky in it
for (const k of Object.keys(GROUNDS)) { GROUNDS['in:' + k] = GROUNDS[k]; GID['in:' + k] = GID[k] < 20 ? GID[k] + 64 : GID[k]; }

function groundLayers(S, rng) {
  const out = []; const F = S / 512;
  const mk = (name, base, draw, grain, coarse) => {
    const c = cv(S), ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = rgb(...base); ctx.fillRect(0, 0, S, S);
    ctx.save(); ctx.scale(F, F); draw(ctx); ctx.restore(); speckle(ctx, S, S, grain, rng, coarse); out[GID[name]] = ctx;
  };
  const asph = [72, 73, 77];
  const cracks = (c, n, a = 0.35) => { c.strokeStyle = `rgba(30,30,34,${a})`; c.lineWidth = 1.3; for (let k = 0; k < n; k++) { let x = rng.range(20, 492), y = rng.range(20, 492); c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 6; i++) { x = clamp(x + rng.range(-26, 26), 4, 508); y = clamp(y + rng.range(-26, 26), 4, 508); c.lineTo(x, y); } c.stroke(); } };
  const patches = (c, n) => { for (let k = 0; k < n; k++) { c.fillStyle = `rgba(${rng.chance(0.5) ? '40,40,44' : '100,100,104'},.22)`; c.fillRect(rng.range(20, 420), rng.range(10, 420), rng.range(20, 80), rng.range(20, 90)); } };
  const wear = (c, xs, w) => { for (const x of xs) { const g = c.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, 'rgba(30,30,33,0)'); g.addColorStop(0.5, 'rgba(34,34,37,.28)'); g.addColorStop(1, 'rgba(30,30,33,0)'); c.fillStyle = g; c.fillRect(x - w, 0, w * 2, 512); } };
  const line = (c, x, w, col, dash) => { c.fillStyle = col; if (!dash) c.fillRect(x - w / 2, 0, w, 512); else for (let y = 0; y < 512; y += 256) c.fillRect(x - w / 2, y + 60, w, 118); };
  const Y = 'rgba(236,178,52,.92)', W = 'rgba(232,232,226,.9)';
  const m = (total, v) => (v / total + 0.5) * 512; // metres from centre -> px
  mk('street', asph, (c) => { patches(c, 4); wear(c, [-2.7, -1.1, 1.1, 2.7].map((v) => m(11, v)), 26); cracks(c, 5); line(c, 256, 6, Y, true); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 0, 12, 512); c.fillRect(500, 0, 12, 512); }, 22, 10);
  mk('avenue', [68, 69, 73], (c) => { patches(c, 3); wear(c, [-6.4, -4.8, -2.9, -1.3, 1.3, 2.9, 4.8, 6.4].map((v) => m(17, v)), 18); cracks(c, 4); line(c, 252, 4, Y); line(c, 260, 4, Y); line(c, m(17, -3.85), 4, W, true); line(c, m(17, 3.85), 4, W, true); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 0, 9, 512); c.fillRect(503, 0, 9, 512); }, 20, 9);
  mk('highway', [80, 80, 83], (c) => { wear(c, [-6.8, -5.2, -3.1, -1.5, 1.5, 3.1, 5.2, 6.8].map((v) => m(19, v)), 17); line(c, 251, 4.5, Y); line(c, 261, 4.5, Y); line(c, m(19, -4.15), 4, W, true); line(c, m(19, 4.15), 4, W, true); line(c, m(19, -7.9), 4, W); line(c, m(19, 7.9), 4, W); }, 18, 8);
  mk('road', [84, 82, 81], (c) => { patches(c, 5); wear(c, [-2.7, -1.1, 1.1, 2.7].map((v) => m(10.5, v)), 26); cracks(c, 9); line(c, 251, 5, Y, false); line(c, 261, 5, Y, true); line(c, m(10.5, -4.2), 5, W); line(c, m(10.5, 4.2), 5, W); }, 24, 12);
  mk('dirt', [146, 116, 82], (c) => { for (const x of [-2.4, -0.9, 0.9, 2.4].map((v) => m(8, v))) { const g = c.createLinearGradient(x - 34, 0, x + 34, 0); g.addColorStop(0, 'rgba(90,66,42,0)'); g.addColorStop(0.5, 'rgba(92,68,44,.45)'); g.addColorStop(1, 'rgba(90,66,42,0)'); c.fillStyle = g; c.fillRect(x - 34, 0, 68, 512); } c.fillStyle = 'rgba(120,122,70,.35)'; c.fillRect(236, 0, 40, 512); }, 36, 26);
  mk('asphalt', asph, (c) => { patches(c, 3); cracks(c, 4); }, 22, 12);
  mk('sidewalk', [178, 175, 168], (c) => { c.fillStyle = 'rgba(70,68,64,.45)'; for (let i = 0; i < 4; i++) { c.fillRect(i * 128, 0, 3, 512); c.fillRect(0, i * 128, 512, 3); } for (let k = 0; k < 9; k++) { c.fillStyle = 'rgba(60,58,56,.35)'; c.beginPath(); c.arc(rng.range(0, 512), rng.range(0, 512), rng.range(2, 5), 0, 7); c.fill(); } }, 16, 12);
  mk('plaza', [196, 180, 160], (c) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = (i + j) % 2 ? 0.05 : -0.1; c.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(80,40,20,${-v})`; c.fillRect(i * 64, j * 64, 64, 64); } c.fillStyle = 'rgba(70,60,50,.4)'; for (let i = 0; i < 8; i++) { c.fillRect(i * 64, 0, 2, 512); c.fillRect(0, i * 64, 512, 2); } }, 14, 8);
  mk('grass', [98, 128, 58], (c) => { for (let k = 0; k < 2600; k++) { c.fillStyle = rng.pick(['rgba(130,160,70,.35)', 'rgba(60,92,36,.35)', 'rgba(160,166,92,.25)', 'rgba(44,74,30,.3)']); c.fillRect(rng.range(0, 512), rng.range(0, 512), rng.range(1, 3), rng.range(3, 10)); } }, 26, 24);
  mk('parking', asph, (c) => { wear(c, [128, 384], 90); c.fillStyle = W; for (let i = 0; i < 4; i++) c.fillRect(0, i * 128, 236, 4); for (let i = 0; i < 4; i++) c.fillRect(276, i * 128, 236, 4); cracks(c, 4); }, 20, 10);
  mk('concrete', [172, 170, 164], (c) => { c.fillStyle = 'rgba(60,60,60,.4)'; for (let i = 0; i < 2; i++) { c.fillRect(i * 256, 0, 3, 512); c.fillRect(0, i * 256, 512, 3); } cracks(c, 6, 0.25); }, 14, 16);
  mk('gravel', [150, 140, 124], (c) => { for (let k = 0; k < 3200; k++) { const v = rng.range(90, 205); c.fillStyle = `rgba(${v | 0},${(v * 0.95) | 0},${(v * 0.88) | 0},.55)`; c.fillRect(rng.range(0, 512), rng.range(0, 512), rng.range(2, 6), rng.range(2, 6)); } }, 26, 14);
  mk('boardwalk', [176, 138, 98], (c) => { for (let y = 0; y < 512; y += 36.57) { c.fillStyle = `rgba(${rng.chance(0.5) ? '255,235,200' : '60,34,14'},${rng.range(0.04, 0.18)})`; c.fillRect(0, y, 512, 36); c.fillStyle = 'rgba(40,24,12,.7)'; c.fillRect(0, y, 512, 4); } }, 20, 8);
  mk('crosswalk', asph, (c) => { c.fillStyle = W; for (let i = 0; i < 4; i++) c.fillRect(i * 128 + 32, 0, 64, 512); }, 22, 10);
  mk('runway', [82, 82, 86], (c) => { c.fillStyle = W; c.fillRect(250, 60, 12, 260); c.fillRect(14, 0, 7, 512); c.fillRect(491, 0, 7, 512); wear(c, [190, 322], 70); }, 16, 8);
  mk('sand', [224, 200, 152], (c) => { for (let k = 0; k < 60; k++) { c.strokeStyle = 'rgba(180,150,104,.25)'; c.lineWidth = 3; const y = rng.range(0, 512); c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + 12, 340, y - 12, 512, y); c.stroke(); } }, 18, 14);
  mk('tiles', [214, 208, 198], (c) => { c.fillStyle = 'rgba(90,86,80,.5)'; for (let i = 0; i < 8; i++) { c.fillRect(i * 64, 0, 2, 512); c.fillRect(0, i * 64, 512, 2); } }, 8, 6);
  mk('track', [62, 62, 66], (c) => { wear(c, [150, 256, 362], 60); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#e8e4dc' : '#d2412f'; c.fillRect(0, i * 128, 26, 128); c.fillRect(486, i * 128, 26, 128); } line(c, 34, 4, W); line(c, 478, 4, W); }, 16, 8);
  mk('field', [92, 138, 58], (c) => { for (let i = 0; i < 8; i++) if (i % 2) { c.fillStyle = 'rgba(255,255,200,.08)'; c.fillRect(0, i * 64, 512, 64); } }, 18, 10);
  mk('dirtlot', [152, 128, 98], (c) => { cracks(c, 14, 0.2); }, 30, 28);
  mk('floor', [150, 152, 154], (c) => { c.fillStyle = 'rgba(40,40,44,.35)'; c.fillRect(0, 0, 2, 512); c.fillRect(0, 0, 512, 2); for (let k = 0; k < 16; k++) { c.fillStyle = 'rgba(40,36,32,.1)'; c.beginPath(); c.ellipse(rng.range(0, 512), rng.range(0, 512), rng.range(8, 46), rng.range(6, 26), rng.range(0, 3), 0, 7); c.fill(); } }, 7, 9);
  mk('lino', [226, 226, 218], (c) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if ((i + j) % 2) { c.fillStyle = 'rgba(74,120,96,.55)'; c.fillRect(i * 64, j * 64, 64, 64); } c.fillStyle = 'rgba(60,60,60,.25)'; for (let i = 0; i < 8; i++) { c.fillRect(i * 64, 0, 1.5, 512); c.fillRect(0, i * 64, 512, 1.5); } }, 6, 4);
  mk('carpet', [112, 42, 52], (c) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(232,176,75,.3)'; c.beginPath(); c.moveTo(i * 64 + 32, j * 64 + 12); c.lineTo(i * 64 + 50, j * 64 + 32); c.lineTo(i * 64 + 32, j * 64 + 52); c.lineTo(i * 64 + 14, j * 64 + 32); c.fill(); } }, 24, 6);
  mk('marble', [228, 222, 210], (c) => { for (let k = 0; k < 26; k++) { c.strokeStyle = `rgba(120,108,92,${rng.range(0.08, 0.28)})`; c.lineWidth = rng.range(0.8, 3); let x = rng.range(0, 512), y = rng.range(0, 512); c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 7; i++) { x += rng.range(-60, 60); y += rng.range(-60, 60); c.lineTo(x, y); } c.stroke(); } c.fillStyle = 'rgba(90,80,64,.5)'; for (let i = 0; i < 4; i++) { c.fillRect(i * 128, 0, 1.6, 512); c.fillRect(0, i * 128, 512, 1.6); } for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(40,58,48,.8)'; c.save(); c.translate(i * 128, j * 128); c.rotate(0.785); c.fillRect(-11, -11, 22, 22); c.restore(); } }, 5, 6);
  mk('parquet', [170, 122, 76], (c) => { for (let y = 0; y < 16; y++) for (let x = -1; x < 5; x++) { c.fillStyle = `rgba(${rng.chance(0.5) ? '255,220,170' : '60,30,10'},${rng.range(0.03, 0.2)})`; c.fillRect(x * 128 + (y % 2) * 64, y * 32, 127, 31); c.fillStyle = 'rgba(40,22,8,.5)'; c.fillRect(x * 128 + (y % 2) * 64, y * 32, 1.5, 32); } c.fillStyle = 'rgba(40,22,8,.45)'; for (let y = 0; y < 16; y++) c.fillRect(0, y * 32, 512, 1.5); }, 10, 5);
  mk('dance', [40, 30, 60], (c) => { const P = ['#ff3d81', '#26e0ff', '#ffb02e', '#8dff5a', '#b06bff']; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { c.fillStyle = P[(i * 3 + j * 5 + (i * j) % 3) % 5]; c.globalAlpha = rng.range(0.35, 1); c.fillRect(i * 64 + 3, j * 64 + 3, 58, 58); } c.globalAlpha = 1; }, 4, 0);
  return out;
}

/** Four tiling detail patterns packed into one texture: grass, sand, rock, dirt. */
function detailTexture(S, rng) {
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, o = (y * S + x) * 4;
    const g = tileNoise(u, v, 48, 1) * 0.5 + tileNoise(u, v, 110, 2) * 0.6 + tileNoise(u, v, 9, 3) * 0.35;
    const s = tileNoise(u, v * 1, 22, 4) * 0.22 + tileNoise(u, v, 90, 5) * 0.3 + Math.sin((v * 26 + tileNoise(u, v, 5, 6) * 1.4) * Math.PI * 2) * 0.12;
    const r = Math.abs(tileNoise(u, v, 10, 7)) * -1.3 + 0.4 + tileNoise(u, v, 34, 8) * 0.55 + Math.sin((v * 12 + tileNoise(u, v, 4, 9) * 2) * Math.PI * 2) * 0.16;
    const q = tileNoise(u, v, 30, 10) * 0.5 + tileNoise(u, v, 70, 11) * 0.55;
    d[o] = clamp(150 + g * 95 + rng.range(-9, 9), 0, 255); d[o + 1] = clamp(164 + s * 90 + rng.range(-7, 7), 0, 255); d[o + 2] = clamp(150 + r * 100 + rng.range(-9, 9), 0, 255); d[o + 3] = clamp(150 + q * 95 + rng.range(-9, 9), 0, 255);
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Small tiling noise used by clouds, water and wet roads. */
function noiseTexture(S) {
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, o = (y * S + x) * 4;
    const f = (fr, sd) => tileNoise(u, v, fr, sd);
    const c = f(4, 20) * 0.55 + f(8, 21) * 0.3 + f(16, 22) * 0.17 + f(32, 23) * 0.09;
    d[o] = clamp(128 + c * 150, 0, 255); d[o + 1] = clamp(128 + (f(8, 24) * 0.6 + f(16, 25) * 0.4) * 140, 0, 255);
    d[o + 2] = clamp(128 + (f(10, 26) * 0.6 + f(20, 27) * 0.4) * 140, 0, 255); d[o + 3] = clamp(128 + f(40, 28) * 150, 0, 255);
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- signs
/** Invented local businesses. kind matches shop types where it matters. */
export const SIGNS = [
  ['LOUD HARDWARE', '#ffd23f', '#1d1b1a', 'guns'], ['SECOND SKIN', '#ff5d8f', '#2b1020', 'clothes'], ['WRENCH & FLAME', '#ff7a1a', '#1f1410', 'mods'], ['HALCYON MOTOR HAUS', '#f4f1ea', '#12343b', 'cars'],
  ['NITE OWL MART', '#b8f35a', '#14301c', 'store'], ['ZIP FUEL', '#ffffff', '#d1301f', 'gas'], ['BURGER VOLCANO', '#ffcf33', '#b3231a', 'food'], ['TACO TSUNAMI', '#ffffff', '#0a7f86', 'food'],
  ['NOODLE CANNON', '#ffe7c2', '#a3141f', 'food'], ['BIG SLICE', '#ffffff', '#0f7a3d', 'food'], ['MERCY POINT HOSPITAL', '#ffffff', '#b8242c', 'hospital'], ['ISLAND POLICE', '#ffffff', '#1c3f7a', 'police'],
  ['THE THERMOCLINE', '#7df0ff', '#1b0f33', 'club'], ['CLUB MERCURY', '#ff8af0', '#220a2e', 'club'], ['LAST CALL', '#ffb347', '#2b1408', 'bar'], ['THE RUSTY HOOK', '#e9dcc0', '#1d3b45', 'bar'],
  ['GOLDEN GECKO', '#ffd86b', '#0d3b2a', 'casino'], ['MIRAGE ROYALE', '#fff0b8', '#5a0f3c', 'casino'], ['LUCKY THIRTEEN', '#ff5b4d', '#140e0c', 'casino'], ['SUNDOWN MOTEL', '#ffe3a3', '#a1442b', 'motel'],
  ['PALM & ANCHOR', '#ffffff', '#1f6f78', 'hotel'], ['HOTEL ISOTHERM', '#ffd9b0', '#7a1e35', 'hotel'], ['CORAL COURT', '#ffffff', '#e0605a', 'hotel'], ['BELLWETHER BANK', '#e8d9a8', '#12352b', 'bank'],
  ['VINYL DEPOT', '#f7f0ff', '#4b2a7a', 'shop'], ['GRIND COFFEE', '#ffe9cf', '#4a2c1a', 'food'], ['SUDS & BUBBLES', '#e9fbff', '#1779a8', 'shop'], ['PAWN KING', '#ffe14d', '#3a1c55', 'shop'],
  ['IRON TEMPLE GYM', '#ffffff', '#222222', 'shop'], ['DR. MOLAR DDS', '#0f5a66', '#dff6f3', 'shop'], ['FERN & FROND', '#eafbd8', '#2c5a2e', 'shop'], ['TIDEPOOL ARCADE', '#8cffde', '#231a4a', 'shop'],
  ['CINDER RING', '#ffffff', '#c22d1c', 'race'], ['GANNET FISH CO', '#ffffff', '#24506e', 'shop'], ['CANEBRAKE FEED', '#fff3c9', '#5b3a1b', 'shop'], ['HIGHPINE LODGE', '#ffeccc', '#3d2a1e', 'hotel'],
  ['24H DINER', '#fff4d6', '#c43a31', 'food'], ['HOT WAX SURF', '#ffffff', '#ef7f45', 'shop'], ['INK & IRON', '#ffffff', '#1a1a1a', 'shop'], ['QUIK KEYS', '#ffffff', '#3366aa', 'shop'],
  // over in Los Ventura (marked, so that the first island keeps the signs it has)
  ['THE SCARLET COMET', '#ffd98a', '#8c1220', 'casino', 1], ['THE IVORY TOWER', '#8a6a1f', '#f8f1df', 'casino', 1], ['THE THOUSAND AND TWO', '#ffe7a0', '#0f5f6e', 'casino', 1], ['DOUBLE OR NOTHING', '#ffffff', '#1d1b1a', 'casino', 1],
  ['VELVET ROPE', '#ffc2e6', '#4a0f33', 'club', 1], ['THE LOW NOTE', '#8fd8ff', '#14183a', 'bar', 1], ['DUMPLING CLUB', '#fff0c9', '#b3231a', 'food', 1], ['THE COPPER CUP', '#ffd9b0', '#5a2f1a', 'food', 1],
  ['HOTEL MERIDIAN', '#ffffff', '#1f4f78', 'hotel', 1], ['THE ORPHELIA', '#ffe9b0', '#6a1020', 'show', 1], ['THE BIJOU', '#1d1b1a', '#ffc531', 'show', 1], ['WEDDINGS WHILE U WAIT', '#d6254d', '#fff3f6', 'shop', 1],
  ['WONDERWHARF', '#ffe14d', '#0f6f86', 'fair', 1], ['THE NOSEBLEED', '#ffffff', '#c22d1c', 'fair', 1], ['THE PLUNGE', '#1d1b1a', '#ffd23f', 'fair', 1], ['THE MERIDIAN', '#ffffff', '#17324a', 'fair', 1],
];
export const signNamed = (t) => Math.max(0, SIGNS.findIndex((s) => s[0] === t));
/** Fictional billboard ads: headline, small line, background, ink, accent */
const ADS = [
  ['FEEL THE BURN', 'Magma Hot Sauce', '#d8321d', '#fff3d6', '#ffc531'], ['GO COASTAL', 'Coral Strand Resorts', '#0d8a93', '#fff6e2', '#ffb26b'], ['SLEEP IS FOR THE WEAK', 'Voltage Cola', '#1b1440', '#f6f2ff', '#5effb1'],
  ['SUED? GOOD.', 'Pike & Pike, Attorneys', '#f2e4c4', '#1c2a39', '#c43325'], ['IT PROBABLY FLIES', 'Gannet Air', '#6fb7e0', '#0d2a45', '#ffffff'], ['BIGGER TYRES', 'Bigger problems. Grubb Tyre', '#232323', '#ffd23f', '#e84d2a'],
  ['EAT THE VOLCANO', 'Burger Volcano, 11 locations', '#ffb81f', '#7a1410', '#ffffff'], ['YOU DESERVE A YACHT', 'Bellwether Bank loans', '#123a4d', '#f4ead2', '#e8b04b'], ['97.7 ISOTHERM FM', 'All heat, no sense', '#e23d6d', '#fff2e8', '#ffd447'],
  ['LOSE THE WEEKEND', 'Mirage Wells', '#4a103a', '#ffe7a8', '#ff6a3d'], ['CLEAN CASH', 'Suds & Bubbles Laundry', '#dff3f7', '#14506b', '#2aa7c9'], ['VOTE NOBODY', 'Nobody cares about you', '#f7f2ea', '#22303f', '#d2382c'],
  ['STAY LOST', 'Los Ventura. It’s Tuesday somewhere', '#2a1250', '#ffe7a8', '#ff3f7f'], ['TONIGHT ONLY', 'Every night at The Orphelia', '#7a1020', '#fff0c9', '#ffb02e'], ['RIDE IT TWICE', 'The Nosebleed, Wonderwharf', '#0f6f86', '#ffffff', '#ff5a3a'], ['BET THE HOUSE', 'Then bet the neighbors’. Scarlet Comet', '#16161a', '#ffd23f', '#d7263d'],
];
export const SIGN_COLS = 4, SIGN_ROWS = 22, AD_COUNT = 12;
const FONT_D = 'Shrikhand, "Arial Black", Impact, sans-serif', FONT_C = '"Barlow Condensed", "Arial Narrow", sans-serif';
/** One atlas: signs are 512x128 cells (10 rows), ads 512x256 (3 rows), then the same again for the second island: 4 rows and 1. */
const signY = (i) => ((i / 4) | 0) * 128 + (i < 40 ? 0 : 768), adY = (i) => (i < 12 ? 1280 : 1792) + ((i / 4) | 0) * 256, SH = 2816;
function signAtlas() {
  const c = cv(2048, 2816), x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, 2048, 2816); x.textAlign = 'center'; x.textBaseline = 'middle';
  const fit = (txt, font, size, max, px, py) => { let s = size; do { x.font = font.replace('$', s); s -= 3; } while (x.measureText(txt).width > max && s > 10); x.fillText(txt, px, py); };
  SIGNS.forEach(([t, ink, bg, kind], i) => {
    const X = (i % 4) * 512, Y = signY(i); x.fillStyle = bg; x.fillRect(X, Y, 512, 128);
    x.strokeStyle = ink; x.lineWidth = 5; if (i % 3 !== 1) x.strokeRect(X + 9, Y + 9, 494, 110);
    x.fillStyle = ink; const script = ['club', 'casino', 'hotel', 'motel', 'food', 'bar', 'show', 'fair'].includes(kind);
    fit(t, script ? `$px ${FONT_D}` : `800 $px ${FONT_C}`, script ? 74 : 88, 452, X + 256, Y + 68);
  });
  ADS.forEach(([h, s, bg, ink, acc], i) => {
    const X = (i % 4) * 512, Y = adY(i); x.save(); x.beginPath(); x.rect(X, Y, 512, 256); x.clip(); x.fillStyle = bg; x.fillRect(X, Y, 512, 256);
    x.fillStyle = acc; x.beginPath();
    if (i % 3 === 0) x.arc(X + 420, Y + 210, 150, 0, 7); else if (i % 3 === 1) { x.moveTo(X, Y + 256); x.lineTo(X + 512, Y + 150); x.lineTo(X + 512, Y + 256); } else x.rect(X, Y + 196, 512, 60);
    x.fill(); x.fillStyle = ink; fit(h, `$px ${FONT_D}`, 82, 470, X + 256, Y + 96); x.fillStyle = i % 3 === 2 ? bg : ink; fit(s, `700 $px ${FONT_C}`, 46, 470, X + 256, Y + 222); x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
/** UV rect [u0,v0,u1,v1] for sign or ad index */
export function signUV(i) { const X = i % 4, Y = signY(i); return [X / 4, 1 - (Y + 128) / SH, (X + 1) / 4, 1 - Y / SH]; }
export function adUV(i) { const X = i % 4, Y = adY(i); return [X / 4, 1 - (Y + 256) / SH, (X + 1) / 4, 1 - Y / SH]; }
/** All signs of a kind: those of the first island, or (far) those of Los Ventura. */
export const signsOf = (kind, far = false) => SIGNS.map((s, i) => [s, i]).filter(([s]) => s[3] === kind && !!s[4] === far).map(([, i]) => i);

// ---------------------------------------------------------------- particles
/** 4x2 atlas: smoke, soft glow, spark, fire, ring, debris, flash star, droplet */
function particleAtlas() {
  const c = cv(512, 256), x = c.getContext('2d'), rng = new RNG(8);
  const soft = (X, Y, r, stops) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`)); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); };
  for (let k = 0; k < 26; k++) { const a = rng.range(0, 7), r = rng.range(0, 30); soft(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, rng.range(14, 30), [[0, 0.22], [1, 0]]); }
  soft(192, 64, 62, [[0, 1], [0.2, 0.55], [0.5, 0.16], [1, 0]]);
  { const g = x.createLinearGradient(256, 0, 384, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(260, 59, 120, 10); }
  for (let k = 0; k < 20; k++) { const a = rng.range(0, 7), r = rng.range(0, 24); soft(448 + Math.cos(a) * r, 64 + Math.sin(a) * r, rng.range(12, 34), [[0, 0.4], [0.5, 0.16], [1, 0]]); }
  x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 7; x.beginPath(); x.arc(64, 192, 48, 0, 7); x.stroke();
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(170, 170); x.lineTo(222, 180); x.lineTo(208, 220); x.lineTo(172, 214); x.fill();
  x.save(); x.translate(320, 192); x.fillStyle = 'rgba(255,255,255,.95)'; for (let k = 0; k < 7; k++) { x.rotate((Math.PI * 2) / 7); x.beginPath(); x.moveTo(-7, 0); x.lineTo(0, -rng.range(38, 60)); x.lineTo(7, 0); x.fill(); } x.restore(); soft(320, 192, 34, [[0, 1], [1, 0]]);
  soft(448, 192, 40, [[0, 0.9], [0.6, 0.6], [1, 0]]);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}


/** 2x2 atlas of cut-out foliage: leaf cluster, pine bough, palm frond, grass tuft. Greyscale; tinted by vertex colour. */
export const LEAF = { broad: [0, 0.5, 0.5, 1], pine: [0.5, 0.5, 1, 1], palm: [0, 0, 0.5, 0.5], grass: [0.5, 0, 0.94, 0.5], solid: [0.985, 0.02] };
function leafAtlas(S) {
  const c = cv(S), x = c.getContext('2d', { willReadFrequently: true }), rng = new RNG(5), Q = S / 1024; x.scale(Q, Q); const g = (v) => gray(clamp(v, 0, 255));
  const leaf = (px, py, a, l, w, v) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = g(v); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.quadraticCurveTo(l * 0.45, w, 0, 0); x.fill(); x.strokeStyle = g(v * 0.78); x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(l * 0.9, 0); x.stroke(); x.restore(); };
  for (let k = 0; k < 330; k++) { const a = rng.range(0, 6.283), r = Math.sqrt(rng.next()) * 205, lump = 1 + 0.12 * Math.sin(a * 5 + 1); leaf(256 + Math.cos(a) * r * lump, 256 + Math.sin(a) * r * lump, a + rng.range(-1.1, 1.1), rng.range(26, 52), rng.range(9, 17), 150 + k * 0.28 + rng.range(-20, 20)); }
  x.save(); x.beginPath(); x.rect(512, 0, 512, 512); x.clip(); x.strokeStyle = g(120); x.lineWidth = 9; x.beginPath(); x.moveTo(768, 512); x.lineTo(768, 30); x.stroke(); // bough grows from bottom to top
  for (let k = 0; k < 24; k++) { const y = 500 - k * 19.5, w = 235 * (1 - Math.pow(k / 25, 1.5)) + 14; for (const s of [-1, 1]) { const ex = 768 + s * w * rng.range(0.82, 1), ey = y - w * 0.42; x.strokeStyle = g(130); x.lineWidth = 5; x.beginPath(); x.moveTo(768, y); x.lineTo(ex, ey); x.stroke(); const n = Math.ceil(w / 7); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, bx = lerp(768, ex, t), by = lerp(y, ey, t), q = rng.range(14, 24); x.strokeStyle = g(160 + t * 50 + rng.range(-25, 30)); x.lineWidth = 4.4; x.beginPath(); x.moveTo(bx - s * 3, by + q * 0.75); x.lineTo(bx + s * 5, by); x.lineTo(bx + s * 3, by - q); x.stroke(); } } } x.restore();
  x.save(); x.beginPath(); x.rect(0, 512, 512, 512); x.clip(); x.strokeStyle = g(205); x.lineWidth = 10; x.beginPath(); x.moveTo(0, 768); x.lineTo(505, 768); x.stroke(); // frond runs left to right
  for (let k = 0; k < 62; k++) { const t = k / 62, X = 8 + t * 492, l = 238 * Math.pow(Math.sin(Math.min(1, t * 0.93 + 0.12) * 3.0), 0.75) + 16; for (const s of [-1, 1]) leaf(X, 768, s * (1.12 - t * 0.55) + rng.range(-0.05, 0.05), l, 6.2, 165 + rng.range(-25, 45)); } x.restore();
  x.save(); x.beginPath(); x.rect(512, 512, 482, 512); x.clip(); for (let k = 0; k < 74; k++) { const b = 768 + rng.range(-120, 120), h = rng.range(190, 480), dx = (b - 768) * 0.9 + rng.range(-70, 70), w = rng.range(6, 11); x.fillStyle = g(130 + rng.range(0, 100)); x.beginPath(); x.moveTo(b - w, 1024); x.quadraticCurveTo(b + dx * 0.25, 1024 - h * 0.6, b + dx, 1024 - h); x.quadraticCurveTo(b + dx * 0.25 + w, 1024 - h * 0.55, b + w, 1024); x.fill(); } x.restore();
  x.fillStyle = '#fff'; x.fillRect(998, 990, 26, 34); const im = x.getImageData(0, 0, S, S), d = im.data, out = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let i = 0; i < S; i++) { const a = (y * S + i) * 4, o = ((S - 1 - y) * S + i) * 4, k = d[a + 3] > 8; out[o] = k ? d[a] : 175; out[o + 1] = k ? d[a + 1] : 175; out[o + 2] = k ? d[a + 2] : 175; out[o + 3] = d[a + 3]; }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Glow pool painted on the ground under lamps. */
function poolTexture() { const c = cv(128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.35, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }

export const TEX = {};
export function* buildTextures(quality = 2) {
  const rng = new RNG(77), fs = quality > 0 ? 256 : 128, gs = quality > 1 ? 512 : 256, an = quality > 1 ? 8 : quality > 0 ? 4 : 2;
  const f = facadeLayers(fs, rng), names = Object.keys(FACADES); yield 'facades';
  TEX.facade = toArrayTexture(names.map((n) => f[n][0]), fs, true, an); TEX.facadeMask = toArrayTexture(names.map((n) => f[n][1]), fs, false, an); yield 'facades';
  const g = groundLayers(gs, rng); yield 'streets';
  TEX.ground = toArrayTexture(g, gs, true, an); yield 'streets';
  TEX.detail = detailTexture(quality > 0 ? 512 : 256, rng); yield 'ground';
  TEX.noise = noiseTexture(256); TEX.signs = signAtlas(); TEX.inside = insideAtlas(quality); TEX.particles = particleAtlas(); TEX.pool = poolTexture(); TEX.leaf = leafAtlas(quality > 0 ? 1024 : 512); yield 'signs';
}
