// Animated characters. One mesh per kind, drawn many times. Each copy reads its own pose from a
// small texture of bone positions, so the graphics card does all the animating.
import * as THREE from 'three';
import META from './characters.json';
import BIN from './characters.bin';

const buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.byteLength), cache = {};
const PARS = `
  attribute vec2 aJ; attribute float aW; attribute vec3 aF; attribute vec4 aU; uniform highp sampler2D bones;
  mat4 boneAt(float j, float f){ int x=int(j+.5)*3, y=int(f+.5); return transpose(mat4(texelFetch(bones,ivec2(x,y),0),texelFetch(bones,ivec2(x+1,y),0),texelFetch(bones,ivec2(x+2,y),0),vec4(0,0,0,1))); }
  mat4 mixAt(float j, vec3 f){ return f.z<.01 ? boneAt(j,f.x) : boneAt(j,f.x)*(1.-f.z)+boneAt(j,f.y)*f.z; }
  // Bones 2 to 14 are the body above the hips. They can play another clip and turn, so a hero strikes while walking.
  mat4 jointAt(float j){ if(aU.x<0. || j<1.5 || j>14.5) return mixAt(j,aF); float c=cos(aU.w), s=sin(aU.w); return mat4(c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1)*mixAt(j,aU.xyz); }
  mat4 gPose;
  mat4 actorPose(){ mat4 m=jointAt(aJ.x); if(aW>.01) m=m*(1.-aW)+jointAt(aJ.y)*aW; return m; }
`;
const patch = (rim) => function (s) {
  s.uniforms.bones = { value: this.userData.bones };
  s.vertexShader = s.vertexShader.replace('#include <common>', PARS + '#include <common>')
    .replace('#include <beginnormal_vertex>', 'gPose = actorPose(); vec3 objectNormal = normalize(mat3(gPose)*normal);')
    .replace('#include <begin_vertex>', `vec3 transformed = (${rim ? 'gPose' : 'actorPose()'}*vec4(position,1.)).xyz;`);
  // A thin warm edge light lifts the figures off the ground.
  if (rim) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float rim = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.5); totalEmissiveRadiance += vec3(1.,.82,.6)*rim*(.1+.35*max(normal.y,0.))*(.35+vColor.rgb);');
};

function load(k) {
  if (cache[k]) return cache[k];
  const m = META[k], n = m.verts, v = new DataView(buf, m.v[0], m.v[1]), g = new THREE.BufferGeometry(), c = new THREE.Color();
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3), jt = new Float32Array(n * 2), wt = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 16;
    for (let a = 0; a < 3; a++) { pos[i * 3 + a] = (v.getInt16(o + a * 2, true) / 32767) * m.r; nrm[i * 3 + a] = v.getInt8(o + 6 + a) / 127; }
    c.setRGB(v.getUint8(o + 9) / 255, v.getUint8(o + 10) / 255, v.getUint8(o + 11) / 255, THREE.SRGBColorSpace).multiplyScalar(1 + (v.getUint8(o + 12) / 255) * 2.2);
    c.toArray(col, i * 3); jt[i * 2] = v.getUint8(o + 13); jt[i * 2 + 1] = v.getUint8(o + 14); wt[i] = v.getUint8(o + 15) / 255;
  }
  for (const [name, arr, size] of [['position', pos, 3], ['normal', nrm, 3], ['color', col, 3], ['aJ', jt, 2], ['aW', wt, 1]]) g.setAttribute(name, new THREE.BufferAttribute(arr, size));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, m.i[0], m.i[1] / 2), 1));
  const tex = new THREE.DataTexture(new Uint16Array(buf, m.f[0], m.f[1] / 2), m.bones * 3, m.frames, THREE.RGBAFormat, THREE.HalfFloatType); tex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.08 }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  for (const [q, rim] of [[mat, true], [depth, false]]) { q.userData.bones = tex; q.onBeforeCompile = patch(rim); q.customProgramCacheKey = () => 'actor' + rim; }
  return (cache[k] = { g, mat, depth, clips: m.clips });
}

export class Actors extends THREE.InstancedMesh {
  constructor(kind, max) {
    const d = load(kind), g = new THREE.BufferGeometry(); g.index = d.g.index; for (const a in d.g.attributes) g.setAttribute(a, d.g.attributes[a]);
    const f = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aF', f);
    const u = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(-1), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aU', u);
    super(g, d.mat, max); this.customDepthMaterial = d.depth; this.frame = f; this.upperFrame = u; this.clips = d.clips; this.castShadow = true; this.frustumCulled = false;
  }
  length(clip) { return (this.clips[clip] || this.clips.move)[2]; }
  // Put copy i at time t (seconds) of a clip. Looping clips wrap, others hold their last pose.
  pose(i, clip, t) { this.frame.setXYZ(i, ...this.at(clip, t)); }
  // Give the upper body its own clip and turn it by `yaw`. No clip: it follows the legs again.
  upper(i, clip, t, yaw) { if (clip) this.upperFrame.setXYZW(i, ...this.at(clip, t), yaw); else if (this.upperFrame.getX(i) >= 0) this.upperFrame.setX(i, -1); else return; this.upperFrame.needsUpdate = true; }
  at(clip, t) {
    const [s, n, d, loop] = this.clips[clip] || this.clips.move; let p = (t / d) * (loop ? n : n - 1);
    if (loop) p = ((p % n) + n) % n; else p = Math.max(0, Math.min(n - 1, p));
    const a = Math.floor(p); return [s + a, s + (loop ? (a + 1) % n : Math.min(n - 1, a + 1)), p - a];
  }
  done(n) { this.count = n; this.instanceMatrix.needsUpdate = true; this.frame.needsUpdate = true; if (this.instanceColor) this.instanceColor.needsUpdate = true; }
}
// How tall each figure stands before the size in ENEMIES is applied, and how far one walk cycle carries it.
export const TALL = { husk: 1.55, imp: 1.45, gilded: 1.45, bone: 1.7, hex: 1.8, shaman: 1.85, ogre: 1.5, bell: 2.15, king: 1.75, garg: 1.35, brood: 1.15, spawn: 1.0 };
export const STRIDE = { husk: 1.25, imp: 2.5, gilded: 2.5, bone: 1.5, hex: 1.5, shaman: 1.5, ogre: 1.25, bell: 1.4, king: 1.5, brood: 0.95, spawn: 0.95 };
