import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Bag, BagView } from '@/engine/systems/baggage';
import { bagTag, MAKEUPS, ZONE, ZONES } from '@/seed/baggage';
import { CAROUSELS } from '@/seed/site';
import { PARKED, type Flight } from '@/engine/flights';
import { hm, hms } from '@/engine/time';
import { query, send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';
import { ASSET_PANELS, CTL_SPEC, ITEM_PANELS } from './asset';
import { useWidth } from './chart';
import { Diagram } from './diagram';
import { cityName, useTraffic } from './flight';
import { Flow, Pick } from './system';
import { nameOf, Status, type Tone } from './ui';

export const useBags = () => useMod<BagView>('baggage');
CTL_SPEC.speed = () => ({ min: 40, max: 130, step: 5 });
type Z = BagView['z'][string];
export function zoneState(z: Z, supplied: boolean): { key: string; tone: Tone } {
  if (!supplied) return { key: 'nopower', tone: 'off' };
  if (z.clr) return { key: 'clr', tone: 'warn' };
  if (z.jam) return { key: z.iso ? 'iso' : 'jam', tone: 'crit' };
  if (z.es) return { key: 'estop', tone: 'crit' }; if (z.iso) return { key: 'iso', tone: 'warn' };
  if (!z.on) return { key: 'stop', tone: 'warn' };
  return z.held ? { key: 'held', tone: 'warn' } : { key: 'run', tone: 'ok' };
}
const useSupplied = () => useTwin((s) => s.snap?.supply['LV-BH']?.on ?? true);
export function ZoneState({ id }: { id: string }) { const z = useBags()?.z[id], ok = useSupplied(); if (!z) return null; const s = zoneState(z, ok); return <Status tone={s.tone}>{t(`bg.state.${s.key}`)}</Status>; }

type XY = [number, number];
const WIDE: Record<string, XY> = { 'CB-1': [0, 10], 'CB-2': [0, 80], 'CB-3': [0, 200], 'CB-4': [0, 270], 'TX-1': [0, 350], 'TL-1': [160, 45], 'TL-2': [160, 235], 'XR-1': [310, 45], 'XR-2': [310, 235], 'OPR-1': [460, 140], 'INS-1': [460, 330], 'SRT-1': [640, 45], 'SRT-2': [640, 235], 'MES-1': [800, 140], 'EBS-1': [640, 330] };
const TALL: Record<string, XY> = { 'CB-1': [0, 0], 'CB-2': [100, 0], 'CB-3': [200, 0], 'CB-4': [300, 0], 'TL-1': [50, 90], 'TL-2': [200, 90], 'TX-1': [300, 90], 'XR-1': [50, 180], 'XR-2': [200, 180], 'OPR-1': [300, 180], 'INS-1': [300, 270], 'SRT-1': [50, 270], 'SRT-2': [200, 270], 'MES-1': [0, 360], 'EBS-1': [300, 360] };
for (let i = 0; i < MAKEUPS; i++) { WIDE[`MU-${i + 1}`] = [980 + (i % 2) * 130, 10 + Math.floor(i / 2) * 80 + (i % 2) * 20]; TALL[`MU-${i + 1}`] = [(i % 4) * 100, 450 + Math.floor(i / 4) * 66]; }
CAROUSELS.forEach((_, i) => { WIDE[`CAR-${i + 1}`] = [160 + i * 160, 440]; TALL[`CAR-${i + 1}`] = [(i % 3) * 133, 610 + Math.floor(i / 3) * 66]; });
const LINKS: [string, string][] = [['CB-1', 'TL-1'], ['CB-2', 'TL-1'], ['CB-3', 'TL-2'], ['CB-4', 'TL-2'], ['TX-1', 'TL-2'], ['TL-1', 'XR-1'], ['TL-2', 'XR-2'], ['XR-1', 'SRT-1'], ['XR-2', 'SRT-2'], ['XR-1', 'OPR-1'], ['XR-2', 'OPR-1'], ['OPR-1', 'INS-1'], ['OPR-1', 'SRT-1'], ['OPR-1', 'SRT-2'], ['INS-1', 'SRT-2'], ['SRT-1', 'MES-1'], ['SRT-2', 'MES-1'], ['SRT-2', 'EBS-1'], ['EBS-1', 'SRT-1']];

/** All belts from check-in to the carts, with the number of bags on each. */
export function BagFlow() {
  const bg = useBags(), ok = useSupplied(), sel = useTwin((s) => s.selected), [box, w] = useWidth<HTMLDivElement>();
  if (!bg) return null;
  const tall = w < 760, P = tall ? TALL : WIDE, bw = tall ? 92 : 118, bh = 48, W = tall ? 396 : 1230, H = tall ? 740 : 500, off = tall ? 2 : 6;
  const line = (a: string, b: string, col = 'accent') => {
    const [x1, y1] = P[a]!, [x2, y2] = P[b]!, z = bg.z[a]!, live = z.on && !z.held && z.n > 0, d = bg.div, cross = d && ((a.startsWith('CB') && b === `TL-${3 - d}`));
    const target = cross ? `TL-${d}` : b, [x3, y3] = P[target] ?? [x2, y2];
    const p = tall || a[0] === 'S' || b === 'INS-1' || a === 'EBS-1' ? (Math.abs(x1 - x3) < 5 ? `M${x1 + bw / 2} ${y1 + (y3 > y1 ? bh : 0)} V${y3 + (y3 > y1 ? 0 : bh)}` : y1 === y3 ? `M${x1 + (x3 > x1 ? bw : 0)} ${y1 + bh / 2} H${x3 + (x3 > x1 ? 0 : bw)}` : `M${x1 + bw / 2} ${y1 + (y3 > y1 ? bh : 0)} V${(y1 + y3 + bh) / 2} H${x3 + bw / 2} V${y3 + (y3 > y1 ? 0 : bh)}`) : `M${x1 + bw} ${y1 + bh / 2} H${(x1 + bw + x3) / 2} V${y3 + bh / 2} H${x3}`;
    return <Flow key={`${a}${b}`} d={p} rate={live ? 1 : 0} tone={col} w={3} />;
  };
  const busX = tall ? 0 : 950;
  return (
    <div ref={box}><Diagram w={W + off * 2} h={H} label={t('bg.flow')} height={tall ? 780 : 520}><g transform={`translate(${off} 2)`}>
      {LINKS.map(([a, b]) => line(a, b))}
      {!tall && <g>{['SRT-1', 'SRT-2'].map((k) => <Flow key={k} w={3} rate={bg.z[k]!.on && bg.z[k]!.n ? 1 : 0} d={`M${P[k]![0] + bw} ${P[k]![1] + bh / 2} H${busX}`} />)}<Flow w={3} rate={1} d={`M${busX} 34 V316`} /><text x={1105} y={375} textAnchor="middle" fill="var(--muted)" fontSize={14}>{t('bg.toStand')} →</text><text x={75} y={470} textAnchor="middle" fill="var(--muted)" fontSize={14}>{t('bg.fromStand')} →</text></g>}
      {tall && <g fill="var(--muted)" fontSize={13}><text x={200} y={438} textAnchor="middle">↓ {t('kind.bagmakeup')} ↓</text><text x={200} y={600} textAnchor="middle">{t('bg.fromStand')} ↓</text></g>}
      {ZONES.map((d) => {
        const [x, y] = P[d.id]!, z = bg.z[d.id]!, s = zoneState(z, ok), full = Math.min(1, z.n / d.cap), c = s.tone === 'ok' ? 'var(--accent)' : `var(--${s.tone})`, bad = s.tone !== 'ok';
        return (
          <Pick key={d.id} id={d.id} label={`${nameOf(d.id)}: ${t(`bg.state.${s.key}`)}, ${z.n}`}>
            <rect x={x} y={y} width={bw} height={bh} rx={6} fill="var(--panel2)" stroke={sel === d.id ? 'var(--ink)' : bad ? c : 'var(--line)'} strokeWidth={sel === d.id || bad ? 3 : 1.5} />
            <rect x={x + 6} y={y + bh - 13} width={bw - 12} height={7} rx={3} fill="var(--bg)" /><rect x={x + 6} y={y + bh - 13} width={(bw - 12) * full} height={7} rx={3} fill={full > 0.9 ? 'var(--warn)' : c} />
            <text x={x + 7} y={y + 20} fontSize={13} fontWeight={600}>{d.id}</text><text x={x + bw - 7} y={y + 20} fontSize={14} fontWeight={700} textAnchor="end">{z.n}</text>
          </Pick>);
      })}
    </g></Diagram></div>
  );
}

/** The five steps that make it safe to take a stuck bag out. */
export function ZoneControl({ id }: { id: string }) {
  const z = useBags()?.z[id]; if (!z) return null;
  const step = (n: number, cmd: string, done: boolean, now: boolean) => <li key={n}><button className={`btn w-full justify-start text-sm ${done ? 'btn-on' : now ? 'border-2' : ''}`} onClick={() => void send(cmd, id)}>{n}. {t(`bg.s${n}`)}{done ? ' ✓' : ''}</button></li>;
  return (
    <div className="space-y-2 text-sm"><ZoneState id={id} />
      <h3 className="font-semibold text-muted">{t('bg.order')}</h3>
      <ol className="grid gap-1.5 sm:grid-cols-2">{step(1, 'bag.stop', !!z.stop, !!z.jam && !z.stop)}{step(2, 'bag.isolate', !!z.iso, !!z.stop && !z.iso && !!z.jam)}{step(3, 'bag.clear', !!z.stop && !z.jam && !z.clr, !!z.iso && !!z.jam)}{step(4, 'bag.release', !!z.stop && !z.iso && !z.jam, !!z.iso && !z.jam && !z.clr)}{step(5, 'bag.start', !z.stop && z.on, !!z.stop && !z.iso && !z.jam)}</ol>
      <p className="text-muted">{t('bg.orderHelp')}</p>
      <button className="btn border-crit text-sm text-crit" onClick={() => void send(z.es ? 'bag.reset' : 'bag.estop', id)}>{t(z.es ? 'bg.reset' : 'bg.estop')}</button>
    </div>
  );
}
export function Divert() {
  const bg = useBags(); if (!bg) return null;
  return <div className="text-sm"><div role="group" aria-label={t('bg.divert')} className="flex flex-wrap gap-2">{[0, 1, 2].map((k) => <button key={k} className={`btn text-sm ${bg.div === k ? 'btn-on' : ''}`} aria-pressed={bg.div === k} onClick={() => void send('bag.divert', 'BHS-1', { line: k })}>{t(`bg.div${k}`)}</button>)}</div><p className="mt-2 text-muted">{t('bg.divHelp')}</p></div>;
}
/** Owner, flight and every place of one bag. */
function BagWay({ bag }: { bag: Bag }) {
  const f = useTraffic()?.flights[bag.f];
  return <><h3 className="font-semibold">{t('bg.way', { n: bagTag(bag.i) })}</h3><p className="text-muted">{t('bg.ofFlight')} {f ? <Link className="text-accent underline underline-offset-2" to={`/flights?f=${f.id}`}>{f.depNo}</Link> : bag.f}. {t(bag.ok ? 'bg.owner' : 'bg.ownerNo')}.</p>
    <ol className="mt-1">{bag.h.flatMap((x, i) => (i % 2 ? [] : [<li key={i} className="flex gap-3 border-b border-line/60 py-1"><span className="w-16 text-muted">{Number(bag.h[i + 1]) > 0 ? hms(Number(bag.h[i + 1])) : ''}</span><span>{ZONE.has(String(x)) ? nameOf(String(x)) : t(`bg.p.${x}`)}</span></li>]))}</ol></>;
}
/** The panel of a bag in 3D. It asks the engine again every few seconds. */
ITEM_PANELS.BG = function BagPanel({ id }) {
  const [bag, setBag] = useState<Bag | null>(null), k = useTwin((s) => Math.floor((s.snap?.t ?? 0) / 5));
  useEffect(() => { let on = true; void query<Bag | null>({ q: 'mod', mod: 'baggage', name: 'bag', arg: bagTag(Number(id.slice(3))) }).then((b) => { if (on) setBag(b); }); return () => { on = false; }; }, [id, k]);
  const last = bag?.h[bag.h.length - 2];
  return bag ? <div className="text-sm"><BagWay bag={bag} />{last !== undefined && !ZONE.has(String(last)) && <p className="mt-2 text-muted">{t('bg.gone')}</p>}</div> : <p className="text-sm">{t('bg.none')}</p>;
};
/** Tracks one bag by its number. */
export function FindBag() {
  const [text, setText] = useState(''), [bag, setBag] = useState<Bag | null | undefined>();
  const find = async (v: string) => setBag(await query<Bag | null>({ q: 'mod', mod: 'baggage', name: 'bag', arg: v }));
  const any = async () => { const z = useTwin.getState().snap?.mods.baggage as BagView, busy = ZONES.filter((d) => z.z[d.id]!.n > 0 && d.kind !== 'carousel').sort((a, b) => (a.kind === 'trunk' ? 0 : 1) - (b.kind === 'trunk' ? 0 : 1)); for (const d of busy) { const l = await query<Bag[]>({ q: 'mod', mod: 'baggage', name: 'zone', arg: d.id }); if (l[0]) { setBag(l[0]); setText(bagTag(l[0].i)); return; } } setBag(null); };
  return (
    <div className="text-sm"><p className="mb-2 text-muted">{t('bg.findHelp')}</p>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void find(text); }}><input className="field w-36" aria-label={t('bg.find')} value={text} onChange={(e) => setText(e.target.value)} placeholder="MR 100200" /><button className="btn text-sm">{t('bg.search')}</button><button type="button" className="btn text-sm" onClick={() => void any()}>{t('bg.any')}</button></form>
      {bag === null && <p className="mt-2">{t('bg.none')}</p>}
      {bag && <div className="mt-3"><BagWay bag={bag} /><Link className="btn mt-2 text-sm" to={`/3d?asset=BG-${bag.i}`}>{t('bg.follow')}</Link></div>}
    </div>
  );
}
export function FlightBags({ f }: { f: Flight }) {
  const bg = useBags(), a = bg?.fl[f.id]; if (!bg || !a) return null;
  return <span className="text-sm">{t('bg.belts')} <b>{a.sys}</b>, {t('bg.cart').toLowerCase()} <b>{a.cart}</b>, {t('bg.hold').toLowerCase()} <b>{a.hold}</b>{a.left ? <>, <Status tone="warn">{t('bg.left').toLowerCase()} {a.left}</Status></> : null}</span>;
}
export function BagFlights() {
  const bg = useBags(), tr = useTraffic(), now = useTwin((s) => s.snap!.t); if (!bg || !tr) return null;
  const list = Object.values(tr.flights).filter((f) => bg.fl[f.id] && (PARKED.includes(f.st) || !f.aibt) && f.std > now - 3600).sort((a, b) => a.std - b.std).slice(0, 10);
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t('bg.flights')}><table className="cards text-sm sm:min-w-[32rem]"><thead className="text-muted"><tr>{['fl.no', 'px.time', 'bg.belts', 'bg.cart', 'bg.hold', 'bg.left', 'bg.makeup'].map((k) => <th key={k} className="cell">{t(k)}</th>)}</tr></thead>
      <tbody>{list.map((f) => { const a = bg.fl[f.id]!; return <tr key={f.id}><td className="cell"><Link className="text-accent underline underline-offset-2" to={`/flights?f=${f.id}`}>{f.depNo}</Link><div className="text-xs text-muted">{cityName(f.to)}</div></td><td className="cell">{hm(f.std)}</td><td className="cell">{a.sys}</td><td className="cell">{a.cart}</td><td className="cell">{a.hold}</td><td className="cell">{a.left ? <Status tone="warn">{a.left}</Status> : 0}</td>
        <td className="cell"><select className="field min-h-8 text-sm" aria-label={`${t('bg.makeup')} ${f.depNo}`} value={(bg.mu[f.id] ?? -1) + 1} onChange={(e) => void send('bag.makeup', f.id, { n: Number(e.target.value) })}><option value={0} disabled>–</option>{Array.from({ length: MAKEUPS }, (_, i) => <option key={i} value={i + 1}>MU-{i + 1}</option>)}</select></td></tr>; })}</tbody></table></div>
  );
}

const ZonePanel = ({ asset }: { asset: { id: string } }) => <ZoneControl id={asset.id} />;
for (const k of ['collector', 'trunk', 'xray', 'review', 'inspect', 'sorter', 'coding', 'store', 'makeup', 'transferin', 'carousel']) ASSET_PANELS[`bag${k}`] = ZonePanel;
ASSET_PANELS.bagsystem = () => <Divert />;
