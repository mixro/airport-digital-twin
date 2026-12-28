import { TANK_M3, FUEL_PUMPS, PITS, SECTIONS, TRUCK_L, VALVES } from '@/seed/fuel';
import { pierSection, type FuelView } from '@/engine/systems/fuel';
import type { StandsState } from '@/engine/systems/stands';
import type { TrafficState } from '@/engine/systems/traffic';
import type { WaterState } from '@/engine/systems/water';
import type { AssetDef } from '@/engine/types';
import { DRAIN, DRAIN_PUMPS } from '@/seed/water';
import { STAND } from '@/seed/site';
import { send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { Diagram } from './diagram';
import { flightNo } from './flight';
import { Flow, Pick } from './system';
import { fmt, nameOf, Status } from './ui';

export const useFuel = () => useMod<FuelView>('fuel');
export const useWater = () => useMod<WaterState>('water');
const pct = (l: number) => l / (TANK_M3 * 10);

const PX: Record<string, number> = { A: 640, B: 860 }, VX: Record<string, [number, number]> = { 'V-1': [560, 110], 'V-2': [640, 110], 'V-3': [860, 110], 'V-4': [1080, 110], 'V-5': [560, 330] };
/** The whole way of the fuel on one page. */
export function FuelDiagram() {
  const s = useFuel(), sel = useTwin((x) => x.selected), pts = useTwin((x) => x.snap?.points);
  if (!s) return null;
  const v = (id: string) => pts?.[id]?.v ?? 0, ring = (id: string) => (sel === id ? 'var(--accent)' : 'var(--ink)'), run = FUEL_PUMPS.filter((p) => s.pump[p]!.on).length, q = s.flow / 5000;
  const rate = (id: string) => { const x = s.sec[id]!; return x.live && x.bar > 1 ? (id === 'HS-1' ? q : id === 'HS-4' ? q * 0.4 : q * 0.6) : 0; };
  const pipe = (id: string, d: string) => <Pick key={id} id={id} label={`${nameOf(id)}: ${fmt(s.sec[id]!.bar, 1)} bar`}><path d={d} fill="none" stroke="transparent" strokeWidth={24} />{sel === id && <path d={d} fill="none" stroke="var(--accent)" strokeWidth={12} opacity={0.5} />}<Flow d={d} rate={rate(id)} tone="s1" w={5} dim={!s.sec[id]!.live} /></Pick>;
  const service = Object.keys(s.tk).find((k) => s.tk[k]!.st === 'service');
  return (
    <Diagram w={1120} h={420} label={t('fu.diagram')}>
      {([0, 1] as const).map((i) => { const y = 78 + i * 88, full = s.bay[i] > 0; return (
        <Pick key={i} id={`BAY-${i + 1}`}><rect x={10} y={y - 30} width={118} height={62} rx={6} fill="var(--panel2)" stroke={ring(`BAY-${i + 1}`)} strokeWidth={sel === `BAY-${i + 1}` ? 3 : 1} />
          <rect x={20} y={y - 18} width={64} height={22} rx={10} fill="none" stroke={full ? 'var(--ink)' : 'var(--off)'} strokeWidth={2} strokeDasharray={full ? undefined : '4 4'} />{full && <rect x={22} y={y - 16} width={Math.max(0, (60 * s.bay[i]) / 40000)} height={18} rx={8} fill="var(--s4)" />}{full && <path d={`M88 ${y - 12}h12l7 9v7H88Z`} fill="var(--ink)" />}
          <text x={20} y={y + 24} fontSize={15}>{full ? `${fmt(s.bay[i] / 1000, 0)} m³` : t('fu.empty')}</text></Pick>); })}
      {Object.entries(s.tk).map(([id, k], i) => {
        const x = 180 + i * 92, h = 150, f = pct(k.l) / 100;
        return <g key={id}>{k.st === 'receive' && <Flow d={`M128 ${s.bay[0] > 0 ? 78 : 166}H150V34H${x + 34}V48`} rate={s.bay.some((b) => b > 0) ? 1 : 0} tone="s4" w={4} />}{id === service && <Flow d={`M${x + 34} 206V236H468`} rate={run ? Math.max(0.3, q) : 0} tone="s1" w={5} />}
          <Pick id={id} label={`${nameOf(id)}: ${fmt(pct(k.l), 0)} %, ${t(`tank.${k.st}`)}`}><rect x={x} y={52} width={68} height={h} rx={5} fill="var(--panel2)" stroke={k.st === 'blocked' ? 'var(--crit)' : ring(id)} strokeWidth={sel === id || k.st === 'blocked' ? 3.5 : 1.5} /><rect x={x + 3} y={52 + (h - 3) * (1 - f)} width={62} height={(h - 3) * f} rx={3} fill="var(--s4)" opacity={k.st === 'service' ? 0.95 : 0.55} />{k.water > 150 && <rect x={x + 3} y={52 + h - 13} width={62} height={10} fill="var(--s1)" />}
            <text x={x + 34} y={120} textAnchor="middle" fontSize={17} fontWeight={700} stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">{fmt(pct(k.l), 0)} %</text><text x={x + 34} y={24} textAnchor="middle" fontSize={15}>{id}</text></Pick></g>;
      })}
      {FUEL_PUMPS.map((id, i) => { const x = 200 + i * 80, on = s.pump[id]!.on; return <Pick key={id} id={id} label={`${nameOf(id)}: ${t(on ? 'c.on' : 'c.off')}`}><circle cx={x} cy={262} r={21} fill={on ? 'var(--ok)' : 'var(--panel2)'} stroke={ring(id)} strokeWidth={sel === id ? 3.5 : 1.5} /><path d={`M${x - 7} 252l16 10-16 10Z`} fill={on ? 'var(--bg)' : 'var(--off)'} /><text x={x} y={302} textAnchor="middle" fontSize={14}>{id}</text></Pick>; })}
      <Flow d="M468 236V110H552" rate={run ? Math.max(0.3, q) : 0} tone="s1" w={5} /><Flow d="M468 236H520V110" rate={run ? Math.max(0.3, q) : 0} tone="s1" w={5} />
      {['FF-1', 'FF-2'].map((id, i) => { const x = 468 + i * 52, bad = v(`${id}.dp`) > 1; return <Pick key={id} id={id} label={`${nameOf(id)}: ${fmt(v(`${id}.dp`), 2)} bar`}><rect x={x - 17} y={158} width={34} height={34} rx={4} fill="var(--panel)" stroke={bad ? 'var(--crit)' : ring(id)} strokeWidth={bad || sel === id ? 3.5 : 1.5} /><path d={`M${x - 12} 165l24 20m-24 0l24-20`} stroke="var(--muted)" strokeWidth={1.5} /><text x={x} y={210} textAnchor="middle" fontSize={14} stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">{id}</text></Pick>; })}
      {pipe('HS-1', 'M568 110H632')}{pipe('HS-2', 'M648 110H852')}{pipe('HS-3', 'M868 110H1072')}{pipe('HS-4', 'M1080 118V330H568')}<Flow d="M552 330H494V240" rate={0} w={3} dim />
      {PITS.map((p) => {
        const i = Number(p.id[1]) - 1, x = PX[p.pier!]! + 22 + i * 29, id = `PIT-${p.id}`, spill = s.spill[p.id], shut = s.pit[p.id];
        return <Pick key={id} id={id} label={`${nameOf(id)}: ${t(spill ? 'fault.fuel_spill' : shut ? 'fu.pitClosed' : 'fu.pitReady')}`}><line x1={x} x2={x} y1={114} y2={152} stroke="var(--line)" strokeWidth={4} /><PitJob stand={p.id} x={x} /><circle cx={x} cy={162} r={10} fill={spill ? 'var(--crit)' : shut ? 'var(--off)' : 'var(--panel)'} stroke={ring(id)} strokeWidth={sel === id ? 3.5 : 1.5} />{shut !== undefined && !spill && <path d={`M${x - 5} 157l10 10`} stroke="var(--panel)" strokeWidth={2.5} />}{spill && <ellipse cx={x} cy={180} rx={14} ry={5} fill="var(--crit)" opacity={0.6} />}<text x={x} y={202} textAnchor="middle" fontSize={14}>{p.id}</text></Pick>;
      })}
      {VALVES.map((k) => { const [x, y] = VX[k.id]!, o = s.open[k.id]! && !s.test && !(s.esd && (k.id === 'V-1' || k.id === 'V-5')); return <Pick key={k.id} id={k.id} label={`${nameOf(k.id)}: ${t(o ? 'fu.vOpen' : 'fu.vShut')}`}><circle cx={x} cy={y} r={17} fill="transparent" /><path d={`M${x - 11} ${y - 9}L${x + 11} ${y + 9}V${y - 9}L${x - 11} ${y + 9}Z`} fill={o ? 'var(--ok)' : 'var(--panel)'} stroke={sel === k.id ? 'var(--accent)' : 'var(--ink)'} strokeWidth={sel === k.id ? 3 : 1.5} /><text x={x} y={y === 330 ? y + 28 : y - 18} textAnchor="middle" fontSize={15}>{k.id}</text></Pick>; })}
      {SECTIONS.map((q2) => { const [x, y] = { 'HS-1': [600, 145], 'HS-2': [750, 60], 'HS-3': [970, 60], 'HS-4': [820, 360] }[q2.id] as [number, number]; return <text key={q2.id} x={x} y={y} textAnchor="middle" fontSize={16} fontWeight={600} fill={s.sec[q2.id]!.bar < 5 ? 'var(--warn)' : 'var(--ink)'}>{q2.pier ? `${t(`fu.pier${q2.pier}`)}: ` : q2.id === 'HS-4' ? `${t('fu.back')}: ` : ''}{fmt(s.sec[q2.id]!.bar, 1)} bar</text>; })}
      {s.esd && <g><rect x={640} y={232} width={360} height={48} rx={8} fill="var(--panel)" stroke="var(--crit)" strokeWidth={3} /><text x={820} y={263} textAnchor="middle" fontSize={20} fontWeight={700} fill="var(--crit)">{t('alarm.FU_ESD')}</text></g>}
    </Diagram>
  );
}
function PitJob({ stand, x }: { stand: string; x: number }) {
  const s = useFuel(), tr = useMod<TrafficState>('traffic'), id = Object.keys(s?.job ?? {}).find((k) => tr?.flights[k]?.stand === stand), j = id ? s!.job[id] : undefined;
  return j && !j.truck && j.rate > 0 ? <Flow d={`M${x} 114V152`} rate={1.4} tone="s1" w={4} /> : null;
}
/** Red button and reset. */
export function EmergencyStop() {
  const s = useFuel(); if (!s) return null;
  return <div className="text-sm"><p className="mb-2">{t('fu.esdHelp')}</p><p className="mb-2"><Status tone={s.esd ? 'crit' : 'ok'}>{t(s.esd ? 'fu.esdOn' : 'fu.esdOff')}</Status></p>
    <div className="flex flex-wrap gap-2"><button className="btn min-h-12 border-crit font-semibold text-crit" disabled={!!s.esd} onClick={() => void send('fuel.estop', 'FUEL-1')}>{t('fu.esd')}</button><CmdButton type="fuel.reset" disabled={!s.esd}>{t('fu.esdReset')}</CmdButton></div></div>;
}
/** Aircraft that take fuel now: from the ground or from a truck. */
export function FuelJobs() {
  const s = useFuel(), tr = useMod<TrafficState>('traffic'), select = useTwin((x) => x.select), rows = Object.entries(s?.job ?? {}).map(([id, j]) => ({ f: tr?.flights[id], j })).filter((r) => r.f && r.f.tasks?.find((x) => x.k === 'fuel')?.st !== 2);
  if (!rows.length) return <p className="text-sm text-muted">{t('fu.none')}</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted"><th className="cell">{t('fl.no')}</th><th className="cell">{t('fu.way')}</th><th className="cell">{t('fu.done')}</th><th className="cell text-right">{t('fu.rate')}</th></tr></thead>
      <tbody>{rows.map(({ f, j }) => (
        <tr key={f!.id}><td className="cell"><button className="text-accent underline underline-offset-2" onClick={() => select(f!.id)}>{flightNo(f!)}</button> {f!.stand}</td><td className="cell">{t(j.truck ? 'fu.byTruck' : 'fu.byHydrant')}</td>
          <td className="cell min-w-32"><div className="h-2 rounded bg-panel2"><div className="h-2 rounded bg-accent" style={{ width: `${Math.min(100, (100 * j.kg) / j.need)}%` }} /></div><span className="text-muted">{fmt(j.kg / 1000, 1)} / {fmt(j.need / 1000, 1)} t</span></td><td className="cell text-right">{j.rate > 0 ? `${fmt(j.rate, 0)} l/min` : t(j.con < 120 ? 'fu.connect' : 'c.off')}</td></tr>))}</tbody></table></div>
  );
}
export function FuelTrucks() {
  const s = useFuel(), st = useMod<StandsState>('stands'), tr = useMod<TrafficState>('traffic');
  return <div className="text-sm"><p className="mb-2 text-muted">{t('fu.truckHelp')}</p><ul className="space-y-1">{Object.entries(s?.tr ?? {}).map(([id, l]) => { const v = st?.v[id], f = v?.f ? tr?.flights[v.f] : undefined; return <li key={id} className="flex items-center gap-2"><span className="w-28 shrink-0">{nameOf(id)}</span><div className="h-2 flex-1 rounded bg-panel2"><div className="h-2 rounded bg-accent" style={{ width: `${(100 * l) / TRUCK_L}%` }} /></div><span className="w-24 text-right text-muted">{f ? `${flightNo(f)} ${f.stand}` : v?.out ? t('re.at.out') : `${fmt(l / 1000, 0)} m³`}</span></li>; })}</ul></div>;
}
/** Tightness test: which section of the ring loses pressure? */
export function LeakFinder() {
  const s = useFuel(), now = useTwin((x) => x.snap?.t ?? 0), select = useTwin((x) => x.select); if (!s) return null;
  return (
    <div className="text-sm"><p className="mb-2">{t('fu.leakHelp')}</p>
      <div className="mb-2 flex flex-wrap items-center gap-2"><CmdButton type="fuel.test" disabled={!!s.test || !!s.esd}>{t('fu.testStart')}</CmdButton>{s.test && <Status tone="info">{t('fu.testRuns', { n: Math.max(0, 120 - (now - s.test.t0)) })}</Status>}</div>
      <table className="w-full"><thead><tr className="text-left text-muted"><th className="cell">{t('fu.section')}</th><th className="cell text-right">{t('fu.now')}</th><th className="cell">{t('fu.lost')}</th></tr></thead><tbody>{SECTIONS.map((q) => { const d = s.res?.drop[q.id]; return <tr key={q.id}><td className="cell"><button className="text-left text-accent underline underline-offset-2" onClick={() => select(q.id)}>{q.id}, {q.tag}</button></td><td className="cell text-right">{fmt(s.sec[q.id]!.bar, 1)} bar{!s.sec[q.id]!.live && !s.test && <span className="block text-muted">{t('fu.isolated')}</span>}</td><td className="cell">{d === undefined ? '–' : <Status tone={d > 0.5 ? 'crit' : 'ok'}>{fmt(d, 1)} bar, {t(d > 0.5 ? 'fu.leaks' : 'fu.tight')}</Status>}</td></tr>; })}</tbody></table>
      <h3 className="mt-3 mb-1 font-semibold text-muted">{t('fu.valves')}</h3><div className="flex flex-wrap gap-2">{VALVES.map((k) => <button key={k.id} className={`btn ${s.open[k.id] ? 'btn-on' : ''}`} aria-pressed={s.open[k.id]!} onClick={() => void send('fuel.valve', k.id, { on: !s.open[k.id] })}>{k.id}: {t(s.open[k.id] ? 'fu.vOpen' : 'fu.vShut')}</button>)}</div>
    </div>
  );
}
export function FuelAccount() {
  const s = useFuel(); if (!s) return null;
  const stock = s.total + Object.values(s.tr).reduce((a, b) => a + b, 0), rows: [string, number][] = [['start', s.c.start], ['received', s.c.received], ['given', -s.c.given], ['leaked', -s.c.leaked], ['spilled', -s.c.spilled], ['water', -s.c.water], ['stock', stock]];
  return <div className="text-sm"><p className="mb-2">{t('fu.accountHelp')}</p><table className="w-full"><tbody>{rows.map(([k, l]) => <tr key={k} className={k === 'stock' ? 'font-semibold' : ''}><td className="cell">{t(`fu.a.${k}`)}</td><td className="cell text-right whitespace-nowrap">{l < 0 ? '− ' : ''}{fmt(Math.abs(l) / 1000, 1)} m³</td></tr>)}</tbody></table></div>;
}
/** Rain, pumps, separator, pond and outlet as one line. */
export function Drains() {
  const s = useWater(), pts = useTwin((x) => x.snap?.points), sel = useTwin((x) => x.selected); if (!s) return null;
  const v = (id: string) => pts?.[id]?.v ?? 0, ring = (id: string) => (sel === id ? 'var(--accent)' : 'var(--ink)'), n = DRAIN_PUMPS.filter((p) => s.pumps[p]!.on).length, lvl = Math.min(1, s.vol / DRAIN.store), pond = Math.min(1, s.pond / DRAIN.pond), oil = v('POND-1.oil');
  return (
    <div className="text-sm"><p className="mb-1">{t('fu.drainsHelp')}</p>
      <Diagram w={760} h={210} label={t('fu.drains')} height={300}>
        <text x={62} y={24} textAnchor="middle" fontSize={16}>{t('fu.rain')}</text><path d="M30 38l-8 22m24-22l-8 22m24-22l-8 22m24-22l-8 22" stroke="var(--s1)" strokeWidth={3} opacity={v('SMP-1.inflow') > 20 ? 1 : 0.25} />
        <Pick id="SMP-1"><rect x={14} y={76} width={96} height={86} rx={4} fill="var(--panel2)" stroke={ring('SMP-1')} strokeWidth={sel === 'SMP-1' ? 3 : 1.5} /><rect x={17} y={76 + 83 * (1 - lvl)} width={90} height={83 * lvl} fill="var(--s1)" opacity={0.75} /><text x={62} y={126} textAnchor="middle" fontSize={17} fontWeight={700} stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">{fmt(lvl * 100, 0)} %</text></Pick>
        <Flow d="M110 120H300" rate={s.out / 1800} tone="s1" w={5} />{DRAIN_PUMPS.map((id, i) => <Pick key={id} id={id} label={`${nameOf(id)}: ${t(s.pumps[id]!.on ? 'c.on' : 'c.off')}`}><circle cx={150 + i * 48} cy={120} r={18} fill={s.pumps[id]!.on ? 'var(--ok)' : 'var(--panel2)'} stroke={ring(id)} strokeWidth={sel === id ? 3.5 : 1.5} /><text x={150 + i * 48} y={125} textAnchor="middle" fontSize={14} fill={s.pumps[id]!.on ? 'var(--bg)' : 'var(--ink)'} fontWeight={700}>{i + 1}</text></Pick>)}<text x={198} y={160} textAnchor="middle" fontSize={15}>{t('fu.pump')}: {n} / 3</text>
        <Pick id="OS-1"><rect x={300} y={84} width={110} height={72} rx={4} fill="var(--panel2)" stroke={ring('OS-1')} strokeWidth={sel === 'OS-1' ? 3 : 1.5} /><rect x={303} y={104} width={104} height={49} fill="var(--s1)" opacity={0.5} /><rect x={303} y={104} width={104} height={Math.min(49, 2 + s.sep / 40)} fill="var(--s4)" /><text x={355} y={176} textAnchor="middle" fontSize={15}>{t('fu.sep')}: {fmt(s.sep, 0)} l</text></Pick>
        <Flow d="M410 130H470" rate={s.out / 1800} tone="s1" w={5} />
        <Pick id="POND-1"><path d="M470 96H650L632 158H488Z" fill="var(--panel2)" stroke={oil > 5 ? 'var(--crit)' : ring('POND-1')} strokeWidth={oil > 5 || sel === 'POND-1' ? 3 : 1.5} /><path d={`M${488 - 18 * pond} ${157 - 60 * pond}H${632 + 18 * pond}L632 157H488Z`} fill="var(--s1)" opacity={0.6} /><text x={560} y={132} textAnchor="middle" fontSize={16} fontWeight={600} stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">{fmt(oil, 1)} mg/l</text><text x={560} y={176} textAnchor="middle" fontSize={15}>{t('fu.pond')}: {fmt(pond * 100, 0)} %</text></Pick>
        <Flow d="M641 140H748" rate={s.gate ? 0.6 : 0} tone="s1" w={5} /><Pick id="GV-1" label={`${nameOf('GV-1')}: ${t(s.gate ? 'fu.vOpen' : 'fu.vShut')}`}><rect x={680} y={s.gate ? 88 : 116} width={14} height={40} fill={s.gate ? 'var(--ok)' : 'var(--crit)'} stroke={ring('GV-1')} strokeWidth={sel === 'GV-1' ? 3 : 1.5} /><text x={692} y={176} textAnchor="middle" fontSize={15}>{t('fu.gate')}</text></Pick><text x={752} y={72} textAnchor="end" fontSize={14} fill="var(--muted)">{t('fu.river')} →</text>
      </Diagram>
      <p className="mt-1"><Status tone={s.flooded.length ? 'crit' : 'ok'}>{s.flooded.length ? `${t('fu.flooded')}: ${nameOf(`TWY-${s.flooded[0]!}`)}, ${fmt(s.depth, 0)} mm` : t('fu.dry')}</Status></p>
      <div className="mt-2 flex flex-wrap gap-2"><CmdButton type="weather.set" args={{ preset: 'storm' }}>{t('wx.storm')}</CmdButton><CmdButton type="weather.set" args={{ preset: 'clear' }}>{t('wx.clear')}</CmdButton><CmdButton type="drain.empty" disabled={s.sep < 5}>{t('fu.sepEmpty')}</CmdButton></div>
    </div>
  );
}

// Controls in the equipment panel
const three = (type: string, id: string, on: string, off: string, man: boolean | undefined) => <div className="flex flex-wrap gap-2">{([['fu.auto', { auto: true }, man === undefined], [on, { on: true }, man === true], [off, { on: false }, man === false]] as const).map(([k, args, now]) => <button key={k} className={`btn text-sm ${now ? 'btn-on' : ''}`} aria-pressed={now} onClick={() => void send(type, id, { ...args })}>{t(k)}</button>)}</div>;
type P = { asset: AssetDef };
function PumpPanel({ asset }: P) { const s = useFuel(); return s && three('fuel.pump', asset.id, 'fu.on', 'fu.off', s.pump[asset.id]!.man); }
function DrainPumpPanel({ asset }: P) { const s = useWater(); return s && three('drain.pump', asset.id, 'fu.on', 'fu.off', s.pumps[asset.id]!.man); }
function GatePanel({ asset }: P) { const s = useWater(); return s && three('drain.gate', asset.id, 'fu.open', 'fu.close', s.man); }
function ValvePanel({ asset }: P) { const s = useFuel(); return s && <div className="flex gap-2"><CmdButton type="fuel.valve" target={asset.id} args={{ on: true }} disabled={s.open[asset.id]!}>{t('fu.open')}</CmdButton><CmdButton type="fuel.valve" target={asset.id} args={{ on: false }} disabled={!s.open[asset.id]}>{t('fu.close')}</CmdButton></div>; }
function TankPanel({ asset }: P) { const s = useFuel(), k = s?.tk[asset.id]; return k ? <div><p className="mb-2"><Status tone={k.st === 'blocked' ? 'crit' : 'info'}>{t(`tank.${k.st}`)}</Status></p><div className="flex flex-wrap gap-2"><CmdButton type="fuel.service" target={asset.id} disabled={k.st !== 'ready'}>{t('fu.toService')}</CmdButton><CmdButton type="fuel.drain" target={asset.id} disabled={k.water < 5}>{t('fu.drain')}</CmdButton></div></div> : null; }
function PitPanel({ asset }: P) {
  const s = useFuel(), id = asset.id.slice(4), x = s?.spill[id]; if (!s) return null;
  return <div><p className="mb-2">{x ? <Status tone="crit">{t('fu.spillHere', { l: fmt(x.l, 0) })}</Status> : <Status tone={s.pit[id] ? 'off' : 'ok'}>{t(s.pit[id] ? 'fu.pitClosed' : 'fu.pitReady')}</Status>}{' '}{t('fu.section')}: {pierSection(STAND.get(id)!.id)}</p><div className="flex flex-wrap gap-2"><CmdButton type="fuel.pit" target={asset.id} args={{ on: true }} disabled={!s.pit[id]}>{t('fu.pitOpen')}</CmdButton><CmdButton type="fuel.pit" target={asset.id} args={{ on: false }} disabled={!!s.pit[id]}>{t('fu.pitClose')}</CmdButton><CmdButton type="fuel.estop" target={asset.id} disabled={!!s.esd}>{t('fu.esd')}</CmdButton></div></div>;
}
Object.assign(ASSET_PANELS, { fuelpump: PumpPanel, drainpump: DrainPumpPanel, outletgate: GatePanel, fuelvalve: ValvePanel, fueltank: TankPanel, pit: PitPanel });
