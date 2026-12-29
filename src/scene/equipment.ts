import * as THREE from 'three';
import type { AssetDef } from '@/engine/types';
import { REGISTRY } from '@/seed/registry';
import { LEVELS, type Level } from '@/seed/site';
import { floodlit } from './flood';
import type { Frame, SceneLayer } from './world';

/** Kinds that another part of the scene draws in detail. */
export const DRAWN = new Set(['truckdock', 'cargoscan', 'buildup', 'coldstore', 'cargorack', 'etv', 'accessroad', 'kerb', 'barrier', 'taxirank', 'busstop', 'workshop', 'partstore', 'chiller', 'chwpump', 'cwpump', 'coolingtower', 'airzone', 'ahu', 'crac', 'waterintake', 'watertank', 'boosterpump', 'hotwater', 'sewagestation', 'sewagepump', 'treatment', 'blower', 'reusetank', 'aircraftwaste', 'compactor', 'lift', 'escalator', 'movingwalk', 'server', 'storage', 'coreswitch', 'program', 'timeserver', 'wifi', 'telephone', 'seczone', 'secdoor', 'fence', 'vehiclegate', 'camera', 'lightzone', 'vehiclecharger', 'luxsensor', 'cable', 'fuelfarm', 'fuelpump', 'fuelfilter', 'fuelbay', 'hydrantpipe', 'fuelvalve', 'pit', 'drainsump', 'drainpump', 'oilseparator', 'outletgate', 'firezone', 'firetank', 'rescuetruck', 'rescuecommand', 'firecrew', 'localizer', 'glidepath', 'rvr', 'surfaceradar', 'dme', 'taxiway', 'terminal', 'pier', 'room', 'runway', 'energycentre', 'cargoterminal', 'hangar', 'firestation', 'waterplant', 'aflsub', 'carpark', 'pond', 'solar', 'gsepark', 'stand', 'remotestand', 'cargostand', 'tower', 'fueltank', 'wxstation', 'checkin', 'kiosks', 'security', 'seclane', 'transfer', 'passport', 'customs', 'fids', 'gate', 'bagcollector', 'bagtrunk', 'bagxray', 'bagreview', 'baginspect', 'bagsorter', 'bagcoding', 'bagstore', 'bagmakeup', 'bagtransferin', 'bagcarousel']);
const COLOR: Record<string, string> = { electrical: '#6f8d9e', agl: '#c9a64a', hvac: '#7fb0b8', water: '#4f86b8', fire: '#b8493c', rescue: '#c0432f', it: '#5b5f86', security: '#8b7aa8', fuel: '#c8a03c', baggage: '#5d6a70', lifts: '#8297a0', core: '#7d8a90', stands: '#d0a634', energy: '#6fa06c', navaids: '#d8522f', cargo: '#8c7355' };

/** Plain cabinets, pumps and boxes for all equipment. One draw call; the colour shows the state. */
export function equipmentLayer(): SceneLayer {
  const list = [...REGISTRY.assets.values()].filter((a) => a.size && !DRAWN.has(a.kind));
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mesh = new THREE.InstancedMesh(geo, floodlit(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 })), Math.max(1, list.length));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  const m = new THREE.Matrix4(), c = new THREE.Color();
  let key = '', at = 0;
  const shown = (a: AssetDef, f: Frame) => {
    const l = a.level ?? 'EXT';
    if (f.view === 'xray' || f.view === 'under' || l === 'EXT') return true;
    if (l === 'UG') return false;
    if (l === 'RF') return f.view !== 'inside';
    if (f.inner && f.view !== 'inside' && f.view !== 'walk') return true;
    return f.view === 'inside' ? f.level === l : f.view === 'walk' && LEVELS[l as Level] !== undefined;
  };
  return {
    group: mesh,
    update(f) {
      const k = `${f.view}/${f.level}/${f.inner}`;
      if (k !== key) { key = k; list.forEach((a, i) => { const s = shown(a, f) ? a.size! : [0, 0, 0]; m.makeScale(s[0]!, s[1]!, s[2]!).setPosition(...a.pos); mesh.setMatrixAt(i, m); }); mesh.instanceMatrix.needsUpdate = true; at = 0; }
      if (performance.now() - at < 500) return;
      at = performance.now();
      const bad = new Map(f.snap.alarms.filter((a) => a.active).map((a) => [a.asset, a.prio]));
      list.forEach((a, i) => { const p = f.show.status ? bad.get(a.id) : undefined, dead = f.snap.supply[a.id]?.on === false; c.set(dead ? '#2c3133' : p === 1 ? '#ff4a3d' : p ? '#ffb02e' : COLOR[a.system] ?? '#7d8a90'); mesh.setColorAt(i, c); });
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}
