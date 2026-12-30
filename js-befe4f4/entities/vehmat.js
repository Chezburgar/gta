// One physically based material for every machine, plus the livery atlas.
import * as THREE from 'three';
import { G, INDOOR, patch } from '../render/materials.js';
import { RNG } from '../core/util.js';

export const LIV = {}; // name -> [u0, v0, u1, v1]
let atlas = null;
function buildAtlas() {
  const W = 2048, H = 1152, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), rng = new RNG(77);
  const cell = (name, i, j, w, h, draw) => { LIV[name] = [(i + 2) / W, 1 - (j + h - 2) / H, (i + w - 2) / W, 1 - (j + 2) / H]; x.save(); x.beginPath(); x.rect(i, j, w, h); x.clip(); x.translate(i, j); draw(w, h); x.restore(); };
  const txt = (s, px, py, size, col, font = '800 {}px "Barlow Condensed"', max) => { x.font = font.replace('{}', size); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, px, py, max); };
  const shrik = '{}px Shrikhand';
  const sign = (name, i, j, bg, a, b, ca, cb, deco) => cell(name, i, j, 512, 256, (w, h) => { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } deco?.(w, h); txt(a, w / 2, h * 0.42, 92, ca, shrik, w - 40); txt(b, w / 2, h * 0.75, 48, cb, undefined, w - 60); });
  cell('police', 0, 0, 512, 256, (w, h) => { x.fillStyle = '#f4f4ef'; x.fillRect(0, 0, w, h); x.fillStyle = '#12233f'; x.fillRect(0, h - 44, w, 14); x.fillStyle = '#e2a52a'; x.fillRect(0, h - 26, w, 6); txt('POLICE', w / 2, h * 0.42, 176, '#12233f', undefined, w - 40); });
  cell('sheriff', 512, 0, 512, 256, (w, h) => { txt('RANGER', w / 2, h * 0.4, 150, '#f1d27a', undefined, w - 60); txt('CINDER COUNTY', w / 2, h * 0.76, 56, '#f1d27a'); });
  cell('ambulance', 1024, 0, 512, 256, (w, h) => { x.fillStyle = '#e8532b'; x.fillRect(0, h * 0.62, w, 34); x.fillStyle = '#1f6fb5'; x.fillRect(0, h * 0.8, w, 14); txt('AMBULANCE', w / 2, h * 0.33, 112, '#d43a22', undefined, w - 40); });
  cell('fire', 1536, 0, 512, 256, (w, h) => { x.fillStyle = '#f3d23c'; x.fillRect(0, h * 0.7, w, 26); txt('FIRE', w / 2, h * 0.38, 170, '#f6e7b0', shrik); });
  cell('taxi', 0, 256, 512, 128, (w, h) => { const q = h / 4; for (let i = 0; i < w / q; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#141414' : '#f3f0e6'; x.fillRect(i * q, j * q, q, q); } });
  cell('taxisign', 0, 384, 256, 128, (w, h) => { x.fillStyle = '#ffd23a'; x.fillRect(0, 0, w, h); txt('TAXI', w / 2, h * 0.54, 112, '#15130c'); });
  cell('checker', 256, 384, 256, 128, (w, h) => { const q = h / 6; for (let i = 0; i < w / q; i++) for (let j = 0; j < 6; j++) { x.fillStyle = (i + j) % 2 ? '#101010' : '#f6f6f0'; x.fillRect(i * q, j * q, q, q); } });
  sign('parcel', 512, 256, null, 'Pelican Parcel', 'LATE BUT GRACEFUL', '#0f5d5a', '#ef6a35'); sign('slice', 1024, 256, null, 'Big Slice', 'PIZZA AT UNSAFE SPEED', '#d92f2a', '#1b6b45'); sign('java', 1536, 256, null, 'Lava Java', 'DANGEROUSLY HOT COFFEE', '#7a2f16', '#e0762f');
  sign('buoy', 0, 512, null, 'Buoy Bros', 'WE MOVE IT, MOSTLY', '#12507b', '#e8a22c'); sign('taco', 512, 512, null, 'Taco Cinder', 'NOW WITH LESS ASH', '#c23a1e', '#2f7d3f'); sign('icecream', 1024, 512, null, 'Sunny Dip', 'SOFT SERVE  HARD SELL', '#e5447c', '#2aa7b4'); sign('mako', 1536, 512, null, 'Mako Plumbing', 'WE BITE PIPES', '#1b4c86', '#d9472b');
  cell('flames', 0, 768, 512, 128, (w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#ffe14a'); g.addColorStop(0.35, '#ff9a1f'); g.addColorStop(0.8, '#e23214'); g.addColorStop(1, '#a81408'); x.fillStyle = g; x.beginPath(); x.moveTo(0, h); for (let i = 0; i < 6; i++) { const y0 = h - i * h / 6, y1 = h - (i + 1) * h / 6, L = w * (0.55 + 0.42 * Math.abs(Math.sin(i * 2.1 + 1))); x.quadraticCurveTo(L * 0.5, y0 - 8, L, y0 - h / 9 + Math.sin(i) * 9); x.quadraticCurveTo(L * 0.42, y1 + 16, w * 0.12, y1 + 3); } x.lineTo(0, 0); x.fill(); });
  cell('stripes', 0, 896, 256, 128, (w, h) => { x.fillStyle = '#f4f1e8'; x.fillRect(0, h * 0.16, w, h * 0.26); x.fillRect(0, h * 0.58, w, h * 0.26); });
  cell('camo', 256, 896, 256, 128, (w, h) => { x.fillStyle = '#5a6040'; x.fillRect(0, 0, w, h); for (let k = 0; k < 60; k++) { x.fillStyle = rng.pick(['#3b4028', '#7a7753', '#2a2c20', '#4c5236']); x.beginPath(); x.ellipse(rng.range(0, w), rng.range(0, h), rng.range(10, 34), rng.range(6, 18), rng.range(0, 3), 0, 7); x.fill(); } });
  cell('shark', 512, 768, 256, 128, (w, h) => { x.fillStyle = '#7d1013'; x.beginPath(); x.moveTo(0, h * 0.35); x.quadraticCurveTo(w * 0.6, h * 0.2, w, h * 0.42); x.quadraticCurveTo(w * 0.6, h * 0.95, 0, h * 0.75); x.fill(); x.fillStyle = '#f7f5ee'; for (let i = 0; i < 9; i++) { const q = i * w / 9.5; x.beginPath(); x.moveTo(q, h * (0.33 - 0.04 * Math.sin(i))); x.lineTo(q + w / 10, h * 0.31); x.lineTo(q + w / 20, h * 0.52); x.fill(); x.beginPath(); x.moveTo(q, h * 0.8); x.lineTo(q + w / 10, h * 0.76); x.lineTo(q + w / 20, h * 0.6); x.fill(); } });
  const line = (name, i, a, col, font) => cell(name, i * 512, 1024, 512, 128, (w, h) => txt(a, w / 2, h * 0.54, 104, col, font, w - 16)); line('halcyon', 0, 'HALCYON', '#0f7f86'); line('gannet', 1, 'Gannet Air', '#0d2a45', shrik); line('cinder', 2, 'CINDER', '#ff8a2a'); line('mirage', 3, 'Mirage Jet', '#c01c5c', shrik); // airlines
  const nums = ['07', '13', '21', '42', '66', '77', '88', '5']; nums.forEach((n, i) => cell('num' + i, 768 + (i % 4) * 128, 768 + (i >> 2) * 128, 128, 128, (w, h) => { x.fillStyle = '#f6f4ec'; x.beginPath(); x.arc(w / 2, h / 2, 58, 0, 7); x.fill(); x.lineWidth = 5; x.strokeStyle = '#141414'; x.stroke(); txt(n, w / 2, h * 0.54, 88, '#141414'); }));
  const plates = ['HOT 808', 'LAVA 1', 'PLM 442', 'CNDR 9', '4 SALE', 'B4 NOON', 'SPF 50', 'OH NO', 'UMBR3LA', '2 WARM', 'ISL 071', 'MANGO', 'NO TOW', 'XPIRED', 'KRB 666', 'GULL 5'];
  plates.forEach((n, i) => cell('plate' + i, 1280 + (i % 4) * 192, 768 + (i >> 2) * 64, 128, 64, (w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f8c98a'); g.addColorStop(0.5, '#f7efdc'); g.addColorStop(1, '#8fd0c8'); x.fillStyle = g; x.fillRect(0, 0, w, h); txt('HEAT ISLAND', w / 2, 9, 13, '#c2432a'); txt(n, w / 2, h * 0.58, 42, '#123c3b', undefined, w - 8); }));
  cell('army', 512, 896, 128, 128, (w, h) => { x.fillStyle = '#f2efe4'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 24 : 58; x.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } x.fill(); });
  cell('cross', 640, 896, 128, 128, (w, h) => { x.fillStyle = '#f7f7f2'; x.beginPath(); x.arc(w / 2, h / 2, 60, 0, 7); x.fill(); x.fillStyle = '#d23626'; x.fillRect(w * 0.4, h * 0.18, w * 0.2, h * 0.64); x.fillRect(w * 0.18, h * 0.4, w * 0.64, h * 0.2); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export function buildLiveries() { if (!atlas) atlas = buildAtlas(); return atlas; }

const COMMON_FP = /* glsl */`
  varying vec4 vCc; varying vec4 vCm; varying vec2 vLuv; varying vec3 vOp;
  uniform sampler2D uLiv; uniform vec3 uP2; uniform vec4 uFin; uniform vec4 uPearl; uniform float uLt[ 16 ]; uniform float uBurn; uniform float uDirt; uniform float uWetV; uniform float uPlain; uniform sampler2D uNoiseV;
  float vPaint; float vRgh; float vMtl;`;
/** Material with its own paint, lamps and damage. inst: per-instance paint for wheels and other pooled parts. */
export function machineMaterial(inst = false) {
  const u = {
    uP1: { value: new THREE.Color(0.6, 0.02, 0.02) }, uP2: { value: new THREE.Color(0.02, 0.02, 0.025) }, uFin: { value: new THREE.Vector4(0.34, 0.45, 0.34, 0.45) }, uPearl: { value: new THREE.Vector4(1, 1, 1, 0) },
    uLt: { value: new Float32Array(16) }, uDent: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uBurn: { value: 0 }, uDirt: { value: 0 }, uLiv: { value: atlas }, uPlain: { value: 0 }, uWetV: G.uWet, uNoiseV: G.uNoise, uNightV: G.uNight,
  };
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 1.1 });
  patch(m, {
    key: inst ? 'machineI' : 'machine', uniforms: { ...u, ...INDOOR.uniforms }, vm: INDOOR.vm,
    vp: `attribute vec4 aC; attribute vec4 aM; ${inst ? 'attribute vec3 iCol;' : ''} varying vec4 vCc; varying vec4 vCm; varying vec2 vLuv; varying vec3 vOp; varying vec3 vP1; uniform vec3 uP1; uniform vec4 uDent[ 6 ];` + INDOOR.vp,
    vert: [['#include <begin_vertex>', /* glsl */`
      vec3 transformed = position; vCc = aC; vCm = aM; vLuv = uv; vOp = position; vP1 = ${inst ? 'iCol' : 'uP1'};
      ${inst ? '' : `for ( int i = 0; i < 6; i ++ ) { if ( uDent[ i ].w > 0.0 ) { vec3 dd = position - uDent[ i ].xyz; float w = exp( - dot( dd, dd ) * 2.6 ) * uDent[ i ].w;
        float cr = 0.55 + 0.45 * sin( position.x * 11.0 + position.z * 9.0 + float( i ) ) * sin( position.y * 13.0 - position.z * 7.0 );
        transformed -= normalize( vec3( uDent[ i ].x, ( uDent[ i ].y - 0.6 ) * 0.5 + 0.001, uDent[ i ].z ) ) * w * cr; } }`}`]],
    fp: COMMON_FP + ' varying vec3 vP1; uniform float uNightV;' + INDOOR.fp,
    frag: [
      ['#include <color_fragment>', /* glsl */`
        vec3 mb = vCc.rgb * vCc.rgb; vRgh = vCm.x; vMtl = vCm.y; vPaint = 0.0;
        if ( vCc.a > 0.2 && vCc.a < 0.5 ) { mb *= vP1; vRgh = uFin.x; vMtl = uFin.y; vPaint = 1.0; } else if ( vCc.a >= 0.5 && vCc.a < 0.85 ) { mb *= uP2; vRgh = uFin.z; vMtl = uFin.w; vPaint = 1.0; }
        if ( vPaint > 0.5 && uPearl.w > 0.0 ) { float f = pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 1.6 ); mb = mix( mb, uPearl.rgb, clamp( f * uPearl.w * 1.3, 0.0, 1.0 ) ); }
        if ( vCm.w > 0.5 && ( uPlain < 0.5 || ( vLuv.x > 0.624 && vLuv.y > 0.111 && vLuv.y < 0.334 ) ) ) { /* painted over, all but the number plates */ vec4 lv = texture2D( uLiv, vLuv ); mb = mix( mb, lv.rgb, lv.a ); vPaint *= 1.0 - lv.a * 0.6; vMtl *= 1.0 - lv.a; }
        ${inst ? '' : `{ float nz = texture2D( uNoiseV, vOp.xz * 0.22 + vOp.y * 0.31 ).r; float d = uDirt * smoothstep( 1.15, 0.15, vOp.y + ( nz - 0.5 ) * 0.9 ) * 0.85; mb = mix( mb, vec3( 0.16, 0.105, 0.06 ), d ); vRgh = mix( vRgh, 0.95, d ); vMtl *= 1.0 - d; vPaint *= 1.0 - d;
          float bn = uBurn * ( 0.75 + 0.35 * nz ); mb = mix( mb, vec3( 0.012, 0.011, 0.01 ) + nz * vec3( 0.05, 0.03, 0.02 ), clamp( bn, 0.0, 1.0 ) ); vRgh = mix( vRgh, 1.0, uBurn ); vMtl *= 1.0 - uBurn; vPaint *= 1.0 - uBurn; }`}
        diffuseColor.rgb = mb;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = vRgh * ( 1.0 - uWetV * 0.3 );'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = vMtl;'],
      ['#include <emissivemap_fragment>', /* glsl */`{ int id = int( vCm.z * 16.0 + 0.5 ); if ( id > 0 ) totalEmissiveRadiance += mb * uLt[ id ]${inst ? '' : ' * ( 1.0 - uBurn )'}; }` + INDOOR.glow],
      ['#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + INDOOR.dim + /* glsl */`
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          if ( vPaint > 0.01 ) { vec3 vd = normalize( vViewPosition ); float fr = pow( 1.0 - saturate( dot( normal, vd ) ), 5.0 ); reflectedLight.indirectSpecular += getIBLRadiance( vd, normal, 0.04 ) * ( 0.05 + 0.95 * fr ) * vPaint * ( 1.0 - smoothstep( 0.45, 0.8, vRgh ) );
            #if NUM_DIR_LIGHTS > 0
              vec3 hv = normalize( vd + directionalLights[ 0 ].direction ); reflectedLight.directSpecular += directionalLights[ 0 ].color * pow( saturate( dot( normal, hv ) ), 900.0 ) * step( 0.0, dot( normal, directionalLights[ 0 ].direction ) ) * vPaint * 3.0 * ( 1.0 - smoothstep( 0.45, 0.8, vRgh ) );
            #endif
          }
        #endif
          reflectedLight.directSpecular /= 1.0 + reflectedLight.directSpecular / 1.3; // a flat panel in the sun glints, it does not glow
        `],
    ],
  });
  m.userData.u = u; return m;
}
