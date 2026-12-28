import { AlarmList } from '../components/alarms';
import { CargoCount, CargoFlights, CargoFlow, LandsideMap, Modes, RoadControls, useCargo, useLandside } from '../components/cargo';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { CARGO } from '@/seed/cargo';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Cargo() {
  const s = useCargo(), l = useLandside(), p = useTwin((x) => x.snap!.points), v = (id: string) => p[id]?.v ?? 0; if (!s || !l) return <Page id="cargo">{null}</Page>;
  const busy = Object.values(s.l).filter((x) => x.s === 'dock').length;
  return (
    <Page id="cargo">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('cg.units')} value={fmt(v('BLD-CG.export') + v('BLD-CG.import'), 0)} sub={t('cg.unitsSub', { a: fmt(v('BLD-CG.export'), 0), b: fmt(v('BLD-CG.import'), 0) })} />
        <Tile label={t('cg.trucks')} value={fmt(v('BLD-CG.trucks'), 0)} sub={t('cg.trucksSub', { n: busy })} />
        <Tile label={t('cg.cold')} value={`${fmt(s.temp, 1)} °C`} tone={s.temp > CARGO.coolMax ? 'crit' : s.temp > 6 ? 'warn' : 'ok'} sub={t('cg.coldSub', { n: fmt(v('CST-1.units'), 0) })} />
        <Tile label={t('cg.road')} value={`${fmt(l.delay / 60, 0)} min`} tone={l.delay > 600 ? 'crit' : l.delay > 240 ? 'warn' : 'ok'} sub={t('cg.roadSub', { n: fmt(l.rate, 0) })} />
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <Section id="flow" title={t('cg.flow')}><p className="mb-2 text-sm text-muted">{t('cg.flowHelp')}</p><CargoFlow /></Section>
          <Section id="flights" title={t('cg.flights')}><CargoFlights /></Section>
          <Section id="land" title={t('ls.map')}><p className="mb-2 text-sm text-muted">{t('ls.mapHelp')}</p><LandsideMap /></Section>
        </div>
        <div className="min-w-0 space-y-3">
          <Selected systems={['cargo', 'landside']} first="CST-1" />
          <Section id="road" title={t('ls.control')}><RoadControls /></Section>
          <Section id="modes" title={t('ls.modes')}><Modes /></Section>
        </div>
      </div>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
        <Section id="trend" title={t('page.trends')}><TrendBlock groups={[{ name: t('point.roaddelay'), ids: ['ROAD-1.roaddelay', 'TAXI-1.wait'] }, { name: t('cg.units'), ids: ['BLD-CG.export', 'BLD-CG.import'] }, { name: t('cg.cold'), ids: ['CST-1.temp'] }, { name: t('kind.carpark'), ids: ['CARPARK-1.used', 'KERB-1.used'] }]} /></Section>
        <Section id="count" title={t('cg.count')}><CargoCount /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system={['cargo', 'landside']} /></Section>
      </div>
    </Page>
  );
}
