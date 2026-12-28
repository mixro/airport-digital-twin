import { Link } from 'react-router';
import { AlarmList } from '../components/alarms';
import { Beams, Category, NavTable, useNav, WeatherEffects } from '../components/airfield';
import { CmdButton } from '../components/asset';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, PointList, Section, Tile } from '../components/ui';
import { WEATHER } from '@/seed/weather';
import type { TrafficState } from '@/engine/systems/traffic';
import type { WeatherState } from '@/engine/systems/weather';
import { useMod } from '@/twin/store';
import { t } from '@/i18n';

export default function Navaids() {
  const n = useNav(), w = useMod<WeatherState>('weather'), use = useMod<TrafficState>('traffic')?.rwy.use ?? '09';
  if (!n || !w) return <Page id="navaids">{null}</Page>;
  return (
    <Page id="navaids">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={`${t('nv.cat')} ${use}`} value={t(`cat.${['none', 'one', 'two'][n.cat[use]]}`)} tone={n.cat[use] < (use === '09' ? 2 : 1) ? 'warn' : 'ok'} />
        <Tile label={t('nv.rvr')} value={`${n.rvr[0]! >= 1999 ? '> 2,000' : fmt(n.rvr[0]!, 0)} m`} tone={n.rvr[0]! < 550 ? 'warn' : 'ok'} />
        <Tile label={t('point.ceiling')} value={`${fmt(w.ceiling, 0)} ft`} />
        <Tile label={t('point.wind')} value={`${fmt(w.windKt, 0)} kt`} sub={`${t('point.winddir')}: ${fmt(w.windDir, 0)}°`} />
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Section id="cat" title={t('nv.cat')} className="xl:col-span-2"><p className="mb-2 text-sm text-muted">{t('nv.catHelp')}</p><div className="grid gap-4 sm:grid-cols-2"><Category rw="09" /><Category rw="27" /></div></Section>
        <div className="grid min-w-0 content-start gap-3">
          <Section id="weather" title={t('nv.weather')}><PointList ids={['temp', 'wind', 'winddir', 'vis', 'ceiling', 'rain'].map((p) => `WX-1.${p}`)} />
            <h3 className="mt-3 mb-1 text-sm font-semibold text-muted">{t('nv.change')}</h3><div className="flex flex-wrap gap-2">{Object.keys(WEATHER).map((p) => <CmdButton key={p} type="weather.set" args={{ preset: p }} disabled={w.preset === p}>{t(`wx.${p}`)}</CmdButton>)}</div></Section>
          <Section id="effects" title={t('nv.effects')}><WeatherEffects /></Section>
        </div>
        <Section id="beams" title={t('nv.beam')} className="xl:col-span-2" tools={<Link className="btn text-sm" to="/3d?vp=final&show=beams">{t('nv.beam3d')}</Link>}><p className="mb-2 text-sm text-muted">{t('nv.beamHelp')}</p><Beams /></Section>
        <Selected systems={['navaids', 'weather']} first="LOC-09" />
        <Section id="equipment" title={t('nv.equipment')} className="xl:col-span-2"><NavTable /></Section>
        <Section id="monitor" title={t('nv.monitor')}><p className="text-sm">{t('nv.monitorText')}</p></Section>
        <Section id="trend" title={t('sys.trend')} className="xl:col-span-2"><TrendBlock groups={[{ name: t('nv.rvr'), ids: ['RVR-1.range', 'RVR-2.range', 'RVR-3.range'] }, { name: t('point.deviation'), ids: ['LOC-09.deviation', 'GP-09.deviation'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="navaids" /></Section>
      </div>
    </Page>
  );
}
