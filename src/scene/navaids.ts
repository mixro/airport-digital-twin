import * as THREE from 'three';
import type { NavState } from '@/engine/systems/navaids';
import { NAV } from '@/seed/navaids';
import { GLIDE, RUNWAY } from '@/seed/site';
import { Batch } from './batch';
import { floodlit } from './flood';
import type { SceneLayer } from './world';

const LEN = 9000, W = Math.tan((2.5 * Math.PI) / 180), V = (0.35 * Math.PI) / 180;
/** The space where both signals say "correct": 2.5 degrees to each side and 0.35 degrees up and down. */
function beam(dir: 1 | -1): THREE.BufferGeometry {
  const x0 = -dir * (RUNWAY.half - 300), at = (d: number, z: number, a: number): number[] => [x0 - dir * d, Math.max(0.5, d * Math.tan(a)), z * d * W];
  const N = 6, pos: number[] = [], quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < N; i++) { const p = (LEN * i) / N, q = (LEN * (i + 1)) / N, lo = GLIDE - V, hi = GLIDE + V; quad(at(p, -1, hi), at(q, -1, hi), at(q, 1, hi), at(p, 1, hi)); quad(at(p, -1, lo), at(q, -1, lo), at(q, 1, lo), at(p, 1, lo)); for (const z of [-1, 1]) quad(at(p, z, lo), at(q, z, lo), at(q, z, hi), at(p, z, hi)); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}
/** Antennas of the landing system, the visual range sensors, the surface radar, and the beams as an overlay. */
export function navLayer(): SceneLayer {
  const group = new THREE.Group(), b = new Batch(), RED = '#d8562f', WH = '#e9ecec', ST = '#8d999e';
  for (const n of NAV) {
    const [x, y, z] = n.pos;
    if (n.kind === 'localizer') { for (let i = 0; i < 14; i++) { const q = z - 15 + (i * 30) / 13; b.box(x - 0.06, 0, q - 0.06, x + 0.06, 2.6, q + 0.06, ST).box(x - 0.9, 2.2, q - 0.05, x + 0.9, 2.45, q + 0.05, i % 2 ? RED : WH).box(x - 0.7, 2.9, q - 0.04, x + 0.7, 3, q + 0.04, RED).box(x - 0.05, 2.4, q - 0.05, x + 0.05, 3, q + 0.05, ST); } b.box(x + 5, 0, z + 20, x + 9, 2.7, z + 23, WH); }
    else if (n.kind === 'glidepath') { for (let k = 0; k < 7; k++) b.box(x - 0.3, k * 2, z - 0.3, x + 0.3, k * 2 + 2, z + 0.3, k % 2 ? WH : RED); for (const h of [4, 8, 12]) b.box(x - 0.8, h, z + 0.3, x + 0.8, h + 0.6, z + 1.1, WH); b.box(x - 5, 0, z - 6, x - 1, 2.7, z - 3, WH); }
    else if (n.kind === 'rvr') for (const s of [-1.3, 1.3]) b.cyl(x + s, 0, z, 0.09, 2.3, ST).box(x + s - 0.2, 2.2, z - 0.2, x + s + 0.2, 2.7, z + 0.4, RED);
    else if (n.kind === 'dme') b.cyl(x, 0, z, 0.12, 7, ST).cyl(x, 7, z, 0.18, 1.2, RED);
    else if (n.kind === 'surfaceradar') b.cyl(x, y, z, 0.7, 1.2, ST);
  }
  const mat = floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); group.add(b.mesh(mat));
  const smr = NAV.find((n) => n.kind === 'surfaceradar')!, dish = new THREE.Mesh(new Batch().box(-2.6, 0, -0.18, 2.6, 0.7, 0.18, WH).geometry(), mat); dish.position.set(smr.pos[0], smr.pos[1] + 1.4, smr.pos[2]); group.add(dish);
  const beams = ([['09', 1], ['27', -1]] as const).map(([rw, d]) => { const m = new THREE.Mesh(beam(d), new THREE.MeshBasicMaterial({ color: '#46d98a', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; m.renderOrder = 28; group.add(m); return { rw, m }; });
  return {
    group, overlay: 'beams',
    update(f) {
      const n = f.snap.mods.navaids as NavState | undefined; if (!n) return;
      if (n.u['SMR-1']!.ok && f.snap.speed > 0) dish.rotation.y -= f.dt * 6;
      for (const { rw, m } of beams) { const L = n.u[`LOC-${rw}`]!, G = n.u[`GP-${rw}`]!; m.visible = !!f.show.beams && L.ok && G.ok; (m.material as THREE.MeshBasicMaterial).color.set(Math.abs(L.dev) > 8 || Math.abs(G.dev) > 8 ? '#ff9a2e' : '#46d98a'); }
    },
  };
}
