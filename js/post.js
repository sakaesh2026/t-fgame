// ─────────────────────────────────────────────────────────────
//  post.js  仕上げ（光のにじみ・スピードぶれ・広角レンズ・色）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa }); this.b = [0, 1, 2].map(() => [new THREE.WebGLRenderTarget(4, 4, o), new THREE.WebGLRenderTarget(4, 4, o)]);
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.mBright = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th,uRS; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=min(texture2D(t,min(vUv*uRS+o*px,vec2(uRS*.998))).rgb,vec3(12.)); } c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(th,th+1.2,l),1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 1.05 }, uRS: null });
    this.mBlur = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c=texture2D(t,vUv).rgb*.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.3162; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    const u = this.u = { t: { value: this.rt.texture }, b0: { value: null }, b1: { value: null }, b2: { value: null }, bs: { value: null }, uBlur: { value: 0 }, uFoe: { value: new THREE.Vector2(.5, .5) }, uAsp: { value: 1 }, uLens: { value: .08 }, uVig: { value: .35 }, uDC: { value: new THREE.Vector3(.62, .50, .34) }, uCA: { value: .0011 }, uTime: { value: 0 }, uExpo: { value: 1 }, uBloom: { value: .5 }, uZone: { value: 0 }, uFade: { value: 1 }, uFlash: { value: 0 }, uLines: { value: 0 }, uSat: { value: 1.06 }, uDirt: { value: 0 }, uRoll: { value: 0 }, uTint: { value: new THREE.Color('#fff') }, uRS: { value: 1 } }; this.mBright.uniforms.uRS = u.uRS;
    this.mSum = mk(`varying vec2 vUv; uniform sampler2D b0,b1,b2; void main(){ gl_FragColor=vec4(texture2D(b0,vUv).rgb*.5+texture2D(b1,vUv).rgb*.35+texture2D(b2,vUv).rgb*.42,1.); }`, { b0: u.b0, b1: u.b1, b2: u.b2 });
    this.mOut = mk(/* glsl */`
varying vec2 vUv; uniform sampler2D t,bs; uniform float uRS,uBlur,uAsp,uLens,uVig,uCA,uTime,uExpo,uBloom,uZone,uFade,uFlash,uLines,uSat,uDirt; uniform vec2 uFoe; uniform vec3 uTint,uDC;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec4 T(vec2 p){ return texture2D(t,clamp(p,.0015,.9985)*uRS); }
vec3 aces(vec3 x){ const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); vec3 v=a*x; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(b*v,0.,1.); }
void main(){ vec2 c=vUv-.5; float r2=dot(c*vec2(uAsp,1.),c*vec2(uAsp,1.)); float rc=.25*(uAsp*uAsp+1.); vec2 uv=.5+c*(1.+uLens*r2)/(1.+uLens*rc);
  vec2 dir=uv-uFoe; float fr=length(dir*vec2(uAsp,1.)); vec4 s0=T(uv); float self=1.-s0.a; float amt=uBlur*smoothstep(.10,.85,fr)*(1.-self);
  float j=ign(gl_FragCoord.xy+floor(fract(uTime*7.)*64.)); vec3 col; 
#if SAMPLES>1
  if(amt>.001){ vec3 acc=vec3(0.); float w=0.; for(int i=0;i<SAMPLES;i++){ float k=(float(i)+j)/float(SAMPLES)-.35; vec4 q=T(uv-dir*amt*k); float a=q.a+.001; acc+=min(q.rgb,vec3(9.))*a; w+=a; } col=acc/w; } else col=s0.rgb;
#else
  col=s0.rgb;
#endif
  float ca=uCA*smoothstep(.12,.7,r2)*(1.-self); if(ca>.00001){ col.r=mix(col.r,T(uv-c*ca*4.).r,.75*step(amt,.02)); col.b=mix(col.b,T(uv+c*ca*4.).b,.75*step(amt,.02)); }
  col+=texture2D(bs,uv).rgb*uBloom;
  if(uLines>.001){ float a=atan(dir.y,dir.x*uAsp); float id=floor(a*46.); float n=h2(vec2(id,floor(uTime*17.))); float ln=step(.80,n)*smoothstep(.5,.0,abs(fract(a*46.)-.5))*smoothstep(.34,.95,fr)*h2(vec2(id,9.)); col+=ln*uLines*vec3(.55,.62,.75)*(1.-self*.8); }
  col*=uExpo*uTint; float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,uSat);
  if(uZone>.001){ float e=smoothstep(.45,1.15,fr); float p=.75+.25*sin(uTime*7.); col=mix(col,vec3(l)*vec3(1.02,.95,.84),smoothstep(.18,.8,fr)*uZone*.35); col+=vec3(1.,.66,.20)*e*e*uZone*.30*p; }
  col=aces(col*.95); col*=1.-uVig*smoothstep(.18,1.05,r2*1.35); 
  if(uDirt>.001){ vec2 g=vUv*vec2(uAsp,1.)*9.; vec2 gi=floor(g); float k=h2(gi); vec2 o=vec2(h2(gi+3.1),h2(gi+7.7))*.6+.2; float dd=length(fract(g)-o); float sp=smoothstep(.20*k,.02,dd)*step(1.-uDirt*.55,k); col=mix(col,uDC,sp*.72*min(1.,uDirt*1.6)); }
  col=mix(col,vec3(1.),uFlash); col*=uFade; col=pow(col,vec3(1./2.2)); col+=(h2(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.018; gl_FragColor=vec4(col,1.); }`, u); this.mOut.defines = { SAMPLES: q.blur };
  }
  size(w, h) { this.w = w; this.h = h; this.rt.setSize(w, h); this.b.forEach((p, i) => { const s = 4 << i; p.forEach(x => x.setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0))); }); this.u.uAsp.value = w / h; }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam) {
    const r = this.r, k = this.u.uRS.value; this.rt.viewport.set(0, 0, Math.round(this.w * k), Math.round(this.h * k)); r.setRenderTarget(this.rt); r.render(scene, cam);
    let src = this.rt.texture; this.b.forEach((p, i) => { if (i === 0) { this.mBright.uniforms.t.value = src; this.mBright.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mBright, p[0]); } else { this.mBlur.uniforms.t.value = src; this.mBlur.uniforms.d.value.set(0, 0); this.pass(this.mBlur, p[0]); }
      this.mBlur.uniforms.t.value = p[0].texture; this.mBlur.uniforms.d.value.set(1 / p[0].width, 0); this.pass(this.mBlur, p[1]); this.mBlur.uniforms.t.value = p[1].texture; this.mBlur.uniforms.d.value.set(0, 1 / p[0].height); this.pass(this.mBlur, p[0]); src = p[0].texture; });
    this.u.b0.value = this.b[0][0].texture; this.u.b1.value = this.b[1][0].texture; this.u.b2.value = this.b[2][0].texture; this.pass(this.mSum, this.b[0][1]); this.u.bs.value = this.b[0][1].texture; this.pass(this.mOut, null);
  }
}
