import { useState } from 'react';
import type { AirState, HvacState } from '@/engine/systems/hvac';
import type { WeatherState } from '@/engine/systems/weather';
import type { AssetDef } from '@/engine/types';
import { AIR_ZONES, AIRZONE, CHILLERS, CRACS, PLANT } from '@/seed/hvac';
import { REGISTRY } from '@/seed/registry';
import { send, useMod, useTwin } from '@/twin/store';
import { has, t } from '@/i18n';
import { ASSET_PANELS, CmdButton, CTL_SPEC } from './asset';
import { LineChart } from './chart';
import { Diagram } from './diagram';
import { Flow, Pick } from './system';
import { fmt, nameOf, Status, type Tone } from './ui';
import { useTrend } from './useTrend';

export const useHvac = () => useMod<HvacState>('hvac');
CTL_SPEC.chw = () => ({ min: 5, max: 15, step: 0.5, unit: '°C', only: true }); CTL_SPEC.temp = () => ({ min: 18, max: 30, step: 0.5, unit: '°C', only: true }); CTL_SPEC.stage = () => ({ max: 5, unit: '' }); CTL_SPEC.lanes = () => ({ max: 2, unit: '' });
const ST: Record<string, Tone> = { off: 'off', start: 'info', run: 'ok', stop: 'info', trip: 'crit' };
const COLOR: Record<Tone, string> = { ok: 'var(--ok)', warn: 'var(--warn)', crit: 'var(--crit)', off: 'var(--off)', info: 'var(--accent)' };
const short = (id: string) => { const s = t(`ac.z.${id.slice(3)}`); return s; };
const heat = (d: number): Tone => (d > 2.5 ? 'crit' : d > 1.2 ? 'warn' : 'ok');

/** The way of the heat: halls, air handling units, cold water, chillers, towers. */
export function CoolingDiagram() {
  const s = useHvac(), w = useMod<WeatherState>('weather'), sel = useTwin((x) => x.selected), sp = useTwin((x) => x.snap?.ctl);
  if (!s || !w) return null;
  const ring = (id: string) => (sel === id ? 'var(--accent)' : 'var(--line)'), wd = (id: string) => (sel === id ? 3.5 : 1.5), any = CHILLERS.some((id) => s.ch[id]!.st === 'run'), q = s.flow / (PLANT.flow * 3);
  return (
    <Diagram w={1180} h={560} label={t('ac.diagram')} height={620}>
      <text x={14} y={24} fontSize={16} fontWeight={700}>{t('ac.towers')}</text>
      <text x={330} y={24} fontSize={16} fontWeight={700}>{t('ac.chillers')}</text><text x={612} y={24} fontSize={16} fontWeight={700}>{t('ac.coldLoop')}</text><text x={740} y={24} fontSize={16} fontWeight={700}>{t('ac.building')}</text>
      {CHILLERS.map((id, i) => {
        const c = s.ch[id]!, n = i + 1, y = 104 + i * 92, on = c.st === 'run' || c.st === 'start', fan = !!on; return (
          <g key={id}>
            <Flow d={`M330 ${y - 14}H150`} rate={on ? 1 : 0} tone="s2" /><Flow d={`M150 ${y + 14}H330`} rate={on ? 1 : 0} tone="s1" />
            <Flow d={`M470 ${y - 14}H590V80`} rate={on ? 0.9 : 0} tone="s1" /><Flow d={`M640 520V${y + 14}H470`} rate={on ? 0.9 : 0} tone="s2" dim={!on} />
            <Pick id={`CT-${n}`}><path d={`M40 ${y + 34}L52 ${y - 22}H138L150 ${y + 34}Z`} fill="var(--panel2)" stroke={ring(`CT-${n}`)} strokeWidth={wd(`CT-${n}`)} /><path d={`M52 ${y + 8}H138M49 ${y + 16}H141`} stroke="var(--line)" strokeWidth={2} />
              <g transform={`translate(95 ${y - 26})`}><path d="M-30 0H30" stroke={fan ? 'var(--accent)' : 'var(--off)'} strokeWidth={5} strokeLinecap="round" className={fan ? 'spinx' : ''} /></g>{on && <g fill="var(--muted)" opacity={0.35}><circle cx={78} cy={y - 44} r={8} /><circle cx={95} cy={y - 50} r={11} /><circle cx={112} cy={y - 44} r={8} /></g>}<text x={95} y={y + 30} textAnchor="middle" fontSize={14}>CT-{n}</text></Pick>
            <Pick id={`CWP-${n}`}><circle cx={240} cy={y + 14} r={12} fill={on ? 'var(--ok)' : 'var(--panel2)'} stroke={ring(`CWP-${n}`)} strokeWidth={wd(`CWP-${n}`)} /></Pick>
            <Pick id={id} label={`${nameOf(id)}: ${t(`ac.st.${c.st}`)}`}><rect x={330} y={y - 32} width={140} height={64} rx={8} fill="var(--panel2)" stroke={sel === id ? 'var(--accent)' : COLOR[ST[c.st]!]} strokeWidth={sel === id ? 4 : 2} /><rect x={336} y={y + 20} width={(128 * Math.min(1, c.q / PLANT.kw)) || 0} height={7} rx={3} fill="var(--accent)" /><text x={344} y={y - 12} fontSize={15} fontWeight={700}>CH-{n}</text><text x={462} y={y - 12} textAnchor="end" fontSize={14} fill={COLOR[ST[c.st]!]} fontWeight={600}>{t(`ac.st.${c.st}`)}</text><text x={344} y={y + 10} fontSize={15}>{fmt(c.q, 0)} kW</text></Pick>
            <Pick id={`CHWP-${n}`}><circle cx={520} cy={y + 14} r={12} fill={on ? 'var(--ok)' : 'var(--panel2)'} stroke={ring(`CHWP-${n}`)} strokeWidth={wd(`CHWP-${n}`)} /></Pick>
          </g>);
      })}
      <Flow d="M590 80H690V520" rate={any ? q : 0} tone="s1" w={7} />
      {AIR_ZONES.map((d, i) => {
        const z = s.z[d.id]!, y = 78 + i * 66, goal = sp?.[`${d.id}.temp`]?.sp ?? 24, tone = heat(z.t - goal), blow = z.fan > 5; return (
          <g key={d.id}><Flow d={`M690 ${y - 8}H742`} rate={any ? Math.max(0.1, z.valve / 60) : 0} tone="s1" w={3} /><Flow d={`M742 ${y + 10}H640V520`} rate={any ? 0.4 : 0} tone="s2" w={3} />
            <Pick id={d.ahu} label={`${nameOf(d.ahu)}: ${fmt(z.sat, 1)} °C`}><rect x={742} y={y - 24} width={128} height={50} rx={6} fill="var(--panel2)" stroke={ring(d.ahu)} strokeWidth={wd(d.ahu)} /><text x={752} y={y - 5} fontSize={14} fontWeight={700}>{d.ahu}</text><text x={752} y={y + 16} fontSize={14}>{fmt(z.sat, 1)} °C</text><g transform={`translate(848 ${y})`}><circle r={14} fill="none" stroke="var(--line)" /><path d="M-11 0H11M0-11V11" stroke={blow ? 'var(--accent)' : 'var(--off)'} strokeWidth={3.5} strokeLinecap="round" className={blow ? 'spin' : ''} /></g></Pick>
            <Flow d={`M872 ${y}H936`} rate={blow ? z.fan / 60 : 0} tone="accent" w={3} />
            <Pick id={d.id} label={`${nameOf(d.id)}: ${fmt(z.t, 1)} °C`}><rect x={938} y={y - 27} width={228} height={56} rx={6} fill="var(--panel2)" stroke={sel === d.id ? 'var(--accent)' : COLOR[tone]} strokeWidth={sel === d.id ? 4 : 2} /><text x={948} y={y - 7} fontSize={15} fontWeight={700}>{short(d.id)}</text><text x={1156} y={y - 7} textAnchor="end" fontSize={17} fontWeight={700} fill={COLOR[tone]}>{fmt(z.t, 1)} °C</text><text x={948} y={y + 17} fontSize={14} fill="var(--muted)">{z.smoke ? t('ac.smoke') : t('ac.people', { n: fmt(z.people, 0) })}</text><text x={1156} y={y + 17} textAnchor="end" fontSize={14} fill={z.co2 > 1400 ? 'var(--crit)' : 'var(--muted)'}>{fmt(z.co2, 0)} ppm CO₂</text></Pick>
          </g>);
      })}
      <Pick id="CHP-1"><text x={600} y={62} textAnchor="end" fontSize={17} fontWeight={700} fill={s.sup > (sp?.['CHP-1.chw']?.sp ?? 7) + 3 ? 'var(--crit)' : 'var(--s1)'}>{fmt(s.sup, 1)} °C</text><text x={630} y={548} textAnchor="end" fontSize={17} fontWeight={700} fill="var(--s2)">{fmt(s.ret, 1)} °C</text></Pick>
      <text x={232} y={62} textAnchor="middle" fontSize={15}>{t('ac.warmLoop')}: {fmt(s.cw, 1)} °C</text><text x={14} y={550} fontSize={15} fill="var(--muted)">{t('ac.outside')}: {fmt(w.temp, 1)} °C, {fmt(w.rh, 0)}%. {t('ac.make', { n: fmt(s.make * 3.6, 0) })}</text>
    </Diagram>
  );
}
export function ZoneTable() {
  const s = useHvac(), ctl = useTwin((x) => x.snap?.ctl), select = useTwin((x) => x.select); if (!s) return null;
  return <div className="overflow-x-auto"><table className="cards w-full text-sm"><thead><tr className="text-left text-muted">{['ac.zone', 'point.temp', 'ac.target', 'point.co2', 'point.fanpct', 'ctlname.damper'].map((k) => <th key={k} className="cell font-medium">{t(k)}</th>)}</tr></thead><tbody>{AIR_ZONES.map((d) => { const z = s.z[d.id]!, goal = ctl?.[`${d.id}.temp`]?.sp ?? 24; return (
    <tr key={d.id}><td className="cell"><button className="text-left underline underline-offset-2" onClick={() => select(d.id)}>{short(d.id)}</button></td><td className="cell"><Status tone={heat(z.t - goal)}>{fmt(z.t, 1)} °C</Status></td><td className="cell">
      <span className="inline-flex items-center gap-1"><button className="btn min-h-8 px-2" aria-label={`${short(d.id)}: −`} onClick={() => void send('ctl.sp', `${d.id}.temp`, { value: Math.max(18, goal - 0.5) })}>−</button><b className="w-10 text-center">{fmt(goal, 1)}</b><button className="btn min-h-8 px-2" aria-label={`${short(d.id)}: +`} onClick={() => void send('ctl.sp', `${d.id}.temp`, { value: Math.min(30, goal + 0.5) })}>+</button></span></td><td className="cell">{fmt(z.co2, 0)} ppm</td><td className="cell">{fmt(z.fan, 0)}%</td><td className="cell">{fmt(z.damper, 0)}%</td></tr>); })}</tbody></table></div>;
}
export function Chillers() {
  const s = useHvac(); if (!s) return null;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('ac.stage')}</p><ul className="space-y-1">{CHILLERS.map((id) => { const c = s.ch[id]!; return <li key={id} className="flex flex-wrap items-center gap-2"><b className="w-20">{nameOf(id)}</b><Status tone={ST[c.st]!}>{t(`ac.st.${c.st}`)}</Status><span className="mr-auto text-muted">{fmt(c.kw, 0)} kW{c.man !== undefined && `, ${t('ac.byHand')}`}</span><CmdButton type="hvac.chiller" target={id} args={{ on: !['start', 'run'].includes(c.st) }}>{t(['start', 'run'].includes(c.st) ? 'ac.stop' : 'ac.start')}</CmdButton>{c.man !== undefined && <CmdButton type="hvac.chiller" target={id} args={{ auto: true }}>{t('ac.auto')}</CmdButton>}</li>; })}</ul>
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2"><b className="mr-auto">{t('ac.night')}: {t(s.night ? 'ac.on' : 'ac.off')}</b><CmdButton type="hvac.night" args={{ on: !s.night }}>{t(s.night ? 'ac.stop' : 'ac.start')}</CmdButton><p className="w-full text-muted">{t('ac.nightHelp')}</p></div></div>;
}
export function Rooms() {
  const s = useHvac(), run = useTwin((x) => x.snap?.points), select = useTwin((x) => x.select); if (!s) return null;
  const row = (id: string) => <li key={id} className="flex flex-wrap gap-2"><button className="mr-auto text-left underline underline-offset-2" onClick={() => select(id)}>{nameOf(id)}</button><Status tone={run?.[`${id}.run`]?.v ? 'ok' : 'off'}>{t(run?.[`${id}.run`]?.v ? 'c.on' : 'c.off')}</Status></li>;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('ac.roomsHelp')}</p><div className="flex flex-wrap items-baseline gap-x-3"><b>{t('ac.srv')}</b><Status tone={s.srv.t > 32 ? 'crit' : s.srv.t > 27 ? 'warn' : 'ok'}>{fmt(s.srv.t, 1)} °C</Status><span>{t(s.srv.dx ? 'ac.srvOwn' : 'ac.srvPlant')}</span></div><div className="h-2 rounded bg-panel2" title={t('ac.srvOff')}><div className="h-2 rounded" style={{ width: `${Math.min(100, Math.max(2, ((s.srv.t - 18) / 24) * 100))}%`, background: s.srv.t > 32 ? 'var(--crit)' : 'var(--accent)' }} /></div><p className="text-muted">{t('ac.srvOff')}</p><ul className="space-y-1">{CRACS.map((c) => row(c.id))}</ul><div className="flex flex-wrap items-baseline gap-x-3 border-t border-line pt-2"><b>{t('ac.aoc')}</b><Status tone={s.aoc > 28 ? 'crit' : 'ok'}>{fmt(s.aoc, 1)} °C</Status></div><ul>{row('SPL-1')}</ul></div>;
}
/** The student changes strength and time of one valve loop and sees the result. */
export function TuneLoop() {
  const s = useHvac(), [n, setN] = useState(1), d = AIR_ZONES[n]!, data = useTrend([`${d.ahu}.sat`, `${d.ahu}.valvepos`], 0.5); if (!s) return null;
  const z: AirState = s.z[d.id]!, v = data[`${d.ahu}.sat`]?.v.slice(-20) ?? [], path = v.slice(1).reduce((a, x, i) => a + Math.abs(x - v[i]!), 0),
    swing = v.length > 4 ? Math.min(Math.max(...v) - Math.min(...v), (path - Math.abs(v[v.length - 1]! - v[0]!)) / 2) : 0, // a slow change in one direction is no swing
    tune = (kp: number, ti: number) => void send('hvac.tune', d.ahu, { kp, ti });
  const slide = (k: 'kp' | 'ti', min: number, max: number, step: number) => <label className="flex flex-wrap items-center gap-2"><span className="w-36 text-muted">{t(`ac.${k}`)}</span><input className="min-w-24 flex-1" type="range" min={min} max={max} step={step} value={z[k]} onChange={(e) => (k === 'kp' ? tune(Number(e.target.value), z.ti) : tune(z.kp, Number(e.target.value)))} /><b className="w-12 text-right">{fmt(z[k], 0)}</b></label>;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('ac.tuneHelp')}</p><label className="flex items-center gap-2"><span className="text-muted">{t('ac.unit')}</span><select className="field text-sm" value={n} onChange={(e) => setN(Number(e.target.value))}>{AIR_ZONES.map((x, i) => <option key={x.id} value={i}>{x.ahu}, {short(x.id)}</option>)}</select></label>
    {slide('kp', 1, 40, 1)}{slide('ti', 5, 600, 5)}<div className="flex flex-wrap gap-2"><button className="btn text-sm" onClick={() => tune(38, 5)}>{t('ac.wild')}</button><button className="btn text-sm" onClick={() => tune(1, 600)}>{t('ac.weak')}</button><CmdButton type="hvac.tune" target={d.ahu} args={{ auto: true }}>{t('ac.reset')}</CmdButton></div>
    <Status tone={swing > 1.5 ? 'warn' : 'ok'}>{swing > 1.5 ? t('ac.swing', { n: fmt(swing, 1) }) : t('ac.calm')}</Status>
    <LineChart unit="°C" height={150} table={false} series={[{ name: t('point.sat'), t: data[`${d.ahu}.sat`]?.t ?? [], v: data[`${d.ahu}.sat`]?.v ?? [] }]} /><LineChart unit="%" digits={0} height={150} table={false} series={[{ name: t('ac.valve'), t: data[`${d.ahu}.valvepos`]?.t ?? [], v: data[`${d.ahu}.valvepos`]?.v ?? [] }]} /></div>;
}
const KINDS = ['AI', 'AO', 'DI', 'DO', 'AV'] as const, BMS = ['BMS-P', 'BMS-T', 'BMS-PA', 'BMS-PB', 'PLC-W', 'LMS-1'];
/** Which controller owns which points. Outputs of the control loops count as AO. */
export function Controllers() {
  const ctl = useTwin((s) => s.snap?.ctl ?? {}); const rows = BMS.map((c) => { const own = [...REGISTRY.assets.values()].filter((a) => a.controller === c).map((a) => a.id), n = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<(typeof KINDS)[number], number>; for (const p of REGISTRY.points.values()) if (own.includes(p.asset)) n[p.source === 'calculated' ? 'AV' : p.type]++; n.AO += Object.keys(ctl).filter((k) => own.includes(k.slice(0, k.lastIndexOf('.')))).length; return { c, m: own.length, n }; });
  return <div className="text-sm"><p className="mb-2 text-muted">{t('ac.ctrlHelp')}</p><div className="overflow-x-auto"><table className="w-full"><thead><tr className="text-left text-muted"><th className="cell font-medium">{t('ac.controller')}</th><th className="cell text-right font-medium">{t('ac.machines')}</th>{KINDS.map((k) => <th key={k} className="cell text-right font-medium">{k}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.c}><td className="cell">{has(`ctrl.${r.c}`) ? t(`ctrl.${r.c}`) : r.c}</td><td className="cell text-right">{r.m}</td>{KINDS.map((k) => <td key={k} className="cell text-right">{r.n[k]}</td>)}</tr>)}</tbody></table></div></div>;
}
const ChillerPanel = ({ asset }: { asset: AssetDef }) => { const c = useHvac()?.ch[asset.id]; if (!c) return null; const on = ['start', 'run'].includes(c.st); return <div className="flex flex-wrap items-center gap-2"><Status tone={ST[c.st]!}>{t(`ac.st.${c.st}`)}</Status><CmdButton type="hvac.chiller" target={asset.id} args={{ on: !on }}>{t(on ? 'ac.stop' : 'ac.start')}</CmdButton><CmdButton type="hvac.chiller" target={asset.id} args={{ auto: true }}>{t('ac.auto')}</CmdButton></div>; };
const AhuPanel = ({ asset }: { asset: AssetDef }) => { const s = useHvac(), d = AIR_ZONES.find((z) => z.ahu === asset.id), dirty = useTwin((x) => x.snap!.faults.some((f) => f.active && f.target === asset.id && f.type === 'filter_dirty')); if (!s || !d) return null; const z = s.z[d.id]!; return <div className="flex flex-wrap items-center gap-2"><span>{t('ac.fresh', { n: fmt(z.damper, 0) })}</span>{z.smoke && <Status tone="warn">{t('ac.smoke')}</Status>}{dirty && <CmdButton type="hvac.filter" target={asset.id}>{t('cmd.hvac.filter')}</CmdButton>}</div>; };
const ZonePanel = ({ asset }: { asset: AssetDef }) => { const s = useHvac(); if (!s || !AIRZONE.has(asset.id)) return null; const z = s.z[asset.id]!; return <p>{t('ac.people', { n: fmt(z.people, 0) })}, {t('ac.fresh', { n: fmt(z.damper, 0) })}</p>; };
ASSET_PANELS.chiller = ChillerPanel; ASSET_PANELS.ahu = AhuPanel; ASSET_PANELS.airzone = ZonePanel;
