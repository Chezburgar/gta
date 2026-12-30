/** SHA-256 as hex: the browser's own where it has one, which pages on plain http don't. */
export async function sha256(text) {
  const b = new TextEncoder().encode(text); if (globalThis.crypto?.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return slow(b);
}
/** The same in plain JavaScript. */
export function slow(b) {
  const H = [], K = [], prime = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; }, frac = (x) => ((x % 1) * 4294967296) | 0; for (let n = 2; K.length < 64; n++) if (prime(n)) { if (H.length < 8) H.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))); }
  const L = b.length, M = new Uint8Array(((L + 72) >> 6) << 6), v = new DataView(M.buffer), W = new Int32Array(64), rot = (x, n) => (x >>> n) | (x << (32 - n)); M.set(b); M[L] = 128; v.setUint32(M.length - 8, Math.floor(L / 536870912)); v.setUint32(M.length - 4, L << 3);
  for (let o = 0; o < M.length; o += 64) {
    for (let i = 0; i < 64; i++) { if (i < 16) { W[i] = v.getInt32(o + i * 4); continue; } const x = W[i - 15], y = W[i - 2]; W[i] = (W[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) + W[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10))) | 0; }
    let [a, q, c, d, e, f, g, h] = H; for (let i = 0; i < 64; i++) { const t = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0, u = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & q) ^ (a & c) ^ (q & c))) | 0; h = g; g = f; f = e; e = (d + t) | 0; d = c; c = q; q = a; a = (t + u) | 0; }
    [a, q, c, d, e, f, g, h].forEach((x, i) => (H[i] = (H[i] + x) | 0));
  } return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
