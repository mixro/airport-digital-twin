import { useEffect, useRef, useState } from 'react';
import { STEP_AMPS, STEP_LIGHT, type AglState } from '@/engine/systems/agl';
import type { NavState } from '@/engine/systems/navaids';
import type { TrafficState } from '@/engine/systems/traffic';
import { minima } from '@/engine/systems/traffic';
import { getPath, NM, poseAt } from '@/engine/motion';
import type { WeatherState } from '@/engine/systems/weather';
import type { AssetDef } from '@/engine/types';
import { CIRCUITS, LAMPS, type LampColor } from '@/seed/airfield';
import { NAVID } from '@/seed/navaids';
import { ENTRIES } from '@/seed/site';
import { useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { useWidth } from './chart';
import { flightNo } from './flight';
import { fmt, nameOf, Status } from './ui';

export const useAgl = () => useMod<AglState>('agl');
export const useNav = () => useMod<NavState>('navaids');

const RGB: Record<LampColor, string> = { w: '#fff6dc', y: '#ffc94a', r: '#ff4a3d', g: '#3df08a', b: '#5b8cff', p: '#ff7a55' };
const AREAS = { all: [-2750, 2750, -190, 420], west: [-2750, -1150, -120, 200], mid: [-1100, 1100, -60, 420], east: [1150, 2750, -120, 200] } as const;
/** Is this lamp one of the failed ones? The 3D view uses the same number for each lamp. */
const broken = (i: number, failed: number) => ((i * 7919) % 1000) / 1000 < failed;
/** Every lamp of the airfield. Brightness follows the current of its circuit. */
export function LampMap() {
  const a = useAgl(), selected = useTwin((s) => s.selected), [area, setArea] = useState<keyof typeof AREAS>('all'), [box, w] = useWidth<HTMLDivElement>(), cv = useRef<HTMLCanvasElement>(null);
  const [x0, x1, z0, z1] = AREAS[area], k = w / (x1 - x0), stretch = area === 'all' ? 2.2 : 1.35, h = Math.round((z1 - z0) * k * stretch);
  useEffect(() => {
    const c = cv.current, g = c?.getContext('2d'); if (!c || !g || !a) return;
    const d = Math.min(2, window.devicePixelRatio || 1); c.width = w * d; c.height = h * d; g.scale(d, d);
    g.fillStyle = '#0b1216'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a252b'; g.fillRect((-1800 - x0) * k, (-22 - z0) * k * stretch, 3600 * k, 45 * k * stretch);
    LAMPS.forEach((l, i) => {
      const s = a.c[CIRCUITS[l.circuit]!.id]!; if (l.x < x0 || l.x > x1 || l.z < z0 || l.z > z1) return;
      const light = STEP_LIGHT[s.amps > 2 ? Math.max(1, STEP_AMPS.findIndex((q) => q >= s.amps - 0.3)) : 0]!, on = light > 0 && !broken(i, s.failed) && !(l.bar && a.bars[l.bar] === false), mark = selected === `CCR-${CIRCUITS[l.circuit]!.id}`;
      const x = (l.x - x0) * k, y = (l.z - z0 + (l.dir > 0 ? -3 : l.dir < 0 ? 3 : 0)) * k * stretch, r = area === 'all' ? 1.2 : 1.8;
      g.globalAlpha = on ? 0.45 + 0.55 * light ** 0.25 : 0.28; g.fillStyle = on ? RGB[l.c] : '#5a6a72'; g.beginPath(); g.arc(x, y, on ? r + light ** 0.3 * 0.7 : r * 0.8, 0, 7); g.fill();
      if (mark) { g.globalAlpha = 1; g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r + 2.6, 0, 7); g.stroke(); }
    });
    g.globalAlpha = 1; g.fillStyle = '#c8d4da'; g.font = '600 13px sans-serif'; const lab = (s: string, x: number, z: number) => { if (x > x0 && x < x1) g.fillText(s, (x - x0) * k - 8, (z - z0) * k * stretch); };
    lab('09', -1830, -45); lab('27', 1830, -45); if (area !== 'all') { lab('A', area === 'west' ? -1250 : area === 'east' ? 1250 : -1050, 165); }
  }, [a, w, h, k, x0, x1, z0, z1, area, stretch, selected]);
  return (
    <div><div className="mb-2 flex flex-wrap gap-2" role="group" aria-label={t('ag.map')}>{(Object.keys(AREAS) as (keyof typeof AREAS)[]).map((n) => <button key={n} className={`btn text-sm ${area === n ? 'btn-on' : ''}`} aria-pressed={area === n} onClick={() => setArea(n)}>{t(`ag.area.${n}`)}</button>)}</div>
      <div ref={box}><canvas ref={cv} style={{ width: w, height: h }} className="block rounded" role="img" aria-label={t('ag.map')} /></div></div>
  );
}
/** All circuits with their brightness step, current and state. */
export function CircuitTable() {
  const a = useAgl(), select = useTwin((s) => s.select), ctl = useTwin((s) => s.snap?.ctl), selected = useTwin((s) => s.selected);
  if (!a) return null;
  return (
    <div className="overflow-x-auto max-sm:max-h-[28rem] max-sm:overflow-y-auto" tabIndex={0} role="group" aria-label={t('ag.circuits')}><table className="cards w-full text-sm sm:min-w-[36rem]"><thead className="text-left text-muted"><tr>{['ag.circuits', 'ag.group', 'ag.step', 'point.amps', 'ag.light', 'ag.need', 'el.state'].map((k) => <th key={k} className="cell">{t(k)}</th>)}</tr></thead>
      <tbody>{CIRCUITS.map((c) => { const s = a.c[c.id]!, id = `CCR-${c.id}`, man = ctl?.[`${id}.step`]?.mode === 'manual', st = !s.able ? ['crit', 'nv.off'] : s.failed > 0.05 ? ['warn', 'alarm.AG_LAMPS'] : s.insulation < 2 ? ['warn', 'alarm.AG_EARTH'] : ['ok', s.step ? 'el.on' : 'ag.dark']; return (
        <tr key={c.id} className={selected === id ? 'bg-panel2' : ''}><td className="cell"><button className="underline" onClick={() => select(id)}>{c.id}</button></td><td className="cell">{t(`ag.g.${c.group}`)}</td><td className="cell whitespace-nowrap">{s.step}{man && <span className="text-muted"> ({t('c.manual')})</span>}</td><td className="cell">{fmt(s.amps)} A</td><td className="cell">{fmt(s.able ? STEP_LIGHT[s.step]! * 100 : 0, 1)} %</td><td className="cell">{t('ag.sec', { n: c.changeover })}</td><td className="cell"><Status tone={st[0] as 'ok'}>{t(st[1]!)}</Status></td></tr>); })}</tbody></table></div>
  );
}
export function SetAll() {
  const a = useAgl();
  return <div className="space-y-2 text-sm"><p>{t('ag.auto', { n: a?.autoStep ?? 0 })}</p><div className="flex flex-wrap items-center gap-2"><span className="text-muted">{t('ag.setAll')}</span>{[0, 1, 2, 3, 4, 5].map((n) => <CmdButton key={n} type="agl.all" args={{ step: n }}>{n}</CmdButton>)}<CmdButton type="agl.all" args={{ step: -1 }}>{t('ag.back')}</CmdButton></div><p className="text-muted">{t('ag.two')}</p></div>;
}
export function StopBars() {
  const a = useAgl(); if (!a) return null;
  return <div className="text-sm"><p className="mb-2 text-muted">{t('ag.barsHelp')}</p><ul className="space-y-2">{ENTRIES.map((e) => { const lit = a.bars[e.n], man = e.n in a.man; return <li key={e.n} className="flex flex-wrap items-center gap-2"><b className="w-8">{e.n}</b><svg width="66" height="12" aria-hidden>{[0, 1, 2, 3, 4, 5, 6].map((i) => <circle key={i} cx={6 + i * 9} cy={6} r={3.4} fill={lit ? '#e5372a' : 'none'} stroke="var(--off)" strokeWidth={lit ? 0 : 1.4} />)}</svg><span className="mr-auto">{t(lit ? 'ag.barOn' : 'ag.barOff')}{man && `, ${t('c.manual')}`}</span>{man ? <CmdButton type="agl.bar" args={{ entry: e.n, auto: true }}>{t('ag.back')}</CmdButton> : <CmdButton type="agl.bar" args={{ entry: e.n, on: true }}>{t('ag.barForce')}</CmdButton>}</li>; })}</ul></div>;
}
/** A small experiment: the same six lamps in series and in parallel, with one lamp broken on request. */
export function SeriesDemo() {
  const [bad, setBad] = useState(false), W = 420;
  const row = (series: boolean, y: number) => <g transform={`translate(0 ${y})`}><text x={0} y={-34} fontWeight={600}>{t(series ? 'ag.serial' : 'ag.parallel')}</text><rect x={0} y={-16} width={34} height={56} rx={4} fill="var(--panel2)" stroke="var(--ink)" /><text x={17} y={17} textAnchor="middle" fontSize={12}>{series ? '6.6 A' : '230 V'}</text>
    {series ? <path d={`M34 -8H${W - 10}V34H34`} fill="none" stroke="var(--accent)" strokeWidth={3} /> : <path d={`M34 -8H${W - 14}M34 34H${W - 14}`} stroke="var(--accent)" strokeWidth={3} />}
    {[0, 1, 2, 3, 4, 5].map((i) => { const x = 74 + i * 60, dead = bad && i === 2, light = dead ? 0 : series ? 1 : 1 - i * 0.14; return <g key={i} transform={`translate(${x} ${series ? -8 : 13})`}>{!series && <path d="M0 -21V21" stroke="var(--accent)" strokeWidth={2.5} />}{light > 0 && <circle r={17} fill="#ffd34d" opacity={0.42 * light} />}<circle r={10} fill={dead ? 'var(--panel)' : '#ffd34d'} fillOpacity={dead ? 1 : 0.25 + 0.75 * light} stroke="var(--ink)" strokeWidth={1.5} />{dead && <path d="M-5 -5l10 10m0-10l-10 10" stroke="var(--crit)" strokeWidth={2.5} />}{series && dead && <path d="M-15 0Q0 24 15 0" fill="none" stroke="var(--ok)" strokeWidth={2.5} />}<text y={series ? 28 : 34} textAnchor="middle" fontSize={12} fill="var(--muted)">{fmt(light * 100, 0)} %</text></g>; })}</g>;
  return <div className="space-y-2 text-sm"><p>{t('ag.seriesText')}</p><svg viewBox={`0 0 ${W} 200`} className="w-full max-w-xl" fontSize={13} fill="var(--ink)" role="img" aria-label={t('ag.series')}>{row(true, 48)}{row(false, 146)}</svg><button className="btn" onClick={() => setBad(!bad)}>{t(bad ? 'ag.repair' : 'ag.fail')}</button><p className="text-muted">{t('ag.series2')}</p></div>;
}
export function StepCurve() {
  const a = useAgl();
  return <div className="text-sm"><p className="mb-2">{t('ag.curveHelp')}</p><table className="w-full"><thead className="text-left text-muted"><tr><th className="cell w-14">{t('ag.step')}</th><th className="cell">{t('ag.amps')}</th><th className="cell">{t('ag.light')}</th></tr></thead><tbody>{[1, 2, 3, 4, 5].map((n) => <tr key={n} className={a?.autoStep === n ? 'bg-panel2 font-medium' : ''}><td className="cell">{n}</td>{[[STEP_AMPS[n]! / 6.6, fmt(STEP_AMPS[n]!)], [STEP_LIGHT[n]!, fmt(STEP_LIGHT[n]! * 100, 1)]].map(([v, s], i) => <td key={i} className="cell"><span className="flex items-center gap-2"><span className="h-3 rounded-r" style={{ width: `${(v as number) * 55}%`, minWidth: 2, background: i ? 'var(--s4)' : 'var(--s1)' }} />{s}</span></td>)}</tr>)}</tbody></table></div>;
}

/** The landing category of one direction with every condition that it needs. */
export function Category({ rw }: { rw: '09' | '27' }) {
  const n = useNav(), w = useMod<WeatherState>('weather'), select = useTwin((s) => s.select), use = useMod<TrafficState>('traffic')?.rwy.use;
  if (!n || !w) return null;
  const cat = n.cat[rw], m = minima(cat), ok = w.vis >= m.rvr && w.ceiling >= m.dh;
  return (
    <div className="min-w-0 text-sm"><h3 className="text-base font-semibold">{t('nv.runway', { n: rw })}{use === rw && <span className="ml-2 text-sm font-normal text-muted">{t('tf.inuse')}</span>}</h3>
      <p className="my-1 text-2xl font-semibold" data-cat={cat}>{t(`cat.${['none', 'one', 'two'][cat]}`)}</p><p className="text-muted">{t('nv.min', m)}</p><p className="mb-2"><Status tone={ok ? 'ok' : 'crit'}>{t(ok ? 'nv.ok' : 'nv.notok')}</Status></p>
      {([1, 2] as const).map((lvl) => { const l = n.need[rw].filter((x) => x.for === lvl); return l.length > 0 && <div key={lvl}><h4 className="mt-2 font-semibold text-muted">{t(`nv.n${lvl}`)}</h4><ul className="space-y-0.5">{l.map((x) => <li key={x.k}><button className="text-left" onClick={() => select(x.asset)}><Status tone={x.ok ? 'ok' : 'crit'}>{t(`nv.k.${x.k}`)}</Status></button></li>)}</ul></div>; })}</div>
  );
}

/** Beams from the side and from above, with the aircraft that use them, and the instrument of one pilot. */
export function Beams() {
  const tr = useMod<TrafficState>('traffic'), n = useNav(), now = useTwin((s) => s.snap!.t), [box, w] = useWidth<HTMLDivElement>(), [pick, setPick] = useState<string>();
  if (!tr || !n) return null;
  const list = Object.values(tr.flights).filter((f) => f.st === 'final' && f.m).map((f) => { const P = getPath(f.m!.p), po = poseAt(f.m!, now, 0); return { f, nm: Math.max(0, (P.mark.thr! - f.m!.s) / NM), ft: Math.max(0, po.y * 3.281), off: po.z, rw: (P.mark.thr! > 0 && po.x < 0 ? '09' : '27') as '09' | '27' }; }).sort((a, b) => a.nm - b.nm);
  const cur = list.find((x) => x.f.id === pick) ?? list[0], rw = cur?.rw ?? tr.rwy.use, L = n.u[`LOC-${rw}`]!, G = n.u[`GP-${rw}`]!;
  const M = 34, S = 170, T = 110, X = (nm: number) => w - M - ((w - 2 * M) * nm) / 12, Y = (ft: number) => S - 22 - ((S - 44) * ft) / 4600, dev = (u: typeof L) => Math.max(-2.5, Math.min(2.5, (u.dev / 75) * 2.5));
  const dot = (x: (typeof list)[number], y: number) => <g key={x.f.id} role="button" tabIndex={0} aria-label={flightNo(x.f)} style={{ cursor: 'pointer' }} onClick={() => setPick(x.f.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPick(x.f.id); } }}><circle cx={X(x.nm)} cy={y} r={14} fill="transparent" /><circle cx={X(x.nm)} cy={y} r={6} fill="var(--accent)" stroke={cur === x ? 'var(--ink)' : 'var(--panel)'} strokeWidth={2} /><text x={X(x.nm)} y={y - 11} textAnchor="middle" stroke="var(--panel)" strokeWidth={3} paintOrder="stroke">{flightNo(x.f)}</text></g>;
  const beam = (a: number) => 6076 * 12 * Math.tan((a * Math.PI) / 180);
  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_15rem]"><div ref={box} className="min-w-0">
      <h3 className="text-sm font-semibold text-muted">{t('nv.side')}</h3>
      <svg width={w} height={S} className="block" role="group" aria-label={t('nv.side')} fontSize={12} fill="var(--ink)">{G.ok && <path d={`M${X(0)} ${Y(0)}L${X(12)} ${Y(beam(3.35))}V${Y(beam(2.65))}Z`} fill="var(--ok)" opacity={0.28} />}<line x1={X(0)} y1={Y(0)} x2={X(12)} y2={Y(beam(3))} stroke={G.ok ? 'var(--ok)' : 'var(--off)'} strokeDasharray="6 5" strokeWidth={2} /><line x1={M} x2={w - 4} y1={Y(0)} y2={Y(0)} stroke="var(--line)" strokeWidth={3} />{[0, 3, 6, 9, 12].map((k) => <text key={k} x={X(k)} y={S - 4} textAnchor="middle" fill="var(--muted)">{k} NM</text>)}{list.map((x) => dot(x, Y(x.ft)))}</svg>
      <h3 className="mt-1 text-sm font-semibold text-muted">{t('nv.top')}</h3>
      <svg width={w} height={T} className="block" role="group" aria-label={t('nv.top')} fontSize={12} fill="var(--ink)">{L.ok && <path d={`M${w - M + 22} ${T / 2 + 6}L${X(12)} ${T / 2 - 34}V${T / 2 + 46}Z`} fill="var(--ok)" opacity={0.28} />}<line x1={X(12)} x2={w - M} y1={T / 2 + 6} y2={T / 2 + 6} stroke={L.ok ? 'var(--ok)' : 'var(--off)'} strokeDasharray="6 5" strokeWidth={2} /><rect x={w - M} y={T / 2 + 2} width={M - 6} height={8} fill="var(--off)" />{list.map((x) => dot(x, T / 2 + 6 + (x.off / 400) * 40))}</svg></div>
      <div className="text-sm">{!cur ? <p className="text-muted">{t('nv.noAircraft')}</p> : <><h3 className="font-semibold">{t('nv.instrument', { no: flightNo(cur.f) })}</h3>
        <svg viewBox="-80 -80 160 160" className="my-2 w-44" role="img" aria-label={t('nv.instrument', { no: flightNo(cur.f) })}><circle r={76} fill="#10181c" stroke="var(--off)" strokeWidth={3} />{[-2, -1, 1, 2].map((k) => <g key={k} fill="none" stroke="#c8d4da" strokeWidth={1.6}><circle cx={k * 24} cy={0} r={3.4} /><circle cx={0} cy={k * 24} r={3.4} /></g>)}<circle r={5} fill="none" stroke="#c8d4da" strokeWidth={2} />
          {L.ok ? <line x1={dev(L) * 24} x2={dev(L) * 24} y1={-58} y2={58} stroke="#7fe0a0" strokeWidth={4} /> : <g><rect x={-34} y={-62} width={68} height={20} fill="#d2362a" /><text textAnchor="middle" y={-48} fontSize={11} fontWeight={700} fill="#fff">{t('nv.flag')}</text></g>}{G.ok ? <line y1={dev(G) * 24} y2={dev(G) * 24} x1={-58} x2={58} stroke="#7fe0a0" strokeWidth={4} /> : <g><rect x={-34} y={42} width={68} height={20} fill="#d2362a" /><text textAnchor="middle" y={56} fontSize={11} fontWeight={700} fill="#fff">{t('nv.flag')}</text></g>}</svg>
        <p>{t('nv.dist')}: {fmt(cur.nm)} NM<br />{t('nv.height')}: {fmt(cur.ft, 0)} ft</p></>}<p className="mt-2 flex items-center gap-2"><svg width="64" height="14" aria-hidden>{[0, 1, 2, 3].map((i) => <circle key={i} cx={8 + i * 16} cy={7} r={5.5} fill={i < 2 ? '#fff' : '#e5372a'} stroke="var(--off)" />)}</svg></p><p className="text-muted">{t('nv.papi')}</p></div></div>
  );
}
export function NavTable() {
  const n = useNav(), select = useTwin((s) => s.select); if (!n) return null;
  return <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{Object.entries(n.u).map(([id, u]) => { const d = NAVID.get(id)!; return <li key={id} className="flex flex-wrap items-center gap-x-3 border-b border-line pb-1"><button className="mr-auto text-left underline" onClick={() => select(id)}>{nameOf(id)}</button>{d.pair && u.ok && <span className="text-muted">{t('nv.txn', { n: u.tx })}, {t(u.ready ? 'nv.reserve' : 'nv.noReserve')}</span>}<Status tone={!u.ok ? 'crit' : d.pair && !u.ready ? 'warn' : 'ok'}>{t(u.ok ? 'nv.works' : 'nv.off')}</Status></li>; })}</ul>;
}
/** The four effects of the weather on the airport, with the ones that act now marked. */
export function WeatherEffects() {
  const w = useMod<WeatherState>('weather'), use = useMod<TrafficState>('traffic')?.rwy.use; if (!w) return null;
  const l: [string, boolean, string?][] = [['wind', true, `${use}`], ['rain', w.rain > 0.3], ['vis', w.vis < 800], ['storm', w.lightning]];
  return <ul className="space-y-1 text-sm">{l.map(([k, on, x]) => <li key={k}><Status tone={on ? (k === 'wind' ? 'info' : 'warn') : 'off'}>{t(`nv.eff.${k}`)}{x && `: ${x}`}</Status></li>)}</ul>;
}
function NavPanel({ asset }: { asset: AssetDef }) {
  const u = useNav()?.u[asset.id], d = NAVID.get(asset.id); if (!u || !d) return null;
  return <p><Status tone={!u.ok ? 'crit' : d.pair && !u.ready ? 'warn' : 'ok'}>{t(u.ok ? 'nv.works' : 'nv.off')}{d.pair && u.ok && `. ${t('nv.txn', { n: u.tx })}, ${t(u.ready ? 'nv.reserve' : 'nv.noReserve')}`}</Status></p>;
}
for (const k of ['localizer', 'glidepath', 'dme', 'surfaceradar', 'mlat', 'rvr']) ASSET_PANELS[k] = NavPanel;
