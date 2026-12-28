import * as THREE from 'three';
import { CIRCUITS, LAMPS } from '@/seed/airfield';

const COLORS: Record<string, [number, number, number]> = { w: [1, 0.95, 0.85], y: [1, 0.75, 0.2], r: [1, 0.12, 0.08], g: [0.1, 1, 0.45], b: [0.15, 0.35, 1], p: [1, 1, 1] };

/** All airfield lamps in one draw call. The brightness of each circuit comes from its real current. */
export class AirfieldLamps {
  readonly points: THREE.Points;
  private mat: THREE.ShaderMaterial;
  readonly level = new Float32Array(32);
  private bars: THREE.BufferAttribute;
  constructor() {
    const n = LAMPS.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), info = new Float32Array(n * 4), on = new Float32Array(n).fill(1);
    LAMPS.forEach((l, i) => { pos.set([l.x, l.y, l.z], i * 3); col.set(COLORS[l.c]!, i * 3); info.set([l.circuit, l.dir, l.angle ?? 0, (i * 7919) % 1000 / 1000], i * 4); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('info', new THREE.BufferAttribute(info, 4));
    this.bars = new THREE.BufferAttribute(on, 1); g.setAttribute('lit', this.bars);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uLevel: { value: this.level }, uVis: { value: 15000 }, uDay: { value: 1 }, uPx: { value: 900 }, uFail: { value: new Float32Array(32) } },
      vertexShader: `
        uniform float uLevel[32]; uniform float uFail[32]; uniform float uVis, uDay, uPx; attribute vec3 color; attribute vec4 info; attribute float lit; varying vec3 vC; varying float vA;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.0); float d = -mv.z; vec3 toCam = cameraPosition - position; float len = length(toCam);
          int c = int(info.x + 0.5); float b = uLevel[c] * lit; if (info.w < uFail[c]) b = 0.0;
          float face = info.y == 0.0 ? 1.0 : smoothstep(-0.05, 0.35, -info.y * toCam.x / len);
          vC = color;
          if (info.z > 0.0) { float el = degrees(asin(clamp(toCam.y / len, -1.0, 1.0))); vC = el > info.z ? vec3(1.0,0.97,0.92) : vec3(1.0,0.1,0.06); b *= 1.6; }
          float ext = exp(-3.0 * len / max(uVis * (1.4 + 1.8 * (1.0 - uDay)), 50.0) * 0.6);
          float strength = pow(b, 0.32) * face * ext;
          vA = strength * mix(1.7, 1.0, uDay);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = strength < 0.01 ? 0.0 : clamp(uPx * 1.7 / d, mix(6.5, 3.0, uDay), 46.0) * (0.55 + 0.75 * strength);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vA;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        void main(){ 
          #include <logdepthbuf_fragment>
          float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float core = smoothstep(0.42, 0.0, r), halo = pow(1.0 - r, 2.5); gl_FragColor = vec4(mix(vC, vec3(1.0), core * 0.55) * (core + halo * 0.6), 1.0) * vA; }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 30;
  }
  set(levels: Record<string, { light: number; failed: number }>, vis: number, day: number, px: number, bars?: Record<string, boolean>) {
    const u = this.mat.uniforms;
    CIRCUITS.forEach((c, i) => { this.level[i] = levels[c.id]?.light ?? 0; (u.uFail!.value as Float32Array)[i] = levels[c.id]?.failed ?? 0; });
    u.uVis!.value = vis; u.uDay!.value = day; u.uPx!.value = px;
    if (bars) { let change = false; LAMPS.forEach((l, i) => { if (l.bar) { const v = bars[l.bar] === false ? 0 : 1; if (this.bars.array[i] !== v) { this.bars.array[i] = v; change = true; } } }); if (change) this.bars.needsUpdate = true; }
  }
}
