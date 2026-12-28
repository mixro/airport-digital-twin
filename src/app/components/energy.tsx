import { useState } from 'react';
import type { EnergyState } from '@/engine/systems/energy';
import type { AssetDef } from '@/engine/types';
import { JET_CO2, LIGHTS, NORMAL_MW, USERS, type User } from '@/seed/energy';
import { useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { useWidth } from './chart';
import { Diagram } from './diagram';
import { Pick } from './system';
import { fmt, nameOf, Status } from './ui';

export const useEnergy = () => useMod<EnergyState>('energy');
const FIRST: Record<User, string> = { cooling: 'CHP-1', light: 'LZ-AIR', baggage: 'BHS-1', airfield: 'LCP-1', stands: 'EVC-1', it: 'SRV-1', water: 'P-W1', lifts: 'LF-1', terminal: 'LZ-CHK', charging: 'EVC-1', fuel: 'EMS-1', other: 'EMS-1' };
/** Bands from the supply to the users. The width of a band is its power. */
export function EnergyFlow() {
  const s = useEnergy(); if (!s) return null; const list = USERS.map((u) => ({ u, v: Math.max(0, s.use[u]) })).sort((a, b) => b.v - a.v), sum = Math.max(1, list.reduce((a, x) => a + x.v, 0)), H = 300, gap = 12, k = H / sum, solar = Math.min(sum, s.solar) * k; let a = 80, b = 24;
  return (
    <Diagram w={1100} h={540} label={t('nr.diagram')}>
      <rect x={30} y={80} width={26} height={H - solar} fill="var(--s1)" /><rect x={30} y={80 + H - solar} width={26} height={solar} fill="var(--s4)" /><text x={30} y={60} fontSize={17} fontWeight={700}>{t('nr.grid')}: {fmt((sum - s.solar) / 1000, 2)} MW</text>{solar > 1 && <text x={30} y={80 + H + 28} fontSize={17} fontWeight={700}>{t('nr.solar')}: {fmt(s.solar / 1000, 2)} MW</text>}
      <rect x={330} y={80} width={20} height={H} fill="var(--muted)" /><path d={`M56 80H330V${80 + H - solar}H56Z`} fill="var(--s1)" opacity={0.35} />{solar > 1 && <path d={`M56 ${80 + H - solar}H330V${80 + H}H56Z`} fill="var(--s4)" opacity={0.45} />}
      {list.map(({ u, v }, i) => { const h = v * k, y0 = a, y1 = b; a += h; b += Math.max(h, 16) + gap; return <Pick key={u} id={FIRST[u]} label={`${t(`nr.u.${u}`)}: ${fmt(v, 0)} kW`}><path d={`M350 ${y0}C520 ${y0} 520 ${y1} 690 ${y1}V${y1 + h}C520 ${y1 + h} 520 ${y0 + h} 350 ${y0 + h}Z`} fill="var(--s1)" opacity={i % 2 ? 0.3 : 0.45} /><rect x={690} y={y1} width={10} height={Math.max(2, h)} fill="var(--s1)" /><text x={712} y={y1 + Math.max(h, 16) / 2 + 6} fontSize={16}>{t(`nr.u.${u}`)}</text><text x={1085} y={y1 + Math.max(h, 16) / 2 + 6} fontSize={16} textAnchor="end" fontWeight={700}>{fmt(v, 0)} kW</text><text x={985} y={y1 + Math.max(h, 16) / 2 + 6} fontSize={15} textAnchor="end" fill="var(--muted)">{fmt((100 * v) / sum, 0)}%</text></Pick>; })}
    </Diagram>
  );
}
export function DayChart() {
  const s = useEnergy(), [box, w] = useWidth<HTMLDivElement>(), [hov, setHov] = useState<number | null>(null); if (!s) return null;
  const h = 230, L = 34, B = 24, T = 10, max = Math.max(6, ...s.hours, ...NORMAL_MW) * 1.05, cw = (w - L - 6) / 24, y = (v: number) => T + (h - T - B) * (1 - v / max);
  return <div ref={box} className="text-sm"><p className="mb-1 text-muted">{t('nr.dayHelp')}</p><div className="flex flex-wrap gap-4"><span className="inline-flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: 'var(--s1)' }} />{t('nr.legToday')}</span><span className="inline-flex items-center gap-1"><i className="inline-block h-0.5 w-4" style={{ background: 'var(--s2)' }} />{t('nr.legNormal')}</span><span className="ml-auto min-h-5">{hov !== null && `${hov}:00: ${s.hours[hov] !== undefined && s.hours[hov]! >= 0 ? `${fmt(s.hours[hov]!, 2)} MW, ` : ''}${t('nr.legNormal')} ${fmt(NORMAL_MW[hov]!, 2)} MW`}</span></div>
    <svg width={w} height={h} role="img" aria-label={t('nr.day')} fontSize={12} fill="var(--muted)" onPointerLeave={() => setHov(null)} onPointerMove={(e) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - L) / cw); setHov(i >= 0 && i < 24 ? i : null); }}>
      {[0, 2, 4, 6].filter((v) => v < max).map((v) => <g key={v}><path d={`M${L} ${y(v)}H${w}`} stroke="var(--line)" strokeWidth={0.7} /><text x={L - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>)}<text x={0} y={T + 2}>MW</text>
      {s.hours.map((v, i) => v > 0 && <rect key={i} x={L + i * cw + 1.5} y={y(v)} width={Math.max(2, cw - 3)} height={Math.max(0, y(0) - y(v))} rx={2} fill="var(--s1)" opacity={hov === null || hov === i ? 1 : 0.55} />)}<path d={NORMAL_MW.map((v, i) => `${i ? 'L' : 'M'}${L + (i + 0.5) * cw} ${y(v)}`).join('')} fill="none" stroke="var(--s2)" strokeWidth={2} />
      {[0, 6, 12, 18].map((i) => <text key={i} x={L + (i + 0.5) * cw} y={h - 6} textAnchor="middle">{i}:00</text>)}</svg>
    <details className="mt-1"><summary className="cursor-pointer text-muted">{t('tr.table')}</summary><div className="max-h-52 overflow-auto"><table><thead><tr className="text-left text-muted"><th className="cell">{t('nr.hour')}</th><th className="cell">{t('nr.legToday')}</th><th className="cell">{t('nr.legNormal')}</th></tr></thead><tbody>{NORMAL_MW.map((v, i) => <tr key={i}><td className="cell">{i}:00</td><td className="cell">{s.hours[i] !== undefined && s.hours[i]! >= 0 ? fmt(s.hours[i]!, 2) : '–'}</td><td className="cell">{fmt(v, 2)}</td></tr>)}</tbody></table></div></details></div>;
}
export function Lights() {
  const s = useEnergy(), select = useTwin((x) => x.select), ctl = useTwin((x) => x.snap?.ctl); if (!s) return null;
  return <div className="text-sm"><p className="text-muted">{t('nr.lightsHelp')}</p><p className="mb-2">{t('nr.lux', { n: fmt(s.lux, 0) })}</p><ul className="space-y-1.5">{LIGHTS.map((z) => { const v = s.light[z.id]!; return <li key={z.id} className="grid grid-cols-[minmax(7rem,11rem)_1fr_6.5rem] items-center gap-2"><button className="text-left underline underline-offset-2" onClick={() => select(z.id)}>{nameOf(z.id)}</button><span className="h-3 rounded bg-panel2"><span className="block h-3 rounded" style={{ width: `${v}%`, background: 'var(--s4)' }} /></span><span className="text-right">{fmt(v, 0)}%, {fmt((z.kw * v) / 100, 0)} kW{ctl?.[`${z.id}.level`]?.mode === 'manual' ? ' ✋' : ''}</span></li>; })}</ul></div>;
}
export function Emergency() {
  const s = useEnergy(), now = useTwin((x) => x.snap!.t); if (!s) return null;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('nr.emHelp')}</p><div className="flex flex-wrap items-center gap-3"><b>{fmt(s.em, 0)}%</b>{s.test !== undefined ? <Status tone="info">{t('nr.testing', { n: Math.max(0, s.test - now) })}</Status> : <CmdButton type="light.test">{t('nr.test')}</CmdButton>}<Status tone={!s.tested ? 'off' : s.tested.ok ? 'ok' : 'crit'}>{t(!s.tested ? 'nr.noTest' : s.tested.ok ? 'nr.pass' : 'nr.fail')}</Status></div></div>;
}
export function Charging() {
  const s = useEnergy(); if (!s) return null;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('nr.chargeHelp')}</p><div className="flex flex-wrap items-center gap-2">{(['smart', 'now', 'off'] as const).map((m) => <span key={m} className={s.mode === m ? 'rounded outline-2 outline-accent' : ''}><CmdButton type="energy.charge" args={{ mode: m }}>{t(`nr.${m === 'now' ? 'at' : m}`)}</CmdButton></span>)}</div><p><b>{fmt(s.use.charging, 0)} kW</b>, {t('nr.need', { n: fmt(s.need, 0) })}</p><p className="text-muted">{t('nr.price')}</p></div>;
}
export function GroundPower() {
  const s = useEnergy(); if (!s) return null; const kg = s.apu.kg * JET_CO2;
  return <div className="space-y-2 text-sm"><p className="text-muted">{t('nr.apuHelp')}</p><table className="w-full"><tbody><tr><td className="cell">{t('nr.cable')}</td><td className="cell text-right">{fmt(s.apu.gpu, 0)} kWh</td><td className="cell text-right">{fmt(s.apu.gpu * 0.43, 0)} kg CO₂</td></tr><tr><td className="cell">{t('nr.tail')}</td><td className="cell text-right">{fmt(s.apu.kg, 0)} kg</td><td className="cell text-right">{fmt(kg, 0)} kg CO₂</td></tr></tbody></table><p>{t('nr.running', { n: s.apu.n })}</p><p className="text-muted">{t('nr.save')}</p></div>;
}
const LightPanel = ({ asset }: { asset: AssetDef }) => { const out = useTwin((x) => x.snap!.faults.some((f) => f.active && f.target === asset.id && f.type === 'lights_off')); return out ? <CmdButton type="light.reset" target={asset.id}>{t('cmd.light.reset')}</CmdButton> : null; };
ASSET_PANELS.lightzone = LightPanel; ASSET_PANELS.emergencylight = Emergency; ASSET_PANELS.vehiclecharger = Charging;
