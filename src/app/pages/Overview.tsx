import { Link } from 'react-router';
import { Page, PointList, Section, Tile } from '../components/ui';
import { AlarmList, useAlarms } from '../components/alarms';
import { EventTable } from '../components/events';
import { useMod, useTwin } from '@/twin/store';
import { REGISTRY } from '@/seed/registry';
import { t } from '@/i18n';
import type { WeatherState } from '@/engine/systems/weather';
import { fmt } from '../components/ui';

export function Overview() {
  const wx = useMod<WeatherState>('weather');
  const alarms = useAlarms().filter((a) => a.active);
  const supply = useTwin((s) => s.snap?.supply);
  const events = useTwin((s) => s.events);
  const dead = Object.values(supply ?? {}).filter((s) => !s.on).length;
  return (
    <Page id="overview">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-3">
        <Tile label={t('ov.weather')} value={wx ? t(`wx.${wx.preset}`) : '–'} sub={wx && `${fmt(wx.temp, 0)} °C, ${fmt(wx.windDir, 0)}° ${fmt(wx.windKt, 0)} kt`} />
        <Tile label={t('ov.power')} value={dead ? `${dead}` : t('c.on')} tone={dead ? 'warn' : 'ok'} />
        <Tile label={t('ov.alarms')} value={String(alarms.length)} tone={alarms.length ? 'warn' : 'ok'} />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Section id="alarms" title={t('ov.alarms')} tools={<Link className="btn text-sm" to="/alarms">{t('ov.open')}</Link>}><AlarmList limit={6} /></Section>
        <Section id="values" title={t('ov.values')}><PointList ids={[...REGISTRY.points.keys()].filter((p) => p.startsWith('WX-1.'))} /></Section>
        <Section id="events" title={t('ov.events')} className="xl:col-span-2"><EventTable events={events.slice(-10).reverse()} /></Section>
      </div>
    </Page>
  );
}
