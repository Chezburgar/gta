// Looks into a sound file before it goes on air: title and artist, length, and how
// loud it is, so that a quiet song and a loud one come out of the radio alike.
import { clamp } from '../core/util.js';

const TYPES = ['mp3', 'm4a', 'mp4', 'aac', 'ogg', 'oga', 'opus', 'wav', 'webm', 'flac'], LOUD = -15;
export const ACCEPT = 'audio/*,' + TYPES.map((t) => '.' + t).join(',');
const str = (b, enc = 'utf-8') => new TextDecoder(enc).decode(b).replace(/\u0000+$/, '').split('\u0000')[0].trim(), is = (b, o, s) => [...s].every((c, i) => b[o + i] === c.charCodeAt(0));

/** Some mp3s have a zero after every 0xff, so that old players don't take a picture for sound. */
const bare = (b) => { const o = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) { o[n++] = b[i]; if (b[i] === 255 && b[i + 1] === 0) i++; } return o.subarray(0, n); };
/** The picture in an mp3: what kind of file, what it shows and a caption come first. */
const apic = (t, old) => { let i = 4; if (!old) for (i = 1; t[i]; ) i++; i += old ? 1 : 2; if (t[0] === 1 || t[0] === 2) { while (i < t.length && (t[i] || t[i + 1])) i += 2; i += 2; } else { while (t[i]) i++; i++; } return t.slice(i); };
/** ID3 tags at the start of an mp3. */
function id3(b) {
  if (b[5] & 0x80 && b[3] < 4) { const n = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]), t = bare(b.subarray(10, n)), h = b.slice(0, 10); h[5] &= 0x7f; for (let i = 0; i < 4; i++) h[6 + i] = (t.length >> (21 - i * 7)) & 127; b = new Uint8Array(10 + t.length); b.set(h); b.set(t, 10); }
  const ver = b[3], syn = (o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3], end = Math.min(b.length, 10 + syn(6)), old = ver === 2, out = {}; let o = 10; if (b[5] & 0x40) o += ver === 4 ? syn(10) : ((b[10] << 24) | (b[11] << 16) | (b[12] << 8) | b[13]) + 4;
  while (o + (old ? 6 : 10) < end && b[o]) {
    const id = String.fromCharCode(...b.subarray(o, o + (old ? 3 : 4))), n = old ? (b[o + 3] << 16) | (b[o + 4] << 8) | b[o + 5] : ver === 4 ? syn(o + 4) : (b[o + 4] << 24) | (b[o + 5] << 16) | (b[o + 6] << 8) | b[o + 7], d = o + (old ? 6 : 10); if (n <= 0 || d + n > end) break;
    const k = { TIT2: 'title', TT2: 'title', TPE1: 'by', TP1: 'by' }[id]; if (k) { const t = b.subarray(d + 1, d + n), e = b[d]; out[k] = e === 0 ? str(t, 'windows-1252') : e === 3 ? str(t) : e === 2 ? str(t, 'utf-16be') : t[0] === 0xfe ? str(t.subarray(2), 'utf-16be') : str(t[0] === 0xff ? t.subarray(2) : t, 'utf-16le'); } else if ((id === 'APIC' || id === 'PIC') && !out.art) { const f = ver === 4 ? b[o + 9] : 0, t = b.subarray(d + (f & 1 ? 4 : 0), d + n); out.art = apic(f & 2 ? bare(t) : t, old); } o = d + n;
  } return out;
}
/** Tags in an m4a are boxes inside boxes. */
function mp4(b) {
  const v = new DataView(b.buffer, b.byteOffset), out = {}, walk = (o, end, path) => { while (o + 8 <= end) { let n = v.getUint32(o); const id = String.fromCharCode(...b.subarray(o + 4, o + 8)); let h = 8; if (n === 1) { n = Number(v.getBigUint64(o + 8)); h = 16; } if (n === 0) n = end - o; if (n < h || o + n > end) return; const k = { '\u00a9nam': 'title', '\u00a9ART': 'by' }[id];
    if (['moov', 'udta', 'ilst'].includes(id)) walk(o + h, o + n, id); else if (id === 'meta') walk(o + h + 4, o + n, id); else if (path === 'ilst' && k && is(b, o + 12, 'data')) out[k] = str(b.subarray(o + 24, o + n)); else if (path === 'ilst' && id === 'covr' && is(b, o + 12, 'data')) out.art = b.slice(o + 24, Math.min(o + n, o + 8 + v.getUint32(o + 8))); o += n; } }; walk(0, b.length, ''); return out;
}
/** NAME=value lines, as ogg, opus and flac have them. */
function vorbis(b, o) { const v = new DataView(b.buffer, b.byteOffset), out = {}; o += 4 + v.getUint32(o, true); let n = v.getUint32(o, true); o += 4; while (n-- > 0 && o + 4 < b.length) { const l = v.getUint32(o, true); o += 4; const t = str(b.subarray(o, o + Math.min(l, 400))), i = t.indexOf('='), k = { TITLE: 'title', ARTIST: 'by' }[t.slice(0, i).toUpperCase()]; if (k) out[k] ??= t.slice(i + 1); o += l; } return out; }
/** The picture in a flac. */
const block = (b, o) => { const v = new DataView(b.buffer, b.byteOffset); o += 4; o += 4 + v.getUint32(o); o += 4 + v.getUint32(o) + 16; return b.slice(o + 4, o + 4 + v.getUint32(o)); };
/** What a file says about itself: { title, by, art }. */
export function tags(b) {
  try {
    if (is(b, 0, 'ID3')) return id3(b); if (is(b, 4, 'ftyp')) return mp4(b);
    if (is(b, 0, 'fLaC')) { const out = {}; let o = 4; while (o + 4 < b.length) { const t = b[o], n = (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]; if ((t & 127) === 4) Object.assign(out, vorbis(b, o + 4)); else if ((t & 127) === 6 && !out.art) out.art = block(b, o + 4); if (t & 128) break; o += 4 + n; } return out; }
    if (is(b, 0, 'OggS')) for (let o = 28, e = Math.min(b.length - 16, 65536); o < e; o++) { if (b[o] === 3 && is(b, o + 1, 'vorbis')) return vorbis(b, o + 7); if (b[o] === 79 && is(b, o, 'OpusTags')) return vorbis(b, o + 8); }
  } catch { /* the file name will do */ } return {};
}
/** "03 - Some Band - Some Song.mp3" says a lot already. */
export function fromName(name) { const s = name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\d{1,3}\s*[-.)]\s*/, ''), i = s.indexOf(' - '); return i > 0 ? { by: s.slice(0, i).trim(), title: s.slice(i + 3).trim() } : { title: s, by: '' }; }

/** Loudness the way broadcasters measure it (ITU-R BS.1770): [LUFS, highest peak]. */
export function loudness(b) {
  const fs = b.sampleRate, W = Math.round(fs * 0.4), P = new Float64Array(Math.max(1, Math.floor(b.length / W))); let peak = 0;
  let K = Math.tan((Math.PI * 1681.97445) / fs), Q = 0.70717524; const V = 10 ** (3.99984385 / 20), B = V ** 0.49966677, a0 = 1 + K / Q + K * K, p = [(V + (B * K) / Q + K * K) / a0, (2 * (K * K - V)) / a0, (V - (B * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]; K = Math.tan((Math.PI * 38.1354709) / fs); Q = 0.50032704; const c0 = 1 + K / Q + K * K, q = [(2 * (K * K - 1)) / c0, (1 - K / Q + K * K) / c0];
  for (let ch = 0; ch < Math.min(2, b.numberOfChannels); ch++) { const X = b.getChannelData(ch); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0; for (let k = 0, i = 0; k < P.length; k++) { let s = 0; for (let n = 0; n < W; n++, i++) { const x = X[i], y = p[0] * x + p[1] * x1 + p[2] * x2 - p[3] * y1 - p[4] * y2, z = y - 2 * y1 + y2 - q[0] * z1 - q[1] * z2; if (x > peak) peak = x; else if (-x > peak) peak = -x; x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z; s += z * z; } P[k] += s / W; } }
  const dB = (x) => -0.691 + 10 * Math.log10(x || 1e-12), mean = (min) => { let s = 0, n = 0; for (const x of P) if (dB(x) > min) { s += x; n++; } return n ? dB(s / n) : -70; }; return [mean(mean(-70) - 10), peak];
}
const decode = async (buf, sr = 22050) => { const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; try { return await new C(2, 1, sr).decodeAudioData(buf); } catch (e) { if (sr === 44100) throw e; return new C(2, 1, 44100).decodeAudioData(buf); } };
const lengthOf = (url, ms) => new Promise((f, no) => { const a = new Audio(); a.preload = 'metadata'; const t = setTimeout(() => { a.removeAttribute('src'); no(new Error('slow')); }, ms), ok = () => { if (a.duration === Infinity) { a.currentTime = 1e7; return; } clearTimeout(t); f(a.duration); a.removeAttribute('src'); }; a.onloadedmetadata = ok; a.ondurationchange = () => a.duration > 0 && a.duration !== Infinity && ok(); a.onerror = () => { clearTimeout(t); no(new Error('play')); }; a.src = url; });

/** The middle minute of a song says enough about how loud it is. */
const minute = (b) => { const n = Math.min(b.length, b.sampleRate * 60), o = (b.length - n) >> 1; return { sampleRate: b.sampleRate, length: n, numberOfChannels: b.numberOfChannels, getChannelData: (c) => b.getChannelData(c).subarray(o, o + n) }; };
/** The picture on a song, small enough to keep hundreds of them. */
async function small(art) { if (!art?.length) return ''; try { const b = await createImageBitmap(new Blob([art], { type: art[0] === 0x89 ? 'image/png' : 'image/jpeg' })), n = 192, k = n / Math.min(b.width, b.height), c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(b, (n - b.width * k) / 2, (n - b.height * k) / 2, b.width * k, b.height * k); b.close(); return c.toDataURL('image/jpeg', 0.82); } catch { return ''; } }
/** Everything the radio needs to know about a file. Throws a sentence for whoever picked it if it is no good.
    mine: a player's own song, read on a phone in the middle of the game. It may be bigger, its picture is kept, and less of it is measured. */
export async function look(file, mine) {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase(), MB = mine ? 300 : 50; if (!TYPES.includes(ext) && !(mine && /^audio\//.test(file.type))) throw new Error('Not a kind of sound file the radio knows. mp3 works best.'); if (file.size > MB * 1024 * 1024) throw new Error(`Bigger than ${MB} MB. Save it as an mp3 and try again.`); if (!file.size) throw new Error('This file is empty.');
  // some phones say nothing about a file before a tap plays it: then the length comes from the sound itself
  const url = URL.createObjectURL(file); let secs = 0; try { secs = await lengthOf(url, mine ? 6000 : 20000); } catch (e) { if (!mine || e.message !== 'slow') throw new Error('This browser can’t play that file.'); } finally { URL.revokeObjectURL(url); } const buf = await (file.size < 6e7 ? file : file.slice(0, 4e6)).arrayBuffer(), T = tags(new Uint8Array(buf)), N = fromName(file.name); let gain = 1;
  if (mine) {
    const long = secs || file.size / ({ flac: 9e4, wav: 1.7e5 }[ext] || 1.6e4), M = []; try { if (long < 720 && file.size < 6e7) { const b = await decode(buf); secs ||= b.duration; M.push(loudness(minute(b))); } else if (ext === 'mp3' || ext === 'aac') for (const k of [0.3, 0.6]) { const o = Math.floor(file.size * k); M.push(loudness(await decode(await file.slice(o, o + 1e6).arrayBuffer()))); } const L = Math.max(...M.map((m) => m[0])), pk = Math.max(...M.map((m) => m[1])); if (L > -60) gain = clamp(Math.min(10 ** ((LOUD - L) / 20), 1.5 / (pk || 1)), 0.1, 4); } catch { if (!secs) throw new Error('This browser can’t play that file.'); }
    return { title: (T.title || N.title || 'Untitled').slice(0, 80), by: (T.by || (T.title ? '' : N.by) || '').slice(0, 60), secs: Math.round(secs * 100) / 100, gain: Math.round(gain * 1000) / 1000, cover: await small(T.art) };
  }
  // whole songs are measured in full, very long ones from three samples if the format allows it
  try { let L = -70, pk = 0; if (secs < 900) { const b = await decode(buf); secs = b.duration || secs; [L, pk] = loudness(b); } else if (ext === 'mp3' || ext === 'aac') { const M = []; for (const k of [0.2, 0.5, 0.8]) { const o = Math.floor(file.size * k); M.push(loudness(await decode(await file.slice(o, o + 1e6).arrayBuffer()))); } L = Math.max(...M.map((m) => m[0])); pk = Math.max(...M.map((m) => m[1])); } if (L > -60) gain = clamp(Math.min(10 ** ((LOUD - L) / 20), 1.5 / (pk || 1)), 0.1, 4); } catch { /* as it is, then */ }
  if (!(secs >= 1)) throw new Error('Shorter than a second.'); return { title: (T.title || N.title || 'Untitled').slice(0, 80), by: (T.by || (T.title ? '' : N.by) || '').slice(0, 60), secs: Math.round(secs * 100) / 100, gain: Math.round(gain * 1000) / 1000 };
}
