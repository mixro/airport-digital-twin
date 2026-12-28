import { useState } from 'react';
import type { ItState, Update } from '@/engine/systems/it';
import type { AssetDef } from '@/engine/types';
import { APPS, AREAS, areaOf, CORES, HOPS, HOSTS } from '@/seed/it';
import { REGISTRY } from '@/seed/registry';
import { hm } from '@/engine/time';
import { send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { Diagram } from './diagram';
import { Pick } from './system';
import { NET } from './trace';
import { fmt, nameOf, Status, type Tone } from './ui';

export type ItView = Pick_<ItState, 'host' | 'app' | 'sw' | 'upd' | 'manual' | 'radio' | 'offset'>;
type Pick_<T, K extends keyof T> = { [P in K]: T[P] };
export const useIt = () => useMod<ItView>('it');
NET.ok = (id) => { const s = useTwin.getState().snap?.mods.it as ItView | undefined, a = REGISTRY.assets.get(id); return !s || !a || a.system === 'it' || !!s.sw[areaOf(a)]?.up; };
const APP_TONE: Record<string, Tone> = { up: 'ok', move: 'warn', down: 'crit' };

export function NetDiagram() {
  const s = useIt(), sel = useTwin((x) => x.selected), faults = useTwin((x) => x.snap!.faults), paused = useTwin((x) => x.snap?.speed === 0); if (!s) return null;
  const box = (id: string, x: number, y: number, w: number, h: number, up: boolean, name: string, sub: string) => <Pick key={id} id={id} label={`${name}: ${sub}`}><rect x={x} y={y} width={w} height={h} rx={7} fill="var(--panel2)" stroke={sel === id ? 'var(--accent)' : up ? 'var(--ok)' : 'var(--crit)'} strokeWidth={sel === id ? 4 : 2} /><text x={x + w / 2} y={y + 22} textAnchor="middle" fontSize={15} fontWeight={700}>{name}</text><text x={x + w / 2} y={y + 42} textAnchor="middle" fontSize={14} fill={up ? 'var(--muted)' : 'var(--crit)'}>{up ? '' : '✕ '}{sub}</text></Pick>;
  const cut = (id: string) => faults.some((f) => f.active && f.type === 'fibre_cut' && f.target === id), cx = [430, 690];
  const wire = (d: string, st: 'on' | 'idle' | 'bad') => <g fill="none"><path d={d} stroke={st === 'bad' ? 'var(--crit)' : 'var(--line)'} strokeWidth={st === 'bad' ? 3 : 2.5} strokeDasharray={st === 'bad' ? '3 7' : undefined} />{st === 'on' && <path d={d} stroke="var(--accent)" strokeWidth={3.5} className="flow" style={{ ['--d' as string]: '1s', animationPlayState: paused ? 'paused' : 'running' }} />}</g>;
  return (
    <Diagram w={1160} h={500} label={t('nt.diagram')}>
      <rect x={150} y={8} width={860} height={230} rx={10} fill="none" stroke="var(--line)" strokeDasharray="6 6" /><text x={164} y={30} fontSize={15} fill="var(--muted)">{t('nt.srvRoom')}</text>
      {HOSTS.map((h, i) => <g key={h}>{CORES.map((c, j) => <g key={c}>{wire(`M${300 + i * 520} 108L${cx[j]! + 60} 168`, !s.host[h]!.up || !s.sw[c]!.up ? 'bad' : j === i ? 'on' : 'idle')}</g>)}</g>)}
      {HOSTS.map((h, i) => { const on = APPS.filter((a) => s.app[a.id]!.host === h && s.app[a.id]!.st === 'up'), x = 170 + i * 520; return <g key={h}>{box(h, x, 42, 300, 66, s.host[h]!.up, nameOf(h), on.length ? on.map((a) => a.id.replace('-1', '')).join('  ') : t(s.host[h]!.up ? 'nt.up' : 'nt.down'))}</g>; })}{box('SAN-1', 515, 42, 130, 56, !faults.some((f) => f.active && f.target === 'SAN-1'), nameOf('SAN-1'), 'SAN-1')}
      {AREAS.map((a, i) => { const x = 10 + i * 128, S = s.sw[a.id]!; return <g key={a.id}>{([1, 2] as const).map((p) => <g key={p}>{wire(`M${cx[p - 1]! + 60} 222L${x + 58 + (p === 1 ? -14 : 14)} 372`, !s.sw[`SW-C${p}`]!.up || (p === 1 && cut(a.id)) ? 'bad' : S.up && S.path === p ? 'on' : 'idle')}</g>)}</g>; })}
      {CORES.map((c, i) => box(c, cx[i]!, 168, 120, 54, s.sw[c]!.up, c, t(s.sw[c]!.up ? 'nt.up' : 'nt.down')))}
      {AREAS.map((a, i) => box(a.id, 10 + i * 128, 372, 116, 56, s.sw[a.id]!.up, a.id, a.tag.length > 14 ? a.tag.split(' ').pop()! : a.tag))}
      <text x={10} y={462} fontSize={15} fill="var(--muted)">{t('kind.areaswitch')}</text>
    </Diagram>
  );
}
const label = (u: Update) => t(`nt.k.${u.kind}`, { fl: u.no, to: u.kind === 'time' ? hm(Number(u.to)) : u.to });
/** Follows one change from the database to every receiver. */
export function UpdateTracker() {
  const s = useIt(), now = useTwin((x) => x.snap!.t), [id, setId] = useState<number | null>(null); if (!s) return null; const u = s.upd.find((x) => x.id === id) ?? s.upd[0];
  return <div className="text-sm"><p className="mb-2 text-muted">{t('nt.trackHelp')}</p><div className="mb-3 flex flex-wrap items-center gap-2"><button className="btn" onClick={() => { setId(null); void send('it.test'); }}>{t('nt.send')}</button>{s.upd.length > 0 && <label className="flex items-center gap-2"><span className="text-muted">{t('nt.pick')}</span><select className="field" value={u?.id ?? ''} onChange={(e) => setId(Number(e.target.value))}>{s.upd.map((x) => <option key={x.id} value={x.id}>{hm(x.t)} {label(x)}</option>)}</select></label>}</div>
    {!u ? <p>{t('nt.none')}</p> : <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" data-update={u.id}>{HOPS.map((h) => { const at = u.hop[h.k], late = now - u.t; return <li key={h.k} className={`rounded border px-3 py-2 ${at === undefined && late > 20 ? 'border-crit' : 'border-line'} ${h.k === 'aodb' ? 'sm:col-span-2 lg:col-span-3' : ''}`}><div className="flex flex-wrap items-center gap-2"><b className="mr-auto">{t(`nt.hop.${h.k}`)}</b>{at !== undefined ? <Status tone="ok">{t('nt.after', { n: at - u.t })}</Status> : <Status tone={late > 20 ? 'crit' : 'info'}>{t('nt.waits', { n: fmt(late, 0) })}</Status>}</div></li>; })}</ol>}</div>;
}
export function Programs() {
  const s = useIt(); if (!s) return null;
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted">{['nt.app', 'nt.where', 'nt.state', ''].map((k, i) => <th key={i} className="cell font-medium">{k && t(k)}</th>)}</tr></thead><tbody>{APPS.map((a) => { const x = s.app[a.id]!; return <tr key={a.id}><td className="cell">{nameOf(a.id)}</td><td className="cell">{x.st === 'up' ? nameOf(x.host) : '–'}</td><td className="cell"><Status tone={APP_TONE[x.st]!}>{t(`nt.${x.st}`)}</Status></td><td className="cell"><CmdButton type="it.restart" target={a.id}>{t('nt.restart')}</CmdButton></td></tr>; })}</tbody></table></div>;
}
const BREAKS: [string, string, string][] = [['link', 'LNK-AODB', 'link_down'], ['server', 'SRV-1', 'server_fail'], ['core', 'SW-C1', 'switch_fail'], ['area', 'SW-PA', 'switch_fail']];
export function BreakIt() {
  const f = useTwin((x) => x.snap!.faults), s = useIt(); if (!s) return null;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('nt.breakHelp')}</p><ul className="space-y-1">{BREAKS.map(([k, id, type]) => { const on = f.some((x) => x.active && x.target === id && x.type === type); return <li key={k} className="flex flex-wrap items-center gap-2"><span className="mr-auto">{t(`nt.b.${k}`)}</span>{on && <Status tone="warn">{t('sys.running')}</Status>}<button className="btn text-sm" onClick={() => void send(on ? 'fault.clear' : 'fault.add', id, { type })}>{t(on ? 'nt.b.repair' : 'sys.start')}</button></li>; })}</ul>
    <div className="border-t border-line pt-2"><b>{t('nt.manual')}</b><p className="text-muted">{t('nt.manualHelp')}</p><div className="mt-1 flex flex-wrap items-center gap-2"><Status tone={s.manual ? 'info' : 'off'}>{t(s.manual ? 'nt.manualOn' : 'nt.manualOff')}</Status><CmdButton type="it.manual" args={{ on: !s.manual }}>{t(s.manual ? 'nt.end' : 'nt.begin')}</CmdButton></div></div></div>;
}
export function RadioTime() { const s = useIt(); if (!s) return null; return <ul className="space-y-1 text-sm"><li><Status tone={s.radio === 1 ? 'ok' : s.radio ? 'warn' : 'crit'}>{t(`nt.radio${s.radio}`)}</Status></li><li><Status tone={s.offset > 2 ? 'crit' : 'ok'}>{t('nt.clock')}: {fmt(s.offset, 1)} s</Status></li></ul>; }
const ProgramPanel = ({ asset }: { asset: AssetDef }) => { const x = useIt()?.app[asset.id]; return x ? <div className="flex flex-wrap items-center gap-2"><Status tone={APP_TONE[x.st]!}>{t(`nt.${x.st}`)}</Status><CmdButton type="it.restart" target={asset.id}>{t('nt.restart')}</CmdButton></div> : null; };
ASSET_PANELS.program = ProgramPanel;
