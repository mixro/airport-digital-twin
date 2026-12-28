import { AlarmList } from '../components/alarms';
import { Drains } from '../components/fuel';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { SolidWaste, useUtility, WaterBalance, WaterDiagram, WaterUsers } from '../components/utility';
import { WATER } from '@/seed/utility';
import { t } from '@/i18n';

export default function Water() {
  const s = useUtility(); if (!s) return <Page id="water">{null}</Page>;
  const out = Object.values(s.use).reduce((a, b) => a + b, 0), run = ['P-W1', 'P-W2', 'P-W3'].filter((p) => s.pumps[p]!.on).length;
  return (
    <Page id="water">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('kind.watertank')} value={`${fmt(s.tank, 0)} m³`} tone={s.tank < WATER.tank * 0.8 ? 'warn' : 'ok'} sub={t('wa.last', { n: fmt(s.tank / Math.max(1, out), 0) })} />
        <Tile label={t('point.bar')} value={`${fmt(s.bar, 1)} bar`} tone={s.bar < 2 ? 'crit' : 'ok'} sub={t('wa.pumps', { n: run })} />
        <Tile label={t('wa.reuse')} value={`${fmt((100 * Math.max(0, s.sum.treated - s.sum.pond)) / Math.max(1, s.sum.used), 0)}%`} sub={t('wa.reuseSub')} />
        <Tile label={t('wa.clean')} value={`${fmt(s.qual, 0)}%`} tone={s.qual < 80 ? 'crit' : 'ok'} sub={t(s.qual < 80 ? 'wa.bad' : 'wa.good')} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="diagram" title={t('wa.diagram')}><p className="mb-1 text-sm text-muted">{t('wa.diagHelp')}</p><WaterDiagram /></Section><Section id="drains" title={t('wa.drains')}><Drains /></Section></div>
        <Selected systems={['water']} first="WT-1" />
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Section id="users" title={t('wa.users')}><WaterUsers /></Section><Section id="balance" title={t('wa.balance')}><WaterBalance /></Section><Section id="waste" title={t('wa.waste')}><SolidWaste /></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('point.demand'), ids: ['P-W1.demand', 'WIN-1.flow'] }, { name: t('point.level'), ids: ['WT-1.level', 'SPS-1.level', 'RWT-1.level', 'AWS-1.level'] }, { name: t('point.bar'), ids: ['P-W1.bar'] }, { name: t('point.oxygen'), ids: ['WWT-1.oxygen'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="water" /></Section>
      </div>
    </Page>
  );
}
