import { useSearchParams } from 'react-router';
import { Link } from 'react-router';
import { useMemo, useState } from 'react';
import { Page, Section, Tile, fmt } from '../components/ui';
import { cityName, DelayText, eibt, eobt, FlightActions, FlightFacts, flightNo, FlightState, Milestones, TurnGantt, useTraffic, Waits } from '../components/flight';
import { DelayReasons, usePunctuality } from '../components/punctuality';
import { depDelay, GONE, type Flight } from '@/engine/flights';
import { AIRLINE } from '@/seed/fleet';
import { hm } from '@/engine/time';
import { useTwin } from '@/twin/store';
import { FlightPeople } from '../components/pax';
import { FlightBags } from '../components/baggage';
import { t } from '@/i18n';
import { reveal } from '../phone';

export default function Flights() {
  const tr = useTraffic(), now = useTwin((s) => s.snap!.t), [params, setParams] = useSearchParams();
  const [side, setSide] = useState<'arr' | 'dep'>('arr'), [find, setFind] = useState(''), [al, setAl] = useState('');
  const flights = useMemo(() => Object.values(tr?.flights ?? {}), [tr]);
  const p = usePunctuality(), sel = tr?.flights[params.get('f') ?? ''], pick = (f: Flight) => { setParams({ f: f.id }, { replace: true }); reveal('flight'); };
  const list = flights.filter((f) => (side === 'arr' ? !(f.night && !f.ata) && (!f.aibt || now - f.aibt < 1200) : !(f.st === 'departed' && now - f.since > 1200))
    && (!al || f.airline === al) && `${f.arrNo} ${f.depNo} ${cityName(f.from)} ${cityName(f.to)} ${f.stand}`.toLowerCase().includes(find.toLowerCase())).sort((a, b) => (side === 'arr' ? a.sta - b.sta : a.std - b.std)).slice(0, 60);
  const c = tr?.counts;
  return (
    <Page id="flights">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('fl.otp')} value={`${fmt(p.pct, 0)} %`} sub={t('fl.ofn', { n: p.n })} tone={p.pct < 70 ? 'warn' : 'ok'} />
        <Tile label={t('fl.air')} value={flights.filter((f) => ['inbound', 'holding', 'final', 'goaround'].includes(f.st)).length} sub={t('fl.holding', { n: flights.filter((f) => f.st === 'holding').length })} />
        <Tile label={t('fl.onstands')} value={flights.filter((f) => ['onstand', 'boarding', 'ready'].includes(f.st)).length} />
        <Tile label={t('fl.moves')} value={(c?.landings ?? 0) + (c?.takeoffs ?? 0)} sub={t('fl.divn', { n: c?.diversions ?? 0 })} />
      </div>
      <div className="grid gap-3 2xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
        <Section id="list" title={t('fl.board')} tools={<><div role="group" className="flex gap-1">{(['arr', 'dep'] as const).map((x) => <button key={x} className={`btn text-sm ${side === x ? 'btn-on' : ''}`} aria-pressed={side === x} onClick={() => setSide(x)}>{t(`fl.${x}`)}</button>)}</div>
          <input className="field w-44 text-sm max-md:flex-1" aria-label={t('fl.search')} placeholder={t('fl.search')} value={find} onChange={(e) => setFind(e.target.value)} />
          <select className="field text-sm" aria-label={t('fl.airline')} value={al} onChange={(e) => setAl(e.target.value)}><option value="">{t('fl.allair')}</option>{[...AIRLINE.values()].map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</select></>}>
          <div className="max-h-[34rem] overflow-auto" tabIndex={0}>
            <table className="cards flights text-sm"><thead className="sticky top-0 bg-panel text-muted"><tr><th className="cell">{t('fl.sched')}</th><th className="cell">{t('fl.no')}</th><th className="cell">{t('fl.city')}</th><th className="cell hidden sm:table-cell">{t('fl.est')}</th><th className="cell">{t('fl.stand')}</th><th className="cell hidden md:table-cell">{t('fl.type')}</th><th className="cell">{t('fl.state')}</th><th className="cell hidden sm:table-cell">{t('fl.delay')}</th></tr></thead>
              <tbody>{list.map((f) => { const arr = side === 'arr', d = arr ? eibt(f) - f.sta : depDelay(f, now); return (
                <tr key={f.id} data-flight={f.id} className={sel?.id === f.id ? 'bg-panel2' : ''}>
                  <td className="cell f-time font-semibold">{hm(arr ? f.sta : f.std)}</td>
                  <td className="cell f-no whitespace-nowrap"><i className="mr-1.5 inline-block h-3 w-1.5 rounded-sm align-middle" style={{ background: AIRLINE.get(f.airline)!.accent }} aria-hidden /><button className="text-accent underline underline-offset-2" onClick={() => pick(f)}>{arr ? f.arrNo : f.depNo}</button></td>
                  <td className="cell f-city">{cityName(arr ? f.from : f.to)}</td><td className="cell f-exp hidden sm:table-cell">{GONE.includes(f.st) && !f.aobt ? '–' : hm(arr ? eibt(f) : eobt(f))}</td><td className="cell f-stand">{f.stand}</td><td className="cell f-type hidden md:table-cell">{t(`type.${f.type}`)}</td>
                  <td className="cell f-state"><FlightState f={f} /></td><td className="cell f-type hidden sm:table-cell"><DelayText s={d} /></td>
                </tr>); })}</tbody></table>
            {!list.length && <p className="py-4 text-muted">{t('fl.none')}</p>}
          </div>
        </Section>
        <div className="space-y-3">
          <Section id="flight" title={sel ? flightNo(sel) : t('fl.one')} tools={sel && <Link className="btn text-sm" to={`/3d?asset=${sel.id}&view=follow`}>{t('fl.follow3d')}</Link>}>
            {sel ? <div className="space-y-3"><div className="flex flex-wrap gap-x-3"><FlightState f={sel} /><Waits f={sel} /></div><FlightFacts f={sel} /><FlightActions f={sel} />{!sel.cargo && <FlightPeople f={sel} actions />}<FlightBags f={sel} />{sel.tasks && !sel.aobt && <TurnGantt f={sel} />}</div> : <p className="text-sm text-muted">{t('fl.pick')}</p>}
          </Section>
          <Section id="reasons" title={t('fl.reasons')}><DelayReasons /></Section>
        </div>
        {sel && <Section id="acdm" title={`${t('fl.acdm')}: ${flightNo(sel)}`} className="2xl:col-span-2"><p className="mb-2 text-sm text-muted">{t('fl.acdmHelp')}</p><Milestones f={sel} /></Section>}
      </div>
    </Page>
  );
}
