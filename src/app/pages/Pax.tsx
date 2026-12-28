import { AlarmList } from '../components/alarms';
import { NextFlights, PaxFlow, QueueCurve, Screens, ServiceTable, Signs, Staff, usePax } from '../components/pax';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, PointList, Section, Tile } from '../components/ui';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Pax() {
  const px = usePax(), pts = useTwin((s) => s.snap?.points), v = (id: string) => pts?.[id]?.v ?? 0;
  if (!px) return <Page id="pax">{null}</Page>;
  const wait = Math.max(v('SEC-W.wait'), v('SEC-E.wait'));
  return (
    <Page id="pax">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('point.people')} value={fmt(v('BLD-T.people'), 0)} sub={`${fmt(v('BLD-T.landside'), 0)} ${t('px.w.landside')}`} />
        <Tile label={t('room.security')} value={t('px.min', { n: fmt(wait, 0) })} sub={t('px.ppl', { n: px.g['SEC-W'].q + px.g['SEC-E'].q })} tone={wait > 20 ? 'crit' : wait > 10 ? 'warn' : 'ok'} />
        <Tile label={t('point.atrisk')} value={fmt(v('BLD-T.atrisk'), 0)} tone={v('BLD-T.atrisk') > 10 ? 'warn' : 'ok'} />
        <Tile label={t('point.missed')} value={fmt(v('BLD-T.missed'), 0)} sub={`${t('point.comfort')} ${fmt(v('BLD-T.comfort'), 0)} %`} />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Section id="flow" title={t('px.flow')} className="xl:col-span-2"><p className="mb-1 text-sm text-muted">{t('px.flowHelp')}</p><PaxFlow /></Section>
        <Section id="points" title={t('px.points')} className="xl:row-span-2"><p className="mb-2 text-sm text-muted">{t('px.pointsHelp')}</p><ServiceTable /></Section>
        <Section id="controls" title={t('px.controls')}><Signs /><h3 className="mt-3 mb-1 text-sm font-semibold text-muted">{t('px.staff')}</h3><Staff /></Section>
        <Selected systems={['pax']} first="SEC-W" />
        <Section id="flights" title={t('px.flights')}><p className="mb-2 text-sm text-muted">{t('px.flightsHelp')}</p><NextFlights actions /></Section>
        <Section id="screens" title={t('px.screens')}><p className="mb-2 text-sm text-muted">{t('px.screensHelp')}</p><Screens /></Section>
        <Section id="trend" title={t('px.trend')}><TrendBlock groups={[{ name: t('room.security'), ids: ['SEC-W.wait', 'SEC-E.wait'] }, { name: t('bg.checkin'), ids: ['CK-1.wait', 'CK-2.wait', 'CK-3.wait', 'CK-4.wait'] }, { name: t('kind.passport'), ids: ['PPD-1.wait', 'PPA-1.wait'] }, { name: t('point.people'), ids: ['BLD-T.people'] }]} /></Section>
        <Section id="curve" title={t('px.curve')}><p className="mb-2 text-sm text-muted">{t('px.curveHelp')}</p><QueueCurve /></Section>
        <Section id="values" title={t('tf.values')}><PointList ids={['people', 'landside', 'airside', 'arrivals', 'missed', 'atrisk', 'comfort'].map((x) => `BLD-T.${x}`)} />
          <h3 className="mt-3 mb-1 text-sm font-semibold text-muted">{t('px.balance')}</h3><p className="text-sm">{fmt(px.c.made, 0)} {t('px.b.made')} = {fmt(px.c.flown, 0)} {t('px.b.flown')} + {fmt(px.c.exit, 0)} {t('px.b.exit')} + {fmt(px.c.missed, 0)} {t('px.b.missed')} + {fmt(px.c.made - px.c.flown - px.c.exit - px.c.missed, 0)} {t('px.b.here')}</p></Section>
        <Section id="alarms" title={t('ov.alarms')}><AlarmList system="pax" /></Section>
      </div>
    </Page>
  );
}
