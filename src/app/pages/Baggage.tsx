import { AlarmList } from '../components/alarms';
import { BagFlights, BagFlow, Divert, FindBag, useBags } from '../components/baggage';
import { Selected, TrendBlock } from '../components/system';
import { fmt, Page, PointList, Section, Status, Tile } from '../components/ui';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Baggage() {
  const bg = useBags(), pts = useTwin((s) => s.snap?.points), v = (id: string) => pts?.[id]?.v ?? 0;
  if (!bg) return <Page id="baggage">{null}</Page>;
  const stopped = Object.values(bg.z).filter((z) => !z.on).length;
  return (
    <Page id="baggage">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('point.inside')} value={fmt(bg.inside, 0)} sub={`${fmt(bg.z['EBS-1']!.n, 0)}: ${t('kind.bagstore')}`} />
        <Tile label={t('point.rate')} value={`${fmt(v('BHS-1.rate'), 0)} /h`} sub={`${t('point.time')}: ${fmt(bg.time / 60, 0)} min`} />
        <Tile label={t('alarm.BG_STOP')} value={String(stopped)} tone={stopped ? 'warn' : 'ok'} />
        <Tile label={t('point.leftbags')} value={String(bg.left24)} tone={bg.left24 > 50 ? 'warn' : 'ok'} />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Section id="flow" title={t('bg.flow')} className="xl:col-span-2"><p className="mb-1 text-sm text-muted">{t('bg.flowHelp')}</p><BagFlow /></Section>
        <Selected systems={['baggage']} first="SRT-1" />
        <div className="grid min-w-0 content-start gap-3">
          <Section id="divert" title={t('bg.divert')}><Divert /></Section>
          <Section id="find" title={t('bg.find')}><FindBag /></Section>
        <Section id="match" title={t('bg.matching')}>
          <div className="space-y-2 text-sm"><p>{t('bg.matchHelp')}</p><p>{fmt(bg.c.made, 0)} {t('bg.b.made')} = {(['flown', 'claimed', 'off', 'left'] as const).map((k) => `${fmt(bg.c[k], 0)} ${t(`bg.b.${k}`)}`).join(' + ')} + {fmt(bg.inside, 0)} {t('bg.b.inside')}</p><p>{t('bg.bad')}: <Status tone={bg.bad ? 'crit' : 'ok'}>{bg.bad}</Status></p></div>
        </Section>
        <Section id="values" title={t('bg.values')}><PointList ids={['inside', 'rate', 'time', 'leftbags', 'noread', 'mismatch'].map((x) => `BHS-1.${x}`)} /></Section>
        </div>
        <Section id="flights" title={t('bg.flights')}><BagFlights /></Section>
        <Section id="trend" title={t('sys.trend')}><TrendBlock groups={[{ name: t('point.rate'), ids: ['BHS-1.rate'] }, { name: t('kind.bagcollector'), ids: ['CB-1.bags', 'CB-2.bags', 'CB-3.bags', 'CB-4.bags'] }, { name: t('kind.bagsorter'), ids: ['SRT-1.bags', 'SRT-2.bags'] }, { name: t('kind.bagstore'), ids: ['EBS-1.bags'] }]} /></Section>
        <Section id="alarms" title={t('ov.alarms')} className="xl:col-span-2"><AlarmList system="baggage" /></Section>
      </div>
    </Page>
  );
}
