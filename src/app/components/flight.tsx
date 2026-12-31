import { Link } from 'react-router';
import { useState } from 'react';
import type { TrafficState } from '@/engine/systems/traffic';
import type { StandsState } from '@/engine/systems/stands';
import { AIR, depDelay, GONE, PARKED, PRE, type Flight } from '@/engine/flights';
import { AIRLINE, CITY, TYPES } from '@/seed/fleet';
import { STANDS } from '@/seed/site';
import { hm } from '@/engine/time';
import { has, t } from '@/i18n';
import { useMod, useTwin } from '@/twin/store';
import { CmdButton, ITEM_PANELS } from './asset';
import { fmt, Status, type Tone } from './ui';
import { useWhy } from './why';

export const useTraffic = () => useMod<TrafficState & { doneCount: number }>('traffic');
export const useStands = () => useMod<StandsState>('stands');
export const flightNo = (f: Flight) => (f.aibt || f.st === 'cancelled' ? f.depNo : f.arrNo);
export const cityName = (code: string) => CITY.get(code)?.name ?? code;
export const reasonText = (why: string) => t(`reason.${why}`);
/** Expected time on the stand. */
export const eibt = (f: Flight) => f.aibt ?? Math.max(f.sta, f.eta + 560);
/** Expected time off the stand. */
export const eobt = (f: Flight) => f.aobt ?? Math.max(f.std, f.tobt ?? 0, f.aibt ? 0 : eibt(f) + TYPES[f.type]!.turn * 52);

export function flightTone(f: Flight, now: number): Tone {
  if (f.st === 'cancelled' || f.st === 'diverted' || f.emergency) return 'crit';
  if (f.st === 'goaround' || f.st === 'holding' || f.hold || depDelay(f, now) > 900) return 'warn';
  return GONE.includes(f.st) ? 'off' : 'ok';
}
export function FlightState({ f }: { f: Flight }) {
  const now = useTwin((s) => s.snap!.t);
  return <Status tone={flightTone(f, now)}>{t(`fs.${f.st}`)}</Status>;
}
export function DelayText({ s }: { s: number }) { const m = Math.round(s / 60); return m > 3 ? <Status tone={m > 15 ? 'warn' : 'info'}>{`+${t('fl.min', { n: m })}`}</Status> : <span className="text-muted">{t('fl.ontime')}</span>; }

/** Why a flight waits now, with a link to the chain of causes. */
export function Waits({ f }: { f: Flight }) {
  const { open, locked } = useWhy();
  if (!f.why || GONE.includes(f.st)) return null;
  return <span className="text-sm">{t('fl.waits', { why: reasonText(f.why) })}{f.whyEv && !locked ? <> <button className="text-accent underline underline-offset-2" onClick={() => open(f.whyEv!)}>{t('al.why')}</button></> : null}</span>;
}

/** The actions of a controller for one flight. Only possible actions are shown. */
export function FlightActions({ f, small }: { f: Flight; small?: boolean }) {
  const auto = useTraffic()?.autoPush, now = useTwin((s) => s.snap!.t);
  const [stand, setStand] = useState('');
  const canHold = !GONE.includes(f.st) && !AIR.includes(f.st) && !['landed', 'lineup', 'takeoff'].includes(f.st);
  const wide = TYPES[f.type]!.size === 'E', canMove = PRE.includes(f.st) || ['final', 'landed', 'taxiin'].includes(f.st);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {f.st === 'ready' && !auto && !f.approved && now >= (f.tsat ?? 0) && <CmdButton type="flight.push" target={f.id}>{t('fl.push')}</CmdButton>}
      {f.st === 'final' && <CmdButton type="flight.goaround" target={f.id}>{t('fl.ga')}</CmdButton>}
      {canHold && <CmdButton type="flight.hold" target={f.id} args={{ on: !f.hold }}>{t(f.hold ? 'fl.release' : 'fl.hold')}</CmdButton>}
      {(f.st === 'holding' || f.st === 'inbound') && <CmdButton type="flight.divert" target={f.id}>{t('fl.divert')}</CmdButton>}
      {!small && f.st === 'scheduled' && <CmdButton type="flight.cancel" target={f.id}>{t('fl.cancel')}</CmdButton>}
      {!small && canMove && <span className="flex items-center gap-1"><select className="field text-sm" aria-label={t('fl.move')} value={stand} onChange={(e) => setStand(e.target.value)}><option value="">{t('fl.move')}</option>{STANDS.filter((s) => s.id !== f.stand && !!s.cargo === f.cargo && (!wide || s.size === 'E')).map((s) => <option key={s.id}>{s.id}</option>)}</select>{stand && <CmdButton type="flight.stand" target={f.id} args={{ stand }}>{t('c.apply')}</CmdButton>}</span>}
      {!small && ['taxiin', 'taxiout'].includes(f.st) && f.route && <span className="flex items-center gap-1"><span className="text-sm text-muted">{t('fl.via')}</span>{[['L1', 'A-960'], ['L2', 'A-460'], ['L3', 'A0'], ['L4', 'A460'], ['L5', 'A960']].map(([n, via]) => <CmdButton key={n} type="flight.route" target={f.id} args={{ via: via! }}>{n}</CmdButton>)}</span>}
    </div>
  );
}

/** Planned or real time of each A-CDM milestone. */
export function milestonePlan(f: Flight): number[] {
  const T = TYPES[f.type]!, i = f.sta;
  return [f.std - 10800, f.std - 7200, i - 560 - ((CITY.get(f.from)?.nm ?? 500) / 430) * 3600, i - 2060, i - 560, i - 300, i, i + 60, f.std - 2400, f.std - 1800, f.std - (T.size === 'E' ? 52 : 38) * 60, f.std - 240, f.std - 120, f.std, f.std, f.std + 900];
}
export function Milestones({ f }: { f: Flight }) {
  const plan = milestonePlan(f), late = Math.max(0, f.aibt ? 0 : eibt(f) - f.sta), lateD = Math.max(0, eobt(f) - f.std);
  const next = f.ms.findIndex((x, i) => x === null && f.ms.slice(i).every((y) => y === null));
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t('fl.acdm')}>
      <table className="text-sm"><thead><tr className="text-muted"><th className="cell">#</th><th className="cell">{t('fl.acdm')}</th><th className="cell">{t('fl.planned')}</th><th className="cell">{t('fl.est')}</th><th className="cell">{t('fl.act')}</th></tr></thead>
        <tbody>{plan.map((p, i) => { const real = f.ms[i], est = p + (i < 2 || (i >= 8 && i < 10) ? 0 : i < 8 ? late : lateD); return (
          <tr key={i} className={i === next ? 'bg-panel2 font-semibold' : ''}><td className="cell text-muted">{i + 1}</td><td className="cell">{t(`ms.${i + 1}`)}</td><td className="cell">{hm(p)}</td><td className="cell">{real === null ? hm(est) : ''}</td><td className="cell">{real === null || real === undefined ? '–' : hm(real)}</td></tr>); })}</tbody></table>
    </div>
  );
}

/** Tasks of the turnaround as bars. The critical path has a thick outline. */
export function TurnGantt({ f }: { f: Flight }) {
  const now = useTwin((s) => s.snap!.t), T = f.tasks;
  if (!T) return null;
  const start = (x: (typeof T)[number]) => x.t0 ?? Math.max(now, x.est - x.d), end = (x: (typeof T)[number]) => x.t1 ?? Math.max(x.est, now);
  const a = Math.min(f.aibt ?? now, ...T.map(start)), b = Math.max(f.std, ...T.map(end)) + 120, X = (v: number) => `${((v - a) / (b - a)) * 100}%`;
  return (
    <div className="text-sm">
      {T.map((x) => (
        <div key={x.k} className="grid min-h-7 grid-cols-[6.5rem_1fr] items-center gap-2 border-b border-line/60">
          <span className={x.crit ? 'font-semibold' : 'text-muted'}>{t(`task.${x.k}`)}</span>
          <div className="relative h-5">
            <div title={`${hm(start(x))}–${hm(end(x))}${x.why ? `, ${reasonText(x.why)}` : ''}`} className={`absolute inset-y-0.5 min-w-1 overflow-hidden rounded-sm ${x.st === 2 ? 'bg-off' : x.st === 1 ? 'bg-accent' : 'border border-dashed border-accent'} ${x.crit ? 'outline-2 outline-warn' : ''}`} style={{ left: X(start(x)), width: `${Math.max(0.5, ((end(x) - start(x)) / (b - a)) * 100)}%` }} />
            <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: X(now) }} aria-hidden /><div className="absolute inset-y-0 w-0.5 bg-warn" style={{ left: X(f.std) }} aria-hidden />
            {x.why && x.st < 2 && <span className="pointer-events-none absolute inset-y-0 right-0 truncate rounded bg-panel/90 px-1 text-xs leading-5">{reasonText(x.why)}</span>}
          </div>
        </div>
      ))}
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><i className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-off" />{t('st.k.done')}</span><span><i className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-accent" />{t('st.k.run')}</span><span><i className="mr-1 inline-block h-2.5 w-4 rounded-sm border border-dashed border-accent" />{t('st.k.plan')}</span><span><i className="mr-1 inline-block h-2.5 w-4 rounded-sm outline-2 outline-warn" />{t('fl.crit')}</span>
        <span><i className="mr-1 inline-block h-3 w-0.5 bg-ink" />{t('st.now')} {hm(now)}</span><span><i className="mr-1 inline-block h-3 w-0.5 bg-warn" />{t('st.std')} {hm(f.std)}</span>
      </div>
    </div>
  );
}

export function FlightFacts({ f }: { f: Flight }) {
  const now = useTwin((s) => s.snap!.t), T = TYPES[f.type]!, row = (k: string, v: React.ReactNode) => <div className="contents"><dt className="text-muted">{t(k)}</dt><dd>{v}</dd></div>;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm max-md:grid-cols-[7.5rem_1fr]">
      {row('fl.airline', AIRLINE.get(f.airline)!.name)}{row('fl.type', `${t(`type.${f.type}`)}, ${t(`wake.${T.wake}`)}`)}{row('fl.reg', f.reg)}
      {row('fl.arr', `${f.arrNo}, ${cityName(f.from)}, ${hm(f.sta)}`)}{row('fl.dep', `${f.depNo}, ${cityName(f.to)}, ${hm(f.std)}`)}
      {row('fl.stand', f.stand)}{!f.cargo && row('fl.pax', t('fl.paxv', { in: f.paxIn, out: f.paxOut }))}
      {f.tobt !== undefined && !f.aobt && row('fl.tobt', hm(f.tobt))}{f.tsat !== undefined && !f.aobt && row('fl.tsat', hm(f.tsat))}
      {row('fl.delay', <DelayText s={PRE.includes(f.st) ? eibt(f) - f.sta : depDelay(f, now)} />)}
      {f.m && f.m.v > 0.3 && row('fl.speed', `${fmt(f.m.v * 1.944, 0)} kt`)}
      {f.apu > 1 && row('fl.apuT', t('fl.apu', { kg: fmt(f.apu, 0) }))}
    </dl>
  );
}
ITEM_PANELS.AC = function AircraftPanel({ id }) {
  const f = useTraffic()?.flights[id];
  if (!f) return <p className="text-muted">{t('fl.gone')}</p>;
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><FlightState f={f} /><Waits f={f} /></div>
      <FlightFacts f={f} />
      <FlightActions f={f} />
      {f.tasks && PARKED.includes(f.st) && <><h3 className="mt-2 font-semibold text-muted">{t('fl.turn')}</h3><TurnGantt f={f} /></>}
      <Link className="btn text-sm" to={`/flights?f=${f.id}`}>{t('fl.acdm')}</Link>
    </div>
  );
};
ITEM_PANELS.VH = function VehiclePanel({ id }) {
  const v = useStands()?.v[id], tr = useTraffic(), select = useTwin((s) => s.select);
  if (!v) return null;
  const f = v.f ? tr?.flights[v.f] : undefined;
  return (
    <div className="space-y-2 text-sm">
      <p>{t(`vehabout.${v.k}`)}</p>
      <Status tone={v.out ? 'off' : f ? 'ok' : 'info'}>{v.out ? t('st.out') : f ? t('st.busy') : t('st.free')}</Status>
      {f && v.task && <p>{t(`task.${v.task}`)}: <button className="text-accent underline underline-offset-2" onClick={() => select(f.id)}>{flightNo(f)}</button>, {f.stand}</p>}
      <CmdButton type="vehicle.out" target={id} args={{ on: !v.out }}>{t(v.out ? 'st.back' : 'st.takeout')}</CmdButton>
    </div>
  );
};
export const hasReason = (w: string) => has(`reason.${w}`);
