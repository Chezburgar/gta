// Shared materials. All of them read the same uniform objects in G, so the
// day/night cycle and weather are changed in exactly one place.
import * as THREE from 'three';
import { TEX, FACADES } from './textures.js';
import { WAKE, WAKE_C, WAKE_SIZE } from './wake.js';

export const G = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uClock: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
  uZenith: { value: new THREE.Color(0.2, 0.45, 0.85) }, uHorizon: { value: new THREE.Color(0.7, 0.82, 0.92) },
  uMoonDir: { value: new THREE.Vector3(-0.4, 0.6, -0.3) }, uCloud: { value: 0.4 }, uGlowCol: { value: new THREE.Color(1.0, 0.72, 0.42) },
  uFocus: { value: new THREE.Vector3() }, uMask: { value: null }, uNoise: { value: null }, uFlash: { value: 0 },
  uRa: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uRb: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uRc: { value: [0, 1, 2].map(() => new THREE.Vector3()) },
  uPitC: { value: new THREE.Color(0.6, 0.5, 0.38) }, uLava: { value: 666 }, uAlarm: { value: 0 },
};

// ---------------------------------------------------------------- fog with height falloff and sun scatter
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  {
    vec3 fogC = fogColor;
    #if defined( LAMBERT ) || defined( STANDARD ) || defined( PHONG )
      vec3 fogRay = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
      float fogLen = length( fogRay );
      float fb = 0.0042;
      float fdy = fogRay.y;
      float fh = exp( - max( cameraPosition.y, 0.0 ) * fb );
      float fi = abs( fdy ) > 0.5 ? ( 1.0 - exp( - clamp( fdy * fb, -8.0, 8.0 ) ) ) / ( fdy * fb ) : 1.0;
      float fogFactor = 1.0 - exp( - pow( fogLen * fogDensity * ( 0.28 + 0.72 * fh * fi ), 1.45 ) );
      #if NUM_DIR_LIGHTS > 0
        float sunAmt = max( dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ), 0.0 );
        fogC += directionalLights[ 0 ].color * ( pow( sunAmt, 7.0 ) * 0.075 );
      #endif
    #else
      float fogFactor = 1.0 - exp( - pow( vFogDepth * fogDensity, 1.45 ) );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, clamp( fogFactor, 0.0, 1.0 ) );
  }
#endif`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  uniform float fogDensity;
#endif`;

// inside the volcano there is no sun, only what is lit in there: vPit is 1 in the rooms of world/caldera.js and fades towards their doors
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
    #ifdef PIT
      directLight.color *= 1.0 - vPit;
    #endif`);
const PIT = /* glsl */` uniform vec3 uPitC; uniform float uLava; varying float vPit;
  float pitAt( vec3 p ) { return step( -1840.0, p.z ) * step( p.z, -1703.0 ) * step( 640.0, p.y ) * step( p.y, 712.7 - max( p.x - 1512.0, 0.0 ) * 1.5 ) * smoothstep( 1357.0, 1370.0, p.x ) * smoothstep( 1541.0, 1523.0, p.x ); }
  vec3 pitGlow( vec3 p ) { float hall = step( -1789.0, p.z ) * step( p.z, -1713.0 ) * step( 1456.0, p.x ) * step( p.y, 692.0 ), up = max( p.y - uLava, 0.0 ); return vec3( 1.0, 0.3, 0.05 ) * ( hall * 0.8 * exp( -max( abs( p.x - 1490.0 ) - 5.0, 0.0 ) * 0.13 - up * 0.075 ) + smoothstep( 667.2, 668.8, uLava ) * 1.3 * exp( -up * 0.28 ) ); }`;

/** onBeforeCompile helper: share uniforms and patch shader chunks. */
export function patch(mat, { uniforms = {}, vp = '', vm = '', fp = '', frag = [], vert = [], key }) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vp).replace('#include <project_vertex>', '#include <project_vertex>\n' + vm);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + fp);
    for (const [a, b] of vert) s.vertexShader = s.vertexShader.replace(a, b);
    for (const [a, b] of frag) s.fragmentShader = s.fragmentShader.replace(a, b);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
/** Lamp light for whatever stands in one of the three closest rooms: centre and direction, size, colour. */
export const INDOOR = {
  uniforms: { uRa: G.uRa, uRb: G.uRb, uRc: G.uRc, uPitC: G.uPitC, uLava: G.uLava }, vp: ' uniform vec4 uRa[ 3 ]; uniform vec4 uRb[ 3 ]; uniform vec3 uRc[ 3 ]; varying vec3 vIn;' + PIT, fp: '\n#define PIT\n varying vec3 vIn; varying float vPit;',
  vm: /* glsl */`{ vec4 rw = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      rw = instanceMatrix * rw;
    #endif
    rw = modelMatrix * rw; vIn = vec3( 0.0 );
    for ( int i = 0; i < 3; i ++ ) { vec2 d = rw.xz - uRa[ i ].xy; if ( abs( d.x * uRa[ i ].z + d.y * uRa[ i ].w ) < uRb[ i ].x && abs( d.y * uRa[ i ].z - d.x * uRa[ i ].w ) < uRb[ i ].y && rw.y > uRb[ i ].z && rw.y < uRb[ i ].w ) vIn = uRc[ i ]; } vPit = pitAt( rw.xyz ); if ( vPit > 0.0 ) vIn = mix( vIn, uPitC + pitGlow( rw.xyz ), vPit ); }`,
  glow: ' totalEmissiveRadiance += diffuseColor.rgb * vIn * ( 0.76 + 0.24 * dot( normal, viewMatrix[ 1 ].xyz ) );', dim: ' { float rin = smoothstep( 0.0, 0.1, vIn.r ); reflectedLight.indirectDiffuse *= ( 1.0 - 0.45 * rin ) * ( 1.0 - 0.9 * vPit ); reflectedLight.indirectSpecular *= ( 1.0 - 0.4 * rin ) * ( 1.0 - 0.75 * vPit ); }',
};
/** Adds that light to an ordinary material. */
export const indoors = (m) => patch(m, { key: 'indoors', uniforms: INDOOR.uniforms, vp: INDOOR.vp, vm: INDOOR.vm, fp: INDOOR.fp, frag: [['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + INDOOR.glow], ['#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + INDOOR.dim]] });
const HASH = /* glsl */`
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
`;

export const M = {};

export function buildMaterials() {
  G.uNoise.value = TEX.noise;
  const cells = Object.values(FACADES).map((f) => new THREE.Vector2(f[0], f[1]));
  while (cells.length < 32) cells.push(new THREE.Vector2());

  // -------------------------------------------------------------- buildings
  const facadeOpts = (far) => ({
    uniforms: { uFacade: { value: TEX.facade }, uFacadeMask: { value: TEX.facadeMask }, uCells: { value: cells }, uNight: G.uNight, uGlowCol: G.uGlowCol, uMask: G.uMask, uWet: G.uWet },
    vp: /* glsl */`
      ${far ? 'attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; uniform sampler2D uMask;' : 'attribute vec3 aTint; attribute vec4 aF;'}
      uniform vec2 uCells[32];
      varying vec2 vFuv; varying float vHb; varying vec3 vTintC; flat varying vec4 vF;`,
    fp: /* glsl */`
      uniform mediump sampler2DArray uFacade; uniform mediump sampler2DArray uFacadeMask; uniform float uNight; uniform vec3 uGlowCol; uniform float uWet;
      varying vec2 vFuv; varying float vHb; varying vec3 vTintC; flat varying vec4 vF; ${HASH}
      vec4 fMask; vec4 fTex;`,
    frag: [
      ['#include <map_fragment>', /* glsl */`
        fTex = texture( uFacade, vec3( vFuv, vF.x ) ); fMask = texture( uFacadeMask, vec3( vFuv, vF.x ) );
        diffuseColor.rgb = fTex.rgb * mix( vTintC, vec3( 0.6 ) + vTintC * 0.75, fMask.r );`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.94, 0.1, fMask.g ) * ( 1.0 - uWet * 0.25 );'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = fMask.r * 0.55;'],
      ['#include <emissivemap_fragment>', /* glsl */`
        {
          vec2 fc = vFuv * vF.yz; vec2 cid = floor( fc );
          float px = max( fwidth( fc.x ), fwidth( fc.y ) );
          float r1 = h21( cid + vF.w * 17.31 ), r2 = h21( cid * 1.7 + vF.w * 5.17 + 3.1 ), floorR = h21( vec2( cid.y * 1.3 + 7.0, vF.w * 9.1 ) );
          float ratio = 0.16 + 0.34 * fract( vF.w * 7.77 );
          float lit = step( r1, ratio + ( floorR > 0.86 ? 0.45 : 0.0 ) );
          lit = mix( lit, ratio * 1.1, smoothstep( 0.4, 1.4, px ) );
          vec3 lc = r2 < 0.7 ? vec3( 1.0, 0.66, 0.32 ) : r2 < 0.93 ? vec3( 0.86, 0.9, 0.96 ) : r2 < 0.965 ? vec3( 0.42, 0.72, 1.0 ) : vec3( 1.0, 0.42, 0.5 );
          float r3 = h21( cid * 2.3 + vF.w * 3.7 + 9.4 ); vec2 fw = fract( fc );
          lc *= ( 0.22 + 1.05 * r3 * r3 ) * mix( 0.62 + 0.62 * fw.y + 0.25 * sin( fw.x * 9.0 + r3 * 20.0 ), 1.0, smoothstep( 0.05, 0.35, px ) );
          float shopish = ( vF.z < 1.5 && vF.y > 1.5 ) ? 1.0 : 0.0; // street-level glass is mostly lit
          lit = mix( lit, 0.95, shopish * step( r1, 0.85 ) );
          totalEmissiveRadiance += lc * lit * fMask.r * uNight * ( 0.45 + 1.6 * dot( fTex.rgb, vec3( 0.33 ) ) ) * 1.35;
          totalEmissiveRadiance += diffuseColor.rgb * uGlowCol * uNight * ( exp( - vHb * 0.13 ) * 0.42 + 0.016 );
        }`],
    ],
  });
  // both faces cast: with the back faces alone a strip of sun stays between a wall and its shadow, and the house seems to hover
  M.facade = patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1.25, shadowSide: THREE.DoubleSide }), {
    ...facadeOpts(false), key: 'facade',
    vm: 'vFuv = uv; vHb = aF.z; vTintC = aTint; vF = vec4( aF.x, uCells[ int( aF.x + 0.5 ) ], aF.y );',
  });
  // the same look on instanced boxes for the distant skyline
  M.farBuild = patch(new THREE.MeshStandardMaterial({ envMapIntensity: 1.25 }), {
    ...facadeOpts(true), key: 'farbuild',
    vert: [['#include <begin_vertex>', /* glsl */`
      vec3 fs = vec3( iB.x, iB.y, iB.z );
      vec2 fq = position.xz * fs.xz * 2.0;
      vec3 transformed = vec3( iA.x + fq.x * iA.w - fq.y * iB.w, iA.y + ( position.y + 0.5 ) * fs.y, iA.z + fq.x * iB.w + fq.y * iA.w );
      { int mc = int( iC.w + 0.5 ); float gone = texelFetch( uMask, ivec2( mc % 128, mc / 128 ), 0 ).r; if ( gone > 0.5 ) transformed = vec3( 0.0, -9000.0, 0.0 ); }`],
    ['#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal.x * iA.w - normal.z * iB.w, normal.y, normal.x * iB.w + normal.z * iA.w );']],
    vm: /* glsl */`
      float side = abs( normal.y ) > 0.5 ? 0.0 : 1.0;
      float wide = abs( normal.x ) > 0.5 ? iB.z * 2.0 : iB.x * 2.0;
      int ly = int( iC.x + 0.5 );
      float along = abs( normal.x ) > 0.5 ? position.z + 0.5 : position.x + 0.5;
      vFuv = vec2( along * max( 1.0, floor( wide / 3.4 + 0.5 ) ) * 0.25, ( position.y + 0.5 ) * max( 1.0, floor( iB.y / 3.5 + 0.5 ) ) * 0.25 );
      if ( side < 0.5 ) vFuv = position.xz * vec2( iB.x, iB.z ) * 0.2;
      vHb = ( position.y + 0.5 ) * iB.y; 
      vTintC = vec3( floor( iC.z / 65536.0 ), mod( floor( iC.z / 256.0 ), 256.0 ), mod( iC.z, 256.0 ) ) / 255.0; vTintC *= vTintC;
      float lay = side > 0.5 ? iC.x : 21.0;
      vF = vec4( lay, uCells[ int( lay + 0.5 ) ], iC.y );`,
  });

  // -------------------------------------------------------------- streets, pavements, plazas
  M.ground = patch(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), {
    key: 'ground',
    uniforms: { uGround: { value: TEX.ground }, uNoise: G.uNoise, uWet: G.uWet, uNight: G.uNight, uGlowCol: G.uGlowCol, uTime: G.uTime },
    vp: 'attribute vec3 aTint; attribute float aL; varying vec2 vGuv; varying vec3 vGt; varying vec2 vGw; flat varying float vGl;',
    vm: 'vGuv = uv; vGt = aTint; vGl = aL; vGw = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;',
    fp: 'uniform mediump sampler2DArray uGround; uniform sampler2D uNoise; uniform float uWet; uniform float uNight; uniform vec3 uGlowCol; uniform float uTime; varying vec2 vGuv; varying vec3 vGt; varying vec2 vGw; flat varying float vGl; float gPud;',
    frag: [
      ['#include <map_fragment>', /* glsl */`
        vec4 gt = texture( uGround, vec3( vGuv, vGl > 63.5 ? vGl - 64.0 : vGl ) );
        vec3 gn = texture2D( uNoise, vGw * 0.0112 ).rgb;
        diffuseColor.rgb = gt.rgb * vGt * ( 0.8 + 0.4 * gn.r );
        gPud = smoothstep( 0.52, 0.66, gn.g ) * uWet;
        float ins = step( 19.5, vGl ); gPud *= 1.0 - ins;
        diffuseColor.rgb *= mix( 1.0, 0.55, uWet * 0.8 * ( 1.0 - ins ) );`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( mix( 0.93, 0.42, uWet ), 0.06, gPud ), 0.38, ins );'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = gPud * 0.25;'],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix( uGlowCol * uNight * 0.2 * ( vGl < 9.5 ? 1.0 : 0.5 ), vec3( 0.68, 0.6, 0.5 ), ins );'],
      ['vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;', 'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * mix( 1.0, 0.3, ins );'],
      ['vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;', 'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular * mix( 1.0, 0.3, ins );'],
    ],
  });

  // -------------------------------------------------------------- terrain
  const terr = (far) => patch(new THREE.MeshLambertMaterial({ vertexColors: !far, map: null }), {
    key: far ? 'terrfar' : 'terr',
    uniforms: { uDetail: { value: TEX.detail }, uWet: G.uWet, uMask: G.uMask, uMapTex: { value: TEX.map || null }, uNoise: G.uNoise, uNight: G.uNight, uTime: G.uTime },
    vp: far ? 'varying vec3 vTw; varying vec3 vTn;' : 'attribute vec4 aW; varying vec4 vTwt; varying vec3 vTw; varying vec3 vTn;',
    vm: far ? 'vTw = transformed; vTn = normal;' : 'vTwt = aW; vTw = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vTn = normal;',
    fp: far ? 'uniform sampler2D uDetail; uniform sampler2D uMask; uniform sampler2D uMapTex; uniform float uWet; varying vec3 vTw; varying vec3 vTn;'
      : 'uniform sampler2D uDetail; uniform sampler2D uNoise; uniform float uWet; uniform float uNight; uniform float uTime; varying vec4 vTwt; varying vec3 vTw; varying vec3 vTn;',
    frag: far ? [['#include <map_fragment>', /* glsl */`
        vec2 mu = ( vTw.xz + 6144.0 ) / 18432.0;
        if ( mu.x > 0.0 && mu.y > 0.0 && mu.x < 1.0 && mu.y < 1.0 && texture2D( uMask, mu * 0.5625 ).r > 0.5 ) { // gone where the real ground is loaded, but for a hem of 2.5 m that hides the seam
          vec2 ce = fract( mu * 72.0 ) - 0.5, nb = step( 0.49, abs( ce ) ) * sign( ce ) / 128.0;
          if ( texture2D( uMask, mu * 0.5625 + vec2( nb.x, 0.0 ) ).r > 0.5 && texture2D( uMask, mu * 0.5625 + vec2( 0.0, nb.y ) ).r > 0.5 ) discard;
        }
        diffuseColor.rgb = texture2D( uMapTex, vec2( mu.x, 1.0 - mu.y ) ).rgb;
        diffuseColor.rgb *= 0.72 + 0.5 * texture2D( uDetail, vTw.xz * 0.004 ).b;
        diffuseColor.rgb *= mix( 1.0, 0.72, uWet );`]]
      : [['#include <color_fragment>', /* glsl */`
        diffuseColor.rgb = vColor.rgb * vColor.rgb;
        vec4 d1 = texture2D( uDetail, vTw.xz * 0.21 ), d2 = texture2D( uDetail, vTw.xz * 0.037 );
        vec4 dt = d1 * 0.62 + d2 * 0.52;
        float side = texture2D( uDetail, vec2( vTw.x + vTw.z, vTw.y * 1.4 ) * 0.045 ).b;
        dt.b = mix( dt.b, side * 1.2, smoothstep( 0.8, 0.5, vTn.y ) );
        float dk = dot( dt, vTwt ) * 1.62;
        diffuseColor.rgb *= dk;
        diffuseColor.rgb *= mix( 1.0, 0.7, uWet );`],
      ['#include <emissivemap_fragment>', /* glsl */`
        { // crater glow
          float lava = smoothstep( 0.55, 0.95, vColor.r ) * smoothstep( 0.36, 0.24, vColor.g ) * step( vColor.b, 0.14 );
          if ( lava > 0.0 ) { float c = texture2D( uNoise, vTw.xz * 0.012 + uTime * 0.0016 ).r * 0.6 + texture2D( uNoise, vTw.xz * 0.05 - uTime * 0.003 ).g * 0.5; diffuseColor.rgb *= 0.2; totalEmissiveRadiance += vec3( 3.4, 0.72, 0.06 ) * lava * smoothstep( 0.45, 0.72, c ) + vec3( 0.42, 0.05, 0.0 ) * lava; }
        }`]],
  });
  M.terrain = terr(false);
  M.terrainFar = terr(true);

  // -------------------------------------------------------------- props
  const prop = (o) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), {
    key: 'prop', uniforms: { uNight: G.uNight, uGlowCol: G.uGlowCol },
    fp: 'uniform float uNight; uniform vec3 uGlowCol;',
    frag: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uGlowCol * uNight * 0.1;']],
  });
  M.prop = prop({ shadowSide: THREE.DoubleSide }); M.solid = prop({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }); // solid: trim on buildings, seen from below and behind as well
  // indoors: the scene's light comes in through the windows, the lamps do the rest
  M.room = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.inside, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), {
    key: 'room', vp: 'attribute float aG; varying float vG;', vm: 'vG = aG;', fp: 'varying float vG;',
    frag: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vG;'],
      ['vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', 'vec3 outgoingLight = reflectedLight.directDiffuse * 0.85 + reflectedLight.indirectDiffuse * 0.42 + totalEmissiveRadiance;']],
  });
  // the rooms in the volcano: their light is baked into aL, the grain of the stone comes from noise. With the alarm on the lamps turn red
  M.cave = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    key: 'cave', uniforms: { uNoise: G.uNoise, uTime: G.uTime, uAlarm: G.uAlarm, uPitC: G.uPitC, uLava: G.uLava }, vp: 'attribute vec4 aL; varying vec4 vL; varying vec3 vCw; varying vec3 vCn; varying vec3 vPg;' + PIT, vm: 'vL = aL; vCw = transformed; vCn = normal; vPit = pitAt( transformed ); vPg = pitGlow( transformed );',
    fp: '\n#define PIT\n varying vec4 vL; varying vec3 vCw; varying vec3 vCn; varying vec3 vPg; varying float vPit; uniform sampler2D uNoise; uniform float uTime; uniform float uAlarm; uniform float uLava;',
    frag: [['#include <color_fragment>', /* glsl */`
        diffuseColor.rgb *= vColor.rgb * vColor.rgb;
        { vec2 cu = abs( vCn.y ) > 0.6 ? vCw.xz : vec2( vCw.x + vCw.z, vCw.y * 1.3 ); float n1 = texture2D( uNoise, cu * 0.09 ).r, n2 = texture2D( uNoise, cu * 0.37 ).g, n3 = texture2D( uNoise, cu * 1.9 ).b; diffuseColor.rgb *= mix( 1.0, clamp( 0.18 + 0.62 * n1 + 0.7 * n2 + 0.32 * n3, 0.3, 1.6 ), vL.a ); }`],
      ['#include <emissivemap_fragment>', /* glsl */`
        { float pulse = 0.55 + 0.45 * sin( uTime * 5.2 ); vec3 lt = mix( vL.rgb, vL.rgb * 0.22 + vec3( 1.0, 0.07, 0.03 ) * dot( vL.rgb, vec3( 0.34 ) ) * pulse, uAlarm ) + vPg * smoothstep( 667.0, 668.6, uLava ); totalEmissiveRadiance += diffuseColor.rgb * lt; }`],
      ['vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * ( 1.0 - 0.97 * vPit ) + totalEmissiveRadiance;']],
  });
  // lava: dark plates drifting on something much too bright. aF: 1 where it falls instead of lying still
  M.lava = patch(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), {
    key: 'lava', uniforms: { uNoise: G.uNoise, uTime: G.uTime, uLava: G.uLava }, vp: 'attribute vec2 aU; attribute float aF; varying vec2 vLu; varying float vFl; uniform float uLava;', vert: [['#include <begin_vertex>', 'vec3 transformed = vec3( position ); transformed.y += uLava * ( 1.0 - aF ); vLu = aU; vFl = aF;']],
    fp: 'varying vec2 vLu; varying float vFl; uniform sampler2D uNoise; uniform float uTime;',
    frag: [['#include <color_fragment>', /* glsl */`
        { vec2 p = mix( vLu + vec2( 0.0, uTime * 0.12 ), vec2( vLu.x * 1.6, vLu.y * 0.42 + uTime * 1.5 ), vFl ); vec2 w = vec2( texture2D( uNoise, p * 0.021 + uTime * 0.0011 ).r, texture2D( uNoise, p * 0.019 - uTime * 0.0013 ).g ) * 5.0;
          float a = texture2D( uNoise, ( p + w ) * 0.031 ).r, b = texture2D( uNoise, ( p - w ) * 0.083 + uTime * 0.002 ).g, c = texture2D( uNoise, ( p + w ) * 0.26 ).b, k = a * 0.5 + b * 0.36 + c * 0.2, crust = smoothstep( 0.44, 0.565, k ) * ( 1.0 - 0.72 * vFl );
          diffuseColor.rgb = mix( vec3( 2.7, 0.5, 0.045 ) * ( 0.7 + 0.8 * smoothstep( 0.44, 0.3, k ) ), vec3( 0.17, 0.022, 0.01 ) * ( 0.5 + c ), crust ); }`]],
  });
  M.glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.04, metalness: 0.35, envMapIntensity: 1.6, side: THREE.DoubleSide });
  M.foliage = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: TEX.leaf, alphaTest: 0.34 }), {
    key: 'foliage', uniforms: { uTime: G.uTime, uWet: G.uWet, uNight: G.uNight, uGlowCol: G.uGlowCol },
    vp: 'uniform float uTime; uniform float uWet;', fp: 'uniform float uNight; uniform vec3 uGlowCol;',
    frag: [['#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uGlowCol * uNight * 0.12;']],
    vert: [['#include <begin_vertex>', /* glsl */`
      vec3 transformed = vec3( position );
      #ifdef USE_INSTANCING
        { float sw = max( position.y - 0.8, 0.0 ); float ph = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.17;
          float k = sw * ( 0.011 + uWet * 0.016 );
          transformed.x += ( sin( uTime * 1.3 + ph ) + sin( uTime * 2.7 + ph * 1.7 + position.y ) * 0.4 ) * k;
          transformed.z += ( cos( uTime * 1.1 + ph * 1.3 ) ) * k * 0.7; }
      #endif`]],
  });
  M.sign = patch(new THREE.MeshLambertMaterial({ map: TEX.signs, side: THREE.DoubleSide }), {
    key: 'sign', uniforms: { uNight: G.uNight }, fp: 'uniform float uNight;',
    frag: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * 1.25;']],
  });
  // neon tubes, lamp heads: colour is HDR so bloom picks it up
  M.glow = patch(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    key: 'glow', uniforms: { uNight: G.uNight }, fp: 'uniform float uNight;',
    frag: [['#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix( 0.75, 3.6, uNight );']],
  });
  M.pool = new THREE.ShaderMaterial({
    uniforms: { map: { value: TEX.pool }, uNight: G.uNight, uGlowCol: G.uGlowCol }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform sampler2D map; uniform float uNight; uniform vec3 uGlowCol; varying vec2 vUv; void main(){ gl_FragColor = vec4( uGlowCol * texture2D( map, vUv ).a * uNight * 13.0, 1.0 ); }',
  });
  // traffic signals: instance attribute iS = [axis, lamp index]; phase comes from the shared clock
  M.signal = new THREE.ShaderMaterial({
    uniforms: { uClock: G.uClock },
    vertexShader: /* glsl */`
      attribute vec2 iS; uniform float uClock; varying vec3 vC;
      void main() {
        float t = mod( uClock + iS.x * 14.0, 28.0 );
        float st = t < 11.0 ? 2.0 : t < 13.5 ? 1.0 : 0.0; // green, amber, red
        float on = abs( iS.y - st ) < 0.5 ? 1.0 : 0.0;
        vec3 c = iS.y < 0.5 ? vec3( 1.0, 0.12, 0.06 ) : iS.y < 1.5 ? vec3( 1.0, 0.6, 0.05 ) : vec3( 0.1, 1.0, 0.45 );
        vC = c * mix( 0.06, 3.2, on );
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4( vC, 1.0 ); }',
  });
  return M;
}
/** Matches the shader above: 2 green, 1 amber, 0 red for a street axis at a given clock time. */
export function signalState(clock, axis) { const t = (((clock + axis * 14) % 28) + 28) % 28; return t < 11 ? 2 : t < 13.5 ? 1 : 0; }

// ---------------------------------------------------------------- sky colour shared by dome and water
export const SKY_GLSL = /* glsl */`
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uMoonDir; uniform float uNight; uniform float uCloud; uniform float uTime; uniform float uFlash; uniform sampler2D uNoise;
vec3 skyBase( vec3 d ) {
  float h = max( d.y, 0.0 );
  vec3 c = mix( uHorizon, uZenith, 1.0 - exp( - h * 4.4 ) );
  float sd = max( dot( d, uSunDir ), 0.0 );
  float low = 1.0 - clamp( uSunDir.y * 2.4, 0.0, 1.0 );
  c += uSunCol * ( pow( sd, 5.0 ) * 0.1 * ( 0.4 + low ) + pow( sd, 42.0 ) * 0.22 );
  c += uSunCol * pow( 1.0 - h, 9.0 ) * pow( sd * 0.5 + 0.5, 4.0 ) * low * 0.34;
  return c + uFlash * vec3( 0.55, 0.6, 0.8 ) * ( 1.0 - h * 0.5 );
}
vec4 skyClouds( vec3 d ) {
  if ( d.y < 0.015 ) return vec4( 0.0 );
  vec2 p = d.xz / ( d.y + 0.16 ) * 0.17;
  vec2 w = vec2( uTime * 0.00055, uTime * 0.0002 );
  float a = texture2D( uNoise, p + w ).r * 0.62 + texture2D( uNoise, p * 2.7 + w * 2.1 ).r * 0.27 + texture2D( uNoise, p * 7.1 - w ).r * 0.13;
  float cov = mix( 0.66, 0.36, uCloud );
  float m = smoothstep( cov, cov + 0.2, a );
  float thick = smoothstep( cov, cov + 0.34, a );
  float sd = max( dot( d, uSunDir ), 0.0 );
  vec3 lit = uSunCol * ( 0.62 + 0.9 * pow( sd, 9.0 ) ) * mix( 1.0, 0.42, thick * ( 0.45 + uCloud * 0.5 ) ) + uZenith * 0.45 + uHorizon * 0.28;
  lit = mix( lit, uHorizon * 1.05, smoothstep( 0.22, 0.0, d.y ) );
  return vec4( lit * mix( 1.0, 0.62, smoothstep( 0.6, 1.0, uCloud ) ), m * smoothstep( 0.015, 0.12, d.y ) * 0.92 );
}
`;
export const skyUniforms = () => ({ uZenith: G.uZenith, uHorizon: G.uHorizon, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uMoonDir: G.uMoonDir, uNight: G.uNight, uCloud: G.uCloud, uTime: G.uTime, uNoise: G.uNoise, uFlash: G.uFlash });

export function buildSkyMaterial(simple = false) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: !simple, fog: false, uniforms: skyUniforms(),
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4( mat3( modelViewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: SKY_GLSL + /* glsl */`
      varying vec3 vD;
      float hs( vec3 p ) { p = fract( p * vec3( 443.897, 441.423, 437.195 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
      void main() {
        vec3 d = normalize( vD );
        vec3 c = skyBase( d );
        ${simple ? 'if ( d.y < 0.0 ) c = mix( uHorizon * 0.5, uHorizon * vec3( 0.24, 0.22, 0.2 ), smoothstep( 0.0, -0.12, d.y ) );' : /* glsl */`
        if ( uNight > 0.02 && d.y > 0.0 ) {
          vec3 q = floor( d * 190.0 ); float s = hs( q ); vec3 f = fract( d * 190.0 ) - 0.5;
          float tw = 0.7 + 0.3 * sin( uTime * 2.0 + s * 90.0 );
          c += vec3( 0.9, 0.95, 1.0 ) * step( 0.9965, s ) * smoothstep( 0.42, 0.05, length( f ) ) * uNight * tw * smoothstep( 0.02, 0.3, d.y ) * 1.4;
          float md = dot( d, uMoonDir ); float disc = smoothstep( 0.99935, 0.9995, md );
          vec2 mu = ( d - uMoonDir * md ).xz * 26.0;
          c += vec3( 0.95, 0.96, 0.9 ) * disc * ( 1.35 - 0.7 * texture2D( uNoise, mu * 0.35 + 0.3 ).r ) * uNight * 1.7 + vec3( 0.3, 0.36, 0.5 ) * pow( max( md, 0.0 ), 260.0 ) * uNight * 0.5;
        }
        float sd = dot( d, uSunDir );
        c += uSunCol * smoothstep( 0.99962, 0.99985, sd ) * 26.0 * step( -0.02, uSunDir.y );`}
        vec4 cl = skyClouds( d );
        c = mix( c, cl.rgb, cl.a );
        gl_FragColor = vec4( c, 1.0 );
      }`,
  });
}

export function buildWaterMaterial(far = false) {
  const m = new THREE.ShaderMaterial({
    transparent: !far, depthWrite: far, uniforms: { ...skyUniforms(), uMask: G.uMask, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, uWet: G.uWet, ...(far ? {} : { uWake: WAKE, uWakeC: WAKE_C }) }, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${far ? '' : 'attribute float aD; varying float vDp;'} varying vec3 vW; uniform float uTime;
      void main() {
        vec4 w = modelMatrix * vec4( position, 1.0 );
        ${far ? '' : 'vDp = aD;'}
        vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: SKY_GLSL + /* glsl */`
      ${far ? 'uniform sampler2D uMask;' : 'varying float vDp; uniform sampler2D uWake; uniform vec2 uWakeC;'} varying vec3 vW; uniform vec3 fogColor; uniform float fogDensity; uniform float uWet;
      void main() {
        ${far ? 'vec2 mu = ( vW.xz + 6144.0 ) / 18432.0; if ( mu.x > 0.0 && mu.y > 0.0 && mu.x < 1.0 && mu.y < 1.0 && texture2D( uMask, mu * 0.5625 ).r > 0.5 ) discard; float dp = 30.0;' : 'float dp = vDp; if ( dp < -0.35 ) discard;'}
        vec3 V = vW - cameraPosition; float dist = length( V ); V /= dist;
        vec2 p = vW.xz; float t = uTime;
        vec2 n = ( texture2D( uNoise, p * 0.022 + vec2( t * 0.011, t * 0.007 ) ).gb - 0.5 ) * 0.62 + ( texture2D( uNoise, p * 0.081 + vec2( - t * 0.021, t * 0.017 ) ).gb - 0.5 ) * 0.42 + ( texture2D( uNoise, p * 0.31 + vec2( t * 0.05, - t * 0.04 ) ).gb - 0.5 ) * ( 0.26 + uWet * 0.5 );
        ${far ? '' : /* glsl */`if ( cameraPosition.y < vW.y ) { // seen from below: a bright window straight up, the reef colour around it
          float up = V.y + ( n.x + n.y ) * 0.35, win = smoothstep( 0.52, 0.8, up ), dy = clamp( dot( uZenith, vec3( 0.5 ) ) + 0.06, 0.05, 1.0 );
          vec3 u = mix( fogColor * 1.25, skyBase( vec3( V.x * 0.6, max( V.y, 0.25 ), V.z * 0.6 ) ) * 0.9 + vec3( 0.05, 0.16, 0.16 ) * dy, win ); u += vec3( 0.5, 0.7, 0.65 ) * dy * smoothstep( 0.1, 0.36, n.x - n.y ) * 0.35;
          float uf = 1.0 - exp( - pow( dist * fogDensity, 1.3 ) ); gl_FragColor = vec4( mix( u, fogColor, clamp( uf, 0.0, 1.0 ) ), 0.96 ); return;
        }`}
        float flat_ = 1.0 / ( 1.0 + dist * 0.0032 );
        vec3 N = normalize( vec3( n.x * 0.62 * flat_, 1.0, n.y * 0.62 * flat_ ) );
        vec3 R = reflect( V, N ); R.y = abs( R.y );
        float fr = 0.03 + 0.97 * pow( 1.0 - max( dot( - V, N ), 0.0 ), 5.0 );
        vec3 sky = skyBase( normalize( R ) ); vec4 cl = skyClouds( normalize( R ) ); sky = mix( sky, cl.rgb, cl.a * 0.7 );
        float day = clamp( dot( uZenith, vec3( 0.5 ) ) + 0.06, 0.05, 1.0 ) ;
        vec3 deep = vec3( 0.004, 0.05, 0.082 ), shal = vec3( 0.03, 0.33, 0.34 );
        float k = exp( - max( dp, 0.0 ) * 0.3 );
        vec3 body = mix( deep, shal, k ) * ( day * 1.5 + 0.02 );
        vec3 c = mix( body, sky, fr * 0.92 );
        float sp = pow( max( dot( normalize( R ), uSunDir ), 0.0 ), 420.0 ); c += uSunCol * sp * 5.0;
        float foam = 0.0;
        ${far ? '' : /* glsl */`{ float w = sin( dp * 5.2 - t * 1.15 + texture2D( uNoise, p * 0.04 ).r * 9.0 ) * 0.5 + 0.5; float fz = smoothstep( 1.15, 0.0, dp ); foam = fz * smoothstep( 0.55, 0.86, w * 0.55 + texture2D( uNoise, p * 0.17 + t * 0.012 ).a * 0.7 ); foam = max( foam, smoothstep( 0.2, 0.0, dp ) * 0.75 ); vec2 wd = abs( p - uWakeC ); float we = smoothstep( ${(WAKE_SIZE * 0.5).toFixed(1)}, ${(WAKE_SIZE * 0.4).toFixed(1)}, max( wd.x, wd.y ) ); if ( we > 0.0 ) { float wk = texture2D( uWake, p / ${WAKE_SIZE.toFixed(1)} ).r * we, ns = texture2D( uNoise, p * 0.23 + t * 0.01 ).a * 0.6 + texture2D( uNoise, p * 0.71 - t * 0.02 ).b * 0.4; foam = max( foam, smoothstep( 0.34, 0.86, wk * 0.95 + ( ns - 0.5 ) * 0.9 * smoothstep( 0.0, 0.25, wk ) ) * min( 1.0, wk * 2.2 ) ); } }
        c = mix( c, vec3( 0.92, 0.96, 0.95 ) * ( day * 1.25 + 0.03 ), foam * 0.85 );`}
        float ff = 1.0 - exp( - pow( dist * fogDensity * ( 0.28 + 0.72 * exp( - max( cameraPosition.y, 0.0 ) * 0.002 ) ), 1.45 ) );
        float sun = max( dot( V, uSunDir ), 0.0 );
        c = mix( c, fogColor + uSunCol * pow( sun, 7.0 ) * 0.22, clamp( ff, 0.0, 1.0 ) );
        ${far ? 'gl_FragColor = vec4( c, 1.0 );' : 'float a = clamp( 0.55 + dp * 0.24 + fr, 0.0, 0.985 ) * smoothstep( -0.35, 0.05, dp ); gl_FragColor = vec4( c, max( a, foam * 0.9 ) );'}
      }`,
  });
  return m;
}
