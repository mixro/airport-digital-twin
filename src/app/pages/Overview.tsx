import { Link } from 'react-router';
import { Page, PointList, Section, Tile } from '../components/ui';
import { AlarmList, useAlarms } from '../components/alarms';
import { EventTable } from '../components/events';
import { useMod, useTwin } from '@/twin/store';
import { REGISTRY } from '@/seed/registry';
import { t } from '@/i18n';
import type { WeatherState } from '@/engine/systems/weather';
import { fmt, Status } from '../components/ui';
import { DelayReasons, usePunctuality } from '../components/punctuality';
import { mainSource, usePower } from '../components/power';
import { useNav } from '../components/airfield';
import type { TrafficState } from '@/engine/systems/traffic';

export function Overview() {
  const tr = useMod<TrafficState>('traffic'), p = usePunctuality();
  const wx = useMod<WeatherState>('weather');
  const alarms = useAlarms().filter((a) => a.active);
  const supply = useTwin((s) => s.snap?.supply);
  const pts = useTwin((s) => s.snap?.points);
  const events = useTwin((s) => s.events);
  const val = (id: string) => pts?.[id]?.v ?? 0, sec = Math.max(val('SEC-W.wait'), val('SEC-E.wait')), left = val('BHS-1.leftbags');
  const pw = usePower(), src = pw && mainSource(pw), nav = useNav(), cat = nav?.cat[tr?.rwy.use ?? '09'] ?? 0;
  const dead = Object.values(supply ?? {}).filter((s) => !s.on).length;
  return (
    <Page id="overview">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('tf.inuse')} value={tr?.rwy.use ?? '–'} sub={tr?.rwy.closedBy ? <Status tone="crit">{t('tf.closed', { why: t(`reason.${tr.rwy.closedBy}`) })}</Status> : t('tf.isopen')} />
        <Tile label={t('fl.otp')} value={`${fmt(p.pct, 0)} %`} sub={t('fl.ofn', { n: p.n })} tone={p.pct < 70 ? 'warn' : 'ok'} />
        <Tile label={t('point.people')} value={fmt(val('BLD-T.people'), 0)} sub={`${t('point.missed')}: ${fmt(val('BLD-T.missed'), 0)}`} />
        <Tile label={t('kind.security')} value={`${fmt(sec, 0)} min`} tone={sec > 20 ? 'crit' : sec > 12 ? 'warn' : 'ok'} sub={t('point.wait')} />
        <Tile label={t('point.inside')} value={fmt(val('BHS-1.inside'), 0)} tone={left > 50 ? 'warn' : 'ok'} sub={`${t('point.leftbags')}: ${fmt(left, 0)}`} />
        <Tile label={t('ov.weather')} value={wx ? t(`wx.${wx.preset}`) : '–'} sub={wx && `${fmt(wx.temp, 0)} °C, ${fmt(wx.windDir, 0)}° ${fmt(wx.windKt, 0)} kt. ${t('nv.cat')}: ${t(`cat.${['none', 'one', 'two'][cat]}`)}`} />
        <Tile label={t('el.source')} value={src ? <Status tone={src.tone}>{t(`el.src.${src.key}`)}</Status> : '–'} sub={dead ? t('el.deadBoards', { n: dead }) : t('el.allOn')} />
        <Tile label={t('ov.fire')} value={fmt(val('CREW-1.category'), 0)} tone={val('CREW-1.category') < 9 ? 'warn' : 'ok'} sub={`${t('fi.alarmZones')}: ${alarms.filter((a) => a.code === 'FI_FIRE').length}`} />
        <Tile label={t('ov.fuel')} value={`${fmt(val('FUEL-1.stock'), 0)} m³`} tone={val('FUEL-1.bar') < 6 ? 'crit' : 'ok'} sub={`${fmt(val('FUEL-1.bar'), 1)} bar`} />
        <Tile label={t('ov.alarms')} value={String(alarms.length)} tone={alarms.length ? 'warn' : 'ok'} />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Section id="alarms" title={t('ov.alarms')} tools={<Link className="btn text-sm" to="/alarms">{t('ov.open')}</Link>}><AlarmList limit={6} /></Section>
        <Section id="values" title={t('ov.values')}><PointList ids={[...REGISTRY.points.keys()].filter((p) => p.startsWith('WX-1.'))} /></Section>
        <Section id="reasons" title={t('fl.reasons')}><DelayReasons /></Section>
        <Section id="events" title={t('ov.events')} ><EventTable events={events.slice(-10).reverse()} /></Section>
      </div>
    </Page>
  );
}
