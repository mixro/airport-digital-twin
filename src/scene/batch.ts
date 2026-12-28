import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export type Col = string | number;

/** Collects many simple shapes and joins them into one mesh, so that they cost one draw call. */
export class Batch {
  private list: THREE.BufferGeometry[] = [];
  /** UVs are in metres when `uv` is set, for tiled textures. */
  add(g: THREE.BufferGeometry, color: Col, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0): this {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    geo.applyMatrix4(_m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const n = geo.getAttribute('position').count, c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
    this.list.push(geo);
    return this;
  }
  /** Box from corner to corner. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: Col) {
    return this.add(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), color, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }
  cyl(x: number, y0: number, z: number, r: number, h: number, color: Col, r2 = r, seg = 20) { return this.add(new THREE.CylinderGeometry(r2, r, h, seg), color, x, y0 + h / 2, z); }
  /** Flat rectangle on the ground with UVs in metres. */
  rect(x0: number, z0: number, x1: number, z1: number, color: Col, y = 0) { return this.poly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], color, y); }
  /** Flat convex polygon with UVs in metres. */
  poly(p: [number, number][], color: Col, y = 0) {
    const pos: number[] = [], uv: number[] = [], nor: number[] = [];
    let area = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!; area += a[0] * b[1] - b[0] * a[1]; }
    const q = area > 0 ? [...p].reverse() : p;
    for (let i = 1; i + 1 < q.length; i++) for (const v of [q[0]!, q[i]!, q[i + 1]!]) { pos.push(v[0], y, v[1]); uv.push(v[0], v[1]); nor.push(0, 1, 0); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return this.add(g, color);
  }
  /** Ribbon of a given width along a line. */
  ribbon(p: [number, number][], w: number, color: Col, y = 0, round = true) {
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1]!, p[i]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * (w / 2), nz = ((b[0] - a[0]) / l) * (w / 2);
      this.poly([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]], color, y);
      if (round) this.disc(b[0], b[1], w / 2, color, y);
    }
    if (round && p[0]) this.disc(p[0][0], p[0][1], w / 2, color, y);
    return this;
  }
  disc(x: number, z: number, r: number, color: Col, y = 0, seg = 16) { return this.poly(Array.from({ length: seg }, (_, i) => [x + r * Math.cos((i / seg) * 2 * Math.PI), z + r * Math.sin((i / seg) * 2 * Math.PI)]), color, y); }
  get empty() { return this.list.length === 0; }
  geometry(): THREE.BufferGeometry {
    const g = this.list.length ? mergeGeometries(this.list, false)! : new THREE.BufferGeometry();
    for (const x of this.list) x.dispose();
    this.list = [];
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat: THREE.Material, o: { cast?: boolean; receive?: boolean; order?: number; name?: string } = {}): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true; m.renderOrder = o.order ?? 5; m.name = o.name ?? '';
    m.matrixAutoUpdate = false;
    return m;
  }
}
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose();
      x.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}
