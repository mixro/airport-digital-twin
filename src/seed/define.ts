import type { AssetDef, PointDef, PointType, Source } from '@/engine/types';
import type { AlarmDef, FaultDef, Module } from '@/engine/context';

/** One file per system exports a pack. The registry joins all packs. */
export interface Pack {
  assets: AssetDef[];
  points: PointDef[];
  alarms: AlarmDef[];
  faults: FaultDef[];
}
export type { Module };

type PointOpt = Partial<Pick<PointDef, 'trend' | 'digits' | 'tech' | 'source'>> & { type?: PointType };
export function pt(asset: string, name: string, unit: string, o: PointOpt = {}): PointDef {
  const source: Source = o.source ?? 'simulated';
  return { id: `${asset}.${name}`, asset, name, unit, type: o.type ?? (source === 'calculated' ? 'AV' : 'AI'), source, trend: o.trend ?? false, digits: o.digits ?? 1, tech: o.tech ?? 1 };
}
