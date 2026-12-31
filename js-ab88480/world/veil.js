// How the castle in the clouds comes and goes. Every speck of it has a moment of its own: first the lift,
// from the ground up, then the castle, from its middle outwards. Before that moment the speck isn't drawn,
// just after it the speck glows. Who gets to see it, and when, is decided in game/veil.js.
import * as THREE from 'three';

/** Seconds since it began, and where: the shaft (x, z), the ground there, how high the castle hangs. */
export const VEIL = { uVt: { value: 0 }, uVp: { value: new THREE.Vector4() } };
/** First light at the shaft, the lift has reached the clouds, and everything is there. Seconds. */
export const START = 0.9, TOP = 3, WHOLE = 7.4;

const AGE = /* glsl */`
uniform float uVt; uniform vec4 uVp; varying vec3 vVw;
float veilAge() {
  vec3 p = vVw; float h = p.y - uVp.z, d = length( p.xz - uVp.xy ), n = 0.5 + ( sin( p.x * 1.7 + sin( p.z * 1.3 ) * 1.9 ) + sin( p.y * 2.3 + p.x * 0.7 ) + sin( p.z * 2.1 - p.y * 0.9 ) ) / 6.0;
  n = n * 0.8 + 0.2 * fract( sin( dot( floor( p * 7.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 4375.8545 );
  return uVt - ( h > uVp.w - 60.0 ? ${TOP.toFixed(1)} + d * 0.021 + n * 1.2 : ${START.toFixed(1)} + d * 0.024 + n * 0.6 + ${(TOP - START - 0.1).toFixed(1)} * clamp( h / uVp.w, 0.0, 1.0 ) );
}`;
const twins = new Map();
/** The same material, for something that is only just coming, or going. */
export function twin(mat) {
  let m = twins.get(mat); if (m) return m; const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(); m = mat.clone(); if (mat.defines) m.defines = { ...mat.defines };
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r); Object.assign(s.uniforms, VEIL);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vVw;').replace('#include <project_vertex>', '#include <project_vertex>\nvVw = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + AGE).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat vAge = veilAge(); if ( vAge < 0.0 ) discard;').replace('#include <opaque_fragment>', 'outgoingLight += vec3( 1.0, 0.66, 0.24 ) * ( 2.8 * exp( - vAge * 3.4 ) );\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => key + ':veil'; twins.set(mat, m); return m;
}
/** Day and night go on while it happens. */
export function sync() { for (const [a, b] of twins) if (a.emissive) { b.emissive.copy(a.emissive); b.emissiveIntensity = a.emissiveIntensity; } }
/** Everything in the list is drawn the magic way, or the ordinary way again. */
export function dress(list, on) {
  for (const o of list) o.traverse((m) => {
    if (!m.isMesh || m.material.isShaderMaterial) return; const u = m.userData; if (on && !u.plain) { u.plain = m.material; u.cast = m.castShadow; m.material = twin(m.material); m.castShadow = false; } else if (!on && u.plain) { m.material = u.plain; m.castShadow = u.cast; u.plain = null; }
  });
}
/** Has the graphics card prepare all of that before it is needed, so the picture doesn't stop when it begins: a list of small jobs, one for every way of drawing something. */
export function chores(r, target, scene, cam, list) {
  const S = new Set(), L = []; for (const o of list) o.traverse((m) => { if (!m.isMesh || S.has(m.material)) return; S.add(m.material); for (const mat of m.material.isShaderMaterial ? [m.material] : [m.material, twin(m.material)]) L.push(() => { const q = new THREE.Mesh(m.geometry, mat), was = r.getRenderTarget(); q.receiveShadow = m.receiveShadow; r.setRenderTarget(target); r.compile(q, cam, scene); r.setRenderTarget(was); }); }); return L;
}
/** The sign on the square: rings, ticks and a star with seven points, drawn in light. */
export function sigil(x, y, z, r) {
  const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 }, grow: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: /* glsl */`
      uniform float k; uniform float t; uniform float grow; varying vec2 q;
      float ln( float d, float w ) { d = abs( d ); return smoothstep( w, w * 0.3, d ) + 0.3 * exp( - d * 30.0 ); }
      void main() {
        float r = length( q ), a = atan( q.y, q.x ), s = ln( r - 0.95, 0.011 ) + ln( r - 0.81, 0.008 ) + ln( r - 0.43, 0.007 ); if ( r > 1.0 ) discard;
        if ( r < 0.82 ) for ( int i = 0; i < 7; i ++ ) s += ln( r * cos( a + t * 0.09 + float( i ) * 0.8975979 ) - 0.1802, 0.007 );
        float u = abs( fract( ( a - t * 0.05 ) * 8.9126768 ) - 0.5 ), v = abs( fract( ( a - t * 0.05 ) * 1.1140846 ) - 0.5 );
        if ( r > 0.835 && r < 0.925 ) s += smoothstep( 0.1, 0.06, u ) * 0.7 * step( 0.87, r ) + smoothstep( 0.05, 0.03, abs( v - 0.25 ) ) * 0.9;
        s *= smoothstep( 0.0, 0.08, grow - fract( a / 6.2831853 + 0.5 ) * 0.75 - ( 1.0 - r ) * 0.2 );
        gl_FragColor = vec4( vec3( 1.0, 0.7, 0.28 ) * ( s * k ), 1.0 );
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.setScalar(r); o.renderOrder = 6; o.visible = false; return o;
}
