import { useMemo, useState, type ComponentType } from 'react';
import { REGISTRY } from '@/seed/registry';
import { send, useTwin } from '@/twin/store';
import { has, t } from '@/i18n';
import type { Args, AssetDef } from '@/engine/types';
import { AlarmList, useAlarms } from './alarms';
import { fmt, nameOf, pointText, PointList, Status, type Tone } from './ui';
import { Spark } from './chart';
import { useTrend } from './useTrend';

/** Extra panel parts that a system adds for its kinds of equipment. */
export const ASSET_PANELS: Record<string, ComponentType<{ asset: AssetDef }>> = {};
/** Panel parts for every kind of equipment, for example the job order. */
export const ASSET_EXTRA: ComponentType<{ asset: AssetDef }>[] = [];
/** Panels for moving objects, by the start of the ID, for example AC- for aircraft. */
export const ITEM_PANELS: Record<string, ComponentType<{ id: string }>> = {};

const dependants = new Map<string, string[]>();
for (const a of REGISTRY.assets.values()) for (const p of [a.feed, ...(a.up ?? [])]) if (p) dependants.set(p, [...(dependants.get(p) ?? []), a.id]);
export const dependsOn = (id: string) => dependants.get(id) ?? [];
/** The electrical path from an asset up to the source. */
export function supplyPath(id: string): string[] { const out = [id]; let a = REGISTRY.assets.get(id); while (a?.feed && !out.includes(a.feed)) { out.push(a.feed); a = REGISTRY.assets.get(a.feed); } return out; }

export function AssetLink({ id }: { id: string }) {
  const select = useTwin((s) => s.select);
  return <button className="min-h-6 text-left text-accent underline underline-offset-2" onClick={() => select(id)}>{nameOf(id)}</button>;
}
export function useAssetState(id: string): { tone: Tone; text: string } {
  const alarms = useAlarms().filter((a) => a.active && a.asset === id);
  const a = REGISTRY.assets.get(id);
  const own = useTwin((s) => s.snap?.supply[id]), feed = useTwin((s) => (a?.feed ? s.snap?.supply[a.feed] : undefined));
  const dead = own ? !own.on : feed ? !feed.on : false;
  if (dead) return { tone: 'off', text: t('sel.noPower') };
  if (alarms.length) return { tone: alarms.some((x) => x.prio === 1) ? 'crit' : 'warn', text: t('sel.alarm') };
  return { tone: 'ok', text: t('sel.normal') };
}
/** `only` marks a control that has a setpoint and no output of its own. */
export interface CtlSpec { min?: number; max?: number; step?: number; unit?: string; only?: boolean }
/** Range and unit of a control. Percent is the default. */
export const CTL_SPEC: Record<string, (asset: string) => CtlSpec> = { step: () => ({ max: 5, unit: '' }) };
export const ctlSpec = (id: string) => { const i = id.lastIndexOf('.'); return CTL_SPEC[id.slice(i + 1)]?.(id.slice(0, i)) ?? {}; };
/** Auto and Manual control of one output. */
export function Faceplate({ id, min = 0, max = 100, step = 1, unit = '%', only }: { id: string } & CtlSpec) {
  const c = useTwin((s) => s.snap?.ctl[id]);
  if (!c) return null;
  const name = id.split('.').pop()!;
  const row = (label: string, value: number, cmd: string, disabled: boolean, mn: number, mx: number, u: string) => (
    <label className="flex flex-wrap items-center gap-2 text-sm"><span className="w-20 text-muted">{label}</span>
      <input type="range" className="min-w-24 flex-1" min={mn} max={mx} step={step} disabled={disabled} value={value} onChange={(e) => void send(cmd, id, { value: Number(e.target.value) })} /><b className="w-16 text-right">{fmt(value, step < 1 ? 1 : 0)}{u && ` ${u}`}</b></label>
  );
  const spMax = c.sp === undefined ? 0 : only ? max : Math.max(100, Math.ceil(c.sp / 50) * 50);
  return (
    <div className="rounded border border-line p-2">
      <div className="mb-1 flex flex-wrap items-center gap-2"><b className="mr-auto text-sm">{has(`ctlname.${name}`) ? t(`ctlname.${name}`) : name}</b>
        {!only && (['auto', 'manual'] as const).map((m) => <button key={m} className={`btn text-sm ${c.mode === m ? 'btn-on' : ''}`} aria-pressed={c.mode === m} onClick={() => void send('ctl.mode', id, { mode: m })}>{t(`c.${m}`)}</button>)}</div>
      {c.sp !== undefined && row(t('c.setpoint'), c.sp, 'ctl.sp', false, only ? min : 0, spMax, only ? unit : '')}
      {!only && row(t('c.output'), c.out, 'ctl.out', c.mode === 'auto', min, max, unit)}
    </div>
  );
}
export function CmdButton({ type, target, args, children, disabled }: { type: string; target?: string; args?: Args; children: React.ReactNode; disabled?: boolean }) {
  return <button className="btn text-sm" disabled={disabled} onClick={() => void send(type, target, args)}>{children}</button>;
}

/** Everything the twin knows about one asset. The 3D view and the diagrams use the same panel. */
export function AssetPanel({ id, onPath, path }: { id: string; onPath?: (ids: string[]) => void; path?: boolean }) {
  const a = REGISTRY.assets.get(id);
  const state = useAssetState(id);
  const pts = useMemo(() => [...REGISTRY.points.values()].filter((p) => p.asset === id), [id]);
  const trend = pts.find((p) => p.trend);
  const hist = useTrend(trend ? [trend.id] : [], 3);
  const ctl = useTwin((s) => s.snap?.ctl);
  const alarms = useAlarms().filter((x) => x.asset === id);
  const live = useTwin((s) => (trend ? s.snap?.points[trend.id] : undefined));
  const [all, setAll] = useState(false);
  if (!a) { const P = ITEM_PANELS[id.split('-')[0]!]; return P ? <P id={id} /> : <p className="text-muted">{id}</p>; }
  const ctls = Object.keys(ctl ?? {}).filter((c) => c.startsWith(`${id}.`)), feeds = dependsOn(id), Extra = ASSET_PANELS[a.kind];
  const h3 = 'mt-3 mb-1 text-sm font-semibold text-muted';
  return (
    <div className="text-sm" data-asset={id}>
      <p className="mb-2">{t(`about.${a.kind}`)}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><Status tone={state.tone}>{state.text}</Status><span className="text-muted">{a.id}</span><span className="text-muted">{t(`system.${a.system}`)}</span></div>
      {pts.length > 0 && <><h3 className={h3}>{t('sel.values')}</h3><PointList ids={pts.map((p) => p.id)} /></>}
      {trend && (hist[trend.id]?.v.length ?? 0) > 2 && <div className="mt-1 flex items-center gap-2"><Spark v={hist[trend.id]!.v} /><span className="text-xs text-muted">{t(`point.${trend.name}`)}, {pointText(trend.id, live)}</span></div>}
      {Extra && <div className="mt-3"><Extra asset={a} /></div>}
      {ASSET_EXTRA.map((X, i) => <X key={i} asset={a} />)}
      {ctls.length > 0 && <><h3 className={h3}>{t('sel.controls')}</h3><div className="space-y-2">{ctls.map((c) => <Faceplate key={c} id={c} {...ctlSpec(c)} />)}</div></>}
      {alarms.length > 0 && <><h3 className={h3}>{t('sel.alarms')}</h3><AlarmList group={false} search={a.id} /></>}
      {(a.feed || a.up?.length) && <><h3 className={h3}>{t('sel.fedBy')}</h3><ul className="flex flex-wrap gap-x-3 gap-y-1">{[a.feed, ...(a.up ?? [])].filter((x) => x !== undefined).map((x) => <li key={x}><AssetLink id={x} /></li>)}</ul>
        {onPath && a.feed && <button className="btn mt-2 text-sm" aria-pressed={path} onClick={() => onPath(path ? [] : supplyPath(id))}>{t(path ? 'sel.hidePath' : 'sel.path')}</button>}</>}
      {feeds.length > 0 && <><h3 className={h3}>{t('sel.feeds')}</h3><ul className="flex flex-wrap gap-x-3 gap-y-1">{feeds.slice(0, all ? 400 : 8).map((x) => <li key={x}><AssetLink id={x} /></li>)}{!all && feeds.length > 8 && <li><button className="underline" onClick={() => setAll(true)}>{t('sel.more', { n: feeds.length - 8 })}</button></li>}</ul></>}
    </div>
  );
}
