import { AlarmList } from '../components/alarms';
import { Calls, CategoryTable, Drill, placeName, RescueMap, ResponseLog, UnitTable, useRescue } from '../components/rescue';
import { Selected } from '../components/system';
import { Page, Section, Tile } from '../components/ui';
import { RESPONSE } from '@/seed/rescue';
import { useTwin } from '@/twin/store';
import { t } from '@/i18n';

export default function Rescue() {
  const s = useRescue(), closed = useTwin((x) => (x.snap?.mods.traffic as { rwy: { closedBy?: string } } | undefined)?.rwy.closedBy); if (!s) return <Page id="rescue">{null}</Page>;
  const n = { 9: 3, 7: 2, 5: 1, 0: 0 }[s.cat] ?? 0, open = Object.values(s.inc);
  return (
    <Page id="rescue">
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={t('re.category')} value={String(s.cat)} tone={s.cat === 9 ? 'ok' : s.cat ? 'warn' : 'crit'} sub={t(s.cat === 9 ? 're.all' : s.cat === 7 ? 're.limited' : 're.closed')} /><Tile label={t('re.units')} value={t('re.ready', { n })} />
        <Tile label={t('re.last')} value={s.last ? `${s.last.s} s` : '–'} sub={s.last ? placeName(s.last.place) : t('re.goal', { a: RESPONSE.goal, b: RESPONSE.max })} {...(s.last ? { tone: s.last.s > RESPONSE.max + 90 ? ('crit' as const) : ('ok' as const) } : {})} />
        <Tile label={t('re.calls')} value={String(open.length)} tone={open.some((i) => i.kind !== 'drill') ? 'warn' : 'ok'} sub={closed ? t('tf.closed', { why: t(`reason.${closed}`) }) : t('tf.isopen')} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(19rem,1fr)]">
        <div className="grid min-w-0 content-start gap-3"><Section id="map" title={t('re.map')}><p className="mb-1 text-sm text-muted">{t('re.mapHelp')}</p><RescueMap /></Section><Section id="units" title={t('re.units')}><UnitTable /></Section></div>
        <div className="grid min-w-0 content-start gap-3"><Section id="calls" title={t('re.calls')}><Calls /></Section><Section id="drill" title={t('re.drill')}><Drill /></Section></div>
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Section id="category" title={t('re.catTitle')}><CategoryTable /></Section><Section id="log" title={t('re.log')}><ResponseLog /></Section><Selected systems={['rescue']} first="RFF-1" />
        <Section id="alarms" title={t('ov.alarms')} className="xl:col-span-3"><AlarmList system="rescue" /></Section>
      </div>
    </Page>
  );
}
