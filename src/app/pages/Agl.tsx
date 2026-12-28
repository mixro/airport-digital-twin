import { AlarmList } from '../components/alarms';
import { CircuitTable, LampMap, SeriesDemo, SetAll, StepCurve, StopBars, useAgl, useNav } from '../components/airfield';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, Section, Tile } from '../components/ui';
import { CIRCUITS } from '@/seed/airfield';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Agl() {
  const a = useAgl(), n = useNav(), pts = useTwin((s) => s.snap?.points);
  if (!a || !n) return <Page id="agl">{null}</Page>;
  const off = CIRCUITS.filter((c) => !a.c[c.id]!.able).length, out = CIRCUITS.reduce((s, c) => s + c.lamps * a.c[c.id]!.failed, 0);
  return (
    <Page id="agl">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('ag.circuits')} value={`${CIRCUITS.length - off} / ${CIRCUITS.length}`} tone={off ? 'crit' : 'ok'} />
        <Tile label={t('ag.step')} value={String(a.autoStep)} sub={`${t('point.vis')}: ${fmt(pts?.['WX-1.vis']?.v ?? 0, 0)} m`} />
        <Tile label={t('point.lampsout')} value={fmt(out, 0)} sub={t('ag.ofLamps', { n: fmt(CIRCUITS.reduce((s, c) => s + c.lamps, 0), 0) })} />
        <Tile label={t('nv.cat')} value={t(`cat.${['none', 'one', 'two'][n.cat['09']]}`)} sub={t('nv.runway', { n: '09' })} tone={n.cat['09'] < 2 ? 'warn' : 'ok'} />
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Section id="map" title={t('ag.map')} className="xl:col-span-3"><p className="mb-2 text-sm text-muted">{t('ag.mapHelp')}</p><LampMap /></Section>
        <Section id="circuits" title={t('ag.circuits')} className="xl:col-span-2"><CircuitTable /></Section>
        <div className="grid min-w-0 content-start gap-3">
          <Section id="all" title={t('ag.all')}><SetAll /></Section>
          <Section id="bars" title={t('ag.bars')}><StopBars /></Section>
          <Selected systems={['agl']} first="CCR-CL-1" />
        </div>
        <Section id="series" title={t('ag.series')}><SeriesDemo /></Section>
        <Section id="curve" title={t('ag.curve')}><StepCurve /></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('ag.g.centre'), ids: ['CCR-CL-1.amps', 'CCR-CL-2.amps'] }, { name: t('ag.g.edge'), ids: ['CCR-RE-1.amps', 'CCR-RE-2.amps'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')} className="xl:col-span-3"><AlarmList system="agl" /></Section>
      </div>
    </Page>
  );
}
