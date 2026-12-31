import * as THREE from 'three';

type V = [number, number, number];
/** How the paint of a vertex is chosen: 0 = own colour, 1 = airline colour, 2 = airline accent, 3 = window that shines at night. */
export type Tag = 0 | 1 | 2 | 3;
const col = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

/** Builds one mesh from smooth tubes, wings and boxes. x = forward, y = up, z = right. */
export class Shape {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private g: number[] = [];
  private vert(v: V, n: V, color: string, tag: Tag) { col.set(color); this.p.push(...v); this.n.push(...n); this.c.push(col.r, col.g, col.b); this.g.push(tag); }
  tri(p: [V, V, V], color: string, tag: Tag = 0, normals?: [V, V, V]) {
    a.set(...p[0]); b.set(...p[1]).sub(a); c.set(...p[2]).sub(a); b.cross(c).normalize();
    const f: V = [b.x, b.y, b.z];
    for (let i = 0; i < 3; i++) this.vert(p[i]!, normals?.[i] ?? f, color, tag);
  }
  quad(p: [V, V, V, V], color: string, tag: Tag = 0) { this.tri([p[0], p[1], p[2]], color, tag); this.tri([p[0], p[2], p[3]], color, tag); return this; }
  /** Tube through rings: [x, centre height, half height, half width, slope of the ring]. `paint` gives the colour of a piece from its position on the ring. */
  tube(rings: ([number, number, number, number] | [number, number, number, number, number])[], z0: number, seg: number, paint: (x: number, up: number) => [string, Tag]) {
    const at = (r: (typeof rings)[number], k: number): V => { const t = (k / seg) * 2 * Math.PI; return [r[0] + Math.cos(t) * (r[4] ?? 0), r[1] + Math.cos(t) * r[2], z0 + Math.sin(t) * r[3]]; };
    const nor = (i: number, k: number): V => { const q = rings[Math.min(rings.length - 1, i + 1)]!, o = rings[Math.max(0, i - 1)]!, t = (k / seg) * 2 * Math.PI, slope = -((q[2] - o[2]) / ((q[0] - o[0]) || 1)); a.set(slope, Math.cos(t), Math.sin(t)).normalize(); return [a.x, a.y, a.z]; };
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < seg; k++) {
      const u = rings[i - 1]!, v = rings[i]!, p1 = at(u, k), p2 = at(u, k + 1), p3 = at(v, k + 1), p4 = at(v, k), n1 = nor(i - 1, k), n2 = nor(i - 1, k + 1), n3 = nor(i, k + 1), n4 = nor(i, k);
      const [color, tag] = paint((u[0] + v[0]) / 2, Math.cos(((k + 0.5) / seg) * 2 * Math.PI));
      // Rings run from the nose to the tail, so the order of the corners is reversed.
      this.tri([p1, p3, p2], color, tag, [n1, n3, n2]); this.tri([p1, p4, p3], color, tag, [n1, n4, n3]);
    }
    return this;
  }
  /** Tapered plate between a root and a tip: leading edge, chord and thickness. `up` turns it into a fin. */
  wing(root: { x: number; y: number; z: number; c: number; t: number }, tip: { x: number; y: number; z: number; c: number; t: number }, color: string, tag: Tag = 0, fin = false) {
    const sec = (s: typeof root): V[] => [[0, 0], [0.3, 0.5], [1, 0], [0.3, -0.5]].map(([u, w]): V => (fin ? [s.x - u! * s.c, s.y, s.z + w! * s.t] : [s.x - u! * s.c, s.y + w! * s.t, s.z]));
    const r = sec(root), q = sec(tip), flip = fin ? false : tip.z < root.z;
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (flip) this.quad([r[i]!, r[j]!, q[j]!, q[i]!], color, tag); else this.quad([r[i]!, q[i]!, q[j]!, r[j]!], color, tag); }
    if (flip || fin) this.quad([q[0]!, q[1]!, q[2]!, q[3]!], color, tag); else this.quad([q[3]!, q[2]!, q[1]!, q[0]!], color, tag);
    return this;
  }
  add(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, tag: Tag = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z);
    const P = g.getAttribute('position'), N = g.getAttribute('normal');
    for (let i = 0; i < P.count; i++) this.vert([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], color, tag);
    g.dispose(); geo.dispose();
    return this;
  }
  /** Box: centre x and z, bottom y. */
  box(x: number, y: number, z: number, l: number, h: number, w: number, color: string, tag: Tag = 0, rz = 0) { return this.add(new THREE.BoxGeometry(l, h, w), color, x, y + h / 2, z, tag, 0, 0, rz); }
  /** Wheel or drum with its axis across the vehicle. */
  wheel(x: number, y: number, z: number, r: number, w: number, color = '#16191b') { return this.add(new THREE.CylinderGeometry(r, r, w, 14), color, x, y, z, 0, Math.PI / 2); }
  /** Tank with its axis along the vehicle. */
  tank(x: number, y: number, z: number, r: number, l: number, color: string) { return this.add(new THREE.CylinderGeometry(r, r, l, 18), color, x, y, z, 0, 0, 0, Math.PI / 2); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aTag', new THREE.Float32BufferAttribute(this.g, 1));
    return g;
  }
}

/** Shared number for all lit windows. */
export const glow = { uGlow: { value: 0 } };
/** Material for painted objects: the airline colours come from the instance, the windows shine at night. */
export function painted(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.uniforms.uGlow = glow.uGlow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTag; attribute vec3 aTail; attribute vec3 aAccent; varying float vWin;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING\n if (aTag > 0.5 && aTag < 1.5) vColor.rgb = aTail; else if (aTag > 1.5 && aTag < 2.5) vColor.rgb = aAccent;\n#endif\n vWin = aTag > 2.5 ? 1.0 : 0.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWin; uniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vWin * uGlow * vec3(1.0, 0.8, 0.5);');
  };
  m.customProgramCacheKey = () => `${key}-painted`;
  return m;
}
/** Sends only the used part of a buffer to the graphics card. Full buffers cost time in every picture. */
export function part(a: THREE.BufferAttribute, n: number) { a.clearUpdateRanges(); if (n > 0) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
/** Instanced mesh with room for `n` objects and the two paint colours. */
export class Fleet {
  readonly mesh: THREE.InstancedMesh;
  private tail?: THREE.InstancedBufferAttribute; private accent?: THREE.InstancedBufferAttribute;
  count = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly max: number, paint = false, cast = true) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.frustumCulled = false; this.mesh.castShadow = cast; this.mesh.receiveShadow = true; this.mesh.count = 0;
    if (paint) { this.tail = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.accent = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); geo.setAttribute('aTail', this.tail); geo.setAttribute('aAccent', this.accent); }
  }
  begin() { this.count = 0; }
  put(m: THREE.Matrix4, tail?: THREE.Color, accent?: THREE.Color): number {
    if (this.count >= this.max) return -1;
    this.mesh.setMatrixAt(this.count, m);
    if (this.tail && tail && accent) { this.tail.setXYZ(this.count, tail.r, tail.g, tail.b); this.accent!.setXYZ(this.count, accent.r, accent.g, accent.b); }
    return this.count++;
  }
  color(i: number, k: THREE.Color) { if (i >= 0) this.mesh.setColorAt(i, k); }
  end() { this.mesh.count = this.count; this.mesh.visible = this.count > 0; for (const a of [this.mesh.instanceMatrix, this.tail, this.accent, this.mesh.instanceColor]) if (a) part(a, this.count); }
}
