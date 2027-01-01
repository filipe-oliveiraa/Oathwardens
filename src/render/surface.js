// One ribbon along the road draws every surface. A tiny texture says what lies in each cell, and the
// shader turns that into oil, fire, ice and so on, with ragged edges so cells never look like tiles.
import * as THREE from 'three';
import { PATH, PATH_LEN, CELLS } from '../sim/map.js';

const CODE = { '.': 0, o: 1, f: 2, i: 3, w: 4, e: 5, c: 6, p: 7 };

export function makeSurface() {
  const n = PATH.length, half = 1.35, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
  for (let i = 0; i < n; i++) {
    const a = PATH[Math.max(0, i - 1)], b = PATH[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, p = PATH[i];
    pos.set([p[0] + nx * half, 0.05, p[1] + nz * half, p[0] - nx * half, 0.05, p[1] - nz * half], i * 6);
    const d = (i / (n - 1)) * PATH_LEN;
    uv.set([d, 1, d, -1], i * 4);
    if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  const data = new Uint8Array(CELLS * 4), amt = new Float32Array(CELLS), cur = new Uint8Array(CELLS);
  const tex = new THREE.DataTexture(data, CELLS, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
    uniforms: { tex: { value: tex }, n: { value: CELLS }, time: { value: 0 } },
    vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v=uv; w=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      uniform sampler2D tex; uniform float n, time; varying vec2 v; varying vec3 w;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return ns(p)*.55+ns(p*2.1+3.)*.3+ns(p*4.3+7.)*.15; }
      vec4 cell(float d){ return texture2D(tex, vec2((floor(d)+.5)/n,.5)); }
      void main(){
        vec2 p=w.xz; float a=fb(p*1.3), b=fb(p*2.6+9.);
        float d=v.x+(a-.5)*1.5;
        vec4 c=cell(d); int k=int(c.r*255.+.5); if(k==0) discard;
        // How far this point is from a cell without the same surface.
        float f=fract(d), e=1.;
        if(int(cell(d-1.).r*255.+.5)==0) e=min(e,f*1.6);
        if(int(cell(d+1.).r*255.+.5)==0) e=min(e,(1.-f)*1.6);
        float edge=min(e, (1.-abs(v.y)-.06+(b-.5)*.45)*2.6)*c.g*1.4;
        float m=smoothstep(.05,.3,edge); if(m<.01) discard;
        vec3 col; float al=.9; float rim=smoothstep(.55,.1,edge);
        if(k==1){ float s=fb(p*1.1+vec2(time*.05,0)); col=mix(vec3(.035,.03,.045),vec3(.13,.1,.16),s); float g=smoothstep(.52,.6,s)*smoothstep(.7,.6,s); col+=g*vec3(.34,.2,.42); col+=rim*.05; al=.93; }
        else if(k==2||k==3){ float u=fb(p*vec2(2.1,2.1)+vec2(0,time*1.7)), q=fb(p*3.4-vec2(time*.9,time*1.2)); float z=u*.6+q*.5;
          col=mix(vec3(.5,.06,.01),vec3(1.5,.5,.08),smoothstep(.3,.62,z)); col=mix(col,vec3(2.3,1.55,.5),smoothstep(.6,.8,z)); if(k==3){ col*=1.45; } al=.62+.36*smoothstep(.3,.6,z); if(k==3) al=.95; }
        else if(k==4||k==5){ float s=fb(p*1.8+vec2(time*.22,time*.13)), r=fb(p*3.1-vec2(time*.2,0.)); col=mix(vec3(.05,.28,.42),vec3(.2,.6,.72),s); col+=smoothstep(.6,.72,r)*vec3(.5,.62,.62); al=.72; col+=rim*vec3(.2,.3,.3);
          if(k==5){ float z=abs(fb(p*2.3+vec2(floor(time*9.)*1.7,0.))-.5); float l=smoothstep(.045,.0,z); col+=l*vec3(1.6,1.9,3.2); col+=vec3(.08,.12,.4); al=max(al,l); } }
        else if(k==6){ float s=abs(fb(p*2.2)-.5), s2=abs(fb(p*4.5+5.)-.5); col=mix(vec3(.62,.86,.95),vec3(.86,.97,1.),a); col=mix(vec3(1.15),col,smoothstep(0.,.03,s)); col-=.14*smoothstep(.03,0.,s2); col+=rim*.2; al=.9; }
        else { float s=fb(p*1.9+vec2(time*.15,-time*.1)); col=mix(vec3(.16,.36,.05),vec3(.45,.78,.14),s); vec2 g=p*3.; vec2 i=floor(g); float t=fract(time*.5+h(i)); float r=length(fract(g)-.5); col+=smoothstep(.06,.0,abs(r-t*.34))*(1.-t)*vec3(.6,.8,.3); al=.84; }
        gl_FragColor=vec4(col, al*m);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 1;
  return {
    mesh,
    update(str, dt, time) {
      mat.uniforms.time.value = time;
      for (let i = 0; i < CELLS; i++) {
        const k = CODE[str[i]] || 0;
        if (k) { if (cur[i] === 0) amt[i] = 0; cur[i] = k; amt[i] = Math.min(1, amt[i] + dt * 5); }
        else if (cur[i]) { amt[i] -= dt * 3.5; if (amt[i] <= 0) cur[i] = 0; }
        data[i * 4] = cur[i]; data[i * 4 + 1] = Math.max(0, amt[i]) * 255; data[i * 4 + 3] = 255;
      }
      tex.needsUpdate = true;
    },
    kindAt: (i) => cur[i],
  };
}
