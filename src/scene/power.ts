import * as THREE from 'three';
import type { SupplyView } from '@/engine/systems/supply';
import { Batch } from './batch';
import { floodlit } from './flood';
import { Glows } from './traffic';
import type { SceneLayer } from './world';

type XZ = [number, number];
/** Ways of the 11 kV ring and the two grid feeders under the ground. */
export const CABLE_WAY: Record<string, XZ[]> = {
  'GF-1': [[249, 1080], [249, 612]], 'GF-2': [[266, 1080], [266, 612]],
  'RC-1': [[248, 652], [248, 712], [-140, 712], [-140, 664]], 'RC-2': [[-144, 664], [-144, 702], [-485, 702], [-485, 656]], 'RC-3': [[-488, 652], [-560, 652], [-560, 545], [-1010, 545], [-1010, 434]],
  'RC-4': [[-1013, 432], [-1060, 432], [-1060, 940], [600, 940], [600, 497], [626, 497]], 'RC-5': [[630, 497], [630, 530], [480, 530], [480, 625], [270, 625], [270, 648]],
};
const COLOR = { grid: '#4aa3ff', gen: '#ffb42e', none: '#69767d' };
const STACKS: XZ[] = [[250, 688], [259, 688], [268, 688]];

/** Underground cables in the colour of their source, and the exhaust of the generators. */
export function powerLayer(): SceneLayer {
  const group = new THREE.Group(), segs = Object.entries(CABLE_WAY).flatMap(([id, p]) => p.slice(1).map((b, i) => ({ id, a: p[i]!, b })));
  const mat = new THREE.MeshBasicMaterial({ transparent: true, fog: false }), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, segs.length), m = new THREE.Matrix4(), c = new THREE.Color();
  segs.forEach((s, i) => { const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), w = 5; m.makeRotationY(-Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0])).scale(new THREE.Vector3(l + w, 0.8, w)).setPosition((s.a[0] + s.b[0]) / 2, -1.2, (s.a[1] + s.b[1]) / 2); mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); });
  mesh.frustumCulled = false; mesh.renderOrder = 40; group.add(mesh);
  const b = new Batch(); for (const [x, z] of STACKS) b.cyl(x, 12, z, 0.45, 4.2, '#59646a').cyl(x, 16.2, z, 0.6, 0.4, '#3b4448');
  group.add(b.mesh(floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }))));
  const smoke = new Glows(90, false); group.add(smoke.points);
  return {
    group, overlay: 'power',
    update(f) {
      const s = f.snap.mods.supply as SupplyView | undefined, deep = f.view === 'under' || f.view === 'xray';
      mesh.visible = !!s && (deep || !!f.show.power); if (!s) return;
      if (mesh.visible) { mat.depthTest = !f.show.power && !deep; segs.forEach((q, i) => { const r = s.live[q.id]?.root; mesh.setColorAt(i, c.set(!r ? COLOR.none : r.startsWith('GEN') ? COLOR.gen : COLOR.grid)); }); mesh.instanceColor!.needsUpdate = true; }
      smoke.begin();
      const wx = f.snap.mods.weather as { windDir: number; windKt: number }, a = (wx.windDir * Math.PI) / 180, vx = -Math.sin(a) * wx.windKt * 0.35, vz = Math.cos(a) * wx.windKt * 0.35;
      if (!(f.view === 'under' || f.view === 'inside')) STACKS.forEach(([x, z], i) => {
        const G = s.gen[`GEN-${i + 1}`]!; if (G.st !== 'run' && G.st !== 'cool' && G.st !== 'start') return;
        const dense = G.st === 'start' ? 0.55 : 0.16 + 0.14 * (G.kw / 2000);
        for (let k = 0; k < 24; k++) { const age = (((f.t * 0.9 + k * 0.25 + i * 0.1) % 6) + 6) % 6; smoke.put(null, x + vx * age, 16.8 + age * (3.2 - age * 0.2), z + vz * age, 0.34, 0.35, 0.36, dense * (1 - age / 6), 1.4 + age * 1.9); }
      });
      smoke.end(innerHeight * 1.2);
    },
  };
}
