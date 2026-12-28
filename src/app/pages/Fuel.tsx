import { AlarmList } from '../components/alarms';
import { Drains, EmergencyStop, FuelAccount, FuelDiagram, FuelJobs, FuelTrucks, LeakFinder, useFuel } from '../components/fuel';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { FUEL_PUMPS, SECTIONS } from '@/seed/fuel';
import { TANKS } from '@/seed/site';
import { t } from '@/i18n';

export default function Fuel() {
  const s = useFuel(); if (!s) return <Page id="fuel">{null}</Page>;
  const run = FUEL_PUMPS.filter((p) => s.pump[p]!.on).length;
  return (
    <Page id="fuel">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('point.stock')} value={`${fmt(s.total / 1000, 0)} m³`} sub={t('fu.days', { n: fmt(s.total / 1.6e6, 1) })} />
        <Tile label={t('point.bar')} value={`${fmt(s.bar, 1)} bar`} tone={s.bar < 6 ? 'crit' : 'ok'} sub={t('fu.pumps', { n: run })} />
        <Tile label={t('fu.today')} value={`${fmt((s.c.given * s.rho) / 1000, 0)} t`} sub={`${t('fu.rate')}: ${fmt(s.flow, 0)} l/min`} />
        <Tile label={t('fu.missing')} value={s.imb > 1500 ? `${fmt(s.imb, 0)} l` : t('fu.agree')} tone={s.imb > 1500 ? 'crit' : 'ok'} sub={s.imb > 1500 ? t('fu.missingSub') : `${t('point.rho')}: ${fmt(s.rho, 3)} kg/l`} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="diagram" title={t('fu.diagram')}><p className="mb-1 text-sm text-muted">{t('fu.diagHelp')}</p><FuelDiagram /></Section><Section id="drains" title={t('fu.drains')}><Drains /></Section></div>
        <div className="grid min-w-0 content-start gap-3"><Section id="stop" title={t('fu.esdTitle')}><EmergencyStop /></Section><Selected systems={['fuel', 'water']} first="TK-1" /></div>
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Section id="aircraft" title={t('fu.aircraft')}><FuelJobs /></Section><Section id="leak" title={t('fu.leakTitle')}><LeakFinder /></Section><Section id="account" title={t('fu.account')}><FuelAccount /></Section>
        <Section id="trucks" title={t('fu.trucks')}><FuelTrucks /></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('point.bar'), ids: ['FUEL-1.bar'] }, { name: t('point.fuelflow'), ids: ['FUEL-1.fuelflow'] }, { name: t('fu.tanks'), ids: TANKS.map((k) => `${k.id}.level`) }, { name: t('fu.leakTitle'), ids: SECTIONS.map((q) => `${q.id}.bar`) }, { name: t('point.oil'), ids: ['POND-1.oil'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="fuel" /><AlarmList system="water" /></Section>
      </div>
    </Page>
  );
}
