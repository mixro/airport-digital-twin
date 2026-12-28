import type { Registry, Module } from '@/engine/context';
import type { Pack } from './define';
import { corePack } from './core';
import { structuresPack } from './structures';
import { PERMISSIONS } from './permissions';
import { weather } from '@/engine/systems/weather';
import { agl } from '@/engine/systems/agl';
import { traffic } from '@/engine/systems/traffic';
import { stands } from '@/engine/systems/stands';
import { pax } from '@/engine/systems/pax';
import { baggage } from '@/engine/systems/baggage';
import { trafficPack } from './traffic';
import { paxPack } from './passengers';
import { bagPack } from './baggage';
import { supply } from '@/engine/systems/supply';

export const PACKS: Pack[] = [corePack, structuresPack, trafficPack, paxPack, bagPack];
/** The order matters: supply first, then the systems that need it. */
export const MODULES: Module[] = [weather, supply, agl, traffic, stands, pax, baggage] as Module[];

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
