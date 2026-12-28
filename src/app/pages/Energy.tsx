import { AlarmList } from '../components/alarms';
import { Charging, DayChart, Emergency, EnergyFlow, GroundPower, Lights, useEnergy } from '../components/energy';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Energy() {
  const s = useEnergy(), pts = useTwin((x) => x.snap?.points); if (!s) return <Page id="energy">{null}</Page>; const normal = pts?.['EMS-1.normal']?.v ?? 100;
  return (
    <Page id="energy">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('nr.now')} value={`${fmt(s.mw, 2)} MW`} tone={normal > 125 ? 'warn' : 'ok'} sub={t('nr.nowSub', { n: fmt(normal, 0) })} /><Tile label={t('nr.today')} value={`${fmt(s.kwh / 1000, 1)} MWh`} sub={t('nr.todaySub', { n: fmt(s.peak, 1) })} />
        <Tile label={t('nr.cost')} value={fmt(s.cost, 0)} sub={t('nr.costSub', { n: fmt(pts?.['EMS-1.price']?.v ?? 0, 0) })} /><Tile label={t('nr.co2')} value={`${fmt(s.co2 / 1000, 1)} t`} sub={t('nr.co2Sub')} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="diagram" title={t('nr.diagram')}><p className="mb-1 text-sm text-muted">{t('nr.diagHelp')}</p><EnergyFlow /></Section><Section id="lights" title={t('nr.lights')}><Lights /></Section></div>
        <div className="grid min-w-0 content-start gap-3"><Selected systems={['energy', 'hvac', 'water', 'it', 'lifts', 'baggage']} first="LZ-CHK" /><Section id="emergency" title={t('nr.emergency')}><Emergency /></Section></div>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Section id="day" title={t('nr.day')}><DayChart /></Section><Section id="charge" title={t('nr.charge')}><Charging /></Section><Section id="apu" title={t('nr.apu')}><GroundPower /></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('point.mw'), ids: ['EMS-1.mw'] }, { name: t('point.light'), ids: ['LZ-CHK.light', 'LZ-PA.light', 'LZ-APR.light'] }, { name: t('point.carbon'), ids: ['EMS-1.carbon'] }, { name: t('point.lux'), ids: ['LUX-1.lux'] }]} /></Section><Section id="alarms" title={t('ov.alarms')}><AlarmList system="energy" /></Section>
      </div>
    </Page>
  );
}
