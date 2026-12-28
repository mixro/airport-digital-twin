import { AlarmList } from '../components/alarms';
import { Chillers, Controllers, CoolingDiagram, Rooms, TuneLoop, useHvac, ZoneTable } from '../components/hvac';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { AIR_ZONES } from '@/seed/hvac';
import { t } from '@/i18n';

export default function Hvac() {
  const s = useHvac(); if (!s) return <Page id="hvac">{null}</Page>;
  const run = Object.values(s.ch).filter((c) => c.st === 'run').length, halls = AIR_ZONES.filter((z) => z.id !== 'HZ-BAG'), hot = halls.reduce((a, b) => (s.z[b.id]!.t > s.z[a.id]!.t ? b : a)), air = halls.reduce((a, b) => (s.z[b.id]!.co2 > s.z[a.id]!.co2 ? b : a));
  const ids = halls.slice(0, 4).map((z) => z.id);
  return (
    <Page id="hvac">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('point.chws')} value={`${fmt(s.sup, 1)} °C`} tone={s.sup > 10 ? 'crit' : 'ok'} sub={t('ac.ready', { n: run })} />
        <Tile label={t('ac.hot')} value={`${fmt(s.z[hot.id]!.t, 1)} °C`} tone={s.z[hot.id]!.t > 26.5 ? 'crit' : 'ok'} sub={t(`ac.z.${hot.id.slice(3)}`)} />
        <Tile label={t('ac.air')} value={`${fmt(s.z[air.id]!.co2, 0)} ppm`} tone={s.z[air.id]!.co2 > 1400 ? 'warn' : 'ok'} sub={t('ac.limit')} />
        <Tile label={t('point.cooling')} value={`${fmt(Object.values(s.ch).reduce((a, c) => a + c.q, 0) / 1000, 1)} MW`} sub={t('ac.cop', { n: fmt(s.cop, 1) })} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="diagram" title={t('ac.diagram')}><p className="mb-1 text-sm text-muted">{t('ac.diagHelp')}</p><CoolingDiagram /></Section><Section id="zones" title={t('ac.zones')}><ZoneTable /></Section><div className="grid items-start gap-3 lg:grid-cols-2"><Section id="tune" title={t('ac.tune')}><TuneLoop /></Section><Section id="rooms" title={t('ac.rooms')}><Rooms /></Section></div></div>
        <div className="grid min-w-0 content-start gap-3"><Selected systems={['hvac']} first="CHP-1" /><Section id="chillers" title={t('ac.chillers')}><Chillers /></Section></div>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('point.temp'), ids: ids.map((z) => `${z}.temp`) }, { name: t('point.co2'), ids: ids.map((z) => `${z}.co2`) }, { name: t('ac.coldLoop'), ids: ['CHP-1.chws', 'CHP-1.chwr'] }, { name: t('point.cwt'), ids: ['CHP-1.cwt'] }, { name: t('point.cooling'), ids: ['CHP-1.cooling'] }, { name: t('ac.srv'), ids: ['HZ-SRV.temp', 'HZ-AOC.temp'] }]} /></Section>
        <Section id="controllers" title={t('ac.ctrl')}><Controllers /></Section><Section id="alarms" title={t('ov.alarms')}><AlarmList system="hvac" /></Section>
      </div>
    </Page>
  );
}
