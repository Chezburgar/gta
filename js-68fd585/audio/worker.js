// Renders sounds away from the picture, so nothing stutters.
import { make } from './synth.js';
onmessage = (e) => { const n = e.data; try { const r = make(n); postMessage({ n, r }, r.d.map((c) => c.buffer)); } catch (x) { postMessage({ n, err: String(x?.message || x) }); } };
