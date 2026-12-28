import * as THREE from 'three';
import { sprite } from './textures';
import { ENTRIES, RUNWAY, STANDS } from '@/seed/site';
import { makeRng } from '@/engine/rng';
import { floodlit } from './flood';
import { Batch } from './batch';
import { t } from '@/i18n';

/** Trees, wind socks, signs, fence, parked cars. */
export class Extras {
  readonly group = new THREE.Group();
  private socks: THREE.Object3D[] = [];
  private cars: THREE.InstancedMesh;
  private signs: THREE.MeshStandardMaterial;
  constructor() {
    const r = makeRng(21, 'trees'), spots: [number, number, number][] = [];
    const put = (x: number, z: number) => spots.push([x, z, r.range(0.7, 1.35)]);
    for (let x = -1550; x < 1550; x += 17) { put(x + r.range(-5, 5), 985 + r.range(-4, 14)); if (r.next() > 0.4) put(x + r.range(-8, 8), 1020 + r.range(0, 60)); }
    for (let i = 0; i < 260; i++) put(r.range(-3600, 3600), r.next() > 0.5 ? r.range(1090, 2600) : r.range(-2600, -480));
    for (const s of [-1, 1]) for (let z = 760; z < 910; z += 15) put(s * 185, z);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 4, 6).translate(0, 2, 0), new THREE.MeshStandardMaterial({ color: '#6b5440', roughness: 1 }), spots.length);
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.6, 1).scale(1, 0.85, 1).translate(0, 6, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), spots.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    spots.forEach(([x, z, s], i) => { m.makeRotationY(i).scale(new THREE.Vector3(s, s, s)).setPosition(x, 0, z); trunk.setMatrixAt(i, m); crown.setMatrixAt(i, m); crown.setColorAt(i, c.setHSL(0.25 + (i % 7) * 0.008, 0.32, 0.24 + (i % 5) * 0.022)); });
    trunk.castShadow = crown.castShadow = true;
    this.group.add(trunk, crown);

    // Cars
    const body = new Batch().box(-0.9, 0.35, -2.2, 0.9, 0.95, 2.2, '#fff').box(-0.8, 0.95, -1.2, 0.8, 1.5, 1.3, '#27343b').geometry();
    const bays: [number, number][] = []; for (let z = 768; z < 894; z += 16) for (let x = -157.6; x < 158; x += 2.7) for (const dz of [2.6, 7.4]) bays.push([x, z + dz]);
    const order = bays.map((b) => ({ b, k: r.next() })).sort((a, b) => a.k - b.k).map((x) => x.b);
    this.cars = new THREE.InstancedMesh(body, floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.3 })), order.length);
    const paint = ['#f0f0ee', '#c9ced1', '#8a9196', '#33393d', '#7c2f2a', '#2f4f78', '#b9b4a5', '#ffffff'];
    order.forEach(([x, z], i) => { m.makeRotationY(i % 3 === 0 ? Math.PI : 0).setPosition(x, 0, z); this.cars.setMatrixAt(i, m); this.cars.setColorAt(i, c.set(paint[i % paint.length]!)); });
    this.cars.castShadow = true; this.cars.count = Math.round(order.length * 0.55); this.group.add(this.cars);
    this.carBays = order.length;

    // Wind socks beside both landing zones
    const sockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), poles = new Batch();
    for (const x of [-1400, 1400]) {
      const b = new Batch(); for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.6 - i * 0.08, 0.52 - i * 0.08, 0.9, 12, 1, true), i % 2 ? '#ffffff' : '#e2571e', 0.45 + i * 0.9, 0, 0, 0, 0, Math.PI / 2);
      const o = new THREE.Mesh(b.geometry(), sockMat); o.position.set(x, 9, 95 * (x < 0 ? -1 : -1)); o.rotation.order = 'YZX'; this.group.add(o); this.socks.push(o);
      poles.cyl(x, 0, -95, 0.14, 9.2, '#f2f2f2', 0.1, 8);
    }
    // Fence around the site
    for (const z of [-420, 930]) for (let x = -2100; x < 2100; x += 30) if (z < 0 || (Math.abs(x) > 320 && Math.abs(x + 435) > 16 && Math.abs(x - 735) > 16)) { poles.box(x, 0, z - 0.05, x + 0.12, 2.6, z + 0.05, '#8c9598'); poles.box(x, 2.3, z - 0.03, x + 30, 2.4, z + 0.03, '#8c9598'); poles.box(x, 1.2, z - 0.03, x + 30, 1.26, z + 0.03, '#8c9598'); }
    this.group.add(poles.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })));

    // Signs from one texture: 4 columns by 16 rows
    const cells: { text: string; bg: string; fg: string }[] = [], cell = (text: string, bg: string, fg: string) => { cells.push({ text, bg, fg }); return cells.length - 1; };
    const quads: { i: number; x: number; y: number; z: number; w: number; h: number; ry: number }[] = [];
    for (const e of ENTRIES) { const i = cell(e.x < 0 ? '09-27' : '27-09', '#b3241c', '#ffffff'), k = cell(e.n, '#111111', '#f6c81f'); for (const s of [-1, 1]) { quads.push({ i, x: e.x + s * 21, y: 1.1, z: RUNWAY.hold + 1, w: 5, h: 1.5, ry: 0 }); quads.push({ i: k, x: e.x + s * 25, y: 1.1, z: RUNWAY.hold + 1, w: 2.4, h: 1.5, ry: 0 }); } }
    for (const [n, x, z] of [['A', -930, 200], ['A', -430, 200], ['A', 490, 200], ['A', 990, 200], ['B', -930, 262], ['B', -430, 262], ['B', 490, 262], ['B', 990, 262]] as const) quads.push({ i: cell(n, '#f6c81f', '#111111'), x, y: 1.1, z, w: 2.4, h: 1.5, ry: 0 });
    for (const s of STANDS) if (!s.cargo) quads.push({ i: cell(s.id, '#17333f', '#ffffff'), x: s.nose[0] + s.heading[0] * 8.6, y: s.contact ? 11.6 : 4, z: s.nose[1], w: 4.2, h: 2, ry: s.heading[0] > 0 ? -Math.PI / 2 : Math.PI / 2 });
    const COLS = 4, ROWS = Math.ceil(cells.length / COLS);
    const tex = sprite((g) => cells.forEach((q, i) => { const x = (i % COLS) * 128, y = Math.floor(i / COLS) * 64; g.fillStyle = q.bg; g.fillRect(x, y, 128, 64); g.fillStyle = q.fg; g.font = `bold ${q.text.length > 3 ? 40 : 52}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q.text, x + 64, y + 35); }), COLS * 128, ROWS * 64);
    const parts = new Batch();
    for (const q of quads) { const p = new THREE.PlaneGeometry(q.w, q.h), uv = p.getAttribute('uv') as THREE.BufferAttribute; for (let k = 0; k < 4; k++) uv.setXY(k, ((q.i % COLS) + 0.01 + uv.getX(k) * 0.98) / COLS, 1 - (Math.floor(q.i / COLS) + 0.02 + (1 - uv.getY(k)) * 0.96) / ROWS); parts.add(p, '#fff', q.x, q.y, q.z, q.ry); }
    this.signs = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#fff', emissiveIntensity: 0, roughness: 0.6 });
    const sm = parts.mesh(this.signs, { cast: false }); sm.geometry.deleteAttribute('color'); this.group.add(sm);
    const backs = new THREE.Mesh(sm.geometry, new THREE.MeshStandardMaterial({ color: '#59646a', roughness: 0.7, side: THREE.BackSide })); backs.matrixAutoUpdate = false; this.group.add(backs); // the rear of a sign is plain
    // Name of the airport above the main entrance
    const nameTex = sprite((g) => { g.clearRect(0, 0, 2048, 128); g.fillStyle = '#ffffff'; g.font = '600 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t('sign.airport'), 1024, 68, 2020); }, 2048, 128);
    this.nameMat = new THREE.MeshStandardMaterial({ map: nameTex, transparent: true, emissive: '#fff', emissiveMap: nameTex, emissiveIntensity: 0.25, side: THREE.DoubleSide, alphaTest: 0.2, color: '#f7fbfc' });
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(96, 6), this.nameMat); nm.position.set(0, 23.6, 690.6); this.front.add(nm);
    const back = new THREE.Mesh(new THREE.BoxGeometry(102, 7, 0.5), new THREE.MeshStandardMaterial({ color: '#1f5666', roughness: 0.6 })); back.position.set(0, 23.8, 690.2); this.front.add(back); this.group.add(this.front);
  }
  /** The sign on the roof edge. It is hidden when a level is open. */
  readonly front = new THREE.Group();
  private nameMat: THREE.MeshStandardMaterial;
  private carBays: number;
  update(wind: { dir: number; kt: number }, night: number, carShare: number, time: number) {
    for (const o of this.socks) { o.rotation.y = -(((wind.dir + 180 - 90) * Math.PI) / 180) + Math.sin(time * 1.7) * 0.05; o.rotation.z = -Math.max(0.04, 1.35 - (wind.kt / 15) * 1.35) + Math.sin(time * 3.1) * 0.04; }
    this.signs.emissiveIntensity = 0.75 * night; this.nameMat.emissiveIntensity = 0.25 + night * 0.9;
    this.cars.count = Math.round(this.carBays * Math.min(1, Math.max(0, carShare)));
  }
}
