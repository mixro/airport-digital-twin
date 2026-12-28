import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Page, PointList, Section, Status, Tile, fmt, nameOf } from '../components/ui';
import { CmdButton } from '../components/asset';
import { AlarmList } from '../components/alarms';
import { FinalView, GroundMap, type MapArea } from '../components/groundmap';
import { cityName, FlightActions, flightNo, FlightState, reasonText, useTraffic, Waits } from '../components/flight';
import { crosswind, headwind, minima, wakeNm, wakeTime } from '@/engine/systems/traffic';
import type { WeatherState } from '@/engine/systems/weather';
import { OUT, type Flight } from '@/engine/flights';
import { TYPES } from '@/seed/fleet';
import { hms } from '@/engine/time';
import { send, useMod, useTwin } from '@/twin/store';
import { t } from '@/i18n';

const WAKES = ['J', 'H', 'M', 'L'];
function Rules() {
  const table = (title: string, f: (a: string, b: string) => string) => (
    <div><h3 className="mb-1 text-sm font-semibold">{title}</h3><table className="text-sm"><thead><tr><th className="cell text-muted">{t('tf.lead')} ↓ {t('tf.follow')} →</th>{WAKES.map((w) => <th key={w} className="cell">{t(`wake.${w}`)}</th>)}</tr></thead><tbody>{WAKES.map((a) => <tr key={a}><th className="cell">{t(`wake.${a}`)}</th>{WAKES.map((b) => <td key={b} className="cell">{f(a, b)}</td>)}</tr>)}</tbody></table></div>);
  return <div className="grid gap-4 md:grid-cols-2">{table(t('tf.rule1'), (a, b) => `${wakeNm(a, b)} NM`)}{table(t('tf.rule2'), (a, b) => `${wakeTime(a, b)} s`)}</div>;
}
function Strips({ title, list }: { title: string; list: Flight[] }) {
  const nav = useNavigate();
  return (
    <div className="min-w-0"><h3 className="mb-1 text-sm font-semibold text-muted">{title} ({list.length})</h3>
      <ul className="space-y-1.5">{list.slice(0, 8).map((f) => (
        <li key={f.id} className="rounded border border-line bg-panel2 px-2 py-1.5 text-sm" data-strip={f.id}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5"><button className="font-semibold text-accent underline underline-offset-2" onClick={() => nav(`/flights?f=${f.id}`)}>{flightNo(f)}</button><span className="text-muted">{f.type}/{TYPES[f.type]!.wake}</span><span>{f.stand}</span><span className="text-muted">{cityName(f.aibt ? f.to : f.from)}</span><span className="ml-auto"><FlightState f={f} /></span></div>
          <Waits f={f} /><div className="mt-1"><FlightActions f={f} small /></div>
        </li>))}</ul></div>);
}

export default function Traffic() {
  const tr = useTraffic(), wx = useMod<WeatherState>('weather'), now = useTwin((s) => s.snap!.t), selected = useTwin((s) => s.selected), select = useTwin((s) => s.select), nav = useNavigate();
  const [area, setArea] = useState<MapArea>(innerWidth < 768 ? 'apron' : 'all');
  if (!tr || !wx) return <Page id="traffic">{null}</Page>;
  const R = tr.rwy, all = Object.values(tr.flights), h = headwind(wx, R.use), m = minima(tr.cat), twy = selected?.startsWith('TWY-') ? selected : null, shut = twy && tr.closed.includes(twy.slice(4)), by = twy && tr.occ[twy.slice(4)];
  const arr = all.filter((f) => ['holding', 'final', 'goaround', 'landed', 'taxiin'].includes(f.st) || (f.st === 'inbound' && f.eta < now + 600)).sort((a, b) => a.eta - b.eta), ready = all.filter((f) => f.st === 'ready' || (f.st === 'boarding' && (f.tobt ?? 1e12) < now + 900)).sort((a, b) => (a.tsat ?? 0) - (b.tsat ?? 0)), dep = all.filter((f) => OUT.includes(f.st)).sort((a, b) => a.since - b.since);
  return (
    <Page id="traffic">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('tf.inuse')} value={R.use} sub={R.next ? t('tf.next', { rw: R.next }) : t(R.auto ? 'tf.auto' : 'c.manual')} />
        <Tile label={t('tf.runway')} value={R.closedBy ? t('tf.closed', { why: reasonText(R.closedBy) }) : t('tf.isopen')} tone={R.closedBy ? 'crit' : 'ok'} sub={tr.inspect ? t('tf.inspecting', { t: hms(tr.inspect) }) : undefined} />
        <Tile label={t('tf.wind')} value={`${fmt(wx.windDir, 0)}° ${fmt(wx.windKt, 0)} kt`} sub={t('tf.windv', { h: fmt(h, 0), x: fmt(crosswind(wx), 0) })} />
        <Tile label={t('tf.cat')} value={tr.cat ? t('tf.catv', { n: tr.cat === 2 ? 'II' : 'I' }) : t('tf.cat0')} sub={t('tf.minima', { rvr: m.rvr, dh: m.dh })} tone={wx.vis < m.rvr || wx.ceiling < m.dh ? 'warn' : 'ok'} />
      </div>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <Section id="map" title={t('tf.map')} className="xl:col-span-2" tools={(['all', 'apron'] as const).map((a) => <button key={a} className={`btn text-sm ${area === a ? 'btn-on' : ''}`} aria-pressed={area === a} onClick={() => setArea(a)}>{t(`tf.area.${a}`)}</button>)}>
          <GroundMap tr={tr} area={area} onFlight={(f) => nav(`/flights?f=${f.id}`)} />
          <div className="mt-2 flex min-h-9 flex-wrap items-center gap-3 text-sm">{twy ? <><b>{nameOf(twy)}</b><Status tone={shut ? 'warn' : by ? 'info' : 'ok'}>{shut ? t('st.closed') : by ? t('tf.occ', { no: tr.flights[by] ? flightNo(tr.flights[by]!) : by }) : t('tf.free')}</Status><CmdButton type="twy.close" target={twy} args={{ on: !shut }}>{t(shut ? 'tf.openTwy' : 'tf.closeTwy')}</CmdButton><button className="btn text-sm" onClick={() => select(null)}>{t('d3.close')}</button></> : <span className="text-muted">{t('tf.twy')}</span>}</div>
        </Section>
        <Section id="controls" title={t('tf.controls')} className="xl:order-none">
          <div className="space-y-3 text-sm">
            <div role="group" aria-label={t('tf.inuse')} className="flex flex-wrap items-center gap-2"><span className="w-32 text-muted">{t('tf.inuse')}</span>{(['09', '27', 'auto'] as const).map((v) => { const on = v === 'auto' ? R.auto : !R.auto && (R.next ?? R.use) === v; return <button key={v} className={`btn text-sm ${on ? 'btn-on' : ''}`} aria-pressed={on} onClick={() => void sendUse(v)}>{v === 'auto' ? t('c.auto') : v}</button>; })}</div>
            <div className="flex flex-wrap items-center gap-2"><span className="w-32 text-muted">{t('tf.runway')}</span><CmdButton type="rwy.close" target="RWY-1" args={{ on: !R.closed }}>{t(R.closed ? 'tf.open' : 'tf.close')}</CmdButton><CmdButton type="rwy.inspect" target="RWY-1" disabled={!!tr.inspect}>{t('tf.inspect')}</CmdButton></div>
            {(['push', 'stand'] as const).map((k) => { const on = k === 'push' ? tr.autoPush : tr.autoStand; return <label key={k} className="flex min-h-9 items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={on} onChange={(e) => void sendAuto(k, e.target.checked)} />{t(k === 'push' ? 'tf.autoPush' : 'tf.autoStand')}</label>; })}
          </div>
          <h3 className="mt-3 mb-1 text-sm font-semibold text-muted">{t('tf.values')}</h3><PointList ids={['moves', 'occupancy', 'holding', 'headwind', 'crosswind'].map((x) => `RWY-1.${x}`)} />
          <p className="mt-2 text-sm text-muted">{t('tf.count', { a: tr.counts.landings, d: tr.counts.takeoffs, g: tr.counts.goarounds, v: tr.counts.diversions })}</p>
        </Section>
        <Section id="final" title={t('tf.radar')}><p className="mb-1 text-sm text-muted">{t('tf.radarHelp')}</p><FinalView tr={tr} need={wakeNm} /></Section>
        <Section id="strips" title={t('tf.strips')} className="xl:col-span-2"><div className="grid gap-4 lg:grid-cols-3"><Strips title={t('tf.s.arr')} list={arr} /><Strips title={t('tf.s.stand')} list={ready} /><Strips title={t('tf.s.dep')} list={dep} /></div></Section>
        <Section id="rules" title={t('tf.rules')} className="xl:col-span-2"><div className="overflow-x-auto" tabIndex={0}><Rules /></div><p className="mt-2 text-sm text-muted">{t('tf.rulesHelp')}</p></Section>
        <Section id="alarms" title={t('ov.alarms')} className="xl:col-span-2"><AlarmList system="traffic" /></Section>
      </div>
    </Page>
  );
}
const sendUse = (v: string) => send('rwy.use', 'RWY-1', { value: v });
const sendAuto = (k: string, on: boolean) => send('atc.auto', 'RWY-1', { [k]: on });
