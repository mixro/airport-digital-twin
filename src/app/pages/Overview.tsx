import { Link, useNavigate } from 'react-router';
import { AlarmList } from '../components/alarms';
import { useSecurity } from '../components/security';
import { EventTable } from '../components/events';
import { cityName, DelayText, eibt, eobt, FlightState } from '../components/flight';
import { GroundMap } from '../components/groundmap';
import { useMaint } from '../components/maint';
import { DelayReasons } from '../components/punctuality';
import { SystemTiles } from '../components/spark';
import { StandPlan } from '../components/standplan';
import { Decisions, useStatus } from '../components/status';
import { fmt, Labeled, Page, Section, Status, Tile } from '../components/ui';
import { OUT, type Flight } from '@/engine/flights';
import { hm } from '@/engine/time';
import { send, useTwin } from '@/twin/store';
import { t } from '@/i18n';

const WX = ['clear', 'rain', 'wind', 'storm', 'fog', 'heat'];
function Next({ list, arr }: { list: Flight[]; arr?: boolean }) {
  return (
    <div className="overflow-x-auto" tabIndex={0}><table className="cards flights w-full text-sm"><thead className="text-muted"><tr><th className="cell">{t('fl.no')}</th><th className="cell">{t('fl.city')}</th><th className="cell">{t('fl.sched')}</th><th className="cell">{t('fl.expect')}</th><th className="cell">{t('fl.stand')}</th><th className="cell">{t('fl.state')}</th></tr></thead>
      <tbody>{list.map((f) => { const at = arr ? eibt(f) : eobt(f); return <tr key={f.id}><td className="cell f-no"><Link className="font-semibold text-accent underline underline-offset-2" to={`/flights?f=${f.id}`}>{arr ? f.arrNo : f.depNo}</Link></td><td className="cell f-city">{cityName(arr ? f.from : f.to)}</td><td className="cell f-time">{hm(arr ? f.sta : f.std)}</td><td className="cell f-exp whitespace-nowrap">{hm(at)} <DelayText s={at - (arr ? f.sta : f.std)} /></td><td className="cell f-stand">{f.stand ?? '–'}</td><td className="cell f-state"><FlightState f={f} /></td></tr>; })}</tbody></table>
      {!list.length && <p className="p-2 text-sm text-muted">{t('os.noFlights')}</p>}</div>
  );
}
/** The controls of a normal day. Every command is also on the page of its system. */
function Run() {
  const s = useStatus(), mt = useMaint(), sec = useSecurity(), tr = s.tr; if (!tr || !s.wx) return null;
  const box = (label: string, on: boolean, act: () => void) => <label className="flex min-h-8 items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={on} onChange={act} />{label}</label>;
  return (
    <div className="min-w-0 space-y-3 text-sm"><p className="text-muted">{t('os.runHelp')}</p>
      <div className="flex flex-wrap gap-3">
        <Labeled label={t('os.rwy')}><select className="field" value={tr.rwy.auto ? 'auto' : tr.rwy.use} onChange={(e) => void send('rwy.use', 'RWY-1', { value: e.target.value })}><option value="auto">{t('os.auto')} ({tr.rwy.use})</option><option value="09">09</option><option value="27">27</option></select></Labeled>
        <Labeled label={t('ov.weather')}><select className="field" value={s.wx.preset} onChange={(e) => void send('weather.set', undefined, { preset: e.target.value })}>{[...new Set([...WX, s.wx.preset])].map((w) => <option key={w} value={w}>{t(`wx.${w}`)}</option>)}</select></Labeled>
      </div>
      <div>{box(t('tf.autoPush'), tr.autoPush, () => void send('atc.auto', 'RWY-1', { push: !tr.autoPush }))}{box(t('tf.autoStand'), tr.autoStand, () => void send('atc.auto', 'RWY-1', { stand: !tr.autoStand }))}{mt && box(t('mt.auto'), mt.auto, () => void send('wo.auto', undefined, { on: !mt.auto }))}{sec && box(t('sc.auto'), sec.auto, () => void send('sec.auto', undefined, { on: !sec.auto }))}</div>
    </div>
  );
}
export function Overview() {
  const s = useStatus(), nav = useNavigate(), events = useTwin((x) => x.events), { tr, wx, source, alarms, punct, val } = s;
  if (!tr) return <Page id="overview">{null}</Page>;
  const all = Object.values(tr.flights), arr = all.filter((f) => !f.aibt && f.st !== 'cancelled' && !OUT.includes(f.st)).sort((a, b) => eibt(a) - eibt(b)).slice(0, 7), dep = all.filter((f) => !f.aobt && f.st !== 'cancelled' && !OUT.includes(f.st)).sort((a, b) => eobt(a) - eobt(b)).slice(0, 7);
  const left = val('BHS-1.leftbags'), risk = val('BLD-T.atrisk');
  const bar = (label: string, v: number, max: number, text: string, warn: number) => <li className="grid grid-cols-[8.5rem_1fr_4.5rem] items-center gap-2"><span>{label}</span><span className="h-3 rounded bg-panel2"><span className="block h-3 rounded" style={{ width: `${Math.min(100, (100 * v) / max)}%`, background: v > warn ? 'var(--warn)' : 'var(--s1)' }} /></span><b className="text-right whitespace-nowrap">{text}</b></li>;
  return (
    <Page id="overview">
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4" data-strip="status">
        <Tile label={t('os.state')} value={<span className="first-letter:uppercase" data-state={s.state.key}>{t(`os.${s.state.key}`)}</span>} tone={s.state.tone} sub={alarms.active ? t('os.reason', { n: alarms.active }) : t('os.normalSub')} />
        <Tile label={t('tf.inuse')} value={tr.rwy.use} sub={tr.rwy.closedBy ? <Status tone="crit">{t('tf.closed', { why: t(`reason.${tr.rwy.closedBy}`) })}</Status> : t('tf.isopen')} />
        <Tile label={t('os.ready.cat')} value={t(`cat.${['none', 'one', 'two'][s.cat]}`)} tone={s.cat ? 'ok' : 'warn'} sub={wx && t('os.vis', { n: wx.vis < 9999 ? fmt(wx.vis / 1000, 1) : '10' })} />
        <Tile label={t('ov.weather')} value={wx ? t(`wx.${wx.preset}`) : '–'} sub={wx && `${fmt(wx.temp, 0)} °C, ${fmt(wx.windDir, 0)}° ${fmt(wx.windKt, 0)} kt`} />
        <Tile label={t('ov.alarms')} value={<span data-alarms={alarms.active}>{alarms.active}</span>} tone={alarms.worst === 1 ? 'crit' : alarms.worst === 2 ? 'warn' : alarms.active ? 'info' : 'ok'} sub={t('os.prio', { a: alarms.by[0]!, b: alarms.by[1]!, c: alarms.by[2]! + alarms.by[3]! })} />
        <Tile label={t('el.source')} value={source ? t(`el.src.${source.key}`) : '–'} {...(source ? { tone: source.tone } : {})} sub={`${fmt(val('EMS-1.mw'), 1)} MW`} />
        <Tile label={t('ov.fire')} value={fmt(s.fireCat, 0)} tone={s.fireCat < 9 ? 'warn' : 'ok'} sub={t('os.fireSub')} />
        <Tile label={t('fl.otp')} value={`${fmt(punct.pct, 0)} %`} sub={t('fl.ofn', { n: punct.n })} tone={punct.pct < 70 ? 'warn' : 'ok'} />
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <Section id="map" title={t('os.map')} tools={<Link className="btn text-sm" to="/3d">{t('page.airport3d')}</Link>}><GroundMap tr={tr} area="all" onFlight={(f) => nav(`/flights?f=${f.id}`)} /></Section>
          <div className="grid items-start gap-3 lg:grid-cols-2"><Section id="arr" title={t('os.arr')}><Next list={arr} arr /></Section><Section id="dep" title={t('os.dep')}><Next list={dep} /></Section></div>
        </div>
        <div className="min-w-0 space-y-3 max-xl:order-first">
          <Section id="decide" title={t('os.decide')}><Decisions /></Section>
          <Section id="run" title={t('os.run')}><Run /></Section>
          <Section id="alarms" title={t('ov.alarms')} tools={<Link className="btn text-sm" to="/alarms">{t('ov.open')}</Link>}><AlarmList limit={5} /></Section>
        </div>
      </div>
      <Section id="systems" title={t('os.systems')} className="mt-3"><SystemTiles /></Section>
      <div className="mt-3 grid items-start gap-3 xl:grid-cols-3">
        <Section id="queues" title={t('os.queues')}><ul className="space-y-2 text-sm">
          {bar(`${t('kind.security')} W`, val('SEC-W.wait'), 30, `${fmt(val('SEC-W.wait'), 0)} min`, 12)}{bar(`${t('kind.security')} E`, val('SEC-E.wait'), 30, `${fmt(val('SEC-E.wait'), 0)} min`, 12)}
          {bar(t('point.atrisk'), risk, 200, fmt(risk, 0), 100)}{bar(t('point.inside'), val('BHS-1.inside'), 3000, fmt(val('BHS-1.inside'), 0), 2500)}{bar(t('point.leftbags'), left, 100, fmt(left, 0), 50)}{bar(t('cg.road'), val('ROAD-1.roaddelay'), 30, `${fmt(val('ROAD-1.roaddelay'), 0)} min`, 8)}
        </ul></Section>
        <Section id="punct" title={t('fl.reasons')}><DelayReasons /></Section>
        <Section id="events" title={t('ov.events')}><EventTable events={events.slice(-8).reverse()} /></Section>
      </div>
      <Section id="stands" title={t('os.stands')} className="mt-3"><StandPlan small onPick={(f) => nav(`/flights?f=${f.id}`)} /></Section>
    </Page>
  );
}
