import { useState } from 'react';
import type { Incident, RescueState } from '@/engine/systems/rescue';
import type { TrafficState } from '@/engine/systems/traffic';
import { poseAt } from '@/engine/motion';
import type { AssetDef } from '@/engine/types';
import { hms } from '@/engine/time';
import { RESPONSE, UNITS } from '@/seed/rescue';
import { FZONE } from '@/seed/fire';
import { BUILDINGS, RUNWAY, STAND, STANDS, TAXI_EDGES, TAXI_NODE } from '@/seed/site';
import { send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { usePhone } from '../phone';
import { ASSET_PANELS, CmdButton } from './asset';
import { useWidth } from './chart';
import { Diagram } from './diagram';
import { Pick } from './system';
import { fmt, nameOf, Status, type Tone } from './ui';

export const useRescue = () => useMod<RescueState>('rescue');
const placeXZ = (p: string): [number, number] => { if (p.startsWith('R:')) return [Number(p.slice(2)), 0]; const S = STAND.get(p); if (S) return [S.nose[0] - S.heading[0] * 25, S.nose[1] - S.heading[1] * 25]; const z = FZONE.get(p); return z ? [(z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2] : p === 'FUEL' ? [-930, 480] : [0, -72]; };
export const placeName = (p: string) => (p.startsWith('R:') || p === 'STBY' ? nameOf('RWY-1') : STAND.has(p) ? nameOf(`STAND-${p}`) : p === 'FUEL' ? nameOf('FUEL-1') : nameOf(p));
export type UnitKey = 'out' | 'wait' | 'drive' | 'back' | 'turnout' | 'scene' | 'refill' | 'station';
export function unitState(s: RescueState, id: string, out: boolean): { key: UnitKey; tone: Tone } {
  const u = s.u[id]!, d = UNITS.find((x) => x.id === id)!;
  if (u.m) return u.m.v < 0.2 ? { key: 'wait', tone: 'warn' } : u.m.p.split('|')[3] === 'ST' ? { key: 'back', tone: 'info' } : { key: 'drive', tone: 'info' };
  if (out) return { key: 'out', tone: 'off' };
  return u.go ? { key: 'turnout', tone: 'info' } : u.at !== 'ST' ? { key: 'scene', tone: 'info' } : u.water < d.water * 0.9 ? { key: 'refill', tone: 'warn' } : { key: 'station', tone: 'ok' };
}
const isOut = (id: string) => (s: ReturnType<typeof useTwin.getState>) => !!s.snap?.faults.some((f) => f.active && f.target === id && f.type === 'rff_out');
/** Runway, stands and the four vehicles. */
export function RescueMap() {
  const s = useRescue(), tr = useMod<TrafficState>('traffic'), now = useTwin((x) => x.snap?.t ?? 0), sel = useTwin((x) => x.selected), faults = useTwin((x) => x.snap!.faults), [box, w] = useWidth<HTMLDivElement>(), zoom = usePhone() ? 2 : 1, px = w * zoom; if (!s || !tr) return null;
  const W = 3900, H = 1010, fs = Math.min(100, (W / px) * 13), k = Math.min(3.2, Math.max(1.2, W / px / 3));
  return (
    <div ref={box}><Diagram w={W} h={H} label={t('re.map')} height={460} start={zoom} middle><g transform="translate(1950 300)">
      <rect x={-RUNWAY.half} y={-22} width={RUNWAY.length} height={45} fill="var(--off)" opacity={0.55} stroke={tr.rwy.closedBy ? 'var(--crit)' : undefined} strokeWidth={14} />
      {TAXI_EDGES.map((e) => { const a = TAXI_NODE.get(e.a)!, b = TAXI_NODE.get(e.b)!; return <line key={e.id} x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke="var(--line)" strokeWidth={13} />; })}
      {BUILDINGS.map((b) => <rect key={b.id} x={b.x0} y={b.z0} width={b.x1 - b.x0} height={b.z1 - b.z0} fill={b.id === 'BLD-FS' ? 'var(--s2)' : 'var(--panel2)'} stroke="var(--line)" strokeWidth={5} />)}
      <text x={70} y={-215} fontSize={fs}>{t('kind.firestation')}</text><text x={-1790} y={-40} fontSize={fs} fontWeight={700}>09</text><text x={1790} y={-40} fontSize={fs} fontWeight={700} textAnchor="end">27</text>
      {Object.values(s.inc).map((i) => { const [x, z] = placeXZ(i.place); return <g key={i.id}><circle cx={x} cy={z} r={fs * 1.1} fill="none" stroke={i.kind === 'drill' ? 'var(--accent)' : 'var(--crit)'} strokeWidth={fs * 0.22} /><text x={x} y={z + fs * 2.3} fontSize={fs} textAnchor="middle" fontWeight={700} fill={i.kind === 'drill' ? 'var(--accent)' : 'var(--crit)'} stroke="var(--panel)" strokeWidth={fs * 0.3} paintOrder="stroke">{t(`inc.${i.kind}`)}</text></g>; })}
      {UNITS.map((d, n) => { const u = s.u[d.id]!, p = u.m ? poseAt(u.m, now, 6) : { ...at(u.at, n), yaw: Math.PI / 2 }, out = faults.some((f) => f.active && f.target === d.id && f.type === 'rff_out'); return (
        <Pick key={d.id} id={d.id}><g transform={`translate(${p.x} ${p.z})`}><circle r={fs * 0.9} fill="transparent" /><g transform={`rotate(${(-p.yaw * 180) / Math.PI}) scale(${k * 2.1})`}><path d="M8 0L3-5H-9V5H3Z" fill={out ? 'var(--off)' : 'var(--s2)'} stroke={sel === d.id ? 'var(--ink)' : 'var(--bg)'} strokeWidth={sel === d.id ? 2 : 1} /></g>{u.at !== 'ST' || u.m ? <text y={-fs * 0.75} fontSize={fs * 0.9} textAnchor="middle" fontWeight={600} stroke="var(--panel)" strokeWidth={fs * 0.28} paintOrder="stroke">{d.tag}</text> : null}</g></Pick>); })}
    </g></Diagram></div>
  );
}
/** Place of a vehicle that stands still. */
const at = (place: string, n: number): { x: number; z: number } => (place === 'ST' ? { x: -27 + n * 18, z: -203 } : place === 'STBY' ? { x: (n - 1.5) * 260, z: -72 } : place === 'HALL' ? { x: (n % 2 ? 1 : -1) * 20, z: 582 } : place === 'PA' || place === 'PB' ? { x: place === 'PA' ? -150 : 150, z: 312 } : (() => { const [x, z] = placeXZ(place); return { x: x + (n % 2 ? 40 : -40), z: z + 13 }; })());

export function UnitTable() {
  const s = useRescue(), faults = useTwin((x) => x.snap!.faults), select = useTwin((x) => x.select); if (!s) return null;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted"><th className="cell">{t('re.vehicle')}</th><th className="cell">{t('fi.state')}</th><th className="cell text-right">{t('point.water')}</th></tr></thead>
      <tbody>{UNITS.map((d) => { const u = s.u[d.id]!, x = unitState(s, d.id, faults.some((f) => f.active && f.target === d.id && f.type === 'rff_out')); return <tr key={d.id}><td className="cell"><button className="text-left text-accent underline underline-offset-2" onClick={() => select(d.id)}>{nameOf(d.id)}</button></td><td className="cell"><Status tone={x.tone}>{t(`re.at.${x.key}`)}</Status></td><td className="cell text-right"><div className="mb-1 h-2 min-w-20 rounded bg-panel2"><div className="h-2 rounded bg-accent" style={{ width: `${(100 * u.water) / d.water}%` }} /></div>{fmt(u.water, 0)} l</td></tr>; })}</tbody></table></div>
  );
}
const DRILLS = [['R:-1700', 're.place.w'], ['R:200', 're.place.m'], ['R:1700', 're.place.e'], ['FUEL', 're.place.fuel']] as const;
export function Drill() {
  const s = useRescue(), [p, setP] = useState('R:1700'); if (!s) return null; const open = Object.values(s.inc), drill = open.some((i) => i.kind === 'drill');
  return (
    <div className="text-sm"><p className="mb-2">{t('re.drillHelp', { n: RESPONSE.max })}</p>
      <div className="flex flex-wrap items-center gap-2"><select className="field" aria-label={t('re.drill')} value={p} onChange={(e) => setP(e.target.value)}>{DRILLS.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}{STANDS.map((x) => <option key={x.id} value={x.id}>{nameOf(`STAND-${x.id}`)}</option>)}</select>
        <CmdButton type="rescue.drill" args={{ place: p }} disabled={open.length > 0}>{t('re.go')}</CmdButton><CmdButton type="rescue.recall" disabled={!drill}>{t('re.recall')}</CmdButton></div>
      <h3 className="mt-3 mb-1 font-semibold text-muted">{t('re.events')}</h3><p className="mb-2">{t('re.eventHelp')}</p>
      <div className="flex flex-wrap gap-2">{([['fault.add', 'RWY-1', { type: 'aircraft_fire', severity: 0.7 }, 're.aircraftFire'], ['flight.emergency', undefined, undefined, 're.emergency'], ['fault.add', 'PIT-A2', { type: 'fuel_spill', severity: 0.6 }, 're.spill'], ['fault.add', 'FZ-A1', { type: 'fire', severity: 0.7 }, 're.pierFire']] as const).map(([c, target, args, k]) => <button key={k} className="btn text-sm" onClick={() => void send(c, target, args && { ...args })}>{t(k)}</button>)}</div></div>
  );
}
function Line({ i }: { i: Incident }) {
  const now = useTwin((x) => x.snap?.t ?? 0), limit = i.place.startsWith('R:') ? RESPONSE.max : RESPONSE.max + 90, end = i.kind === 'standby' ? undefined : (i.t1 ?? now) - i.t0;
  return (
    <li className="rounded border border-line p-2"><div className="flex flex-wrap items-center gap-x-3"><b className="first-letter:uppercase">{t(`inc.${i.kind}`)}</b><span className="text-muted">{placeName(i.place)}</span></div>
      <ol className="mt-1 space-y-1"><li>{hms(i.t0)} {t('re.t.call')}</li><li>{i.t1 ? `${hms(i.t1)} ` : ''}{t('re.t.first')}: {end !== undefined ? <Status tone={end > limit ? 'crit' : i.t1 ? 'ok' : 'info'}>{end} s</Status> : i.t1 ? <Status tone="ok">{t('fi.yes')}</Status> : t('re.t.running')}</li>{(i.kind === 'aircraft' || i.kind === 'building' || i.kind === 'spill') && <li>{i.t2 ? `${hms(i.t2)} ` : ''}{t('re.t.control')}: {i.t2 ? <Status tone="ok">{fmt((i.t2 - i.t0) / 60, 1)} min</Status> : t('re.t.running')}</li>}{i.heat !== undefined && <li>{t('re.heat')}: {fmt(i.heat, 0)} MW</li>}</ol></li>
  );
}
export function Calls() { const s = useRescue(), l = Object.values(s?.inc ?? {}); return l.length ? <ul className="space-y-2 text-sm">{l.map((i) => <Line key={i.id} i={i} />)}</ul> : <p className="text-sm text-muted">{t('re.none')}</p>; }
/** Response time of the last calls against the limit. */
export function ResponseLog() {
  const l = (useRescue()?.log ?? []).slice(-8).reverse(), max = 300; if (!l.length) return <p className="text-sm text-muted">{t('re.nolog')}</p>;
  return <div className="text-sm"><p className="mb-2 text-muted">{t('re.logHelp', { n: RESPONSE.max })}</p><ul className="space-y-2">{l.map((x) => <li key={x.t}><div className="flex justify-between gap-2"><span>{hms(x.t)} {nameOf(x.place)}</span><b>{x.s} s</b></div><div className="relative h-3 rounded bg-panel2"><div className={`h-3 rounded ${x.s > RESPONSE.max && x.place === 'RWY-1' ? 'bg-crit' : 'bg-accent'}`} style={{ width: `${Math.min(100, (100 * x.s) / max)}%` }} /><div className="absolute top-[-3px] h-[18px] w-0.5 bg-ink" style={{ left: `${(100 * RESPONSE.max) / max}%` }} /></div></li>)}</ul></div>;
}
export function CategoryTable() {
  const cat = useRescue()?.cat ?? 0;
  return <div className="text-sm"><p className="mb-2">{t('re.catText')}</p><table className="w-full"><thead><tr className="text-left text-muted"><th className="cell">{t('re.tenders')}</th><th className="cell">{t('re.category')}</th><th className="cell">{t('re.allowed')}</th></tr></thead><tbody>{[[3, 9], [2, 7], [1, 5], [0, 0]].map(([n, c]) => <tr key={c} className={c === cat ? 'bg-panel2 font-semibold' : ''} aria-current={c === cat || undefined}><td className="cell">{n}</td><td className="cell">{c}{c === cat ? ' ◀' : ''}</td><td className="cell">{t(`re.c${c}`)}</td></tr>)}</tbody></table></div>;
}
function UnitPanel({ asset }: { asset: AssetDef }) { const s = useRescue(), out = useTwin(isOut(asset.id)); if (!s) return null; const x = unitState(s, asset.id, out), i = s.u[asset.id]!.inc; return <p><Status tone={x.tone}>{t(`re.at.${x.key}`)}</Status>{i && s.inc[i] ? ` ${t(`inc.${s.inc[i].kind}`)}, ${placeName(s.inc[i].place)}` : ''}</p>; }
function CrewPanel() { const s = useRescue(); return <p>{t('re.category')}: <b>{s?.cat}</b></p>; }
Object.assign(ASSET_PANELS, { rescuetruck: UnitPanel, rescuecommand: UnitPanel, firecrew: CrewPanel });
