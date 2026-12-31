import { useState } from 'react';
import { Link } from 'react-router';
import { Page, PointList, Section, Status, fmt } from '../components/ui';
import { AlarmList } from '../components/alarms';
import { FlightActions, flightNo, FlightState, reasonText, TurnGantt, useStands, useTraffic, Waits } from '../components/flight';
import { FLEET, type VehicleKind } from '@/engine/systems/stands';
import { PARKED } from '@/engine/flights';
import { hm } from '@/engine/time';
import { send } from '@/twin/store';
import { StandPlan } from '../components/standplan';
import { t } from '@/i18n';

function Vehicles() {
  const st = useStands()!, list = Object.values(st.v);
  return (
    <table className="cards text-sm"><thead className="text-muted"><tr><th className="cell">{t('st.kind')}</th><th className="cell">{t('st.total')}</th><th className="cell">{t('st.busy')}</th><th className="cell">{t('st.out')}</th><th className="cell">{t('st.short')}</th></tr></thead>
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
