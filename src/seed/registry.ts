import type { Registry } from '@/engine/context';
import type { Pack } from './define';
import { corePack } from './core';
import { structuresPack } from './structures';
import { PERMISSIONS } from './permissions';
import { trafficPack } from './traffic';
import { paxPack } from './passengers';
import { navPack } from './navaids';
import { bagPack } from './baggage';
import { powerPack } from './power';
import { fuelPack } from './fuel';
import { waterPack } from './water';
import { firePack } from './fire';
import { rescuePack } from './rescue';
import { hvacPack } from './hvac';
import { utilityPack } from './utility';
import { liftPack } from './lifts';
import { itPack } from './it';
import { securityPack } from './security';
import { energyPack } from './energy';
import { cargoPack } from './cargo';
import { landsidePack } from './landside';
import { maintPack } from './maint';

export const PACKS: Pack[] = [corePack, powerPack, structuresPack, trafficPack, paxPack, bagPack, navPack, fuelPack, waterPack, firePack, rescuePack, hvacPack, utilityPack, liftPack, itPack, securityPack, energyPack, cargoPack, landsidePack, maintPack];

function unique<T>(what: string, list: T[], key: (x: T) => string): Map<string, T> {
  const m = new Map<string, T>();
  for (const x of list) { const k = key(x); if (m.has(k)) throw new Error(`Duplicate ${what} ${k}`); m.set(k, x); }
  return m;
}
export const REGISTRY: Registry = {
  assets: unique('asset', PACKS.flatMap((p) => p.assets), (a) => a.id),
  points: unique('point', PACKS.flatMap((p) => p.points), (p) => p.id),
  alarms: unique('alarm', PACKS.flatMap((p) => p.alarms), (a) => a.code),
  faults: unique('fault', PACKS.flatMap((p) => p.faults), (f) => f.type),
  permissions: PERMISSIONS,
};
