// Time of day, weather and the lights that follow from them. Everything is a
// function of the shared clock, so all players see the same sky.
import * as THREE from 'three';
import { clamp, lerp, smooth, rand2 } from '../core/util.js';
import { G, buildSkyMaterial } from './materials.js';

export const DAY = 24 * 60;            // one island day in real seconds
const C = (h) => new THREE.Color(h);
// hour, zenith, horizon, sun colour, sun power, sky ambient, ground ambient, ambient power, night, fog
const K = [
  [0, '#070b1c', '#141c33', '#7d9be0', 0.42, '#3a4a78', '#1a1c28', 0.62, 1, '#121a2e'],
  [4.8, '#0b1230', '#2a2646', '#7d9be0', 0.36, '#3d4a78', '#1c1c28', 0.62, 1, '#1a1c36'],
  [5.9, '#33467f', '#e88a63', '#ff8f52', 0.9, '#8f8fbe', '#5a4a44', 1.1, 0.62, '#a8707c'],
  [7.1, '#3b78bf', '#f7cb9b', '#ffc48a', 2.7, '#a7bfe0', '#6b5a48', 1.0, 0.08, '#e3c3a6'],
  [9.5, '#2468bd', '#b4d8ec', '#fff0d8', 3.7, '#b7d2f0', '#7d705a', 1.1, 0, '#b7d3e2'],
  [14, '#1f62b8', '#b2d6ea', '#fff4e2', 3.9, '#b7d2f0', '#80735c', 1.12, 0, '#b5d2e2'],
  [17.4, '#2f6db4', '#f2d3a0', '#ffd79a', 3.3, '#b4c6e2', '#7f6b52', 1.05, 0, '#dfc7a4'],
  [19.1, '#45508f', '#ff9450', '#ff8640', 2.4, '#bba6c6', '#7d6050', 1.42, 0.22, '#dd8d68'],
  [20.1, '#2a285f', '#d9577c', '#ff5f6a', 0.8, '#8676b0', '#4a3b50', 1.22, 0.72, '#8d4a70'],
  [21.2, '#0f1436', '#38305c', '#7d9be0', 0.38, '#4a5288', '#24222f', 0.78, 0.98, '#262546'],
  [24, '#070b1c', '#141c33', '#7d9be0', 0.42, '#3a4a78', '#1a1c28', 0.62, 1, '#121a2e'],
].map((k) => ({ h: k[0], z: C(k[1]), o: C(k[2]), s: C(k[3]), p: k[4], a: C(k[5]), g: C(k[6]), i: k[7], n: k[8], f: C(k[9]) }));

/** 0 clear .. 1 storm for an 8 minute weather slot. */
function slot(n) { const r = rand2(n, 17, 4077); return r < 0.5 ? 0.12 + r * 0.3 : r < 0.74 ? 0.5 : r < 0.86 ? 0.78 : r < 0.95 ? 1 : 0.35; }
export function weatherAt(clock) { const t = clock / 480, n = Math.floor(t), f = smooth(0.82, 1, t - n); const cloud = lerp(slot(n), slot(n + 1), f); return { cloud, rain: smooth(0.86, 0.98, cloud) }; }
export const WEATHER = (w) => (w.rain > 0.3 ? 'Rain' : w.cloud > 0.68 ? 'Overcast' : w.cloud > 0.4 ? 'Cloudy' : 'Clear');

export class Sky {
  constructor(scene, renderer, q) {
    this.scene = scene; this.r = renderer; this.hour = 12; this.night = 0; this.rain = 0; this.wet = 0; this.cloud = 0.2; this.override = null; this.weather = null; this.flash = 0; this.nextBolt = 20; this.onThunder = null;
    this.fog = new THREE.FogExp2(0xffffff, 0.0002); scene.fog = this.fog; this.col = { z: C('#fff'), o: C('#fff'), s: C('#fff'), a: C('#fff'), g: C('#fff'), f: C('#fff') };
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), buildSkyMaterial()); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.dome.matrixAutoUpdate = false; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.hemi = new THREE.HemisphereLight(0xffffff, 0x806040, 1); scene.add(this.sun, this.sun.target, this.hemi); this.setShadows(q);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(new THREE.IcosahedronGeometry(50, 4), buildSkyMaterial(true))); this.pm = new THREE.PMREMGenerator(renderer); this.envAt = -99; this.envRT = null;
  }
  setShadows(q) { const s = this.sun.shadow; this.sun.castShadow = q > 0; this.R = q > 2 ? 95 : q > 1 ? 80 : 60; const n = q > 2 ? 4096 : 2048; if (s.map && s.mapSize.x !== n) { s.map.dispose(); s.map = null; } s.mapSize.set(n, n); const c = s.camera; c.left = c.bottom = -this.R; c.right = c.top = this.R; c.near = 1; c.far = 700; c.updateProjectionMatrix(); s.bias = -0.0004; s.normalBias = 0.045; s.radius = 2.2; }
  update(clock, dt, focus, camPos, alt = 0) {
    const h = this.override ?? ((clock / DAY * 24) % 24 + 24) % 24; this.hour = h; let i = 0; while (i < K.length - 2 && h > K[i + 1].h) i++; const a = K[i], b = K[i + 1], t = smooth(0, 1, (h - a.h) / (b.h - a.h)), c = this.col;
    c.z.lerpColors(a.z, b.z, t); c.o.lerpColors(a.o, b.o, t); c.s.lerpColors(a.s, b.s, t); c.a.lerpColors(a.a, b.a, t); c.g.lerpColors(a.g, b.g, t); c.f.lerpColors(a.f, b.f, t); let pw = lerp(a.p, b.p, t), am = lerp(a.i, b.i, t); this.night = lerp(a.n, b.n, t);
    const w = this.weather || weatherAt(clock); this.cloud = w.cloud; this.rain = w.rain; this.wet = this.rain > 0.2 ? Math.min(1, this.wet + dt * 0.05) : Math.max(0, this.wet - dt * 0.012);
    // storms pull everything towards grey
    const gr = smooth(0.55, 1, w.cloud), lum = (x) => x.r * 0.3 + x.g * 0.59 + x.b * 0.11; for (const k of ['z', 'o', 'f']) { const L = lum(c[k]) * (k === 'z' ? 1.15 : 0.72); c[k].lerp(TMP.setRGB(L * 0.94, L, L * 1.07), gr * 0.86); } pw *= 1 - gr * 0.78; am *= 1 - gr * 0.12;
    // sun by day, moon by night
    const day = h > 5.55 && h < 20.45, e = day ? (h - 5.55) / 14.9 : ((h - 20.45 + 24) % 24) / 9.1, az = lerp(-1.25, 1.95, e), el = Math.sin(e * Math.PI) * (day ? 1.02 : 0.82), d = TV.set(Math.cos(el) * -Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    if (day) { G.uSunDir.value.copy(d); G.uMoonDir.value.set(-d.x, -d.y, -d.z); } else { G.uMoonDir.value.copy(d); G.uSunDir.value.set(-d.x, Math.min(-0.05, -d.y), -d.z); } const edge = smooth(0, 0.07, d.y); pw *= day ? edge : edge * 1.0;
    this.sun.color.copy(c.s); this.sun.intensity = pw; this.hemi.color.copy(c.a); this.hemi.groundColor.copy(c.g); this.hemi.intensity = am * 1.38;
    // lightning
    if (this.rain > 0.6) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.flash = 1; this.nextBolt = 9 + Math.random() * 26; this.onThunder?.(0.5 + Math.random() * 2.5); } } this.flash = Math.max(0, this.flash - dt * 3.2); const fl = this.flash * (0.6 + 0.4 * Math.sin(this.flash * 40)); this.hemi.intensity += fl * 2.2; G.uFlash.value = fl * 0.7;
    G.uNight.value = Math.max(this.night, gr * 0.25); G.uWet.value = this.wet; G.uCloud.value = w.cloud; G.uZenith.value.copy(c.z); G.uHorizon.value.copy(c.o); G.uSunCol.value.copy(c.s).multiplyScalar(day ? clamp(pw / 3, 0, 1.2) : 0.12);
    this.fog.color.copy(c.f).lerp(c.o, 0.35); this.fog.density = lerp(0.000155, 0.00042, smooth(0.6, 1, w.cloud)) * lerp(1, 1.25, this.night) * lerp(1, 0.75, smooth(100, 700, alt)); this.dome.position.copy(camPos); this.dome.updateMatrix(); this.dome.matrixWorld.copy(this.dome.matrix);
    const sea = this.sea; this.dome.visible = !sea; if (sea) { const l = clamp(c.z.r * 0.4 + c.z.g + c.z.b * 0.5, 0.06, 1); this.fog.color.setRGB(0.012 * l, 0.2 * l, 0.25 * l).multiplyScalar(lerp(1.25, 0.45, smooth(1, 12, sea))); this.fog.density = 0.05; } this.r.setClearColor(this.fog.color, 1);
    // shadow box follows the player in whole texels to stop shimmering
    const L = this.sun, R = this.R, px = (2 * R) / L.shadow.mapSize.x; L.target.position.set(0, 0, 0); L.position.copy(d).multiplyScalar(300); L.updateMatrixWorld(); L.target.updateMatrixWorld(); VM.lookAt(L.position, L.target.position, UP); IV.copy(VM).invert(); const f = TV2.copy(focus).applyMatrix4(IV); f.x = Math.round(f.x / px) * px; f.y = Math.round(f.y / px) * px; f.applyMatrix4(VM); L.target.position.copy(f); L.position.copy(f).addScaledVector(d, 300); L.updateMatrixWorld(); L.target.updateMatrixWorld();
    G.uFocus.value.copy(focus);
    if (Math.abs(h - this.envAt) > 0.3 || Math.abs(this.envCloud - w.cloud) > 0.12) { this.envAt = h; this.envCloud = w.cloud; const rt = this.pm.fromScene(this.envScene, 0.02, 0.1, 100); this.scene.environment = rt.texture; this.envRT?.dispose(); this.envRT = rt; }
    this.scene.environmentIntensity = lerp(0.62, 0.95, this.night);
  }
}
const TMP = new THREE.Color(), TV = new THREE.Vector3(), TV2 = new THREE.Vector3(), VM = new THREE.Matrix4(), IV = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
