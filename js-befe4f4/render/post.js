// Small HDR pipeline: multisampled scene, bloom, filmic tone curve, grading.
import * as THREE from 'three';

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
const T = () => ({ value: null });

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.scene.add(this.tri);
    this.first = mat(/* glsl */`varying vec2 v; uniform sampler2D t; uniform vec2 px;
      vec3 s( vec2 o ) { vec3 c = min( texture2D( t, v + o * px ).rgb, vec3( 30.0 ) ); return c / ( 1.0 + max( c.r, max( c.g, c.b ) ) * 0.25 ); }
      void main(){ vec3 c = ( s( vec2( -1.0, -1.0 ) ) + s( vec2( 1.0, -1.0 ) ) + s( vec2( -1.0, 1.0 ) ) + s( vec2( 1.0, 1.0 ) ) ) * 0.25; float l = max( c.r, max( c.g, c.b ) ); float k = smoothstep( 0.62, 1.7, l ); gl_FragColor = vec4( c * k, 1.0 ); }`, { t: T(), px: { value: new THREE.Vector2() } });
    this.down = mat(`varying vec2 v; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D( t, v ).rgb * 4.0; c += texture2D( t, v + px ).rgb + texture2D( t, v - px ).rgb + texture2D( t, v + vec2( px.x, -px.y ) ).rgb + texture2D( t, v + vec2( -px.x, px.y ) ).rgb; gl_FragColor = vec4( c / 8.0, 1.0 ); }`, { t: T(), px: { value: new THREE.Vector2() } });
    this.up = mat(`varying vec2 v; uniform sampler2D t; uniform sampler2D b; uniform vec2 px; uniform float k; void main(){ vec3 c = texture2D( t, v + vec2( px.x, 0.0 ) ).rgb + texture2D( t, v - vec2( px.x, 0.0 ) ).rgb + texture2D( t, v + vec2( 0.0, px.y ) ).rgb + texture2D( t, v - vec2( 0.0, px.y ) ).rgb; c = c * 2.0 + texture2D( t, v + px * 0.7 ).rgb + texture2D( t, v - px * 0.7 ).rgb + texture2D( t, v + vec2( px.x, -px.y ) * 0.7 ).rgb + texture2D( t, v + vec2( -px.x, px.y ) * 0.7 ).rgb; gl_FragColor = vec4( texture2D( b, v ).rgb + c / 12.0 * k, 1.0 ); }`, { t: T(), b: T(), px: { value: new THREE.Vector2() }, k: { value: 0.9 } });
    this.final = mat(/* glsl */`varying vec2 v; uniform sampler2D t; uniform sampler2D b; uniform float bloom; uniform float expo; uniform float time; uniform float speed; uniform float hurt; uniform float grey; uniform float sat; uniform vec2 px; uniform float aa;
      vec3 curve( vec3 x ) { x *= 0.62; return clamp( ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ), 0.0, 1.0 ); }
      vec3 tone( vec3 c ) { vec3 a = curve( c ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); vec3 m = curve( vec3( l ) ) * c / max( l, 1e-4 ); return mix( a, clamp( m, 0.0, 1.0 ), 0.22 ); }
      vec3 tap( vec2 u ) { return texture2D( t, u ).rgb; }
      float lu( vec3 c ) { return dot( c / ( 1.0 + c ), vec3( 0.3, 0.59, 0.11 ) ); }
      void main(){
        vec2 u = v, d = v - 0.5; vec3 c = tap( u );
        if ( aa > 0.5 ) { // edge smoothing when there is no multisampling
          vec3 n = tap( u + vec2( 0.0, px.y ) ), s = tap( u - vec2( 0.0, px.y ) ), e = tap( u + vec2( px.x, 0.0 ) ), w = tap( u - vec2( px.x, 0.0 ) ); float ln = lu( n ), ls = lu( s ), le = lu( e ), lw = lu( w ), lc = lu( c );
          float r = max( max( ln, ls ), max( le, max( lw, lc ) ) ) - min( min( ln, ls ), min( le, min( lw, lc ) ) );
          if ( r > 0.07 ) { vec2 g = vec2( ln - ls, le - lw ); g = normalize( vec2( g.x, - g.y ) + 1e-5 ); c = c * 0.34 + ( tap( u + g * px * 0.9 ) + tap( u - g * px * 0.9 ) ) * 0.33; }
        }
        if ( speed > 0.01 ) { vec3 a = c; float k = speed * dot( d, d ) * 0.16; for ( int i = 1; i < 7; i++ ) a += tap( u - d * k * float( i ) ); c = a / 7.0; }
        c += texture2D( b, u ).rgb * bloom;
        c *= expo; c = tone( c );
        float l = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = mix( vec3( l ), c, sat * ( 1.0 - grey ) );
        c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.24 ); // gentle contrast
        c = mix( c, c * vec3( 1.03, 1.0, 0.955 ) + vec3( 0.0, 0.004, 0.012 ), 0.8 );
        float vg = smoothstep( 0.92, 0.28, length( d * vec2( 1.0, 0.86 ) ) ); c *= mix( 0.7, 1.0, vg );
        c = mix( c, vec3( 0.72, 0.03, 0.02 ) * ( 0.4 + l ), hurt * ( 1.0 - vg * 0.85 ) );
        c = pow( max( c, 0.0 ), vec3( 1.0 / 2.2 ) );
        c += ( fract( sin( dot( gl_FragCoord.xy + fract( time ) * 91.7, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) * 0.011;
        gl_FragColor = vec4( c, 1.0 );
      }`, { t: T(), b: T(), bloom: { value: 0.5 }, expo: { value: 1 }, time: { value: 0 }, speed: { value: 0 }, hurt: { value: 0 }, grey: { value: 0 }, sat: { value: 1.12 }, px: { value: new THREE.Vector2() }, aa: { value: 0 } });
    this.u = this.final.uniforms; this.setQuality(q); this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }
  setQuality(q) { this.q = q; this.samples = q > 1 ? 4 : 0; this.levels = q > 0 ? (q > 1 ? 5 : 4) : 0; this.u.aa.value = this.samples ? 0 : 1; this.dispose(); if (this.w) this.size(this.w, this.h); }
  dispose() { this.rt?.dispose(); this.mips?.forEach((m) => m.dispose()); this.ups?.forEach((m) => m.dispose()); this.rt = null; }
  size(w, h) {
    this.w = w; this.h = h; this.dispose(); const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: this.samples }); this.mips = []; this.ups = []; let a = w, b = h; for (let i = 0; i < this.levels; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, o)); if (i < this.levels - 1) this.ups.push(new THREE.WebGLRenderTarget(a, b, o)); }
  }
  pass(m, target) { this.tri.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera) {
    const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    const F = this.final.uniforms; if (this.levels) {
      let src = this.rt; this.mips.forEach((m, i) => { const p = i ? this.down : this.first; p.uniforms.t.value = src.texture; p.uniforms.px.value.set(0.5 / src.width * (i ? 2 : 2), 0.5 / src.height * 2); this.pass(p, m); src = m; });
      for (let i = this.levels - 2; i >= 0; i--) { const u = this.up.uniforms; u.t.value = src.texture; u.b.value = this.mips[i].texture; u.px.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.ups[i]); src = this.ups[i]; } F.b.value = src.texture;
    } else F.b.value = this.black;
    F.t.value = this.rt.texture; F.px.value.set(1 / this.w, 1 / this.h); this.pass(this.final, null);
  }
}
