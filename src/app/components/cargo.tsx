import { cutoff, type CargoState, type Lot, type LotStage } from '@/engine/systems/cargo';
import type { LandsideState } from '@/engine/systems/landside';
import { GONE } from '@/engine/flights';
import { BUILDS, CARGO, DOCKS, SCANS } from '@/seed/cargo';
import { LAND, MODES } from '@/seed/landside';
import { hm } from '@/engine/time';
import { useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CmdButton } from './asset';
import { Diagram } from './diagram';
import { cityName, useTraffic } from './flight';
import { Flow, Pick } from './system';
import { fmt, nameOf, Status } from './ui';

export const useCargo = () => useMod<CargoState>('cargo');
export const useLandside = () => useMod<LandsideState>('landside');
const sum = (l: Lot[]) => l.reduce((a, x) => a + x.n, 0);

export function CargoFlow() {
  const s = useCargo(), sel = useTwin((x) => x.selected), bad = useTwin((x) => x.snap!.alarms), pts = useTwin((x) => x.snap!.points); if (!s) return null;
  const L = Object.values(s.l), at = (out: boolean, ...st: LotStage[]) => sum(L.filter((l) => l.out === out && st.includes(l.s))), hit = (id: string) => bad.some((a) => a.active && a.asset === id);
  const ring = (id: string) => ({ stroke: sel === id ? 'var(--accent)' : hit(id) ? 'var(--crit)' : 'var(--line)', strokeWidth: sel === id || hit(id) ? 3.5 : 1.5 });
  const W = 150, box = (x: number, y: number, name: string, n: number, wait = 0) => <g><rect x={x} y={y} width={W} height={76} rx={8} fill="var(--panel2)" stroke="var(--line)" /><text x={x + 12} y={y + 24} fontSize={15}>{name}</text><text x={x + 12} y={y + 54} fontSize={24} fontWeight={700}>{n}</text>{wait > 0 && <text x={x + W - 12} y={y + 54} textAnchor="end" fontSize={14} fill="var(--warn)">{t('cg.waits', { n: wait })}</text>}</g>;
  const dots = (ids: string[], x: number, y: number, gap: number) => ids.map((id, i) => { const on = L.some((l) => l.at === id); return <Pick key={id} id={id} label={`${nameOf(id)}: ${t(on ? 'c.on' : 'c.off')}`}><rect x={x + i * gap} y={y} width={gap - 4} height={26} rx={4} fill={on ? 'var(--accent)' : 'var(--panel)'} {...ring(id)} /><text x={x + i * gap + (gap - 4) / 2} y={y + 18} fontSize={13} textAnchor="middle" fill={on ? 'var(--on-accent)' : 'var(--muted)'}>{id.split('-')[1]}</text></Pick>; });
  const go = (n: number) => Math.min(2, n / 8);
  return (
    <Diagram w={1180} h={400} label={t('cg.flow')}>
      {([190, 380, 570, 760, 990] as const).map((x, i) => <Flow key={x} d={`M${x - 20} 78H${x + 20}`} rate={go([at(true, 'yard', 'dock'), at(true, 'scan'), at(true, 'build'), at(true, 'store'), at(true, 'ramp')][i]!)} tone="s1" />)}
      {box(20, 40, t('cg.s.road'), at(true, 'road'))}{box(210, 40, t('cg.s.dock'), at(true, 'dock'), at(true, 'yard'))}{box(400, 40, t('cg.s.scan'), at(true, 'scan'), at(true, 'scanq'))}{box(590, 40, t('cg.s.build'), at(true, 'build'), at(true, 'buildq'))}
      <Pick id="RACK-1"><rect x={780} y={40} width={190} height={250} rx={8} fill="var(--panel2)" {...ring('RACK-1')} /><text x={792} y={64} fontSize={15}>{t('cg.s.store')}</text><text x={792} y={94} fontSize={24} fontWeight={700}>{at(true, 'store') + at(false, 'store')}</text></Pick>
      {Array.from({ length: 24 }, (_, i) => <rect key={i} x={794 + (i % 8) * 21} y={106 + Math.floor(i / 8) * 17} width={18} height={14} rx={2} fill={i < ((at(true, 'store') + at(false, 'store')) / CARGO.rack) * 24 ? 'var(--s1)' : 'var(--panel)'} stroke="var(--line)" />)}
      <Pick id="CST-1" label={`${nameOf('CST-1')}: ${fmt(s.temp, 1)} °C`}><rect x={792} y={168} width={166} height={52} rx={6} fill="var(--panel)" {...ring('CST-1')} /><text x={802} y={188} fontSize={14}>{t('cg.cold')}</text><text x={802} y={210} fontSize={17} fontWeight={700} fill={s.temp > CARGO.coolMax ? 'var(--crit)' : 'var(--ink)'}>{fmt(s.temp, 1)} °C</text><text x={948} y={210} fontSize={14} textAnchor="end" fill="var(--muted)">{fmt(pts['CST-1.units']?.v ?? 0, 0)}</text></Pick>
      <Pick id="ETV-1"><rect x={792} y={232} width={166} height={44} rx={6} fill={at(true, 'ramp') ? 'var(--accent)' : 'var(--panel)'} {...ring('ETV-1')} /><text x={802} y={259} fontSize={14} fill={at(true, 'ramp') ? 'var(--on-accent)' : 'var(--ink)'}>{t('kind.etv')}</text></Pick>
      {box(1010, 40, t('cg.s.ramp'), at(true, 'ramp'))}
      {dots(DOCKS, 210, 126, 26)}{dots(SCANS, 400, 126, 50)}{dots(BUILDS, 590, 126, 26)}
      {box(1010, 268, t('cg.s.back'), at(false, 'ramp'))}<Flow d="M1010 306H500V152" rate={go(at(false, 'ramp', 'scanq', 'scan'))} tone="s4" /><Flow d="M820 290V340H170" rate={go(at(false, 'dock', 'yard'))} tone="s4" />{box(20, 300, t('cg.s.out'), at(false, 'yard', 'dock'))}
    </Diagram>
  );
}
export function CargoFlights() {
  const s = useCargo(), tr = useTraffic(), now = useTwin((x) => x.snap?.t ?? 0); if (!s || !tr) return null;
  const L = Object.values(s.l), list = Object.values(tr.flights).filter((f) => s.seen[f.id] && !GONE.includes(f.st) && !f.aobt).sort((a, b) => a.std - b.std).slice(0, 8); if (!list.length) return <p className="text-sm text-muted">{t('cg.none')}</p>;
  return (
    <div className="overflow-x-auto" tabIndex={0}><table className="cards w-full text-sm"><thead className="text-muted"><tr>{['fl.no', 'fl.city', 'fl.sched', 'cg.ready', 'cg.cut'].map((k) => <th key={k} className="cell">{t(k)}</th>)}<th className="cell" /></tr></thead>
      <tbody>{list.map((f) => { const mine = L.filter((l) => l.out && l.f === f.id), aboard = s.done[f.id] ?? 0, ready = sum(mine.filter((l) => l.s === 'store' || l.s === 'ramp')) + aboard, all = sum(mine) + aboard, left = Math.round((cutoff(f) + (s.wait[f.id] ?? 0) - now) / 60); return (
        <tr key={f.id} data-cargo={f.id}><td className="cell font-semibold whitespace-nowrap">{f.depNo}</td><td className="cell">{cityName(f.to)}</td><td className="cell">{hm(f.std)}</td>
          <td className="cell"><span className="flex items-center gap-2"><span className="flex h-3 w-24 overflow-hidden max-[359px]:hidden rounded bg-panel2"><span style={{ width: `${(100 * aboard) / Math.max(1, all)}%`, background: 'var(--ok)' }} /><span style={{ width: `${(100 * (ready - aboard)) / Math.max(1, all)}%`, background: 'var(--s1)' }} /></span><b className="whitespace-nowrap">{ready} / {all}</b></span></td>
          <td className="cell whitespace-nowrap">{left < 0 ? <span className="text-muted">{t('cg.cutOver')}</span> : <Status tone={left < 30 && ready < all ? 'warn' : 'ok'}>{t('cg.cutIn', { n: left })}</Status>}</td>
          <td className="cell"><span className="flex gap-2 max-[359px]:flex-wrap max-sm:justify-end sm:flex-wrap"><CmdButton type="cargo.first" target={f.id}>{t(s.first === f.id ? 'cg.isFirst' : 'cg.first')}</CmdButton>{f.cargo && <CmdButton type="cargo.wait" target={f.id}>{t('cg.wait')}</CmdButton>}</span></td></tr>); })}</tbody></table></div>
  );
}
export function CargoCount() { const s = useCargo(); if (!s) return null; return <table className="w-full text-sm"><tbody>{(['in', 'flown', 'landed', 'out', 'left', 'spoiled'] as const).map((k) => <tr key={k}><td className="cell">{t(`cg.c.${k}`)}</td><td className="cell text-right font-semibold">{s.c[k]}</td></tr>)}</tbody></table>; }
const ColdPanel = () => { const s = useCargo(); if (!s) return null; return s.box ? <Status tone="info">{t('cg.boxOn')}</Status> : <CmdButton type="cargo.cool">{t('cg.box')}</CmdButton>; };
ASSET_PANELS.coldstore = ColdPanel;

export function LandsideMap() {
  const s = useLandside(), sel = useTwin((x) => x.selected), bad = useTwin((x) => x.snap!.alarms), now = useTwin((x) => x.snap!.t); if (!s) return null;
  const hit = (id: string) => bad.some((a) => a.active && a.asset === id), ring = (id: string) => ({ stroke: sel === id ? 'var(--accent)' : hit(id) ? 'var(--crit)' : 'var(--line)', strokeWidth: sel === id || hit(id) ? 3.5 : 1.5 }), jam = Math.min(1, s.jam / 120), used = Math.min(LAND.bays, s.kerb.length);
  const node = (id: string, y: number, title: string, a: string, b: string) => <Pick id={id} label={`${title}: ${a}, ${b}`}><rect x={520} y={y} width={330} height={74} rx={8} fill="var(--panel2)" {...ring(id)} /><text x={534} y={y + 26} fontSize={16} fontWeight={700}>{title}</text><text x={534} y={y + 52} fontSize={15}>{a}</text><text x={838} y={y + 52} fontSize={14} textAnchor="end" fill="var(--muted)">{b}</text></Pick>;
  return (
    <Diagram w={1080} h={400} label={t('ls.map')}>
      <rect x={16} y={150} width={90} height={90} rx={8} fill="var(--panel2)" stroke="var(--line)" /><text x={61} y={201} textAnchor="middle" fontSize={16} fontWeight={700}>{t('ls.city')}</text>
      <Pick id="ROAD-1" label={`${nameOf('ROAD-1')}: ${fmt(s.speed, 0)} km/h`}><rect x={110} y={168} width={330} height={54} rx={4} fill="var(--off)" opacity={0.45} /><rect x={110} y={168} width={330} height={54} rx={4} fill="none" {...ring('ROAD-1')} /></Pick>
      <g pointerEvents="none"><rect x={440 - 330 * jam} y={168} width={330 * jam} height={54} fill="var(--crit)" opacity={0.35} />{Array.from({ length: 11 }, (_, i) => <rect key={i} x={118 + i * 29} y={i % 2 ? 176 : 200} width={17} height={9} rx={2} fill={i < 2 + (s.rate / LAND.cap) * 9 ? 'var(--ink)' : 'transparent'} />)}
        <text x={275} y={152} textAnchor="middle" fontSize={16} fontWeight={700}>{fmt(s.speed, 0)} km/h, {fmt(s.rate, 0)}/h</text>{s.jam > 1 && <text x={275} y={248} textAnchor="middle" fontSize={15} fill="var(--crit)">{t('ls.queue', { n: fmt(s.jam, 0) })}</text>}</g>
      {[53, 147, 241, 335].map((y) => <Flow key={y} d={`M440 195H480V${y}H520`} rate={s.jam > 5 ? 0.4 : 1} tone="s1" w={3} />)}
      {node('KERB-1', 16, nameOf('KERB-1'), t('ls.places', { n: used, m: LAND.bays }), t('ls.m.drop'))}{node('CARPARK-1', 110, nameOf('CARPARK-1'), t('ls.places', { n: fmt(s.park, 0), m: LAND.park }), t('ls.m.park'))}
      {node('TAXI-1', 204, nameOf('TAXI-1'), t('ls.wait', { n: fmt(s.taxi.wait, 0) }), t('cg.waits', { n: fmt(s.taxi.q, 0) }))}{node('BUS-1', 298, nameOf('BUS-1'), t('ls.nextBus', { n: Math.max(0, Math.ceil((s.bus.next - now) / 60)) }), t('cg.waits', { n: fmt(s.bus.q, 0) }))}
      {[53, 147, 241, 335].map((y) => <Flow key={y} d={`M850 ${y}H890V195H930`} tone="s1" w={3} />)}
      <rect x={930} y={120} width={134} height={150} rx={8} fill="var(--panel2)" stroke="var(--accent)" /><text x={997} y={201} textAnchor="middle" fontSize={17} fontWeight={700}>{t('ls.terminal')}</text>
    </Diagram>
  );
}
export function Modes() {
  const s = useLandside(); if (!s) return null; const max = Math.max(1, ...MODES.flatMap((m) => [s.c[m], s.o[m]]));
  return <div className="text-sm"><p className="mb-2 text-muted">{t('ls.modesHelp')}</p><ul className="space-y-2">{MODES.map((m) => <li key={m} className="grid grid-cols-[8rem_1fr] items-center gap-2"><span>{t(`ls.m.${m}`)}</span><span className="space-y-0.5">{([['c', 'in', 's1'], ['o', 'out', 's2']] as const).map(([k, n, c]) => <span key={k} className="flex items-center gap-2"><span className="h-3 rounded-r" style={{ width: `${(62 * s[k][m]) / max}%`, background: `var(--${c})` }} /><b>{fmt(s[k][m], 0)}</b><span className="text-muted">{t(`ls.${n}`)}</span></span>)}</span></li>)}</ul></div>;
}
export function RoadControls() {
  const s = useLandside(), now = useTwin((x) => x.snap!.t), acc = useTwin((x) => x.snap!.faults.some((f) => f.active && f.type === 'road_accident')); if (!s) return null;
  return (
    <div className="space-y-2 text-sm"><Status tone={s.delay > 600 ? 'crit' : s.delay > 240 ? 'warn' : 'ok'}>{s.delay > 120 ? t('ls.roadBad', { n: fmt(s.delay / 60, 0) }) : t('ls.roadOk')}</Status>
      {s.tow !== undefined && acc && <p>{t('ls.towGo', { n: Math.max(1, Math.ceil((s.tow - now) / 60)) })}</p>}
      <div className="flex flex-wrap gap-2"><CmdButton type="road.clear" target="ROAD-1" disabled={!acc || s.tow !== undefined}>{t('ls.tow')}</CmdButton><CmdButton type="bus.extra" target="BUS-1" args={{ on: !s.bus.extra }}>{t(s.bus.extra ? 'ls.busOff' : 'ls.busOn')}</CmdButton></div></div>
  );
}
ASSET_PANELS.accessroad = RoadControls; ASSET_PANELS.busstop = RoadControls;
