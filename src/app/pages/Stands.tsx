import { useState } from 'react';
import { Link } from 'react-router';
import { Page, PointList, Section, Status, fmt } from '../components/ui';
import { AlarmList } from '../components/alarms';
import { eibt, eobt, FlightActions, flightNo, FlightState, reasonText, TurnGantt, useStands, useTraffic, Waits } from '../components/flight';
import { FLEET, type VehicleKind } from '@/engine/systems/stands';
import { GONE, PARKED, type Flight } from '@/engine/flights';
import { AIRLINE } from '@/seed/fleet';
import { STANDS } from '@/seed/site';
import { hm } from '@/engine/time';
import { send, useTwin } from '@/twin/store';
import { t } from '@/i18n';

const HOURS = 6;
/** One row for each stand. The outline is the plan, the filled bar is the real or expected time. */
function StandPlan({ onPick, sel }: { onPick: (f: Flight) => void; sel?: string }) {
  const tr = useTraffic()!, now = useTwin((s) => s.snap!.t), a = now - 3600, b = a + HOURS * 3600, X = (v: number) => ((Math.min(b, Math.max(a, v)) - a) / (b - a)) * 100;
  const ticks: number[] = []; for (let x = Math.ceil(a / 3600) * 3600; x < b; x += 3600) ticks.push(x);
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t('st.plan')}>
      <div className="min-w-[44rem]">
        <div className="relative ml-24 h-5 text-xs text-muted">{ticks.map((x) => <span key={x} className="absolute -translate-x-1/2" style={{ left: `${X(x)}%` }}>{hm(x)}</span>)}</div>
        {STANDS.map((s) => {
          const fl = Object.values(tr.flights).filter((f) => f.stand === s.id && !(GONE.includes(f.st) && !f.aobt) && eobt(f) > a && eibt(f) < b), shut = tr.standsClosed.includes(s.id);
          return (
            <div key={s.id} className="flex items-center border-t border-line/60">
              <button className="flex w-24 shrink-0 items-baseline gap-1.5 px-1 text-left text-sm hover:bg-panel2" title={t(shut ? 'st.open' : 'st.close')} onClick={() => void send('stand.close', `STAND-${s.id}`, { on: !shut })}><b className={shut ? 'text-warn' : ''}>{s.id}</b><span className="truncate text-xs text-muted">{shut ? t('st.closed') : t(`st.size.${s.size}`)}</span></button>
              <div className="relative h-7 min-w-0 flex-1">
                {ticks.map((x) => <i key={x} aria-hidden className="absolute inset-y-0 w-px bg-line/50" style={{ left: `${X(x)}%` }} />)}
                {fl.map((f) => { const s0 = X(eibt(f)), e0 = X(eobt(f)), late = eobt(f) - f.std > 900; return <span key={f.id}>
                  <i aria-hidden className="absolute inset-y-0.5 rounded border border-dashed border-muted" style={{ left: `${X(f.sta)}%`, width: `${X(f.std) - X(f.sta)}%` }} />
                  <button className={`absolute inset-y-1 overflow-hidden rounded px-1 text-left text-xs leading-5 font-semibold whitespace-nowrap ${f.aibt ? '' : 'opacity-65'} ${sel === f.id ? 'outline-2 outline-ink' : ''}`} style={{ left: `${s0}%`, width: `${Math.max(1, e0 - s0)}%`, background: AIRLINE.get(f.airline)!.accent, color: '#10181c' }} onClick={() => onPick(f)} title={`${f.arrNo}/${f.depNo} ${hm(eibt(f))}–${hm(eobt(f))}`}>{late ? '⚠ ' : ''}{f.aibt ? f.depNo : f.arrNo}</button></span>; })}
                <i aria-hidden className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${X(now)}%` }} />
              </div>
            </div>);
        })}
      </div>
    </div>
  );
}
function Vehicles() {
  const st = useStands()!, list = Object.values(st.v);
  return (
    <table className="text-sm"><thead className="text-muted"><tr><th className="cell">{t('st.kind')}</th><th className="cell">{t('st.total')}</th><th className="cell">{t('st.busy')}</th><th className="cell">{t('st.out')}</th><th className="cell">{t('st.short')}</th></tr></thead>
      <tbody>{(Object.keys(FLEET) as VehicleKind[]).map((k) => { const v = list.filter((x) => x.k === k), out = v.filter((x) => x.out).length, short = st.short[k] ?? 0; return (
        <tr key={k}><td className="cell">{t(`veh.${k}`)}</td><td className="cell">{v.length}</td><td className="cell">{v.filter((x) => x.f).length}</td>
          <td className="cell"><span className="flex items-center gap-1"><button className="btn min-h-7 px-2" aria-label={`${t('st.back')}: ${t(`veh.${k}`)}`} disabled={!out} onClick={() => void setOut(k, out - 1)}>−</button><b className="w-5 text-center">{out}</b><button className="btn min-h-7 px-2" aria-label={`${t('st.takeout')}: ${t(`veh.${k}`)}`} disabled={out >= v.length} onClick={() => void setOut(k, out + 1)}>+</button></span></td>
          <td className="cell">{short ? <Status tone="warn">{short}</Status> : '0'}</td></tr>); })}</tbody></table>
  );
}
const setOut = (kind: string, n: number) => send('fleet.out', 'GSE-1', { kind, n });

export default function Stands() {
  const tr = useTraffic(), st = useStands(), [id, setId] = useState<string>();
  if (!tr || !st) return <Page id="stands">{null}</Page>;
  const parked = Object.values(tr.flights).filter((f) => PARKED.includes(f.st) && f.tasks).sort((a, b) => a.std - b.std), f = tr.flights[id ?? ''] ?? parked[0];
  return (
    <Page id="stands">
      <div className="grid gap-3 2xl:grid-cols-2">
        <Section id="plan" title={t('st.plan')} className="2xl:col-span-2"><p className="mb-2 text-sm text-muted">{t('st.planHelp')}</p><StandPlan onPick={(x) => setId(x.id)} sel={f?.id} /></Section>
        <Section id="turn" title={f ? t('st.turn', { no: flightNo(f) }) : t('fl.turn')} tools={<select className="field text-sm" aria-label={t('st.pick')} value={f?.id ?? ''} onChange={(e) => setId(e.target.value)}>{f && !parked.includes(f) && <option value={f.id}>{flightNo(f)} {f.stand}</option>}{parked.map((x) => <option key={x.id} value={x.id}>{x.depNo}, {x.stand}</option>)}</select>}>
          {f ? <div className="space-y-3"><div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"><FlightState f={f} /><span>{t('fl.stand')} <b>{f.stand}</b></span>{f.tobt !== undefined && <span>{t('fl.tobt')} <b>{hm(f.tobt)}</b></span>}<Waits f={f} /><Link className="text-accent underline underline-offset-2" to={`/3d?asset=${f.id}&view=follow`}>{t('fl.follow3d')}</Link></div>
            {f.tasks ? <TurnGantt f={f} /> : <p className="text-sm text-muted">{t('st.notyet')}</p>}<p className="text-sm text-muted">{t('st.critHelp')}</p><FlightActions f={f} />
            {f.tasks?.some((x) => x.why && x.st < 2) && <p className="text-sm"><b>{t('st.reason')}:</b> {[...new Set(f.tasks.filter((x) => x.why && x.st < 2).map((x) => reasonText(x.why!)))].join(', ')}</p>}</div> : <p className="text-muted">{t('st.noone')}</p>}
        </Section>
        <Section id="veh" title={t('st.vehicles')}><p className="mb-2 text-sm text-muted">{t('st.vehHelp', { n: fmt(Object.keys(st.v).length, 0) })}</p><Vehicles /></Section>
        <Section id="values" title={t('tf.values')}><PointList ids={['standsused', 'busy', 'avgdelay'].map((x) => `GSE-1.${x}`)} /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="stands" /></Section>
      </div>
    </Page>
  );
}
